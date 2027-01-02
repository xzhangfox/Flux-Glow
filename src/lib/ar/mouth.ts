// The animal heads' mouths and expressions (see shiba.ts): a mouth drawn
// onto a patch conformed to the muzzle — lips as brush strokes that swell
// and taper, an open mouth's inside, tongue, teeth and fangs — from a few
// numbers, so one head can smile, gasp, smirk, deadpan, grin or snarl, and
// later follow the wearer's own mouth as they talk. Brows and lids join in
// through FacePose.
//
// Everything here is in the sculpt's units (1 = between the eye centres,
// origin between them, +y up), for the Shiba's muzzle: the head scales x by
// its muzzle width and shifts y by its nose height.

export interface MouthPose {
  /** How far the jaw has dropped: 0 shut .. 1 wide open. */
  open: number
  /** Corners: -1 turned down .. 1 turned up (with the cheek hooks). */
  smile: number
  /** Width (1 = the resting ω's). */
  wide: number
  /** Lifts one corner and lowers the other: + the wearer's left (the
   *  viewer's right). */
  skew: number
  /** 0 the usual shape .. 1 a round "O". */
  round: number
  /** 0 the ω (upper lip parted under the nose) .. 1 one flat line. */
  line: number
  /** Teeth: 0 none, 1 the upper row, 2 both rows. */
  teeth: number
  /** Fang size at each corner (viewer's left, right), 0..1. */
  fang: [number, number]
  /** Tongue, 0..1. */
  tongue: number
  /** 0 the round lips .. 1 squared off, manga style: a straight top and a
   *  flat bottom, with square, inked teeth. */
  box: number
  /** Teeth clenched: the two rows meet and fill the opening. */
  clench: number
}

export interface FacePose {
  mouth: MouthPose
  /** Brows, viewer's left then right: raise (head units) and tilt (+ the
   *  inner end down, as in a frown; - worried). */
  brow: [{ raise: number; tilt: number }, { raise: number; tilt: number }]
  /** Upper lids: how far down they rest (0..1 of the way shut) and how much
   *  lower they sit toward the nose (a glare) or away from it (-). */
  lid: number
  lidTilt: number
  /** Manga eyes: blank white rounds, or white with a tiny dot pupil. */
  eyes?: 'blank' | 'dot' | 'shut' | 'roll' | 'rage' | 'joy' | 'weep'
  /** Manga marks: sweat drops (how many), one big drop at the temple, a
   *  cross-shaped vein, steam puffs off the head, frown creases between
   *  the brows, and hatching on the cheeks (angry ink, or a pink blush). */
  sweat?: number
  bigDrop?: boolean
  vein?: boolean
  steam?: boolean
  creases?: boolean
  cheeks?: 'angry' | 'blush'
  /** Little tears flying off laughing eyes; tears streaming down the face. */
  joy?: boolean
  tears?: boolean
  /** Black gloom lines hanging over the brow. */
  gloom?: boolean
}

export type ExpressionId = 'neutral' | 'smile' | 'surprised' | 'smirk' | 'speechless' | 'grin' | 'huff' | 'angry' | 'awkward' | 'eyeroll' | 'laugh' | 'cry'
export const EXPRESSIONS: ExpressionId[] = ['neutral', 'smile', 'surprised', 'smirk', 'speechless', 'grin', 'huff', 'angry', 'awkward', 'eyeroll', 'laugh', 'cry']
export const EXPRESSION_NAMES: Record<ExpressionId, string> = {
  neutral: '平常',
  smile: '微笑',
  surprised: '惊讶',
  smirk: '邪魅笑',
  speechless: '无语',
  grin: '呲牙',
  huff: '气鼓鼓',
  angry: '暴怒',
  awkward: '尴尬',
  eyeroll: '白眼',
  laugh: '大笑',
  cry: '大哭',
}

const M = (m: Partial<MouthPose>): MouthPose => ({ open: 0, smile: 0.6, wide: 1, skew: 0, round: 0, line: 0, teeth: 0, fang: [0, 0], tongue: 0, box: 0, clench: 0, ...m })
const still = { raise: 0, tilt: 0 }

