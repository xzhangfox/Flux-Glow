// The best part of a song (its chorus) or of a film's sound: from how loud
// it is and which notes sound, every half second. Plain arithmetic, so it
// runs anywhere (and is tested in Node: scripts/refs.test.mjs).

const HOP = 0.5 // s
const N = 4096

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len
    const wr = Math.cos(a)
    const wi = Math.sin(a)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let j = 0; j < len / 2; j++) {
        const ur = re[i + j]
        const ui = im[i + j]
        const vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci
        const vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr
        re[i + j] = ur + vr
        im[i + j] = ui + vi
        re[i + j + len / 2] = ur - vr
        im[i + j + len / 2] = ui - vi
        const t = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = t
      }
    }
  }
}

/** Every HOP s: how loud (dB) and which notes sound (12 pitch classes, unit length). */
export function features(x: Float32Array, sr: number): { loud: Float32Array; chroma: Float32Array[] } {
  const frames = Math.max(0, Math.floor((x.length - N) / (sr * HOP)) + 1)
  const loud = new Float32Array(frames)
  const chroma: Float32Array[] = []
  const re = new Float64Array(N)
  const im = new Float64Array(N)
  const pc = new Int8Array(N / 2).fill(-1)
  for (let b = 1; b < N / 2; b++) {
    const f = (b * sr) / N
    if (f >= 80 && f <= 5000) pc[b] = (((Math.round(12 * Math.log2(f / 440)) + 69) % 12) + 12) % 12
  }
  for (let k = 0; k < frames; k++) {
    const o = Math.round(k * sr * HOP)
    let e = 0
    for (let i = 0; i < N; i++) {
      const v = x[o + i] ?? 0
      e += v * v
      re[i] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)))
      im[i] = 0
    }
    loud[k] = 10 * Math.log10(e / N + 1e-10)
    fft(re, im)
    const c = new Float32Array(12)
    for (let b = 1; b < N / 2; b++) if (pc[b] >= 0) c[pc[b]] += Math.sqrt(re[b] * re[b] + im[b] * im[b])
    let s = 0
    for (let i = 0; i < 12; i++) s += c[i] * c[i]
    s = Math.sqrt(s) || 1
    for (let i = 0; i < 12; i++) c[i] /= s
    chroma.push(c)
  }
  return { loud, chroma }
}

/** The best parts of a song `len` s long, best first (start times, s, at
 *  least `len` apart): loud, and heard again elsewhere in it — a chorus.
 *  `repeat` 0: just the most intense part (a film's sound). */
export function bestParts(f: { loud: Float32Array; chroma: Float32Array[] }, len: number, repeat = 2, count = 3): number[] {
  const n = f.loud.length
  const L = Math.max(1, Math.round(len / HOP))
  if (n <= L) return [0]
  // (loudness against the song's own: z-scores)
  let mean = 0
  for (const v of f.loud) mean += v / n
  let sd = 0
  for (const v of f.loud) sd += (v - mean) ** 2 / n
  sd = Math.sqrt(sd) || 1
  const lo = Math.floor(n * 0.08)
  const hi = n - L - Math.floor(n * 0.05)
  const scored: { i: number; s: number }[] = []
  const far = Math.round(10 / HOP)
  for (let i = Math.max(0, lo); i <= Math.max(lo, hi); i++) {
    let loud = 0
    for (let k = 0; k < L; k++) loud += (f.loud[i + k] - mean) / sd / L
    let rep = 0
    if (repeat) {
      for (let j = 0; j + L <= n; j += 2) {
        if (Math.abs(j - i) < far) continue
        let s = 0
        for (let k = 0; k < L; k++) {
          const a = f.chroma[i + k]
          const b = f.chroma[j + k]
          let d = 0
          for (let p = 0; p < 12; p++) d += a[p] * b[p]
          s += d / L
        }
        if (s > rep) rep = s
      }
    }
    scored.push({ i, s: loud + repeat * rep })
  }
  scored.sort((a, b) => b.s - a.s)
  const out: number[] = []
  for (const x of scored) {
    if (out.length >= count) break
    if (out.some((o) => Math.abs(o - x.i * HOP) < len)) continue
    out.push(x.i * HOP)
  }
  return out.length ? out : [0]
}

