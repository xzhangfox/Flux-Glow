import { AudioBufferSink, AudioSample, type InputAudioTrack } from 'mediabunny'
import type { Range } from './cuts'
import { duckAt, type SoundClip } from './sounds'
import { Stretch } from './stretch'
import type { TimeMap } from './timemap'
import { dipAt } from './refs'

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
  /** The whole mix turned up or down by this (to TARGET_LUFS); 1 if unset. */
  gain?: number
  /** The whole video played this much faster (1.2: 20% faster), voices at
   *  their own pitch; 1 if unset. */
  pace?: number
  /** Where the clip's own sound dips (source seconds): under a reference
   *  clip's sound (refs.ts). */
  dips?: { start: number; end: number; level: number }[]
}

/** Nothing to do: the sound can be carried over as it is. */
export const plainAudio = (e: AudioEdit, map: TimeMap) => (e.pace ?? 1) === 1 && Math.abs(e.volume - 1) < 1e-3 && Math.abs((e.gain ?? 1) - 1) < 1e-3 && !e.sounds.length && !e.cuts.length && !e.dips?.length && map.simple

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
function addSounds(out: Float32Array, m: number, nc: number, sr: number, o0: number, data: Laid[], gain = 1) {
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
      const f = (s.fade ? Math.min(1, rel / s.fade, (s.len - rel) / s.fade) : 1) * (s.clip.duck ? duckAt(s.clip.duck, rel) : 1)
      const v = (s.ch[j] + (s.ch[j + 1] - s.ch[j]) * (x - j)) * g * f
      for (let c = 0; c < nc; c++) out[c * m + i] += v
    }
  }
  // (turned to the target loudness, then peaks rounded off softly above
  // -2 dB rather than clipped)
  for (let i = 0; i < out.length; i++) {
    const x = out[i] * gain
    const a = Math.abs(x)
    out[i] = a <= 0.8 ? x : Math.sign(x) * (0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2))
  }
}

/** `startTs`: source time of the output's start (the trim's start). */
export function audioProcessor(e: AudioEdit, startTs: number, map: TimeMap, intro: IntroSound | null = null) {
  const mix = mixer(e, startTs, map, intro)
  const pace = e.pace ?? 1
  return pace === 1 ? mix : paced(mix, pace)
}

/** The finished mix played `pace` times as fast, at its own pitch: each
 *  piece laid on the one before (gaps silent), stretched as it comes. */
function paced(mix: (s: AudioSample) => AudioSample[] | null, pace: number) {
  let st: Stretch | null = null
  let at = 0 // (mix samples taken in)
  let made = 0 // (samples sent out)
  // ponytail: the last ~30 ms of the stretch stay in it (the converter says no "end"); upgrade: flush on its last piece
  return (sample: AudioSample): AudioSample[] | null => {
    const pieces = mix(sample)
    if (!pieces) return null
    const outs: AudioSample[] = []
    for (const p of pieces) {
      const sr = p.sampleRate
      const nc = p.numberOfChannels
      st ??= new Stretch(pace, sr, nc)
      const n = p.numberOfFrames
      const k0 = Math.round(p.timestamp * sr)
      const ch = Array.from({ length: nc }, (_, c) => {
        const d = new Float32Array(n)
        p.copyTo(d, { planeIndex: c, format: 'f32-planar' })
        return d
      })
      p.close()
      // (a gap before it: silence; an overlap: its start dropped)
      const gap = k0 - at
      const parts = gap > 0 ? [ch.map(() => new Float32Array(gap)), ch] : [ch.map((d) => d.subarray(Math.min(n, -gap)))]
      for (const part of parts) {
        if (!part[0].length) continue
        at += part[0].length
        const o = st.push(part)
        const m = o[0].length
        if (!m) continue
        const data = new Float32Array(m * nc)
        o.forEach((d, c) => data.set(d, c * m))
        outs.push(new AudioSample({ data, format: 'f32-planar', numberOfChannels: nc, sampleRate: sr, timestamp: made / sr }))
        made += m
      }
    }
    return outs.length ? outs : null
  }
}

function mixer(e: AudioEdit, startTs: number, map: TimeMap, intro: IntroSound | null) {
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
      addSounds(out, m, nc, sr, 0, data.filter((x) => x.clip.start >= s0 && x.clip.start < s1).map((x) => ({ ...x, at: x.clip.start - s0 })), e.gain)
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
        const dips = e.dips?.filter((d) => d.start < sp.s1 + 0.2 && d.end > sp.s0 - 0.2) ?? []
        for (let c = 0; c < nc; c++)
          for (let i = 0; i < m && from + i < n; i++) out[c * m + i] = s[c * n + from + i] * e.volume * (dips.length ? dipAt(dips, sp.s0 + i / sr) : 1)
      }
      // (a part played backwards is silent: laid down in order, as the
      // output's sound has to be)
      const o0 = sp.seg.rev ? sp.seg.o0 + (sp.s0 - sp.seg.s0) / sp.seg.rate : sp.o0
      addSounds(out, m, nc, sr, o0, data, e.gain)
      outs.push(new AudioSample({ data: out, format: 'f32-planar', numberOfChannels: nc, sampleRate: sr, timestamp: o0 }))
    }
    outs.sort((a, b) => a.timestamp - b.timestamp)
    return outs.length ? outs : null
  }
}