/** The expressions, as poses. The resting mouth is the head's own (the
 *  husky's is open): see restingPose. */
export const POSES: Record<Exclude<ExpressionId, 'neutral'>, FacePose> = {
  smile: { mouth: M({ open: 0.55, smile: 1.2, tongue: 1 }), brow: [{ raise: 0.02, tilt: -0.1 }, { raise: 0.02, tilt: -0.1 }], lid: 0.12, lidTilt: -0.1 },
  // (manga: blank eyes, a squared mouth hung open on two rows of teeth)
  surprised: { mouth: M({ open: 1, smile: 0.3, wide: 1.05, teeth: 2, tongue: 0.8, box: 1 }), brow: [{ raise: 0.14, tilt: -0.2 }, { raise: 0.14, tilt: -0.2 }], lid: 0, lidTilt: 0, eyes: 'blank', sweat: 3 },
  smirk: { mouth: M({ smile: 0.5, skew: 1.5 }), brow: [{ raise: -0.03, tilt: 0.3 }, { raise: 0.07, tilt: -0.08 }], lid: 0.3, lidTilt: 0.1 },
  speechless: { mouth: M({ line: 1 }), brow: [{ raise: 0, tilt: 0 }, { raise: 0, tilt: 0 }], lid: 0.48, lidTilt: -0.06, gloom: true },
  // (a big toothy grin: teeth together, corners up)
  grin: { mouth: M({ open: 0.24, smile: 1.35, wide: 1.2, teeth: 2, clench: 1 }), brow: [{ raise: 0.04, tilt: -0.1 }, { raise: 0.04, tilt: -0.1 }], lid: 0.16, lidTilt: -0.08 },
  // (manga: eyes squeezed shut into two slanting strokes, creases between
  // the brows, hatched cheeks, a pouting frown, steam off the head)
  huff: { mouth: M({ smile: -0.7 }), brow: [{ raise: -0.03, tilt: 0.4 }, { raise: -0.03, tilt: 0.4 }], lid: 0, lidTilt: 0, eyes: 'shut', creases: true, cheeks: 'angry', steam: true },
  // (manga rage: blank glaring eyes, their tops cut flat and slanting down
  // to the nose, the brows drawn down, a vein, a wide down-turned mouth on
  // clenched teeth)
  angry: { mouth: M({ open: 0.22, smile: -1.1, wide: 1.2, teeth: 2, box: 1, clench: 1 }), brow: [{ raise: -0.06, tilt: 0.7 }, { raise: -0.06, tilt: 0.7 }], lid: 0, lidTilt: 0, eyes: 'rage', vein: true },
  // (a forced little smile, worried brows, a big drop of sweat, a blush)
  awkward: { mouth: M({ smile: 0.75, line: 0.55, skew: 0.35 }), brow: [{ raise: 0.06, tilt: -0.35 }, { raise: 0.06, tilt: -0.35 }], lid: 0.22, lidTilt: -0.12, bigDrop: true, cheeks: 'blush' },
  // (eyes rolled up into the lids, a flat, unimpressed mouth)
  eyeroll: { mouth: M({ smile: 0.15, line: 0.7, skew: -0.4 }), brow: [{ raise: 0.05, tilt: -0.05 }, { raise: 0.02, tilt: 0.1 }], lid: 0.18, lidTilt: 0, eyes: 'roll' },
  // (eyes squeezed into two happy arcs, a mouth thrown wide open)
  laugh: { mouth: M({ open: 0.95, smile: 1.5, wide: 1.5, round: 0.5, teeth: 1, tongue: 1 }), brow: [{ raise: 0.1, tilt: -0.18 }, { raise: 0.1, tilt: -0.18 }], lid: 0, lidTilt: 0, eyes: 'joy', joy: true },
  // (bawling: eyes screwed shut, brows up in the middle, tears pouring
  // down, the mouth wailing with its corners pulled down)
  cry: { mouth: M({ open: 0.7, smile: -0.8, wide: 1.35, round: 0.5, tongue: 1 }), brow: [{ raise: 0.08, tilt: -0.55 }, { raise: 0.08, tilt: -0.55 }], lid: 0, lidTilt: 0, eyes: 'weep', tears: true },
}

