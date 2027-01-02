import * as THREE from 'three'
import type { Model, Rig } from './scene'
import { effectsBlink } from '../effectPrefs'
import { surfaceNets } from './sdfMesh'
import { addAlienDetails } from './animalDetails'
import { earPiercing } from './clapperHoop'
import { earRootRuffSdf } from './clapperHoop'
import { SynchronizedBlink } from './blink'
import { buildAccessories, fitAccessories, type AccessoryFit } from './headAccessories'
import { headAccessories } from '../effectPrefs'
import { faceMarks } from './faceMarks'
import { drawMouth, lipCurve, poseOf, restLip, restingPose, type ExpressionId, type FacePose, type MouthPose } from './mouth'
import { MOUTH_STYLE, mouthGeom, mouthRig, slitY, type MouthGeom, type MouthAnchors } from './mouthRig'
import { FaceDriver, stillFace, type FaceState } from './faceDrive'

// Stylised animal heads after a toy-like Shiba reference model (front, 3/4,
// side, back, top and bottom views): a round, deep head with full cheeks
// and the original sculpted tufts and smooth matte coat,
// chunky ears with thick rims and pale hollows, a
// short muzzle, dot brows, big cartoon eyes, a nose and a smiling mouth.
// The Shiba is the reference; the fox, husky, alien and bear derive from it,
// changing the ears, fur, eyes, muzzle, mouth, markings and colours (see
// DESIGNS).
//
// Built as one signed distance field (ears and spikes included, blended
// in), meshed with surface nets on a grid — which, unlike casting rays from
// a centre, gets the ears' hollows and the spikes right — coloured per
// vertex. Eyes and face markings are decals conformed to the surface; the
// nose and the mouth line are their own meshes. Sculpted in the reference
// sheet's units and matched to it view by view; scaled up to cover the
// wearer's whole head.

type V3 = THREE.Vector3
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const ss = THREE.MathUtils.smoothstep

function smin(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)

function ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const k0 = Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2)
  const k1 = Math.sqrt((x / (rx * rx)) ** 2 + (y / (ry * ry)) ** 2 + (z / (rz * rz)) ** 2)
  return k1 > 0 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz)
}

// ---- Designs ------------------------------------------------------------------

type Markings = 'shiba' | 'fox' | 'husky' | 'alien' | 'bear'

interface Design {
  id: string
  /** Muzzle: extra length forward, and width (1 = the Shiba's). */
  muzzle: { len: number; width: number }
  /** Ear root (x, y, z), lean out (u.x) and forward (u.z), how far it turns
   *  out (f.x), and its height, half-width and half-thickness. */
  ear: { x: number; y: number; z: number; lean: number; fwd: number; out: number; h: number; w: number; t: number; shape?: 'round' | 'leaf' }
  /** Fur clumps: length and girth scale, spacing round the head (degrees),
   *  and big pale tufts sweeping out of the cheeks (the fox's ruff). */
  fur: { len: number; girth: number; step: number; cheekTufts: boolean; earRootTufts: boolean }
  markings: Markings
  /** The upper face's modelling (see relief). */
  relief: { forehead: number; brow: number; socket: number; bridge: number; cheek: number }
  colors: { main: string; deep: string; crown: string; cream: string; earIn: string; earTip?: string; brow: string }
  /** Brows: centre, half-axes, tilt (outer end up). */
  brow: { x: number; y: number; rx: number; ry: number; tilt: number }
  /** The Shiba's brown marks beside the nose. */
  noseMarks: boolean
  /** Eyes: size (1 = the Shiba's), outer corner raised (radians), iris
   *  colours (rim, top, middle, bottom) and pupil. */
  eye: {
    size: number
    tilt: number
    rim: string
    top: string
    mid: string
    bottom: string
    pupil: string
    /** Pupil width and height (1 = the Shiba's round, open look). */
    pupilW: number
    pupilH: number
    catchLight: number
    /** An upper lid in the face's colour drawn down over the eye: how far
     *  down its edge sits at the eye's middle (0 = none, 0..1 of the eye's
     *  height) and how much it drops toward the nose. */
    lid: { cover: number; slope: number } | null
  }
  nose: { y: number; scale: number; oval?: boolean; color?: string }
  mouth: 'closed' | 'open'
}

const DESIGNS: Record<string, Design> = {
  shiba: {
    id: 'shiba',
    muzzle: { len: 0, width: 1 },
    ear: { x: 0.56, y: 0.62, z: -0.4, lean: 0.36, fwd: 0.16, out: 0.75, h: 0.94, w: 0.39, t: 0.42 },
    fur: { len: 1, girth: 1, step: 23, cheekTufts: false, earRootTufts: false },
    markings: 'shiba',
    relief: { forehead: 0.07, brow: 0.028, socket: 0.056, bridge: 0.04, cheek: 0.03 },
    colors: { main: '#d6803c', deep: '#c46e2e', crown: '#e9a062', cream: '#f1e3cf', earIn: '#f6eee2', brow: '#f5e9d6' },
    brow: { x: 0.32, y: 0.42, rx: 0.135, ry: 0.082, tilt: 0.42 },
    noseMarks: true,
    eye: { size: 1, tilt: 0, rim: '#3f86d6', top: '#163c7c', mid: '#2a63b0', bottom: '#3478c8', pupil: '#0b1530', pupilW: 1, pupilH: 1, catchLight: 1, lid: null },
    nose: { y: -0.38, scale: 1 },
    mouth: 'closed',
  },
  // A red fox: taller ears with dark backs and tips, a longer, narrower
  // muzzle, longer fur with a white ruff sweeping out of the cheeks, round
  // dot brows, amber-orange eyes tipped up at the outer corners, mouth shut.
  fox: {
    id: 'fox',
    muzzle: { len: 0.13, width: 0.86 },
    ear: { x: 0.54, y: 0.62, z: -0.4, lean: 0.4, fwd: 0.16, out: 0.75, h: 1.12, w: 0.43, t: 0.42 },
    fur: { len: 1.22, girth: 0.95, step: 22, cheekTufts: true, earRootTufts: false },
    markings: 'fox',
    relief: { forehead: 0.065, brow: 0.028, socket: 0.056, bridge: 0.03, cheek: 0.02 },
    colors: { main: '#d8662a', deep: '#bb5220', crown: '#e7823f', cream: '#f5eee4', earIn: '#f7f1e8', earTip: '#2e211c', brow: '#f6efe4' },
    brow: { x: 0.3, y: 0.42, rx: 0.085, ry: 0.075, tilt: 0 },
    noseMarks: false,
    eye: { size: 0.97, tilt: 0.08, rim: '#f08a3a', top: '#7a2c10', mid: '#c9521c', bottom: '#e9792f', pupil: '#24100a', pupilW: 0.62, pupilH: 0.95, catchLight: 0.8, lid: { cover: 0.34, slope: -0.08 } },
    nose: { y: -0.4, scale: 0.9 },
    mouth: 'closed',
  },
  // A husky: grey cap and back over a white face, a dark stripe down the
  // forehead, white fluffy brows, shorter, broader ears set wide, shorter,
  // denser fur, bright pale-blue eyes tipped up, and an open smile.
  husky: {
    id: 'husky',
    muzzle: { len: 0.06, width: 1.02 },
    ear: { x: 0.62, y: 0.6, z: -0.42, lean: 0.46, fwd: 0.12, out: 0.75, h: 0.8, w: 0.44, t: 0.42 },
    fur: { len: 0.82, girth: 0.92, step: 19, cheekTufts: false, earRootTufts: true },
    markings: 'husky',
    relief: { forehead: 0.065, brow: 0.036, socket: 0.06, bridge: 0.035, cheek: 0.025 },
    colors: { main: '#62666d', deep: '#474a50', crown: '#6c7077', cream: '#f2f1ee', earIn: '#f4f2ef', brow: '#f7f6f3' },
    brow: { x: 0.31, y: 0.56, rx: 0.14, ry: 0.065, tilt: 0.38 },
    noseMarks: false,
    eye: { size: 0.98, tilt: 0.12, rim: '#7fdcff', top: '#1677c2', mid: '#2fa3ea', bottom: '#6ad3ff', pupil: '#0b2340', pupilW: 0.62, pupilH: 0.6, catchLight: 1.1, lid: { cover: 0.2, slope: 0.12 } },
    nose: { y: -0.4, scale: 1.02 },
    mouth: 'open',
  },
  // A pair of upright ears, amber eyes and a dark dog nose share the same
  // smooth matte finish as the other heads.
  alien: {
    id: 'alien',
    muzzle: { len: 0.05, width: 1.03 },
    ear: { x: 0.7, y: 0.43, z: -0.42, lean: 3.7, fwd: 0.08, out: 0.12, h: 1.06, w: 0.36, t: 0.23, shape: 'leaf' },
    fur: { len: 0.68, girth: 1.03, step: 26, cheekTufts: false, earRootTufts: false },
    markings: 'alien',
    relief: { forehead: 0.08, brow: 0.028, socket: 0.056, bridge: 0.05, cheek: 0.05 },
    colors: { main: '#b99474', deep: '#765642', crown: '#d6b797', cream: '#ead8bd', earIn: '#79553f', brow: '#9a7657' },
    brow: { x: 0.35, y: 0.44, rx: 0.115, ry: 0.078, tilt: 0.04 },
    noseMarks: false,
    eye: { size: 1.06, tilt: 0.10, rim: '#6d4325', top: '#65401d', mid: '#ba7830', bottom: '#e4b96d', pupil: '#20170f', pupilW: 1.08, pupilH: 1.02, catchLight: 1.08, lid: null },
    nose: { y: -0.29, scale: 1.3, color: '#181c24' },
    mouth: 'closed',
  },
  bear: {
    id: 'bear',
    muzzle: { len: 0.005, width: 1.06 },
    ear: { x: 0.65, y: 0.64, z: -0.43, lean: 0.24, fwd: 0.05, out: 0.3, h: 0.53, w: 0.31, t: 0.25, shape: 'round' },
    fur: { len: 0.58, girth: 1.08, step: 29, cheekTufts: false, earRootTufts: false },
    markings: 'bear',
    relief: { forehead: 0.08, brow: 0.028, socket: 0.056, bridge: 0.045, cheek: 0.04 },
    colors: { main: '#b98550', deep: '#895b3c', crown: '#cea775', cream: '#f0dbb8', earIn: '#e6bf96', brow: '#70472e' },
    brow: { x: 0.31, y: 0.43, rx: 0.105, ry: 0.065, tilt: 0.18 },
    noseMarks: false,
    eye: { size: 0.94, tilt: 0, rim: '#c9945b', top: '#492719', mid: '#8e522f', bottom: '#ca955e', pupil: '#21140c', pupilW: 1.03, pupilH: 1.04, catchLight: 1, lid: null },
    nose: { y: -0.38, scale: 1.05 },
    mouth: 'closed',
  },
}

/** The design being built. */
let D: Design = DESIGNS.shiba

// ---- The sculpt ---------------------------------------------------------------
//
// Modelled in the reference sheet's own units: 1 = the distance between the
// eye centres, origin midway between them, +y up, +z out of the face. All
// proportions are measured off the six views; shibaHead() scales the result
// up to cover the wearer's head.

/** How much higher than the Shiba's this head's muzzle sits (Xeo's nose is
 *  well up its face). */
const lift = () => (D.id === 'alien' ? D.nose.y + 0.38 : 0)

/** The modelling of the upper face, as a push out (+) or in (-) of the
 *  smooth skull: a high rounded baby forehead, a soft brow over each eye,
 *  a shallow socket the eye sits in with the ball swelling back out of it,
 *  a dip at the bridge of the nose, and a full cheek under the eye. Kept
 *  low and wide: a hard brow ridge or a deep socket turns it grown-up. */
function relief(x: number, y: number) {
  const ax = Math.abs(x)
  const at = (dx: number, dy: number, sx: number, sy: number) => Math.exp(-((dx / sx) ** 2) - (dy / sy) ** 2)
  const R = D.relief
  const ey = D.id === 'alien' ? 0.005 : -0.02
  return (
    R.forehead * at(x, y - 0.58, 0.52, 0.36) +
    R.brow * at(ax - 0.36, y - 0.4 + 0.25 * (ax - 0.36) ** 2, 0.27, 0.12) -
    R.socket * at(ax - 0.44, y - ey, 0.3, 0.3) +
    0.55 * R.socket * at(ax - 0.47, y - ey, 0.19, 0.21) -
    R.bridge * at(x, y - 0.06, 0.17, 0.17) +
    R.cheek * at(ax - 0.5, y + 0.4, 0.24, 0.17)
  )
}

/** The two pads under the nose, before they're cut along the mouth line. */
function padsRaw(x: number, y: number, z: number) {
  const xm = x / D.muzzle.width
  const ml = D.muzzle.len
  let pads = Infinity
  // (they hang from the nose, wherever this head's sits)
  const yn = y - lift()
  for (const s of [-1, 1]) pads = smin(pads, ellipsoid(xm - s * 0.16, yn + 0.6, z - 0.4 - ml, 0.29, 0.18, 0.17), 0.035)
  return pads
}

