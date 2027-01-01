// A jaw that really opens, the way face-tracked avatars (Animoji, VRM) do
// it: the head is carved with a slit under the upper lip, opening back
// into a round mouth, and the expression moves the mesh itself — the jaw
// swings down on a hinge behind the mouth, the corners lift or drop, the
// mouth widens or purses — with a tongue and teeth inside. The closed
// face is the original: the round "ω" over a hairline slit.
//
// Units are the sculpt's (see shiba.ts): 1 = between the eye centres.
import * as THREE from 'three'
import type { MouthPose } from './mouth'

type P = [number, number]

export interface MouthGeom {
  /** The resting upper lip line, x >= 0 (head coordinates). */
  lip: P[]
  mw: number
  ml: number
  /** Where the slit's corners are (|x|), and how far in front it starts. */
  cx: number
  front: number
  /** The slit's height under the middle of each ω bulge. */
  y0: number
}


export function mouthGeom(lip: P[], mw: number, ml: number): MouthGeom {
  const g: MouthGeom = { lip, mw, ml, cx: 0.27 * mw, front: 0.56 + ml, y0: 0 }
  g.y0 = slitY(g, 0.16 * mw)
  return g
}

/** The slit's centre line at |x| = ax: just under the upper lip's line,
 *  level past the corners. */
export function slitY(g: MouthGeom, ax: number) {
  const a = Math.min(ax, g.cx)
  const L = g.lip
  for (let i = 1; i < L.length; i++)
    if (L[i][0] >= a) {
      const [x0, y0] = L[i - 1]
      const [x1, y1] = L[i]
      return y0 + ((y1 - y0) * (a - x0)) / Math.max(1e-6, x1 - x0) - 0.004
    }
  return L[L.length - 1][1] - 0.004
}

const ss = THREE.MathUtils.smoothstep

/** Where the teeth sit (flat x,y,z lists): along the inside of the upper
 *  lip and the lower, a little in from the front. */
export interface MouthAnchors {
  upper: number[]
  lower: number[]
  /** The mouth's own mesh, and which side of the lip each vertex is on. */
  patch: { pos: Float32Array; nrm?: Float32Array; col?: Float32Array; uv?: Float32Array; index: Uint32Array }
  below: Float32Array
}

export interface MouthParts {
  root: THREE.Group
  /** Moves the meshes for pose `m` (and their rest, at open 0). */
  pose(m: MouthPose): void
}

/** Rigs the head and the mouth's own mesh (see shiba.ts mouthPatch) for
 *  geometry `g`: the mouth's mesh parts along the lip, and everything under
 *  it rides on the jaw, fading out past the corners and down the neck. */
