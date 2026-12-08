import { ALL_FORMATS, AudioBufferSink, AudioBufferSource, BlobSource, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeAudio, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, type WrappedCanvas } from 'mediabunny'
import { outputSink } from './disk'

// Several clips made into one, with a transition between each two: done
// first, as a video of its own (picture and sound), which then opens in the
// editor like any clip. The first clip sets the size; others are fitted in
// (over a dimmed, filled copy of themselves where the shapes differ).

export type Transition = 'none' | 'fade' | 'slide' | 'zoom' | 'wipe' | 'blur'

export const TRANSITIONS: { id: Transition; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade' },
  { id: 'slide', label: 'Slide' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'wipe', label: 'Wipe' },
  { id: 'blur', label: 'Blur' },
]

/** A transition's length, seconds (shorter for a short clip). */
export const TRANS_LEN = 0.6
const FPS = 30
const RATE = 48000
const MAX_SIDE = 1920

export interface ClipInfo {
  duration: number
  width: number
  height: number
}

export async function probeClip(file: Blob): Promise<ClipInfo> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const vt = await input.getPrimaryVideoTrack()
    if (!vt) throw new Error('This file has no video.')
    return { duration: await input.computeDuration(), width: vt.displayWidth, height: vt.displayHeight }
  } finally {
    input.dispose()
  }
}

/** Where each clip starts in the joined video, each overlap, and its
 *  length. */
export function joinPlan(durations: number[], trans: Transition[]) {
  const starts: number[] = []
  const over: number[] = []
  let t = 0
  durations.forEach((d, i) => {
    starts.push(t)
    const tr = trans[i] ?? 'none'
    const next = durations[i + 1]
    const o = next === undefined || tr === 'none' ? 0 : Math.min(TRANS_LEN, d / 3, next / 3)
    over.push(o)
    t += d - o
  })
  return { starts, over, total: durations.length ? starts[starts.length - 1] + durations[durations.length - 1] : 0 }
}

/** The frames of one clip, in order: the one on screen at a time. */
class Frames {
  private it: AsyncGenerator<WrappedCanvas, void, unknown>
  private cur: WrappedCanvas | null = null
  private next: WrappedCanvas | null = null
  private first = 0
  private done = false
  private input: Input
  private constructor(input: Input, it: AsyncGenerator<WrappedCanvas, void, unknown>) {
    this.input = input
    this.it = it
  }
  static async open(file: Blob) {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
    const vt = await input.getPrimaryVideoTrack()
    if (!vt) throw new Error('A clip has no video.')
    const f = new Frames(input, new CanvasSink(vt).canvases())
    const r = await f.it.next()
    f.next = r.done ? null : r.value
    f.first = f.next?.timestamp ?? 0
    return f
  }
  async at(t: number) {
    while (!this.done && this.next && this.next.timestamp - this.first <= t + 1e-3) {
      this.cur = this.next
      const r = await this.it.next()
      if (r.done) {
        this.done = true
        this.next = null
      } else this.next = r.value
    }
    return (this.cur ?? this.next)?.canvas ?? null
  }
  dispose() {
    void this.it.return(undefined)
    this.input.dispose()
  }
}

type Pic = HTMLCanvasElement | OffscreenCanvas

/** A frame, fitted in W×H: whole, over a dimmed fill where the shapes
 *  differ. */
function drawFit(ctx: CanvasRenderingContext2D, img: Pic, W: number, H: number) {
  const iw = img.width
  const ih = img.height
  const k = Math.min(W / iw, H / ih)
  if (Math.abs(iw * k - W) > 2 || Math.abs(ih * k - H) > 2) {
    const c = Math.max(W / iw, H / ih)
    ctx.save()
    // (only inside its own frame: it may be sliding past another)
    ctx.beginPath()
    ctx.rect(0, 0, W, H)
    ctx.clip()
    ctx.globalAlpha *= 0.35
    ctx.drawImage(img, (W - iw * c) / 2, (H - ih * c) / 2, iw * c, ih * c)
    ctx.restore()
  }
  ctx.drawImage(img, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k)
}

const ease = (p: number) => p * p * (3 - 2 * p)

/** Clip A going, clip B coming (p: 0 → 1). */
function drawTransition(ctx: CanvasRenderingContext2D, kind: Transition, a: Pic, b: Pic, p: number, W: number, H: number) {
  const e = ease(p)
  const layer = (img: Pic, f: () => void) => {
    ctx.save()
    f()
    drawFit(ctx, img, W, H)
    ctx.restore()
  }
  switch (kind) {
    case 'slide':
      layer(a, () => ctx.translate(-e * W, 0))
      layer(b, () => ctx.translate((1 - e) * W, 0))
      return
    case 'zoom':
      layer(a, () => {
        const s = 1 + e * 0.35
        ctx.translate(W / 2, H / 2)
        ctx.scale(s, s)
        ctx.translate(-W / 2, -H / 2)
      })
      layer(b, () => {
        const s = 1.35 - e * 0.35
        ctx.globalAlpha = e
        ctx.translate(W / 2, H / 2)
        ctx.scale(s, s)
        ctx.translate(-W / 2, -H / 2)
      })
      return
    case 'wipe':
      layer(a, () => {})
      layer(b, () => {
        ctx.beginPath()
        ctx.rect(0, 0, e * W, H)
        ctx.clip()
      })
      return
    case 'blur': {
      const r = Math.round(Math.min(W, H) * 0.03)
      layer(a, () => (ctx.filter = `blur(${Math.round(r * e)}px)`))
      layer(b, () => {
        ctx.globalAlpha = e
        ctx.filter = `blur(${Math.round(r * (1 - e))}px)`
      })
      return
    }
    default:
      layer(a, () => {})
      layer(b, () => (ctx.globalAlpha = e))
  }
}

