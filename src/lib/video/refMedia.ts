import { ALL_FORMATS, AudioBufferSink, BlobSource, BufferTarget, CanvasSink, Conversion, Input, Mp4OutputFormat, Output, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, type WrappedCanvas } from 'mediabunny'
import { setTokens } from '../account'
import { grabFrames } from '../show/cues'
import { cardImage } from '../show/card'
import { bestParts, features } from './chorus'
import { cardText, refKind, type RefMedia, type RefPicture, type RefSlot } from './refs'

// Filling a reference slot: a photo from a free-to-use library (the server
// searches Pexels and Wikimedia Commons, api/refs.ts), or a clip the user
// brings — a song's music video (its chorus found here, from the sound) or
// a film (the scene found by Gemini from frames of it) — cut down to the
// part used, plus a little either side to nudge it by hand later.

/** Kept either side of the part used, s. */
export const SLACK = 2

// ---- Photos from the libraries ----------------------------------------------------

export interface FoundPhoto {
  id: string
  thumb: string
  full: string
  w: number
  h: number
  credit: string
  link: string
  source: 'Pexels' | 'Wikimedia Commons'
  license: string
}

/** Photos for `query` (English words; `alt` the subject in the talk's own
 *  language) from the free libraries the server can reach. */
export async function findPhotos(query: string, alt = ''): Promise<FoundPhoto[]> {
  const res = await fetch('/api/refs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'photos', query, alt }) })
  const data = (await res.json().catch(() => ({}))) as { photos?: FoundPhoto[]; error?: string }
  if (!res.ok || !data.photos) throw new Error(data.error ?? `The photo search couldn't be reached (${res.status})`)
  return data.photos
}

/** A found photo, fetched (through the server: the libraries' files can't
 *  all be read from this page directly) and ready to use. */
export async function fetchPhoto(p: FoundPhoto): Promise<RefMedia> {
  const res = await fetch('/api/refs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'image', url: p.full }) })
  if (!res.ok) throw new Error("Couldn't download that photo")
  const blob = await res.blob()
  const bmp = await createImageBitmap(blob)
  const m: RefMedia = { type: 'image', blob, name: p.id, w: bmp.width, h: bmp.height, in: 0, dur: 0, credit: p.credit, link: p.link }
  bmp.close()
  return m
}

// ---- The user's own files ----------------------------------------------------------

export async function imageMedia(file: Blob, name: string): Promise<RefMedia> {
  const bmp = await createImageBitmap(file)
  const m: RefMedia = { type: 'image', blob: file, name, w: bmp.width, h: bmp.height, in: 0, dur: 0, own: true }
  bmp.close()
  return m
}

export async function videoInfo(file: Blob): Promise<{ w: number; h: number; dur: number }> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const vt = await input.getPrimaryVideoTrack()
    if (!vt) throw new Error('That file has no video.')
    return { w: vt.displayWidth, h: vt.displayHeight, dur: await input.computeDuration() }
  } finally {
    input.dispose()
  }
}

/** The sound of `file` as mono at ~11 kHz (the first `max` s). */
async function monoOf(file: Blob, max = 600): Promise<{ x: Float32Array; sr: number } | null> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const at = await input.getPrimaryAudioTrack()
    if (!at || !(await at.canDecode())) return null
    const step = Math.max(1, Math.floor(at.sampleRate / 11025))
    const sr = at.sampleRate / step
    const parts: Float32Array[] = []
    let n = 0
    for await (const { buffer } of new AudioBufferSink(at).buffers(0, max)) {
      const nc = buffer.numberOfChannels
      const chs = Array.from({ length: nc }, (_, c) => buffer.getChannelData(c))
      const m = Math.floor(buffer.length / step)
      const d = new Float32Array(m)
      for (let i = 0; i < m; i++) {
        let s = 0
        for (let j = 0; j < step; j++) for (let c = 0; c < nc; c++) s += chs[c][i * step + j]
        d[i] = s / (step * nc)
      }
      parts.push(d)
      n += m
    }
    const x = new Float32Array(n)
    let o = 0
    for (const p of parts) {
      x.set(p, o)
      o += p.length
    }
    return { x, sr }
  } finally {
    input.dispose()
  }
}