export function mouthRig(g: MouthGeom, anchors: MouthAnchors, head: THREE.Mesh, patch: THREE.Mesh): MouthParts {
  const hinge = new THREE.Vector3(0, g.y0 + 0.1, g.front - 0.75)
  const meshes = [head, patch]
  const rest = meshes.map((m) => (m.geometry.getAttribute('position').array as Float32Array).slice())
  const restN = meshes.map((m) => {
    const n = m.geometry.getAttribute('normal')
    return n ? (n.array as Float32Array).slice() : null
  })
  const weights = (r: Float32Array, below?: Float32Array) => {
    const w = new Float32Array(r.length / 3)
    for (let i = 0; i < w.length; i++) {
      const x = r[i * 3]
      const y = r[i * 3 + 1]
      const z = r[i * 3 + 2]
      w[i] = (below ? below[i] : ss(slitY(g, Math.abs(x)) - y, -0.03, 0.03)) * jawFade(g, x, y, z)
    }
    return w
  }
  const jaw = [weights(rest[0]), weights(rest[1], anchors.below)]

  // The inside of the mouth is the inside of the head's own shell, seen
  // through the parted lips: drawn dark red (see insideDark).
  // (only the mouth's own mesh: the head's creases would show their backs)
  patch.material = (patch.material as THREE.Material).clone()
  insideDark(patch.material as THREE.Material)
  const root = new THREE.Group()
  // Behind the lips, a dark round hollow to look into.
  const bag = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ color: '#2a0a10', side: THREE.BackSide }))
  bag.scale.set(0.24 * g.mw, 0.1, 0.18)
  const bagAt = new THREE.Vector3(0, g.y0 - 0.01, g.front - 0.24)
  root.add(bag)
  const tongueMat = new THREE.MeshStandardMaterial({ color: '#e27583', roughness: 0.55 })
  const toothMat = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.35 })
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), tongueMat)
  const tongueAt = new THREE.Vector3(0, g.y0 - 0.03, g.front - 0.2)
  root.add(tongue)
  // Teeth: a white band along the inside of each lip, round at the ends,
  // with a hint of the gaps between them.
  const band = (pts: number[], up: boolean) => {
    const n = pts.length / 3
    const N = 40
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2])))
    const P = curve.getSpacedPoints(N)
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    const h = 0.036
    P.forEach((p, i) => {
      const t = i / N
      // (shorter toward the corners, rounded off)
      const k = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 8)) * (1 - 0.35 * (2 * t - 1) ** 2)
      pos.push(p.x, p.y + (up ? 0.006 : -0.006), p.z, p.x, p.y + (up ? -h * k : h * k), p.z)
      uv.push(t, up ? 1 : 0, t, up ? 0 : 1)
      if (i) {
        const a = (i - 1) * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, toothMat)
    root.add(mesh)
    return mesh
  }
  toothMat.side = THREE.DoubleSide
  toothMat.map = toothTexture()
  const upper = band(anchors.upper, true)
  const lower = band(anchors.lower, false)
  const upperRest = (upper.geometry.getAttribute('position').array as Float32Array).slice()
  const lowerRest = (lower.geometry.getAttribute('position').array as Float32Array).slice()
  const fangs = [-1, 1].map((s) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 16), toothMat)
    f.rotation.x = Math.PI
    const x = s * 0.19 * g.mw
    f.userData = { at: new THREE.Vector3(x, slitY(g, Math.abs(x)) + 0.002, g.front - 0.035) }
    root.add(f)
    return f
  })

  const q = new THREE.Quaternion()
  void fangs
  const v = new THREE.Vector3()
  const axis = new THREE.Vector3(1, 0, 0)
  const rotAbout = (p: THREE.Vector3, a: number) => p.sub(hinge).applyAxisAngle(axis, a).add(hinge)

  return {
    root,
    pose(m) {
      const a = 0.55 * Math.max(0, Math.min(1, m.open))
      meshes.forEach((mesh, k) => {
        const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
        const nrm = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute | undefined
        const r = rest[k]
        const rn = restN[k]
        const w = jaw[k]
        const out = pos.array as Float32Array
        for (let i = 0; i < w.length; i++) {
          v.set(r[i * 3], r[i * 3 + 1], r[i * 3 + 2])
          shape(g, v, m)
          if (w[i] > 0) rotAbout(v, a * w[i])
          out[i * 3] = v.x
          out[i * 3 + 1] = v.y
          out[i * 3 + 2] = v.z
          if (nrm && rn && w[i] > 0) {
            q.setFromAxisAngle(axis, a * w[i])
            v.set(rn[i * 3], rn[i * 3 + 1], rn[i * 3 + 2]).applyQuaternion(q)
            ;(nrm.array as Float32Array).set([v.x, v.y, v.z], i * 3)
          } else if (nrm && rn) (nrm.array as Float32Array).set(rn.subarray(i * 3, i * 3 + 3), i * 3)
        }
        pos.needsUpdate = true
        if (nrm) nrm.needsUpdate = true
        mesh.geometry.computeBoundingSphere()
      })
      // The tongue lies on the jaw; the teeth show only when asked for.
      const place = (o: THREE.Object3D, at: THREE.Vector3, onJaw: boolean) => {
        v.copy(at)
        shape(g, v, m)
        if (onJaw) rotAbout(v, a)
        o.position.copy(v)
      }
      place(bag, bagAt, false)
      rotAbout(bag.position, a * 0.5)
      bag.rotation.x = a * 0.5
      place(tongue, tongueAt, true)
      tongue.rotation.x = a
      const tk = Math.max(0, Math.min(1, m.tongue))
      tongue.scale.set(0.13 * g.mw * (0.6 + 0.4 * m.wide), 0.03 * tk + 1e-4, 0.085)
      tongue.visible = tk > 0 && a > 0.02
      const bend = (mesh: THREE.Mesh, r: Float32Array, onJaw: boolean) => {
        const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
        const o = p.array as Float32Array
        for (let i = 0; i < r.length / 3; i++) {
          v.set(r[i * 3], r[i * 3 + 1], r[i * 3 + 2])
          shape(g, v, m)
          if (onJaw) rotAbout(v, a)
          o.set([v.x, v.y, v.z], i * 3)
        }
        p.needsUpdate = true
        mesh.geometry.computeBoundingSphere()
      }
      bend(upper, upperRest, false)
      bend(lower, lowerRest, true)
      upper.visible = m.teeth >= 1 && a > 0.02
      lower.visible = m.teeth >= 2 && a > 0.02
      fangs.forEach((f, i) => {
        const s = Math.max(0, m.fang[i])
        place(f, f.userData.at, false)
        f.position.y -= 0.028 * s
        f.rotation.set(Math.PI, 0, 0)
        f.scale.set(0.018 * s, 0.056 * s, 0.014 * s)
        f.visible = s > 0
      })
    },
  }
}