/** Head without ears and fur locks. */
function headBody(x: number, y: number, z: number) {
  // Cranium: a round dome with enough depth to read as a full head in profile.
  // Narrowing toward the top, so the crown domes up between the ears.
  const tx = x * (1 + 0.32 * ss(y, 0.1, 1.0))
  let d = ellipsoid(tx, y - 0.1, z + 0.34, 0.84, 0.92, 0.78)
  // A full, round back of the skull, bulging out behind the ears.
  d = smin(d, ellipsoid(x * (1 + 0.12 * ss(y, 0.1, 1.0)), y - 0.02, z + 0.65, 0.78, 0.83, 0.76), 0.3)
  // The face's own modelling, on the front only.
  const front = ss(z, -0.25, 0.15)
  if (front > 0) d -= front * relief(x, y)
  // Under each ear, filling out the head's upper sides that the ears grow from.
  for (const s of [-1, 1]) d = smin(d, ellipsoid(x - s * 0.64, y - 0.4, z + 0.42, 0.3, 0.32, 0.34), 0.22)
  // Full jowls, the head's widest at the eyes' height...
  for (const s of [-1, 1]) d = smin(d, ellipsoid(x - s * 0.4, y + 0.1, z + 0.36, 0.48, 0.44, 0.56), 0.25)
  // ...tapering to a round jaw.
  d = smin(d, ellipsoid(x, y + 0.45, z + 0.12, 0.56, 0.34, 0.48), 0.25)
  // A short, round muzzle that the nose sits on, puffed out either side
  // where the mouth curls up, and the chin under it.
  const ml = D.muzzle.len
  const mw = D.muzzle.width
  const xm = x / mw
  const ym = y - lift()
  d = smin(d, ellipsoid(xm, ym + 0.4, z - 0.26 - ml, 0.3, 0.24, 0.3 + ml * 0.5), 0.18)
  for (const s of [-1, 1]) d = smin(d, ellipsoid(xm - s * 0.24, ym + 0.5, z - 0.14 - ml * 0.6, 0.26, 0.21, 0.26), 0.14)
  // Round, puffed cheeks below the eyes.
  for (const s of [-1, 1]) d = smin(d, ellipsoid(x - s * 0.46, y + 0.38, z - 0.0, 0.36, 0.32, 0.3), 0.2)
  d = smin(d, ellipsoid(xm, y + 0.72, z - 0.1 - ml * 0.6, 0.27, 0.16, 0.26), 0.15)
  // A broad, smooth chin rather than the canine's split muzzle pads.
  if (D.id === 'alien') d = smin(d, ellipsoid(x, y + 0.57, z - 0.1, 0.5, 0.27, 0.35), 0.2)
  // The two round pads under the nose that the mouth curls round: made a
  // little too big, then cut off along the resting lip line, so their lower
  // edge is exactly where the line is drawn — line and lip are one edge.
  // (The line itself is drawn on — see mouth.ts — so it can change shape.)
  let pads = padsRaw(x, y, z)
  // (cutting them can only matter where they're near the surface)
  if (pads > d + 0.03) return finishBody(d, x, y, z)
  const ax = Math.abs(x)
  const lip = lipSegment(ax)
  const [cx] = LIP[LIP.length - 1]
  // (a line's width under it, so the drawn line lies wholly on the pads'
  // front and the cut's edge shades just beneath it)
  if (lip) pads = smax(pads, (lip.y - 0.014 - y) / Math.sqrt(1 + lip.slope * lip.slope), 0.02)
  // (a jaw that opens has its lines on its own mesh, straight on the
  // surface: there the side is rounded right off, or the curl would smear)
  pads = RIGGED.has(D.id) ? smax(pads, ax - cx + 0.02, 0.2) : smax(pads, ax - cx - 0.03, 0.09)
  d = smin(d, pads, 0.03)
  return finishBody(d, x, y, z)
}

/** The last of headBody: the groove between the pads, and the neck. */
function finishBody(d: number, x: number, y: number, z: number) {
  const ml = D.muzzle.len
  // ...with a shallow groove down between them from the nose.
  d = smax(d, -(Math.hypot(x / 0.5, (z - 0.58 - ml) / 0.5) * 0.5 - 0.018 + Math.max(0, y + 0.47) * 2 + Math.max(0, -0.68 - y) * 2), 0.02)
  // A short neck at the back.
  return smin(d, ellipsoid(x, y + 0.34, z + 0.6, 0.48, 0.34, 0.5), 0.3)
}

interface Ear {
  base: V3
  /** Up the ear, across it, and out of its face (unit vectors). */
  u: V3
  r: V3
  f: V3
  h: number
  w: number
  t: number
}

function makeEar(side: number): Ear {
  const E = D.ear
  const base = V(side * E.x, E.y, E.z)
  // Seen from the side it leans a little forward (see earLocal too).
  const u = V(side * E.lean, 1, E.fwd).normalize()
  // Facing forward and out, so the hollow shows from the front and side.
  const f0 = V(side * E.out, 0, 1).normalize()
  const r = new THREE.Vector3().crossVectors(u, f0).normalize()
  const f = new THREE.Vector3().crossVectors(r, u).normalize()
  return { base, u, r, f, h: E.h, w: E.w, t: E.t }
}
let EARS: Ear[] = []

/** Ear-local coordinates: a (up), s (across), t (out of the face). */
function earLocal(e: Ear, x: number, y: number, z: number) {
  const qx = x - e.base.x
  const qy = y - e.base.y
  const qz = z - e.base.z
  const a = qx * e.u.x + qy * e.u.y + qz * e.u.z
  const k = Math.min(1, Math.max(0, a / e.h))
  return {
    a,
    s: qx * e.r.x + qy * e.r.y + qz * e.r.z,
    // The ear curves a little forward: its section slides forward as it
    // rises, the back of it bowed.
    t: qx * e.f.x + qy * e.f.y + qz * e.f.z - 0.1 * e.h * k * k,
  }
}

/** Ear half-width and half-thickness at height a: a leaf, its sides bowed
 *  out, running to a softly rounded tip. */
function earSection(e: Ear, a: number) {
  const k = Math.min(1, Math.max(0, a / e.h))
  // Below its root the ear narrows away inside the head, so it never
  // breaks out of the side of the head as a ledge.
  const root = 1 - 0.9 * ss(-a, -0.08, 0.36)
  return { w: (e.w * (1 - k ** 1.3) ** 0.8 + 0.022) * root, th: (e.t * (1 - k) ** 0.5 + 0.055) * root }
}

/** The bowl carved into the ear's front: negative inside it. */
function earCavity(e: Ear, a: number, s: number, t: number) {
  if (D.ear.shape) {
    const h = e.h * 0.57
    const centre = e.h * 0.43
    return ellipsoid(s, a - centre - e.h * 0.025, t - e.t * 0.83, e.w * 0.67, h * 0.72, e.t * 0.85)
  }
  const { th } = earSection(e, a)
  // A rounded bowl: an ellipse in section, centred out in front of the
  // ear so its floor curves and a thick rim rolls round it.
  const kc = Math.min(1, Math.max(0, (a - 0.02) / (e.h * 0.86)))
  // (closing over at the bottom, so the hollow's floor curves into the head)
  // (closing up smoothly short of the tip, so it leaves no seam there)
  const wc = (e.w * 0.62 * (1 - kc) ** 0.6 + 0.005) * Math.sqrt(ss(a, -0.06, 0.22)) * (1 - ss(a, e.h * 0.66, e.h * 0.88)) + 1e-3
  const dc = th * 1.2 + 0.01
  return Math.max((Math.hypot(s / wc, (t - th * 0.85) / dc) - 1) * Math.min(wc, dc), 0.02 - a)
}

/** A thick ear with a deep hollow in its front and a rolled rim round it. */
function earSdf(e: Ear, x: number, y: number, z: number) {
  const { a, s, t } = earLocal(e, x, y, z)
  if (D.ear.shape) {
    // A rounded disc for the bear, the bowl cut from it, keeping the
    // reference head's thick rolled rim.
    const h = e.h * 0.57
    const centre = e.h * 0.43
    const d = ellipsoid(s, a - centre, t, e.w, h, e.t)
    return smax(d, -earCavity(e, a, s, t), 0.035)
  }
  const { w, th } = earSection(e, a)
  // The back of the ear is rounder than the front.
  const tt = t < 0 ? t * 1.35 : t * 1.25
  const d = Math.max((Math.hypot(s / w, tt / th) - 1) * Math.min(w, th), -a - 0.4, a - e.h)
  return smax(d, -earCavity(e, a, s, t), 0.04)
}

/** Inside the ear's hollow (for colour), its edge softened so the pale
 *  lining doesn't meet the coat in a jagged line. */
function earHollow(e: Ear, p: V3) {
  const { a, s, t } = earLocal(e, p.x, p.y, p.z)
  if (D.ear.shape) {
    const radius = Math.hypot(s / (e.w * 0.7), (a - e.h * 0.455) / (e.h * 0.43))
    return (1 - ss(radius, 0.8, 1.06)) * ss(t, -e.t * 0.5, e.t * 0.1)
  }
  const kc = Math.min(1, Math.max(0, (a - 0.02) / (e.h * 0.86)))
  const wc = e.w * 0.5 * (1 - kc) ** 0.6 + 0.005
  const th = earSection(e, a).th
  return ss(wc - Math.abs(s), -0.022, 0.022) * ss(a, -0.01, 0.07) * ss(e.h * 0.84 - a, -0.02, 0.05) * ss(t, -th * 0.75, -th * 0.2)
}

interface Strand {
  a: V3
  m: V3
  b: V3
  ra: number
  rm: number
  rb: number
  /** A flattened lock: thin along this axis (the coat's normal), by `flat`
   *  of its width. */
  nrm?: V3
  flat?: number
}

interface Spike {
  /** A fur lock: a clump of two or three strands grown from one root,
   *  each sweeping out of the coat and back along it to its own point. */
  strands: Strand[]
  /** Or a straight cone (the soft, pale locks round the face). */
  cone?: { a: V3; b: V3; ra: number; rb: number }
  /** For the bounding test. */
  c: V3
  reach: number
  cream: boolean
  /** How far its root melts into the coat (smooth-union radius). */
  k?: number
}
let spikes: Spike[] = []
const CENTRE = V(0, -0.05, -0.4)

/** The head's surface along a direction from its centre. */
function surfaceDir(dir: V3) {
  let t = 2
  for (let i = 0; i < 80; i++) {
    const p = CENTRE.clone().addScaledVector(dir, t)
    const d = headBody(p.x, p.y, p.z)
    if (Math.abs(d) < 1e-4) break
    t -= d
  }
  return CENTRE.clone().addScaledVector(dir, t)
}

function surfaceNormal(p: V3) {
  const e = 0.004
  return V(headBody(p.x + e, p.y, p.z) - headBody(p.x - e, p.y, p.z), headBody(p.x, p.y + e, p.z) - headBody(p.x, p.y - e, p.z), headBody(p.x, p.y, p.z + e) - headBody(p.x, p.y, p.z - e)).normalize()
}

/** Each head's hair on the crown (Xi's picks): Phos a small swirl, Depay
 *  a cowlick, Xeo a little flame, Kuma two small soft tufts, Mugi none. */
const CROWN: Record<string, 'flame' | 'ahoge' | 'swirl' | 'tufts' | 'none'> = { fox: 'swirl', husky: 'ahoge', alien: 'flame', bear: 'tufts', shiba: 'none' }

/** Two or three proper locks of hair on the crown, each rising out of the
 *  coat and curling over at the tip (one capsule chain per lock, fat at
 *  the root, drawn to a point), in place of two little stubs. */
function crownLocks() {
  const CROWN_STYLE = CROWN[D.id] ?? 'none'
  if (CROWN_STYLE === 'none') return
  // (Phos's swirl a touch smaller)
  const k = D.id === 'fox' ? 0.8 : 1
  const at = (x: number, z: number) => surfaceDir(V(x, 0.96, z).sub(CENTRE).normalize())
  // [x, z on the crown, lean (x, z), length, root radius, curl (x, z)]
  const locks: [number, number, number, number, number, number, number, number][] =
    CROWN_STYLE === 'flame'
      ? [
          [0, -0.18, 0, 0.3, 0.36, 0.15, 0, 0.6],
          [-0.16, -0.22, -0.6, 0.1, 0.27, 0.12, -0.75, 0.25],
          [0.16, -0.22, 0.6, 0.1, 0.27, 0.12, 0.75, 0.25],
        ]
      : CROWN_STYLE === 'ahoge'
        ? [
            [0.02, -0.18, 0.1, 0.35, 0.46, 0.13, -0.35, 0.85],
            [-0.15, -0.26, -0.45, -0.05, 0.26, 0.11, -0.7, -0.1],
          ]
        : CROWN_STYLE === 'tufts'
          ? [
              // (two short, soft, rounded tufts leaning apart a little)
              [-0.08, -0.24, -0.3, 0.1, 0.15, 0.085, -0.6, 0.3],
              [0.08, -0.24, 0.3, 0.1, 0.13, 0.08, 0.6, 0.3],
            ]
          : [
            [0.02, -0.2, 0.35, 0.3, 0.32, 0.13, 0.8, 0.35],
            [-0.13, -0.14, -0.4, 0.35, 0.3, 0.12, -0.35, 0.8],
            [0.1, -0.32, -0.1, -0.5, 0.28, 0.11, -0.8, -0.35],
          ]
  for (const [x0, z, lx, lz, len0, ra0, cx, cz] of locks) {
    const x = x0 * k
    const len = len0 * k
    const ra = ra0 * k
    const soft = CROWN_STYLE === 'tufts'
    const a = at(x, z)
    const n = surfaceNormal(a)
    const up = n.clone().addScaledVector(V(lx, 0, lz), 0.7).normalize()
    const curl = V(cx, -0.35, cz).normalize()
    const root = a.clone().addScaledVector(n, -0.05)
    const m1 = a.clone().addScaledVector(up, len * 0.45)
    const b1 = m1.clone().addScaledVector(up.clone().lerp(curl, 0.35).normalize(), len * 0.3)
    const m2 = b1.clone().addScaledVector(up.clone().lerp(curl, 0.75).normalize(), len * 0.22)
    const b2 = m2.clone().addScaledVector(curl, len * 0.2)
    const strands: Strand[] = [
      { a: root, m: m1, b: b1, ra, rm: ra * 0.72, rb: ra * 0.45 },
      { a: b1, m: m2, b: b2, ra: ra * 0.45, rm: ra * (soft ? 0.38 : 0.25), rb: soft ? ra * 0.3 : 0.012 },
    ]
    const c = a.clone().addScaledVector(up, len * 0.4)
    let reach = 0
    for (const st of strands) reach = Math.max(reach, c.distanceTo(st.a) + st.ra, c.distanceTo(st.m) + st.rm, c.distanceTo(st.b) + st.rb)
    spikes.push({ strands, c, reach: reach + 0.08, cream: false })
  }
}

/** Flowing locks on the sides and out of the ears (Xi liked the crown's);
 *  the soft pale fur round the face keeps its plain cones. */
const FLOW = true
/** Flattened, S-curved clumps melted into the coat (Xi: the cones read as
 *  bamboo shoots, the pale fluff neither soft nor furry). */
const CLUMPS = true

/** One flowing lock as two capsule chains: up out of the coat along
 *  `out`, then bending over toward `curl`, fat at the root and drawn down
 *  to `tip`. */
function lockStrands(a: V3, out: V3, curl: V3, len: number, ra: number, tip: number): Strand[] {
  const root = a.clone().addScaledVector(out, -0.05)
  const m1 = a.clone().addScaledVector(out, len * 0.42)
  const b1 = m1.clone().addScaledVector(out.clone().lerp(curl, 0.4).normalize(), len * 0.3)
  const m2 = b1.clone().addScaledVector(out.clone().lerp(curl, 0.8).normalize(), len * 0.22)
  const b2 = m2.clone().addScaledVector(curl, len * 0.18)
  return [
    { a: root, m: m1, b: b1, ra, rm: ra * 0.72, rb: ra * 0.45 },
    { a: b1, m: m2, b: b2, ra: ra * 0.45, rm: Math.max(tip, ra * 0.25), rb: tip },
  ]
}

/** A clump of fur as a stylised sculpt has it: a flattened, leaf-shaped
 *  lock (wide across the coat, thin off it) that leaves the coat low,
 *  lies along it in an S and lifts its tip off at the end. Its root melts
 *  into the coat, so the coat reads as one mass breaking into points at
 *  its edge rather than separate cones stuck on. Soft (pale) ones are
 *  broader, fuller and end in a rounded point. */
