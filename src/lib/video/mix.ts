import { AudioBufferSink, AudioSample, type InputAudioTrack } from 'mediabunny'
import type { Range } from './cuts'
import type { SoundClip } from './sounds'
import type { TimeMap } from './timemap'

// The finished video's sound: the clip's own at its chosen volume (silent
// where it's sped up, slowed, reversed or held still), with the sound
// effects and music laid in at their times in the output, and nothing from
// the parts cut out. Runs on each piece of decoded sound as the export
// converts it (mediabunny's audio `process`).

export interface AudioEdit {
  /** The clip's own sound: 0 (muted) .. 2. */
  volume: number
  sounds: { clip: SoundClip; buf: AudioBuffer }[]
  cuts: Range[]
}

/** Nothing to do: the sound can be carried over as it is. */
export const plainAudio = (e: AudioEdit, map: TimeMap) => Math.abs(e.volume - 1) < 1e-3 && !e.sounds.length && !e.cuts.length && map.simple

/** The cold open's own sound (source `s0..s1`), decoded ahead: it goes
 *  out first, before the converter's first piece. */
export interface IntroSound {
  s0: number
  s1: number
  sr: number
  ch: Float32Array[]
}

export async function introAudio(track: InputAudioTrack, s0: number, s1: number): Promise<IntroSound | null> {
  if (!(await track.canDecode())) return null
  const sr = track.sampleRate
  const n = Math.round((s1 - s0) * sr)
  const ch = Array.from({ length: track.numberOfChannels }, () => new Float32Array(n))
  for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(s0, s1)) {
    const k0 = Math.round((timestamp - s0) * sr)
    for (let c = 0; c < ch.length; c++) {
      const d = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1))
      for (let j = Math.max(0, -k0); j < d.length && k0 + j < n; j++) ch[c][k0 + j] = d[j]
    }
  }
  return { s0, s1, sr, ch }
}

type Laid = { clip: SoundClip; ch: Float32Array; rate: number; off: number; len: number; fade: number; at: number }

/** Sound effects laid into `out` (planar, `m` frames, `nc` channels at
 *  `sr`), which starts at output time `o0`. */
function addSounds(out: Float32Array, m: number, nc: number, sr: number, o0: number, data: Laid[]) {
  const dur = m / sr
  for (const s of data) {
    if (s.at + s.len <= o0 || s.at >= o0 + dur) continue
    const g = s.clip.volume
    for (let i = 0; i < m; i++) {
      const rel = o0 + i / sr - s.at
      if (rel < 0) continue
      if (rel >= s.len) break
      const x = (rel + s.off) * s.rate
      const j = Math.floor(x)
      if (j + 1 >= s.ch.length) break
      const f = s.fade ? Math.min(1, rel / s.fade, (s.len - rel) / s.fade) : 1
      const v = (s.ch[j] + (s.ch[j + 1] - s.ch[j]) * (x - j)) * g * f
      for (let c = 0; c < nc; c++) out[c * m + i] += v
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = out[i] > 1 ? 1 : out[i] < -1 ? -1 : out[i]
}

/** `startTs`: source time of the output's start (the trim's start). */
export function audioProcessor(e: AudioEdit, startTs: number, map: TimeMap, intro: IntroSound | null = null) {
  const data: Laid[] = e.sounds.map(({ clip, buf }) => ({
    clip,
    ch: buf.getChannelData(0),
    rate: buf.sampleRate,
    off: clip.offset ?? 0,
    len: Math.min(clip.length, buf.duration - (clip.offset ?? 0)),
    fade: clip.fade ?? 0,
    // (sounds run on in the output's time)
    at: map.out(clip.start),
  }))
  return (sample: AudioSample): AudioSample[] | null => {
    const sr = sample.sampleRate
    const n = sample.numberOfFrames
    const nc = sample.numberOfChannels
    const t0 = sample.timestamp + startTs
    const spans = map.spans(t0, t0 + n / sr)
    if (!spans.length) return null
    // The clip's own sound, once (planes).
    let src: Float32Array | null = null
    const own = () => {
      if (!src) {
        src = new Float32Array(n * nc)
        for (let c = 0; c < nc; c++) sample.copyTo(src.subarray(c * n, (c + 1) * n), { planeIndex: c, format: 'f32-planar' })
      }
      return src
    }
    const outs: AudioSample[] = []
    // (the cold open first: its own sound, and the sound effects that start in it)
    if (intro) {
      const { s0, s1, ch } = intro
      intro = null
      const m = Math.round((s1 - s0) * sr)
      const out = new Float32Array(m * nc)
      for (let c = 0; c < nc; c++) {
        const d = ch[Math.min(c, ch.length - 1)]
        if (d && e.volume > 0) for (let i = 0; i < m && i < d.length; i++) out[c * m + i] = d[i] * e.volume
      }
      addSounds(out, m, nc, sr, 0, data.filter((x) => x.clip.start >= s0 && x.clip.start < s1).map((x) => ({ ...x, at: x.clip.start - s0 })))
      outs.push(new AudioSample({ data: out, format: 'f32-planar', numberOfChannels: nc, sampleRate: sr, timestamp: 0 }))
    }
    for (const sp of spans) {
      const plain = !sp.seg.hold && !sp.seg.rev && sp.seg.rate === 1
      const m = Math.round((sp.o1 - sp.o0) * sr)
      if (m <= 0) continue
      const out = new Float32Array(m * nc)
      if (plain && e.volume > 0) {
        const s = own()
        const from = Math.max(0, Math.round((sp.s0 - t0) * sr))
        for (let c = 0; c < nc; c++)
          for (let i = 0; i < m && from + i < n; i++) out[c * m + i] = s[c * n + from + i] * e.volume
      }
      // (a part played backwards is silent: laid down in order, as the
      // output's sound has to be)
      const o0 = sp.seg.rev ? sp.seg.o0 + (sp.s0 - sp.seg.s0) / sp.seg.rate : sp.o0
      addSounds(out, m, nc, sr, o0, data)
      outs.push(new AudioSample({ data: out, format: 'f32-planar', numberOfChannels: nc, sampleRate: sr, timestamp: o0 }))
    }
    outs.sort((a, b) => a.timestamp - b.timestamp)
    return outs.length ? outs : null
  }
}