/** How much of what's under the lip rides on the jaw: fading out past
 *  the corners, down the neck and toward the back. */
function jawFade(g: MouthGeom, x: number, y: number, z: number) {
  const ax = Math.abs(x)
  const ys = slitY(g, ax)
  const side = 1 - ss(ax, g.cx * 0.92, g.cx + 0.2)
  const neck = ss(y, ys - 0.62, ys - 0.32)
  const back = ss(z, g.front - 0.75, g.front - 0.4)
  return side * neck * back
}

/** The mouth's shape keys, before the jaw turns: corners up (smile) or
 *  down, lopsided (skew), wider, or pursed round. */
function shape(g: MouthGeom, v: THREE.Vector3, m: MouthPose) {
  const front = ss(v.z, g.front - 0.35, g.front - 0.12)
  if (front <= 0) return
  const ax = Math.abs(v.x)
  const s = v.x < 0 ? -1 : 1
  // Round the whole mouth: wider or narrower.
  const near = Math.exp(-((v.x / (g.cx + 0.12)) ** 2) - ((v.y - g.y0) / 0.16) ** 2) * front
  const widen = 0.22 * (m.wide - 1) - 0.3 * m.round
  let dx = v.x * widen * near
  let dz = 0.03 * m.round * near
  // Each corner: lifted and drawn back for a smile, pulled down for a frown.
  const ex = (m.smile - 0.6) * (1 - m.line) + s * m.skew * 0.8 - 0.25 * m.line
  if (ex !== 0) {
    const cy = slitY(g, g.cx)
    const c = Math.exp(-(((ax - g.cx) / 0.13) ** 2) - ((v.y - cy) / 0.12) ** 2) * front
    dx += s * 0.018 * ex * c
    dz -= 0.02 * Math.abs(ex) * c
    v.y += 0.055 * ex * c
  }
  v.x += dx
  v.z += dz
}

/** Faint gaps between the teeth. */
function toothTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 32
  const g = c.getContext('2d')!
  g.fillStyle = '#fffaf2'
  g.fillRect(0, 0, 256, 32)
  const grd = g.createLinearGradient(0, 0, 0, 32)
  grd.addColorStop(0, 'rgba(200,180,160,0.35)')
  grd.addColorStop(0.5, 'rgba(0,0,0,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 256, 32)
  g.strokeStyle = 'rgba(170,150,135,0.5)'
  g.lineWidth = 2
  for (let i = 1; i < 8; i++) {
    g.beginPath()
    g.moveTo((i * 256) / 8, 0)
    g.lineTo((i * 256) / 8, 20)
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Draws the back of `mat`'s faces (the inside of the shell) a deep,
 *  warm red, lit dimly: the mouth's inside. */
function insideDark(mat: THREE.Material) {
  mat.side = THREE.DoubleSide
  const prev = mat.onBeforeCompile
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r)
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (!gl_FrontFacing) gl_FragColor.rgb = vec3(0.16, 0.035, 0.05);')
  }
  mat.needsUpdate = true
}
