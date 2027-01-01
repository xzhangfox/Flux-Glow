import * as THREE from 'three'
import { clapperHoop } from './clapperHoop'

// Accessories for the animal heads, any of them on any head, fitted to each
// head's own sculpt: for the show a director's beret and a clapperboard hoop
// earring; for Chinese New Year a black silk skullcap (瓜皮帽), "2027" party
// glasses and firecracker earrings; for Christmas a Santa hat, candy-cane
// glasses and a string of lights.
//
// Two halves, like the heads themselves (shiba.ts): `fitAccessories` is
// pure numbers — it feels the head's distance field for where the hat's
// brim, the glasses' rims and the lights' string go — and runs in the
// head worker with the rest of the sculpt; `buildAccessories` makes the
// three.js meshes from that on the page. Everything is in the sculpt's
// own units (1 = between the eye centres, origin between them, +y up, +z
// out of the face), so it scales and follows with the head.

export type AccessoryId = 'guapi' | 'glasses2027' | 'firecrackers' | 'hat' | 'glasses' | 'lights' | 'beret' | 'hoop'
export const ACCESSORIES: AccessoryId[] = ['guapi', 'glasses2027', 'firecrackers', 'hat', 'glasses', 'lights', 'beret', 'hoop']
/** Where each one is worn: one hat, one pair of glasses and one earring at a time. */
export const SLOT: Partial<Record<AccessoryId, 'head' | 'eyes' | 'ear'>> = { guapi: 'head', hat: 'head', beret: 'head', glasses2027: 'eyes', glasses: 'eyes', firecrackers: 'ear', hoop: 'ear' }

type F = (x: number, y: number, z: number) => number
type V3 = THREE.Vector3
type N3 = [number, number, number]
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const arr = (v: V3): N3 => [v.x, v.y, v.z]
const vec = (a: N3) => V(a[0], a[1], a[2])

/** Where each accessory sits on one head (plain numbers: they cross from
 *  the worker). */
export interface AccessoryFit {
  /** The hat's brim, round the head (closed loop), and its axis. */
  hatRing: N3[]
  hatAxis: N3
  /** Each lens rim: centre, facing, radius; then the bridge and the two
   *  arms (each ending in a cane's hook). */
  lenses: { c: N3; n: N3; r: number }[]
  bridge: N3[]
  arms: N3[][]
  /** The lights' string (closed loop) and where each bulb hangs from it:
   *  point and the way it points. */
  wire: N3[]
  bulbs: { p: N3; d: N3 }[]
  /** The skullcap's band round the head, and its axis. */
  capRing: N3[]
  capAxis: N3
  /** The beret's band: smaller and further back (clear of antennae). */
  beretRing: N3[]
  beretAxis: N3
  /** The earring (one, on the right ear): the hole it goes through, the
   *  way the hoop loops out from it (out and down, round the ear's edge),
   *  and the hoop's axis. */
  pierce: { hole: N3; dir: N3; axis: N3 }
  /** The ears' distance field sampled on a grid, so what's worn on the
   *  head can be pushed off them (a hat dented round an ear, not pierced
   *  by it). None for heads whose ears aren't in the sculpt. */
  ears?: Grid
}

/** A distance field sampled on a box grid (plain numbers, for the worker). */
export interface Grid {
  min: N3
  n: N3
  cell: number
  data: Float32Array
}

/** The head's shape, as the fitting needs it. */
export interface HeadShape {
  /** The furred head without ears (what a hat or a string sits on). */
  fur: F
  /** The bare skull (smooth: for surface directions). */
  body: F
  /** Everything (ears too). */
  all: F
  centre: V3
  /** Eye centres (x, y) and size (1 = the Shiba's). */
  eyeX: number
  eyeY: number
  eyeSize: number
  /** Ear roots (x, y, z) and heights, if it has ears. */
  ears: { base: V3; up: V3; h: number }[]
  /** How far the head's crown fur stands up (1 = the Shiba's). */
  furLen: number
  /** Where an earring goes, when it isn't one of `ears`. */
  pierce?: { hole: V3; dir: V3; axis: V3 }
  /** The ears alone, as a distance field. */
  earField?: F
}

/** Samples `f` round the ears. */
function sampleEars(s: HeadShape): Grid | undefined {
  if (!s.earField || !s.ears.length) return undefined
  const lo = V(Infinity, Infinity, Infinity)
  const hi = V(-Infinity, -Infinity, -Infinity)
  for (const e of s.ears)
    for (const p of [e.base, e.base.clone().addScaledVector(e.up, e.h)]) {
      lo.min(p)
      hi.max(p)
    }
  const pad = 0.55
  lo.subScalar(pad)
  hi.addScalar(pad)
  const cell = 0.03
  const n: N3 = [Math.ceil((hi.x - lo.x) / cell) + 1, Math.ceil((hi.y - lo.y) / cell) + 1, Math.ceil((hi.z - lo.z) / cell) + 1]
  const data = new Float32Array(n[0] * n[1] * n[2])
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++) data[(k * n[1] + j) * n[0] + i] = s.earField(lo.x + i * cell, lo.y + j * cell, lo.z + k * cell)
  return { min: arr(lo), n, cell, data }
}

/** The grid's value at (x, y, z), trilinear; far away outside it, big. */
function sampleGrid(g: Grid, x: number, y: number, z: number) {
  const fx = (x - g.min[0]) / g.cell
  const fy = (y - g.min[1]) / g.cell
  const fz = (z - g.min[2]) / g.cell
  if (fx < 0 || fy < 0 || fz < 0 || fx >= g.n[0] - 1 || fy >= g.n[1] - 1 || fz >= g.n[2] - 1) return 1
  const i = Math.floor(fx)
  const j = Math.floor(fy)
  const k = Math.floor(fz)
  const tx = fx - i
  const ty = fy - j
  const tz = fz - k
  const at = (a: number, b: number, c: number) => g.data[((k + c) * g.n[1] + (j + b)) * g.n[0] + (i + a)]
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(l(l(at(0, 0, 0), at(1, 0, 0), tx), l(at(0, 1, 0), at(1, 1, 0), tx), ty), l(l(at(0, 0, 1), at(1, 0, 1), tx), l(at(0, 1, 1), at(1, 1, 1), tx), ty), tz)
}

