import * as THREE from 'three'
import { createEarCurve, earSurface } from './clapperHoop'
import { addEarFleece } from './earFleece'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Xeo's own features, in the head's sculpt space and smooth matte finish.
 *  (What it wears — the beret, the hoop — is in headAccessories.ts, for every
 *  head.) */
export function addAlienDetails(sculpt: THREE.Group, surface: (x: number, y: number) => THREE.Vector3, lipAt: (x:number) => THREE.Vector3) {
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
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    const ear = new THREE.Mesh(g, earMaterial)
    ear.name = `alien-ear-${side}-0`
    sculpt.add(ear)
    addEarFleece(sculpt, curve, side)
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
}