/** The clips' sound, laid end to end (overlapping through each transition:
 *  one fading out as the next fades in). Stereo, 48 kHz. */
async function joinSound(files: Blob[], starts: number[], over: number[], durations: number[], total: number, signal?: AbortSignal) {
  const n = Math.ceil(total * RATE)
  const L = new Float32Array(n)
  const R = new Float32Array(n)
  let any = false
  for (let i = 0; i < files.length; i++) {
    if (signal?.aborted) throw new DOMException('Canceled', 'AbortError')
    const input = new Input({ source: new BlobSource(files[i]), formats: ALL_FORMATS })
    try {
      const at = await input.getPrimaryAudioTrack()
      if (!at || !(await at.canDecode())) continue
      any = true
      const fin = i > 0 ? over[i - 1] : 0
      const fout = over[i]
      const d = durations[i]
      let first: number | null = null
      for await (const { buffer, timestamp } of new AudioBufferSink(at).buffers()) {
        first ??= timestamp
        const sr = buffer.sampleRate
        const l = buffer.getChannelData(0)
        const r = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : l
        const t0 = timestamp - first
        const m = Math.floor((buffer.length * RATE) / sr)
        for (let j = 0; j < m; j++) {
          const local = t0 + j / RATE
          if (local >= d) break
          const k = Math.round((starts[i] + local) * RATE)
          if (k < 0 || k >= n) continue
          const g = Math.min(1, fin ? local / fin : 1, fout ? (d - local) / fout : 1)
          const x = (j * sr) / RATE
          const q = Math.floor(x)
          const w = x - q
          const q1 = Math.min(q + 1, buffer.length - 1)
          L[k] += (l[q] + (l[q1] - l[q]) * w) * g
          R[k] += (r[q] + (r[q1] - r[q]) * w) * g
        }
      }
    } finally {
      input.dispose()
    }
  }
  return any ? { L, R } : null
}

/** The clips as one video (MP4). */
export async function joinClips(files: Blob[], trans: Transition[], onProgress: (p: number) => void, signal?: AbortSignal): Promise<Blob> {
  const infos = await Promise.all(files.map(probeClip))
  const durations = infos.map((x) => x.duration)
  const { starts, over, total } = joinPlan(durations, trans)
  const k = Math.min(1, MAX_SIDE / Math.max(infos[0].width, infos[0].height))
  const W = Math.round((infos[0].width * k) / 2) * 2
  const H = Math.round((infos[0].height * k) / 2) * 2
  const bitrate = QUALITY_HIGH
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: W, height: H })
  if (!codec) throw new Error(`This browser can't encode video at ${W}×${H}.`)
  const sound = await joinSound(files, starts, over, durations, total, signal)
  const acodec = sound ? ((await canEncodeAudio('aac')) ? 'aac' : await getFirstEncodableAudioCodec(['opus'])) : null

  const sink = await outputSink(total * 1.2e6)
  const frames: (Frames | null)[] = files.map(() => null)
  try {
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: sink.onDisk ? false : 'in-memory' }), target: sink.target })
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    const video = new CanvasSource(canvas, { codec, bitrate })
    output.addVideoTrack(video, { frameRate: FPS })
    const audio = sound && acodec ? new AudioBufferSource({ codec: acodec, bitrate: 160_000 }) : null
    if (audio) output.addAudioTrack(audio)
    await output.start()
    const ticks = Math.max(1, Math.round(total * FPS))
    let sent = 0
    const sendSound = async (upTo: number) => {
      if (!audio || !sound) return
      const end = Math.min(sound.L.length, Math.round(upTo * RATE))
      if (end <= sent) return
      const b = new AudioBuffer({ length: end - sent, numberOfChannels: 2, sampleRate: RATE })
      b.copyToChannel(sound.L.subarray(sent, end), 0)
      b.copyToChannel(sound.R.subarray(sent, end), 1)
      sent = end
      await audio.add(b)
    }
    for (let f = 0; f < ticks; f++) {
      if (signal?.aborted) throw new DOMException('Canceled', 'AbortError')
      const t = f / FPS
      // (the clips on screen now: one, or two in a transition)
      const on: number[] = []
      for (let i = 0; i < files.length; i++) if (t >= starts[i] - 1e-6 && t < starts[i] + durations[i]) on.push(i)
      if (!on.length) on.push(files.length - 1)
      const pics: Pic[] = []
      for (const i of on) {
        frames[i] ??= await Frames.open(files[i])
        const p = await frames[i]!.at(t - starts[i])
        if (p) pics.push(p)
      }
      // (clips that are over: let go)
      for (let i = 0; i < on[0]; i++) {
        frames[i]?.dispose()
        frames[i] = null
      }
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, W, H)
      if (pics.length === 2) {
        const i = on[0]
        const p = (t - starts[i + 1]) / over[i]
        drawTransition(ctx, trans[i] ?? 'fade', pics[0], pics[1], Math.min(1, Math.max(0, p)), W, H)
      } else if (pics[0]) drawFit(ctx, pics[0], W, H)
      await video.add(t, 1 / FPS)
      if (f % FPS === 0) await sendSound(t + 1)
      onProgress((f + 1) / ticks)
    }
    await sendSound(total + 1)
    await output.finalize()
    return await sink.finish('video/mp4')
  } catch (e) {
    await sink.discard()
    throw e
  } finally {
    for (const f of frames) f?.dispose()
  }
}