function pushClump(a: V3, n: V3, lean: V3, len: number, w: number, cream: boolean, soft: boolean) {
  const side = new THREE.Vector3().crossVectors(n, lean).normalize()
  const k = sr() - 0.5
  // the lie, with a little sideways swing so neighbours don't march in step
  const l1 = lean.clone().addScaledVector(side, k * 0.35).normalize()
  const l2 = lean.clone().addScaledVector(side, -k * 0.25).normalize()
  // leaves the coat at a low angle, runs along it, and flicks its tip
  // up and out past the silhouette
  const d1 = l1.clone().multiplyScalar(0.8).addScaledVector(n, soft ? 0.6 : 0.5).normalize()
  const d2 = l1.clone().multiplyScalar(0.9).addScaledVector(n, 0.18).normalize()
  const d3 = l2.clone().multiplyScalar(0.75).addScaledVector(n, soft ? 0.55 : 0.6).normalize()
  const p0 = a.clone().addScaledVector(n, -0.05)
  const p1 = a.clone().addScaledVector(d1, len * 0.3)
  const p2 = p1.clone().addScaledVector(d2, len * 0.32)
  const p3 = p2.clone().addScaledVector(d2.clone().lerp(d3, 0.5).normalize(), len * 0.2)
  const p4 = p3.clone().addScaledVector(d3, len * 0.18)
  const f = soft ? 0.6 : 0.5
  const tip = soft ? w * 0.16 : 0.008
  const strands: Strand[] = [
    { a: p0, m: p1, b: p2, ra: w, rm: w * 0.86, rb: w * 0.66, nrm: n, flat: f },
    { a: p2, m: p3, b: p4, ra: w * 0.66, rm: w * (soft ? 0.44 : 0.34), rb: tip, nrm: n, flat: f },
  ]
  const c = p2.clone()
  let reach = 0
  for (const st of strands) reach = Math.max(reach, c.distanceTo(st.a) + st.ra, c.distanceTo(st.m) + st.rm, c.distanceTo(st.b) + st.rb)
  spikes.push({ strands, c, reach: reach + 0.1, cream, k: soft ? 0.05 : 0.04 })
}

/** A flowing lock pushed as a spike (any colour). */
function pushLock(a: V3, out: V3, curl: V3, len: number, ra: number, cream: boolean, tip = 0.012) {
  if (CLUMPS) {
    const n = surfaceNormal(a)
    const lean = curl.clone().addScaledVector(n, -curl.dot(n))
    if (lean.lengthSq() < 1e-6) lean.copy(out)
    pushClump(a, out.clone().lerp(n, 0.5).normalize(), lean.normalize(), len * 1.1, ra, cream, true)
    return
  }
  const strands = lockStrands(a, out, curl, len, ra, tip)
  const c = a.clone().addScaledVector(out, len * 0.4)
  let reach = 0
  for (const st of strands) reach = Math.max(reach, c.distanceTo(st.a) + st.ra, c.distanceTo(st.m) + st.rm, c.distanceTo(st.b) + st.rb)
  spikes.push({ strands, c, reach: reach + 0.08, cream })
}

function pushSpike(a: V3, out: V3, len: number, ra: number, cream: boolean, rb = 0.012, nrm?: V3) {
  // (none round the corners of a mouth that opens: it would stick through
  // the lips, and leave the mouth's own mesh ragged there)
  if (RIGGED.has(D.id) && Math.abs(a.x) < GEOM.cx + 0.16 && a.z > GEOM.front - 0.5) {
    const ly = slitY(GEOM, Math.abs(a.x))
    if (a.y < ly + 0.12 && a.y > ly - 0.32) return
  }
  const n = nrm ?? surfaceNormal(a)
  // Which way it sweeps along the coat.
  const lean = out.clone().addScaledVector(n, -out.dot(n))
  if (lean.lengthSq() < 1e-6) lean.set(0, -1, 0).addScaledVector(n, -n.y)
  lean.normalize()
  const side = new THREE.Vector3().crossVectors(n, out)
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
  side.normalize()
  const soft = rb > 0.02
  const strands: Strand[] = []
  // One bold lock, sweeping out of the coat and back along it, full at
  // the root and tapering to its point...
  if (CLUMPS) {
    // (soft/pale ones broader and shorter; the coat's longer and slimmer)
    if (soft || cream) pushClump(a, n, lean, len * 1.7, ra * 0.95, cream, true)
    else {
      // (short-coated heads too: a stubby lock reads as a lump, so no lock
      // is shorter than about four and a half times its width)
      const L = Math.max(len * 2.1, 0.44)
      pushClump(a, n, lean, L, Math.min(ra * 0.8, L / 4.5), cream, false)
      // ...and a shorter one tucked in beside it, so the locks overlap and
      // hide each other's roots
      const side = new THREE.Vector3().crossVectors(n, lean).normalize()
      const a2 = surfaceDir(a.clone().addScaledVector(side, ra * 1.2).addScaledVector(lean, len * 0.35).sub(CENTRE).normalize())
      pushClump(a2, surfaceNormal(a2), lean, L * 0.67, Math.min(ra * 0.65, L / 6), cream, false)
    }
    return
  }
  if (FLOW && !soft && !cream) {
    // A flowing lock, as on the crown: rising out of the coat, then
    // curling over along the lie of the coat to a fine point (a little to
    // one side or the other, so neighbours don't march in step).
    const k = sr() < 0.5 ? -1 : 1
    const curl = lean.clone().addScaledVector(side, k * 0.3 * sr()).normalize()
    strands.push(...lockStrands(a, out.clone().lerp(lean, 0.25).normalize(), curl, len * 1.3, ra * 0.95, 0.01))
  } else {
    const root = a.clone().addScaledVector(out, -0.05)
    const m = a.clone().addScaledVector(out, len * 0.5)
    // (the pale, soft locks round the face stay straight: bent, they read
    // as lumps from the front)
    const dir1 = soft || cream ? out : out.clone().multiplyScalar(0.62).addScaledVector(lean, 0.62).normalize()
    const b = m.clone().addScaledVector(dir1, len * (soft || cream ? 0.5 : 0.58))
    strands.push({ a: root, m, b, ra, rm: rb + (ra - rb) * 0.57, rb: soft ? rb : rb * 0.9 })
    // ...every other one splitting near its tip into a second, shorter
    // point off to one side, so the coat reads as locks of hair rather
    // than a row of identical cones.
    if (!soft && !cream && len > 0.2 && sr() < 0.55) {
      const k = sr() < 0.5 ? -1 : 1
      const a2 = m.clone().addScaledVector(dir1, len * 0.08)
      const m2 = a2.clone().addScaledVector(dir1.clone().addScaledVector(side, k * 0.55).normalize(), len * 0.16)
      const b2 = m2.clone().addScaledVector(dir1.clone().addScaledVector(side, k * 0.35).addScaledVector(lean, 0.3).normalize(), len * 0.2)
      strands.push({ a: a2, m: m2, b: b2, ra: ra * 0.42, rm: ra * 0.26, rb: rb * 0.8 })
    }
  }
  if (soft || cream) {
    const a0 = a.clone().addScaledVector(out, -0.05)
    const b = a.clone().addScaledVector(out, len)
    spikes.push({ strands: [], cone: { a: a0, b, ra, rb }, c: a0.clone().lerp(b, 0.5), reach: (len + 0.05) / 2 + ra + 0.08, cream })
    return
  }
  const c = a.clone().addScaledVector(out, len * 0.45)
  let reach = 0
  for (const st of strands) reach = Math.max(reach, c.distanceTo(st.a) + st.ra, c.distanceTo(st.m) + st.rm, c.distanceTo(st.b) + st.rb)
  spikes.push({ strands, c, reach: reach + 0.08, cream })
}

/** A tapering capsule from p (radius r0) to q (r1). */
function seg(px: number, py: number, pz: number, p: V3, q: V3, r0: number, r1: number, n?: V3, f = 1) {
  const abx = q.x - p.x
  const aby = q.y - p.y
  const abz = q.z - p.z
  const l2 = abx * abx + aby * aby + abz * abz
  const h = ((px - p.x) * abx + (py - p.y) * aby + (pz - p.z) * abz) / l2
  const t = Math.min(1, Math.max(0, h))
  const dx = px - (p.x + abx * t)
  const dy = py - (p.y + aby * t)
  const dz = pz - (p.z + abz * t)
  const r = r0 + (r1 - r0) * t
  if (!n || f >= 1) return Math.sqrt(dx * dx + dy * dy + dz * dz) - r
  // Flattened: squash the cross-section along n to f of its width.
  const dn = dx * n.x + dy * n.y + dz * n.z
  const d2 = dx * dx + dy * dy + dz * dz - dn * dn
  return (Math.sqrt(d2 + (dn * dn) / (f * f)) - r) * f
}

/** A fur lock: its strands, softly merged where they share a root. */
function spikeSdf(px: number, py: number, pz: number, s: Spike) {
  if (s.cone) {
    const { a, b, ra, rb } = s.cone
    const abx = b.x - a.x
    const aby = b.y - a.y
    const abz = b.z - a.z
    const l2 = abx * abx + aby * aby + abz * abz
    const h = ((px - a.x) * abx + (py - a.y) * aby + (pz - a.z) * abz) / l2
    const t = Math.min(1, Math.max(0, h))
    const dx = px - (a.x + abx * t)
    const dy = py - (a.y + aby * t)
    const dz = pz - (a.z + abz * t)
    const r = rb + (ra - rb) * (1 - t) ** 0.8
    return (Math.sqrt(dx * dx + dy * dy + dz * dz) - r) * 0.85 + Math.max(0, h - 1) * Math.sqrt(l2) * 0.15
  }
  let d = Infinity
  for (const st of s.strands) {
    const e = smin(seg(px, py, pz, st.a, st.m, st.ra, st.rm, st.nrm, st.flat), seg(px, py, pz, st.m, st.b, st.rm, st.rb, st.nrm, st.flat), 0.03)
    d = smin(d, e, 0.05)
  }
  return d * 0.9
}

let srnd = 11
const sr = () => (srnd = (srnd * 16807) % 2147483647) / 2147483647

/** Farther off the bare head than any lock reaches (set by buildSpikes). */
let spikeOut = Infinity

function buildSpikes() {
  spikeOut = Infinity
  spikes = []
  srnd = 11
  const F = D.fur
  // The ruff: crisp cones of fur in staggered columns, starting at the
  // edge of the face (just ahead of the ears) and running back round the
  // sides and the edge of the back. High up they point back and up, at
  // the middle straight back, low down back and down; each stands well off
  // the head. The face, the crown and the middle of the back stay smooth.
  const rows: [number, number, number][] = [
    // height (of the direction from the head's centre), first and last
    // angle round from the front (180 = the middle of the back)
    [0.6, 104, 140],
    [0.32, 96, 145],
    [0.04, 92, 150],
    [-0.24, 88, 155],
    [-0.5, 82, 165],
    // (nothing lower: fur under the head pokes into the wearer's neck and
    // collar)
  ]
  for (const s of [-1, 1])
    rows.forEach(([y, from, to], row) => {
      const step = F.step
      for (let ang = from + (row % 2) * step * 0.5; ang <= to + 0.1; ang += step) {
        if (ang > 179 && s > 0) continue
        const phi = THREE.MathUtils.degToRad(ang + (sr() - 0.5) * 5)
        const yy = y + (sr() - 0.5) * 0.05
        const p = surfaceDir(V(s * Math.sin(phi), yy, Math.cos(phi)).normalize())
        const n = surfaceNormal(p)
        // The lie: back along the head, lifting up high and drooping low.
        // (round the head toward the back, and at the back itself, where
        // "back" would point straight out of the coat, draped down it)
        const back = ss(ang, 115, 170)
        const flowDir = V(0, 0.55 * y - 0.15 - 1.2 * back, -(1 - back))
        flowDir.addScaledVector(n, -flowDir.dot(n)).normalize()
        const out = n.clone().multiplyScalar(1.35 - 0.45 * back).add(flowDir).normalize()
        const big = 1 + 0.15 * ss(-y, -0.2, 0.5)
        const cream = creamAt(p) > 0.5 && ang < 120
        pushSpike(p, out, (0.24 + sr() * 0.04) * big * F.len, (0.13 + sr() * 0.015) * big * F.girth, cream)
      }
    })
  // The fox's ruff: big pale tufts sweeping out and down from the cheeks.
  if (F.cheekTufts)
    for (const s of [-1, 1])
      // Soft, rounded locks in two layers, the outer ones longer.
      for (const [y, z, len, ra, oy] of [
        [-0.08, -0.12, 0.24, 0.11, -0.1],
        [-0.26, -0.02, 0.32, 0.13, -0.3],
        [-0.44, -0.06, 0.34, 0.13, -0.5],
        [-0.18, -0.3, 0.26, 0.12, -0.2],
        [-0.38, -0.3, 0.3, 0.12, -0.45],
      ])
        pushSpike(surfaceDir(V(s * 0.95, y, z - CENTRE.z).normalize()), V(s, oy, -0.3).normalize(), len, ra, true, 0.045)
  // (no nape point or throat fluff: the underside stays clean)
  // A small tuft on the crown, and a ridge of it running back down the head.
  crownLocks()
  // (and a ridge running back down the head; none on Mugi, whose head is
  // left smooth on top)
  if (D.id !== 'shiba') for (const [x, y, z, ox, oy, oz, len, ra] of [
    [0, 0.93, -0.55, 0, 0.6, -1, 0.2, 0.07],
    [0, 0.78, -0.9, 0, 0.4, -1, 0.18, 0.07],
  ])
    pushSpike(surfaceDir(V(x, y, z).sub(CENTRE).normalize()), V(ox, oy, oz).normalize(), len, ra, false)
  for (const s of [-1, 1]) {
    // Points up the sides of the head, in front of each ear's base.
    for (const [x, y, z, len, ra] of [
      [0.42, 0.84, -0.12, 0.22, 0.1],
      [0.66, 0.62, -0.18, 0.22, 0.1],
      [0.86, 0.36, -0.3, 0.22, 0.105],
    ])
      pushSpike(surfaceDir(V(s * x, y, z).sub(CENTRE).normalize()), V(s * 0.55, 0.75, 0.3).normalize(), len, ra, false)
    // A pale tuft out of each ear's hollow, at its outer base, poking out
    // past the rim.
    const e = EARS[s < 0 ? 0 : 1]
    if (!e) continue // The alien has separately sculpted ears.
    const out = e.r.clone().multiplyScalar(Math.sign(e.r.x * s))
    const a = e.base.clone().addScaledVector(e.u, 0.08).addScaledVector(out, e.w * 0.55).addScaledVector(e.f, 0.12)
    const tuftOut = out.clone().addScaledVector(e.u, 0.05).addScaledVector(e.f, 0.45).normalize()
    // (flowing: out of the hollow, then curling up along the ear)
    if (FLOW) pushLock(a, tuftOut, out.clone().multiplyScalar(0.5).addScaledVector(e.u, 1).normalize(), 0.3, 0.1, true, 0.015)
    else pushSpike(a, tuftOut, 0.26, 0.1, true)
    // The husky's white fluff round the outside of each ear's root.
    if (F.earRootTufts)
      for (const [du, len, ra, up] of [
        [-0.05, 0.22, 0.1, -0.1],
        [0.08, 0.2, 0.09, 0.25],
        [0.2, 0.17, 0.08, 0.5],
      ]) {
        const at = e.base.clone().addScaledVector(e.u, du).addScaledVector(out, e.w * 0.85)
        const o = out.clone().addScaledVector(e.u, up).addScaledVector(e.f, 0.2).normalize()
        if (FLOW) pushLock(at, o, out.clone().addScaledVector(e.u, -0.6).normalize(), len * 1.1, ra, true, 0.018)
        else pushSpike(at, o, len, ra, true, 0.03)
      }
  }
  spikeOut = 0.1
  for (const s of spikes) spikeOut = Math.max(spikeOut, headBody(s.c.x, s.c.y, s.c.z) + s.reach + 0.1)
}

