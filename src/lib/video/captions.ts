import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from 'mediabunny'
import type { CaptionOut, Chunk } from './captionWorker'

// Captions made from what's said in the clip (on a computer: the model is
// big, and slow on a phone). The clip's sound at 16 kHz goes to a worker
// running Whisper; what comes back is cut into short lines, timed in the
// clip's own seconds.

const SR = 16000

/** The clip's sound from `start` to `end` (seconds), mono, 16 kHz. */
export async function speechAudio(file: Blob, start: number, end: number): Promise<Float32Array | null> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const at = await input.getPrimaryAudioTrack()
    if (!at || !(await at.canDecode())) return null
    const n = Math.ceil((end - start) * SR)
    const out = new Float32Array(n)
    for await (const { buffer, timestamp } of new AudioBufferSink(at).buffers(start, end)) {
      const sr = buffer.sampleRate
      const chans = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c))
      const m = Math.floor((buffer.length * SR) / sr)
      const k0 = Math.round((timestamp - start) * SR)
      for (let j = 0; j < m; j++) {
        const k = k0 + j
        if (k < 0) continue
        if (k >= n) break
        const q = Math.min(buffer.length - 1, Math.round((j * sr) / SR))
        let v = 0
        for (const ch of chans) v += ch[q]
        out[k] = v / chans.length
      }
    }
    return out
  } finally {
    input.dispose()
  }
}

export interface CaptionLine {
  text: string
  start: number
  end: number
  /** the speaker's voice print, where it was taken (captionWorker) */
  voice?: number[]
  /** the mood the speech model heard in the voice (e.g. HAPPY), and a sound event (e.g. Laughter) */
  mood?: string
  event?: string
  /** how sure the speech model was of the line's least sure word (0–1), and that word */
  conf?: number
  weak?: string
}

const wide = (s: string) => /[　-鿿가-힯＀-￯]/.test(s)

/** Where a line may break: between words (never inside one: 中奖, 一百万
 *  stay whole), as character offsets, 0 and the end included. Chinese /
 *  Japanese / Korean words are found with the browser's word breaker. */
function breaks(text: string): number[] {
  const out = new Set<number>([0, text.length])
  if (wide(text) && typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    for (const s of new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)) out.add(s.index)
    // (a number is one word: no break inside 一百万 / 3000, one before it)
    const num = /[0-9０-９.一二两三四五六七八九十百千万亿零几]+/g
    for (let m; (m = num.exec(text)); ) {
      for (let i = m.index + 1; i < m.index + m[0].length; i++) out.delete(i)
      out.add(m.index)
    }
    // (nor before a word that only follows: 了 的 吗 呢 吧 啊 呀 嘛 么, or a mark)
    for (const i of [...out]) if (i > 0 && i < text.length && /[了的吗呢吧啊呀嘛么着过，。！？、,.!?…~～]/.test(text[i])) out.delete(i)
  } else for (let i = 0; i < text.length; i++) if (text[i] === ' ') out.add(i + 1)
  return [...out].sort((x, y) => x - y)
}

const CLAUSE = /^(因为|所以|但是|可是|不过|然后|而且|如果|其实|结果|还是|就是说|大家|我们|你们|他们|because|but|so|and then|if)/i

/** `text` in as few parts as fit `max` characters, as even as can be, cut
 *  only between words (a word longer than `max` goes whole). */