/** Pushes every vertex of the meshes in `group` that's within `margin` of
 *  an ear out to that distance, easing off beyond it, so soft things worn
 *  on the head (hats, caps) fold round the ears instead of being pierced. */
function clearEars(group: THREE.Object3D, g: Grid | undefined, margin: number) {
  if (!g) return
  const p = V(0, 0, 0)
  const e = g.cell * 0.5
  group.updateMatrixWorld(true)
  const inv = new THREE.Matrix4()
  group.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    // (in the group's space: the mesh's own offset applied and taken off again)
    const m = mesh.matrix
    inv.copy(m).invert()
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    let moved = false
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m)
      const d = sampleGrid(g, p.x, p.y, p.z)
      const soft = margin * 1.6
      if (d >= soft) continue
      // (a smooth ramp: full push inside `margin`, none by `soft`)
      const push = d < margin ? margin - d + (soft - margin) * 0.25 : ((soft - d) ** 2 / (soft - margin)) * 0.25
      const n = V(sampleGrid(g, p.x + e, p.y, p.z) - sampleGrid(g, p.x - e, p.y, p.z), sampleGrid(g, p.x, p.y + e, p.z) - sampleGrid(g, p.x, p.y - e, p.z), sampleGrid(g, p.x, p.y, p.z + e) - sampleGrid(g, p.x, p.y, p.z - e))
      if (n.lengthSq() < 1e-12) continue
      p.addScaledVector(n.normalize(), push).applyMatrix4(inv)
      pos.setXYZ(i, p.x, p.y, p.z)
      moved = true
    }
    if (moved) {
      pos.needsUpdate = true
      mesh.geometry.computeVertexNormals()
      mesh.geometry.computeBoundingSphere()
    }
  })
}

/** From `from`, along `dir`, to where `f` drops below zero. */
function march(f: F, from: V3, dir: V3, max = 6): V3 | null {
  const q = from.clone()
  let gone = 0
  for (let i = 0; i < 400; i++) {
    const d = f(q.x, q.y, q.z)
    if (d < 6e-4) return q
    const s = Math.max(d * 0.7, 1.5e-3)
    gone += s
    if (gone > max) return null
    q.addScaledVector(dir, s)
  }
  return q
}

