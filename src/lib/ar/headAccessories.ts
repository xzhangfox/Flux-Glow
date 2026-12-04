import * as THREE from 'three'

// Holiday accessories for the animal heads (Santa hat, candy-cane glasses,
// a string of Christmas lights), fitted to each head's own sculpt.
//
// Two halves, like the heads themselves (shiba.ts): `fitAccessories` is
// pure numbers — it feels the head's distance field for where the hat's
// brim, the glasses' rims and the lights' string go — and runs in the
// head worker with the rest of the sculpt; `buildAccessories` makes the
// three.js meshes from that on the page. Everything is in the sculpt's
// own units (1 = between the eye centres, origin between them, +y up, +z
// out of the face), so it scales and follows with the head.

export type AccessoryId = 'hat' | 'glasses' | 'lights'
export const ACCESSORIES: AccessoryId[] = ['hat', 'glasses', 'lights']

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

export function fitAccessories(s: HeadShape): AccessoryFit {
  // ---- Hat: perched on the crown, tipped to one side and a
  // little back, its brim laid round the head between the ears.
  const hatAxis = V(0.26, 1, 0.1).normalize()
  const hatRing = loopOnHead(s, hatAxis, 0.57, 48, -0.02, 5)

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

  return {
    hatRing: hatRing.map(arr),
    hatAxis: arr(hatAxis),
    lenses: lenses.map((L) => ({ c: arr(L.c), n: arr(L.n), r })),
    bridge: bridge.map(arr),
    arms: arms.map((a) => a.map(arr)),
    wire: wire.map(arr),
    bulbs,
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
  const side = V(1, 0, 0).addScaledVector(axis, -axis.x).normalize()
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

/** The three accessories for a head, each in its own group (shown or not
 *  by the caller). */
export function buildAccessories(fit: AccessoryFit) {
  const h = hat(fit)
  const g = glasses(fit)
  const l = lights(fit)
  const groups: Record<AccessoryId, THREE.Group> = { hat: h.group, glasses: g.group, lights: l.group }
  const root = new THREE.Group()
  Object.values(groups).forEach((o) => root.add(o))
  return {
    root,
    update(on: ReadonlySet<AccessoryId>, t: number) {
      for (const id of ACCESSORIES) groups[id].visible = on.has(id)
      if (on.has('lights')) l.update(t)
    },
  }
}
