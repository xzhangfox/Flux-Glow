// Manga marks that float just off the head and move: sweat drops that
// pop out and slide down, a throbbing anger vein, steam puffing off the
// top of the head, the black "gloom" lines hanging over a deadpan face.
// Drawn over the head (no depth test), so nothing of it ever cuts them.
//
// Units are the sculpt's (1 = between the eye centres, +y up, +z out).
import * as THREE from 'three'
import type { MarkLevels } from './faceDrive'

type Mark = { sprite: THREE.Sprite; base: THREE.Vector3; size: number; phase: number }

export interface FaceMarks {
  root: THREE.Group
  /** How much of each mark shows, 0..1 (eased in and out by the caller). */
  set(levels: MarkLevels): void
  update(t: number): void
}

export function faceMarks(): FaceMarks {
  const root = new THREE.Group()
  const make = (tex: THREE.Texture, x: number, y: number, z: number, size: number, phase = 0, flip = false): Mark => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))
    sprite.renderOrder = 20
    sprite.visible = false
    if (flip) sprite.userData.flip = true
    root.add(sprite)
    return { sprite, base: new THREE.Vector3(x, y, z), size, phase }
  }
  const drop = canvasTex(256, 384, drawDrop)
  const vein = canvasTex(256, 256, drawVein)
  const puff = canvasTex(256, 256, drawPuff)
  const gloom = canvasTex(256, 320, drawGloom)

  const sweat = [make(drop, -0.8, 0.78, 0.75, 0.46, 0), make(drop, 0.9, 0.58, 0.65, 0.4, 0.45), make(drop, -0.95, 0.3, 0.6, 0.32, 0.8)]
  const bigDrop = make(drop, 0.86, 0.7, 0.75, 0.6, 0)
  const veinM = make(vein, 0.66, 0.82, 0.85, 0.5)
  const steam = [-1, 1].flatMap((s) => [make(puff, s * 0.82, 1.1, 0.2, 0.62, 0, s < 0), make(puff, s * 0.82, 1.1, 0.2, 0.62, 0.5, s < 0)])
  const gloomM = make(gloom, -0.15, 1.12, 0.95, 0.95)
  gloomM.sprite.center.set(0.5, 1)

  // Tears flung out from the outer corners of the eyes: small and quick off
  // a laugh, fat and heavy off a good cry.
  const fling = (size: number) => [-1, 1].flatMap((s) => [0, 0.5].map((ph) => make(drop, s * 0.82, 0.06, 0.62, size, ph + (s > 0 ? 0.22 : 0))))
  const joy = fling(0.2)
  const tears = fling(0.3)
  const all = [...joy, ...tears, ...sweat, bigDrop, veinM, ...steam, gloomM]
  const level = new Map<Mark, number>()
  return {
    root,
    set(l) {
      const put = (m: Mark, v: number) => {
        level.set(m, Math.min(1, v))
        m.sprite.visible = v > 0.02
      }
      sweat.forEach((m) => put(m, l.sweat))
      put(bigDrop, l.bigDrop)
      put(veinM, l.vein)
      steam.forEach((m) => put(m, l.steam))
      put(gloomM, l.gloom)
      joy.forEach((m) => put(m, l.joy))
      tears.forEach((m) => put(m, l.tears))
    },
    update(t) {
      for (const m of all) {
        if (!m.sprite.visible) continue
        const s = m.sprite
        const mat = s.material as THREE.SpriteMaterial
        const fx = s.userData.flip ? -1 : 1
        s.position.copy(m.base)
        if (m === veinM) {
          // A throb: a quick swell, then settling, twice a second or so.
          const c = (t * 1.7) % 1
          const k = 1 + 0.22 * Math.exp(-c * 7) * Math.sin(c * 9 + 0.6)
          s.scale.set(m.size * k, m.size * k, 1)
          mat.rotation = 0.15 * Math.sin(t * 2.1)
          mat.opacity = 1
        } else if (m === gloomM) {
          // The lines drop down over the brow, then hang there, swaying.
          const c = (t * 0.45) % 1
          const grow = Math.min(1, c / 0.18)
          s.scale.set(m.size * 0.75, m.size * (0.15 + 0.85 * easeOut(grow)), 1)
          mat.opacity = c > 0.9 ? 1 - (c - 0.9) / 0.1 : 1
          s.position.x += 0.01 * Math.sin(t * 3)
        } else if (steam.includes(m)) {
          // Each puff bursts out of the head, rises, swells and thins away.
          const c = (t * 1.1 + m.phase) % 1
          const sd = Math.sign(m.base.x)
          s.position.x += sd * 0.22 * c
          s.position.y += 0.38 * c
          const k = 0.45 + 0.75 * easeOut(c)
          s.scale.set(fx * m.size * k, m.size * k, 1)
          mat.opacity = c < 0.1 ? c / 0.1 : 1 - Math.max(0, (c - 0.5) / 0.5)
          mat.rotation = sd * 0.5 * c
        } else if (joy.includes(m) || tears.includes(m)) {
          // A tear: out and up from the eye, then over and down, its point
          // trailing behind it.
          const c = (t * (joy.includes(m) ? 1.5 : 1.15) + m.phase) % 1
          const sd = Math.sign(m.base.x)
          const up = joy.includes(m) ? 0.5 : 0.42
          s.position.x += sd * 0.42 * c
          s.position.y += up * c - 0.85 * c * c
          const pop = c < 0.15 ? easeBack(c / 0.15) : 1
          s.scale.set(m.size * pop * 0.66, m.size * pop, 1)
          mat.rotation = Math.atan2(up - 1.7 * c, sd * 0.42) + Math.PI / 2
          mat.opacity = c > 0.7 ? 1 - (c - 0.7) / 0.3 : 1
        } else {
          // A sweat drop pops out, swells, slides down the face and fades.
          const slow = m === bigDrop ? 0.55 : 0.8
          const c = (t * slow + m.phase) % 1
          const pop = c < 0.12 ? easeBack(c / 0.12) : 1
          s.position.y -= (m === bigDrop ? 0.1 : 0.2) * easeIn(Math.max(0, (c - 0.15) / 0.85))
          const wob = 1 + 0.05 * Math.sin(t * 9 + m.phase * 6)
          s.scale.set(m.size * pop * 0.66 / wob, m.size * pop * wob, 1)
          mat.opacity = c > 0.8 ? 1 - (c - 0.8) / 0.2 : 1
        }
        // (coming or going with its look: it swells in and fades out)
        const l = level.get(m) ?? 0
        mat.opacity *= l
        s.scale.multiplyScalar(0.55 + 0.45 * l)
      }
    },
  }
}