function gradient(f: F, p: V3) {
  const e = 0.004
  return V(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize()
}

/** A loop round `axis` (through `centre`), `polar` radians off it: where
 *  rays out from the centre at those angles leave the head's fur, evened
 *  out (fur locks would make it jagged), then lifted `lift` off it. */
function loopOnHead(s: HeadShape, axis: V3, polar: number, n: number, lift: number, smooth = 4) {
  const a = axis.clone().normalize()
  const b = new THREE.Vector3().crossVectors(a, V(0, 0, 1))
  if (b.lengthSq() < 1e-6) b.set(1, 0, 0)
  b.normalize()
  const c = new THREE.Vector3().crossVectors(a, b).normalize()
  const dirs: V3[] = []
  const radii: number[] = []
  for (let i = 0; i < n; i++) {
    const phi = (i / n) * Math.PI * 2
    const d = a.clone().multiplyScalar(Math.cos(polar)).addScaledVector(b, Math.sin(polar) * Math.cos(phi)).addScaledVector(c, Math.sin(polar) * Math.sin(phi)).normalize()
    // In from outside (the first fur it meets, as a band laid on it would).
    const hit = march(s.fur, s.centre.clone().addScaledVector(d, 3), d.clone().negate(), 3)
    dirs.push(d)
    radii.push(hit ? hit.distanceTo(s.centre) : 0.9)
  }
  // A band rests on the tips of the fur, not down in between: even out
  // toward the higher neighbours.
  const r = radii.map((_, i) => {
    let sum = 0
    let w = 0
    let top = 0
    for (let k = -smooth; k <= smooth; k++) {
      const v = radii[(i + k + n) % n]
      const wk = 1 - Math.abs(k) / (smooth + 1)
      sum += v * wk
      w += wk
      top = Math.max(top, v)
    }
    return sum / w * 0.6 + top * 0.4
  })
  return dirs.map((d, i) => s.centre.clone().addScaledVector(d, r[i] + lift))
}

/** A loop for a hat's brim, as loopOnHead, but narrowed (from `polar`
 *  down) until neither it nor the crown rising `height` (× its radius)
 *  above it runs into an ear: a hat perches between the ears rather than
 *  through them. */
function brimBetweenEars(s: HeadShape, axis: V3, polar: number, n: number, lift: number, smooth: number, height: number, least = 0.3) {
  const a = axis.clone().normalize()
  for (let p = polar; ; p -= 0.025) {
    const ring = loopOnHead(s, axis, p, n, lift, smooth)
    if (!s.earField || p <= least) return ring
    const centre = ring.reduce((c, q) => c.add(q), V(0, 0, 0)).multiplyScalar(1 / ring.length)
    const radius = ring.reduce((r, q) => r + q.distanceTo(centre), 0) / ring.length
    let clear = true
    for (const t of [0, 0.2, 0.4]) {
      for (const q of ring) {
        const at = q.clone().sub(centre).multiplyScalar((1 - t) ** 0.85 * (1 + 0.12 * Math.sin(Math.PI * Math.min(1, t * 1.8)))).add(centre).addScaledVector(a, radius * height * t)
        if (s.earField(at.x, at.y, at.z) < 0.02 + radius * 0.2 * t) {
          clear = false
          break
        }
      }
      if (!clear) break
    }
    if (clear) return ring
  }
}

export function fitAccessories(s: HeadShape): AccessoryFit {
  // ---- Hat: perched on the crown, tipped to one side and a
  // little back, its brim laid round the head between the ears.
  // (with ears: straighter, between them, its tip flopping back)
  const hatAxis = (s.earField ? V(0.06, 1, 0.16) : V(0.26, 1, 0.1)).normalize()
  const hatRing = brimBetweenEars(s, hatAxis, 0.57, 48, -0.02, 5, 1.4, 0.47)

  // ---- Glasses: a round rim over each eye, standing off the face, a
  // bridge over the muzzle, arms back along the sides.
  const r = 0.37 * s.eyeSize
  const lenses = [-1, 1].map((side) => {
    const surf = march(s.all, V(side * s.eyeX, s.eyeY, 3), V(0, 0, -1)) ?? V(side * s.eyeX, s.eyeY, 0.3)
    // Facing the way the face does there, but mostly forward: glasses are
    // flat-fronted.
    const g = gradient(s.body, surf)
    g.y = 0
    const n = g.normalize().lerp(V(0, 0, 1), 0.45).normalize()
    const u = new THREE.Vector3().crossVectors(V(0, 1, 0), n).normalize()
    const v = new THREE.Vector3().crossVectors(n, u).normalize()
    // Out until the whole rim clears the face (fur tufts included).
    let off = 0.04
    for (; off < 0.4; off += 0.01) {
      let low = Infinity
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2
        const p = surf.clone().addScaledVector(n, off).addScaledVector(u, r * Math.cos(a)).addScaledVector(v, r * Math.sin(a))
        low = Math.min(low, s.fur(p.x, p.y, p.z))
      }
      if (low > 0.035) break
    }
    return { c: surf.clone().addScaledVector(n, off), n, u, v }
  })
  const rim = (k: number, a: number) => {
    const L = lenses[k]
    return L.c.clone().addScaledVector(L.u, r * Math.cos(a)).addScaledVector(L.v, r * Math.sin(a))
  }
  // Bridge: from each rim's inner edge (a little above its middle), arched
  // up over the top of the muzzle.
  const inL = rim(0, 0.35)
  const inR = rim(1, Math.PI - 0.35)
  const top = march(s.all, V(0, (inL.y + inR.y) / 2 + 0.04, 3), V(0, 0, -1)) ?? V(0, inL.y, 0.5)
  const mid = V(0, (inL.y + inR.y) / 2 + 0.07, Math.max(top.z + 0.05, (inL.z + inR.z) / 2))
  const bridge = [inL, inL.clone().lerp(mid, 0.55).add(V(0, 0.035, 0.01)), mid, inR.clone().lerp(mid, 0.55).add(V(0, 0.035, 0.01)), inR]
  // Arms: from each rim's outer edge, back along the side of the head
  // (resting on the fur), ending in a cane's hook down behind the ear.
  const arms = [0, 1].map((k) => {
    const side = k === 0 ? -1 : 1
    const start = rim(k, k === 0 ? Math.PI - 0.25 : 0.25)
    const pts: V3[] = [start]
    const y0 = start.y
    for (const [dz, dy] of [
      [-0.12, 0.01],
      [-0.32, 0.03],
      [-0.55, 0.03],
      [-0.78, 0.0],
    ] as const) {
      const z = start.z + dz
      const hit = march(s.fur, V(side * 3, y0 + dy, z), V(-side, 0, 0), 3)
      const x = hit ? hit.x + side * 0.035 : start.x
      pts.push(V(side * Math.max(Math.abs(x), Math.abs(pts[pts.length - 1].x) - 0.02), y0 + dy, z))
    }
    // The hook: down and curling back toward the face, as a cane's crook.
    const end = pts[pts.length - 1]
    const R = 0.12
    for (let i = 1; i <= 5; i++) {
      const a = (i / 5) * Math.PI * 0.95
      pts.push(V(end.x, end.y - R + R * Math.cos(a), end.z - R * Math.sin(a) * 0.9))
    }
    return pts
  })

  // ---- Lights: a string wound once round the head, high over the brows
  // in front and dipping round the back, draped in shallow swags between
  // the bulbs' clips.
  const lightAxis = V(0.05, 1, -0.2).normalize()
  const clipsN = 16
  const loop = loopOnHead(s, lightAxis, 1.12, clipsN * 6, 0.015, 3)
  const wire: V3[] = []
  const bulbs: { p: N3; d: N3 }[] = []
  for (let i = 0; i < loop.length; i++) {
    const k = (i % 6) / 6
    const p = loop[i]
    const out = p.clone().sub(s.centre).normalize()
    // Swags: the string sags down (and a touch out) between clips.
    const sag = Math.sin(Math.PI * k) * 0.07
    const down = V(0, -1, 0).addScaledVector(out, out.y).normalize()
    wire.push(p.clone().addScaledVector(down, sag).addScaledVector(out, sag * 0.35))
    if (i % 6 === 0) {
      // Bulbs point out and a little down, as they hang.
      const d = out.clone().addScaledVector(down, 0.55).normalize()
      bulbs.push({ p: arr(p), d: arr(d) })
    }
  }

  // ---- Skullcap: straight on the crown, a little smaller than the Santa
  // hat's brim (the ears poke up round it).
  const capAxis = V(0, 1, 0.12).normalize()
  const capRing = loopOnHead(s, capAxis, 0.8, 48, -0.012, 5)

  // ---- Beret: a smaller ring, tipped back on the crown.
  const beretAxis = V(0, 1, 0).normalize()
  const beretRing = loopOnHead(s, beretAxis, 0.66, 48, 0, 5)

  // ---- Earring: one, pierced through the right ear near its outer edge
  // (the side of the head where there's no ear), the hoop looping out and
  // down round the edge so the crackers hang free.
  const ear = s.ears.find((e) => e.base.x > 0)
  const at = ear ? ear.base.clone().addScaledVector(ear.up, ear.h * 0.3) : V(0.9, s.eyeY + 0.25, s.centre.z - 0.15)
  const edge = march(s.all, V(3, at.y, at.z), V(-1, 0, 0), 3.5) ?? at
  const dir = V(1, -0.8, 0).normalize()
  const face = ear ? V(0, 0, 1) : gradient(s.body, edge)
  const pierce = s.pierce ? { hole: arr(s.pierce.hole), dir: arr(s.pierce.dir), axis: arr(s.pierce.axis) } : {
    hole: arr(edge.clone().addScaledVector(dir, -0.06)),
    dir: arr(dir),
    axis: arr(new THREE.Vector3().crossVectors(face, dir).normalize()),
  }

  return {
    capRing: capRing.map(arr),
    capAxis: arr(capAxis),
    beretRing: beretRing.map(arr),
    beretAxis: arr(beretAxis),
    pierce,
    hatRing: hatRing.map(arr),
    hatAxis: arr(hatAxis),
    lenses: lenses.map((L) => ({ c: arr(L.c), n: arr(L.n), r })),
    bridge: bridge.map(arr),
    arms: arms.map((a) => a.map(arr)),
    wire: wire.map(arr),
    bulbs,
    ears: sampleEars(s),
  }
}

// ---- The meshes -------------------------------------------------------------------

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

