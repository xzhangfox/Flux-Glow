// The show's two hosts as flat 2D heads — the husky (always on the left)
// and the fox (always on the right) — drawn from the front of Glow's own 3D
// Husky Head and Fox Head effects, in the show's colours. Drawn with plain
// canvas paths (no image files), so a reaction can move: the eyes look
// around and the lids drop, frame by frame.

export type Host = 'husky' | 'fox'

/** The show's colours (California Disco). */
export const DISCO = {
  ink: '#241a3d',
  night: '#2b2050',
  peach: '#ffc79a',
  husky: '#a191f5',
  huskyDark: '#7a68dc',
  fox: '#ff8a4c',
  foxDark: '#4a2c5e',
  cream: '#fff3e2',
  snow: '#fbf8ff',
  blue: '#46c2ff',
  amber: '#ffb238',
}

export interface Pose {
  /** where the eyes look: -1..1 across, -1..1 down */
  lookX: number
  lookY: number
  /** how far the upper lids are down, 0 (as drawn) .. 1 (shut) */
  lid: number
  mouth: 'smile' | 'flat' | 'open'
  /** blank, dotted eyes (speechless) */
  blank?: boolean
  sweat?: number
  brow?: 'angry' | 'flat' | 'up'
}

export const REST: Pose = { lookX: 0, lookY: 0, lid: 0, mouth: 'smile' }

const SIZE = 1000

/** Draws the left half with `draw`, then the same mirrored onto the right. */
function both(ctx: CanvasRenderingContext2D, draw: (side: 1 | -1) => void) {
  draw(1)
  ctx.save()
  ctx.translate(SIZE, 0)
  ctx.scale(-1, 1)
  draw(-1)
  ctx.restore()
}

const P = (d: string) => new Path2D(d)

function fillStroke(ctx: CanvasRenderingContext2D, p: Path2D, fill: string | null, stroke: string | null, w = 0) {
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill(p)
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = w
    ctx.stroke(p)
  }
}

// ---- Fox (traced from the Fox Head effect, front on) ----

const FOX_HALF =
  'M500 298 L488 296 L476 264 L466 294 Q 440 290 405 292 C 340 228 262 150 216 122 Q 190 110 186 150 C 188 250 204 360 232 442 ' +
  'L194 430 L218 478 L206 520 L176 588 L234 598 L160 628 L236 650 L150 692 L240 700 L160 750 L252 744 L206 790 L282 782 L276 818 ' +
  'Q 340 834 410 836 L428 862 L452 846 L476 864 L500 850 L500 298Z'
const FOX_WHITE =
  'M248 598 L234 598 L160 628 L236 650 L150 692 L240 700 L160 750 L252 744 L206 790 L282 782 L276 818 Q 340 834 410 836 L428 862 L452 846 L476 864 L500 850 L500 708 L440 704 Q 400 692 330 688 Q 272 680 248 598Z'
const FOX_EAR_IN = 'M246 432 C 228 350 214 270 214 200 C 260 205 300 230 330 270 C 345 330 340 400 320 420 Q 280 432 246 432Z'
const FOX_TIP = 'M192 222 C 230 200 265 194 302 198 C 270 170 240 140 216 122 Q 190 110 186 150 C 186 175 188 200 192 222Z'
const FOX_EYE = 'M284 570 L414 570 Q 420 620 412 640 Q 400 684 360 680 Q 300 668 290 586Z'
const FOX_NOSE = 'M440 712 Q 500 690 560 712 Q 552 748 500 770 Q 448 748 440 712Z'

// ---- Husky (traced from the Husky Head effect, front on) ----

const HUSKY_HALF =
  'M500 272 L486 236 L474 276 Q 420 272 350 286 C 320 250 270 205 232 192 Q 206 186 204 218 C 200 300 204 380 214 446 ' +
  'L196 470 L210 500 L190 540 L216 556 L196 600 L222 616 L204 660 L236 676 Q 262 760 330 792 Q 380 812 420 812 L440 832 L470 820 L500 834 L500 272Z'
const HUSKY_WHITE =
  'M214 446 L196 470 L210 500 L190 540 L216 556 L196 600 L222 616 L204 660 L236 676 Q 262 760 330 792 Q 380 812 420 812 L440 832 L470 820 L500 834 ' +
  'L500 646 L452 552 Q 420 486 360 482 Q 300 478 270 462 Q 245 450 226 440Z'
