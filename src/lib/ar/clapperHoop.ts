import * as THREE from 'three'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
// The hoop sits at the outer lower rim of the upright ear, so it can hang
// below its piercing without passing back through the middle of the pinna.
const HOLE_T = 0.33, HOLE_U = -0.75, HOLE_RT = 0.032, HOLE_RU = 0.11
export function createEarCurve(side: number) {
  return new THREE.CatmullRomCurve3([
    V(side * 0.59, 0.35, -0.4), V(side * 0.72, 0.64, -0.48),
    V(side * 0.86, 0.98, -0.53),
    V(side * 1.01, 1.32, -0.55),
    V(side * 1.14, 1.61, -0.51),
    V(side * 1.21, 1.82, -0.45),
  ], false, 'centripetal')
}

const innerContours = new WeakMap<THREE.CatmullRomCurve3, { x: number; y: number; dx: number; dy: number }>()

function innerContour(curve: THREE.CatmullRomCurve3) {
  let contour = innerContours.get(curve)
  if (!contour) {
    const root = curve.points[0], tip = curve.points[curve.points.length - 1]
    const side = Math.sign(root.x)
    const rootAcross = V(0, 0, 1).cross(curve.getTangentAt(0)).normalize().multiplyScalar(side)
    const x = root.x + rootAcross.x * 0.13, y = root.y + rootAcross.y * 0.13
    contour = { x, y, dx: tip.x - x, dy: tip.y - y }
    innerContours.set(curve, contour)
  }
  return contour
}

/** A tall costume-style ear: one soft point, deep concha, turned-in
 * opening and an asymmetric folded rim, rooted behind the cheek ruff. */
export function earSurface(curve: THREE.CatmullRomCurve3, u: number, t: number, side: number) {
  const center = curve.getPointAt(t), tangent = curve.getTangentAt(t)
  const earSide = Math.sign(curve.points[0].x)
  const across = V(0, 0, 1).cross(tangent).normalize()
  const twist = earSide * (0.12 * THREE.MathUtils.smoothstep(t, 0.02, 0.25) + 0.22 * THREE.MathUtils.smoothstep(t, 0.3, 0.82))
  across.applyAxisAngle(tangent, twist)
  const face = tangent.clone().cross(across).normalize()
  const envelope = Math.max(0, Math.sin(Math.PI * t))
  const width = 0.002 + (0.13 * (1 - t) + 0.59 * envelope ** 0.9) * (1 - 0.1 * t)
  const edge = THREE.MathUtils.smoothstep(t, 0.72, 1)
  const thickness = 0.004 + (0.055 + 0.15 * envelope ** 0.8) * (1 - 0.97 * edge)
  const front = side * Math.sqrt(Math.max(0, 1 - u * u))
  const cup = Math.max(0, front) ** 3 * (0.035 + 0.115 * envelope) * (1 - edge)
  const rootFold = 0.014 * Math.exp(-(((t - 0.25) / 0.13) ** 2)) * Math.cos(u * Math.PI) * Math.sqrt(Math.max(0, 1 - u * u))
  const edgeCurl = 0.065 * Math.abs(u) ** 3 * Math.sin(Math.PI * t)
  const localU = u * earSide
  const rolledRim = (localU < 0 ? 0.12 : 0.07) * Math.exp(-(((Math.abs(u) - 0.78) / 0.13) ** 2)) * envelope * Math.max(0, front)
  const cartilage = 0.08 * Math.exp(-(((localU - 0.34) / 0.19) ** 2)) * envelope * Math.max(0, front) ** 2
  const depth = front * thickness - cup + rootFold + edgeCurl + rolledRim + cartilage
  // The folded inner margin follows a much straighter root-to-tip line;
  // the outer edge retains its generous rounded volume. Use ear-local u
  // for every asymmetry so the entire second ear is a true mirror.
  const contour = innerContour(curve)
  const denominator = earSide * (across.x * contour.dy - across.y * contour.dx)
  const targetWidth = Math.abs(denominator) > 1e-6
    ? -((center.x - contour.x) * contour.dy - (center.y - contour.y) * contour.dx) / denominator
    : width
  const fold = 0.78 * THREE.MathUtils.smoothstep(t, 0.06, 0.28)
  const innerWidth = THREE.MathUtils.lerp(width, THREE.MathUtils.clamp(targetWidth, 0.002, width), fold)
  const halfWidth = localU > 0 ? innerWidth : width + (width - innerWidth) * 0.16
  const position = center.clone().addScaledVector(across, u * halfWidth * (1 + 0.07 * localU * envelope)).addScaledVector(face, depth)
  const lining = THREE.MathUtils.smoothstep(front, 0.55, 0.9)
    * THREE.MathUtils.smoothstep(t, 0.06, 0.18) * (1 - THREE.MathUtils.smoothstep(t, 0.88, 0.99))
  const rim = Math.exp(-(((Math.abs(u) - 0.76) / 0.13) ** 2))
    * THREE.MathUtils.smoothstep(front, 0.15, 0.5) * Math.sin(Math.PI * t)
  return { position, face, lining, rim }
}