/** Candy cane: red and white in a spiral round the tube (u along it). */
let caneTex: THREE.CanvasTexture | null = null
function candyCane() {
  if (caneTex) return caneTex
  caneTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#fbf7f2'
    g.fillRect(0, 0, 128, 128)
    // Diagonal bands that line up across the wrap: a helix on the tube.
    const band = (w: number, color: string, off: number) => {
      g.fillStyle = color
      for (let k = -2; k <= 2; k++) {
        const x = k * 128 + off
        g.beginPath()
        g.moveTo(x, 0)
        g.lineTo(x + w, 0)
        g.lineTo(x + w + 128, 128)
        g.lineTo(x + 128, 128)
        g.closePath()
        g.fill()
      }
    }
    band(44, '#d3192b', 0)
    band(10, '#2f8f4e', 70)
  })
  caneTex.wrapS = caneTex.wrapT = THREE.RepeatWrapping
  return caneTex
}

/** Fine fuzz (for the hat's felt and its brim and bobble): a bump map. */
let fuzzTex: THREE.CanvasTexture | null = null
function fuzz() {
  if (fuzzTex) return fuzzTex
  fuzzTex = canvasTexture(256, 256, (g) => {
    const img = g.createImageData(256, 256)
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 256 * 256; i++) {
      const v = 110 + rnd() * 120
      img.data.set([v, v, v, 255], i * 4)
    }
    g.putImageData(img, 0, 0)
  })
  fuzzTex.colorSpace = THREE.NoColorSpace
  fuzzTex.wrapS = fuzzTex.wrapT = THREE.RepeatWrapping
  fuzzTex.repeat.set(6, 6)
  return fuzzTex
}

/** A tube along `pts` whose radius follows `radius(t)` (t 0..1). */
function taperedTube(pts: V3[], radius: (t: number) => number, segs: number, radial: number, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal')
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, closed)
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  const c = V(0, 0, 0)
  const p = V(0, 0, 0)
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    curve.getPointAt(Math.min(1, t), c)
    const rr = radius(t)
    for (let j = 0; j <= radial; j++) {
      const n = i * (radial + 1) + j
      p.fromBufferAttribute(pos, n).sub(c).multiplyScalar(rr).add(c)
      pos.setXYZ(n, p.x, p.y, p.z)
    }
  }
  g.computeVertexNormals()
  return { g, curve }
}

/** A lumpy, fluffy surface: each vertex pushed out along its normal by
 *  a little noise (the hat's fur trim and bobble). */
function fluff(g: THREE.BufferGeometry, amount: number, seed = 3) {
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute
  const p = V(0, 0, 0)
  const key = (x: number, y: number, z: number) => `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`
  const seen = new Map<string, number>()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const k = key(p.x, p.y, p.z)
    let n = seen.get(k)
    if (n === undefined) {
      n = Math.sin(p.x * 61 + seed) * Math.sin(p.y * 53 + seed * 2) * Math.sin(p.z * 47 + seed * 3) * 0.6 + Math.sin(p.x * 23 - p.z * 19 + seed) * 0.4
      seen.set(k, n)
    }
    pos.setXYZ(i, p.x + nrm.getX(i) * n * amount, p.y + nrm.getY(i) * n * amount, p.z + nrm.getZ(i) * n * amount)
  }
  g.computeVertexNormals()
}

function hat(fit: AccessoryFit) {
  const group = new THREE.Group()
  const ring = fit.hatRing.map(vec)
  const axis = vec(fit.hatAxis)
  const centre = ring.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / ring.length)
  const radius = ring.reduce((a, p) => a + p.distanceTo(centre), 0) / ring.length
  // Felt: deep red velvet.
  const felt = new THREE.MeshPhysicalMaterial({ color: '#c0182a', roughness: 0.78, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color('#ff7a7a'), bumpMap: fuzz(), bumpScale: 0.6 })
  const fur = new THREE.MeshPhysicalMaterial({ color: '#fbf8f3', roughness: 0.95, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffffff'), bumpMap: fuzz(), bumpScale: 1.4 })

  // The cone: a stack of rings shrinking from the brim to the tip, the
  // tip flopping over to the side and down.
  const flop = fit.ears ? V(0.35, 0, -1) : V(1, 0, 0)
  const side = flop.addScaledVector(axis, -flop.dot(axis)).normalize()
  const H = radius * 2.6
  const spine = (t: number) => {
    // Up and over to the side, the last of it hanging down.
    const up = H * t * (1 - 0.62 * t ** 2.4)
    return centre.clone().addScaledVector(axis, up).addScaledVector(side, H * 0.62 * t ** 2.3).add(V(0, 0, H * 0.04 * t))
  }
  const rows = 40
  const cols = ring.length
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    const c = spine(t)
    // Wide at the brim, puffed a little, then narrowing to a point.
    const k = Math.max(0.09, (1 - t) ** 0.85 * (1 + 0.12 * Math.sin(Math.PI * Math.min(1, t * 1.8))) * 0.97)
    for (let j = 0; j < cols; j++) {
      const p = ring[j].clone().sub(centre).multiplyScalar(k).add(c)
      pos.push(p.x, p.y, p.z)
    }
  }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * cols + j
      const b = i * cols + ((j + 1) % cols)
      idx.push(a, a + cols, b, b, a + cols, b + cols)
    }
  const cone = new THREE.BufferGeometry()
  cone.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const uv: number[] = []
  for (let i = 0; i <= rows; i++) for (let j = 0; j < cols; j++) uv.push(j / cols, i / rows)
  cone.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  cone.setIndex(idx)
  cone.computeVertexNormals()
  // (wound one way round or the other depending on the ring: draw both)
  felt.side = THREE.DoubleSide
  group.add(new THREE.Mesh(cone, felt))

  // The brim: a fat, fluffy white roll round the ring.
  const { g: brim } = taperedTube(ring, () => radius * 0.2, 96, 16, true)
  fluff(brim, radius * 0.035)
  group.add(new THREE.Mesh(brim, fur))

  // The bobble on the tip.
  const bob = new THREE.SphereGeometry(radius * 0.27, 32, 24)
  fluff(bob, radius * 0.04, 9)
  const ball = new THREE.Mesh(bob, fur)
  ball.position.copy(spine(1))
  group.add(ball)
  return { group }
}

