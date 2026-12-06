import type { Box } from './faces'

// Faces on someone's clothes, judged over a person's whole time on screen.
//
// The pass in analyze.ts looks at each track a few times while the face
// above it is in view (underChin, and the segmenter's bodyLinks: one body
// from their head down through it), and drops a track that's mostly on
// someone's body. But a print the landmarker only now and then takes for a
// face is found in short broken tracks, each looked at once or never, and
// once those pieces were joined into people the print was a person of its
// own; and one the strict look takes for a face, printed big (a cartoon
// head across the chest, about half their face), was let through as maybe
// a child on a lap. So once tracks are people, each person is judged again,
// on everything seen of them:
//  • all their tracks' looks added up: mostly far smaller than the face
//    above and on that body, it's clothes; mostly on that body and not much
//    smaller, it's clothes if it was never surely a face, or if it rides
//    along with them;
//  • rides along: in the frames they share, it's on their body (below their
//    chin, within their shoulders, smaller than them) and where it sits,
//    measured from their face in face sizes, barely moves — a print goes
//    where the shirt goes; a child on a lap moves their own head;
//  • never looked at that way at all: mostly on their body and far smaller
//    than them is enough.

/** Either side of someone's middle, in their face widths: their
 *  shoulders (a face box is narrower than the head, and shoulders are
 *  about three heads across). */
export const WORN_REACH = 2.4
/** Below this × their face: their clothes, wherever on their body (as
 *  WORN_SIZE in faces.ts). */
export const WORN_SMALL = 0.5
/** Below this × their face, and riding along with them: their clothes. */
export const WORN_RIDE = 0.9
/** How little a print's place on someone moves (median distance from its
 *  usual place, in their face sizes). */
const RIDE_SPREAD = 0.22
/** On their body this share of the frames they share, at least… */
const ON_SHARE = 0.6
/** …and at least this many of those frames. */
const MIN_SHARED = 3

const centre = (b: Box) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 })
const size = (b: Box) => Math.max(b.x1 - b.x0, b.y1 - b.y0)
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Face `b` is where the body under face `a` is (px boxes). */
export function onBody(a: Box, b: Box) {
  const ca = centre(a)
  const cb = centre(b)
  const ha = a.y1 - a.y0
  return cb.y > a.y1 && cb.y < a.y1 + 4.5 * ha && Math.abs(cb.x - ca.x) < WORN_REACH * (a.x1 - a.x0)
}

/** A person's analysed frames (indices, ascending) and their face box at
 *  each, in px. */
export interface Seen {
  idx: ArrayLike<number>
  box: (k: number) => Box
  /** Their tracks' looks with a face above them, added up (see analyze.ts):
   *  how many, how many found them on that body far smaller (`small`) or
   *  not much smaller (`near`). */
  looks?: { n: number; small: number; near: number }
  /** A strict look surely found a face (a fixed camera's; true where
   *  there's no strict look). */
  sure: boolean
}

/** How `p` sits on `q` over the frames they share: in how many of them
 *  (`on`, of `shared`) it's on q's body and smaller, how big it is then
 *  (median × q's face), and whether it rides along with q. */
export function onBodyOf(p: Seen, q: Seen) {
  let shared = 0
  const ratios: number[] = []
  const dx: number[] = []
  const dy: number[] = []
  let i = 0
  let j = 0
  while (i < p.idx.length && j < q.idx.length) {
    const a = p.idx[i]
    const b = q.idx[j]
    if (a < b) i++
    else if (a > b) j++
    else {
      shared++
      const pb = p.box(i)
      const qb = q.box(j)
      const s = Math.max(1e-6, size(qb))
      if (onBody(qb, pb) && size(pb) < s * WORN_RIDE) {
        const cp = centre(pb)
        const cq = centre(qb)
        ratios.push(size(pb) / s)
        dx.push((cp.x - cq.x) / s)
        dy.push((cp.y - cq.y) / s)
      }
      i++
      j++
    }
  }
  const on = ratios.length
  const mostly = on >= MIN_SHARED && on >= shared * ON_SHARE
  if (!mostly) return { mostly, ratio: 1, rides: false }
  const mx = median(dx)
  const my = median(dy)
  return { mostly, ratio: median(ratios), rides: median(dx.map((x, k) => Math.hypot(x - mx, dy[k] - my))) < RIDE_SPREAD }
}

/** Of `people`, the ones on someone else's clothes (their indices). */
export function wornPeople(people: Seen[]): Set<number> {
  const out = new Set<number>()
  const sz = people.map((p) => {
    const n = p.idx.length
    if (!n) return 0
    const m = Math.min(n, 64)
    return median(Array.from({ length: m }, (_, k) => size(p.box(Math.floor((k * n) / m)))))
  })
  // (smallest first: a print is smaller than whoever wears it, and someone
  // found on another's clothes isn't wearing one)
  const order = people.map((_, i) => i).sort((a, b) => sz[a] - sz[b])
  for (const i of order) {
    const p = people[i]
    const looks = p.looks
    let rides = false
    let smallOn = false
    for (let k = 0; k < people.length; k++) {
      if (k === i || out.has(k) || sz[k] <= sz[i]) continue
      const o = onBodyOf(p, people[k])
      if (!o.mostly) continue
      if (o.rides) rides = true
      if (o.ratio < WORN_SMALL) smallOn = true
    }
    let worn: boolean
    if (looks && looks.n >= 2) worn = looks.small >= looks.n * 0.5 || (looks.small + looks.near >= looks.n * 0.5 && (!p.sure || rides))
    else worn = smallOn
    if (worn) out.add(i)
  }
  return out
}
