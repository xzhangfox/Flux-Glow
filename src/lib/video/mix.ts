import { AudioSample } from 'mediabunny'
import { cutAt, cutBefore, type Range } from './cuts'
import type { SoundClip } from './sounds'

// The finished video's sound: the clip's own at its chosen volume, with the
// sound effects laid in at their times, and nothing from the parts cut out
// (what's after them moves up). Runs on each piece of decoded sound as the
// export converts it (mediabunny's audio `process`).

export interface AudioEdit {
  /** The clip's own sound: 0 (muted) .. 2. */
  volume: number
  sounds: { clip: SoundClip; buf: AudioBuffer }[]
  cuts: Range[]
}

/** Nothing to do: the sound can be carried over as it is. */
export const plainAudio = (e: AudioEdit) => Math.abs(e.volume - 1) < 1e-3 && !e.sounds.length && !e.cuts.length

/** `startTs`: source time of the output's start (the trim's start). */
export function audioProcessor(e: AudioEdit, startTs: number) {
  const data = e.sounds.map(({ clip, buf }) => ({ clip, ch: buf.getChannelData(0), rate: buf.sampleRate, end: clip.start + buf.duration }))
  return (sample: AudioSample): AudioSample | null => {
    const sr = sample.sampleRate
    const n = sample.numberOfFrames
    const nc = sample.numberOfChannels
    const t0 = sample.timestamp + startTs
    const dur = n / sr
    if (cutAt(e.cuts, t0 + dur / 2)) return null
    const out = new Float32Array(n * nc)
    for (let c = 0; c < nc; c++) {
      const plane = out.subarray(c * n, (c + 1) * n)
      sample.copyTo(plane, { planeIndex: c, format: 'f32-planar' })
      if (e.volume !== 1) for (let i = 0; i < n; i++) plane[i] *= e.volume
    }
    for (const s of data) {
      if (s.end <= t0 || s.clip.start >= t0 + dur) continue
      const g = s.clip.volume
      for (let i = 0; i < n; i++) {
        const x = (t0 + i / sr - s.clip.start) * s.rate
        if (x < 0) continue
        const j = Math.floor(x)
        if (j + 1 >= s.ch.length) break
        const v = (s.ch[j] + (s.ch[j + 1] - s.ch[j]) * (x - j)) * g
        for (let c = 0; c < nc; c++) out[c * n + i] += v
      }
    }
    for (let i = 0; i < out.length; i++) out[i] = out[i] > 1 ? 1 : out[i] < -1 ? -1 : out[i]
    return new AudioSample({ data: out, format: 'f32-planar', numberOfChannels: nc, sampleRate: sr, timestamp: sample.timestamp - cutBefore(e.cuts, t0) })
  }
}
