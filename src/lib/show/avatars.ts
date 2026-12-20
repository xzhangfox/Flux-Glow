// The show's hosts as flat 2D heads, one for each of Glow's 3D animal heads
// (Husky, Fox, Shiba, Alien, Bear), drawn from the front of the 3D head in
// the show's colours. Drawn with plain canvas paths (no image files), so a
// reaction can move: the eyes look around and the lids drop, frame by frame.
// Everything one head looks like is in its LOOKS entry; the reactions are
// shared.

export type Host = 'husky' | 'fox' | 'shiba' | 'alien' | 'bear'

/** Every host, in the order the pickers list them. */
export const HOSTS: Host[] = ['husky', 'fox', 'shiba', 'alien', 'bear']

/** The Glow effect (3D head) each host is drawn from, and back. */
export const HOST_EFFECT: Record<Host, string> = { husky: 'huskyhead', fox: 'foxhead', shiba: 'shibahead', alien: 'alienhead', bear: 'bearhead' }
export const hostOfEffect = (effectId: string | undefined): Host | null => HOSTS.find((h) => HOST_EFFECT[h] === effectId) ?? null

export const HOST_LABEL: Record<Host, string> = { husky: 'Husky', fox: 'Fox', shiba: 'Shiba', alien: 'Alien', bear: 'Bear' }

/** Each host's colour for transitions and the like: bold, light. */
export const HOST_COLOR: Record<Host, [string, string]> = {
  husky: ['#8a6cff', '#b9a6ff'],
  fox: ['#ff8a3d', '#ffd1b8'],
  shiba: ['#ffb31f', '#ffe7a6'],
  alien: ['#2fd39c', '#b4f2d8'],
  bear: ['#ff5fa8', '#ffc4de'],
}

/** Each host's talk bubble: face, highlight, shadow (pixel bevel). */
export const BUBBLE: Record<Host, [string, string, string]> = {
  husky: ['#d6cdff', '#f1edff', '#9d8de8'],
  fox: ['#ffc79a', '#ffe6d1', '#e08a52'],
  shiba: ['#ffe28a', '#fff4c9', '#e0a83a'],
  alien: ['#b4f2d8', '#e4fff3', '#4fc49c'],
  bear: ['#ffc4de', '#ffe6f1', '#e07aa8'],
}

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
  shiba: '#ffc63d',
  shibaDark: '#e07a1f',
  alien: '#6fe3b8',
  alienDark: '#2f9f86',
  alienPale: '#eafff5',
  beret: '#5a3fb0',
  bear: '#ff9ccb',
  bearDark: '#d9609a',
  bearPale: '#fff0f6',
  cocoa: '#7a3f2a',
  cobalt: '#4f7dff',
}