function sdf(x: number, y: number, z: number) {
  return sdfOf(x, y, z, true)
}

/** The head with its fur but without ears (what a hat or a string of
 *  lights rests on). */
const furSdf = (x: number, y: number, z: number) => sdfOf(x, y, z, false)

function sdfOf(x: number, y: number, z: number, ears: boolean) {
  let d = headBody(x, y, z)
  if (ears) for (const e of EARS) d = smin(d, earSdf(e, x, y, z), 0.18)
  // (no lock reaches this far out, and deep inside none can matter: skip
  // the lot, which is most of the grid)
  if (d < spikeOut && d > -0.2) for (const s of spikes) {
    const dx = x - s.c.x
    const dy = y - s.c.y
    const dz = z - s.c.z
    if (dx * dx + dy * dy + dz * dz > s.reach * s.reach) continue
    d = smin(d, spikeSdf(x, y, z, s), s.k ?? 0.035)
  }
  if (D.id === 'alien') d = smin(d, earRootRuffSdf(x, y, z), 0.065)
  return d
}

/** The heads whose jaw opens (the rest still draw their mouths). */
/** The heads whose jaw really opens (mouthRig.ts); the rest draw theirs. */
const RIGGED = new Set<string>(['shiba', 'fox', 'husky', 'alien', 'bear'])

// ---- Colour ---------------------------------------------------------------------


function nearSpike(p: V3) {
  let best: Spike | null = null
  let bd = 0.02
  for (const s of spikes) {
    if (p.distanceToSquared(s.c) > s.reach * s.reach) continue
    const d = spikeSdf(p.x, p.y, p.z, s)
    if (d < bd) {
      bd = d
      best = s
    }
  }
  return best
}

/** How cream a point of the head is (0 coat .. 1 cream). */
function creamAt(p: V3) {
  if (D.markings === 'bear') return (1 - ss(Math.hypot(p.x / 0.49, (p.y + 0.5) / 0.31), 0.92, 1.04)) * ss(p.z, -0.05, 0.12)
  if (D.markings === 'alien') {
    // One continuous cheek-and-eye mask, with a low nose-bridge notch.
    // Both the eyes and muzzle use exactly the same cream, without discs.
    const ax = Math.abs(p.x)
    const arch = 0.17 + 0.27 * Math.exp(-(((ax - 0.48) / 0.32) ** 2))
    const bridge = 0.18 * Math.exp(-((ax / 0.18) ** 2))
    const temple = ss(ax, 0.55, 0.8)
    const border = arch - bridge - 0.45 * ss(ax, 0.72, 1.04) + 0.38 * temple
    return ss(border - p.y, -0.085, 0.07) * ss(p.z, -0.38 - 0.17 * temple, 0.05 - 0.1 * temple)
  }
  return D.markings === 'husky' ? huskyMask(p) : shibaMask(p)
}

/** The husky's white face: everything in front below a line just over the
 *  eyes, but for a dark stripe down the middle of the forehead narrowing
 *  between the eyes; round the sides and down the throat as on the Shiba. */
function huskyMask(p: V3) {
  const ax = Math.abs(p.x)
  const stripe = 0.07 + 0.2 * ss(p.y, -0.12, 0.3)
  // (arching up over each eye, dipping to the stripe and down the sides)
  // (well clear of the eyes' tops, which sit at about 0.3)
  const line = 0.44 - 0.45 * ss(ax, 0.72, 1.05) - 0.14 * ss(0.3, 0.1, ax)
  let c = ss(line - p.y, -0.032, 0.032) * (1 - ss(stripe - ax, -0.026, 0.026) * ss(p.y, -0.2, -0.12))
  c *= ss(p.z, -0.65 - 0.3 * ss(-p.y, 0.1, 0.6), -0.42 - 0.3 * ss(-p.y, 0.1, 0.6))
  return Math.max(c, shibaMask(p))
}

function shibaMask(p: V3) {
  const ax = Math.abs(p.x)
  // The face: cream from just under the eyes down, the orange of the nose
  // bridge running down in a soft point to the nose.
  const line = -0.21 - 0.1 * ss(0.24, 0.02, ax) - 0.16 * ss(ax, 0.6, 1.0)
  let c = ss(line - p.y, -0.028, 0.028)
  // ...round the sides only as far back as the ears, sweeping down, and
  // not under the jaw...
  c *= ss(p.z, -0.62 - 0.3 * ss(-p.y, 0.3, 0.7), -0.4 - 0.3 * ss(-p.y, 0.3, 0.7)) * ss(p.y, -0.8, -0.7)
  // ...where it runs back down the throat in a narrowing V.
  const hw = 0.08 + 0.55 * ss(p.z, -1.15, -0.1)
  c = Math.max(c, ss(-p.y, 0.6, 0.7) * ss(hw - ax, -0.02, 0.02))
  return c
}

function colorAt(p: V3): THREE.Color {
  const C = D.colors
  const CREAM = new THREE.Color(C.cream)
  const EAR_CREAM = new THREE.Color(C.earIn)
  const sp = nearSpike(p)
  if (sp?.cream) return CREAM
  const c = new THREE.Color(C.main).lerp(new THREE.Color(C.deep), ss(-p.z, 0.3, 1.2) * 0.6)
  // A paler, sunlit crown and forehead.
  c.lerp(new THREE.Color(C.crown), ss(p.y, 0.3, 0.9) * ss(p.z, -0.6, 0.1) * 0.4)
  // The fox's ears: dark on the back and toward the tip.
  if (C.earTip)
    for (const e of EARS) {
      const { a, t } = earLocal(e, p.x, p.y, p.z)
      if (a > 0) c.lerp(new THREE.Color(C.earTip), Math.max(ss(a, e.h * 0.5, e.h * 0.7), ss(-t, 0.0, 0.06) * ss(a, 0.1, 0.3)) * (earSdf(e, p.x, p.y, p.z) < 0.01 ? 1 : 0))
    }
  c.lerp(CREAM, creamAt(p))
  if (D.id === 'alien') c.lerp(CREAM, 1 - ss(earRootRuffSdf(p.x, p.y, p.z), 0.002, 0.075))
  // The ears' hollows: cream, a little deeper toward their roots.
  for (const e of EARS) {
    const h = earHollow(e, p)
    if (h <= 0) continue
    const { a } = earLocal(e, p.x, p.y, p.z)
    const shade = 0.93 + 0.07 * ss(a, 0.02, 0.4)
    c.lerp(EAR_CREAM.clone().multiplyScalar(shade), h)
  }
  return c
}

// ---- Face features ------------------------------------------------------------

/** The surface point at (x, y), marching in from the front. */
function onFront(x: number, y: number) {
  const q = V(x, y, 2)
  for (let i = 0; i < 300; i++) {
    const d = sdf(q.x, q.y, q.z)
    if (d < 5e-4) break
    q.z -= Math.max(d * 0.8, 1e-3)
  }
  return q
}

/** Attachment on the scalp, underneath the small feelers. */
function onBareFront(x: number, y: number) {
  const q = V(x, y, 2)
  for (let i = 0; i < 120; i++) {
    const d = headBody(q.x, q.y, q.z)
    if (d < 0.0005) break
    q.z -= Math.max(0.001, d * 0.8)
  }
  return q
}

function canvasTexture(W: number, H: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** The eye's outline in a unit box (x right, y down), for the wearer's
 *  right eye (on the viewer's left), traced off the sheet: an egg, taller
 *  than wide, its top highest toward the nose and its outer side fuller
 *  and lower. */
const EYE_PTS: [number, number][] = [
  [0.07, 0.21], [0.26, 0.08], [0.59, 0.01], [0.85, 0.06], [0.96, 0.23], [0.99, 0.47],
  [0.93, 0.75], [0.8, 0.94], [0.5, 1.0], [0.2, 0.9], [0.04, 0.7], [0.0, 0.45],
]
const EYE_MARGIN = 0.12

/** A smooth closed curve through EYE_PTS (midpoint quadratics), scaled by
 *  `grow` about the eye's middle and shifted by (dx, dy). */
function eyePath(g: CanvasRenderingContext2D, W: number, H: number, grow = 0, dx = 0, dy = 0) {
  const k = 1 - 2 * EYE_MARGIN
  const P = ([x, y]: [number, number]): [number, number] => [W * (EYE_MARGIN + (0.5 + (x - 0.5) * (1 + grow) + dx) * k), H * (EYE_MARGIN + (0.5 + (y - 0.5) * (1 + grow) + dy) * k)]
  const points: [number, number][] = D.id === 'alien'
    ? [[0, 0.22], [0.18, 0.1], [0.52, 0.12], [0.84, 0.24], [1, 0.45], [0.9, 0.72], [0.61, 0.89], [0.27, 0.85], [0.04, 0.62]]
    : EYE_PTS
  const n = points.length
  const mid = (i: number): [number, number] => {
    const a = points[i % n]
    const b = points[(i + 1) % n]
    return P([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
  }
  g.beginPath()
  g.moveTo(...mid(0))
  for (let i = 1; i <= n; i++) g.quadraticCurveTo(...P(points[i % n]), ...mid(i))
  g.closePath()
}

/** The eye's outline (as eyePath draws it) as points in the unit box. */
function eyeRing() {
  const pts = EYE_PTS
  const n = pts.length
  const mid = (i: number): [number, number] => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2]
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = mid(i)
    const c = pts[(i + 1) % n]
    const b = mid(i + 1)
    for (let j = 0; j < 16; j++) {
      const t = j / 16
      out.push([(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]])
    }
  }
  return out
}

/** A small repeatable random stream. */
function seeded(seed: number) {
  let x = seed * 9301 + 49297
  return () => ((x = (x * 9301 + 49297) % 233280) / 233280)
}

/** An eye squeezed shut, manga style: the lid (the face's own colour)
 *  over all of it, and one short thick stroke slanting down to the nose. */
function shutEyeTexture(right: boolean, lid: THREE.Color) {
  const W = 256
  const H = 256
  const k = 1 - 2 * EYE_MARGIN
  const X = (x: number) => W * (EYE_MARGIN + x * k)
  const Y = (y: number) => H * (EYE_MARGIN + y * k)
  return canvasTexture(W, H, (g) => {
    if (!right) {
      g.translate(W, 0)
      g.scale(-1, 1)
    }
    g.fillStyle = '#' + lid.getHexString(THREE.SRGBColorSpace)
    eyePath(g, W, H, 0.02)
    g.fill()
    g.strokeStyle = '#17120f'
    g.lineCap = 'round'
    const N = 12
    for (let i = 0; i < N; i++) {
      const t0 = i / N
      const t1 = (i + 1) / N
      g.lineWidth = W * k * (0.035 + 0.05 * Math.sin(Math.PI * (t0 + t1) / 2))
      g.beginPath()
      g.moveTo(X(0.08 + 0.84 * t0), Y(0.3 + 0.36 * t0))
      g.lineTo(X(0.08 + 0.84 * t1), Y(0.3 + 0.36 * t1))
      g.stroke()
    }
  })
}

/** Eyes shut on a big laugh: one soft, fat ink arc each, round at the
 *  ends. (Only the stroke is drawn: the face's own coat shows round it.) */
function joyEyeTexture(right: boolean) {
  const W = 512
  const k = 1 - 2 * EYE_MARGIN
  return canvasTexture(W, W, (g) => {
    if (!right) {
      g.translate(W, 0)
      g.scale(-1, 1)
    }
    g.strokeStyle = '#1c1412'
    g.lineCap = g.lineJoin = 'round'
    g.lineWidth = W * k * 0.105
    g.beginPath()
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI * (1 - i / 40)
      g.lineTo(W * (EYE_MARGIN + (0.5 + 0.38 * Math.cos(a)) * k), W * (EYE_MARGIN + (0.64 - 0.3 * Math.sin(a) ** 0.9) * k))
    }
    g.stroke()
  })
}

/** Eyes brimming over: the head's own colours in big, round, wide-open
 *  puppy eyes, full of light, with the tears welling along the lower lid. */
function weepEyeTexture(right: boolean) {
  const W = 512
  const k = 1 - 2 * EYE_MARGIN
  const X = (x: number) => W * (EYE_MARGIN + x * k)
  const E = D.eye
  return canvasTexture(W, W, (g) => {
    if (!right) {
      g.translate(W, 0)
      g.scale(-1, 1)
    }
    const oval = (x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, a = 0) => {
      g.fillStyle = fill
      g.beginPath()
      g.ellipse(X(x), X(y), rx * W * k, ry * W * k, a, 0, Math.PI * 2)
      g.fill()
    }
    const path = (grow = 0, dy = 0) => {
      g.beginPath()
      g.ellipse(X(0.5), X(0.5 + dy), W * k * (0.45 + grow), W * k * (0.48 + grow), 0, 0, Math.PI * 2)
    }
    // (the lid's line: heavy over the top, thinning down the sides)
    g.fillStyle = '#1c1412'
    path(0.045, -0.035)
    g.fill()
    g.save()
    path()
    g.clip()
    g.fillStyle = '#fdfdfd'
    g.fillRect(0, 0, W, W)
    oval(0.53, 0.5, 0.415, 0.475, E.top)
    const ir = g.createLinearGradient(0, X(0.1), 0, X(0.95))
    ir.addColorStop(0, E.top)
    ir.addColorStop(0.5, E.mid)
    ir.addColorStop(1, E.rim)
    oval(0.53, 0.5, 0.385, 0.45, ir)
    oval(0.53, 0.45, 0.25, 0.3, E.pupil)
    // Light pooling in the bottom of the iris.
    const pool = g.createRadialGradient(X(0.54), X(0.84), 0, X(0.54), X(0.84), W * k * 0.3)
    pool.addColorStop(0, 'rgba(255,255,255,0.75)')
    pool.addColorStop(1, 'rgba(255,255,255,0)')
    oval(0.54, 0.84, 0.3, 0.2, pool)
    // The lid's shadow.
    const sh = g.createLinearGradient(0, X(0), 0, X(0.3))
    sh.addColorStop(0, 'rgba(20,16,40,0.45)')
    sh.addColorStop(1, 'rgba(20,16,40,0)')
    g.fillStyle = sh
    g.fillRect(0, 0, W, W)
    // Catch-lights: one big, a smaller opposite, a spark.
    oval(0.38, 0.3, 0.125, 0.15, '#ffffff', -0.25)
    oval(0.69, 0.62, 0.07, 0.085, 'rgba(255,255,255,0.95)')
    oval(0.34, 0.6, 0.035, 0.04, 'rgba(255,255,255,0.9)')
    // The tears, welled up along the lower lid.
    g.beginPath()
    g.moveTo(X(-0.1), X(0.72))
    g.bezierCurveTo(X(0.15), X(0.86), X(0.3), X(0.76), X(0.5), X(0.84))
    g.bezierCurveTo(X(0.7), X(0.92), X(0.85), X(0.78), X(1.1), X(0.74))
    g.lineTo(X(1.1), X(1.2))
    g.lineTo(X(-0.1), X(1.2))
    g.closePath()
    const w = g.createLinearGradient(0, X(0.75), 0, X(1))
    w.addColorStop(0, 'rgba(214,240,255,0.9)')
    w.addColorStop(1, 'rgba(140,208,255,0.95)')
    g.fillStyle = w
    g.fill()
    g.strokeStyle = 'rgba(255,255,255,0.95)'
    g.lineWidth = W * k * 0.018
    g.stroke()
    g.restore()
  })
}

/** A manga eye for a big reaction: the eye a blank white round ringed in
 *  heavy ink, with (`dot`) only a tiny black pupil left in it. */
function mangaEyeTexture(right: boolean, dot: boolean, rage?: THREE.Color) {
  const W = 512
  const H = 512
  const k = 1 - 2 * EYE_MARGIN
  const X = (x: number) => W * (EYE_MARGIN + x * k)
  const Y = (y: number) => H * (EYE_MARGIN + y * k)
  return canvasTexture(W, H, (g) => {
    if (!right) {
      g.translate(W, 0)
      g.scale(-1, 1)
    }
    g.translate(W / 2, H / 2)
    g.rotate(D.eye.tilt)
    g.translate(-W / 2, -H / 2)
    g.fillStyle = '#fdfdfb'
    eyePath(g, W, H, -0.04)
    g.fill()
    // The rim, scribbled: one pen line looping the eye three times and a
    // bit, drifting in and out and swelling and thinning as it goes.
    // (rage: the top cut off flat, slanting down to the nose)
    const cut = (x: number) => 0.3 + 0.3 * x
    const ring = rage ? eyeRing().map(([x, y]): [number, number] => [x, Math.max(y, cut(x))]) : eyeRing()
    if (rage) {
      // (above the cut, the lid: the face's own colour)
      g.save()
      eyePath(g, W, H, 0.02)
      g.clip()
      g.fillStyle = '#' + rage.getHexString(THREE.SRGBColorSpace)
      g.beginPath()
      g.moveTo(X(-0.3), Y(cut(-0.3)))
      g.lineTo(X(1.3), Y(cut(1.3)))
      g.lineTo(X(1.3), Y(-0.4))
      g.lineTo(X(-0.3), Y(-0.4))
      g.closePath()
      g.fill()
      g.restore()
    }
    const loops = 3.3
    const N = Math.round(ring.length * loops)
    const rnd = seeded(right ? 7 : 11)
    const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28]
    g.strokeStyle = '#141418'
    g.lineCap = 'round'
    let prev: [number, number] | null = null
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const p = ring[i % ring.length]
      const grow = -0.045 + 0.05 * Math.sin(2 * Math.PI * t * 1.3 + ph[0]) + 0.022 * Math.sin(2 * Math.PI * t * 4.1 + ph[1])
      const q: [number, number] = [W * (EYE_MARGIN + (0.5 + (p[0] - 0.5) * (1 + grow)) * k), H * (EYE_MARGIN + (0.5 + (p[1] - 0.5) * (1 + grow)) * k)]
      if (prev) {
        const taper = Math.min(1, t * 12, (1 - t) * 12)
        g.lineWidth = W * (0.02 + 0.03 * Math.sin(2 * Math.PI * t * 2.6 + ph[2]) ** 2) * taper + 1.5
        g.beginPath()
        g.moveTo(...prev)
        g.lineTo(...q)
        g.stroke()
      }
      prev = q
    }
    if (dot) {
      g.fillStyle = '#121216'
      g.beginPath()
      g.arc(W * (EYE_MARGIN + 0.52 * k), H * (EYE_MARGIN + 0.5 * k), W * k * 0.065, 0, Math.PI * 2)
      g.fill()
    }
  })
}