// ---- Finding a film's scene ------------------------------------------------------------

/** Where in `file` (`dur` s) the scene `slot` names is: Gemini looks at a
 *  frame every few seconds (signed in; metered by actual usage); else the most intense
 *  part by its sound. Best first. */
export async function findScene(file: Blob, dur: number, slot: RefSlot, len: number): Promise<{ at: number[]; how: 'ai' | 'sound' }> {
  const step = Math.max(1, dur / 60)
  const times: number[] = []
  for (let t = step / 2; t < dur - 0.2; t += step) times.push(+t.toFixed(2))
  try {
    const jpegs = await grabFrames(file, times, 256)
    const frames = times.flatMap((t, i) => (jpegs[i] ? [{ t, jpeg: jpegs[i]! }] : []))
    const res = await fetch('/api/refs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'locate', subject: slot.subject, title: slot.title, quote: slot.quote, frames }) })
    const data = (await res.json().catch(() => ({}))) as { at?: number[]; tokens?: number; error?: string }
    if (!res.ok || !data.at?.length) throw new Error(data.error ?? 'no answer')
    if (typeof data.tokens === 'number') setTokens(data.tokens)
    // (its frame starts the scene a little before)
    return { at: data.at.map((t) => Math.max(0, Math.min(dur - len, t - len * 0.3))), how: 'ai' }
  } catch {
    const mono = await monoOf(file)
    return { at: mono ? bestParts(features(mono.x, mono.sr), len, 0) : [Math.max(0, (dur - len) / 2)], how: 'sound' }
  }
}

/** A song's chorus in `file`: best first. */
export async function findChorus(file: Blob, len: number): Promise<number[]> {
  const mono = await monoOf(file)
  return mono ? bestParts(features(mono.x, mono.sr), len, 2) : [0]
}

// ---- Cutting it down ---------------------------------------------------------------------

/** The part `at..at+len` of `file` (with SLACK either side), as a small MP4
 *  (at most 1280 px), so the draft keeps only what's used. */
export async function cutClip(file: Blob, name: string, at: number, len: number, total: number, onProgress?: (p: number) => void): Promise<RefMedia> {
  const a = Math.max(0, at - SLACK)
  const b = Math.min(total, at + len + SLACK)
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const vt = await input.getPrimaryVideoTrack()
    if (!vt) throw new Error('That file has no video.')
    const k = Math.min(1, 1280 / Math.max(vt.displayWidth, vt.displayHeight))
    const w = Math.max(2, Math.round((vt.displayWidth * k) / 2) * 2)
    const h = Math.max(2, Math.round((vt.displayHeight * k) / 2) * 2)
    const vc = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1', 'hevc'], { width: w, height: h })
    if (!vc) throw new Error("This browser can't make video clips.")
    const ac = await getFirstEncodableAudioCodec(['aac', 'opus'])
    const target = new BufferTarget()
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
    const conv = await Conversion.init({
      input,
      output,
      trim: { start: a, end: b },
      video: { width: w, height: h, fit: 'contain', codec: vc, bitrate: 2_500_000, forceTranscode: true },
      ...(ac ? { audio: { codec: ac, bitrate: 128_000 } } : { audio: { discard: true } }),
    })
    if (!conv.isValid) throw new Error("That clip can't be read in this browser.")
    if (onProgress) conv.onProgress = onProgress
    await conv.execute()
    const blob = new Blob([target.buffer!], { type: 'video/mp4' })
    return { type: 'video', blob, name, w, h, in: at - a, dur: b - a, own: true }
  } finally {
    input.dispose()
  }
}

// ---- Pictures to draw ----------------------------------------------------------------