const easeOut = (x: number) => 1 - (1 - x) ** 3
const easeIn = (x: number) => x * x
const easeBack = (x: number) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** A manga sweat drop: pointed at the top, clear blue going pale at the
 *  belly, a fine ink line that thins toward the point, a long shine down
 *  one side and a small glint opposite. */
function drawDrop(g: CanvasRenderingContext2D, w: number, h: number) {
  const r = w * 0.36
  g.translate(w / 2, h * 0.62)
  const path = () => {
    g.beginPath()
    g.moveTo(0, -r * 2.2)
    g.bezierCurveTo(r * 0.35, -r * 1.35, r, -r * 0.6, r, r * 0.1)
    g.arc(0, r * 0.1, r, 0, Math.PI)
    g.bezierCurveTo(-r, -r * 0.6, -r * 0.35, -r * 1.35, 0, -r * 2.2)
    g.closePath()
  }
  path()
  const f = g.createLinearGradient(0, -r * 2, 0, r * 1.1)
  f.addColorStop(0, '#7cc6ff')
  f.addColorStop(0.55, '#bfe6ff')
  f.addColorStop(1, '#f0faff')
  g.fillStyle = f
  g.fill()
  g.save()
  path()
  g.clip()
  g.lineWidth = r * 0.24
  g.strokeStyle = '#24548a'
  path()
  g.stroke()
  g.restore()
  g.lineWidth = r * 0.05
  g.strokeStyle = '#24548a'
  path()
  g.stroke()
  g.fillStyle = 'rgba(255,255,255,0.95)'
  g.beginPath()
  g.moveTo(-r * 0.5, -r * 0.7)
  g.quadraticCurveTo(-r * 0.74, 0, -r * 0.42, r * 0.55)
  g.quadraticCurveTo(-r * 0.5, -r * 0.05, -r * 0.3, -r * 0.65)
  g.closePath()
  g.fill()
  g.beginPath()
  g.arc(r * 0.45, r * 0.5, r * 0.11, 0, Math.PI * 2)
  g.fill()
}

/** A manga anger vein: four bulging arcs in a cross, inked dark round a
 *  bright red. */
function drawVein(g: CanvasRenderingContext2D, w: number) {
  const r = w * 0.36
  g.translate(w / 2, w / 2)
  g.lineCap = 'round'
  for (const [lw, c] of [[0.36, '#4a0a0e'], [0.2, '#ee3340']] as const) {
    g.strokeStyle = c
    g.lineWidth = r * lw
    for (let i = 0; i < 4; i++) {
      g.save()
      g.rotate((i * Math.PI) / 2)
      g.beginPath()
      g.moveTo(r * 0.28, -r * 0.95)
      g.quadraticCurveTo(r * 0.22, -r * 0.22, r * 0.95, -r * 0.28)
      g.stroke()
      g.restore()
    }
  }
}

/** A puff of steam: a lumpy white cloud, inked round, with a curl in it. */
function drawPuff(g: CanvasRenderingContext2D) {
  const blobs: [number, number, number][] = [[100, 150, 50], [152, 118, 54], [192, 152, 42], [138, 172, 46], [68, 186, 28]]
  g.lineWidth = 10
  g.strokeStyle = '#2b2b30'
  for (const [x, y, r] of blobs) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.stroke()
  }
  g.fillStyle = '#fbfbfd'
  for (const [x, y, r] of blobs) {
    g.beginPath()
    g.arc(x, y, r - 4, 0, Math.PI * 2)
    g.fill()
  }
  g.lineWidth = 6
  g.lineCap = 'round'
  g.beginPath()
  g.arc(142, 140, 20, 0.3, 3.6)
  g.stroke()
}

/** Gloom lines: a few straight dark strokes hanging from the top, of
 *  uneven length, each tapering away at its foot. */
function drawGloom(g: CanvasRenderingContext2D, w: number, h: number) {
  g.lineCap = 'round'
  g.strokeStyle = '#121216'
  const lines: [number, number][] = [[0.2, 0.7], [0.36, 0.95], [0.52, 0.8], [0.68, 1], [0.84, 0.65]]
  for (const [x, len] of lines) {
    const N = 10
    for (let i = 0; i < N; i++) {
      const t0 = i / N
      const t1 = (i + 1) / N
      g.lineWidth = w * 0.05 * (1 - 0.8 * t0)
      g.beginPath()
      g.moveTo(x * w, 6 + t0 * (h - 12) * len)
      g.lineTo(x * w, 6 + t1 * (h - 12) * len)
      g.stroke()
    }
  }
}
