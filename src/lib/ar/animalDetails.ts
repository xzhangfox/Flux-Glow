import * as THREE from 'three'
import { addClapperHoop, piercedEarGeometry, createEarCurve, earSurface } from './clapperHoop'
import { addEarFleece } from './earFleece'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const CAP = { x: -0.32, z: -0.46, rx: 0.35, rz: 0.29 }

/** Locks rooted under the hat belong inside it, not through its cloth. */
export function coveredByDirectorCap(x: number, y: number, z: number) {
  return y > 0.62 && ((x - CAP.x) / (CAP.rx + 0.06)) ** 2 + ((z - CAP.z) / (CAP.rz + 0.06)) ** 2 < 1
}

/** Accessories share the head's sculpt space and smooth matte finish. */
export function addAlienDetails(sculpt: THREE.Group, surface: (x: number, y: number) => THREE.Vector3, headTop: (x: number, z: number) => number) {
  const coat = new THREE.MeshPhysicalMaterial({ color: '#b99474', roughness: 0.62, sheen: 0.35, sheenColor: '#ffe6cc' })
  const earMaterial = coat.clone()
  earMaterial.color.set('white')
  earMaterial.vertexColors = true
  const main = new THREE.Color('#b99474'), inner = new THREE.Color('#79553f')
  // Tall, single-tip folded ears grow out of the pale upper-cheek ruff.
  for (const side of [-1, 1]) {
    const curve = createEarCurve(side)
    const positions: number[] = [], colors: number[] = [], indices: number[] = []
    const steps = 44, around = 32
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      for (let j = 0; j <= around; j++) {
        const a = j / around * Math.PI * 2
        const { position, lining, rim } = earSurface(curve, Math.cos(a), t, Math.sin(a) >= 0 ? 1 : -1)
        positions.push(position.x, position.y, position.z)
        const color = main.clone().lerp(inner, lining).lerp(new THREE.Color('#ecdbc3'), rim * 0.85)
        colors.push(color.r, color.g, color.b)
        if (i < steps && j < around) {
          const p = i * (around + 1) + j, q = p + around + 1
          indices.push(p, p + 1, q, p + 1, q + 1, q)
        }
      }
    }
    // Close the embedded root, then join matching front/back tip edges.
    for (let j = 1; j < around - 1; j++) {
      indices.push(0, j + 1, j)
    }
    const start = steps * (around + 1)
    for (let j = 0; j < around / 2; j++) {
      const a = start + j, b = a + 1, c = start + around - j, d = c - 1
      indices.push(a, b, c, b, d, c)
    }
    const g = side === 1 ? piercedEarGeometry(curve, main, inner) : new THREE.BufferGeometry()
    if (side !== 1) {
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      g.setIndex(indices)
      g.computeVertexNormals()
    }
    const ear = new THREE.Mesh(g, earMaterial)
    ear.name = `alien-ear-${side}-0`
    sculpt.add(ear)
    addEarFleece(sculpt, curve, side)
    if (side === 1) addClapperHoop(sculpt, curve)
  }
  // Flexible forehead antennae, with soft bulb ends in place of eyebrows.
  for (const side of [-1, 1]) {
    const root = surface(side * 0.3, 0.54).add(V(0, -0.025, -0.035))
    const end = root.clone().add(V(side * 0.12, 0.38, 0.03))
    const curve = new THREE.CubicBezierCurve3(root, root.clone().add(V(-side * 0.03, 0.17, 0.015)), end.clone().add(V(-side * 0.07, 0.08, 0)), end)
    const stalk = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.035, 12, false), coat)
    stalk.name = `alien-antenna-${side}`
    sculpt.add(stalk)
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.067, 24, 16), coat)
    bulb.position.copy(end)
    bulb.scale.set(1, 1.15, 0.95)
    sculpt.add(bulb)
  }
  addDirectorCap(sculpt, headTop)
}