/** A cartoon eye after the sheet: white on the outer side; a big blue iris
 *  and a big navy pupil set toward the nose, cut off by the eye's inner
 *  edge; a heavy lid line over the top and down the outer side, thickest
 *  at the upper outer corner, none on the inner side; a catch-light on the
 *  upper outer edge of the pupil. */
function eyeTexture(right: boolean, roll = 0) {
  const W = 256
  const H = 256
  const k = 1 - 2 * EYE_MARGIN
  const X = (x: number) => W * (EYE_MARGIN + x * k)
  const Y = (y: number) => H * (EYE_MARGIN + y * k)
  const E = D.eye
  return canvasTexture(W, H, (g) => {
    if (!right) {
      g.translate(W, 0)
      g.scale(-1, 1)
    }
    // Tip the outer corner (the left, here) up.
    g.translate(W / 2, H / 2)
    g.rotate(E.tilt)
    g.translate(-W / 2, -H / 2)
    if (D.id === 'alien') {
      // The pale area around this almond is coat, not a white sclera.
      g.save()
      g.beginPath()
      g.moveTo(X(-0.2), Y(-0.2)); g.lineTo(X(1.2), Y(-0.2))
      g.lineTo(X(1.2), Y(0.43)); g.lineTo(X(-0.2), Y(0.63)); g.closePath(); g.clip()
      eyePath(g, W, H, 0.12, -0.012, -0.025)
      g.fillStyle = '#38271e'; g.fill(); g.restore()
      eyePath(g, W, H, 0.055)
      g.fillStyle = E.rim
      g.fill()
      eyePath(g, W, H)
      g.clip()
      g.fillStyle = '#fff8eb'
      g.fillRect(0, 0, W, H)
      g.save()
      g.translate(0, -roll * H * k)
      g.beginPath()
      g.ellipse(X(0.65), Y(0.54), W * k * 0.39, H * k * 0.56, 0, 0, Math.PI * 2)
      g.clip()
      const amber = g.createRadialGradient(X(0.65), Y(0.54), 0, X(0.65), Y(0.54), W * k * 0.51)
      amber.addColorStop(0, E.mid)
      amber.addColorStop(0.58, E.bottom)
      amber.addColorStop(0.83, E.mid)
      amber.addColorStop(1, E.top)
      g.fillStyle = amber
      g.fillRect(0, 0, W, H)
      // The matching pupil contour sits inside a large amber iris.
      g.fillStyle = E.pupil
      eyePath(g, W, H, -0.4, 0.12, 0.045)
      g.fill()
      g.fillStyle = '#fff8df'
      g.beginPath()
      g.ellipse(X(0.52), Y(0.31), W * k * 0.135, H * k * 0.17, -0.3, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = 'rgba(255,245,220,0.7)'
      g.beginPath()
      g.ellipse(X(0.83), Y(0.76), W * k * 0.04, H * k * 0.04, 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
      return
    }
    // The lid line: the outline grown up and out, clipped to the top and
    // the outer side.
    g.save()
    g.beginPath()
    g.moveTo(X(1.2), Y(-0.2))
    g.lineTo(X(1.0), Y(0.22))
    g.lineTo(X(0.5), Y(0.5))
    g.lineTo(X(0.15), Y(1.2))
    g.lineTo(X(-0.3), Y(1.2))
    g.lineTo(X(-0.3), Y(-0.2))
    g.closePath()
    g.clip()
    g.fillStyle = '#121216'
    eyePath(g, W, H, 0.07, -0.035, -0.04)
    g.fill()
    g.restore()
    g.save()
    eyePath(g, W, H)
    g.clip()
    const sc = g.createLinearGradient(X(0), 0, X(0.6), 0)
    sc.addColorStop(0, '#e9e9ee')
    sc.addColorStop(1, '#fbfbf9')
    g.fillStyle = sc
    g.fillRect(0, 0, W, H)
    // (rolled up into the lid, for an eye-roll)
    g.translate(0, -roll * H * k)
    // Iris, a lighter rim round a deeper middle.
    g.fillStyle = E.rim
    g.beginPath()
    g.ellipse(X(0.74), Y(0.55), W * 0.33 * k, H * 0.46 * k, 0, 0, Math.PI * 2)
    g.fill()
    const ir = g.createLinearGradient(0, Y(0.1), 0, Y(1))
    ir.addColorStop(0, E.top)
    ir.addColorStop(0.6, E.mid)
    ir.addColorStop(1, E.bottom)
    g.fillStyle = ir
    g.beginPath()
    g.ellipse(X(0.75), Y(0.55), W * 0.29 * k, H * 0.42 * k, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = E.pupil
    g.beginPath()
    g.ellipse(X(0.8 - 0.05 * (1 - E.pupilW)), Y(0.53), W * 0.17 * k * E.pupilW, H * 0.32 * k * E.pupilH, 0, 0, Math.PI * 2)
    g.fill()
    // The lid's soft shadow across the top.
    g.translate(0, roll * H * k)
    const sh = g.createLinearGradient(0, Y(0), 0, Y(0.25))
    sh.addColorStop(0, 'rgba(12,20,40,0.4)')
    sh.addColorStop(1, 'rgba(12,20,40,0)')
    g.fillStyle = sh
    g.fillRect(0, 0, W, H)
    g.fillStyle = '#ffffff'
    g.beginPath()
    if (D.id === 'bear') {
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / 5
        const radius = W * k * (i % 2 ? 0.047 : 0.112)
        const x = X(0.64) + Math.cos(angle) * radius, y = Y(0.4) + Math.sin(angle) * radius
        if (!i) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.closePath()
    } else g.arc(X(0.6), Y(0.42 - roll), W * 0.07 * k * E.catchLight, 0, Math.PI * 2)
    g.fill()
    g.restore()
    if (E.lid) {
      // The upper lid, come down over the top of the eye: everything above
      // its edge is cut away so the face itself shows there, and its edge
      // is a dark line; x = 1 is the nose side.
      const edge = (x: number) => Y(E.lid!.cover + E.lid!.slope * (x - 0.5))
      g.save()
      g.globalCompositeOperation = 'destination-out'
      g.fillStyle = '#000'
      g.beginPath()
      g.moveTo(X(-0.3), edge(-0.3))
      g.lineTo(X(1.3), edge(1.3))
      g.lineTo(X(1.3), Y(-0.4))
      g.lineTo(X(-0.3), Y(-0.4))
      g.closePath()
      g.fill()
      g.restore()
      g.save()
      eyePath(g, W, H)
      g.clip()
      g.strokeStyle = '#121216'
      g.lineWidth = W * 0.06 * k
      g.beginPath()
      g.moveTo(X(-0.1), edge(-0.1))
      g.lineTo(X(1.1), edge(1.1))
      g.stroke()
      // A soft shadow under the lid.
      const sh2 = g.createLinearGradient(0, edge(0.5), 0, edge(0.5) + H * 0.12 * k)
      sh2.addColorStop(0, 'rgba(12,20,40,0.35)')
      sh2.addColorStop(1, 'rgba(12,20,40,0)')
      g.fillStyle = sh2
      g.fillRect(0, edge(0.5) - H * 0.1, W, H * 0.3)
      g.restore()
    }
  })
}

/** Face paint over the front: the dot brows, the Shiba's little brown
 *  marks beside the nose, lash ticks, and the husky's open mouth. Covers
 *  x, y in [-0.8, 0.8]. */
const PAINT = 0.8
/** The mouth's patch: centred under the nose (y relative to the Shiba's
 *  nose height), its width before the muzzle's. */
const MOUTH = { y: -0.69, w: 1.1, h: 0.66 }

/** A canvas texture that can be redrawn (for a new expression). */
function redrawable(W: number, H: number, draw: (g: CanvasRenderingContext2D, pose: FacePose) => void) {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return {
    tex,
    draw(pose: FacePose) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, W, H)
      draw(g, pose)
      tex.needsUpdate = true
    },
  }
}

/** The mouth, for the design being built. */
function mouthTexture(custom?: (g: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, k: number) => void) {
  const W = 768
  const H = Math.round((W * MOUTH.h) / (MOUTH.w * D.muzzle.width))
  const mw = D.muzzle.width
  const k = W / (MOUTH.w * mw)
  const X = (x: number) => (x * mw / (MOUTH.w * mw) + 0.5) * W
  const Y = (y: number) => (0.5 - (y - MOUTH.y) / MOUTH.h) * H
  const rest = restLip(D.mouth === 'open')
  return redrawable(W, H, (g, pose) => (custom ? custom(g, X, Y, k) : drawMouth(g, pose.mouth, X, Y, k, rest)))
}

/** One layer of the face paint, drawn once: what moves or fades with the
 *  expression does so on the GPU (see facePaint), never by redrawing. */
function paintLayer(draw: (g: CanvasRenderingContext2D, px: (x: number) => number, py: (y: number) => number, k: number) => void) {
  const W = 1024
  const t = redrawable(W, W, (g) => {
    g.lineCap = 'round'
    draw(g, (x) => ((x + PAINT) / (2 * PAINT)) * W, (y) => ((PAINT - y) / (2 * PAINT)) * W, W / (2 * PAINT))
  })
  t.draw(restingPose(false))
  return t.tex
}

const browAt = () => (D.id === 'bear' ? { x: 0.31, y: 0.45 } : { x: D.brow.x, y: D.brow.y })

/** The brows at rest. */
const browLayer = () =>
  paintLayer((g, px, py, k) => {
    const B = D.brow
    for (const s of [-1, 1]) {
      g.fillStyle = g.strokeStyle = D.colors.brow
      g.beginPath()
      if (D.id === 'bear') {
        // Raised inner ends and gently drooping outer ends: pleading 八字眉.
        g.lineWidth = 0.055 * k
        g.moveTo(px(s * 0.19), py(0.5))
        g.quadraticCurveTo(px(s * 0.29), py(0.45), px(s * 0.43), py(0.405))
        g.stroke()
      } else {
        g.ellipse(px(s * B.x), py(B.y), B.rx * k, B.ry * k, -s * B.tilt, 0, Math.PI * 2)
        g.fill()
      }
    }
  })

/** What never changes: the marks beside the nose, the lash ticks. */
const markLayer = () =>
  paintLayer((g, px, py, k) => {
    if (D.id === 'alien') return
    for (const s of [-1, 1]) {
      if (D.noseMarks) {
        // The brown marks beside the bridge of the nose, slanting out.
        g.strokeStyle = 'rgba(122,62,28,0.9)'
        g.lineWidth = 0.03 * k
        g.beginPath()
        g.moveTo(px(s * 0.215), py(-0.2))
        g.lineTo(px(s * 0.33), py(-0.295))
        g.stroke()
      }
      // A little lash tick over each eye.
      g.strokeStyle = 'rgba(70,36,16,0.85)'
      g.lineWidth = 0.012 * k
      g.beginPath()
      g.moveTo(px(s * 0.33), py(0.29))
      g.lineTo(px(s * 0.38), py(0.265))
      g.stroke()
    }
  })

/** Hatching on the cheeks: angry ink (with creases between the brows), or
 *  a pink blush. */
const cheekLayer = (kind: 'angry' | 'blush') =>
  paintLayer((g, px, py, k) => {
    if (kind === 'angry') {
      g.strokeStyle = 'rgba(90,45,20,0.85)'
      g.lineWidth = 0.014 * k
      for (const x of [-0.045, 0.045]) {
        g.beginPath()
        g.moveTo(px(x), py(0.5))
        g.quadraticCurveTo(px(x * 1.3), py(0.44), px(x * 0.9), py(0.38))
        g.stroke()
      }
    }
    if (kind === 'blush') {
      // (a soft rosy round, with three little strokes over it)
      for (const sd of [-1, 1]) {
        g.save()
        g.translate(px(sd * 0.6), py(-0.3))
        g.scale(1, 0.62)
        const r = 0.15 * k
        const f = g.createRadialGradient(0, 0, 0, 0, 0, r)
        f.addColorStop(0, 'rgba(255,120,130,0.75)')
        f.addColorStop(0.55, 'rgba(255,125,135,0.5)')
        f.addColorStop(1, 'rgba(255,130,140,0)')
        g.fillStyle = f
        g.fillRect(-r, -r, 2 * r, 2 * r)
        g.restore()
        g.strokeStyle = 'rgba(232,84,100,0.8)'
        g.lineWidth = 0.013 * k
        for (const i of [-1, 0, 1]) {
          const x = sd * 0.6 + 0.05 * i
          g.beginPath()
          g.moveTo(px(x + 0.012), py(-0.27))
          g.lineTo(px(x - 0.012), py(-0.33))
          g.stroke()
        }
      }
      return
    }
    g.strokeStyle = 'rgba(70,35,20,0.8)'
    g.lineWidth = 0.018 * k
    for (const sd of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const x = sd * (0.48 + 0.06 * i)
        g.beginPath()
        g.moveTo(px(x + 0.035), py(-0.18))
        g.lineTo(px(x - 0.035), py(-0.32))
        g.stroke()
      }
  })

/** The face paint, in layers over one decal: the fixed marks, the brows
 *  (raised and tilted in the shader, so they can move every frame for
 *  nothing), and the cheeks' hatching, which fades in and out. */
function facePaint(geo: THREE.BufferGeometry) {
  const root = new THREE.Group()
  const layer = (map: THREE.Texture) => {
    const mat = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.65, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    const mesh = new THREE.Mesh(geo, mat)
    root.add(mesh)
    return { mesh, mat }
  }
  layer(markLayer())
  const angry = layer(cheekLayer('angry'))
  const blush = layer(cheekLayer('blush'))
  // (raise, tilt) of the brow at the viewer's left and right.
  const uBrow = { value: [new THREE.Vector2(), new THREE.Vector2()] }
  const at = browAt()
  const dots = D.id !== 'bear'
  const uAt = { value: new THREE.Vector4(at.x, at.y, dots ? D.brow.tilt : 0, dots ? 1 : 0) }
  const brows = layer(browLayer())
  brows.mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBrow = uBrow
    sh.uniforms.uBrowAt = uAt
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uBrow[2];\nuniform vec4 uBrowAt;\nvec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }')
      .replace(
        '#include <map_fragment>',
        `{
          vec2 p = (vMapUv * 2.0 - 1.0) * ${PAINT.toFixed(3)};
          float s = p.x < 0.0 ? -1.0 : 1.0;
          vec2 b = p.x < 0.0 ? uBrow[0] : uBrow[1];
          vec2 c = vec2(s * uBrowAt.x, uBrowAt.y);
          // Back from where the brow is to where it was drawn.
          vec2 q = turn(p - c - vec2(0.0, b.x), -s * b.y);
          // (round dot brows stretch into a slant when they tilt, or the
          // tilt wouldn't show)
          float st = min(1.0, abs(b.y) * 1.6) * uBrowAt.w;
          q = turn(q, -s * uBrowAt.z) / vec2(1.0 + 0.7 * st, 1.0 - 0.3 * st);
          q = turn(q, s * uBrowAt.z) + c;
          vec4 tx = texture2D(map, q / ${(2 * PAINT).toFixed(3)} + 0.5);
          // (never the other side's brow, nor a seam down the middle)
          tx.a *= smoothstep(0.02, 0.05, abs(p.x)) * step(0.0, q.x * s);
          diffuseColor *= tx;
        }`,
      )
  }
  brows.mat.customProgramCacheKey = () => 'brows'
  // Tears rolling down both cheeks: a thin clear track from the lower lid,
  // and fat round drops running down it one after another.
  const uTears = { value: new THREE.Vector2() }
  // (flat, clear colour, like the drops off the head)
  const tearMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })
  const tears = new THREE.Mesh(geo, tearMat)
  tears.position.z = 0.02
  tears.renderOrder = 1
  root.add(tears)
  tearMat.defines = { USE_UV: '' }
  tearMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTears = uTears
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uTears;')
      .replace(
        '#include <map_fragment>',
        `{
          vec2 p = (vUv * 2.0 - 1.0) * ${PAINT.toFixed(3)};
          float tm = uTears.y;
          float sd = sign(p.x);
          // Down the track: 0 at the lid .. 1 where the cheek turns under.
          float d = (-0.27 - p.y) / 0.37;
          float cx = 0.47 + 0.05 * d;
          float x = abs(p.x) - cx;
          // One drop at a time: it swells at the lid, then runs down the
          // cheek, drawing a thin wet track behind it.
          float c = fract(tm * 0.8 + 0.2 * sd);
          float at = 0.16 + 0.74 * c * c;
          float gone = 1.0 - smoothstep(0.84, 1.0, c);
          float r = 0.075 * smoothstep(-0.1, 0.3, c) * gone * uTears.x;
          float dist = abs(x) - 0.02 * gone * uTears.x;
          dist = max(dist, max(-d, d - at) * 0.37);
          // (and the next one welling up)
          dist = min(dist, length(vec2(x, (0.03 - d) * 0.37) * vec2(0.7, 1.0)) - 0.034 * uTears.x);
          vec2 q = vec2(x, (at - d) * 0.37);
          // (round below, drawn to a point above)
          if (q.y > 0.0) { q.x *= 1.0 + 5.0 * q.y; q.y *= 0.6; }
          float b = length(q) - r;
          float h = clamp(0.5 + 0.5 * (b - dist) / 0.012, 0.0, 1.0);
          dist = mix(b, dist, h) - 0.012 * h * (1.0 - h);
          float aa = fwidth(dist) + 0.0005;
          float a = 1.0 - smoothstep(-aa, aa, dist);
          vec3 col = mix(vec3(0.55, 0.82, 1.0), vec3(0.86, 0.96, 1.0), smoothstep(0.0, 0.045, -dist));
          // A shine down the outer side, a paler rim.
          col = mix(col, vec3(1.0), (1.0 - smoothstep(0.007, 0.012, abs(x + 0.02))) * smoothstep(0.014, 0.022, -dist));
          col = mix(col, vec3(0.3, 0.62, 0.95), smoothstep(-0.011 - aa, -0.011, dist));
          diffuseColor = vec4(col, a * 0.92);
        }`,
      )
  }
  tearMat.customProgramCacheKey = () => 'tears'
  return {
    root,
    set(f: FaceState, t: number) {
      tears.visible = f.marks.tears > 0.01
      tears.renderOrder = 1
      uTears.value.set(f.marks.tears, t % 100)
      f.brow.forEach((b, i) => uBrow.value[i].set(b.raise, b.tilt))
      for (const [l, v] of [[angry, f.marks.cross], [blush, f.marks.blush]] as const) {
        l.mesh.visible = v > 0.01
        l.mat.opacity = Math.min(1, v)
      }
    },
  }
}