export function splitAtWords(text: string, max: number): string[] {
  text = text.trim()
  if (text.length <= max) return [text]
  const at = breaks(text)
  const n = Math.ceil(text.length / max)
  const parts: string[] = []
  let from = 0
  for (let k = 1; k < n && from < text.length; k++) {
    const left = text.length - from
    const want = from + left / (n - k + 1)
    // the break nearest an even share that keeps the part within max (a
    // little further off is fine where a new clause starts: 因为, 但是, 大家…)
    const cost = (b: number) => Math.abs(b - want) - (CLAUSE.test(text.slice(b)) ? 3 : 0)
    // (and leaves no more than the parts still to come can hold)
    const fits = (b: number) => b > from && b - from <= max && text.length - b <= max * (n - k)
    let best = -1
    for (const b of at) if (fits(b) && (best < 0 || cost(b) < cost(best))) best = b
    if (best < 0) best = at.find((b) => b > from) ?? text.length
    parts.push(text.slice(from, best).trim())
    from = best
  }
  if (from < text.length) {
    const rest = text.slice(from).trim()
    // (what's left still too long: on with it)
    parts.push(...(rest.length > max && rest.length < text.length ? splitAtWords(rest, max) : [rest]))
  }
  return parts.filter(Boolean)
}

const cosine = (a: number[], b: number[]) => {
  let d = 0, x = 0, y = 0
  for (let i = 0; i < a.length; i++) {
    d += a[i] * b[i]
    x += a[i] * a[i]
    y += b[i] * b[i]
  }
  return d / Math.sqrt(x * y || 1)
}

/** What was said, as whole sentences where they fit (up to ~18 characters
 *  of Chinese / Japanese / Korean, ~42 otherwise): the model's pieces end
 *  at every comma, so pieces that run on (close together, the sentence
 *  not ended, the same voice where both have a print) are put back
 *  together; a sentence too long for one line is cut between words, into
 *  even parts, each with its share of the time. `offset`: where the audio
 *  started in the clip. */
export function captionLines(chunks: Chunk[], offset: number, total: number): CaptionLine[] {
  type Run = { text: string; s: number; e: number; voice?: number[]; mood?: string; event?: string; conf?: number; weak?: string }
  // (the less sure of two: a joined line is as doubtful as its weakest word)
  const sureness = (c: { conf?: number; weak?: string }) => (c.conf !== undefined ? { conf: c.conf, ...(c.weak ? { weak: c.weak } : {}) } : {})
  const runs: Run[] = []
  chunks.forEach((c, i) => {
    const text = c.text.trim()
    if (!text) return
    const s = c.timestamp[0]
    const e = c.timestamp[1] ?? chunks[i + 1]?.timestamp[0] ?? Math.min(total, s + 3)
    const last = runs[runs.length - 1]
    const max = wide(text) ? 18 : 42
    const joined = last && (wide(text) ? last.text.replace(/[，、,]$/, ' ') + text : `${last.text} ${text}`)
    if (
      last &&
      !/[。！？!?.…]$/.test(last.text) &&
      s - last.e < 0.35 &&
      joined!.replace(/[，。！？、,.!?\s]/g, '').length <= max &&
      !(last.voice && c.voice && cosine(last.voice, c.voice) < 0.5)
    ) {
      // (the longer piece's print stands for both)
      const voice = !last.voice || (c.voice && e - s > last.e - last.s) ? c.voice ?? last.voice : last.voice
      const weaker = c.conf !== undefined && (last.conf === undefined || c.conf < last.conf) ? sureness(c) : {}
      Object.assign(last, { text: joined, e, voice, mood: last.mood ?? c.mood, event: last.event ?? c.event, ...weaker })
    } else runs.push({ text, s, e, ...(c.voice ? { voice: c.voice } : {}), ...(c.mood ? { mood: c.mood } : {}), ...(c.event ? { event: c.event } : {}), ...sureness(c) })
  })
  const out: CaptionLine[] = []
  for (const r of runs) {
    // (commas inside a line: a space, as captions write them; none at the end)
    const text = (wide(r.text) ? r.text.replace(/[，、,]\s*/g, ' ') : r.text).replace(/[，。、,.\s]+$/, '').trim()
    if (!text) continue
    const parts = splitAtWords(text, wide(text) ? 18 : 42)
    const len = parts.reduce((a, p) => a + p.length, 0)
    let t = r.s
    for (const p of parts) {
      const d = ((r.e - r.s) * p.length) / len
      // (the weak word goes with the part it's in; the other parts are taken as sure)
      const weak = r.conf !== undefined && (!r.weak || p.includes(r.weak) || parts.length === 1) ? sureness(r) : r.conf !== undefined ? { conf: 1 } : {}
      out.push({ text: p, start: offset + t, end: offset + Math.max(t + 0.3, t + d), ...(r.voice ? { voice: r.voice } : {}), ...(r.mood ? { mood: r.mood } : {}), ...(r.event ? { event: r.event } : {}), ...weak })
      t += d
    }
  }
  return out
}