const HUSKY_EAR_IN = 'M232 410 C 226 340 228 270 238 226 C 276 240 312 270 330 300 C 316 350 290 392 262 420Z'
const HUSKY_EYE = 'M300 506 L424 540 Q 432 600 420 636 Q 404 666 360 664 Q 306 654 296 590 Q 292 540 300 506Z'
const HUSKY_NOSE = 'M436 664 Q 500 640 564 664 Q 556 706 500 738 Q 444 706 436 664Z'

/** One eye (the left one; the right is mirrored, so `side` flips the look). */
function eye(ctx: CanvasRenderingContext2D, host: Host, pose: Pose, side: 1 | -1) {
  const shape = P(host === 'fox' ? FOX_EYE : HUSKY_EYE)
  const [cx, cy, rx, ry] = host === 'fox' ? [362, 620, 36, 56] : [372, 590, 46, 68]
  const col = host === 'fox' ? DISCO.amber : DISCO.blue
  ctx.save()
  fillStroke(ctx, shape, '#ffffff', null)
  ctx.clip(shape)
  const lx = cx + pose.lookX * side * 34
  const ly = cy + pose.lookY * 46
  if (pose.blank) {
    ctx.fillStyle = DISCO.ink
    ctx.beginPath()
    ctx.arc(cx, cy + 10, 11, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.ellipse(lx, ly, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = DISCO.ink
    ctx.beginPath()
    ctx.ellipse(lx + 4, ly + 2, rx * 0.4, ry * 0.62, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(lx - rx * 0.35, ly - ry * 0.45, 11, 0, Math.PI * 2)
    ctx.fill()
  }
  // the upper lid, coming down in the face's colour
  if (pose.lid > 0) {
    const top = host === 'fox' ? 566 : 500
    const h = (host === 'fox' ? 118 : 170) * pose.lid
    ctx.fillStyle = host === 'fox' ? DISCO.fox : DISCO.snow
    ctx.fillRect(250, top - 40, 200, 40 + h)
    ctx.strokeStyle = DISCO.ink
    ctx.lineWidth = 16
    ctx.beginPath()
    ctx.moveTo(250, top + h)
    ctx.lineTo(450, top + h + (host === 'husky' ? 34 * (1 - pose.lid) : 0))
    ctx.stroke()
  }
  ctx.restore()
  ctx.lineWidth = 12
  ctx.strokeStyle = DISCO.ink
  ctx.stroke(shape)
  // the heavy upper lash line
  ctx.lineWidth = 20
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (host === 'fox') {
    ctx.moveTo(280, 570)
    ctx.lineTo(418, 570)
  } else {
    const b = pose.brow ?? 'angry'
    const tilt = b === 'angry' ? 34 : b === 'flat' ? 6 : -18
    ctx.moveTo(296, 506)
    ctx.lineTo(426, 506 + tilt)
  }
  ctx.stroke()
}

function mouth(ctx: CanvasRenderingContext2D, host: Host, pose: Pose) {
  ctx.strokeStyle = DISCO.ink
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 14
  const y = host === 'fox' ? 770 : 738
  ctx.beginPath()
  ctx.moveTo(500, y)
  ctx.lineTo(500, y + 26)
  ctx.stroke()
  ctx.beginPath()
  if (pose.mouth === 'flat') {
    ctx.moveTo(440, y + 44)
    ctx.lineTo(560, y + 44)
  } else if (pose.mouth === 'open') {
    ctx.moveTo(420, y + 30)
    ctx.quadraticCurveTo(500, y + 120, 580, y + 30)
    ctx.closePath()
    ctx.fillStyle = '#c2405e'
    ctx.fill()
  } else {
    ctx.moveTo(436, y + 30)
    ctx.quadraticCurveTo(468, y + 62, 500, y + 26)
    ctx.quadraticCurveTo(532, y + 62, 564, y + 30)
  }
  ctx.stroke()
}

/** Draws a host's head into a 1000 × 1000 box at (0, 0). */
export function drawHost(ctx: CanvasRenderingContext2D, host: Host, pose: Pose = REST) {
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const fox = host === 'fox'
  const main = fox ? DISCO.fox : DISCO.husky
  const pale = fox ? DISCO.cream : DISCO.snow
  // outline first, wide, so every part sits inside a clean ink edge
  both(ctx, () => fillStroke(ctx, P(fox ? FOX_HALF : HUSKY_HALF), DISCO.ink, DISCO.ink, 34))
  both(ctx, () => {
    fillStroke(ctx, P(fox ? FOX_HALF : HUSKY_HALF), main, main, 4)
    fillStroke(ctx, P(fox ? FOX_WHITE : HUSKY_WHITE), pale, pale, 3)
    fillStroke(ctx, P(fox ? FOX_EAR_IN : HUSKY_EAR_IN), fox ? DISCO.cream : '#e7defd', null)
    if (fox) fillStroke(ctx, P(FOX_TIP), DISCO.foxDark, null)
    else fillStroke(ctx, P('M232 192 Q 206 186 204 218 C 203 236 203 252 204 270 C 230 250 262 236 300 232 C 280 214 258 200 232 192Z'), DISCO.huskyDark, null)
    // brow dots
    ctx.fillStyle = pale
    ctx.beginPath()
    if (fox) ctx.ellipse(402, 461, 26, 21, 0, 0, Math.PI * 2)
    else ctx.ellipse(410, 392, 38, 22, 0, 0, Math.PI * 2)
    ctx.fill()
  })
  both(ctx, (side) => eye(ctx, host, pose, side))
  fillStroke(ctx, P(fox ? FOX_NOSE : HUSKY_NOSE), DISCO.ink, DISCO.ink, 6)
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.beginPath()
  ctx.ellipse(482, fox ? 712 : 664, 18, 8, -0.2, 0, Math.PI * 2)
  ctx.fill()
  mouth(ctx, host, pose)
  if (pose.sweat) sweatDrop(ctx, 690, 430 + 60 * pose.sweat, 1)
  ctx.restore()
}

function sweatDrop(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  const d = P('M0 -60 C 10 -30 40 -5 40 22 A 40 40 0 1 1 -40 22 C -40 -5 -10 -30 0 -60Z')
  fillStroke(ctx, d, '#8fd8ff', DISCO.ink, 10)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.ellipse(-14, 18, 8, 14, 0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** The reactions, each a pose over time (t, seconds; held at its end). */
export const REACTIONS: Record<string, { host: Host; label: string; len: number; pose: (t: number) => Pose }> = {
  husky: { host: 'husky', label: 'Husky', len: 0, pose: () => REST },
  fox: { host: 'fox', label: 'Fox', len: 0, pose: () => ({ ...REST, lookX: 0.35 }) },
  'fox-eyeroll': {
    host: 'fox',
    label: 'Eye roll',
    len: 1,
    pose: (t) => {
      // eyes swing up and round, the lids drop half, then it holds
      const u = Math.min(1, t / 0.8)
      const e = u * u * (3 - 2 * u)
      const a = -Math.PI / 2 - (1 - e) * Math.PI * 0.9
      return { lookX: Math.cos(a) * 0.9 * e + (1 - e) * 0.35, lookY: Math.sin(a) * 0.95, lid: 0.45 * e, mouth: 'flat' }
    },
  },
  'husky-speechless': {
    host: 'husky',
    label: 'Speechless',
    len: 1,
    pose: (t) => ({ lookX: 0, lookY: 0, lid: 0.15, mouth: 'flat', blank: true, brow: 'flat', sweat: Math.min(1, t / 0.9) }),
  },
}

/** A reaction drawn at `t` on a square canvas `px` across (transparent). */
export function hostCanvas(id: string, t = 0, px = 512, into?: HTMLCanvasElement): HTMLCanvasElement {
  const r = REACTIONS[id] ?? REACTIONS.husky
  const c = into ?? document.createElement('canvas')
  if (c.width !== px || c.height !== px) {
    c.width = px
    c.height = px
  }
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, px, px)
  ctx.save()
  // (the head fills 860 of the 1000 box: a margin all round)
  ctx.scale(px / 1000, px / 1000)
  ctx.translate(500, 520)
  ctx.scale(1.05, 1.05)
  ctx.translate(-500, -520)
  drawHost(ctx, r.host, r.pose(t))
  ctx.restore()
  return c
}
