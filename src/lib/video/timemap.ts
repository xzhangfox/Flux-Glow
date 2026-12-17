import { tidy, type Range } from './cuts'

// Where each moment of the clip lands in the finished video, now that parts
// can be cut out, sped up or slowed down, played backwards, or held still.
// Edits stay in the clip's own time ("source" seconds); this maps them to
// the output's time and back, for the export, the preview and the timeline.

/** A part played faster or slower (rate: 0.25..4), or backwards. */
export interface Speed {
  id: number
  start: number
  end: number
  rate: number
  reverse?: boolean
}

/** A frame held still for `hold` seconds. */
export interface Freeze {
  id: number
  at: number
  hold: number
}

/** A stretch of the output: source [s0, s1] played at `rate` (backwards if
 *  `rev`), from output time `o0`; or a still (`hold`: s0 === s1). */
export interface Seg {
  s0: number
  s1: number
  o0: number
  o1: number
  rate: number
  rev: boolean
  hold: boolean
  /** the cold open: a part played once first, then again in its place
   *  (source times map to that place, not here) */
  intro?: boolean
}

/** The cold open's bounds (s). */
export const INTRO_MIN = 1
export const INTRO_MAX = 6

export const REVERSE_MAX = 3
export const MIN_SPEED_LEN = 0.2

let nextId = 1
export const newTimeId = () => nextId++
export const reserveTimeIds = (ids: number[]) => void (nextId = Math.max(nextId, ...ids.map((i) => i + 1)))

/** Speed parts, sorted and not overlapping (a later one gives way). */
export function tidySpeeds(list: Speed[], lo = 0, hi = Infinity): Speed[] {
  const out: Speed[] = []
  for (const s of [...list].sort((a, b) => a.start - b.start)) {
    const start = Math.max(lo, s.start, out.length ? out[out.length - 1].end : -Infinity)
    let end = Math.min(hi, s.end)
    if (s.reverse) end = Math.min(end, start + REVERSE_MAX)
    if (end - start >= 0.05) out.push({ ...s, start, end })
  }
  return out
}

export class TimeMap {
  readonly segs: Seg[]
  readonly duration: number
  readonly start: number
  readonly end: number
  /** Only parts cut out: nothing faster, slower, backwards or still. */
  readonly simple: boolean

  /** The cold open (source span played first), if any. */
  readonly intro: { s0: number; s1: number } | null

  constructor(trim: { start: number; end: number }, cuts: Range[], speeds: Speed[] = [], freezes: Freeze[] = [], intro: Range | null = null) {
    this.start = trim.start
    this.end = trim.end
    const cs = tidy(cuts, trim.start, trim.end)
    const sp = tidySpeeds(speeds, trim.start, trim.end)
    const fz = freezes.filter((f) => f.at >= trim.start && f.at < trim.end && f.hold > 0 && !cs.some(([a, b]) => f.at >= a && f.at < b)).sort((a, b) => a.at - b.at)
    const ia = intro ? Math.max(trim.start, intro[0]) : 0
    const ib = intro ? Math.min(trim.end, intro[1], ia + INTRO_MAX) : 0
    this.intro = intro && ib - ia >= INTRO_MIN ? { s0: ia, s1: ib } : null
    this.simple = !sp.some((s) => s.rate !== 1 || s.reverse) && !fz.length && !this.intro
    // Every boundary, then the pieces between them that are kept.
    const marks = new Set<number>([trim.start, trim.end])
    for (const [a, b] of cs) marks.add(a).add(b)
    for (const s of sp) marks.add(s.start).add(s.end)
    for (const f of fz) marks.add(f.at)
    const pts = [...marks].filter((m) => m >= trim.start && m <= trim.end).sort((a, b) => a - b)
    const segs: Seg[] = []
    let o = 0
    let fi = 0
    // (the cold open first, as it plays: at its own pace, nothing cut)
    if (this.intro) {
      const { s0, s1 } = this.intro
      segs.push({ s0, s1, o0: 0, o1: s1 - s0, rate: 1, rev: false, hold: false, intro: true })
      o = s1 - s0
    }
    for (let i = 0; i < pts.length; i++) {
      // (stills at this point come before what plays from it)
      while (fi < fz.length && fz[fi].at <= pts[i] + 1e-9) {
        const f = fz[fi++]
        segs.push({ s0: f.at, s1: f.at, o0: o, o1: o + f.hold, rate: 1, rev: false, hold: true })
        o += f.hold
      }
      if (i === pts.length - 1) break
      const a = pts[i]
      const b = pts[i + 1]
      if (b - a < 1e-6) continue
      const mid = (a + b) / 2
      if (cs.some(([x, y]) => mid >= x && mid < y)) continue
      const s = sp.find((x) => mid >= x.start && mid < x.end)
      const rate = s?.rate ?? 1
      const len = (b - a) / rate
      segs.push({ s0: a, s1: b, o0: o, o1: o + len, rate, rev: !!s?.reverse, hold: false })
      o += len
    }
    this.segs = segs
    this.duration = o
  }

  /** The part playing source time `s` (null: cut out, or outside). */
  segAt(s: number) {
    return this.segs.find((g) => !g.hold && !g.intro && s >= g.s0 && s < g.s1) ?? null
  }

  /** Output time of source time `s` (a time cut out: where the output
   *  carries on after it). */
  out(s: number) {
    const g = this.segAt(s)
    if (g) return g.o0 + (g.rev ? g.s1 - s : s - g.s0) / g.rate
    const next = this.segs.find((x) => !x.intro && x.s0 >= s)
    return next ? next.o0 : this.duration
  }

  /** Source time showing at output time `o`. */
  src(o: number) {
    const g = this.segs.find((x) => o >= x.o0 && o < x.o1) ?? this.segs[this.segs.length - 1]
    if (!g) return this.start
    if (g.hold) return g.s0
    const d = Math.min(g.s1 - g.s0, Math.max(0, (o - g.o0) * g.rate))
    return g.rev ? g.s1 - d : g.s0 + d
  }

  /** Where source [a, b) lands in the output: one output span per part it
   *  crosses (stills at a point inside it included). Not the cold open,
   *  which the export renders first, on its own. */
  spans(a: number, b: number) {
    const out: { seg: Seg; s0: number; s1: number; o0: number; o1: number }[] = []
    for (const g of this.segs) {
      if (g.intro) continue
      if (g.hold) {
        if (g.s0 >= a && g.s0 < b) out.push({ seg: g, s0: g.s0, s1: g.s0, o0: g.o0, o1: g.o1 })
        continue
      }
      const s0 = Math.max(a, g.s0)
      const s1 = Math.min(b, g.s1)
      if (s1 <= s0) continue
      const x = this.outIn(g, s0)
      const y = this.outIn(g, s1)
      out.push({ seg: g, s0, s1, o0: Math.min(x, y), o1: Math.max(x, y) })
    }
    return out
  }

  private outIn(g: Seg, s: number) {
    return g.o0 + (g.rev ? g.s1 - s : s - g.s0) / g.rate
  }
}