/** The surface point marching in from `from` along `dir`, or null if the
 *  ray misses the head (it would otherwise run off to infinity). */
function march(from: V3, dir: V3, field: (x: number, y: number, z: number) => number = sdf): V3 | null {
  const q = from.clone()
  let travelled = 0
  for (let i = 0; i < 300; i++) {
    const d = field(q.x, q.y, q.z)
    if (d < 5e-4) return q
    const step = Math.max(d * 0.8, 1e-3)
    travelled += step
    if (travelled > 4) return null
    q.addScaledVector(dir, step)
  }
  return null
}

/** A decal over (cx, cy) conformed to the head, projected along the
 *  surface's normal there (or straight in, for `straight`), so features on
 *  the curve of the face sit on it rather than smear across it. */
function decalData(cx: number, cy: number, w: number, h: number, lift: number, N = 18, straight = false, field: (x: number, y: number, z: number) => number = sdf): MeshData {
  const pts: number[] = []
  const uvs: number[] = []
  const idx: number[] = []
  const c = onFront(cx, cy)
  const e = 0.004
  const n = straight ? V(0, 0, 1) : V(sdf(c.x + e, c.y, c.z) - sdf(c.x - e, c.y, c.z), sdf(c.x, c.y + e, c.z) - sdf(c.x, c.y - e, c.z), sdf(c.x, c.y, c.z + e) - sdf(c.x, c.y, c.z - e)).normalize()
  // Keep it upright: tilt only sideways.
  n.y = 0
  n.normalize()
  const ux = new THREE.Vector3().crossVectors(V(0, 1, 0), n).normalize()
  const back = n.clone().negate()
  const miss = new Set<number>()
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const u = i / N - 0.5
      const v = j / N - 0.5
      const q = march(c.clone().addScaledVector(n, 1).addScaledVector(ux, u * w).add(V(0, v * h, 0)), back, field)
      // (a miss: parked at the centre, and its cells dropped below)
      if (!q) miss.add(pts.length / 3)
      const at = q ?? c
      pts.push(at.x + n.x * lift, at.y, at.z + n.z * lift)
      uvs.push(u + 0.5, v + 0.5)
    }
  // Skip cells stretched across a fold (where the march slid off the side).
  const step = (Math.max(w, h) / N) * 2.5
  const far = (a: number, b: number) => miss.has(a) || miss.has(b) || Math.hypot(pts[a * 3] - pts[b * 3], pts[a * 3 + 1] - pts[b * 3 + 1], pts[a * 3 + 2] - pts[b * 3 + 2]) > step
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i
      if (far(a, a + 1) || far(a, a + N + 1) || far(a + 1, a + N + 2) || far(a + N + 1, a + N + 2)) continue
      idx.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1)
    }
  return { pos: Float32Array.from(pts), uv: Float32Array.from(uvs), index: Uint32Array.from(idx) }
}

// ---- The model ------------------------------------------------------------------
//
// Built in two steps: the heavy, pure-number part — sculpting and meshing
// the head, conforming the decals to it, tracing the mouth — which runs
// in a worker (headWorker.ts) so the camera never stalls on it; and the
// light part that makes three.js objects and canvas textures from that,
// on the page.

/** Plain arrays for one mesh (transferable to and from a worker). */
export interface MeshData {
  pos: Float32Array
  nrm?: Float32Array
  col?: Float32Array
  uv?: Float32Array
  index: Uint32Array
}

/** Everything the head is made of, as numbers. */
export interface HeadData {
  head: MeshData
  paint: MeshData
  /** The patch over the muzzle the mouth is drawn on. */
  mouth: MeshData
  eyes: { side: number; mesh: MeshData; lid: [number, number, number] }[]
  /** The nose's tip. */
  tip: [number, number, number]
  /** Where the holiday accessories sit on this head. */
  acc: AccessoryFit
  /** Where the teeth and tongue sit, for a head whose jaw opens. */
  jaw?: MouthAnchors
}

export type HeadId = 'shiba' | 'fox' | 'husky' | 'alien' | 'bear'

const headCache = new Map<HeadId, HeadData>()

/** The heavy part (pure numbers): see above. */
export function computeHead(id: HeadId): HeadData {
  const hit = headCache.get(id)
  if (hit) return hit
  selectDesign(DESIGNS[id])
  const head = headArrays()
  const paint = decalData(0, 0, 2 * PAINT, 2 * PAINT, 0.003, 40, true)
  const mouth = decalData(0, MOUTH.y + D.nose.y + 0.38, MOUTH.w * D.muzzle.width, MOUTH.h, 0.004, 44, true, (x, y, z) => Math.min(sdf(x, y, z), padsRaw(x, y, z) + 0.002))
  const eyes = [-1, 1].map((s) => {
    const c = headColorAt(onFront(s * 0.48, 0.05))
    return { side: s, mesh: decalData(s * 0.48, D.id === 'alien' ? 0.005 : -0.02, (D.id === 'alien' ? 0.7 : 0.68) * D.eye.size, (D.id === 'alien' ? 0.53 : 0.76) * D.eye.size, 0.006), lid: [c.r, c.g, c.b] as [number, number, number] }
  })
  const tip = onFront(0, D.nose.y)
  const jaw = RIGGED.has(D.id) ? mouthAnchors() : undefined
  if (jaw) {
    cutForMouth(head)
    frontZ.clear()
  }
  const data: HeadData = {
    jaw,
    head,
    paint,
    mouth,
    eyes,
    tip: [tip.x, tip.y, tip.z],
    acc: fitAccessories({
      fur: furSdf,
      body: headBody,
      all: sdf,
      centre: CENTRE,
      eyeX: 0.48,
      eyeY: D.id === 'alien' ? 0.005 : -0.02,
      eyeSize: D.eye.size,
      ears: EARS.map((e) => ({ base: e.base.clone(), up: e.u.clone(), h: e.h })),
      furLen: D.fur.len,
      // (Xeo's ears aren't part of the sculpt: they say where an earring goes)
      pierce: id === 'alien' ? earPiercing() : undefined,
      earField: EARS.length ? (x, y, z) => Math.min(...EARS.map((e) => earSdf(e, x, y, z))) : undefined,
    }),
  }
  headCache.set(id, data)
  return data
}