function glasses(fit: AccessoryFit) {
  const group = new THREE.Group()
  const cane = new THREE.MeshPhysicalMaterial({ map: candyCane(), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 })
  const T = 0.034
  const addTube = (pts: V3[], closed: boolean, segs: number, repeat: number, rad = T) => {
    const { g } = taperedTube(pts, () => rad, segs, 12, closed)
    const m = cane.clone()
    m.map = candyCane().clone()
    m.map.repeat.set(repeat, 1)
    m.map.needsUpdate = true
    const mesh = new THREE.Mesh(g, m)
    group.add(mesh)
    return mesh
  }
  for (const L of fit.lenses) {
    const c = vec(L.c)
    const n = vec(L.n)
    const u = new THREE.Vector3().crossVectors(V(0, 1, 0), n).normalize()
    const v = new THREE.Vector3().crossVectors(n, u).normalize()
    const pts = Array.from({ length: 32 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2
      return c.clone().addScaledVector(u, L.r * Math.cos(a)).addScaledVector(v, L.r * Math.sin(a))
    })
    addTube(pts, true, 96, Math.round((2 * Math.PI * L.r) / 0.075))
    // A faint tinted lens, so it reads as glasses.
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(L.r, 40),
      new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0, clearcoat: 1, depthWrite: false }),
    )
    lens.position.copy(c)
    lens.lookAt(c.clone().add(n))
    group.add(lens)
  }
  const bridge = fit.bridge.map(vec)
  addTube(bridge, false, 24, 4)
  for (const arm of fit.arms) {
    const pts = arm.map(vec)
    let len = 0
    for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1])
    addTube(pts, false, 64, Math.round(len / 0.075), T * 0.9)
  }
  return { group }
}

const BULB_COLOURS = ['#ff2a2a', '#ffc21a', '#19c45a', '#1f8bff', '#ff6a1a', '#ff4fb8']

function lights(fit: AccessoryFit) {
  const group = new THREE.Group()
  const wirePts = fit.wire.map(vec)
  const { g } = taperedTube(wirePts, () => 0.012, wirePts.length * 3, 6, true)
  group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#143d22', roughness: 0.55 })))
  // A classic C9 bulb: a lathe of a rounded cone, glass that glows.
  const profile: THREE.Vector2[] = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    // from the socket (t=0) to the rounded tip (t=1)
    const r = 0.048 * Math.sin(Math.PI * (0.18 + 0.82 * t)) ** 0.75 * (1 - 0.25 * t) + 0.002
    profile.push(new THREE.Vector2(i === 16 ? 0 : r, t * 0.15))
  }
  const bulbGeo = new THREE.LatheGeometry(profile, 20)
  const socketGeo = new THREE.CylinderGeometry(0.026, 0.03, 0.05, 14)
  const socketMat = new THREE.MeshStandardMaterial({ color: '#1a4a2a', roughness: 0.5 })
  const glows: { mat: THREE.MeshPhysicalMaterial; halo: THREE.SpriteMaterial; speed: number; phase: number }[] = []
  const haloTex = canvasTexture(64, 64, (c) => {
    const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    gr.addColorStop(0, 'rgba(255,255,255,0.9)')
    gr.addColorStop(0.35, 'rgba(255,255,255,0.35)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = gr
    c.fillRect(0, 0, 64, 64)
  })
  fit.bulbs.forEach((b, i) => {
    const p = vec(b.p)
    const d = vec(b.d)
    const colour = new THREE.Color(BULB_COLOURS[i % BULB_COLOURS.length])
    const holder = new THREE.Group()
    holder.position.copy(p)
    holder.scale.setScalar(1.35)
    holder.quaternion.setFromUnitVectors(V(0, 1, 0), d)
    const socket = new THREE.Mesh(socketGeo, socketMat)
    socket.position.y = 0.015
    holder.add(socket)
    const mat = new THREE.MeshPhysicalMaterial({ color: colour, emissive: colour, emissiveIntensity: 1.6, roughness: 0.18, transmission: 0, clearcoat: 1, clearcoatRoughness: 0.05 })
    const bulb = new THREE.Mesh(bulbGeo, mat)
    bulb.position.y = 0.035
    holder.add(bulb)
    // A soft glow round it.
    const halo = new THREE.SpriteMaterial({ map: haloTex, color: colour, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.NormalBlending })
    const sprite = new THREE.Sprite(halo)
    sprite.scale.setScalar(0.3)
    sprite.position.y = 0.1
    holder.add(sprite)
    group.add(holder)
    glows.push({ mat, halo, speed: 1.3 + ((i * 7) % 5) * 0.37, phase: i * 2.1 })
  })
  return {
    group,
    update(t: number) {
      // A gentle twinkle: each bulb breathing at its own pace, now and then
      // dipping low.
      for (const g of glows) {
        const s = 0.5 + 0.5 * Math.sin(t * g.speed + g.phase)
        const k = 0.55 + 0.45 * s ** 1.6
        g.mat.emissiveIntensity = 1.9 * k
        g.halo.opacity = 0.6 * k
      }
    },
  }
}

// ---- Chinese New Year ---------------------------------------------------------------

const GOLD = () => new THREE.MeshPhysicalMaterial({ color: '#e8b84a', metalness: 0.9, roughness: 0.28, clearcoat: 0.6 })
const LACQUER = () => new THREE.MeshPhysicalMaterial({ color: '#d0141f', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 })

/** 瓜皮帽: six panels of black silk in a low dome, a red silk knot on top
 *  and a jade piece at the front of the band. */