function addDirectorCap(sculpt: THREE.Group, headTop: (x: number, z: number) => number) {
  const cap = new THREE.Group()
  cap.name = 'alien-director-cap'
  const cloth = new THREE.MeshPhysicalMaterial({ color: '#29211e', roughness: 0.9, sheen: 0.35, sheenColor: '#a78b75' })
  const bandMaterial = new THREE.MeshStandardMaterial({ color: '#181412', roughness: 0.85 })
  const { x: centerX, z: centerZ, rx, rz } = CAP
  const point = (angle: number, rise: number) => {
    const phi = rise * Math.PI / 2
    const radius = Math.cos(phi) * (1 + 0.22 * Math.sin(2 * phi))
    const x = centerX + rx * Math.cos(angle) * radius - 0.065 * Math.sin(phi)
    const z = centerZ + rz * Math.sin(angle) * radius + 0.02 * Math.sin(phi)
    const contact = headTop(x, z) - 0.018
    const crownPlane = 0.99 + 0.12 * (x - centerX) - 0.08 * (z - centerZ)
    const lift = Math.sin(phi)
    return V(x, THREE.MathUtils.lerp(contact, crownPlane + 0.18 * Math.sin(phi), lift), z)
  }
  // A slouched beret, not a visor cap. Its entire lower rim follows the
  // skull and sits just beneath the surface, leaving no floating gap.
  const positions: number[] = [], indices: number[] = []
  const rows = 24, around = 64
  for (let row = 0; row <= rows; row++) for (let col = 0; col <= around; col++) {
    const p = point(col / around * Math.PI * 2, row / rows)
    positions.push(p.x, p.y, p.z)
    if (row < rows && col < around) {
      const a = row * (around + 1) + col, b = a + around + 1
      indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const crownGeometry = new THREE.BufferGeometry()
  crownGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  crownGeometry.setIndex(indices); crownGeometry.computeVertexNormals()
  const crown = new THREE.Mesh(crownGeometry, cloth)
  crown.name = 'director-beret-crown'
  cap.add(crown)
  const rim = new THREE.CatmullRomCurve3(Array.from({ length: 64 }, (_, i) => point(i / 64 * Math.PI * 2, 0)), true, 'centripetal')
  const band = new THREE.Mesh(new THREE.TubeGeometry(rim, 96, 0.018, 10, true), bandMaterial)
  band.name = 'director-fitted-band'
  cap.add(band)
  const top = point(0, 1)
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.065, 16), cloth)
  stalk.position.copy(top).add(V(-0.006, 0.019, 0))
  stalk.rotation.z = -0.22
  cap.add(stalk)
  // Understated panel stitching and the retained tiny clapperboard pin.
  const seamMaterial = new THREE.MeshStandardMaterial({ color: '#4b3b32', roughness: 0.95 })
  for (const angle of [0.2, 2.4, 4.5]) {
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 20 }, (_, i) => point(angle, i / 19).add(V(0, 0.0015, 0))))
    cap.add(new THREE.Mesh(new THREE.TubeGeometry(path, 32, 0.0018, 5, false), seamMaterial))
  }
  const badge = new THREE.Group()
  badge.position.copy(point(Math.PI / 2, 0.33)).add(V(0, 0, 0.007))
  badge.rotation.z = 0.12
  const gold = new THREE.MeshStandardMaterial({ color: '#d1aa6e', metalness: 0.45, roughness: 0.4 })
  badge.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.014), gold))
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.042, 0.016), bandMaterial)
  panel.position.set(0, -0.011, 0.008)
  badge.add(panel)
  for (let i = 0; i < 3; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.023, 0.017), bandMaterial)
    stripe.position.set(-0.034 + i * 0.032, 0.025, 0.009)
    stripe.rotation.z = -0.4
    badge.add(stripe)
  }
  cap.add(badge)
  sculpt.add(cap)
}
