import * as THREE from 'three'
import { addClapperHoop, piercedEarGeometry, createEarCurve, earSurface } from './clapperHoop'
import { addEarFleece } from './earFleece'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const CAP = { x: 0, z: -0.43, rx: 0.54, rz: 0.43 }

/** Locks rooted under the hat belong inside it, not through its cloth. */
export function coveredByDirectorCap(x: number, y: number, z: number) {
  return y > 0.62 && ((x - CAP.x) / (CAP.rx + 0.06)) ** 2 + ((z - CAP.z) / (CAP.rz + 0.06)) ** 2 < 1
}

/** Accessories share the head's sculpt space and smooth matte finish. */
export function addAlienDetails(sculpt: THREE.Group, surface: (x: number, y: number) => THREE.Vector3, headTop: (x: number, z: number) => number, lipAt: (x:number) => THREE.Vector3) {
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
  // Small feelers sit above the separate round brows.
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
  // Short ivory canines emerge from the actual smile line. The roots recede
  // into the muzzle; rounded ellipsoid ends avoid a sharp cone or floating tooth.
  const ivory = new THREE.MeshPhysicalMaterial({ color: '#fff0d5', roughness: 0.58, sheen: 0.2 })
  for (const side of [-1, 1]) {
    const anchor = lipAt(side * 0.245)
    const geometry = new THREE.SphereGeometry(1, 32, 24)
    const positions = geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i=0;i<positions.count;i++) {
      const u=(positions.getY(i)+1)/2
      const x=anchor.x+positions.getX(i)*0.047*(0.82+0.18*u)
      const y=anchor.y-0.078+u*0.094
      const z=surface(x,y).z+positions.getZ(i)*0.035+0.012-0.027*u
      positions.setXYZ(i,x,y,z)
    }
    geometry.computeVertexNormals()
    const tooth=new THREE.Mesh(geometry,ivory)
    tooth.name=`alien-canine-${side<0?'left':'right'}`
    sculpt.add(tooth)
  }
  addDirectorCap(sculpt, headTop)
}

function addDirectorCap(sculpt: THREE.Group, headTop: (x: number, z: number) => number) {
  const cap = new THREE.Group()
  cap.name = 'alien-director-cap'
  const cloth = new THREE.MeshPhysicalMaterial({ color: '#29211e', roughness: 0.9, sheen: 0.35, sheenColor: '#a78b75' })
  const bandMaterial = new THREE.MeshStandardMaterial({ color: '#181412', roughness: 0.85 })
  const { x: centerX, z: centerZ, rx, rz } = CAP
  const crownHeight=headTop(centerX,centerZ)+0.035
  const point = (angle: number, rise: number) => {
    const phi = rise * Math.PI / 2
    const radius = Math.cos(phi) * (1 + 0.22 * Math.sin(2 * phi))
    const x = centerX + rx * Math.cos(angle) * radius
    const z = centerZ + rz * Math.sin(angle) * radius
    const contact = headTop(x, z) - 0.018
    const lift = Math.sin(phi)
    return V(x, THREE.MathUtils.lerp(contact, crownHeight + 0.23 * lift, lift), z)
  }
  // A centered, upright director's beret. Its entire lower rim follows the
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
  // A solid, gently curved front bill grows from the fitted band, with
  // a longer center and tapered sides rather than a flat floating plate.
  const billPoint = (angle: number, reach: number) => {
    const p = point(angle, 0)
    const front = Math.max(0, Math.sin(angle))
    p.x += Math.cos(angle) * 0.04 * front * reach
    p.z += 0.25 * front ** 0.7 * reach
    p.y += 0.025 - 0.055 * front * reach - 0.012 * Math.sin(Math.PI * reach)
    return p
  }
  const billPositions: number[] = [], billIndices: number[] = []
  const billSegments = 48, billRows = 8, layerSize = (billSegments + 1) * (billRows + 1)
  for (let layer = 0; layer < 2; layer++) {
    for (let row = 0; row <= billRows; row++) for (let col = 0; col <= billSegments; col++) {
      const p = billPoint(col / billSegments * Math.PI, row / billRows)
      billPositions.push(p.x, p.y - layer * 0.026, p.z)
      if (row < billRows && col < billSegments) {
        const a = layer * layerSize + row * (billSegments + 1) + col, b = a + billSegments + 1
        if (layer === 0) billIndices.push(a, a + 1, b, a + 1, b + 1, b)
        else billIndices.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }
  const edge = (a: number, b: number) => billIndices.push(a, b, a + layerSize, b, b + layerSize, a + layerSize)
  for (let col = 0; col < billSegments; col++) {
    edge(col + 1, col)
    edge(billRows * (billSegments + 1) + col, billRows * (billSegments + 1) + col + 1)
  }
  for (let row = 0; row < billRows; row++) {
    edge(row * (billSegments + 1), (row + 1) * (billSegments + 1))
    edge((row + 1) * (billSegments + 1) + billSegments, row * (billSegments + 1) + billSegments)
  }
  const billGeometry = new THREE.BufferGeometry()
  billGeometry.setAttribute('position', new THREE.Float32BufferAttribute(billPositions, 3))
  billGeometry.setIndex(billIndices); billGeometry.computeVertexNormals()
  const bill = new THREE.Mesh(billGeometry, cloth)
  bill.name = 'director-curved-front-bill'
  cap.add(bill)
  const billEdge = new THREE.CatmullRomCurve3(Array.from({ length: 49 }, (_, i) => billPoint(i / 48 * Math.PI, 1).add(V(0, -0.013, 0))))
  cap.add(new THREE.Mesh(new THREE.TubeGeometry(billEdge, 64, 0.013, 8, false), bandMaterial))
  const top = point(0, 1)
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.065, 16), cloth)
  stalk.position.copy(top).add(V(0, 0.022, 0))
  cap.add(stalk)
  // Understated panel stitching and the retained tiny clapperboard pin.
  const seamMaterial = new THREE.MeshStandardMaterial({ color: '#4b3b32', roughness: 0.95 })
  for (const angle of [Math.PI/2, Math.PI/2+Math.PI*2/3, Math.PI/2-Math.PI*2/3]) {
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 20 }, (_, i) => point(angle, i / 19).add(V(0, 0.0015, 0))))
    cap.add(new THREE.Mesh(new THREE.TubeGeometry(path, 32, 0.0018, 5, false), seamMaterial))
  }
  const badge = new THREE.Group()
  badge.position.copy(point(Math.PI / 2, 0.33)).add(V(0, 0, 0.007))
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
