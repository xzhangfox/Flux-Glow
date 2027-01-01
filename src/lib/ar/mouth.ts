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
}

export type ExpressionId = 'neutral' | 'smile' | 'surprised' | 'smirk' | 'speechless' | 'grin' | 'angry'
export const EXPRESSIONS: ExpressionId[] = ['neutral', 'smile', 'surprised', 'smirk', 'speechless', 'grin', 'angry']
export const EXPRESSION_NAMES: Record<ExpressionId, string> = {
  neutral: '平常',
  smile: '微笑',
  surprised: '惊讶',
  smirk: '邪魅笑',
  speechless: '无语',
  grin: '呲牙',
  angry: '生气',
}

const M = (m: Partial<MouthPose>): MouthPose => ({ open: 0, smile: 0.6, wide: 1, skew: 0, round: 0, line: 0, teeth: 0, fang: [0, 0], tongue: 0, ...m })
const still = { raise: 0, tilt: 0 }

/** The expressions, as poses. The resting mouth is the head's own (the
 *  husky's is open): see restingPose. */
export const POSES: Record<Exclude<ExpressionId, 'neutral'>, FacePose> = {
  smile: { mouth: M({ open: 0.42, smile: 0.95, wide: 1.05, tongue: 1 }), brow: [{ raise: 0.02, tilt: -0.1 }, { raise: 0.02, tilt: -0.1 }], lid: 0.12, lidTilt: -0.1 },
  surprised: { mouth: M({ open: 1, round: 1, smile: 0, wide: 0.5, tongue: 0.5 }), brow: [{ raise: 0.12, tilt: -0.25 }, { raise: 0.12, tilt: -0.25 }], lid: 0, lidTilt: 0 },
  smirk: { mouth: M({ smile: 0.2, skew: 1.1, wide: 1.05, fang: [0, 1.15] }), brow: [{ raise: -0.02, tilt: 0.25 }, { raise: 0.06, tilt: -0.05 }], lid: 0.32, lidTilt: 0.12 },
  speechless: { mouth: M({ line: 1, smile: -0.12, wide: 0.55 }), brow: [{ raise: 0, tilt: 0 }, { raise: 0, tilt: 0 }], lid: 0.48, lidTilt: -0.06 },
  grin: { mouth: M({ open: 0.55, smile: 1, wide: 1.22, teeth: 2 }), brow: [{ raise: 0.03, tilt: -0.05 }, { raise: 0.03, tilt: -0.05 }], lid: 0.18, lidTilt: 0 },
  angry: { mouth: M({ open: 0.55, smile: -0.9, wide: 1, teeth: 1, fang: [1.1, 1.1] }), brow: [{ raise: -0.04, tilt: 0.55 }, { raise: -0.04, tilt: 0.55 }], lid: 0.2, lidTilt: 0.35 },
}

/** The head's own resting face: the ω, open for the husky, and Xeo's
 *  two little fangs. */
