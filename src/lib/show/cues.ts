// The clip's sound, read for the show's auto edit: how loud it is moment to
// moment, where someone laughs (louder than talk, pulsing ha-ha-ha), loud
// outbursts, and the pauses nobody talks in. All on the device, from the
// 16 kHz mono sound the captions already decode. And the few frames the
// Gemini picker gets to see.
//
// Laughs come from a small sound-event model (CED mini, AudioSet classes,
// public/models/, run in the captions worker: laughFeatures + laughsFrom);
// the loudness rule in `laughs` is the fallback where it can't run.

import { AdtsOutputFormat, ALL_FORMATS, AudioSample, AudioSampleSource, BlobSource, BufferTarget, CanvasSink, canEncodeAudio, Input, OggOutputFormat, Output, Quality } from 'mediabunny'

/** The sound's step (s). */
export const HOP = 0.05

export interface Sound {
  /** where the sound starts, in the clip (s) */
  t0: number
  /** laughs the model heard (else the loudness rule's) */
  laughs?: Span[]
  /** loudness every HOP (dB) */
  level: Float32Array
  /** a quiet stretch's level, and talk's (dB) */
  floor: number
  talk: number
}

export interface Span {
  start: number
  end: number
  /** 0..1 */
  strength: number
}

/** The loudness of `audio` (mono, `sr` Hz, starting at `t0` in the clip). */
export function soundOf(audio: Float32Array, t0: number, sr = 16000): Sound {
  const step = Math.round(sr * HOP)
  const n = Math.max(1, Math.floor(audio.length / step))
  const level = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let e = 0
    for (let j = i * step; j < (i + 1) * step && j < audio.length; j++) e += audio[j] * audio[j]
    level[i] = 10 * Math.log10(e / step + 1e-10)
  }
  const sorted = Float32Array.from(level).sort()
  const at = (q: number) => sorted[Math.min(n - 1, Math.floor(q * n))]
  return { t0, level, floor: at(0.1), talk: at(0.7) }
}

/** Runs of frames where `on(i)` holds, at least `min` s long, as spans. */
function runs(s: Sound, on: (i: number) => boolean, min: number, strength: (a: number, b: number) => number): Span[] {
  const out: Span[] = []
  for (let i = 0; i < s.level.length; ) {
    if (!on(i)) {
      i++
      continue
    }
    let j = i
    while (j < s.level.length && on(j)) j++
    if ((j - i) * HOP >= min) out.push({ start: s.t0 + i * HOP, end: s.t0 + j * HOP, strength: strength(i, j) })
    i = j
  }
  return out
}

/** Laughs: a second or so louder than talk whose loudness pulses 3–7 times
 *  a second, regular (ha-ha-ha). */
export function laughs(s: Sound): Span[] {
  const W = 20 // a second of frames
  const score = new Float32Array(s.level.length)
  for (let i = 0; i + W <= s.level.length; i += 2) {
    let m = 0
    for (let k = i; k < i + W; k++) m += s.level[k]
    m /= W
    if (m < s.talk + 2) continue
    let v = 0
    for (let k = i; k < i + W; k++) v += (s.level[k] - m) ** 2
    if (v / W < 9) continue // (a steady sound: not ha-ha-ha)
    // (how alike the loudness is to itself a beat later: 0.15–0.3 s)
    let best = 0
    for (let L = 3; L <= 6; L++) {
      let c = 0
      for (let k = i; k + L < i + W; k++) c += (s.level[k] - m) * (s.level[k + L] - m)
      best = Math.max(best, c / ((W - L) * (v / W)))
    }
    if (best > 0.45) for (let k = i; k < i + W; k++) score[k] = Math.max(score[k], best)
  }
  return runs(s, (i) => score[i] > 0, 0.75, (a, b) => Math.min(1, Math.max(...score.subarray(a, b))))
}

// The laughter model (CED, github.com/RicherMans/CED, Apache-2.0): 1 s of
// 16 kHz sound in, 64 mel bands every 10 ms (Kaldi-style fbank, 32 ms Hann
// frames, power, dB), AudioSet's 527 classes out. Checked against
// sherpa-onnx's own features on a real episode (probabilities within 0.015).
export const LAUGH_WIN = 16000
/** step between the windows (s) */
export const LAUGH_HOP = 0.5
/** AudioSet: laughter, baby laughter, giggle, snicker, belly laugh, chuckle */
export const LAUGH_CLASSES = [16, 17, 18, 19, 20, 21]
const N = 512
const SHIFT = 160
const melOf = (f: number) => 1127 * Math.log(1 + f / 700)
let bank: { lo: number; hi: number; w: Float32Array }[] | null = null
const hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)))
function melBank() {
  if (bank) return bank
  const lo = melOf(0)
  const d = (melOf(8000) - lo) / 65
  bank = []
  for (let b = 0; b < 64; b++) {
    const l = lo + b * d
    const c = l + d
    const r = c + d
    const w = new Float32Array(N / 2)
    for (let i = 0; i < N / 2; i++) {
      const m = melOf((i * 16000) / N)
      w[i] = m > l && m <= c ? (m - l) / (c - l) : m > c && m < r ? (r - m) / (r - c) : 0
    }
    const a = w.findIndex((x) => x > 0)
    const z = w.subarray(a).findIndex((x) => x === 0)
    bank.push({ lo: a, hi: z < 0 ? N / 2 : a + z, w })
  }
  return bank
}
/** In-place radix-2 FFT of N points. */
function fft(re: Float32Array, im: Float32Array) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const a = (-2 * Math.PI) / len
    for (let i = 0; i < N; i += len)
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(a * k)
        const wi = Math.sin(a * k)
        const xr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi
        const xi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr
        re[i + k + len / 2] = re[i + k] - xr
        im[i + k + len / 2] = im[i + k] - xi
        re[i + k] += xr
        im[i + k] += xi
      }
  }
}
/** The model's input for `audio` (64 × frames, band-major), frames as the
 *  model's own front end makes them (edges mirrored). */
