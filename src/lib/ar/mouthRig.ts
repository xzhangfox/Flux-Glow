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
  /** The lips' edges in the mouth's mesh, corner to corner: upper, lower. */
  lipU: Uint32Array
  lipL: Uint32Array
}

/** How the mouth is drawn: 'ink' lines over the modelled lips, or 'solid'
 *  (no lines: the lips' own parting, a sliver of the dark mouth even at
 *  rest, is what draws the mouth). */
export const MOUTH_STYLE: { v: 'ink' | 'solid' | 'hybrid' } = { v: 'hybrid' }
// (Xi picked 'hybrid': the upper lip's ω line only. ?mouth=ink or
// ?mouth=solid still shows the others.)
{
  const m = new URLSearchParams(globalThis.location?.search ?? '').get('mouth')
  if (m === 'solid' || m === 'ink') MOUTH_STYLE.v = m
}

/** The teeth's height (head units), upper row and lower, in every face. */
const TOOTH_U = 0.068
const TOOTH_L = 0.054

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
      const ax = Math.abs(x)
      // (past the corners, as the mouth's mesh does: eased and fading out,
      // so the cheek never shears along the line's extension)
      const own = ax < g.cx ? ss(slitY(g, ax) - y, -0.03, 0.03) : ss(slitY(g, ax) - y, 0, 0.1) * (1 - ss(ax, g.cx, g.cx + 0.14))
      w[i] = (below ? below[i] : own) * jawFade(g, x, y, z)
    }
    return w
  }
  const jaw = [weights(rest[0]), weights(rest[1], anchors.below)]
  // (only the vertices the jaw or the shape keys can move are touched each
  // pose: a small part of the head, so it's cheap enough to run per frame)
  const active = rest.map((r, k) => {
    const out: number[] = []
    for (let i = 0; i < r.length / 3; i++) {
      const x = r[i * 3]
      const y = r[i * 3 + 1]
      const z = r[i * 3 + 2]
      if (jaw[k][i] > 0 || (z > g.front - 0.36 && Math.abs(x) < g.cx + 0.6 && Math.abs(y - g.y0) < 0.65)) out.push(i)
    }
    return Uint32Array.from(out)
  })

  // The inside of the mouth: one smooth pocket hung between the lips'
  // two edges and swept back (as a face rig's "mouth bag" is), so whatever
  // the lips do it fills the opening exactly. Teeth and tongue sit in it.
  const root = new THREE.Group()
  const C = anchors.lipU.length
  const K = 14
  const pocketGeo = new THREE.BufferGeometry()
  const pocketPos = new Float32Array(C * (K + 1) * 3)
  const pocketCol = new Float32Array(C * (K + 1) * 3)
  const pIdx: number[] = []
  const lipC = new THREE.Color('#44111a')
  const deepC = new THREE.Color('#160408')
  const depthK = (c: number, k: number) => Math.sin((Math.PI * k) / K) ** 0.6 * Math.sin((Math.PI * c) / (C - 1)) ** 0.5
  for (let c = 0; c < C; c++)
    for (let k = 0; k <= K; k++) {
      const t = depthK(c, k)
      const col = lipC.clone().lerp(deepC, Math.min(1, t * 1.3))
      pocketCol.set([col.r, col.g, col.b], (c * (K + 1) + k) * 3)
      if (c && k) {
        const A = (c - 1) * (K + 1) + k - 1
        const B = c * (K + 1) + k - 1
        pIdx.push(A, B, A + 1, B, B + 1, A + 1)
      }
    }
  pocketGeo.setAttribute('position', new THREE.BufferAttribute(pocketPos, 3))
  pocketGeo.setAttribute('color', new THREE.BufferAttribute(pocketCol, 3))
  pocketGeo.setIndex(pIdx)
  // (the pocket marks where the opening shows, in the stencil; the tongue
  // and teeth draw only there, over it, so nothing of them ever shows
  // outside the lips however they sit)
  // Drawn first, it marks its whole outline (1) so no stray bit of the
  // head's own shell can show inside it; the lips, their own mesh, still
  // draw over it. Then a second, invisible pass marks just the part that
  // shows between the lips (2), where the tongue and teeth may draw.
  const pocket = new THREE.Mesh(pocketGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }))
  pocket.renderOrder = -1
  const shows = new THREE.Mesh(pocketGeo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 2, stencilZPass: THREE.ReplaceStencilOp }))
  shows.renderOrder = 1
  shows.frustumCulled = false
  root.add(shows)
  const headMat = (head.material as THREE.Material).clone()
  headMat.stencilWrite = true
  headMat.stencilRef = 1
  headMat.stencilFunc = THREE.NotEqualStencilFunc
  headMat.stencilZPass = THREE.KeepStencilOp
  head.material = headMat
  pocket.frustumCulled = false
  root.add(pocket)

  const tongueMat = new THREE.MeshStandardMaterial({ map: tongueTexture(), roughness: 0.5 })
  // The lower lip's line, as the upper's: drawn along its edge while open.
  const inkGeo = new THREE.BufferGeometry()
  const inkPos = new Float32Array(C * 6)
  const inkIdx: number[] = []
  for (let c = 1; c < C; c++) {
    const A = (c - 1) * 2
    inkIdx.push(A, A + 2, A + 1, A + 1, A + 2, A + 3)
  }
  inkGeo.setAttribute('position', new THREE.BufferAttribute(inkPos, 3))
  inkGeo.setIndex(inkIdx)
  const ink = new THREE.Mesh(inkGeo, new THREE.MeshBasicMaterial({ color: '#27170f', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
  ink.frustumCulled = false
  ink.renderOrder = 4
  root.add(ink)
  const down = new THREE.Vector3()
  const toothMat = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.35, side: THREE.DoubleSide, map: toothTexture() })
  const squareTeeth = mangaTeeth()
  const fangMat = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.35 })
  for (const mat of [tongueMat, toothMat]) {
    mat.depthTest = false
    mat.stencilWrite = true
    mat.stencilRef = 2
    mat.stencilFunc = THREE.EqualStencilFunc
    mat.stencilZPass = THREE.KeepStencilOp
  }
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), tongueMat)
  tongue.renderOrder = 2
  root.add(tongue)
  // Teeth: a white band just inside each lip, shorter toward the corners.
  const band = () => {
    const geo = new THREE.BufferGeometry()
    const uv: number[] = []
    const idx: number[] = []
    for (let c = 0; c < C; c++) {
      const t = c / (C - 1)
      uv.push(t, 1, t, 0)
      if (c) {
        const A = (c - 1) * 2
        idx.push(A, A + 2, A + 1, A + 1, A + 2, A + 3)
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(C * 6), 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    const mesh = new THREE.Mesh(geo, toothMat)
    mesh.renderOrder = 3
    mesh.frustumCulled = false
    root.add(mesh)
    return mesh
  }
  const upper = band()
  const lower = band()
  void anchors.upper
  const fangs = [-1, 1].map((s) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 16), fangMat)
    f.rotation.x = Math.PI
    const x = s * 0.19 * g.mw
    f.userData = { at: new THREE.Vector3(x, slitY(g, Math.abs(x)) + 0.002, g.front - 0.035) }
    root.add(f)
    return f
  })
  const U = new THREE.Vector3()
  const L = new THREE.Vector3()
  const dir = new THREE.Vector3()
  const across = new THREE.Vector3()

  const v = new THREE.Vector3()
  const axis = new THREE.Vector3(1, 0, 0)
  const yCorner = slitY(g, g.cx)
  const yLow = slitY(g, 0.16 * g.mw) - 0.01
  const yTop = slitY(g, g.cx) + 0.012
  const rotAbout = (p: THREE.Vector3, a: number) => p.sub(hinge).applyAxisAngle(axis, a).add(hinge)

  return {
    root,
    pose(m) {
      const solid = MOUTH_STYLE.v !== 'ink'
      // (solid: never quite shut, so the parting shows as a dark line)
      const a = 0.3 * (1 + 0.1 * m.box * (1 - m.clench)) * Math.max(MOUTH_STYLE.v === 'solid' ? 0.06 : MOUTH_STYLE.v === 'hybrid' ? 0.035 : 0, Math.min(1, m.open))
      const uLip = Math.min(1, m.open * 3)
      meshes.forEach((mesh, k) => {
        const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
        const nrm = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute | undefined
        const r = rest[k]
        const rn = restN[k]
        const w = jaw[k]
        const out = pos.array as Float32Array
        const N = nrm ? (nrm.array as Float32Array) : null
        const act = active[k]
        for (let j = 0; j < act.length; j++) {
          const i = act[j]
          v.set(r[i * 3], r[i * 3 + 1], r[i * 3 + 2])
          shape(g, v, m)
          // (the lower lip opens as one round curve, not the upper's ω)
          // (squared off, manga style: the top straight, the bottom flat and
          // a little wider)
          if (k === 1 && Math.abs(r[i * 3]) < g.cx) {
            const ax = Math.abs(r[i * 3])
            const ly = slitY(g, ax)
            const near = Math.exp(-(((ly - r[i * 3 + 1]) / 0.06) ** 2))
            if (anchors.below[i] > 0.5) {
              if (uLip > 0) {
                const u = yCorner + (yLow - yCorner) * (1 - (ax / g.cx) ** (2 + 8 * m.box))
                v.y += uLip * Math.min(0, u - ly) * near
                v.x += 0.12 * m.box * uLip * r[i * 3] * near
              }
            } else if (m.box > 0) v.y += m.box * (yTop - ly) * Math.exp(-(((ly - r[i * 3 + 1]) / 0.05) ** 2))
          }
          if (w[i] > 0) rotAbout(v, a * w[i])
          out[i * 3] = v.x
          out[i * 3 + 1] = v.y
          out[i * 3 + 2] = v.z
          if (N && rn) {
            if (w[i] > 0) {
              // (the normal turned with the jaw: about x)
              const c = Math.cos(a * w[i])
              const sn = Math.sin(a * w[i])
              const ny = rn[i * 3 + 1]
              const nz = rn[i * 3 + 2]
              N[i * 3] = rn[i * 3]
              N[i * 3 + 1] = ny * c - nz * sn
              N[i * 3 + 2] = ny * sn + nz * c
            } else {
              N[i * 3] = rn[i * 3]
              N[i * 3 + 1] = rn[i * 3 + 1]
              N[i * 3 + 2] = rn[i * 3 + 2]
            }
          }
        }
        // (only the span of the buffers that changed goes to the GPU)
        const lo = act.length ? act[0] * 3 : 0
        const n = act.length ? (act[act.length - 1] + 1) * 3 - lo : 0
        for (const at of nrm ? [pos, nrm] : [pos]) {
          at.clearUpdateRanges()
          at.addUpdateRange(lo, n)
          at.needsUpdate = true
        }
        // (the head's bounds barely change; the mouth's own mesh is small)
        if (k === 1) mesh.geometry.computeBoundingSphere()
      })
      // The pocket, teeth and tongue, hung off the lips as they now are.
      const P = patch.geometry.getAttribute('position').array as Float32Array
      dir.set(0, 0, -1).applyAxisAngle(axis, a * 0.5)
      const D = 0.2 + 0.1 * a
      const up = upper.geometry.getAttribute('position') as THREE.BufferAttribute
      const dn = lower.geometry.getAttribute('position') as THREE.BufferAttribute
      const mid = C >> 1
      // The upper row's biting edge: level with the lowest of the upper
      // lip's middle, and gently arched to the corners — not hung off the
      // ω itself, which would cut the teeth into a W.
      let bite = Infinity
      for (let c = 0; c < C; c++) {
        if (Math.sin((Math.PI * c) / (C - 1)) < 0.6) continue
        bite = Math.min(bite, P[anchors.lipU[c] * 3 + 1])
      }
      for (let c = 0; c < C; c++) {
        U.fromArray(P, anchors.lipU[c] * 3)
        L.fromArray(P, anchors.lipL[c] * 3)
        for (let k = 0; k <= K; k++) {
          v.copy(U).lerp(L, k / K).addScaledVector(dir, D * depthK(c, k))
          v.toArray(pocketPos, (c * (K + 1) + k) * 3)
        }
        const gap = U.distanceTo(L)
        across.copy(L).sub(U).normalize()
        const tk = Math.sin((Math.PI * c) / (C - 1)) ** 0.7
        // One rule for the teeth in every face and every word: two rows of a
        // fixed size, the upper hanging from the upper lip and the lower
        // standing on the jaw, shown as far as the lips part. Where the
        // lips are closer than the two rows are tall, the rows meet at the
        // bite (clenched, grinning) instead of overlapping.
        down.set(0, -1, 0).applyAxisAngle(axis, a)
        let th = Math.max(0, U.y - (bite - TOOTH_U * tk))
        let thL = TOOTH_L * tk
        if (th + thL > gap * 0.96) {
          const k = (gap * 0.96) / Math.max(1e-6, th + thL)
          th *= k
          thL *= k
        }
        v.copy(U).addScaledVector(dir, 0.016).toArray(up.array as Float32Array, c * 6)
        v.y -= th
        v.toArray(up.array as Float32Array, c * 6 + 3)
        v.copy(L).addScaledVector(dir, 0.016).toArray(dn.array as Float32Array, c * 6)
        v.addScaledVector(down, -thL).toArray(dn.array as Float32Array, c * 6 + 3)
        // (the lower lip's line: from the edge down onto the lip, tapering
        // off at the corners)
        const lw = 0.017 * Math.min(1, Math.sin((Math.PI * c) / (C - 1)) * 2.2)
        v.copy(L).addScaledVector(dir, -0.002).addScaledVector(down, -0.002).toArray(inkPos, c * 6)
        v.addScaledVector(down, lw).toArray(inkPos, c * 6 + 3)
        if (c === mid) {
          // (the tongue: lying on the lower jaw behind the lip, its top
          // showing; behind the lower teeth, it rises to peek over them)
          const lift = thL * 0.5
          tongue.position.copy(L).addScaledVector(dir, 0.14).addScaledVector(down, -0.004 - lift)
        }
      }
      ;(pocketGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
      up.needsUpdate = true
      dn.needsUpdate = true
      upper.geometry.computeVertexNormals()
      lower.geometry.computeVertexNormals()
      pocket.visible = a > 0.005
      shows.visible = pocket.visible
      ink.visible = a > 0.01 && !solid
      ;(inkGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
      tongue.rotation.x = a
      const tk = Math.max(0, Math.min(1, m.tongue))
      tongue.scale.set(0.14 * g.mw * (0.7 + 0.3 * m.wide), 0.04 * tk + 1e-4, 0.09)
      tongue.visible = tk > 0 && a > 0.02
      toothMat.map = squareTeeth
      upper.visible = a > 0.02
      lower.visible = a > 0.02
      const place = (o: THREE.Object3D, at: THREE.Vector3) => {
        v.copy(at)
        shape(g, v, m)
        o.position.copy(v)
      }
      fangs.forEach((f, i) => {
        const s = Math.max(0, m.fang[i])
        place(f, f.userData.at)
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
  // (a smirk lifts one corner; the other only settles a little)
  const sk = s * m.skew
  const ex = (m.smile - 0.6) * (1 - m.line) + (sk > 0 ? 0.8 * sk : 0.12 * sk) - 0.25 * m.line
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


/** Manga teeth: one clean white band, no gums, with only a few short
 *  ink ticks for the gaps toward each end (the middle left blank, as a
 *  manga panel would) and a hairline along the biting edge. */
function mangaTeeth() {
  const W = 1024
  const H = 128
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const sh = g.createLinearGradient(0, 0, 0, H)
  sh.addColorStop(0, '#efe9e0')
  sh.addColorStop(0.3, '#fffdf9')
  sh.addColorStop(1, '#ffffff')
  g.fillStyle = sh
  g.fillRect(0, 0, W, H)
  g.strokeStyle = '#2b1c18'
  g.lineCap = 'round'
  // (ticks: from the biting edge up, tapering)
  for (const u of [0.13, 0.22, 0.31, 0.69, 0.78, 0.87]) {
    const len = u < 0.5 ? 0.5 + u : 1.5 - u
    const x = u * W
    for (let i = 0; i < 6; i++) {
      const t0 = i / 6
      const t1 = (i + 1) / 6
      g.lineWidth = 5 * (1 - t0 * 0.8)
      g.beginPath()
      g.moveTo(x, H - 4 - t0 * H * 0.75 * len)
      g.lineTo(x, H - 4 - t1 * H * 0.75 * len)
      g.stroke()
    }
  }
  g.lineWidth = 2.5
  g.strokeStyle = 'rgba(43,28,24,0.75)'
  g.beginPath()
  g.moveTo(0, H - 2)
  g.lineTo(W, H - 2)
  g.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** The tongue: pink, deeper toward its edges, a soft shine on top and the
 *  groove down its middle. (On the sphere it's drawn on, x = 0 front to
 *  back over the top runs down u = 0.25 and u = 0.75.) */
function tongueTexture() {
  const W = 512
  const H = 256
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const base = g.createLinearGradient(0, 0, 0, H)
  base.addColorStop(0, '#f59aa6')
  base.addColorStop(0.45, '#e5788a')
  base.addColorStop(1, '#b84a5e')
  g.fillStyle = base
  g.fillRect(0, 0, W, H)
  for (const x of [0.25, 0.75]) {
    const gr = g.createLinearGradient(x * W - 14, 0, x * W + 14, 0)
    gr.addColorStop(0, 'rgba(160,50,70,0)')
    gr.addColorStop(0.5, 'rgba(160,50,70,0.4)')
    gr.addColorStop(1, 'rgba(160,50,70,0)')
    g.fillStyle = gr
    g.fillRect(x * W - 14, H * 0.12, 28, H * 0.3)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