export function restingPose(openMouth: boolean, fangs = false): FacePose {
  const f: [number, number] = fangs ? [0.62, 0.62] : [0, 0]
  return { mouth: openMouth ? M({ open: 0.2, smile: 0.75, tongue: 0.6, fang: f }) : M({ fang: f }), brow: [still, still], lid: 0, lidTilt: 0 }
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

/** Draws the mouth for `m` into `g`, where `X`, `Y` map head units to the
 *  canvas and `k` is pixels per unit. */
export function drawMouth(g: CanvasRenderingContext2D, m: MouthPose, X: (x: number) => number, Y: (y: number) => number, k: number, colors: { inside?: string; tongue?: string } = {}) {
  const open = Math.max(0, Math.min(1, m.open))
  const round = m.round
  const shut = open < 0.02
  // Where the upper lip meets the philtrum, and each corner.
  const yc = -0.625 + 0.02 * open
  const cw = 0.3 * m.wide * (1 - 0.25 * round)
  const corner = (s: number): P => [s * cw, -0.64 + 0.085 * m.smile * (1 - round) * (1 - 0.7 * m.line) + s * m.skew * 0.07 - 0.03 * round * open]
  // The upper lip, from the middle out to one corner: the ω's two bulges
  // dip under the nose, flattening as the jaw drops (the lip stretches)
  // or into one line.
  const dip = (1 - m.line) * (1 - 0.55 * open) * (1 - round)
  const upperHalf = (s: number): P[] => {
    const [cx, cy] = corner(s)
    if (round > 0.5) {
      // A round "O": its top arches up from the corners.
      const top = yc + 0.02
      return [0, 0.25, 0.5, 0.75, 1].map((t) => [s * cx * s * Math.sin((t * Math.PI) / 2), cy + (top - cy) * Math.cos((t * Math.PI) / 2)] as P)
    }
    return [
      [0, yc],
      [s * 0.06 * m.wide, yc - 0.05 * dip],
      [s * 0.15 * m.wide, yc - 0.075 * dip + (cy - yc) * 0.15],
      [s * 0.235 * m.wide, (yc - 0.05 * dip) * 0.35 + cy * 0.65],
      [cx, cy],
    ]
  }
  const L = upperHalf(-1)
  const R = upperHalf(1)
  const upper = [...L.slice().reverse(), ...R.slice(1)]
  // The lower lip, corner to corner under the opening.
  const bottom = yc - 0.035 - 0.19 * open
  const lower: P[] = []
  if (!shut) {
    const [lx, ly] = corner(-1)
    const [rx, ry] = corner(1)
    for (let i = 0; i <= 16; i++) {
      const t = i / 16
      const a = Math.PI * t
      // (round: half an ellipse; otherwise flatter, a "D" on its side)
      const x = lx + (rx - lx) * (round > 0.5 ? (1 - Math.cos(a)) / 2 : t)
      const sag = round > 0.5 ? Math.sin(a) : Math.sin(a) ** 0.6
      const base = ly + (ry - ly) * t
      lower.push([x, base + (bottom - base) * sag])
    }
  }
  const path = (pts: P[]) => pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))))
  g.lineJoin = 'round'
  g.lineCap = 'round'

  if (!shut) {
    // Inside: deep at the back of the throat, warmer toward the lip.
    g.save()
    g.beginPath()
    path(upper)
    path(lower.slice().reverse())
    g.closePath()
    const grad = g.createLinearGradient(0, Y(yc), 0, Y(bottom))
    grad.addColorStop(0, colors.inside ?? '#2a0f12')
    grad.addColorStop(1, '#5c2128')
    g.fillStyle = grad
    g.fill()
    g.clip()
    const gap = yc - bottom
    if (m.tongue > 0) {
      // The tongue, lying in the floor of the mouth, a crease down it.
      const tw = cw * 0.62
      const th = gap * 0.55 * m.tongue
      g.fillStyle = colors.tongue ?? '#e27782'
      g.beginPath()
      g.ellipse(X(0), Y(bottom + th * 0.35), tw * k, th * k, 0, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = 'rgba(150,50,62,0.55)'
      g.lineWidth = 0.008 * k
      g.beginPath()
      g.moveTo(X(0), Y(bottom + th * 0.9))
      g.lineTo(X(0), Y(bottom + th * 0.2))
      g.stroke()
    }
    const teethFill = (y0: number, y1: number) => {
      const grd = g.createLinearGradient(0, Y(y0), 0, Y(y1))
      grd.addColorStop(0, '#fffaf0')
      grd.addColorStop(1, '#e9e0d2')
      g.fillStyle = grd
      g.fillRect(X(-1), Y(Math.max(y0, y1)), 2 * k, Math.abs(y1 - y0) * k)
    }
    if (m.teeth >= 1) {
      // A row of teeth along the inside of the upper lip (and, for 2, of
      // the lower): clenched, they meet in a line across the middle.
      const h = m.teeth >= 2 ? gap * 0.52 : Math.min(0.055, gap * 0.38)
      teethFill(yc + 0.03, yc - h + 0.004)
      if (m.teeth >= 2) teethFill(bottom + gap * 0.5, bottom - 0.03)
      g.strokeStyle = 'rgba(120,90,70,0.45)'
      g.lineWidth = 0.006 * k
      for (let i = -3; i <= 3; i++) {
        const x = i * cw * 0.26
        g.beginPath()
        g.moveTo(X(x), Y(yc))
        g.lineTo(X(x), Y(m.teeth >= 2 ? bottom : yc - h))
        g.stroke()
      }
      if (m.teeth >= 2) {
        g.strokeStyle = 'rgba(70,40,30,0.7)'
        g.lineWidth = 0.007 * k
        g.beginPath()
        g.moveTo(X(-cw), Y(bottom + gap * 0.5))
        g.lineTo(X(cw), Y(bottom + gap * 0.5))
        g.stroke()
      }
    }
    g.restore()
  }

  // Fangs: small pointed canines hanging from the upper lip, inside the
  // open mouth or peeking down over the lower lip when it's shut.
  for (const [i, s] of [[0, -1], [1, 1]] as const) {
    const f = m.fang[i]
    if (f <= 0) continue
    const at = upper.reduce((best, p) => (Math.abs(p[0] - s * cw * 0.6) < Math.abs(best[0] - s * cw * 0.6) ? p : best), upper[0])
    const w = 0.032 * f
    const h = 0.068 * f
    g.beginPath()
    g.moveTo(X(at[0] - w), Y(at[1] + 0.004))
    g.quadraticCurveTo(X(at[0] - w * 0.6), Y(at[1] - h * 0.6), X(at[0] + w * 0.15 * s), Y(at[1] - h))
    g.quadraticCurveTo(X(at[0] + w * 0.75), Y(at[1] - h * 0.5), X(at[0] + w), Y(at[1] + 0.004))
    g.closePath()
    g.fillStyle = '#fffaf0'
    g.fill()
    g.strokeStyle = INK
    g.lineWidth = 0.01 * k
    g.stroke()
  }

  // Strokes, last: a brush line that swells through the middle and
  // tapers to a point, like the eyes' lid lines.
  const stroke = (pts: P[], w0: number, w1: number, w2: number) => tapered(g, pts.map(([x, y]) => [X(x), Y(y)]), w0 * k, w1 * k, w2 * k, INK)
  // The philtrum, down from the nose (not over an "O": it parts round it).
  stroke([[0, -0.5], [0, round > 0.5 ? yc + 0.02 : yc]], 0.024, 0.023, 0.021)
  if (m.line >= 1 && shut) {
    stroke(smooth([corner(-1), [-cw * 0.4, yc - 0.018], [0, yc - 0.02], [cw * 0.4, yc - 0.018], corner(1)]), 0.008, 0.026, 0.008)
  } else {
    for (const half of [L, R]) {
      const pts = smooth(half)
      stroke(pts, 0.026, 0.025, 0.01)
    }
    // The cheek hooks: each corner flicks up into the cheek, taller the
    // wider the smile (none at all when the corners turn down).
    for (const s of [-1, 1]) {
      const [cx, cy] = corner(s)
      const lift = Math.max(0, m.smile + s * m.skew * 0.9) * (1 - round) * (1 - m.line)
      if (lift < 0.05) continue
      stroke(smooth([[cx, cy], [cx + s * 0.03 * lift, cy + 0.06 * lift], [cx + s * 0.03 * lift, cy + 0.13 * lift]]), 0.013, 0.01, 0.002)
    }
  }
  if (!shut) stroke(smooth(lower), 0.008, 0.02, 0.008)
}