export interface Pose {
  /** where the eyes look: -1..1 across, -1..1 down */
  lookX: number
  lookY: number
  /** how far the upper lids are down, 0 (as drawn) .. 1 (shut) */
  lid: number
  mouth: 'smile' | 'flat' | 'open' | 'o' | 'grin' | 'wobble' | 'smirk' | 'cry'
  /** blank = dotted (speechless), happy = ^ ^ (laughing), shut = arched shut (sobbing) */
  eyes?: 'open' | 'blank' | 'happy' | 'shut'
  /** iris size, 1 as drawn; small = shocked, scared */
  pupil?: number
  sweat?: number
  brow?: 'angry' | 'flat' | 'up'
  /** 0..1 amounts of the extras */
  blush?: number
  tears?: number
  joy?: number
  gloom?: number
  shock?: number
  sparkle?: number
  /** the whole head: scale, tilt (radians), shift (in the 1000 box) */
  scale?: number
  tilt?: number
  dx?: number
  dy?: number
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

// ---- Shiba (traced from the Shiba Head effect, front on) ----

const SHIBA_HALF =
  'M500 300 Q 430 290 372 302 C 330 240 282 178 238 142 Q 212 124 206 158 C 198 240 198 330 212 404 L 180 432 L 198 470 L 152 516 L 194 540 ' +
  'L160 598 L208 608 L192 668 Q 232 782 332 832 Q 420 868 500 868 Z'
const SHIBA_WHITE = 'M500 650 Q 450 636 420 660 Q 380 690 320 680 Q 250 668 208 608 L192 668 Q 232 782 332 832 Q 420 868 500 868 Z'
const SHIBA_EAR_IN = 'M228 384 C 222 300 226 230 236 182 C 270 212 304 254 332 302 C 302 334 262 364 228 384Z'
const SHIBA_EYE = 'M303 592 C 303 546 333 522 365 522 C 400 522 428 548 428 592 C 428 636 400 662 365 662 C 330 662 303 636 303 592Z'
const SHIBA_NOSE = 'M446 698 Q 500 680 554 698 Q 548 730 500 750 Q 452 730 446 698Z'

// ---- Alien (traced from the Alien Head effect: big ears, beret, antennae, earring) ----

const ALIEN_HALF =
  'M500 352 Q 420 350 362 372 C 322 300 246 214 176 162 Q 146 142 144 182 C 150 292 196 400 250 462 L 226 492 L 246 522 L 214 562 L 242 592 ' +
  'L222 642 L254 662 Q 272 762 352 822 Q 420 862 500 864 Z'
const ALIEN_WHITE = 'M500 640 Q 440 612 392 650 Q 330 698 254 662 Q 272 762 352 822 Q 420 862 500 864 Z'
const ALIEN_EAR_IN = 'M252 444 C 210 370 180 282 172 204 C 232 244 292 304 332 384 Q 292 424 252 444Z'
const ALIEN_V = 'M500 352 Q 430 352 384 370 Q 404 432 462 472 L 500 524 Z'
const ALIEN_EYE = 'M306 594 Q 316 546 380 546 Q 446 548 452 600 Q 448 652 380 654 Q 312 650 306 594Z'
const ALIEN_NOSE = 'M430 678 Q 500 648 570 678 Q 568 728 500 748 Q 432 728 430 678Z'

// ---- Bear (traced from the Bear Head effect: round ears, muzzle, worried brows, star eyes) ----

const BEAR_HALF =
  'M500 286 Q 404 286 326 314 C 304 252 252 224 210 244 C 160 268 162 344 220 372 Q 192 420 188 480 L 160 520 L 188 546 L 166 600 L 202 620 ' +
  'Q 216 742 302 812 Q 392 870 500 870 Z'
const BEAR_MUZZLE = 'M500 632 Q 404 632 364 700 Q 344 782 414 830 Q 452 852 500 852 Z'
const BEAR_EAR_IN = 'M192 302 A 40 40 0 1 1 272 302 A 40 40 0 1 1 192 302Z'
const BEAR_EYE = 'M308 580 C 308 532 338 508 372 508 C 408 508 436 532 436 580 C 436 628 408 652 372 652 C 338 652 308 628 308 580Z'
const BEAR_NOSE = 'M448 684 Q 500 666 552 684 Q 546 716 500 736 Q 454 716 448 684Z'

/** Everything one head looks like; the drawing and the reactions are shared. */
interface Look {
  main: string
  dark: string
  /** the pale part (muzzle, cheeks) and its colour */
  pale: string
  paleCol: string
  half: string
  earIn: string
  earInCol: string
  /** a dark patch (ear tips, forehead) */
  tip?: string
  /** brow dots: x, y, rx, ry, colour */
  dot?: [number, number, number, number, string]
  eye: { path: string; mid: [number, number]; iris: [number, number, number, number]; lidTop: number; lidH: number; lidSlant?: number }
  iris: string
  lid: string
  starEyes?: boolean
  /** the heavy lash line (or brow) over the eye: path only, stroked after */
  lash: (ctx: CanvasRenderingContext2D, pose: Pose) => void
  nose: string
  noseHi: number
  mouthY: number
  blushY: number
  tears: [number, number]
  joy: [number, number]
  /** extras: under the head, over the face (before the eyes), over everything */
  behind?: (ctx: CanvasRenderingContext2D, pose: Pose) => void
  face?: (ctx: CanvasRenderingContext2D, pose: Pose) => void
  front?: (ctx: CanvasRenderingContext2D, pose: Pose) => void
  /** colours beyond the shared ones that its pixel art may use */
  colours: string[]
}

const LOOKS: Record<Host, Look> = {
  fox: {
    main: DISCO.fox,
    dark: DISCO.foxDark,
    pale: FOX_WHITE,
    paleCol: DISCO.cream,
    half: FOX_HALF,
    earIn: FOX_EAR_IN,
    earInCol: DISCO.cream,
    tip: FOX_TIP,
    dot: [402, 461, 26, 21, DISCO.cream],
    eye: { path: FOX_EYE, mid: [356, 620], iris: [362, 620, 44, 62], lidTop: 566, lidH: 118 },
    iris: DISCO.amber,
    lid: DISCO.fox,
    lash: (ctx) => {
      ctx.moveTo(280, 570)
      ctx.lineTo(418, 570)
    },
    nose: FOX_NOSE,
    noseHi: 712,
    mouthY: 770,
    blushY: 712,
    tears: [362, 650],
    joy: [292, 598],
    colours: [],
  },
  husky: {
    main: DISCO.husky,
    dark: DISCO.huskyDark,
    pale: HUSKY_WHITE,
    paleCol: DISCO.snow,
    half: HUSKY_HALF,
    earIn: HUSKY_EAR_IN,
    earInCol: '#e7defd',
    tip: 'M232 192 Q 206 186 204 218 C 203 236 203 252 204 270 C 230 250 262 236 300 232 C 280 214 258 200 232 192Z',
    dot: [410, 392, 38, 22, DISCO.snow],
    eye: { path: HUSKY_EYE, mid: [366, 590], iris: [372, 590, 54, 74], lidTop: 500, lidH: 170, lidSlant: 34 },
    iris: DISCO.blue,
    lid: DISCO.snow,
    lash: (ctx, pose) => {
      const b = pose.brow ?? 'angry'
      const tilt = b === 'angry' ? 34 : b === 'flat' ? 6 : -18
      ctx.moveTo(296, 506)
      ctx.lineTo(426, 506 + tilt)
    },
    nose: HUSKY_NOSE,
    noseHi: 664,
    mouthY: 738,
    blushY: 690,
    tears: [372, 622],
    joy: [300, 570],
    colours: [],
  },
  shiba: {
    main: DISCO.shiba,
    dark: DISCO.shibaDark,
    pale: SHIBA_WHITE,
    paleCol: DISCO.cream,
    half: SHIBA_HALF,
    earIn: SHIBA_EAR_IN,
    earInCol: DISCO.cream,
    dot: [392, 452, 34, 22, DISCO.cream],
    eye: { path: SHIBA_EYE, mid: [365, 592], iris: [368, 598, 46, 54], lidTop: 522, lidH: 140 },
    iris: DISCO.cobalt,
    lid: DISCO.shiba,
    lash: (ctx, pose) => {
      // a round top lash, flicking out at the corner
      const up = pose.brow === 'up' ? -8 : 0
      ctx.moveTo(296, 578)
      ctx.quadraticCurveTo(318, 516 + up, 372, 516 + up)
      ctx.quadraticCurveTo(414, 518 + up, 432, 556)
    },
    nose: SHIBA_NOSE,
    noseHi: 698,
    mouthY: 750,
    blushY: 702,
    tears: [368, 640],
    joy: [300, 584],
    face: (ctx) => {
      // the darker orange on the crown, between the ears
      both(ctx, () => fillStroke(ctx, P('M500 300 Q 430 290 372 302 Q 400 330 450 338 Q 480 342 500 340 Z'), DISCO.shibaDark, null))
    },
    colours: [DISCO.shiba, DISCO.shibaDark, DISCO.cobalt, '#2b4fc4'],
  },
  alien: {
    main: DISCO.alien,
    dark: DISCO.alienDark,
    pale: ALIEN_WHITE,
    paleCol: DISCO.alienPale,
    half: ALIEN_HALF,
    earIn: ALIEN_EAR_IN,
    earInCol: '#c4f5e2',
    tip: ALIEN_V,
    dot: [392, 492, 26, 16, DISCO.alienDark],
    eye: { path: ALIEN_EYE, mid: [380, 600], iris: [384, 606, 44, 48], lidTop: 546, lidH: 110 },
    iris: DISCO.amber,
    lid: DISCO.alien,
    lash: (ctx, pose) => {
      // a heavy, slanting top lid: it always looks a little smug
      const b = pose.brow ?? 'flat'
      const tilt = b === 'angry' ? 30 : b === 'up' ? -16 : 12
      ctx.moveTo(300, 560)
      ctx.lineTo(458, 560 + tilt)
    },
    nose: ALIEN_NOSE,
    noseHi: 672,
    mouthY: 748,
    blushY: 704,
    tears: [384, 644],
    joy: [306, 588],
    face: (ctx) => {
      // two antennae poking up out of the beret, curling outwards
      both(ctx, () => {
        ctx.strokeStyle = DISCO.ink
        ctx.lineWidth = 30
        ctx.beginPath()
        ctx.moveTo(462, 330)
        ctx.quadraticCurveTo(452, 250, 404, 214)
        ctx.stroke()
        ctx.strokeStyle = DISCO.alienDark
        ctx.lineWidth = 14
        ctx.stroke()
        fillStroke(ctx, P('M374 206 A 28 28 0 1 1 430 206 A 28 28 0 1 1 374 206Z'), DISCO.amber, DISCO.ink, 12)
      })
      // the beret, with its little stalk and a gold clapperboard pin
      const beret = P('M346 408 Q 350 284 500 274 Q 650 284 654 408 Q 500 434 346 408Z')
      fillStroke(ctx, beret, DISCO.beret, DISCO.ink, 18)
      fillStroke(ctx, P('M390 330 Q 430 296 490 292 Q 440 310 410 346Z'), '#7d68d6', null)
      ctx.strokeStyle = DISCO.ink
      ctx.lineWidth = 16
      ctx.beginPath()
      ctx.moveTo(500, 276)
      ctx.lineTo(500, 244)
      ctx.stroke()
      fillStroke(ctx, P('M468 336 L532 336 L532 372 L468 372Z'), DISCO.amber, DISCO.ink, 8)
      fillStroke(ctx, P('M468 336 L532 336 L526 320 L474 320Z'), DISCO.ink, null)
    },
    front: (ctx, pose) => {
      // two little fangs at the corners of a closed mouth
      if (pose.mouth === 'smile' || pose.mouth === 'flat' || pose.mouth === 'smirk')
        both(ctx, () => fillStroke(ctx, P('M428 786 L456 790 L440 824Z'), '#ffffff', DISCO.ink, 8))
      // the striped earring, on the right ear only
      const ring = P('M806 410 Q 836 410 836 440 L836 500 Q 836 530 806 530 Q 776 530 776 500 L776 440 Q 776 410 806 410Z')
      ctx.save()
      fillStroke(ctx, ring, '#ffffff', null)
      ctx.clip(ring)
      ctx.strokeStyle = DISCO.ink
      ctx.lineWidth = 12
      for (let y = 396; y < 550; y += 28) {
        ctx.beginPath()
        ctx.moveTo(770, y)
        ctx.lineTo(842, y + 20)
        ctx.stroke()
      }
      ctx.restore()
      fillStroke(ctx, ring, null, DISCO.ink, 10)
    },
    colours: [DISCO.alien, DISCO.alienDark, DISCO.alienPale, '#c4f5e2', DISCO.beret, '#7d68d6'],
  },
  bear: {
    main: DISCO.bear,
    dark: DISCO.bearDark,
    pale: BEAR_MUZZLE,
    paleCol: DISCO.bearPale,
    half: BEAR_HALF,
    earIn: BEAR_EAR_IN,
    earInCol: DISCO.bearPale,
    eye: { path: BEAR_EYE, mid: [372, 580], iris: [374, 586, 48, 56], lidTop: 508, lidH: 144 },
    iris: DISCO.cocoa,
    lid: DISCO.bear,
    starEyes: true,
    lash: (ctx) => {
      ctx.moveTo(302, 564)
      ctx.quadraticCurveTo(326, 502, 386, 506)
      ctx.quadraticCurveTo(424, 510, 440, 548)
    },
    nose: BEAR_NOSE,
    noseHi: 684,
    mouthY: 736,
    blushY: 676,
    tears: [374, 628],
    joy: [306, 570],
    face: (ctx, pose) => {
      // thick worried brows (it always looks a bit worried), lifting with the mood
      const b = pose.brow ?? 'up'
      const [a, z] = b === 'angry' ? [424, 470] : b === 'flat' ? [440, 436] : [452, 416]
      both(ctx, () => {
        ctx.strokeStyle = DISCO.cocoa
        ctx.lineWidth = 26
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(312, a)
        ctx.quadraticCurveTo(370, (a + z) / 2 - 10, 424, z)
        ctx.stroke()
      })
    },
    colours: [DISCO.bear, DISCO.bearDark, DISCO.bearPale, DISCO.cocoa, '#4a2418'],
  },
}

/** One eye (the left one; the right is mirrored, so `side` flips the look). */
function eye(ctx: CanvasRenderingContext2D, host: Host, pose: Pose, side: 1 | -1) {
  // drawn a little bigger than traced, around the eye's middle: cuter
  const [cx, cy] = LOOKS[host].eye.mid
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(EYE_SCALE, EYE_SCALE)
  ctx.translate(-cx, -cy)
  eyeAt(ctx, host, pose, side)
  ctx.restore()
}

const EYE_SCALE = 1.18

function eyeAt(ctx: CanvasRenderingContext2D, host: Host, pose: Pose, side: 1 | -1) {
  const look = LOOKS[host]
  const shape = P(look.eye.path)
  let [cx, cy, rx, ry] = look.eye.iris
  const col = look.iris
  if (pose.eyes === 'happy' || pose.eyes === 'shut') {
    // closed: ^ for laughing, > for squeezed shut (mirrored into < on the right)
    ctx.strokeStyle = DISCO.ink
    ctx.lineWidth = 22
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    if (pose.eyes === 'happy') {
      ctx.moveTo(cx - 64, cy + 24)
      ctx.quadraticCurveTo(cx, cy - 70, cx + 64, cy + 24)
    } else {
      // 😭: shut in a soft arch with a little lash flick at each end,
      // under a worried brow that rises towards the middle
      ctx.moveTo(cx - 62, cy + 16)
      ctx.quadraticCurveTo(cx, cy - 30, cx + 62, cy + 16)
      ctx.moveTo(cx - 62, cy + 16)
      ctx.lineTo(cx - 76, cy + 34)
      ctx.moveTo(cx + 62, cy + 16)
      ctx.lineTo(cx + 74, cy + 36)
      ctx.moveTo(cx - 60, cy - 72)
      ctx.quadraticCurveTo(cx + 10, cy - 80, cx + 58, cy - 128)
    }
    ctx.stroke()
    return
  }
  ctx.save()
  fillStroke(ctx, shape, '#ffffff', null)
  ctx.clip(shape)
  const lx = cx + pose.lookX * side * 34
  const ly = cy + pose.lookY * 46
  if (pose.eyes === 'blank') {
    ctx.fillStyle = DISCO.ink
    ctx.beginPath()
    ctx.arc(cx, cy + 10, 11, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.fillStyle = col
    ctx.beginPath()
    const k = pose.pupil ?? 1
    ctx.ellipse(lx, ly, rx * k, ry * k, 0, 0, Math.PI * 2)
    ctx.fill()
    rx *= k
    ry *= k
    ctx.fillStyle = DISCO.ink
    ctx.beginPath()
    ctx.ellipse(lx + 4, ly + 2, rx * 0.4, ry * 0.62, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    if (look.starEyes) starPath(ctx, lx - rx * 0.3, ly - ry * 0.36, 26)
    else ctx.arc(lx - rx * 0.35, ly - ry * 0.42, 16, 0, Math.PI * 2)
    ctx.fill()
    // a second, small sparkle low on the other side
    ctx.beginPath()
    ctx.arc(lx + rx * 0.4, ly + ry * 0.38, 8, 0, Math.PI * 2)
    ctx.fill()
  }
  // the upper lid, coming down in the face's colour
  if (pose.lid > 0) {
    const { lidTop: top, lidH, lidSlant = 0 } = look.eye
    const h = lidH * pose.lid
    ctx.fillStyle = look.lid
    ctx.fillRect(250, top - 40, 210, 40 + h)
    ctx.strokeStyle = DISCO.ink
    ctx.lineWidth = 16
    ctx.beginPath()
    ctx.moveTo(250, top + h)
    ctx.lineTo(450, top + h + lidSlant * (1 - pose.lid))
    ctx.stroke()
  }
  ctx.restore()
  ctx.lineWidth = 12
  ctx.strokeStyle = DISCO.ink
  ctx.stroke(shape)
  // the heavy upper lash line (or brow)
  ctx.lineWidth = 20
  ctx.lineCap = 'round'
  ctx.beginPath()
  look.lash(ctx, pose)
  ctx.stroke()
}

/** A 4-point sparkle path (filled by the caller). */
function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2
    const d = i % 2 ? r * 0.36 : r
    if (i) ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
    else ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  ctx.closePath()
}

function mouth(ctx: CanvasRenderingContext2D, host: Host, pose: Pose) {
  ctx.strokeStyle = DISCO.ink
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 14
  const y = LOOKS[host].mouthY
  const m = pose.mouth
  if (m === 'grin' || m === 'cry') {
    // wide open: laughing (a D) or wailing (an arch), with a tongue
    const p = new Path2D()
    if (m === 'grin') {
      p.moveTo(404, y + 14)
      p.quadraticCurveTo(500, y + 40, 596, y + 14)
      p.quadraticCurveTo(590, y + 190, 500, y + 196)
      p.quadraticCurveTo(410, y + 190, 404, y + 14)
    } else {
      // wailing: tall and round on top, wobbly along the bottom lip
      p.moveTo(500, y + 6)
      p.bezierCurveTo(556, y + 6, 588, y + 76, 584, y + 124)
      p.quadraticCurveTo(542, y + 104, 500, y + 120)
      p.quadraticCurveTo(458, y + 104, 416, y + 124)
      p.bezierCurveTo(412, y + 76, 444, y + 6, 500, y + 6)
    }
    ctx.save()
    fillStroke(ctx, p, '#8e2346', null)
    ctx.clip(p)
    ctx.fillStyle = '#ff8fab'
    ctx.beginPath()
    ctx.ellipse(500, m === 'grin' ? y + 186 : y + 130, 74, 52, 0, 0, Math.PI * 2)
    ctx.fill()
    if (m === 'cry') {
      // top teeth
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.ellipse(500, y + 12, 50, 18, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    fillStroke(ctx, p, null, DISCO.ink, 14)
    return
  }
  ctx.beginPath()
  ctx.moveTo(500, y)
  ctx.lineTo(500, y + 26)
  ctx.stroke()
  ctx.beginPath()
  if (m === 'o') {
    ctx.ellipse(500, y + 76, 36, 46, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#8e2346'
    ctx.fill()
  } else if (m === 'wobble') {
    ctx.moveTo(430, y + 52)
    for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(445 + i * 35, y + (i % 2 ? 66 : 30), 465 + i * 35, y + 48)
  } else if (m === 'smirk') {
    ctx.moveTo(446, y + 40)
    ctx.quadraticCurveTo(514, y + 64, 576, y + 16)
  } else if (m === 'flat') {
    ctx.moveTo(440, y + 44)
    ctx.lineTo(560, y + 44)
  } else if (m === 'open') {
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
  const look = LOOKS[host]
  ctx.save()
  ctx.translate(500 + (pose.dx ?? 0), 560 + (pose.dy ?? 0))
  ctx.rotate(pose.tilt ?? 0)
  ctx.scale(pose.scale ?? 1, pose.scale ?? 1)
  ctx.translate(-500, -560)
  look.behind?.(ctx, pose)
  // outline first, wide, so every part sits inside a clean ink edge
  both(ctx, () => fillStroke(ctx, P(look.half), DISCO.ink, DISCO.ink, 34))
  both(ctx, () => {
    fillStroke(ctx, P(look.half), look.main, look.main, 4)
    fillStroke(ctx, P(look.pale), look.paleCol, look.paleCol, 3)
    fillStroke(ctx, P(look.earIn), look.earInCol, null)
    if (look.tip) fillStroke(ctx, P(look.tip), look.dark, null)
    if (look.dot) {
      // brow dots
      const [x, y, rx, ry, col] = look.dot
      ctx.fillStyle = col
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  look.face?.(ctx, pose)
  if (pose.blush) both(ctx, () => blush(ctx, look.blushY, pose.blush!))
  both(ctx, (side) => eye(ctx, host, pose, side))
  fillStroke(ctx, P(look.nose), DISCO.ink, DISCO.ink, 6)
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.beginPath()
  ctx.ellipse(482, look.noseHi, 18, 8, -0.2, 0, Math.PI * 2)
  ctx.fill()
  mouth(ctx, host, pose)
  look.front?.(ctx, pose)
  if (pose.tears) both(ctx, () => tears(ctx, host, pose.tears!))
  if (pose.joy) both(ctx, () => joyTears(ctx, host, pose.joy!))
  if (pose.gloom) gloom(ctx, pose.gloom)
  if (pose.sweat) sweatDrop(ctx, 690, 430 + 60 * pose.sweat, 1)
  if (pose.sparkle) {
    star(ctx, 800, 250, 70 * pose.sparkle)
    star(ctx, 870, 380, 36 * pose.sparkle)
  }
  ctx.restore()
  // (the marks stay put while the head jolts under them)
  if (pose.shock) bangs(ctx, pose.shock)
  ctx.restore()
}

function blush(ctx: CanvasRenderingContext2D, y: number, a: number) {
  ctx.save()
  ctx.globalAlpha = a
  ctx.fillStyle = '#ff6f9c'
  ctx.beginPath()
  ctx.ellipse(316, y, 62, 32, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#d63f73'
  ctx.lineWidth = 9
  for (const x of [290, 316, 342]) {
    ctx.beginPath()
    ctx.moveTo(x + 8, y - 14)
    ctx.lineTo(x - 8, y + 14)
    ctx.stroke()
  }
  ctx.restore()
}

/** 😭: a stream widening down from under the shut eye into a puddle, drops flying off it. */
function tears(ctx: CanvasRenderingContext2D, host: Host, a: number) {
  const [x, y] = LOOKS[host].tears
  const bottom = 930
  const end = y + (bottom - y) * Math.min(1, a / 0.7)
  const p = new Path2D()
  p.moveTo(x - 26, y)
  p.lineTo(x + 26, y)
  p.lineTo(x + 34, end)
  p.lineTo(x - 60, end)
  p.closePath()
  fillStroke(ctx, p, '#46a8e0', DISCO.ink, 18)
  const g = Math.max(0, (a - 0.6) / 0.4)
  if (g > 0) {
    // the puddle, wobbly along its top
    const q = new Path2D()
    const w = 150 * g
    q.moveTo(x - w - 20, bottom + 24)
    q.quadraticCurveTo(x - w - 30, bottom - 10, x - w + 10, bottom - 14)
    q.quadraticCurveTo(x - w / 2, bottom - 34, x - 40, bottom - 24)
    q.quadraticCurveTo(x, bottom - 40, x + 40, bottom - 20)
    q.quadraticCurveTo(x + w * 0.6, bottom - 18, x + w * 0.6, bottom + 8)
    q.quadraticCurveTo(x + w * 0.6, bottom + 40, x - 20, bottom + 40)
    q.quadraticCurveTo(x - w, bottom + 46, x - w - 20, bottom + 24)
    fillStroke(ctx, q, '#46a8e0', DISCO.ink, 16)
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(x - 30, bottom - 6, 12, 8, -0.4, 0, Math.PI * 2)
    ctx.fill()
    // drops flying out sideways
    sweatDrop(ctx, x - 150 - 40 * g, bottom - 120, 0.5 * g)
    sweatDrop(ctx, x - 190 - 30 * g, bottom - 10, 0.36 * g)
  }
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(x - 6, y + 80, 12, Math.max(0, (end - y) * 0.45))
}

/** 😂: tears jetting out of the outer eye corner and arcing down. */
function joyTears(ctx: CanvasRenderingContext2D, host: Host, a: number) {
  const [x, y] = LOOKS[host].joy
  const p = new Path2D()
  p.moveTo(x, y)
  p.bezierCurveTo(x - 90, y - 70, x - 170, y - 20, x - 180, y + 120)
  stream(ctx, p, a, 46)
  const s = 0.62 * a
  if (s > 0.05) {
    // the drop at the end of the jet
    ctx.save()
    ctx.translate(x - 180, y + 130)
    ctx.scale(s, s)
    const d = P('M0 -60 C 10 -30 40 -5 40 22 A 40 40 0 1 1 -40 22 C -40 -5 -10 -30 0 -60Z')
    fillStroke(ctx, d, '#8fd8ff', DISCO.ink, 16)
    ctx.restore()
  }
}

/** A blue stream along `p`, drawn `a` (0..1) of the way, with an ink edge. */
function stream(ctx: CanvasRenderingContext2D, p: Path2D, a: number, w: number) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.setLineDash([600 * a, 2000])
  fillStroke(ctx, p, null, DISCO.ink, w + 24)
  fillStroke(ctx, p, null, '#8fd8ff', w)
  ctx.setLineDash([])
  ctx.restore()
}

/** Manga gloom: lines hanging down the forehead. */
function gloom(ctx: CanvasRenderingContext2D, a: number) {
  ctx.save()
  ctx.globalAlpha = 0.6
  ctx.strokeStyle = DISCO.ink
  ctx.lineWidth = 12
  ctx.lineCap = 'round'
  for (const [i, x] of [400, 450, 500, 550, 600].entries()) {
    ctx.beginPath()
    ctx.moveTo(x, 300)
    ctx.lineTo(x, 300 + (90 + (i % 2) * 50) * a)
    ctx.stroke()
  }
  ctx.restore()
}

/** Three big red exclamation marks fanned out over the top-right ear. */
function bangs(ctx: CanvasRenderingContext2D, a: number) {
  for (const [i, [x, y, r, k]] of [[690, 250, -0.05, 1.35], [815, 285, 0.28, 1.2], [905, 375, 0.6, 1.05]].entries()) {
    const pop = Math.min(1, Math.max(0, a * 3 - i * 0.6))
    if (pop <= 0) continue
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(r)
    ctx.scale(k * pop, k * pop)
    const bar = P('M-36 -120 L36 -120 L22 10 L-22 10Z')
    fillStroke(ctx, bar, '#ff2d55', DISCO.ink, 16)
    ctx.beginPath()
    ctx.arc(0, 52, 26, 0, Math.PI * 2)
    ctx.fillStyle = '#ff2d55'
    ctx.fill()
    ctx.lineWidth = 16
    ctx.strokeStyle = DISCO.ink
    ctx.stroke()
    ctx.restore()
  }
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const p = new Path2D()
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2
    const d = i % 2 ? r * 0.3 : r
    if (i) p.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
    else p.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  p.closePath()
  fillStroke(ctx, p, DISCO.amber, DISCO.ink, 8)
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

const ease = (t: number, d: number) => {
  const u = Math.min(1, Math.max(0, t / d))
  return u * u * (3 - 2 * u)
}

type Reaction = { host: Host; label: string; len: number; pose: (t: number) => Pose }

/** Expressions both hosts have (the husky gets its worried brow where it fits). */
const SHARED: Record<string, { label: string; len: number; pose: (t: number, host: Host) => Pose }> = {
  eyeroll: {
    label: 'Eye roll',
    len: 1,
    pose: (t) => {
      // eyes swing up and round, the lids drop half, then it holds
      const e = ease(t, 0.8)
      const a = -Math.PI / 2 - (1 - e) * Math.PI * 0.9
      return { lookX: Math.cos(a) * 0.9 * e + (1 - e) * 0.35, lookY: Math.sin(a) * 0.95, lid: 0.45 * e, mouth: 'flat', brow: 'flat' }
    },
  },
  speechless: {
    label: 'Speechless',
    len: 1,
    pose: (t) => ({ lookX: 0, lookY: 0, lid: 0.15, mouth: 'flat', eyes: 'blank', brow: 'flat', sweat: Math.min(1, t / 0.9) }),
  },
  shy: {
    label: 'Shy',
    len: 1,
    pose: (t) => {
      const e = ease(t, 0.6)
      return { lookX: 0.55 * e, lookY: 0.6 * e, lid: 0.35 * e, mouth: 'wobble', brow: 'up', blush: e, tilt: 0.1 * e }
    },
  },
  shocked: {
    label: 'Shocked',
    len: 0.8,
    pose: (t) => {
      // a big jolt up and back, shaking as it lands
      const j = Math.sin(Math.PI * Math.min(1, t / 0.3))
      const shake = 18 * Math.sin(t * 90) * Math.max(0, 1 - t / 0.7)
      return { lookX: 0, lookY: 0, lid: 0, pupil: 0.42, mouth: 'o', brow: 'up', shock: ease(t, 0.35), scale: 1 + 0.15 * j, dy: -30 * j, dx: shake, tilt: 0.08 * Math.sin(t * 70) * Math.max(0, 1 - t / 0.6) }
    },
  },
  scared: {
    label: 'Scared',
    len: 1.2,
    pose: (t) => ({
      lookX: 0.3,
      lookY: 0.1,
      lid: 0,
      pupil: 0.5,
      mouth: 'wobble',
      brow: 'up',
      gloom: ease(t, 0.6),
      sweat: ease(t, 1),
      dx: 10 * Math.sin(t * 70) * (1 - t / 1.2),
    }),
  },
  shrink: {
    label: 'Shrink',
    len: 1,
    pose: (t) => {
      // shrinking away, trembling all the way down
      const e = ease(t, 0.8)
      return { lookX: 0.6 * e, lookY: 0.3 * e, lid: 0.3 * e, mouth: 'wobble', brow: 'up', sweat: 0.6 * e, scale: 1 - 0.64 * e, dy: 330 * e, dx: 14 * Math.sin(t * 75) }
    },
  },
  lol: {
    label: 'LOL',
    len: 1.2,
    pose: (t) => {
      const b = Math.abs(Math.sin(t * 13)) * (1 - ease(t, 1.2))
      return { lookX: 0, lookY: 0, lid: 0, eyes: 'happy', mouth: 'grin', joy: ease(t - 0.15, 0.5), dy: -36 * b, tilt: 0.05 * Math.sin(t * 13) }
    },
  },
  extra: {
    label: 'Extra',
    len: 1,
    pose: (t) => {
      const e = ease(t, 0.6)
      return { lookX: -0.6 * e, lookY: -0.5 * e, lid: 0.5 * e, mouth: 'smirk', brow: 'flat', blush: 0.45 * e, sparkle: ease(t - 0.3, 0.4), tilt: -0.14 * e }
    },
  },
  sob: {
    label: 'Sobbing',
    len: 1.2,
    pose: (t) => ({ lookX: 0, lookY: 0, lid: 0, eyes: 'shut', mouth: 'cry', brow: 'up', tears: ease(t, 0.9), dy: 10 * Math.sin(t * 22) * (1 - t / 1.2) }),
  },
}

/** The reactions, each a pose over time (t, seconds; held at its end). Husky set first, then fox. */
export const REACTIONS: Record<string, Reaction> = Object.fromEntries(
  HOSTS.flatMap((h) => [[h, { host: h, label: HOST_LABEL[h], len: 0, pose: () => (h === 'fox' ? { ...REST, lookX: 0.35 } : REST) }], ...Object.entries(shared(h))]),
)

/** The reaction ids of one host: its resting head, then its 9 reactions. */
export const reactionsOf = (host: Host) => [host, ...Object.keys(SHARED).map((k) => `${host}-${k}`)]

function shared(host: Host): Record<string, Reaction> {
  return Object.fromEntries(
    Object.entries(SHARED).map(([k, r]) => [`${host}-${k}`, { host, label: r.label, len: r.len, pose: (t: number) => r.pose(t, host) }]),
  )
}

/** Pixels across the head's 1000 box: the pixel-art resolution. */
const GRID = 80

// Every colour the heads use; each pixel snaps to the nearest one.
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const BASE = [
  DISCO.ink, DISCO.husky, DISCO.huskyDark, DISCO.fox, DISCO.foxDark, DISCO.cream, DISCO.snow, DISCO.blue, DISCO.amber,
  '#e7defd', '#ffffff', '#8fd8ff', '#c2405e', '#8e2346', '#ff8fab', '#ff6f9c', '#d63f73',
]
const PALETTES = Object.fromEntries(HOSTS.map((h) => [h, [...BASE, ...LOOKS[h].colours].map(rgb)])) as Record<Host, number[][]>

let low: HTMLCanvasElement | null = null

/** Snaps a small drawing to the palette with hard (on/off) edges, then rims it with a ring of ink and a ring of white. */
function pixelate(c: CanvasRenderingContext2D, host: Host) {
  const PALETTE = PALETTES[host]
  const img = c.getImageData(0, 0, GRID, GRID)
  const d = img.data
  const solid = new Uint8Array(GRID * GRID)
  for (let i = 0; i < GRID * GRID; i++) {
    const o = i * 4
    if (d[o + 3] < 120) {
      d[o + 3] = 0
      continue
    }
    solid[i] = 1
    let best = PALETTE[0]
    let bd = Infinity
    for (const p of PALETTE) {
      const e = (p[0] - d[o]) ** 2 + (p[1] - d[o + 1]) ** 2 + (p[2] - d[o + 2]) ** 2
      if (e < bd) [bd, best] = [e, p]
    }
    d[o] = best[0]
    d[o + 1] = best[1]
    d[o + 2] = best[2]
    d[o + 3] = 255
  }
  // a heavy outline: one more ring of ink pixels, then the white Y2K sticker rim
  const ring = (rgb: number[]) => {
    const add: number[] = []
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++) {
        const i = y * GRID + x
        if (solid[i]) continue
        if ((x > 0 && solid[i - 1]) || (x < GRID - 1 && solid[i + 1]) || (y > 0 && solid[i - GRID]) || (y < GRID - 1 && solid[i + GRID])) add.push(i)
      }
    for (const i of add) {
      solid[i] = 1
      d.set([...rgb, 255], i * 4)
    }
  }
  ring(PALETTE[0])
  ring([255, 255, 255])
  c.putImageData(img, 0, 0)
}

/** A reaction drawn at `t` on a square canvas `px` across (transparent), as pixel art. */
export function hostCanvas(id: string, t = 0, px = 512, into?: HTMLCanvasElement): HTMLCanvasElement {
  const r = REACTIONS[id] ?? REACTIONS.husky
  const c = into ?? document.createElement('canvas')
  if (c.width !== px || c.height !== px) {
    c.width = px
    c.height = px
  }
  if (!low) {
    low = document.createElement('canvas')
    low.width = low.height = GRID
  }
  const l = low.getContext('2d', { willReadFrequently: true })!
  l.clearRect(0, 0, GRID, GRID)
  l.save()
  l.scale(GRID / 1000, GRID / 1000)
  l.translate(475, 490) // (up and left a little: room for the thickness; the mirror line lands on a pixel edge)
  l.scale(0.98, 0.98)
  l.translate(-500, -520)
  drawHost(l, r.host, r.pose(t))
  l.restore()
  pixelate(l, r.host)
  thicken(low, 1)
  // the glitch re-rolls a few times a second while the reaction moves, then holds
  let seed = Math.floor(Math.min(t, r.len) * 6) + 1
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) & 0xffff
  cyberGlitch(low, 1, seed)
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, px, px)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(low, 0, 0, px, px)
  return c
}

/** A light cyberpunk glitch over a pixel-art canvas whose pixels are `cell`
 *  px, kept to the outline and outer edge (the face and the words stay clean):
 *  a couple of rows of the edge slipped sideways, a sprinkle of cyan / magenta
 *  / white noise pixels on the edge and a few broken-off bits just outside it,
 *  and a cyan / magenta colour split along the edges. Same `seed`, same glitch.
 *  `edge`: how many pixels in from the outside count as edge. */
export function cyberGlitch(c: HTMLCanvasElement, cell: number, seed: number, amount = { slices: 2, shift: 3, noise: 16, bits: 5, edge: 4 }) {
  let s = seed & 0xffff || 1
  const rnd = () => (s = (s * 1103 + 12345) & 0xffff) / 0xffff
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const { width: w, height: h } = c
  const W = Math.floor(w / cell)
  const H = Math.floor(h / cell)
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  // on the cell grid: solid cells, and interior ones (solid `edge` cells all round)
  const solid = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) solid[y * W + x] = d[((y * cell + (cell >> 1)) * w + x * cell + (cell >> 1)) * 4 + 3] > 0 ? 1 : 0
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && solid[y * W + x] === 1
  const inner = new Uint8Array(W * H)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!solid[y * W + x]) continue
      let ok = 1
      for (let dy = -amount.edge; dy <= amount.edge && ok; dy++) for (let dx = -amount.edge; dx <= amount.edge; dx++) if (!at(x + dx, y + dy)) (ok = 0)
      inner[y * W + x] = ok
    }
  const copyCell = (from: Uint8ClampedArray, fx: number, tx: number, y: number) => {
    for (let py = y * cell; py < (y + 1) * cell; py++) {
      const row = py * w * 4
      for (let i = 0; i < cell * 4; i++) d[row + tx * cell * 4 + i] = fx < 0 ? 0 : from[row + fx * cell * 4 + i]
    }
  }
  const orig = new Uint8ClampedArray(d)
  for (let k = 0; k < amount.slices; k++) {
    const y0 = Math.floor(H * (0.25 + rnd() * 0.55))
    const bh = 1 + Math.floor(rnd() * 2)
    const dx = (rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(rnd() * amount.shift))
    for (let y = y0; y < Math.min(H, y0 + bh); y++)
      for (let x = 0; x < W; x++) {
        if (inner[y * W + x]) continue // the middle stays put
        const sx = x - dx
        const inRange = sx >= 0 && sx < W
        if (inRange && inner[y * W + sx]) continue
        copyCell(orig, inRange ? sx : -1, x, y)
      }
  }
  ctx.putImageData(img, 0, 0)
  const cols = ['#00f0ff', '#ff2bd6', '#ffffff']
  let noise = 0
  let bits = 0
  for (let k = 0; k < 600 && (noise < amount.noise || bits < amount.bits); k++) {
    const x = Math.floor(rnd() * W)
    const y = Math.floor(rnd() * H)
    const i = y * W + x
    const onEdge = solid[i] && !inner[i]
    // bits only just off the edge: transparent here, solid a few pixels in
    const off = !solid[i] && (at(x - 3, y) || at(x + 3, y))
    if (onEdge ? noise >= amount.noise : !off || bits >= amount.bits) continue
    if (onEdge) noise++
    else bits++
    ctx.fillStyle = cols[Math.floor(rnd() * 3)]
    ctx.fillRect(x * cell, y * cell, cell * (onEdge ? 1 : 1 + Math.floor(rnd() * 2)), cell)
  }
  const tint = (col: string) => {
    const t = document.createElement('canvas')
    t.width = w
    t.height = h
    const g = t.getContext('2d')!
    g.drawImage(c, 0, 0)
    g.globalCompositeOperation = 'source-in'
    g.fillStyle = col
    g.fillRect(0, 0, w, h)
    return t
  }
  const cyan = tint('#00f0ff')
  const magenta = tint('#ff2bd6')
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  ctx.drawImage(cyan, -cell, 0)
  ctx.drawImage(magenta, cell, 0)
  ctx.restore()
}

/** Gives a flat pixel-art sticker some thickness: its silhouette stacked a few
 *  pixels down and right behind it, a dark side and an ink edge. */
export function thicken(c: HTMLCanvasElement, cell: number, depth = 3) {
  const ctx = c.getContext('2d')!
  const tint = (col: string) => {
    const t = document.createElement('canvas')
    t.width = c.width
    t.height = c.height
    const g = t.getContext('2d')!
    g.drawImage(c, 0, 0)
    g.globalCompositeOperation = 'source-in'
    g.fillStyle = col
    g.fillRect(0, 0, t.width, t.height)
    return t
  }
  const side = tint('#4b3b80')
  const edge = tint(DISCO.ink)
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  for (let k = 1; k < depth; k++) ctx.drawImage(side, k * cell, k * cell)
  ctx.drawImage(edge, depth * cell, depth * cell)
  ctx.drawImage(edge, (depth - 1) * cell, depth * cell)
  ctx.drawImage(edge, depth * cell, (depth - 1) * cell)
  ctx.restore()
}