/** Soft collar volumes fuse each ear root into the upper cheek. */
export function earRootRuffSdf(x: number, y: number, z: number) {
  const ax = Math.abs(x)
  if (ax < 0.52 || ax > 1.14 || y < 0.12 || y > 0.88 || z < -0.68 || z > 0.08) return 1
  const ellipsoid = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) =>
    (Math.hypot((ax - cx) / rx, (y - cy) / ry, (z - cz) / rz) - 1) * Math.min(rx, ry, rz)
  const smoothMin = (a: number, b: number) => {
    const h = Math.max(0.055 - Math.abs(a - b), 0) / 0.055
    return Math.min(a, b) - h * h * 0.055 * 0.25
  }
  return smoothMin(smoothMin(ellipsoid(0.78, 0.35, -0.26, 0.16, 0.2, 0.17),
    ellipsoid(0.78, 0.53, -0.34, 0.14, 0.18, 0.14)), ellipsoid(0.84, 0.44, -0.43, 0.16, 0.18, 0.15))
}

/** A real front-to-back hole with a continuous inner wall, not a dark decal. */
export function piercedEarGeometry(curve: THREE.CatmullRomCurve3, outer: THREE.Color, inner: THREE.Color) {
  // Concentric loops connect the round piercing to the ear's boundary.
  // Every face stays local to the curved surface, with no long fan diagonals.
  const angles = Array.from({ length: 192 }, (_, i) => i / 192 * Math.PI * 2)
  for (const u of [-1, 1]) for (const t of [0, 1]) {
    angles.push((Math.atan2((t - HOLE_T) / HOLE_RT, (u - HOLE_U) / HOLE_RU) + Math.PI * 2) % (Math.PI * 2))
  }
  angles.sort((a, b) => a - b)
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const vertices = new Map<string, number>(), sides: number[][][] = []
  const rows = 40, count = angles.length
  const vertex = (u: number, t: number, side: number) => {
    const key = `${u.toFixed(8)},${t.toFixed(8)},${Math.abs(u) > 0.999999 ? 0 : side}`
    const previous = vertices.get(key)
    if (previous !== undefined) return previous
    const { position, lining, rim } = earSurface(curve, u, t, side)
    const color = outer.clone().lerp(inner, lining).lerp(new THREE.Color('#ecdbc3'), rim * 0.85)
    const index = positions.length / 3
    positions.push(position.x, position.y, position.z); colors.push(color.r, color.g, color.b)
    vertices.set(key, index)
    return index
  }
  for (const side of [-1, 1]) {
    const grid: number[][] = []
    for (let row = 0; row <= rows; row++) {
      const ring: number[] = []
      for (const angle of angles) {
        const du = Math.cos(angle) * HOLE_RU, dt = Math.sin(angle) * HOLE_RT
        const edgeU = Math.abs(du) < 1e-12 ? Infinity : ((du > 0 ? 1 : -1) - HOLE_U) / du
        const edgeT = Math.abs(dt) < 1e-12 ? Infinity : ((dt > 0 ? 1 : 0) - HOLE_T) / dt
        const radius = 1 + (Math.min(edgeU, edgeT) - 1) * row / rows
        ring.push(vertex(THREE.MathUtils.clamp(HOLE_U + du * radius, -1, 1), THREE.MathUtils.clamp(HOLE_T + dt * radius, 0, 1), side))
      }
      grid.push(ring)
    }
    for (let row = 0; row < rows; row++) for (let i = 0; i < count; i++) {
      const next = (i + 1) % count
      const a = grid[row][i], b = grid[row + 1][i], c = grid[row][next], d = grid[row + 1][next]
      if (side > 0) indices.push(a, c, b, c, d, b)
      else indices.push(a, b, c, c, b, d)
    }
    sides.push(grid)
  }
  // Stitch the inner tunnel and the root/tip edges into one closed shell.
  for (const row of [0, rows]) for (let i = 0; i < count; i++) {
    const next = (i + 1) % count, a = sides[0][row][i], b = sides[0][row][next]
    const c = sides[1][row][i], d = sides[1][row][next]
    if (row === 0) indices.push(a, c, b, b, c, d)
    else indices.push(a, b, c, b, d, c)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices); geometry.computeVertexNormals()
  return geometry
}

function clapperTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512; canvas.height = 128
  const g = canvas.getContext('2d')!
  g.fillStyle = '#efeee8'; g.fillRect(0, 0, 512, 128)
  g.fillStyle = '#17191c'
  for (let i = -1; i <= 8; i++) {
    const x = i * 64
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 32, 0)
    g.lineTo(x + 64, 128); g.lineTo(x + 32, 128); g.closePath(); g.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

/** A bevelled rectangular strip bent into a ring, upright through the lobe. */
export function addClapperHoop(sculpt: THREE.Group, curve: THREE.CatmullRomCurve3) {
  const radius = 0.215, radial = 0.018, width = 0.041, bevel = 0.004
  const section = [
    [-radial + bevel, -width], [radial - bevel, -width], [radial, -width + bevel],
    [radial, width - bevel], [radial - bevel, width], [-radial + bevel, width],
    [-radial, width - bevel], [-radial, -width + bevel],
  ]
  const positions: number[] = [], uvs: number[] = [], indices: number[] = []
  const steps = 128, stride = section.length + 1
  for (let i = 0; i <= steps; i++) {
    const a = i / steps * Math.PI * 2
    for (let j = 0; j < stride; j++) {
      const [dr, z] = section[j % section.length]
      positions.push(Math.sin(a) * (radius + dr), Math.cos(a) * (radius + dr), z)
      uvs.push(i / steps, z / (2 * width) + 0.5)
      if (i < steps && j < stride - 1) {
        const p = i * stride + j, q = p + stride
        indices.push(p, p + 1, q, p + 1, q + 1, q)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices); geometry.computeVertexNormals()
  const hoop = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: clapperTexture(), metalness: 0.55, roughness: 0.3 }))
  const front = earSurface(curve, HOLE_U, HOLE_T, 1), back = earSurface(curve, HOLE_U, HOLE_T, -1)
  const seat = front.position.clone().lerp(back.position, 0.5)
  const through = front.face, up = V(0, 1, 0).addScaledVector(through, -through.y).normalize()
  const axis = through.clone().cross(up).normalize()
  hoop.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(through, up, axis))
  hoop.position.copy(seat).addScaledVector(up, -radius)
  hoop.name = 'alien-ear-hoop'
  sculpt.add(hoop)
}