/** The head's own resting face: the ω, open for the husky, and Xeo's
 *  two little fangs. */
export function restingPose(openMouth: boolean, fangs = false): FacePose {
  const f: [number, number] = fangs ? [0.62, 0.62] : [0, 0]
  return { mouth: openMouth ? M({ open: 0.8, tongue: 0.6, fang: f }) : M({ fang: f }), brow: [still, still], lid: 0, lidTilt: 0 }
}

export function poseOf(id: ExpressionId, openMouth: boolean, fangs = false): FacePose {
  if (id === 'neutral') return restingPose(openMouth, fangs)
  const p = POSES[id]
  if (!fangs) return p
  // (Xeo keeps its fangs whatever its face does)
  return { ...p, mouth: { ...p.mouth, fang: [Math.max(0.62, p.mouth.fang[0]), Math.max(0.62, p.mouth.fang[1])] } }
}

type P = [number, number]

const INK = '#27170f'
/** The lines' width: the original lip tubes' (radius 0.0085). */
const LINE = 0.018

/** The resting upper lip's right half, from under the philtrum out to where
 *  it curls up at the corner: the original round "ω" (the pads are cut
 *  along it, so line and lip are one edge), or, for an open-mouthed head
 *  (the husky), the open smile's upper lip. Shiba units, before the
 *  muzzle's width. */
export function restLip(open: boolean): P[] {
  return open
    ? [[0, -0.645], [0.07, -0.672], [0.14, -0.682], [0.21, -0.665], [0.27, -0.62], [0.3, -0.57]]
    : [[0, -0.64], [0.06, -0.69], [0.16, -0.715], [0.26, -0.69], [0.33, -0.615], [0.365, -0.535], [0.375, -0.49]]
}

/** Draws the mouth for `m` into `g`, where `X`, `Y` map head units to the
 *  canvas and `k` is pixels per unit. `rest` is the head's own upper lip
 *  (restLip): every expression keeps it, round and even, and only adds to
 *  it — the corners curl further up or tuck down, and an open mouth hangs
 *  a round lower lip under it — so the face stays the original's. */