function guapi(fit: AccessoryFit) {
  const group = new THREE.Group()
  const ring = fit.capRing.map(vec)
  const axis = vec(fit.capAxis)
  const centre = ring.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / ring.length)
  const radius = ring.reduce((a, p) => a + p.distanceTo(centre), 0) / ring.length
  // Six panels, each a little rounded (darker at its seams), gold piping on the seams.
  const silk = canvasTexture(512, 64, (g) => {
    for (let k = 0; k < 6; k++) {
      const gr = g.createLinearGradient((k * 512) / 6, 0, ((k + 1) * 512) / 6, 0)
      gr.addColorStop(0, '#0b0b10')
      gr.addColorStop(0.5, '#2a2a36')
      gr.addColorStop(1, '#0b0b10')
      g.fillStyle = gr
      g.fillRect((k * 512) / 6, 0, 512 / 6 + 1, 64)
      g.fillStyle = '#c9973a'
      g.fillRect((k * 512) / 6 - 1.5, 0, 3, 64)
    }
  })
  const mat = new THREE.MeshPhysicalMaterial({ map: silk, roughness: 0.32, sheen: 1, sheenRoughness: 0.3, sheenColor: new THREE.Color('#8a8aa8'), clearcoat: 0.3, side: THREE.DoubleSide })
  const H = radius * 0.62
  const rows = 24
  const cols = ring.length
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= rows; i++) {
    const th = (i / rows) * (Math.PI / 2)
    const k = Math.max(0.02, Math.cos(th))
    for (let j = 0; j <= cols; j++) {
      const p = ring[j % cols].clone().sub(centre).multiplyScalar(k).add(centre).addScaledVector(axis, H * Math.sin(th))
      pos.push(p.x, p.y, p.z)
      uv.push(j / cols, i / rows)
    }
  }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j
      idx.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2)
    }
  const dome = new THREE.BufferGeometry()
  dome.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  dome.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  dome.setIndex(idx)
  dome.computeVertexNormals()
  group.add(new THREE.Mesh(dome, mat))
  // The band: a firm black roll round the bottom.
  const { g: band } = taperedTube(ring, () => radius * 0.075, 96, 10, true)
  group.add(new THREE.Mesh(band, new THREE.MeshPhysicalMaterial({ color: '#111116', roughness: 0.4, sheen: 0.6, sheenColor: new THREE.Color('#666680') })))
  // The knot on top: a ball of red silk cord.
  const knotGeo = new THREE.SphereGeometry(radius * 0.15, 24, 16)
  fluff(knotGeo, radius * 0.018, 5)
  const knot = new THREE.Mesh(knotGeo, new THREE.MeshPhysicalMaterial({ color: '#d81e28', roughness: 0.5, sheen: 1, sheenColor: new THREE.Color('#ff8080') }))
  knot.position.copy(centre).addScaledVector(axis, H + radius * 0.1)
  group.add(knot)
  // 帽正: a jade piece set in gold at the front of the band.
  const front = ring.reduce((a, p) => (p.z > a.z ? p : a), ring[0])
  const out = front.clone().sub(centre).normalize()
  const jade = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.1, 20, 14), new THREE.MeshPhysicalMaterial({ color: '#2fae6a', roughness: 0.15, transmission: 0.3, thickness: 0.1, clearcoat: 1 }))
  jade.scale.set(1, 0.8, 0.55)
  jade.position.copy(front).addScaledVector(out, radius * 0.08)
  jade.lookAt(jade.position.clone().add(out))
  group.add(jade)
  const setting = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.1, radius * 0.018, 8, 28), GOLD())
  setting.scale.set(1, 0.8, 1)
  setting.position.copy(jade.position)
  setting.quaternion.copy(jade.quaternion)
  group.add(setting)
  return { group }
}

/** A director's beret: a soft puffed crown on the skullcap's ring, a short
 *  curved bill in front and a gold clapperboard pin. */
function beret(fit: AccessoryFit) {
  const group = new THREE.Group()
  const ring = fit.beretRing.map(vec)
  const axis = vec(fit.beretAxis)
  const centre = ring.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / ring.length)
  const radius = ring.reduce((a, p) => a + p.distanceTo(centre), 0) / ring.length
  const front = V(0, 0, 1).addScaledVector(axis, -axis.z).normalize()
  const right = new THREE.Vector3().crossVectors(axis, front).normalize()
  // The ring by angle (0 = right, a quarter turn = front), whichever way it was wound.
  const spokes = ring
    .map((p) => p.clone().sub(centre))
    // (slimmer at the sides, so it sits between the ears, not through them)
    .map((d) => d.addScaledVector(right, -0.18 * d.dot(right)))
    .map((d) => ({ d, a: Math.atan2(d.dot(front), d.dot(right)) }))
    .sort((p, q) => p.a - q.a)
  const at = (angle: number) => {
    const a = Math.atan2(Math.sin(angle), Math.cos(angle))
    const j = spokes.findIndex((s) => s.a > a)
    const q = j < 0 ? { d: spokes[0].d, a: spokes[0].a + Math.PI * 2 } : spokes[j]
    const p = j > 0 ? spokes[j - 1] : j < 0 ? spokes[spokes.length - 1] : { d: spokes[spokes.length - 1].d, a: spokes[spokes.length - 1].a - Math.PI * 2 }
    return p.d.clone().lerp(q.d, (a - p.a) / (q.a - p.a))
  }
  const H = radius * 0.76
  const point = (angle: number, rise: number) => {
    const phi = (rise * Math.PI) / 2
    return at(angle).multiplyScalar(Math.cos(phi) * (1 + 0.16 * Math.sin(2 * phi))).add(centre).addScaledVector(axis, H * Math.sin(phi))
  }
  const cloth = new THREE.MeshPhysicalMaterial({ color: '#3b2c27', roughness: 0.9, sheen: 0.5, sheenColor: new THREE.Color('#a78b75'), side: THREE.DoubleSide })
  const dark = new THREE.MeshStandardMaterial({ color: '#1d1714', roughness: 0.85 })
  const grid = (rows: number, cols: number, f: (r: number, c: number) => V3) => {
    const pos: number[] = []
    const idx: number[] = []
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c <= cols; c++) {
        const p = f(r / rows, c / cols)
        pos.push(p.x, p.y, p.z)
        if (r < rows && c < cols) {
          const a = r * (cols + 1) + c
          idx.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2)
        }
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }
  group.add(new THREE.Mesh(grid(24, 72, (r, c) => point(c * Math.PI * 2, r)), cloth))
  const { g: band } = taperedTube(Array.from({ length: 64 }, (_, i) => point((i / 64) * Math.PI * 2, 0)), () => radius * 0.045, 96, 10, true)
  group.add(new THREE.Mesh(band, dark))
  // The bill: out from the front of the band and curving down, widest in the middle.
  const bill = (a: number, reach: number) => {
    const f = Math.sin(a) ** 0.7
    return point(a, 0).addScaledVector(front, radius * 0.46 * f * reach).addScaledVector(axis, radius * (0.05 - 0.09 * f * reach * reach))
  }
  const brim = Array.from({ length: 33 }, (_, i) => bill((0.08 + 0.84 * (i / 32)) * Math.PI, 1))
  group.add(new THREE.Mesh(grid(8, 48, (r, c) => bill((0.08 + 0.84 * c) * Math.PI, r)), cloth))
  group.add(new THREE.Mesh(taperedTube(brim, () => radius * 0.03, 64, 10).g, cloth))
  // The little stalk, and seams down the crown.
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.025, radius * 0.04, radius * 0.16, 14), cloth)
  stalk.position.copy(point(0, 1)).addScaledVector(axis, radius * 0.05)
  stalk.quaternion.setFromUnitVectors(V(0, 1, 0), axis)
  group.add(stalk)
  for (const k of [0, 1, 2]) group.add(new THREE.Mesh(taperedTube(Array.from({ length: 16 }, (_, i) => point(Math.PI / 2 + (k * Math.PI * 2) / 3, (i / 15) * 0.98)), () => radius * 0.006, 32, 5).g, dark))
  // The pin: a tiny gold clapperboard at the front.
  const badge = new THREE.Group()
  badge.add(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.106, 0.02), GOLD()))
  const slate = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.06, 0.023), dark)
  slate.position.set(0, -0.015, 0.011)
  badge.add(slate)
  for (let i = 0; i < 3; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.032, 0.024), dark)
    stripe.position.set(-0.048 + i * 0.045, 0.035, 0.012)
    stripe.rotation.z = -0.4
    badge.add(stripe)
  }
  const a = point(Math.PI / 2, 0.3)
  const out = new THREE.Vector3().crossVectors(point(Math.PI / 2 - 0.05, 0.3).sub(a), point(Math.PI / 2, 0.34).sub(a)).normalize()
  if (out.z < 0) out.negate()
  badge.position.copy(a).addScaledVector(out, 0.012)
  badge.lookAt(badge.position.clone().add(out))
  group.add(badge)
  return group
}