/** A caption line as the short bursts short-video captions pop up in:
 *  each phrase (between commas / spaces) whole where it's up to 10
 *  characters of Chinese / Japanese / Korean (else 4 words), longer ones
 *  cut between words into even parts; each with its share of the line's
 *  time. */
export function popPhrases(l: CaptionLine): CaptionLine[] {
  const text = l.text.trim()
  const parts: string[] = []
  if (wide(text)) {
    for (const bit of text.split(/[，。！？、,.!?\s]+/).filter(Boolean)) parts.push(...splitAtWords(bit, 10))
  } else {
    const words = text.split(/\s+/).filter(Boolean)
    const n = Math.ceil(words.length / 4)
    const each = Math.ceil(words.length / n)
    for (let i = 0; i < words.length; i += each) parts.push(words.slice(i, i + each).join(' ').replace(/[,.]$/, ''))
  }
  if (parts.length < 2) return [{ ...l, text: parts[0] ?? text }]
  const len = parts.reduce((a, p) => a + p.length, 0)
  let t = l.start
  return parts.map((p) => {
    const d = ((l.end - l.start) * p.length) / len
    const out = { ...l, text: p, start: t, end: t + d }
    t += d
    return out
  })
}

/** A line that's nothing but um, uh, er (嗯、呃、啊…): cut, not captioned. */
export const isFiller = (text: string) => {
  const t = text.toLowerCase().replace(/[\s，。！？、,.!?…~～-]/g, '')
  return !!t && /^(嗯|呃|额|啊|哦|唔|噢|诶|欸|那个|就是|um+|uh+|er+|ah+|hmm+|mm+)+$/.test(t)
}

/** Captions checked in the caption studio, handed to the video editor
 *  with the clip they're for: the editor takes them as they are (in the
 *  clip's seconds; `voice` marks the speaker: one number per speaker),
 *  in place of listening again, for as long as it has that clip open. */
let handed: { file: Blob; chunks: Chunk[] } | null = null
export const handCaptions = (file: Blob, chunks: Chunk[]) => void (handed = { file, chunks })
/** The captions handed over for `file`, if any. */
export const handedCaptions = (file: Blob): Chunk[] | null => (handed?.file === file ? handed.chunks : null)

/** The speech model in its worker (made once, kept: the model stays loaded). */
let worker: Worker | null = null
export function transcribe(audio: Float32Array, language: string | null, onStatus: (m: CaptionOut) => void, onLaugh?: (score: Float32Array) => void, voices = !!onLaugh): Promise<Chunk[]> {
  worker ??= new Worker(new URL('./captionWorker.ts', import.meta.url), { type: 'module' })
  const w = worker
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<CaptionOut>) => {
      const m = e.data
      if (m.type === 'done') {
        if (m.laugh) onLaugh?.(m.laugh)
        resolve(m.chunks)
      }
      else if (m.type === 'error') reject(new Error(m.message))
      else onStatus(m)
    }
    w.onerror = (e) => reject(new Error(e.message || 'Captions failed'))
    // (the show's auto edit also wants laughs; it and the captions' speaker avatars, who's talking)
    w.postMessage({ type: 'run', audio, language, laughs: !!onLaugh, voices }, [audio.buffer])
  })
}