/** A Catmull-Rom curve through `pts`, about 8 points per span. */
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

/** A filled brush stroke along `pts`: width w0 at the start, w1 through the
 *  middle, w2 at the end, with round ends. */
function tapered(g: CanvasRenderingContext2D, pts: P[], w0: number, w1: number, w2: number, color: string) {
  if (pts.length < 2) return
  const n = pts.length
  const width = (i: number) => {
    const t = i / (n - 1)
    return t < 0.5 ? w0 + (w1 - w0) * Math.sin(t * Math.PI) : w2 + (w1 - w2) * Math.sin(t * Math.PI)
  }
  const left: P[] = []
  const right: P[] = []
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n - 1, i + 1)]
    let dx = b[0] - a[0]
    let dy = b[1] - a[1]
    const l = Math.hypot(dx, dy) || 1
    dx /= l
    dy /= l
    const w = width(i) / 2
    left.push([pts[i][0] - dy * w, pts[i][1] + dx * w])
    right.push([pts[i][0] + dy * w, pts[i][1] - dx * w])
  }
  g.fillStyle = color
  g.beginPath()
  left.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  for (let i = n - 1; i >= 0; i--) g.lineTo(right[i][0], right[i][1])
  g.closePath()
  g.fill()
  for (const [i, w] of [[0, w0], [n - 1, w2]] as const) {
    g.beginPath()
    g.arc(pts[i][0], pts[i][1], w / 2, 0, Math.PI * 2)
    g.fill()
  }
}
