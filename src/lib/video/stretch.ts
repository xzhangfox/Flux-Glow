// Sound played faster or slower at its own pitch (WSOLA: overlapping
// slices of the sound, each nudged to where it lines up best with the one
// before, so voices stay natural at 1.1×–1.5×). Fed in pieces as they come
// (the export's sound streams through), or all at once.

export class Stretch {
  private readonly N: number
  private readonly Ho: number
  private readonly Ha: number
  private readonly D: number
  private readonly win: Float32Array
  /** input not yet used (planar), and the absolute index of its first sample */
  private buf: Float32Array[]
  private base = 0
  private len = 0
  /** slices made, and where the last one was taken from */
  private k = 0
  private prev = 0
  private tail: Float32Array[]

  readonly rate: number
  readonly nc: number

  /** `rate` > 1: faster. */
  constructor(rate: number, sr: number, nc: number) {
    this.rate = rate
    this.nc = nc
    this.N = 2 * Math.round(0.015 * sr)
    this.Ho = this.N / 2
    this.Ha = this.Ho * rate
    this.D = Math.round(0.01 * sr)
    this.win = Float32Array.from({ length: this.N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / this.N))
    this.buf = Array.from({ length: nc }, () => new Float32Array(sr))
    this.tail = Array.from({ length: nc }, () => new Float32Array(this.N))
  }

  /** More sound (planar, `nc` channels of equal length): what's ready out. */
  push(ch: Float32Array[]): Float32Array[] {
    const n = ch[0]?.length ?? 0
    if (this.len + n > this.buf[0].length) {
      const size = Math.max(this.buf[0].length * 2, this.len + n)
      this.buf = this.buf.map((b) => {
        const x = new Float32Array(size)
        x.set(b.subarray(0, this.len))
        return x
      })
    }
    for (let c = 0; c < this.nc; c++) this.buf[c].set(ch[Math.min(c, ch.length - 1)], this.len)
    this.len += n
    return this.run()
  }

  /** The end of the sound: the rest out. */
  flush(): Float32Array[] {
    const pad = this.N + this.D + Math.ceil(this.Ha)
    const end = this.base + this.len
    const before = this.made
    const out = this.push(Array.from({ length: this.nc }, () => new Float32Array(pad)))
    // (only as much as the real sound makes)
    const want = Math.max(0, Math.round(end / this.rate) - before)
    const rest = out.map((o, c) => {
      const x = new Float32Array(o.length + this.Ho)
      x.set(o)
      x.set(this.tail[c].subarray(0, this.Ho), o.length)
      return x.subarray(0, Math.min(x.length, want))
    })
    this.made = before + rest[0].length
    return rest
  }

  private made = 0

  private run(): Float32Array[] {
    const { N, Ho, Ha, D } = this
    const outs: Float32Array[][] = []
    for (;;) {
      const ideal = Math.round(this.k * Ha)
      const next = this.prev + Ho
      if (ideal + D + N > this.base + this.len || next + N > this.base + this.len) break
      let p = ideal
      if (this.k > 0) {
        // (the nudge that best continues the last slice: every 4th sample
        // and every 4th nudge to find it, then the nudges round that one)
        const score = (q: number) => {
          let s = 0
          for (let i = 0; i < N; i += 4) {
            let a = 0
            let b = 0
            for (let c = 0; c < this.nc; c++) {
              a += this.buf[c][q - this.base + i]
              b += this.buf[c][next - this.base + i]
            }
            s += a * b
          }
          return s
        }
        let best = -Infinity
        const lo = Math.max(this.base, ideal - D)
        const look = (from: number, to: number, step: number) => {
          for (let q = Math.max(lo, from); q <= Math.min(ideal + D, to); q += step) {
            const s = score(q)
            if (s > best) {
              best = s
              p = q
            }
          }
        }
        look(ideal - D, ideal + D, 4)
        look(p - 3, p + 3, 1)
      }
      const piece = this.tail.map((t, c) => {
        const x = this.buf[c]
        for (let i = 0; i < N; i++) t[i] += this.win[i] * x[p - this.base + i]
        const o = t.slice(0, Ho)
        t.copyWithin(0, Ho)
        t.fill(0, N - Ho)
        return o
      })
      outs.push(piece)
      this.prev = p
      this.k++
    }
    // (drop what no slice will need again)
    const keep = Math.min(Math.round(this.k * Ha) - D, this.prev + Ho) - this.base
    if (keep > 0) {
      for (const b of this.buf) b.copyWithin(0, keep, this.len)
      this.base += keep
      this.len -= keep
    }
    const out = Array.from({ length: this.nc }, (_, c) => {
      const x = new Float32Array(outs.length * Ho)
      outs.forEach((o, j) => x.set(o[c], j * Ho))
      return x
    })
    this.made += out[0].length
    return out
  }
}

/** Planar channels played at `rate` at their own pitch, all at once. */
export function stretch(ch: Float32Array[], sr: number, rate: number): Float32Array[] {
  if (rate === 1) return ch
  const s = new Stretch(rate, sr, ch.length)
  const a = s.push(ch)
  const b = s.flush()
  return a.map((x, c) => {
    const y = new Float32Array(x.length + b[c].length)
    y.set(x)
    y.set(b[c], x.length)
    return y
  })
}
