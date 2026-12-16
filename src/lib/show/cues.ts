// The clip's sound, read for the show's auto edit: how loud it is moment to
// moment, where someone laughs (louder than talk, pulsing ha-ha-ha), loud
// outbursts, and the pauses nobody talks in. All on the device, from the
// 16 kHz mono sound the captions already decode. And the few frames the
// Gemini picker gets to see.
//
// ponytail: plain loudness rules, untuned on a real episode (speech pulses
// too, so a laugh must also be louder than talk). Upgrade path: tune on real
// episodes, or a small laughter model.

import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny'

/** The sound's step (s). */
export const HOP = 0.05

export interface Sound {
  /** where the sound starts, in the clip (s) */
  t0: number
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
