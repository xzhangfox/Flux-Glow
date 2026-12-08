// Beats in a piece of music, for cutting to the beat: how strongly the
// sound sets off at each moment (rises in its energy, low and high), the
// tempo that best fits those onsets (60–180 BPM, by autocorrelation), and
// where on that grid the beats fall (the phase with the strongest onsets).

const HOP = 512
const WIN = 1024

export function findBeats(buf: AudioBuffer): { beats: number[]; bpm: number } {
  const sr = buf.sampleRate
  // Mono.
  const n = buf.length
  const x = new Float32Array(n)
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < n; i++) x[i] += d[i] / buf.numberOfChannels
  }
  // Energy per hop, full and low (a one-pole low-pass for the kick drum).
  const frames = Math.max(0, Math.floor((n - WIN) / HOP))
  const eFull = new Float32Array(frames)
  const eLow = new Float32Array(frames)
  let lp = 0
  const a = Math.exp((-2 * Math.PI * 150) / sr)
  const low = new Float32Array(n)
  for (let i = 0; i < n; i++) low[i] = lp = (1 - a) * x[i] + a * lp
  for (let f = 0; f < frames; f++) {
    let s = 0
    let l = 0
    for (let i = f * HOP; i < f * HOP + WIN; i++) {
      s += x[i] * x[i]
      l += low[i] * low[i]
    }
    eFull[f] = Math.log1p(s * 100)
    eLow[f] = Math.log1p(l * 100)
  }
  // Onset strength: the rise in each.
  const on = new Float32Array(frames)
  for (let f = 1; f < frames; f++) on[f] = Math.max(0, eFull[f] - eFull[f - 1]) + 1.5 * Math.max(0, eLow[f] - eLow[f - 1])
  // (less its local average: only what stands out)
  const avgW = Math.round((0.5 * sr) / HOP)
  const od = new Float32Array(frames)
  let run = 0
  for (let f = 0; f < frames; f++) {
    run += on[f] - (f >= avgW ? on[f - avgW] : 0)
    od[f] = Math.max(0, on[f] - run / Math.min(f + 1, avgW))
  }
  const fps = sr / HOP
  // (a beat may land a frame either side)
  const near = (f: number) => {
    const j = Math.round(f)
    return Math.max(od[j - 1] ?? 0, od[j] ?? 0, od[j + 1] ?? 0)
  }
  // Tempo and phase together: the grid (60–180 BPM, any start) whose ticks
  // land on the strongest onsets, over the whole song (so a fraction of a
  // BPM out shows up as drift), favouring the 90–140 most music sits in.
  let best = -1
  let bestLag = (fps * 60) / 120
  let bestPh = 0
  const fit = (bpm: number) => {
    const lag = (fps * 60) / bpm
    let top = -1
    let at = 0
    for (let ph = 0; ph < lag; ph += 1) {
      let s = 0
      for (let f = ph; f < frames; f += lag) s += near(f)
      if (s > top) {
        top = s
        at = ph
      }
    }
    return { s: top, lag, ph: at }
  }
  let raw = 0
  for (let bpm = 60; bpm <= 180; bpm += 0.25) {
    const r = fit(bpm)
    const w = Math.exp(-0.5 * (Math.log2(bpm / 118) / 0.8) ** 2)
    if (r.s * w > best) {
      best = r.s * w
      raw = r.s
      bestLag = r.lag
      bestPh = r.ph
    }
  }
  // (most music is at a whole BPM: take it if it fits as well)
  const whole = fit(Math.round((fps * 60) / bestLag))
  if (whole.s >= raw * 0.97) {
    bestLag = whole.lag
    bestPh = whole.ph
  }
  const beats: number[] = []
  for (let f = bestPh; f < frames; f += bestLag) beats.push((f * HOP + WIN / 2) / sr)
  return { beats, bpm: Math.round(((fps * 60) / bestLag) * 10) / 10 }
}