// Bold digits for the 2027 glasses, drawn from bars and arcs (0.6 wide, 1
// tall, strokes 0.2), as shapes to extrude. FOOT: where each one stands
// (x, at its bottom), for its post.
function band(p: THREE.Vector2, q: THREE.Vector2, w: number) {
  const d = q.clone().sub(p).normalize()
  const o = new THREE.Vector2(-d.y, d.x).multiplyScalar(w / 2)
  return new THREE.Shape([p.clone().add(o), q.clone().add(o), q.clone().sub(o), p.clone().sub(o)])
}
function arcBand(cx: number, cy: number, R: number, w: number, a0: number, a1: number) {
  const sh = new THREE.Shape()
  sh.absarc(cx, cy, R + w / 2, a0, a1, true)
  sh.absarc(cx, cy, R - w / 2, a1, a0, false)
  sh.closePath()
  return sh
}
const P2 = (x: number, y: number) => new THREE.Vector2(x, y)
const DIGITS: Record<string, () => THREE.Shape[]> = {
  '0': () => {
    const o = new THREE.Shape()
    o.absellipse(0.3, 0.5, 0.3, 0.5, 0, Math.PI * 2, false, 0)
    const h = new THREE.Path()
    h.absellipse(0.3, 0.5, 0.11, 0.3, 0, Math.PI * 2, true, 0)
    o.holes.push(h)
    return [o]
  },
  '2': () => {
    const end = -0.55
    return [arcBand(0.3, 0.7, 0.2, 0.2, Math.PI * 0.95, end), band(P2(0.3 + 0.2 * Math.cos(end), 0.7 + 0.2 * Math.sin(end)), P2(0.08, 0.12), 0.2), band(P2(0, 0.1), P2(0.6, 0.1), 0.2)]
  },
  '7': () => [band(P2(0, 0.9), P2(0.6, 0.9), 0.2), band(P2(0.55, 0.85), P2(0.2, 0.02), 0.2)],
}
const FOOT: Record<string, number> = { '0': 0.3, '2': 0.3, '7': 0.2 }

/** Party glasses for the new year: gold rims and red lacquer arms, "20"
 *  welded on top of the left lens and "27" on the right. */
function glasses2027(fit: AccessoryFit) {
  const group = new THREE.Group()
  const gold = GOLD()
  const T = 0.032
  const tube = (pts: V3[], closed: boolean, segs: number, mat: THREE.Material, rad = T) => group.add(new THREE.Mesh(taperedTube(pts, () => rad, segs, 12, closed).g, mat))
  for (const L of fit.lenses) {
    const c = vec(L.c)
    const n = vec(L.n)
    const u = new THREE.Vector3().crossVectors(V(0, 1, 0), n).normalize()
    const v = new THREE.Vector3().crossVectors(n, u).normalize()
    tube(Array.from({ length: 32 }, (_, i) => c.clone().addScaledVector(u, L.r * Math.cos((i / 32) * Math.PI * 2)).addScaledVector(v, L.r * Math.sin((i / 32) * Math.PI * 2))), true, 96, gold)
    // (lenses tinted warm gold, so it reads as party glasses)
    const lens = new THREE.Mesh(new THREE.CircleGeometry(L.r, 40), new THREE.MeshPhysicalMaterial({ color: '#ffcf6a', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.3, clearcoat: 1, depthWrite: false }))
    lens.position.copy(c)
    lens.lookAt(c.clone().add(n))
    group.add(lens)
  }
  tube(fit.bridge.map(vec), false, 24, gold)
  for (const arm of fit.arms) tube(arm.map(vec), false, 64, LACQUER(), T * 0.9)
  // "20" welded over the left lens and "27" over the right: solid gold
  // numerals (the frame's own metal, red round their sides and bevels),
  // each digit on a gold post soldered to the top of the rim.
  const r = fit.lenses[0].r
  const solder = new THREE.SphereGeometry(T * 1.3, 14, 10)
  const red = LACQUER()
  const S = (r * 2.25) / 1.32 // (a pair of digits, 1.32 wide, a bit wider than the lens)
  fit.lenses.forEach((L, k) => {
    const c = vec(L.c)
    const n = vec(L.n)
    const u = new THREE.Vector3().crossVectors(V(0, 1, 0), n).normalize()
    const v = new THREE.Vector3().crossVectors(n, u).normalize()
    const gap = r * 0.28
    const pair = new THREE.Group()
    const digits = (k === 0 ? '20' : '27').split('')
    digits.forEach((d, i) => {
      const geo = new THREE.ExtrudeGeometry(DIGITS[d](), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 3, curveSegments: 24 })
      const m = new THREE.Mesh(geo, [gold, red])
      m.position.x = i * 0.72
      pair.add(m)
    })
    // (in the lens's own plane: x along u, y along v, z out of the lens)
    pair.scale.setScalar(S)
    pair.position.set(-0.66 * S, 0, -0.05 * S)
    const holder = new THREE.Group()
    holder.matrixAutoUpdate = false
    holder.matrix.makeBasis(u, v, n).setPosition(c.clone().addScaledVector(v, r + gap))
    holder.add(pair)
    group.add(holder)
    // posts: from the rim up into the foot of each digit, solder at both ends
    digits.forEach((d, i) => {
      const dx = (-0.66 + i * 0.72 + FOOT[d]) * S
      const foot = c.clone().addScaledVector(u, dx).addScaledVector(v, Math.sqrt(Math.max(0, r * r - dx * dx)))
      const top = c.clone().addScaledVector(u, dx).addScaledVector(v, r + gap + 0.06 * S)
      tube([foot, foot.clone().lerp(top, 0.5), top], false, 8, gold, T * 0.75)
      for (const q of [foot, top]) {
        const blob = new THREE.Mesh(solder, gold)
        blob.position.copy(q)
        group.add(blob)
      }
    })
  })
  return { group }
}