/** The buffers in `d`, for transferring it. */
export function transferablesOf(d: HeadData): ArrayBuffer[] {
  const out: ArrayBuffer[] = []
  const add = (m: MeshData) => [m.pos, m.nrm, m.col, m.uv, m.index].forEach((a) => a && out.push(a.buffer as ArrayBuffer))
  add(d.head)
  add(d.paint)
  add(d.mouth)
  d.eyes.forEach((e) => add(e.mesh))
  if (d.jaw) {
    add(d.jaw.patch)
    out.push(d.jaw.below.buffer as ArrayBuffer, d.jaw.lipU.buffer as ArrayBuffer, d.jaw.lipL.buffer as ArrayBuffer)
  }
  return out
}

function geometryOf(m: MeshData) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3))
  if (m.uv) g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2))
  if (m.col) g.setAttribute('color', new THREE.BufferAttribute(m.col, 3))
  g.setIndex(new THREE.BufferAttribute(m.index, 1))
  if (m.nrm) g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3))
  else g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}



/** The resting upper lip line from the middle out, as far as the pads are
 *  cut along it (see selectDesign). */
let LIP: [number, number][] = []

/** Height and slope of the resting lip line at |x| = `ax`. */
function lipSegment(ax: number): { y: number; slope: number } | null {
  if (!LIP.length || ax > LIP[LIP.length - 1][0] + 0.06) return null
  let lo = 1
  let hi = LIP.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (LIP[mid][0] < ax) lo = mid + 1
    else hi = mid
  }
  for (let i = Math.max(1, lo - 1); i < LIP.length; i++) {
    const [x0, y0] = LIP[i - 1]
    const [x1, y1] = LIP[i]
    // (the last segment carries on a little past the corner, so the cut
    // has no gap there)
    if (ax <= x1 || (i === LIP.length - 1 && ax <= x1 + 0.06)) {
      const slope = (y1 - y0) / Math.max(1e-6, x1 - x0)
      return { y: y0 + slope * (ax - x0), slope }
    }
  }
  return null
}

/** Where the teeth sit: along the inside of each lip, just in from its
 *  front (see mouthRig.ts). */
/** The mouth's own mesh, for a head whose jaw opens: a grid laid over the
 *  muzzle from under the nose to the chin, its rows following the lip line,
 *  split along the line between the corners (the vertices there doubled),
 *  so the lips part along a clean edge. It replaces the head's own mesh
 *  there (see cutForMouth), reaching a little past the cut so the seam is
 *  hidden. `below`: 1 for the lower lip's side of the split, 0 for the
 *  upper's, smooth elsewhere. */
/** Which of the patch's cells were laid (see covered). */
const COVER = new Set<string>()
const PATCH = { x: 0.43, top: 0.19, bottom: 0.2, nx: 64, nu: 16, nl: 16 }
function mouthPatch(): { mesh: MeshData; below: Float32Array; lipU: Uint32Array; lipL: Uint32Array } {
  COVER.clear()
  const mw = D.muzzle.width
  const X0 = PATCH.x * mw
  const y0 = slitY(GEOM, 0) + 0.004
  const top = y0 + PATCH.top
  const bottom = y0 - PATCH.bottom
  const pos: number[] = []
  const nrm: number[] = []
  const col: number[] = []
  const uv: number[] = []
  const below: number[] = []
  const missed = new Set<number>()
  const e = 0.003
  const dy = D.nose.y + 0.38
  // (the upper lip on the pads' own round, uncut surface, as the original
  // lines were: the cut's side wall under the curl would smear them)
  const uncut = (x: number, y: number, z: number) => Math.min(sdf(x, y, z), padsRaw(x, y, z) + 0.003)
  const add = (x: number, y: number, b: number, up = false) => {
    const p = up ? march(V(x, y, 2), V(0, 0, -1), uncut) ?? V(x, y, -9) : onFront(x, y)
    // (a ray that misses the head: parked, and its cells dropped)
    // (or lands on a lock of fur: the patch is for the bare muzzle)
    const miss = !(p.z > GEOM.front - 0.75)
    if (miss) p.set(x, y, 0)
    const f = up ? uncut : sdf
    const g = V(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e))
    if (!(g.lengthSq() > 1e-12) || !isFinite(g.lengthSq())) g.set(0, 0, 1)
    g.normalize()
    const c = headColorAt(p)
    if (!isFinite(c.r + c.g + c.b)) c.setRGB(1, 1, 1)
    // (a hair proud of the head, so where the two overlap this one shows)
    pos.push(p.x + g.x * 0.003, p.y + g.y * 0.003, p.z + g.z * 0.003)
    nrm.push(g.x, g.y, g.z)
    col.push(c.r, c.g, c.b)
    uv.push(x / (MOUTH.w * mw) + 0.5, (y - (MOUTH.y + dy)) / MOUTH.h + 0.5)
    below.push(b)
    if (miss) missed.add(pos.length / 3 - 1)
    return pos.length / 3 - 1
  }
  const NX = PATCH.nx
  const line = (x: number) => slitY(GEOM, Math.abs(x)) + 0.004
  // (past the corners the lips are one: the same easing either side of
  // the line's extension, fading out along the cheek, so nothing shears)
  const beyond = (x: number, y: number) => ss(line(x) - y, 0, 0.1) * (1 - ss(Math.abs(x), GEOM.cx, GEOM.cx + 0.14))
  const upRows: number[][] = []
  const dnRows: number[][] = []
  for (let j = 0; j <= PATCH.nu; j++) {
    const t = (j / PATCH.nu) ** 1.6
    const row: number[] = []
    for (let i = 0; i <= NX; i++) {
      const x = -X0 + (2 * X0 * i) / NX
      const y = line(x) + t * (top - line(x))
      // (the upper lip stays put between the corners; past them the split
      // closes, and the cheek eases from the jaw to the head)
      row.push(add(x, y, Math.abs(x) < GEOM.cx ? 0 : beyond(x, y)))
    }
    upRows.push(row)
  }
  for (let j = 0; j <= PATCH.nl; j++) {
    const t = (j / PATCH.nl) ** 1.6
    const row: number[] = []
    for (let i = 0; i <= NX; i++) {
      const x = -X0 + (2 * X0 * i) / NX
      const y = line(x) - t * (line(x) - bottom)
      // (the line itself: its own vertices between the corners, shared past)
      if (j === 0 && Math.abs(x) >= GEOM.cx) row.push(upRows[0][i])
      else row.push(add(x, y, Math.abs(x) < GEOM.cx ? 1 : beyond(x, y)))
    }
    dnRows.push(row)
  }
  // The pads' sides run nearly straight back from the rays that found them,
  // which leaves their depth and shading ragged: ease both over the grid.
  const ease = (rows: number[][], a: number[], k: number, off: number, rounds: number) => {
    for (let n = 0; n < rounds; n++) {
      const was = a.slice()
      for (let j = 0; j < rows.length - 1; j++)
        for (let i = 1; i < NX; i++) {
          const me = rows[j][i]
          const near = [rows[j][i - 1], rows[j][i + 1], ...(j ? [rows[j - 1][i], rows[j + 1][i]] : [])]
          if (missed.has(me) || near.some((q) => missed.has(q))) continue
          a[me * k + off] = 0.5 * was[me * k + off] + (0.5 * near.reduce((t, q) => t + was[q * k + off], 0)) / near.length
        }
    }
  }
  ease(upRows, pos, 3, 2, 4)
  for (const c of [0, 1, 2]) ease(upRows, nrm, 3, c, 10)
  // (and the lower lip's, which the cut's groove leaves just as ragged)
  ease(dnRows, pos, 3, 2, 12)
  for (const c of [0, 1, 2]) ease(dnRows, nrm, 3, c, 6)
  const idx: number[] = []
  // (the laid cells, rasterised on a fine grid: see covered)
  const fill = (a: number, b: number, c: number) => {
    const P = [a, b, c].map((q) => [pos[q * 3] / 0.01, pos[q * 3 + 1] / 0.01])
    const [x0, x1] = [Math.min(...P.map((p) => p[0])), Math.max(...P.map((p) => p[0]))]
    const [y0, y1] = [Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[1]))]
    const cross = (o: number[], u: number[], v: number[]) => (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0])
    const area = cross(P[0], P[1], P[2])
    if (Math.abs(area) < 1e-9) return
    for (let gx = Math.floor(x0); gx <= Math.ceil(x1); gx++)
      for (let gy = Math.floor(y0); gy <= Math.ceil(y1); gy++) {
        const q = [gx, gy]
        const w0 = cross(P[1], P[2], q) / area
        const w1 = cross(P[2], P[0], q) / area
        if (w0 >= -0.01 && w1 >= -0.01 && 1 - w0 - w1 >= -0.01) COVER.add(`${gx},${gy}`)
      }
  }
  const quads = (rows: number[][], flip: boolean) => {
    for (let j = 0; j < rows.length - 1; j++)
      for (let i = 0; i < NX; i++) {
        const a = rows[j][i]
        const b = rows[j][i + 1]
        const c = rows[j + 1][i]
        const d = rows[j + 1][i + 1]
        if (missed.has(a) || missed.has(b) || missed.has(c) || missed.has(d)) continue
        fill(a, b, c)
        fill(b, d, c)
        if (flip) idx.push(a, c, b, b, c, d)
        else idx.push(a, b, c, b, d, c)
      }
  }
  quads(upRows, false)
  quads(dnRows, true)
  // The lips' two edges, corner to corner (the shared corner at each end).
  const lipU: number[] = []
  const lipL: number[] = []
  for (let i = 0; i <= NX; i++) {
    const x = -X0 + (2 * X0 * i) / NX
    const xn = -X0 + (2 * X0 * (i + 1)) / NX
    const xp = -X0 + (2 * X0 * (i - 1)) / NX
    if (Math.abs(x) < GEOM.cx || Math.abs(xn) < GEOM.cx || Math.abs(xp) < GEOM.cx) {
      lipU.push(upRows[0][i])
      lipL.push(dnRows[0][i])
    }
  }
  return { mesh: { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), col: Float32Array.from(col), uv: Float32Array.from(uv), index: Uint32Array.from(idx) }, below: Float32Array.from(below), lipU: Uint32Array.from(lipU), lipL: Uint32Array.from(lipL) }
}

/** Whether (x, y) is well inside the laid patch: its cell and the cells
 *  round it were all laid. */
function covered(x: number, y: number) {
  const gx = Math.round(x / 0.01)
  const gy = Math.round(y / 0.01)
  for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) if (!COVER.has(`${gx + dx},${gy + dy}`)) return false
  return true
}

/** Drops the head's triangles under the mouth's own mesh (a margin in from
 *  its edge, so the two overlap there). */
function cutForMouth(m: MeshData) {
  const X0 = PATCH.x * D.muzzle.width - 0.035
  const y0 = slitY(GEOM, 0) + 0.004
  const top = y0 + PATCH.top - 0.035
  const bottom = y0 - PATCH.bottom + 0.035
  const P = m.pos
  const keep: number[] = []
  for (let t = 0; t < m.index.length; t += 3) {
    let x = 0
    let y = 0
    let z = 0
    for (let j = 0; j < 3; j++) {
      const v = m.index[t + j] * 3
      x += P[v] / 3
      y += P[v + 1] / 3
      z += P[v + 2] / 3
    }
    // (only the front: the patch is laid from straight ahead)
    // (deeper along the lip, where the pads' cut leaves a groove that would
    // show through the open mouth, and up the pads, whose sides run nearly
    // straight back)
    const dy = y - slitY(GEOM, Math.abs(x))
    const depth = Math.abs(x) < GEOM.cx + 0.1 && dy < 0.2 && dy > -0.14 ? 0.2 : 0.02
    const inside = Math.abs(x) < X0 && y < top && y > bottom && z > onFrontZ(x, y) - depth && covered(x, y)
    if (!inside) keep.push(m.index[t], m.index[t + 1], m.index[t + 2])
  }
  m.index = Uint32Array.from(keep)
}
const frontZ = new Map<string, number>()
function onFrontZ(x: number, y: number) {
  const k = `${Math.round(x * 100)},${Math.round(y * 100)}`
  let z = frontZ.get(k)
  if (z === undefined) frontZ.set(k, (z = onFront(Math.round(x * 100) / 100, Math.round(y * 100) / 100).z))
  return z
}

function mouthAnchors(): MouthAnchors {
  const upper: number[] = []
  const lower: number[] = []
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.065 * D.muzzle.width
    const ys = slitY(GEOM, Math.abs(x))
    const u = onFront(x, ys + 0.03)
    const l = onFront(x, ys - 0.035)
    upper.push(x, ys + 0.004, u.z - 0.03)
    lower.push(x, ys - 0.006, l.z - 0.03)
  }
  const patch = mouthPatch()
  return { upper, lower, patch: patch.mesh, below: patch.below, lipU: patch.lipU, lipL: patch.lipL }
}

/** The resting lip line, in the head's coordinates, up to where it turns
 *  back in at the corner (the pads are cut along it), and the mouth's
 *  slit under it (see mouth.ts MouthGeom). */
function setLip() {
  const dy = D.nose.y + 0.38
  const c = new THREE.CatmullRomCurve3(restLip(D.mouth === 'open').map(([x, y]) => V(x * D.muzzle.width, y + dy, 0)), false, 'centripetal')
  const stroke = c.getSpacedPoints(63).map((p): [number, number] => [p.x, p.y])
  let far = 0
  stroke.forEach(([x], i) => x > stroke[far][0] && (far = i))
  LIP = stroke.slice(0, far + 1)
  GEOM = mouthGeom(LIP, D.muzzle.width, D.muzzle.len)
}
let GEOM: MouthGeom

/** Make `d` the design being built (the field, ears and fur follow it). */
function selectDesign(d: Design) {
  D = d
  setLip()
  EARS = d.id === 'alien' ? [] : [makeEar(-1), makeEar(1)]
  buildSpikes()
}

/** The head's vertex colour at surface point `p` (as headGeometry bakes
 *  it, crease shading included). */
function headColorAt(p: V3) {
  const e = 0.004
  const g = V(sdf(p.x + e, p.y, p.z) - sdf(p.x - e, p.y, p.z), sdf(p.x, p.y + e, p.z) - sdf(p.x, p.y - e, p.z), sdf(p.x, p.y, p.z + e) - sdf(p.x, p.y, p.z - e)).normalize()
  const o = 0.05
  const occ = Math.max(0.68, Math.min(1, 1 - 4 * Math.max(0, o - sdf(p.x + g.x * o, p.y + g.y * o, p.z + g.z * o))))
  return colorAt(p).multiplyScalar(occ)
}

