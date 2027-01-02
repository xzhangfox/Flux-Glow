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
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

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
  const pocket = new THREE.Mesh(pocketGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }))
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
  const fangMat = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.35 })
  // ---- Inside, built as a mouth is ----
  // Teeth grow from gums: the upper row fixed in the skull, the lower row,
  // the tongue lying on the floor of the mouth behind it, all on the jaw
  // and swinging down with it. So the lips part over teeth that stay where
  // they are; the lower teeth sit just behind the upper (an overbite) and
  // meet them when the jaw shuts. They draw only where the mouth's inside
  // shows between the lips (the stencil), hidden behind the lips by depth.
  const inside = (mat: THREE.Material) => {
    mat.stencilWrite = true
    mat.stencilRef = 2
    mat.stencilFunc = THREE.EqualStencilFunc
    mat.stencilZPass = THREE.KeepStencilOp
    return mat
  }
  const toothMat = inside(new THREE.MeshStandardMaterial({ color: '#fbf5e9', roughness: 0.3 }))
  const gumMat = inside(new THREE.MeshStandardMaterial({ color: '#4a1520', roughness: 0.55 }))
  const tongueMat = inside(new THREE.MeshStandardMaterial({ map: tongueTexture(), roughness: 0.45 }))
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
  const archDz = (x: number) => (-1.1 * x) / W
  // A crown: an ellipsoid flattened to a biting edge (incisor) or drawn to
  // a point (canine); `up` for the lower row.
  const crown = (w: number, h: number, d: number, pointed: boolean, up: boolean) => {
    const geo = new THREE.SphereGeometry(0.5, 16, 12)
    const p = geo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i)
      let y = p.getY(i)
      let z = p.getZ(i)
      if (pointed && y < 0) {
        const k = 1 + y * 1.5
        x *= k
        z *= k
      } else if (!pointed) y = Math.max(y, -0.38)
      // (a little curve to the front face, as teeth have)
      z += 0.15 * (x * x)
      p.setXYZ(i, x * w, (up ? -y : y) * h * 2, z * d)
    }
    geo.computeVertexNormals()
    return geo
  }
  const row = (up: boolean) => {
    const parts: THREE.BufferGeometry[] = []
    const scale = up ? 0.9 : 1
    const iw = (0.6 * W * scale) / 2
    const place = (x: number, w: number, h: number, pointed: boolean) => {
      const geo = crown(w, h, 0.026, pointed, up)
      const m = new THREE.Matrix4().makeRotationY(-Math.atan(archDz(x)))
      // (upper crowns hang down to the bite; lower ones stand up behind
      // them, overlapping a little, as a real bite does, so that their edges
      // clear the lower lip once it drops)
      const y = up ? bite + 0.04 - h : bite - 0.012 + h
      m.setPosition(x, y, archZ(x) - (up ? 0.02 : 0))
      parts.push(geo.applyMatrix4(m))
    }
    for (const sgn of [-1, 1])
      for (let i = 0; i < 2; i++) place(sgn * (i + 0.5) * iw, iw * 0.93, (up ? 0.05 : 0.064) * (1 - 0.08 * i), false)
    for (const sgn of [-1, 1]) place(sgn * (2 * iw + 0.11 * W), 0.2 * W, up ? 0.066 : 0.084, true)
    const geo = mergeGeometries(parts)!
    parts.forEach((q) => q.dispose())
    return geo
  }
  const gum = (y: number, back: number) => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 16; i++) {
      const x = -1.08 * W + (2.16 * W * i) / 16
      pts.push(new THREE.Vector3(x, y, archZ(x) - back))
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.03, 10, false)
  }
  const upperJaw = new THREE.Group()
  const upperTeeth = new THREE.Mesh(row(false), toothMat)
  const upperGum = new THREE.Mesh(gum(bite + 0.115, 0.012), gumMat)
  upperJaw.add(upperGum, upperTeeth)
  // (the jaw: pivoting on the hinge)
  const lowerJaw = new THREE.Group()
  lowerJaw.position.copy(hinge)
  const onJaw = new THREE.Group()
  onJaw.position.copy(hinge).negate()
  lowerJaw.add(onJaw)
  const lowerTeeth = new THREE.Mesh(row(true), toothMat)
  const lowerGum = new THREE.Mesh(gum(bite - 0.115, 0.034), gumMat)
  // The tongue: broad and flat on the floor of the mouth, its rounded tip
  // just behind the lower teeth, a groove down its middle.
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), tongueMat)
  tongue.scale.set(W * 0.82, 0.045, 0.2)
  tongue.position.set(0, bite - 0.035, zc - 0.24)
  onJaw.add(lowerGum, lowerTeeth, tongue)
  for (const o of [upperTeeth, upperGum, lowerTeeth, lowerGum, tongue]) {
    o.renderOrder = 2
    o.frustumCulled = false
  }
  root.add(upperJaw, lowerJaw)
  // (the jaw's bones turn as far as the lower lip's middle does, which the
  // rig eases off from the full angle)
  const jawW = jaw[1][anchors.lipL[C >> 1]] || 1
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
                // (the lower lip's edge pulled from the ω to one round curve,
                // and the lip under it with it, less and less further down:
                // never so steeply that a row overtakes the one below it,
                // which folded the lip into a loose flap)
                const u = yCorner + (yLow - yCorner) * (1 - (ax / g.cx) ** (2 + 8 * m.box))
                void near
                const d0 = uLip * Math.min(0, u - ly)
                const R = 2.2 * -d0 + 0.05
                const f = Math.max(0, 1 - Math.max(0, ly - r[i * 3 + 1]) / R)
                v.y += d0 * f
                v.x += 0.12 * m.box * uLip * r[i * 3] * f
              }
            } else if (m.box > 0) v.y += m.box * (yTop - ly) * Math.exp(-(((ly - r[i * 3 + 1]) / 0.05) ** 2))
          }
          if (w[i] > 0) {
            const y0 = v.y
            jawMove(v, a * w[i])
            // (rounded, as a chatting anime mouth: the lower lip drops in
            // the middle and hardly at all by the corners, so the opening
            // is a soft U instead of a box with straight sides)
            if (k === 1 && m.round > 0 && anchors.below[i] > 0.5) {
              const ax = Math.abs(r[i * 3])
              const ly = slitY(g, Math.min(ax, g.cx))
              const near = Math.exp(-(((ly - r[i * 3 + 1]) / 0.09) ** 2))
              const t = Math.min(1, ax / g.cx)
              v.y += (y0 - v.y) * Math.min(1, m.round * 1.3) * (1 - m.box) * t ** 2.4 * near
            }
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
      // (straight back, so seen from the front the inside stays within the
      // lips; tipped down with the jaw it would show below the lower lip)
      dir.set(0, 0, -1)
      const D = 0.2 + 0.1 * a
      for (let c = 0; c < C; c++) {
        U.fromArray(P, anchors.lipU[c] * 3)
        L.fromArray(P, anchors.lipL[c] * 3)
        for (let k = 0; k <= K; k++) {
          // (the floor half turned up with the jaw, as the floor of a real
          // mouth lies above the chin: swept straight back it ran out under
          // the chin's skin, which an open jaw tips nearly level, and showed
          // below the lower lip)
          dir.set(0, 0, -1).applyAxisAngle(axis, 1.5 * a * (k / K) ** 2)
          v.copy(U).lerp(L, k / K).addScaledVector(dir, D * depthK(c, k))
          v.toArray(pocketPos, (c * (K + 1) + k) * 3)
        }
        across.copy(L).sub(U).normalize()
        down.set(0, -1, 0).applyAxisAngle(axis, a * RS)
        // (the lower lip's line: from the edge down onto the lip, tapering
        // off at the corners)
        const lw = 0.017 * Math.min(1, Math.sin((Math.PI * c) / (C - 1)) * 2.2)
        v.copy(L).addScaledVector(dir, -0.002).addScaledVector(down, -0.002).toArray(inkPos, c * 6)
        v.addScaledVector(down, lw).toArray(inkPos, c * 6 + 3)
      }
      ;(pocketGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
      pocket.visible = a > 0.005
      shows.visible = pocket.visible
      ink.visible = a > 0.01 && !solid
      ;(inkGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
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
      upperTeeth.visible = upperGum.visible = up > 0.02
      lowerTeeth.visible = lowerGum.visible = low > 0.02
      upperTeeth.position.y = upperGum.position.y = 0.11 * (1 - up)
      lowerTeeth.position.y = lowerGum.position.y = -0.11 * (1 - low)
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