/** A firecracker earring (one ear): a gold hoop through the ear, a red
 *  cord, a little braid of crackers and a red tassel, swinging gently. */
function firecrackers(fit: AccessoryFit) {
  const group = new THREE.Group()
  const red = LACQUER()
  const gold = GOLD()
  const paper = canvasTexture(64, 64, (g) => {
    g.fillStyle = '#d0141f'
    g.fillRect(0, 0, 64, 64)
    g.fillStyle = '#f2c14e'
    g.fillRect(0, 0, 64, 7)
    g.fillRect(0, 57, 64, 7)
    g.font = 'bold 30px serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('福', 32, 33)
  })
  const crackerMat = new THREE.MeshPhysicalMaterial({ map: paper, roughness: 0.4, clearcoat: 0.8 })
  const crackerGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.13, 16)
  const fuseGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.04, 6)
  const fuseMat = new THREE.MeshStandardMaterial({ color: '#3a2a1a' })
  const cordMat = new THREE.MeshStandardMaterial({ color: '#c8101c', roughness: 0.6 })
  const swings: { g: THREE.Group; phase: number }[] = []
  // The hoop, through the hole: a gold ring whose top passes through the ear.
  const hole = vec(fit.pierce.hole)
  const dir = vec(fit.pierce.dir)
  const axis = vec(fit.pierce.axis)
  const R = 0.085
  const centre = hole.clone().addScaledVector(dir, R)
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(R, 0.012, 10, 40), gold)
  hoop.position.copy(centre)
  hoop.quaternion.setFromUnitVectors(V(0, 0, 1), axis)
  group.add(hoop)
  {
    const k = 0
    const side = 1
    // (everything else hangs from the bottom of the hoop and swings there)
    const pivot = new THREE.Group()
    pivot.position.copy(centre).addScaledVector(dir, R)
    pivot.scale.setScalar(1.5)
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.12, 6), cordMat)
    cord.position.y = -0.055
    pivot.add(cord)
    // a knot where the crackers hang from
    const knot = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), red)
    knot.position.y = -0.13
    pivot.add(knot)
    // the braid: pairs of crackers splayed out either side of the cord
    for (let i = 0; i < 4; i++) {
      for (const lr of [-1, 1]) {
        const c = new THREE.Group()
        c.position.set(lr * 0.03, -0.19 - i * 0.075, (i % 2 ? 0.01 : -0.01) * lr)
        c.rotation.z = lr * 0.85
        c.rotation.y = side * 0.2
        const body = new THREE.Mesh(crackerGeo, crackerMat)
        body.position.y = -0.05
        c.add(body)
        const fuse = new THREE.Mesh(fuseGeo, fuseMat)
        fuse.position.y = -0.135
        c.add(fuse)
        pivot.add(c)
      }
    }
    // the tassel
    const tasselGeo = new THREE.ConeGeometry(0.04, 0.12, 16, 4, true)
    fluff(tasselGeo, 0.006, 11)
    const tassel = new THREE.Mesh(tasselGeo, new THREE.MeshPhysicalMaterial({ color: '#e0202b', roughness: 0.7, sheen: 1, side: THREE.DoubleSide }))
    tassel.position.y = -0.54
    pivot.add(tassel)
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), gold)
    cap.position.y = -0.48
    pivot.add(cap)
    group.add(pivot)
    swings.push({ g: pivot, phase: k * 1.7 })
  }
  return {
    group,
    update(t: number) {
      for (const s of swings) {
        s.g.rotation.z = Math.sin(t * 1.9 + s.phase) * 0.1
        s.g.rotation.x = Math.sin(t * 1.3 + s.phase) * 0.06
      }
    },
  }
}

/** The accessories for a head, each in its own group (shown or not by the
 *  caller). */
export function buildAccessories(fit: AccessoryFit) {
  const h = hat(fit)
  const g = glasses(fit)
  const l = lights(fit)
  const f = firecrackers(fit)
  // (a big solid ring: it hangs straighter down than the little firecracker one)
  const through = vec(fit.pierce.dir).cross(vec(fit.pierce.axis))
  const down = V(fit.pierce.dir[0] * 0.45, fit.pierce.dir[1], fit.pierce.dir[2]).normalize()
  const hoop = new THREE.Group()
  hoop.add(clapperHoop({ hole: vec(fit.pierce.hole), dir: down, axis: through.cross(down).normalize() }))
  const groups: Record<AccessoryId, THREE.Group> = { beret: beret(fit), hoop, guapi: guapi(fit).group, glasses2027: glasses2027(fit).group, firecrackers: f.group, hat: h.group, glasses: g.group, lights: l.group }
  // Hats and caps fold round the ears rather than the ears going through.
  for (const id of ['hat', 'guapi', 'beret'] as const) clearEars(groups[id], fit.ears, 0.02)
  const root = new THREE.Group()
  Object.values(groups).forEach((o) => root.add(o))
  return {
    root,
    update(on: ReadonlySet<AccessoryId>, t: number) {
      for (const id of ACCESSORIES) groups[id].visible = on.has(id)
      if (on.has('lights')) l.update(t)
      if (on.has('firecrackers')) f.update(t)
    },
  }
}
