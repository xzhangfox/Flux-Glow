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

export interface MouthParts {
  root: THREE.Group
  /** The drawn line of the upper lip. */
  lines: THREE.Mesh[]
  /** Moves the meshes for pose `m` (and their rest, at open 0). */
  pose(m: MouthPose): void
}

/** Rigs the head and the mouth's own mesh (see shiba.ts mouthPatch) for
 *  geometry `g`: the mouth's mesh parts along the lip, and everything under
 *  it rides on the jaw, fading out past the corners and down the neck. */
export function mouthRig(g: MouthGeom, anchors: MouthAnchors, head: THREE.Mesh, patch: THREE.Mesh, curve: P[], noseY: number): MouthParts {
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

  // The lower jaw, open: at rest the lip is a little shelf over a chin set
  // well back, which hanging open looked like a bill from the side. So as
  // it opens the lip tucks in under the upper one and the skin below runs
  // from it to the chin in one round curve. Per moving vertex: how far its
  // depth shifts, a hair's tuck that keeps the shut lower lip behind the
  // upper's line, and how much of its shading turns with it.
  const CHIN = 0.17
  // (the lip's and the chin's depth across the mouth, smoothed)
  const BINS = 12
  const depthAt = (dn: number) => {
    const r = rest[1]
    const z = Array.from({ length: BINS + 1 }, (_, b) => {
      const x = (b / BINS) * g.cx * 0.98
      let best = Infinity
      let bz = 0
      for (let i = 0; i < anchors.below.length; i++) {
        if (anchors.below[i] < 0.5 || Math.abs(r[i * 3]) >= g.cx) continue
        const d = (Math.abs(r[i * 3]) - x) ** 2 + (slitY(g, Math.abs(r[i * 3])) - r[i * 3 + 1] - dn) ** 2
        if (d < best) {
          best = d
          bz = r[i * 3 + 2]
        }
      }
      return bz
    })
    for (let n = 0; n < 3; n++) {
      const was = z.slice()
      for (let b = 0; b <= BINS; b++) z[b] = (was[Math.abs(b - 1)] + 2 * was[b] + was[Math.min(BINS, b + 1)]) / 4
    }
    return (x: number) => {
      const q = Math.min(BINS - 1e-3, (x / (g.cx * 0.98)) * BINS)
      const b = Math.floor(q)
      return z[b] + (z[b + 1] - z[b]) * (q - b)
    }
  }
  // (the lip sweeps back to the corners in one even curve: at rest it turns
  // the corner of the muzzle sharply, which showed as a kink)
  const lipAt = depthAt(0.01)
  const lipZ = (x: number) => lipAt(0) + (lipAt(g.cx) - lipAt(0)) * (x / g.cx) ** 2
  const chinZ = depthAt(CHIN)
  // (a flat-faced head has no muzzle to tuck it under)
  const tuck = Math.min(0.08, Math.max(0, 0.35 * (lipZ(0) - lipZ(g.cx))))
  const roundJaw = rest.map((r, k) =>
    Array.from(active[k], (i) => {
      const x = Math.abs(r[i * 3])
      const dn = slitY(g, x) - r[i * 3 + 1]
      if (x > g.cx || dn > CHIN || dn < -0.02 || (k === 1 && anchors.below[i] < 0.5) || r[i * 3 + 2] < chinZ(x) - 0.1) return null
      const u = Math.max(0, dn) / CHIN
      const lip = lipZ(x) - tuck * Math.exp(-1.5 * (x / g.cx) ** 2)
      const side = 1 - ss(x, g.cx * 0.8, g.cx) * Math.min(1, u * 5)
      return [(lip + (Math.min(chinZ(x), lip) - lip) * u ** 2 - r[i * 3 + 2]) * side, 0.014 * Math.exp(-((u / 0.2) ** 2)) * side, side * (1 - u ** 4)] as const
    }),
  )

  // The inside of the mouth: a shallow hollow hung between the lips' two
  // edges, so whatever the lips do it fills the opening exactly, painted
  // one flat warm colour as an anime mouth is. Being shallow it stays
  // within the face from every side.
  const root = new THREE.Group()
  const C = anchors.lipU.length
  const K = 8
  const pocketGeo = new THREE.BufferGeometry()
  const pocketPos = new Float32Array(C * (K + 1) * 3)
  const pocketCol = new Float32Array(C * (K + 1) * 3)
  const pIdx: number[] = []
  const topC = new THREE.Color('#8a2839')
  const lowC = new THREE.Color('#a63a4a')
  const depthK = (c: number, k: number) => Math.sin((Math.PI * k) / K) * Math.sin((Math.PI * c) / (C - 1)) ** 0.7
  for (let c = 0; c < C; c++)
    for (let k = 0; k <= K; k++) {
      const col = topC.clone().lerp(lowC, k / K)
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
  // Drawn first, it marks its outline in the stencil (1), where no stray
  // bit of the head's own shell may show, and its depth, so the far side's
  // lips don't show through it; the near lips, their own mesh, still draw
  // over it. Then, painted, it marks just what shows between the lips (2),
  // and the tongue and teeth are laid over that in turn, never outside it.
  const hollow = new THREE.Mesh(pocketGeo, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }))
  hollow.renderOrder = -1
  const pocket = new THREE.Mesh(pocketGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide, depthWrite: false, stencilWrite: true, stencilRef: 2, stencilZPass: THREE.ReplaceStencilOp }))
  pocket.renderOrder = 1
  const headMat = (head.material as THREE.Material).clone()
  headMat.stencilWrite = true
  headMat.stencilRef = 1
  headMat.stencilFunc = THREE.NotEqualStencilFunc
  headMat.stencilZPass = THREE.KeepStencilOp
  head.material = headMat
  hollow.frustumCulled = pocket.frustumCulled = false
  root.add(hollow, pocket)

  // ---- The lips' lines ----
  // Fine round cords laid along the lips, so they're one width from every
  // side (a drawing laid on from the front smeared down the pads' sides).
  const SIDES = 6
  const cord = (n: number) => {
    const pos = new Float32Array(n * SIDES * 3)
    const idx: number[] = []
    for (let i = 1; i < n; i++)
      for (let s = 0; s < SIDES; s++) {
        const a = (i - 1) * SIDES + s
        const b = (i - 1) * SIDES + ((s + 1) % SIDES)
        idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES)
      }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setIndex(idx)
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#27170f', side: THREE.DoubleSide }))
    mesh.frustumCulled = false
    mesh.renderOrder = 1
    root.add(mesh)
    const pts = Array.from({ length: n }, () => new THREE.Vector3())
    const dirV = new THREE.Vector3()
    const e1 = new THREE.Vector3()
    const e2 = new THREE.Vector3()
    /** Lays the cord along `pts`, `r(i)` thick. */
    const lay = (r: (i: number) => number) => {
      for (let i = 0; i < n; i++) {
        dirV.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize()
        e1.set(0, 0, 1).addScaledVector(dirV, -dirV.z)
        if (e1.lengthSq() < 0.02) e1.set(0, 1, 0).addScaledVector(dirV, -dirV.y)
        e1.normalize()
        e2.crossVectors(dirV, e1)
        const w = r(i)
        for (let s = 0; s < SIDES; s++) {
          const q = (2 * Math.PI * s) / SIDES
          const c = Math.cos(q) * w
          const d = Math.sin(q) * w
          const o = (i * SIDES + s) * 3
          pos[o] = pts[i].x + e1.x * c + e2.x * d
          pos[o + 1] = pts[i].y + e1.y * c + e2.y * d
          pos[o + 2] = pts[i].z + e1.z * c + e2.z * d
        }
      }
      ;(geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
    }
    return { mesh, pts, lay }
  }
  // The upper line's points, each tied to the triangle of the mouth's mesh
  // it lies on, so it rides along with the skin.
  const P0 = rest[1]
  const tri = anchors.patch.index
  const tie = (x: number, y: number) => {
    let best = { v: [0, 0, 0], w: [1, 0, 0], d: Infinity }
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]]
      const ax = P0[a * 3], ay = P0[a * 3 + 1], bx = P0[b * 3], by = P0[b * 3 + 1], cx = P0[c * 3], cy = P0[c * 3 + 1]
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (Math.abs(area) < 1e-10) continue
      const wb = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area
      const wc = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area
      const out = Math.max(0, -wb, -wc, wb + wc - 1)
      // (between the corners, only ever the upper lip's side)
      if (Math.abs(x) < g.cx && Math.max(anchors.below[a], anchors.below[b], anchors.below[c]) > 0.5) continue
      if (out < best.d) best = { v: [a, b, c], w: [1 - wb - wc, wb, wc], d: out }
      if (out === 0) break
    }
    return best
  }
  // (between the corners, the upper lip's own edge)
  const onLip = (x: number) => {
    const E = anchors.lipU
    let c = 1
    while (c < C - 1 && P0[E[c] * 3] < x) c++
    const x0 = P0[E[c - 1] * 3]
    const t = Math.min(1, Math.max(0, (x - x0) / Math.max(1e-6, P0[E[c] * 3] - x0)))
    return { v: [E[c - 1], E[c], E[c]], w: [1 - t, t, 0], d: 0 }
  }
  // (evenly spaced, or the cord would bunch up at the curve's knots)
  const along = (pts: P[], n: number): P[] =>
    new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))).getSpacedPoints(n - 1).map((p) => [p.x, p.y])
  const upperPts = along(curve, 56)
  const far = upperPts.reduce((f, p, i) => (Math.abs(p[0]) <= g.cx ? i : f), 0)
  const upperHalf = [-1, 1].map((sd) => ({ cord: cord(upperPts.length), ties: upperPts.map(([x, y], i) => (i <= far ? onLip(sd * x) : tie(sd * x, y))) }))
  const philPts = along([[0, noseY], [0, curve[0][1] - 0.006]], 12)
  const phil = { cord: cord(philPts.length), ties: philPts.map(([x, y]) => tie(x, y + 0.004)) }
  const lowerLine = cord(C)
  const ride = (c: ReturnType<typeof cord>, ties: ReturnType<typeof tie>[], P: Float32Array) => {
    c.pts.forEach((p, i) => {
      const { v: q, w } = ties[i]
      p.set(0, 0, 0)
      for (let j = 0; j < 3; j++) {
        p.x += w[j] * P[q[j] * 3]
        p.y += w[j] * P[q[j] * 3 + 1]
        p.z += w[j] * P[q[j] * 3 + 2]
      }
    })
    // (eased, so the mesh's own facets don't show as steps in it)
    for (let k = 0; k < 4; k++)
      for (let i = 1; i < c.pts.length - 1; i++) c.pts[i].multiplyScalar(2).add(c.pts[i - 1]).add(c.pts[i + 1]).multiplyScalar(0.25)
  }
  const fangMat = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.35 })
  // ---- Inside, built as a mouth is ----
  // Teeth grow from gums: the upper row fixed in the skull, the lower row,
  // the tongue lying on the floor of the mouth behind it, all on the jaw
  // and swinging down with it. So the lips part over teeth that stay where
  // they are; the lower teeth sit just behind the upper (an overbite) and
  // meet them when the jaw shuts. They draw only where the mouth's inside
  // shows between the lips (the stencil), hidden behind the lips by depth.
  const inside = (mat: THREE.Material) => {
    mat.depthTest = mat.depthWrite = false
    mat.stencilWrite = true
    mat.stencilRef = 2
    mat.stencilFunc = THREE.EqualStencilFunc
    mat.stencilZPass = THREE.KeepStencilOp
    return mat
  }
  const toothMat = inside(new THREE.MeshBasicMaterial({ color: '#fffdf8', toneMapped: false, side: THREE.DoubleSide }))
  const tongueMat = inside(new THREE.MeshBasicMaterial({ color: '#ff929c', toneMapped: false }))
  // The lip's edge at rest, corner to corner.
  const restLipU = Array.from(anchors.lipU, (i) => new THREE.Vector3(rest[1][i * 3], rest[1][i * 3 + 1], rest[1][i * 3 + 2]))
  const mid0 = restLipU[C >> 1]
  let bite = Infinity
  restLipU.forEach((p, c) => {
    if (Math.sin((Math.PI * c) / (C - 1)) > 0.6) bite = Math.min(bite, p.y)
  })
  bite -= 0.006
  // The dental arch: a curve behind the lip (its front a lip's thickness in),
  // sweeping back toward the corners.
  const W = g.cx * 0.84
  const zc = mid0.z - 0.034
  const archZ = (x: number) => zc - 0.55 * (x * x) / W
  // Each row is one smooth white band, as an anime mouth draws its teeth:
  // rounded off toward the corners, no tooth picked out from the next.
  const row = (up: boolean) => {
    const N = 40
    const half = W * (up ? 0.9 : 0.98)
    const pos: number[] = []
    const idx: number[] = []
    for (let i = 0; i <= N; i++) {
      const t = (2 * i) / N - 1
      const r = Math.max(0, 1 - Math.abs(t) ** 5) ** 0.5
      const z = archZ(t * half) - (up ? 0.02 : 0)
      if (up) pos.push(t * half, bite - 0.16, z, t * half, bite - 0.16 + 0.104 * r, z)
      else pos.push(t * half, bite + 0.1 - 0.145 * r, z, t * half, bite + 0.1, z)
      if (i) idx.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setIndex(idx)
    return geo
  }
  const upperJaw = new THREE.Group()
  const upperTeeth = new THREE.Mesh(row(false), toothMat)
  upperJaw.add(upperTeeth)
  // (the jaw: pivoting on the hinge)
  const lowerJaw = new THREE.Group()
  lowerJaw.position.copy(hinge)
  const onJaw = new THREE.Group()
  onJaw.position.copy(hinge).negate()
  lowerJaw.add(onJaw)
  const lowerTeeth = new THREE.Mesh(row(true), toothMat)
  // The tongue: broad and flat on the floor of the mouth, its rounded tip
  // just behind the lower teeth, a groove down its middle.
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), tongueMat)
  tongue.scale.set(W * 0.86, 0.075, 0.2)
  tongue.position.set(0, bite - 0.035, zc - 0.24)
  onJaw.add(lowerTeeth, tongue)
  // (laid one over the next)
  ;[tongue, lowerTeeth, upperTeeth].forEach((o, i) => {
    o.renderOrder = 2 + i
    o.frustumCulled = false
  })
  root.add(upperJaw, lowerJaw)
  // (the jaw's bones turn as far as the lower lip's middle does, which the
  // rig eases off from the full angle)
  const jawW = jaw[1][anchors.lipL[C >> 1]] || 1
  const fangs = [-1, 1].map((s) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 16), fangMat)
    f.rotation.x = Math.PI
    const x = s * 0.19 * g.mw
    f.userData = { on: onLip(x) }
    root.add(f)
    return f
  })
  const U = new THREE.Vector3()
  const L = new THREE.Vector3()

  const v = new THREE.Vector3()
  const axis = new THREE.Vector3(1, 0, 0)
  const yCorner = slitY(g, g.cx)
  const yLow = slitY(g, 0.16 * g.mw) - 0.01
  const yTop = slitY(g, g.cx) + 0.012
  const rotAbout = (p: THREE.Vector3, a: number) => p.sub(hinge).applyAxisAngle(axis, a).add(hinge)
  // The jaw drops more than it swings: turned wholly about a hinge at the
  // mouth's height the lower lip fell much further than the recessed chin
  // under it, which tipped the chin level and out of sight (a hole under
  // the open mouth). A real jaw's hinge is far up by the ear, so the chin
  // slides down and back and still faces forward.
  const RS = 0.35
  const TD = 0.46
  const jawMove = (p: THREE.Vector3, t: number) => {
    rotAbout(p, t * RS)
    p.y -= TD * t
    return p
  }

  return {
    root,
    lines: [phil.cord.mesh, ...upperHalf.map((h) => h.cord.mesh)],
    pose(m) {
      // (solid: never quite shut, so the parting shows as a dark line)
      const a = 0.22 * (1 + 0.1 * m.box * (1 - m.clench)) * Math.max(MOUTH_STYLE.v === 'solid' ? 0.06 : MOUTH_STYLE.v === 'hybrid' ? 0.035 : 0, Math.min(1, m.open))
      const uLip = Math.min(1, m.open * 3)
      const openK = Math.min(1, a / 0.14)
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
                // (the lower lip's edge pulled from the ω to one round curve,
                // and the lip under it with it, less and less further down:
                // never so steeply that a row overtakes the one below it,
                // which folded the lip into a loose flap)
                const u = yCorner + (yLow - yCorner) * (1 - (ax / g.cx) ** (2 + 8 * m.box))
                void near
                const d0 = uLip * Math.min(0, u - ly)
                const R = Math.min(3.6 * -d0 + 0.05, Math.max(0.16, 2.2 * -d0))
                const f = Math.max(0, 1 - Math.max(0, ly - r[i * 3 + 1]) / R)
                v.y += d0 * f
                v.x += 0.12 * m.box * uLip * r[i * 3] * f
              }
            } else if (m.box > 0) v.y += m.box * (yTop - ly) * Math.exp(-(((ly - r[i * 3 + 1]) / 0.05) ** 2))
          }
          if (w[i] > 0) {
            const y0 = v.y
            jawMove(v, a * w[i])
            // (from the side: the lower lip tucks in under the upper, and
            // the chin below it gives only half as far as the lip drops, so
            // the jaw stays one short round shape instead of a thin bill
            // over a dewlap)
            v.y += (y0 - v.y) * 0.5 * ss((g.y0 + slitY(g, Math.abs(r[i * 3]))) / 2 - r[i * 3 + 1], 0.05, 0.3)
            // (rounded, as a chatting anime mouth: the lower lip drops in
            // the middle and hardly at all by the corners, so the opening
            // is a soft U instead of a box with straight sides)
            if (k === 0 || anchors.below[i] > 0) {
              const ax = Math.abs(r[i * 3])
              const ly = slitY(g, Math.min(ax, g.cx))
              const near = Math.exp(-(((ly - r[i * 3 + 1]) / 0.09) ** 2))
              const t = Math.min(1, ax / g.cx)
              v.y += (y0 - v.y) * Math.max(Math.min(1, m.round * 1.3) * (1 - m.box) * t ** 2.4, ss(t, 0.6, 1)) * near * (1 - ss(ax, g.cx, g.cx + 0.12))
            }
          }
          const rj = roundJaw[k][j]
          if (rj) {
            v.z += rj[0] * openK
            if (k === 1) v.z -= rj[1]
          }
          out[i * 3] = v.x
          out[i * 3 + 1] = v.y
          out[i * 3 + 2] = v.z
          if (N && rn) {
            if (w[i] > 0) {
              // (the normal turned with the jaw: about x)
              const c = Math.cos(a * w[i] * RS)
              const sn = Math.sin(a * w[i] * RS)
              const ny = rn[i * 3 + 1]
              const nz = rn[i * 3 + 2]
              N[i * 3] = rn[i * 3]
              N[i * 3 + 1] = ny * c - nz * sn
              N[i * 3 + 2] = ny * sn + nz * c
              // (shaded as the round jaw it has become)
              if (rj) {
                const e = rj[2] * openK
                v.set(N[i * 3] * (1 - e) + 1.6 * r[i * 3] * e, N[i * 3 + 1] * (1 - e) - 0.35 * e, N[i * 3 + 2] * (1 - e) + 0.9 * e).normalize()
                v.toArray(N, i * 3)
              }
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
      // The hollow, teeth and tongue, hung off the lips as they now are.
      const P = patch.geometry.getAttribute('position').array as Float32Array
      for (let c = 0; c < C; c++) {
        U.fromArray(P, anchors.lipU[c] * 3)
        L.fromArray(P, anchors.lipL[c] * 3)
        // (only ever as deep as the opening is tall)
        const D = Math.min(0.07, 0.6 * U.distanceTo(L))
        for (let k = 0; k <= K; k++) {
          v.copy(U).lerp(L, k / K)
          v.z -= D * depthK(c, k)
          v.toArray(pocketPos, (c * (K + 1) + k) * 3)
        }
        lowerLine.pts[c].copy(L)
        // (a little proud of the skin, which swells past it below)
        v.set(1.6 * L.x, 0.15, 0.9).normalize()
        lowerLine.pts[c].addScaledVector(v, 0.007 * Math.sin((Math.PI * c) / (C - 1)) ** 0.5)
      }
      ;(pocketGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
      pocket.visible = hollow.visible = a > 0.005
      // The lines. (The smile's curls draw in as the corners turn down: a
      // crying or cross mouth that kept them still smiled.)
      const R = 0.0105
      ride(phil.cord, phil.ties, P)
      phil.cord.lay(() => R)
      const N = upperPts.length
      const end = N - 1 - (N - 1 - far) * 0.7 * Math.min(1, Math.max(0, 0.15 - m.smile) * 1.6)
      upperHalf.forEach((h) => {
        ride(h.cord, h.ties, P)
        h.cord.lay((i) => R * Math.sqrt(Math.min(1, Math.max(0, (end - i) / 12 + 0.06))) * (i > end ? 0 : 1))
      })
      lowerLine.mesh.visible = a > 0.012
      lowerLine.lay((c) => 0.0055 * Math.min(1, a * 30) * Math.sin((Math.PI * c) / (C - 1)) ** 0.3)
      // (clenched, the teeth stay together while the lips draw back off them)
      const ta = a * jawW * (1 - 0.9 * m.clench)
      lowerJaw.rotation.x = ta * RS
      // (and the tongue drawn down off them, not pressed between)
      tongue.position.y = bite - 0.035 - 0.05 * m.clench
      lowerJaw.position.y = hinge.y - TD * ta
      upperJaw.visible = lowerJaw.visible = a > 0.02
      // (the rows the pose bares: none while talking, anime style. Part-way
      // between looks they slide out from behind the lips, upper row first)
      const up = Math.min(1, Math.max(0, m.teeth))
      const low = Math.min(1, Math.max(0, m.teeth - 1))
      upperTeeth.visible = up > 0.02
      lowerTeeth.visible = low > 0.02
      upperTeeth.position.y = 0.11 * (1 - up) + 0.022 * m.clench
      lowerTeeth.position.y = -0.11 * (1 - low) + 0.022 * m.clench
      fangs.forEach((f, i) => {
        const s = Math.max(0, m.fang[i])
        const { v: q, w } = f.userData.on as ReturnType<typeof onLip>
        f.position.set(0, 0, 0)
        for (let j = 0; j < 2; j++) f.position.add(v.fromArray(P, q[j] * 3).multiplyScalar(w[j]))
        f.position.y -= 0.026 * s
        f.position.z += 0.002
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
  // (wide and soft, so an open mouth lowers the whole round chin a little
  // instead of pulling a narrow snout down out of it)
  const side = 1 - ss(ax, g.cx * 0.8, g.cx + 0.5)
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