const bitmaps = new WeakMap<Blob, ImageBitmap | Promise<ImageBitmap | null> | null>()

/** A still's picture (null until it's loaded: `onReady` then). */
export function stillOf(blob: Blob, onReady?: () => void): ImageBitmap | null {
  const got = bitmaps.get(blob)
  if (got instanceof ImageBitmap) return got
  if (got === undefined) {
    const p = createImageBitmap(blob).then(
      (b) => (bitmaps.set(blob, b), onReady?.(), b),
      () => (bitmaps.set(blob, null), null),
    )
    bitmaps.set(blob, p)
  }
  return null
}

/** For the export: each video slot's frames, read in order as the export
 *  moves through the source (each slot's clip from its `in`). */
export class RefFrames {
  private open = new Map<number, { input: Input; it: AsyncGenerator<WrappedCanvas, void, unknown>; cur: WrappedCanvas | null; next: WrappedCanvas | null; done: boolean }>()

  async at(r: RefSlot, t: number, maxW: number): Promise<RefPicture> {
    const m = r.media
    if (!m || m.type !== 'video') return null
    const local = m.in + (t - r.start)
    let s = this.open.get(r.id)
    // (gone back: a cold open, a part played backwards — read it again from there)
    if (s && s.cur && local < s.cur.timestamp - 0.1) {
      this.close(r.id)
      s = undefined
    }
    if (!s) {
      const input = new Input({ source: new BlobSource(m.blob), formats: ALL_FORMATS })
      const vt = await input.getPrimaryVideoTrack()
      if (!vt) return null
      const k = Math.min(1, maxW / vt.displayWidth)
      const sink = new CanvasSink(vt, { width: Math.round(vt.displayWidth * k), height: Math.round(vt.displayHeight * k), fit: 'fill', poolSize: 3 })
      s = { input, it: sink.canvases(Math.max(0, local - 0.05)), cur: null, next: null, done: false }
      this.open.set(r.id, s)
    }
    // (the frame showing then: the last one starting by then)
    for (;;) {
      if (!s.next && !s.done) {
        const n = await s.it.next()
        if (n.done) s.done = true
        else s.next = n.value
      }
      if (s.next && (s.next.timestamp <= local + 1e-3 || !s.cur)) {
        s.cur = s.next
        s.next = null
        continue
      }
      break
    }
    if (t >= r.end - 1 / 120) this.close(r.id)
    return s.cur ? { img: s.cur.canvas as CanvasImageSource, w: s.cur.canvas.width, h: s.cur.canvas.height } : null
  }

  private close(id: number) {
    const s = this.open.get(id)
    if (!s) return
    this.open.delete(id)
    void s.it.return(undefined)
    s.input.dispose()
  }

  dispose() {
    for (const id of [...this.open.keys()]) this.close(id)
  }
}

const cards = new Map<string, Promise<HTMLCanvasElement>>()

/** A slot's title card: the show's insert card naming what it is (made once
 *  for each text). */
export function refCard(r: RefSlot): Promise<HTMLCanvasElement> {
  const text = cardText(r)
  let p = cards.get(text)
  if (!p) {
    // (a song: the card's own record; else the kind's icon, big, where its picture goes)
    p = (r.kind === 'mv' ? Promise.resolve(undefined) : iconPicture(refKind(r.kind).icon)).then((photo) => cardImage({ text, badge: 'none', photo }).then((c) => c.img))
    p.catch(() => cards.delete(text))
    cards.set(text, p)
  }
  return p
}

async function iconPicture(icon: string): Promise<Blob | undefined> {
  const c = document.createElement('canvas')
  c.width = 1060
  c.height = 840
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 0, 840)
  g.addColorStop(0, '#1b1640')
  g.addColorStop(1, '#0b0818')
  x.fillStyle = g
  x.fillRect(0, 0, 1060, 840)
  x.font = '360px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(icon, 530, 440)
  return new Promise((ok) => c.toBlob((b) => ok(b ?? undefined), 'image/png'))
}