export function drawMouth(g: CanvasRenderingContext2D, m: MouthPose, X: (x: number) => number, Y: (y: number) => number, k: number, rest: P[], colors: { inside?: string; tongue?: string } = {}) {
  const open = Math.max(0, Math.min(1, m.open))
  const half = smooth(rest, 12)
  // The part before it curls back up (x still growing).
  let far = 0
  half.forEach(([x], i) => x > half[far][0] && (far = i))
  const yAt = (ax: number) => {
    for (let i = 1; i <= far; i++) if (half[i][0] >= ax) {
      const [x0, y0] = half[i - 1]
      const [x1, y1] = half[i]
      return y0 + ((y1 - y0) * (ax - x0)) / Math.max(1e-6, x1 - x0)
    }
    return half[far][1]
  }
  const path = (pts: P[]) => pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))))
  const line = (pts: P[], taper = 0) => even(g, pts.map(([x, y]) => [X(x), Y(y)]), LINE * k, taper, INK)
  g.lineJoin = 'round'
  g.lineCap = 'round'

  // How each corner ends: curled up (the ω's own hook, longer the wider the
  // smile), or tucked down a little.
  const curl = (s: number) => m.smile * (1 - m.line) + s * m.skew
  const rx = half[far][0]
  const O = m.round > 0.3

  // ---- the open mouth ----
  const c = Math.min(rx * 0.98, 0.27 * m.wide)
  const cy = yAt(c)
  // (kept shallow: the chin is short, and a lip hung lower would slide
  // under it)
  const depth = 0.04 + 0.11 * open
  let lower: P[] = []
  let opening: P[] = []
  if (open > 0.02 && !O) {
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI * (i / 24)
      lower.push([c * Math.cos(a), cy - depth * Math.sin(a) ** 0.85])
    }
    const top: P[] = []
    for (let i = 0; i <= 24; i++) {
      const x = -c + (2 * c * i) / 24
      top.push([x, yAt(Math.abs(x))])
    }
    opening = [...top, ...lower]
  } else if (open > 0.02) {
    // A little round "O" under the middle of the ω.
    const r = 0.045 + 0.025 * open
    const yc = half[0][1] - 0.6 * r
    for (let i = 0; i <= 40; i++) {
      const a = (Math.PI * 2 * i) / 40
      opening.push([r * 0.9 * Math.cos(a), yc + r * Math.sin(a)])
    }
    lower = opening
  }
  if (opening.length) {
    g.save()
    g.beginPath()
    path(opening)
    g.closePath()
    const ys = opening.map((p) => p[1])
    const y0 = Math.max(...ys)
    const y1 = Math.min(...ys)
    const grad = g.createLinearGradient(0, Y(y0), 0, Y(y1))
    grad.addColorStop(0, colors.inside ?? '#2a0f12')
    grad.addColorStop(1, '#5c2128')
    g.fillStyle = grad
    g.fill()
    g.clip()
    const gap = y0 - y1
    if (m.tongue > 0) {
      g.fillStyle = colors.tongue ?? '#e27782'
      g.beginPath()
      g.ellipse(X(0), Y(y1 + gap * 0.12), c * 0.62 * k, gap * 0.5 * m.tongue * k, 0, 0, Math.PI * 2)
      g.fill()
    }
    if (m.teeth >= 1) {
      // Round-topped teeth along the upper lip (and the lower, for 2).
      g.fillStyle = '#fffaf0'
      const h = m.teeth >= 2 ? gap * 0.42 : Math.min(0.05, gap * 0.4)
      g.beginPath()
      path(half.slice(0, far + 1).map(([x, y]) => [-x, y - h] as P).reverse())
      path(half.slice(1, far + 1).map(([x, y]) => [x, y - h] as P))
      g.lineTo(X(1), Y(1))
      g.lineTo(X(-1), Y(1))
      g.closePath()
      g.fill()
      if (m.teeth >= 2) {
        g.beginPath()
        path(lower.map(([x, y]) => [x, y + gap * 0.36] as P))
        g.lineTo(X(-1), Y(-2))
        g.lineTo(X(1), Y(-2))
        g.closePath()
        g.fill()
      }
    }
    g.restore()
  }

  // Fangs: small round-tipped canines under the upper lip.
  for (const [i, s] of [[0, -1], [1, 1]] as const) {
    const f = m.fang[i]
    if (f <= 0) continue
    const fx = s * Math.min(c, rx) * 0.62
    const fy = yAt(Math.abs(fx))
    const w = 0.03 * f
    const h = 0.06 * f
    g.beginPath()
    g.moveTo(X(fx - w), Y(fy + 0.004))
    g.quadraticCurveTo(X(fx - w * 0.7), Y(fy - h), X(fx), Y(fy - h))
    g.quadraticCurveTo(X(fx + w * 0.7), Y(fy - h), X(fx + w), Y(fy + 0.004))
    g.closePath()
    g.fillStyle = '#fffaf0'
    g.fill()
    g.strokeStyle = INK
    g.lineWidth = LINE * 0.55 * k
    g.stroke()
  }

  // ---- lines ----
  // The philtrum, down from the nose.
  line([[0, -0.5], half[0]])
  for (const s of [-1, 1]) {
    const e = curl(s)
    let pts: P[]
    if (e >= 0) {
      // The ω's own curl, carried on up the cheek for a bigger smile.
      pts = half.slice()
      const extra = Math.max(0, e - 0.6)
      if (extra > 0) {
        const [x1, y1] = half[half.length - 1]
        const [x0, y0] = half[half.length - 4]
        const dx = x1 - x0
        const dy = y1 - y0
        const l = Math.hypot(dx, dy)
        for (let j = 1; j <= 6; j++) {
          const t = (j / 6) * extra * 0.12
          pts.push([x1 + (dx / l) * t - 0.25 * t * t * 8, y1 + (dy / l) * t])
        }
      }
      // A smaller smile: stop the curl earlier.
      const cut = e < 0.6 ? Math.round(far + (half.length - 1 - far) * Math.max(0, e / 0.6)) : half.length - 1
      pts = pts.slice(0, Math.max(far + 1, cut + 1 + (pts.length - half.length)))
    } else {
      // Tucked down: out to the corner, then a short round turn down.
      pts = half.slice(0, far + 1)
      const [x1, y1] = pts[pts.length - 1]
      const d = Math.min(1, -e) * 0.07
      pts = smooth([...rest.filter(([x]) => x < x1 - 0.03), [x1, y1], [x1 + 0.015, y1 - d * 0.6], [x1 + 0.02, y1 - d]], 10)
    }
    line(pts.map(([x, y]) => [s * x, y] as P), 0.3)
  }
  if (lower.length && !O) line(lower.slice(1, -1))
  else if (O) {
    // (over the ω's middle, which parts round it)
    g.beginPath()
    path(opening)
    g.closePath()
    g.fillStyle = colors.inside ?? '#3a1418'
    g.fill()
    if (m.tongue > 0) {
      g.save()
      g.clip()
      const ys = opening.map((p) => p[1])
      const y1 = Math.min(...ys)
      g.fillStyle = colors.tongue ?? '#e27782'
      g.beginPath()
      g.ellipse(X(0), Y(y1), 0.06 * k, 0.045 * m.tongue * k, 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
    line(lower)
  }
}

/** A Catmull-Rom curve through `pts`, `n` points per span. */
function smooth(pts: P[], n = 8): P[] {
  if (pts.length < 3) return pts
  const out: P[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let j = 0; j < n; j++) {
      const t = j / n
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

/** An even line along `pts`, `w` wide with round ends, narrowing over its
 *  last `taper` (fraction of its points) to a fine tip, like the original
 *  lip lines where they curl up. */
function even(g: CanvasRenderingContext2D, pts: P[], w: number, taper: number, color: string) {
  const n = pts.length
  if (n < 2) return
  if (!taper) {
    g.strokeStyle = color
    g.lineWidth = w
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.stroke()
    return
  }
  const width = (i: number) => {
    const t = i / (n - 1)
    const u = Math.max(0, (t - (1 - taper)) / taper)
    return w * (1 - 0.65 * u * u)
  }
  g.fillStyle = color
  for (let i = 0; i < n - 1; i++) {
    // (short round-capped pieces, so the width eases smoothly)
    g.strokeStyle = color
    g.lineWidth = (width(i) + width(i + 1)) / 2
    g.beginPath()
    g.moveTo(pts[i][0], pts[i][1])
    g.lineTo(pts[i + 1][0], pts[i + 1][1])
    g.stroke()
  }
}

/** For a head whose jaw really opens (mouthRig.ts): the lines as they rest,
 *  on the upper lip (the philtrum and the ω, curls and all) or on the
 *  lower (the ω between the corners, which the jaw carries down). */
export function drawLip(g: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, k: number, rest: P[], part: 'upper' | 'lower') {
  const half = smooth(rest, 12)
  let far = 0
  half.forEach(([x], i) => x > half[far][0] && (far = i))
  const line = (pts: P[], taper = 0) => even(g, pts.map(([x, y]) => [X(x), Y(y)]), LINE * k, taper, INK)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  if (part === 'upper') {
    line([[0, -0.5], half[0]])
    for (const s of [-1, 1]) line(half.map(([x, y]) => [s * x, y] as P), 0.3)
    return
  }
  // (to the corner, where the ω turns up: the lower lip ends there)
  const cx = 0.27
  const pts = half.filter(([x], i) => i <= far && x <= cx)
  line([...pts.slice().reverse().map(([x, y]) => [-x, y] as P), ...pts.slice(1)])
}