export function laughFeatures(audio: Float32Array): Float32Array {
  const n = audio.length
  const T = Math.floor((n + SHIFT / 2) / SHIFT)
  const out = new Float32Array(64 * T)
  const re = new Float32Array(N)
  const im = new Float32Array(N)
  const mb = melBank()
  let max = -Infinity
  for (let t = 0; t < T; t++) {
    const st = t * SHIFT + SHIFT / 2 - N / 2
    for (let i = 0; i < N; i++) {
      let k = st + i
      if (k < 0) k = -k - 1
      else if (k >= n) k = 2 * n - k - 1
      re[i] = audio[k] * hann[i]
      im[i] = 0
    }
    fft(re, im)
    for (let b = 0; b < 64; b++) {
      let e = 0
      const { lo, hi, w } = mb[b]
      for (let i = lo; i < hi; i++) e += w[i] * (re[i] * re[i] + im[i] * im[i])
      const db = 10 * Math.log10(Math.max(e, 1e-10))
      out[b * T + t] = db
      if (db > max) max = db
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], max - 120)
  return out
}
/** Laughs from the model's laugh score per window (every LAUGH_HOP from
 *  `t0`): windows above `min`, merged. */
export function laughsFrom(score: Float32Array, t0: number, min = 0.25): Span[] {
  const out: Span[] = []
  for (let i = 0; i < score.length; i++) {
    if (score[i] < min) continue
    const start = t0 + i * LAUGH_HOP
    const end = start + LAUGH_WIN / 16000
    const last = out[out.length - 1]
    if (last && start <= last.end) {
      last.end = end
      last.strength = Math.max(last.strength, score[i])
    } else out.push({ start, end, strength: score[i] })
  }
  return out
}

/** Outbursts: a third of a second or more well above talk. */
export const shouts = (s: Sound): Span[] => runs(s, (i) => s.level[i] > s.talk + 8, 0.3, () => 1)

/** Pauses: at least `min` s quieter than talk. */
export function pauses(s: Sound, min = 1.2): Span[] {
  const quiet = s.floor + 0.35 * (s.talk - s.floor)
  return runs(s, (i) => s.level[i] < quiet, min, () => 1)
}

/** Frames of `file` at `times` (s), `w` px wide, as base64 JPEGs (null
 *  where there's no frame). Read as the timeline strip is (strip.ts). */
export async function grabFrames(file: Blob, times: number[], w = 320): Promise<(string | null)[]> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) return times.map(() => null)
    const height = Math.max(2, Math.round((w * track.displayHeight) / track.displayWidth))
    const sink = new CanvasSink(track, { width: w, height, fit: 'fill', poolSize: 1 })
    const out: (string | null)[] = []
    for await (const c of sink.canvasesAtTimestamps(times)) {
      const cv = c?.canvas
      const blob = !cv ? null : 'convertToBlob' in cv ? await cv.convertToBlob({ type: 'image/jpeg', quality: 0.7 }) : await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/jpeg', 0.7))
      out.push(blob ? btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer()))) : null)
    }
    return out
  } finally {
    input.dispose()
  }
}

/** The whole talk (16 kHz mono, as the captions decoded it) packed small
 *  enough to send in one request, for Gemini to listen to: Opus in Ogg
 *  (speech stays clear down to ~8 kb/s), else AAC. null where neither can be
 *  made small enough here. */
export async function speechFile(audio: Float32Array, sr = 16000, maxBytes = 3_300_000): Promise<{ blob: Blob; type: string } | null> {
  const dur = audio.length / sr
  if (!dur) return null
  const fit = Math.floor(((maxBytes * 8) / dur) * 0.9)
  const kinds = [
    { codec: 'opus' as const, rate: Math.min(24000, fit), min: 6000, sampleRate: sr, type: 'audio/ogg', format: () => new OggOutputFormat() },
    { codec: 'aac' as const, rate: Math.min(32000, fit), min: 16000, sampleRate: 48000, type: 'audio/aac', format: () => new AdtsOutputFormat() },
  ]
  for (const k of kinds) {
    if (k.rate < k.min || !(await canEncodeAudio(k.codec, { numberOfChannels: 1, sampleRate: k.sampleRate, bitrate: k.rate }))) continue
    const target = new BufferTarget()
    const out = new Output({ format: k.format(), target })
    const src = new AudioSampleSource({ codec: k.codec, quality: new Quality({ bitrate: k.rate }), transform: { sampleRate: k.sampleRate, numberOfChannels: 1 } })
    out.addAudioTrack(src)
    await out.start()
    const step = sr * 10
    for (let i = 0; i < audio.length; i += step) {
      const sample = new AudioSample({ data: audio.slice(i, i + step), format: 'f32-planar', numberOfChannels: 1, sampleRate: sr, timestamp: i / sr })
      await src.add(sample)
      sample.close()
    }
    await out.finalize()
    if (target.buffer && target.buffer.byteLength <= maxBytes) return { blob: new Blob([target.buffer], { type: k.type }), type: k.type }
  }
  return null
}
