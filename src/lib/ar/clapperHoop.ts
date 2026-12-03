import * as THREE from 'three'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const HOLE_T = 0.87, HOLE_U = -0.12, HOLE_RT = 0.036, HOLE_RU = 0.19

export function createEarCurve(side: number) {
  const weighted = side > 0
  return new THREE.CatmullRomCurve3([
    V(side * 0.67, 0.43, -0.54), V(side * 0.91, 0.37, -0.68),
    V(side * 1.15, weighted ? 0.1 : 0.16, -0.79),
    V(side * 1.3, -0.28, weighted ? -0.77 : -0.72),
    V(side * 1.27, -0.65, -0.65), V(side * 1.17, weighted ? -0.96 : -0.9, weighted ? -0.54 : -0.47),
  ], false, 'centripetal')
}

/** Shared rest shape: a narrow supported root, folded cup and soft heavy lobe.
 * The slight twist and asymmetry suggest weight; this is a sculpt, not a solver. */
export function earSurface(curve: THREE.CatmullRomCurve3, u: number, t: number, side: number) {
  const center = curve.getPoint(t), tangent = curve.getTangent(t)
  const earSide = Math.sign(curve.points[0].x)
  const across = V(0, 0, 1).cross(tangent).normalize()
  const twist = earSide * (0.48 * THREE.MathUtils.smoothstep(t, 0.06, 0.46) - 0.31 * THREE.MathUtils.smoothstep(t, 0.65, 1))
  across.applyAxisAngle(tangent, twist)
  const face = tangent.clone().cross(across).normalize()
  const tip = THREE.MathUtils.clamp((t - 0.67) / 0.33, 0, 1)
  const taper = Math.sqrt(Math.max(0.0001, 1 - tip * tip))
  const width = (0.085 + 0.31 * THREE.MathUtils.smoothstep(t, 0.04, 0.49)) * taper
  const thickness = (0.045 + 0.09 * THREE.MathUtils.smoothstep(t, 0.08, 0.5)) * taper + 0.007
  const front = side * Math.sqrt(Math.max(0, 1 - u * u))
  const cup = Math.max(0, front) ** 3 * (0.025 + 0.04 * Math.sin(Math.PI * t))
  const rootFold = 0.023 * Math.exp(-(((t - 0.25) / 0.13) ** 2)) * Math.cos(u * Math.PI) * Math.sqrt(Math.max(0, 1 - u * u))
  const edgeCurl = 0.035 * Math.abs(u) ** 3 * Math.sin(Math.PI * t)
  const depth = front * thickness - cup + rootFold + edgeCurl
  const position = center.clone().addScaledVector(across, u * width * (1 + 0.07 * u * Math.sin(Math.PI * t))).addScaledVector(face, depth)
  const lining = THREE.MathUtils.smoothstep(front, 0.55, 0.9)
    * THREE.MathUtils.smoothstep(t, 0.06, 0.18) * (1 - THREE.MathUtils.smoothstep(t, 0.88, 0.99))
  return { position, face, lining }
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
    const { position, lining } = earSurface(curve, u, t, side), color = outer.clone().lerp(inner, lining)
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