function headArrays(): MeshData {
  // Leave room behind the deeper skull and below its rounded cheek locks.
  const halfWidth = 1.45
  const { pos, index } = surfaceNets(sdf, V(-halfWidth, -1.25, -1.9), V(halfWidth, 1.75, 0.95), 0.018)
  const n = pos.length / 3
  const nrm = new Float32Array(n * 3)
  const col = new Float32Array(n * 3)
  const p = V(0, 0, 0)
  const e = 0.004
  for (let i = 0; i < n; i++) {
    p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
    const g = V(sdf(p.x + e, p.y, p.z) - sdf(p.x - e, p.y, p.z), sdf(p.x, p.y + e, p.z) - sdf(p.x, p.y - e, p.z), sdf(p.x, p.y, p.z + e) - sdf(p.x, p.y, p.z - e)).normalize()
    nrm.set([g.x, g.y, g.z], i * 3)
    // Soft occlusion in the creases between spikes and in the ear hollows.
    const o = 0.05
    const occ = Math.max(0.68, Math.min(1, 1 - 4 * Math.max(0, o - sdf(p.x + g.x * o, p.y + g.y * o, p.z + g.z * o))))
    const c = colorAt(p).multiplyScalar(occ)
    col.set([c.r, c.g, c.b], i * 3)
  }
  // Wind every triangle to face along the field's normal (outward).
  for (let t = 0; t < index.length; t += 3) {
    const [a, b2, c] = [index[t], index[t + 1], index[t + 2]]
    const ux = pos[b2 * 3] - pos[a * 3]
    const uy = pos[b2 * 3 + 1] - pos[a * 3 + 1]
    const uz = pos[b2 * 3 + 2] - pos[a * 3 + 2]
    const vx = pos[c * 3] - pos[a * 3]
    const vy = pos[c * 3 + 1] - pos[a * 3 + 1]
    const vz = pos[c * 3 + 2] - pos[a * 3 + 2]
    const fx = uy * vz - uz * vy
    const fy = uz * vx - ux * vz
    const fz = ux * vy - uy * vx
    if (fx * (nrm[a * 3] + nrm[b2 * 3] + nrm[c * 3]) + fy * (nrm[a * 3 + 1] + nrm[b2 * 3 + 1] + nrm[c * 3 + 1]) + fz * (nrm[a * 3 + 2] + nrm[b2 * 3 + 2] + nrm[c * 3 + 2]) < 0) {
      index[t + 1] = c
      index[t + 2] = b2
    }
  }
  return { pos: Float32Array.from(pos), nrm, col, index: Uint32Array.from(index) }
}

/** Reference units to rig units, and where the sculpt sits on the wearer:
 *  big enough to swallow their head, its eyes a little below theirs. */
export const SHIBA_SCALE = 2.15
// (z: set back over the wearer's skull rather than out in front of their
// face, where the head's weight made them look as if they leaned forward)
export const SHIBA_OFFSET = new THREE.Vector3(0, -0.3, -0.15)

export const shibaHead = () => assembleHead('shiba', computeHead('shiba'))
export const foxHead = () => assembleHead('fox', computeHead('fox'))
export const huskyHead = () => assembleHead('husky', computeHead('husky'))
export const alienHead = () => assembleHead('alien', computeHead('alien'))
export const bearHead = () => assembleHead('bear', computeHead('bear'))

/** The same, the heavy part done in a worker (falling back to doing it
 *  here if workers aren't available). */
export async function animalHeadAsync(id: HeadId): Promise<Model> {
  return assembleHead(id, await computeHeadOffThread(id))
}

let worker: Worker | null = null
const waiting = new Map<HeadId, Promise<HeadData>>()
function computeHeadOffThread(id: HeadId): Promise<HeadData> {
  const hit = headCache.get(id)
  if (hit) return Promise.resolve(hit)
  const pending = waiting.get(id)
  if (pending) return pending
  const p = new Promise<HeadData>((resolve) => {
    try {
      worker ??= new Worker(new URL('./headWorker.ts', import.meta.url), { type: 'module' })
    } catch {
      resolve(computeHead(id))
      return
    }
    const w = worker
    const onMsg = (e: MessageEvent<{ id: HeadId; data?: HeadData; error?: string }>) => {
      if (e.data.id !== id) return
      w.removeEventListener('message', onMsg)
      if (e.data.data) {
        headCache.set(id, e.data.data)
        resolve(e.data.data)
      } else resolve(computeHead(id))
    }
    w.addEventListener('message', onMsg)
    w.postMessage(id)
  })
  waiting.set(id, p)
  return p
}

/** The light part: three.js objects and textures from `data`. */
function assembleHead(id: HeadId, data: HeadData): Model {
  // (only the design's settings are needed here, not its sculpt)
  D = DESIGNS[id]
  if (id === 'alien') selectDesign(D) // Detail anchors use this sculpt's surface.
  const root = new THREE.Group()
  const sculpt = new THREE.Group()
  sculpt.scale.setScalar(SHIBA_SCALE)
  sculpt.position.copy(SHIBA_OFFSET)
  root.add(sculpt)
  // Original matte, soft-touch sculpt material.
  const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffe6cc), envMapIntensity: 0.6 })
  const head = new THREE.Mesh(geometryOf(data.head), skin)
  head.castShadow = true
  head.receiveShadow = true
  sculpt.add(head)


  const paint = facePaint(geometryOf(data.paint))
  sculpt.add(paint.root)

  // Eyes: big, a little inset under the brow; they blink with the wearer.
  // (Their lids also rest lower or tilt for an expression.)
  const blink = { value: 0 }
  const lids = { bias: { value: 0 }, tilt: { value: 0 } }
  const eyeLooks: ((eyes: FacePose['eyes']) => void)[] = []
  for (const e of data.eyes) {
    // (the same surface as the head, so the lid, when down, matches it)
    const looks = { normal: eyeTexture(e.side < 0), blank: mangaEyeTexture(e.side < 0, false), dot: mangaEyeTexture(e.side < 0, true), rage: mangaEyeTexture(e.side < 0, false, new THREE.Color(...e.lid)), shut: shutEyeTexture(e.side < 0, new THREE.Color(...e.lid)), roll: eyeTexture(e.side < 0, 0.5), joy: joyEyeTexture(e.side < 0), weep: weepEyeTexture(e.side < 0) }
    const eyeMat = new THREE.MeshPhysicalMaterial({ map: looks.normal, transparent: true, alphaTest: 0.4, roughness: id === 'alien' ? 0.46 : 0.62, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffe6cc), envMapIntensity: 0.6 })
    // The lid is the head's own colour round this eye, shaded as the head
    // is there.
    withEyelid(eyeMat, new THREE.Color(...e.lid), blink, lids, e.side < 0 ? 1 : -1)
    sculpt.add(new THREE.Mesh(geometryOf(e.mesh), eyeMat))
    eyeLooks.push((eyes) => {
      eyeMat.map = looks[eyes ?? 'normal']
    })
  }
  const blinker = new SynchronizedBlink()

  // Nose: a matte rounded triangle, broad on top, on the tip of the muzzle.
  const tip = V(...data.tip)
  const ng = new THREE.SphereGeometry(1, 48, 32)
  const np = ng.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < np.count; i++) {
    const y = np.getY(i)
    if (!D.nose.oval) np.setX(i, np.getX(i) * (id === 'alien' ? 0.86 + 0.25 * y : 0.72 + 0.42 * y))
    np.setZ(i, np.getZ(i) * (1 - 0.15 * Math.max(0, -y)))
  }
  ng.computeVertexNormals()
  const nose = new THREE.Mesh(ng, new THREE.MeshStandardMaterial({ color: D.nose.color ?? 0x1a1718, roughness: id === 'alien' ? 0.48 : 0.85 }))
  nose.scale.set(0.23, id === 'alien' ? 0.15 : 0.13, id === 'alien' ? 0.13 : 0.12)
  nose.scale.multiplyScalar(D.nose.scale)
  nose.position.set(0, tip.y, tip.z - (id === 'alien' ? 0.055 : 0.02))
  nose.rotation.x = -0.25
  sculpt.add(nose)
  if (id === 'alien') {
    addAlienDetails(sculpt, onBareFront)
    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: '#030508', roughness: 0.7 }))
      nostril.scale.set(0.045, 0.029, 0.012)
      nostril.position.set(side * 0.12, tip.y - 0.025, tip.z + 0.086)
      nostril.rotation.z = side * 0.3
      sculpt.add(nostril)
    }
  }

  // The mouth, drawn on its patch over the muzzle (mouth.ts), and the
  // brows with it: both redrawn when the expression changes.
  const mouthCanvas = mouthTexture()
  const mouthMat = new THREE.MeshStandardMaterial({ map: mouthCanvas.tex, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })
  const mouthMesh = new THREE.Mesh(geometryOf(data.mouth), mouthMat)
  sculpt.add(mouthMesh)
  // A jaw that opens (mouthRig.ts): the head comes apart along the lip, the
  // upper lip's line stays and the lower lip's goes down with the jaw, with
  // a tongue and teeth inside.
  let jaw: ReturnType<typeof mouthRig> | null = null
  const lipLines: THREE.Mesh[] = []
  if (data.jaw) {
    setLip()
    const rest = restLip(D.mouth === 'open')
    // The mouth's own mesh, in the head's material.
    const patchGeo = geometryOf(data.jaw.patch)
    const patch = new THREE.Mesh(patchGeo, skin)
    patch.name = 'mouthPatch'
    patch.castShadow = true
    patch.receiveShadow = true
    mouthMesh.visible = false
    sculpt.add(patch)
    const dy = D.nose.y + 0.38
    const curve = lipCurve(rest).map(([x, y]): [number, number] => [x * D.muzzle.width, y + dy])
    jaw = mouthRig(GEOM, data.jaw, head, patch, curve, -0.5 + dy)
    lipLines.push(...jaw.lines)
    sculpt.add(jaw.root)
  }
  // Manga marks floating off the head (sweat, vein, steam, gloom).
  const marks = faceMarks()
  sculpt.add(marks.root)
  const design = D
  const open = design.mouth === 'open'
  const fangs = design.id === 'alien'
  let shown: ExpressionId | null = null
  let eyes: FacePose['eyes'] | null = null
  let lastMouth: MouthPose | null = null
  const changed = (a: MouthPose, b: MouthPose) =>
    (['open', 'smile', 'skew', 'wide', 'round', 'line', 'teeth', 'tongue', 'box', 'clench'] as const).some((k) => Math.abs(a[k] - b[k]) > 0.003)
  /** Puts face `f` on the head: cheap enough for every frame. */
  const wear = (f: FaceState, t: number) => {
    if (jaw) {
      if (!lastMouth || changed(f.mouth, lastMouth)) jaw.pose((lastMouth = f.mouth))
    } else if (f.look !== shown) {
      D = design
      mouthCanvas.draw(poseOf(f.look, open, fangs))
    }
    shown = f.look
    paint.set(f, t)
    if (f.eyes !== eyes) {
      eyes = f.eyes
      eyeLooks.forEach((set) => set(f.eyes))
    }
    marks.set(f.marks)
    lids.bias.value = f.lid
    lids.tilt.value = f.lidTilt
  }
  const driver = new FaceDriver((id) => poseOf(id, open, fangs))
  // Holiday accessories (whichever the wearer picked for this head).
  const acc = buildAccessories(data.acc)
  sculpt.add(acc.root)

  return {
    root,
    fullHead: true,
    update(rig: Rig, t: number) {
      // A look picked for it (the expression picker) holds still; otherwise
      // the head's face follows the wearer's (faceDrive.ts).
      const f = rig.expression ? stillFace(rig.expression, poseOf(rig.expression, open, fangs)) : driver.update(rig, t)
      wear(f, t)
      if (!rig.expression) lipLines.forEach((l) => (l.visible = MOUTH_STYLE.v !== 'solid'))
      if (import.meta.env.DEV) Object.assign(globalThis, { __look: f.look, __face: f })
      marks.update(t)
      acc.update(headAccessories(`${id}head`), t)
      if (!effectsBlink()) {
        blinker.reset()
        blink.value = f.cover
        return
      }
      blink.value = Math.max(f.cover, blinker.update(rig.eyes ?? eyeClosureFromGeometry(rig), t))
    },
  }
}

/** Adds an upper eyelid to an eye decal's material, in `lid` (the face's
 *  colour there): at 0 it's up out of sight, and as it comes down it
 *  covers the eye with a dark lash line along its edge, until at 1 only
 *  a curved closed-eye line is left. Both eyes share one blink uniform. */
function withEyelid(mat: THREE.MeshPhysicalMaterial, lid: THREE.Color, blink: { value: number }, rest: { bias: { value: number }; tilt: { value: number } }, nose: number) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBlink = blink
    sh.uniforms.uLid = { value: lid }
    sh.uniforms.uLidRest = rest.bias
    sh.uniforms.uLidTilt = rest.tilt
    sh.uniforms.uNose = { value: nose }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBlink;\nuniform vec3 uLid;\nuniform float uLidRest;\nuniform float uLidTilt;\nuniform float uNose;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          // Eye texture space: the eye spans ${EYE_MARGIN} .. ${1 - EYE_MARGIN} (y up).
          float u = clamp((vMapUv.x - ${EYE_MARGIN}) / ${1 - 2 * EYE_MARGIN}, 0.0, 1.0);
          float b = clamp(max(uBlink, uLidRest), 0.0, 1.0);
          // The lid's edge: down from above the eye to just below its
          // middle, bowing downward as it closes (a closed eye's smile);
          // for a glare, lower toward the nose (u = 1 there when uNose > 0).
          float toNose = uNose > 0.0 ? u : 1.0 - u;
          float edge = mix(${1 - EYE_MARGIN + 0.04}, 0.5, b) - 0.1 * b * sin(3.14159 * u) - uLidTilt * (toNose - 0.5) * 0.5 * smoothstep(0.0, 0.12, b);
          float above = smoothstep(edge - 0.006, edge + 0.006, vMapUv.y);
          // Fully shut: what's left under the lid goes too.
          float cover = max(above, smoothstep(0.85, 1.0, b));
          vec3 col = mix(diffuseColor.rgb, uLid, cover);
          float lash = (1.0 - smoothstep(0.012, 0.03, abs(vMapUv.y - edge))) * smoothstep(0.05, 0.2, b);
          diffuseColor.rgb = mix(col, vec3(0.025, 0.025, 0.03), lash);
        }`,
      )
  }
  mat.customProgramCacheKey = () => 'eyelid'
  mat.userData.blink = blink
}

/** Fallback when MediaPipe doesn't provide eye-blink scores. */
function eyeClosureFromGeometry(rig: Rig) {
  const P = rig.world
  const ratio = (up: number, lo: number, a: number, b: number) => Math.hypot(P[up].x - P[lo].x, P[up].y - P[lo].y) / Math.max(1e-6, Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y))
  // ~0.3 open .. ~0.08 shut  ->  ~0.1 .. ~0.75
  const score = (q: number) => Math.min(1, Math.max(0, 1 - q / 0.32))
  return { r: score(ratio(159, 145, 33, 133)), l: score(ratio(386, 374, 362, 263)) }
}
