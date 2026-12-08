// Parts cut out of the middle of a clip (as well as its start and end: the
// trim). Kept as source-time ranges; the finished video runs on without
// them, so a time in the clip has a time in the output: everything cut out
// before it, taken off.

export type Range = [number, number]

/** Sorted, merged, and only what's inside [lo, hi]. */
export function tidy(list: Range[], lo = 0, hi = Infinity): Range[] {
  const r = list
    .map(([a, b]) => [Math.max(lo, Math.min(a, b)), Math.min(hi, Math.max(a, b))] as Range)
    .filter(([a, b]) => b - a > 0.02)
    .sort((x, y) => x[0] - y[0])
  const out: Range[] = []
  for (const x of r) {
    const last = out[out.length - 1]
    if (last && x[0] <= last[1] + 1e-3) last[1] = Math.max(last[1], x[1])
    else out.push([x[0], x[1]])
  }
  return out
}

/** The range `t` is cut out by, if any. */
export const cutAt = (list: Range[], t: number) => list.find(([a, b]) => t >= a && t < b) ?? null

/** Seconds cut out before `t`. */
export function cutBefore(list: Range[], t: number) {
  let s = 0
  for (const [a, b] of list) {
    if (a >= t) break
    s += Math.min(b, t) - a
  }
  return s
}

/** Seconds cut out between `a` and `b`. */
export const cutBetween = (list: Range[], a: number, b: number) => cutBefore(list, b) - cutBefore(list, a)

/** The source time that plays at output time `o` (`lo`: where the output
 *  starts, the trim's start; cuts tidied). */
export function sourceAt(list: Range[], lo: number, o: number) {
  let t = lo + o
  for (const [a, b] of list) {
    if (a > t + 1e-9) break
    if (b > lo) t += b - Math.max(a, lo)
  }
  return t
}
