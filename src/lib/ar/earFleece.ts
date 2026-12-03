import * as THREE from 'three'
import { earSurface } from './clapperHoop'

/** Overlapping soft locks sit in the lower concha and climb the inner fold,
 * matching the placement of the white fleece in the costume reference. */
export function addEarFleece(sculpt: THREE.Group, curve: THREE.CatmullRomCurve3, side: number) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const specifications = [
    { from: [0.15, 0.12], to: [0.66, 0.55], width: 0.09, depth: 0.065 },
    { from: [-0.1, 0.08], to: [0.28, 0.4], width: 0.125, depth: 0.07 },
    { from: [-0.28, 0.06], to: [-0.12, 0.31], width: 0.11, depth: 0.06 },
    { from: [0.4, 0.25], to: [0.78, 0.68], width: 0.075, depth: 0.05 },
    // Short outward fans bridge the outer ear base into the cheek ruff.
    // They stop below the piercing, keeping its opening unobstructed.
    { from: [-0.22, 0.015], to: [-0.92, 0.16], width: 0.11, depth: 0.05, outset: 0.14 },
    { from: [-0.36, 0.035], to: [-0.83, 0.23], width: 0.1, depth: 0.045, outset: 0.12 },
    { from: [-0.1, 0.01], to: [-0.63, 0.11], width: 0.11, depth: 0.05, outset: 0.13 },
  ]
  const rootColor = new THREE.Color('#e2ceb1'), tipColor = new THREE.Color('#f3e9d7')
  const sample = (spec: typeof specifications[number], s: number) => {
    const ease = s * s * (3 - 2 * s)
    const u = side * (THREE.MathUtils.lerp(spec.from[0], spec.to[0], ease) + 0.055 * Math.sin(Math.PI * s))
    const t = THREE.MathUtils.lerp(spec.from[1], spec.to[1], s)
    const { position, face } = earSurface(curve, u, t, 1)
    const across = earSurface(curve, u + 0.01, t, 1).position.sub(earSurface(curve, u - 0.01, t, 1).position).normalize()
    const profile = Math.max(0, Math.sin(Math.PI * s)) ** 0.85
    const center = position.addScaledVector(face, 0.03 + 0.02 * profile)
      .addScaledVector(across, -side * (spec.outset ?? 0) * ease)
    return { center, face, across, profile }
  }
  const hairs: number[] = [], hairNormals: number[] = [], hairIndices: number[] = []
  let seed = 901
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const along = 28, around = 16
  for (const spec of specifications) {
    const start = positions.length / 3
    for (let i = 0; i <= along; i++) {
      const s = i / along
      const { center, face, across, profile } = sample(spec, s)
      const color = rootColor.clone().lerp(tipColor, 0.4 + s * 0.6)
      for (let j = 0; j <= around; j++) {
        const a = j / around * Math.PI * 2
        const p = center.clone().addScaledVector(across, Math.cos(a) * spec.width * profile)
          .addScaledVector(face, Math.sin(a) * spec.depth * profile)
        positions.push(p.x, p.y, p.z); colors.push(color.r, color.g, color.b)
        if (i < along && j < around) {
          const n = start + i * (around + 1) + j, next = n + around + 1
          indices.push(n, n + 1, next, n + 1, next + 1, next)
        }
      }
    }
    // Localised fine fleece softens the tuft edges. It is deliberately
    // confined to the inner-ear patches, leaving the head's coat untouched.
    for (let hair = 0; hair < 200; hair++) {
      const s = 0.15 + random() * 0.75, lateral = (random() - 0.5) * 1.8 * side
      const { center, face, across, profile } = sample(spec, s)
      const root = center.addScaledVector(across, lateral * spec.width * profile)
        .addScaledVector(face, spec.depth * profile * Math.sqrt(1 - lateral * lateral))
      const flow = sample(spec, s + 0.015).center.sub(sample(spec, s - 0.015).center).normalize()
      const length = 0.03 + random() * 0.055, width = 0.0008 + random() * 0.0008
      const start = hairs.length / 3
      for (let step = 0; step <= 2; step++) {
        const t = step / 2
        const p = root.clone().addScaledVector(flow, length * t)
          .addScaledVector(face, length * (0.45 * t - 0.2 * t * t))
        for (const direction of [-1, 1]) {
          const q = p.clone().addScaledVector(across, direction * width * (1 - t))
          hairs.push(q.x, q.y, q.z); hairNormals.push(face.x, face.y, face.z)
        }
        if (step < 2) { const n = start + step * 2; hairIndices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2) }
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices); geometry.computeVertexNormals()
  const material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.9, sheen: 0.65, sheenRoughness: 0.8, sheenColor: '#fff5e7' })
  const fleece = new THREE.Mesh(geometry, material)
  fleece.name = `alien-ear-fleece-${side}`
  sculpt.add(fleece)
  const hairGeometry = new THREE.BufferGeometry()
  hairGeometry.setAttribute('position', new THREE.Float32BufferAttribute(hairs, 3))
  hairGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(hairNormals, 3))
  hairGeometry.setIndex(hairIndices)
  const hairMaterial = new THREE.MeshPhysicalMaterial({ color: '#f0e6d3', side: THREE.DoubleSide, roughness: 0.95, sheen: 0.7, sheenRoughness: 0.8 })
  hairMaterial.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
  }
  hairMaterial.customProgramCacheKey = () => 'ear-fleece-outward-lighting'
  const filaments = new THREE.Mesh(hairGeometry, hairMaterial)
  filaments.name = `alien-ear-fleece-hairs-${side}`
  sculpt.add(filaments)
}