/** Loudness streaming apps play at (LUFS): quieter videos get turned up
 *  by them, louder ones down, so a video made at this level sounds as made. */
export const TARGET_LUFS = -14

/** BS.1770 K-weighting at `sr`: a high shelf (+4 dB above ~1.5 kHz), then a
 *  high-pass at ~38 Hz. Biquad coefficients [b0 b1 b2 a1 a2]. */
function kWeights(sr: number): [number[], number[]] {
  const shelf = (() => {
    const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196
    const K = Math.tan((Math.PI * f0) / sr), Vh = 10 ** (G / 20), Vb = Vh ** 0.4996667741545416
    const a0 = 1 + K / Q + K * K
    return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]
  })()
  const hp = (() => {
    const f0 = 38.13547087602444, Q = 0.5003270373238773
    const K = Math.tan((Math.PI * f0) / sr)
    const a0 = 1 + K / Q + K * K
    return [1 / a0, -2 / a0, 1 / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]
  })()
  return [shelf, hp]
}

/** BS.1770 integrated loudness, measured as the sound streams through
 *  (`push` each piece in order), so a long clip needn't be held at once. */
export class LoudnessMeter {
  private f: [number[], number[]]
  private st: Float64Array[] = []
  private hop: number
  private acc = 0
  private k = 0
  private hops: number[] = []
  constructor(sr: number) {
    this.f = kWeights(sr)
    this.hop = Math.round(sr * 0.1)
  }
  /** Planar channels of equal length (two at most count, weighted equally). */
  push(ch: Float32Array[]) {
    const [f1, f2] = this.f
    const n = ch[0]?.length ?? 0
    const sq = new Float64Array(n)
    ch.slice(0, 2).forEach((d, c) => {
      const s = (this.st[c] ??= new Float64Array(6))
      let [x1, x2, y1, y2, z1, z2] = s
      for (let i = 0; i < n; i++) {
        const x = d[i]
        const y = f1[0] * x + f1[1] * x1 + f1[2] * x2 - f1[3] * y1 - f1[4] * y2
        x2 = x1; x1 = x
        const z = f2[0] * y + f2[1] * y1 + f2[2] * y2 - f2[3] * z1 - f2[4] * z2
        y2 = y1; y1 = y
        z2 = z1; z1 = z
        sq[i] += z * z
      }
      s.set([x1, x2, y1, y2, z1, z2])
    })
    for (let i = 0; i < n; i++) {
      this.acc += sq[i]
      if (++this.k === this.hop) {
        this.hops.push(this.acc)
        this.acc = 0
        this.k = 0
      }
    }
  }
  /** LUFS so far; -Infinity for silence or under 0.4 s. */
  get lufs(): number {
    const h = this.hops
    const ms: number[] = []
    for (let b = 0; b + 3 < h.length; b++) ms.push((h[b] + h[b + 1] + h[b + 2] + h[b + 3]) / (4 * this.hop))
    const L = (m: number) => -0.691 + 10 * Math.log10(m)
    const gated = (min: number) => {
      let s = 0
      let k = 0
      for (const m of ms) if (L(m) > min) { s += m; k++ }
      return k ? s / k : 0
    }
    const abs = gated(-70)
    if (!abs) return -Infinity
    const rel = gated(L(abs) - 10)
    return rel ? L(rel) : -Infinity
  }
}

/** Integrated loudness (LUFS) of planar channels at `sr`. */
export function loudnessOf(ch: Float32Array[], sr: number): number {
  const m = new LoudnessMeter(sr)
  m.push(ch)
  return m.lufs
}

/** The gain that brings the clip's own sound (source `s0..s1`, at
 *  `volume`) to TARGET_LUFS: within ±12 dB, and 1 when it's within 1 dB
 *  already or can't be read. */
export async function loudnessGain(track: InputAudioTrack, s0: number, s1: number, volume: number): Promise<number> {
  if (volume <= 0 || !(await track.canDecode())) return 1
  const meter = new LoudnessMeter(track.sampleRate)
  for await (const { buffer } of new AudioBufferSink(track).buffers(s0, s1)) {
    meter.push(Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, c) => buffer.getChannelData(c).map((x) => x * volume)))
  }
  const L = meter.lufs
  if (!Number.isFinite(L) || Math.abs(L - TARGET_LUFS) < 1) return 1
  return 10 ** (Math.max(-12, Math.min(12, TARGET_LUFS - L)) / 20)
}
