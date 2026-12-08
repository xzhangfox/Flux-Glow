// Scene effects: whole-frame effects for a stretch of the video — a flash,
// a shake, a zoom punch, blur, glitch, colour looks, light leaks — and
// particles drifting over it (snow, hearts, stars, confetti). Each is a
// plain function of the frame and the time, drawn with 2D canvas
// operations (no per-pixel work), so they cost little on a phone and look
// the same in the preview and the export.

export type SceneKind =
  | 'flash'
  | 'shake'
  | 'punch'
  | 'blur'
  | 'glitch'
  | 'rgb'
  | 'vignette'
  | 'mono'
  | 'film'
  | 'leak'
  | 'snow'
  | 'hearts'
  | 'stars'
  | 'confetti'
  | 'bubbles'
  | 'petals'

export const SCENES: { id: SceneKind; label: string; icon: string; group: 'Camera' | 'Look' | 'Particles'; len: number }[] = [
  { id: 'flash', label: 'Flash', icon: '⚡', group: 'Camera', len: 0.6 },
  { id: 'shake', label: 'Shake', icon: '〰️', group: 'Camera', len: 1 },
  { id: 'punch', label: 'Zoom punch', icon: '🔍', group: 'Camera', len: 0.8 },
  { id: 'blur', label: 'Dream blur', icon: '🌫️', group: 'Camera', len: 2 },
  { id: 'glitch', label: 'Glitch', icon: '📺', group: 'Camera', len: 1 },
  { id: 'rgb', label: 'RGB split', icon: '🌈', group: 'Camera', len: 1.5 },
  { id: 'vignette', label: 'Vignette', icon: '⚫', group: 'Look', len: 3 },
  { id: 'mono', label: 'Black & white', icon: '◐', group: 'Look', len: 3 },
  { id: 'film', label: 'Old film', icon: '🎞️', group: 'Look', len: 3 },
  { id: 'leak', label: 'Light leak', icon: '🌅', group: 'Look', len: 3 },
  { id: 'snow', label: 'Snow', icon: '❄️', group: 'Particles', len: 4 },
  { id: 'hearts', label: 'Hearts', icon: '💗', group: 'Particles', len: 3 },
  { id: 'stars', label: 'Twinkle', icon: '✨', group: 'Particles', len: 3 },
  { id: 'confetti', label: 'Confetti', icon: '🎉', group: 'Particles', len: 3 },
  { id: 'bubbles', label: 'Bubbles', icon: '🫧', group: 'Particles', len: 4 },
  { id: 'petals', label: 'Petals', icon: '🌸', group: 'Particles', len: 4 },
]

export interface SceneClip {
  id: number
  kind: SceneKind
  /** seconds, in the source video's own time */
  start: number
  end: number
  /** 0..1 */
  strength: number
}

export const sceneLabel = (k: SceneKind) => SCENES.find((s) => s.id === k)?.label ?? k

let nextId = 1
export const newSceneId = () => nextId++
export const reserveSceneIds = (ids: number[]) => void (nextId = Math.max(nextId, ...ids.map((i) => i + 1)))

// ---- Helpers ----------------------------------------------------------------------

/** A repeatable random number in 0..1 for (i, salt). */
const rnd = (i: number, salt = 0) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}
/** How far in an effect is, as a ramp in and out (0 at its ends, 1 in the middle). */
const ramp = (k: number, len: number, fade = 0.25) => Math.min(1, k / Math.min(fade, len / 2), (len - k) / Math.min(fade, len / 2))

let scratch: HTMLCanvasElement | null = null
let small: HTMLCanvasElement | null = null
function canvasOf(c: HTMLCanvasElement | null, w: number, h: number) {
  const x = c ?? document.createElement('canvas')
  if (x.width !== w || x.height !== h) {
    x.width = w
    x.height = h
  }
  return x
}

/** Does any scene effect change the frame at `t`? */
export const sceneAt = (list: SceneClip[], t: number) => list.some((s) => t >= s.start && t < s.end)

/** Draws the scene effects on at `t` onto `ctx` (its canvas holds the
 *  frame, W × H). */
export function drawScenes(ctx: CanvasRenderingContext2D, list: SceneClip[], t: number, W: number, H: number) {
  const on = list.filter((s) => t >= s.start && t < s.end)
  if (!on.length) return
  // Camera moves first (they move the picture), then looks, then particles.
  const order: Record<string, number> = { Camera: 0, Look: 1, Particles: 2 }
  on.sort((a, b) => order[SCENES.find((s) => s.id === a.kind)!.group] - order[SCENES.find((s) => s.id === b.kind)!.group])
  for (const s of on) {
    const k = t - s.start
    const len = s.end - s.start
    const g = s.strength
    ctx.save()
    switch (s.kind) {
      case 'flash': {
        // (a sharp burst, then fading)
        const a = (k < 0.08 ? k / 0.08 : Math.exp(-(k - 0.08) * 6)) * g
        ctx.globalAlpha = Math.min(1, a)
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, W, H)
        break
      }
      case 'shake': {
        const amp = 0.025 * g * ramp(k, len, 0.1)
        const dx = Math.sin(k * 61) * amp * W + Math.sin(k * 37) * amp * W * 0.5
        const dy = Math.cos(k * 53) * amp * H * 0.6
        movePicture(ctx, W, H, 1 + amp * 2.2, dx, dy, Math.sin(k * 29) * amp * 0.6)
        break
      }
      case 'punch': {
        const p = k / len
        const z = 1 + 0.22 * g * (p < 0.25 ? p / 0.25 : Math.max(0, 1 - (p - 0.25) / 0.75) ** 2)
        movePicture(ctx, W, H, z, 0, 0, 0)
        break
      }
      case 'blur': {
        const a = ramp(k, len, 0.5) * g
        const f = Math.max(0.03, 1 - a * 0.94)
        const sw = Math.max(4, Math.round(W * f * 0.25))
        const sh = Math.max(4, Math.round(H * f * 0.25))
        small = canvasOf(small, sw, sh)
        const sc = small.getContext('2d')!
        sc.imageSmoothingQuality = 'high'
        sc.drawImage(ctx.canvas, 0, 0, sw, sh)
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.globalAlpha = Math.min(1, a * 1.2)
        ctx.drawImage(small, 0, 0, W, H)
        // (a soft glow on top)
        ctx.globalCompositeOperation = 'screen'
        ctx.globalAlpha = a * 0.25
        ctx.drawImage(small, 0, 0, W, H)
        break
      }
      case 'glitch': {
        const tick = Math.floor(k * 14)
        scratch = canvasOf(scratch, W, H)
        const sc = scratch.getContext('2d')!
        sc.clearRect(0, 0, W, H)
        sc.drawImage(ctx.canvas, 0, 0)
        const n = 3 + Math.floor(rnd(tick, 1) * 5)
        for (let i = 0; i < n; i++) {
          if (rnd(tick * 13 + i, 2) > 0.75 * g + 0.15) continue
          const y = rnd(tick * 7 + i, 3) * H
          const h = (0.02 + rnd(tick * 5 + i, 4) * 0.08) * H
          const dx = (rnd(tick * 3 + i, 5) - 0.5) * 0.16 * W * g
          ctx.drawImage(scratch, 0, y, W, h, dx, y, W, h)
        }
        rgbSplit(ctx, W, H, 0.012 * g * (rnd(tick, 6) > 0.4 ? 1 : 0.3))
        break
      }
      case 'rgb':
        rgbSplit(ctx, W, H, 0.022 * g * ramp(k, len, 0.3) * (0.7 + 0.3 * Math.sin(k * 9)))
        break
      case 'vignette': {
        const a = ramp(k, len, 0.4) * g
        const r = Math.hypot(W, H) / 2
        const gr = ctx.createRadialGradient(W / 2, H / 2, r * 0.35, W / 2, H / 2, r)
        gr.addColorStop(0, 'rgba(0,0,0,0)')
        gr.addColorStop(1, `rgba(0,0,0,${0.85 * a})`)
        ctx.fillStyle = gr
        ctx.fillRect(0, 0, W, H)
        break
      }
      case 'mono': {
        ctx.globalCompositeOperation = 'saturation'
        ctx.globalAlpha = ramp(k, len, 0.4) * g
        ctx.fillStyle = '#808080'
        ctx.fillRect(0, 0, W, H)
        break
      }
      case 'film': {
        const a = ramp(k, len, 0.4) * g
        ctx.globalCompositeOperation = 'saturation'
        ctx.globalAlpha = a * 0.8
        ctx.fillStyle = '#808080'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'color'
        ctx.globalAlpha = a * 0.45
        ctx.fillStyle = '#a5763a'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'source-over'
        // Flicker, scratches and dust (changing every frame of film, 18 a second).
        const tick = Math.floor(k * 18)
        ctx.globalAlpha = a * (0.06 + 0.06 * rnd(tick, 9))
        ctx.fillStyle = '#000'
        ctx.fillRect(0, 0, W, H)
        ctx.globalAlpha = a * 0.55
        ctx.strokeStyle = 'rgba(255,245,220,0.8)'
        ctx.lineWidth = Math.max(1, W * 0.0015)
        for (let i = 0; i < 2; i++) {
          if (rnd(tick * 3 + i, 10) < 0.5) continue
          const x = rnd(tick * 7 + i, 11) * W
          ctx.beginPath()
          ctx.moveTo(x, 0)
          ctx.lineTo(x + (rnd(i, tick) - 0.5) * W * 0.02, H)
          ctx.stroke()
        }
        ctx.fillStyle = 'rgba(20,15,10,0.8)'
        for (let i = 0; i < 14; i++) {
          const r = (0.5 + rnd(tick * 11 + i, 12) * 2) * W * 0.002
          ctx.beginPath()
          ctx.arc(rnd(tick * 5 + i, 13) * W, rnd(tick * 9 + i, 14) * H, r, 0, Math.PI * 2)
          ctx.fill()
        }
        const r = Math.hypot(W, H) / 2
        const gr = ctx.createRadialGradient(W / 2, H / 2, r * 0.45, W / 2, H / 2, r)
        gr.addColorStop(0, 'rgba(0,0,0,0)')
        gr.addColorStop(1, `rgba(20,10,0,${0.7 * a})`)
        ctx.globalAlpha = 1
        ctx.fillStyle = gr
        ctx.fillRect(0, 0, W, H)
        break
      }
      case 'leak': {
        const a = ramp(k, len, 0.6) * g
        ctx.globalCompositeOperation = 'screen'
        const blobs: [number, number, string][] = [
          [0.1 + 0.25 * Math.sin(k * 0.7), 0.2 + 0.1 * Math.cos(k * 0.5), '255,120,40'],
          [0.85 - 0.2 * Math.sin(k * 0.45), 0.7 + 0.15 * Math.sin(k * 0.6), '255,60,120'],
          [0.5 + 0.3 * Math.cos(k * 0.35), 0.05, '255,200,90'],
        ]
        for (const [x, y, c] of blobs) {
          const r = Math.max(W, H) * 0.55
          const gr = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, r)
          gr.addColorStop(0, `rgba(${c},${0.65 * a})`)
          gr.addColorStop(1, `rgba(${c},0)`)
          ctx.fillStyle = gr
          ctx.fillRect(0, 0, W, H)
        }
        break
      }
      default:
        particles(ctx, s.kind, k, len, W, H, g)
    }
    ctx.restore()
  }
}

/** The frame scaled about its centre, moved and turned (filling the frame). */
function movePicture(ctx: CanvasRenderingContext2D, W: number, H: number, z: number, dx: number, dy: number, rot: number) {
  scratch = canvasOf(scratch, W, H)
  const sc = scratch.getContext('2d')!
  sc.clearRect(0, 0, W, H)
  sc.drawImage(ctx.canvas, 0, 0)
  ctx.translate(W / 2 + dx, H / 2 + dy)
  ctx.rotate(rot)
  ctx.scale(z, z)
  ctx.drawImage(scratch, -W / 2, -H / 2)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}

/** Red and blue pulled apart sideways by `d` of the width. */
function rgbSplit(ctx: CanvasRenderingContext2D, W: number, H: number, d: number) {
  if (d < 0.0005) return
  scratch = canvasOf(scratch, W, H)
  const sc = scratch.getContext('2d')!
  const off = d * W
  // Red only, shifted left; blue only, shifted right: added over the
  // frame with its own red and blue taken down.
  for (const [color, dx] of [
    ['#ff0000', -off],
    ['#0000ff', off],
  ] as const) {
    sc.globalCompositeOperation = 'source-over'
    sc.clearRect(0, 0, W, H)
    sc.drawImage(ctx.canvas, 0, 0)
    sc.globalCompositeOperation = 'multiply'
    sc.fillStyle = color
    sc.fillRect(0, 0, W, H)
    ctx.save()
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillStyle = color === '#ff0000' ? '#00ffff' : '#ffff00'
    ctx.fillRect(0, 0, W, H)
    ctx.globalCompositeOperation = 'lighter'
    ctx.drawImage(scratch, dx, 0)
    ctx.restore()
  }
  sc.globalCompositeOperation = 'source-over'
}

const PART: Partial<Record<SceneKind, { n: number; glyphs?: string[]; colors?: string[] }>> = {
  snow: { n: 70 },
  hearts: { n: 22, glyphs: ['💗', '💖', '💕', '❤️'] },
  stars: { n: 26 },
  confetti: { n: 60, colors: ['#ff5a5f', '#ffd36b', '#5ad1ff', '#8cff8c', '#b794f4', '#ff7eb6'] },
  bubbles: { n: 24 },
  petals: { n: 26, glyphs: ['🌸'] },
}

const glyphCache = new Map<string, HTMLCanvasElement>()
function glyph(ch: string) {
  let c = glyphCache.get(ch)
  if (!c) {
    c = document.createElement('canvas')
    c.width = c.height = 96
    const g = c.getContext('2d')!
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '76px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
    g.fillText(ch, 48, 54)
    glyphCache.set(ch, c)
  }
  return c
}

function particles(ctx: CanvasRenderingContext2D, kind: SceneKind, k: number, len: number, W: number, H: number, g: number) {
  const spec = PART[kind]
  if (!spec) return
  const a = ramp(k, len, 0.4)
  const S = Math.min(W, H)
  const n = Math.round(spec.n * (0.4 + 0.6 * g))
  for (let i = 0; i < n; i++) {
    const r0 = rnd(i, 1)
    const r1 = rnd(i, 2)
    const r2 = rnd(i, 3)
    const r3 = rnd(i, 4)
    ctx.globalAlpha = a
    switch (kind) {
      case 'snow': {
        const speed = 0.06 + r1 * 0.1
        const y = ((r0 + k * speed) % 1.1) - 0.05
        const x = r2 + Math.sin(k * (0.8 + r3) + i) * 0.03
        const rad = S * (0.003 + r3 * 0.006)
        ctx.globalAlpha = a * (0.6 + 0.4 * r1)
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.arc(x * W, y * H, rad, 0, Math.PI * 2)
        ctx.fill()
        break
      }
      case 'hearts':
      case 'bubbles': {
        // rising from the bottom
        const speed = 0.1 + r1 * 0.12
        const y = 1.08 - ((r0 + k * speed) % 1.2)
        const x = r2 + Math.sin(k * (1 + r3) + i) * 0.04
        const size = S * (kind === 'hearts' ? 0.04 + r3 * 0.05 : 0.025 + r3 * 0.05)
        if (kind === 'hearts') {
          ctx.globalAlpha = a * Math.min(1, (1.08 - y) * 3)
          const gl = glyph(spec.glyphs![i % spec.glyphs!.length])
          ctx.drawImage(gl, x * W - size / 2, y * H - size / 2, size, size)
        } else {
          ctx.strokeStyle = 'rgba(220,245,255,0.85)'
          ctx.lineWidth = Math.max(1, size * 0.07)
          ctx.fillStyle = 'rgba(180,230,255,0.12)'
          ctx.beginPath()
          ctx.arc(x * W, y * H, size / 2, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = 'rgba(255,255,255,0.8)'
          ctx.beginPath()
          ctx.arc(x * W - size * 0.15, y * H - size * 0.15, size * 0.08, 0, Math.PI * 2)
          ctx.fill()
        }
        break
      }
      case 'stars': {
        const tw = Math.max(0, Math.sin(k * (2 + r3 * 3) + i * 1.7))
        const size = S * (0.012 + r1 * 0.02) * tw
        if (size < 0.5) break
        const x = r2 * W
        const y = r0 * H
        ctx.globalAlpha = a * tw
        ctx.fillStyle = '#fff7d6'
        ctx.beginPath()
        for (let j = 0; j < 8; j++) {
          const ang = (j * Math.PI) / 4
          const rr = j % 2 ? size * 0.25 : size
          ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr)
        }
        ctx.closePath()
        ctx.shadowColor = '#fff2a8'
        ctx.shadowBlur = size * 1.5
        ctx.fill()
        ctx.shadowBlur = 0
        break
      }
      case 'confetti': {
        // a burst that falls
        const vx = (r2 - 0.5) * 0.8
        const vy = -0.6 - r1 * 0.6
        const tt = k
        const x = 0.5 + vx * tt
        const y = 0.55 + vy * tt + 0.9 * tt * tt
        if (y > 1.1) break
        const w = S * (0.01 + r3 * 0.012)
        ctx.translate(x * W, y * H)
        ctx.rotate(tt * (4 + r0 * 8) + i)
        ctx.fillStyle = spec.colors![i % spec.colors!.length]
        ctx.fillRect(-w / 2, -w * 0.3, w, w * 0.6 * Math.abs(Math.cos(tt * 7 + i)) + 1)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        break
      }
      case 'petals': {
        const speed = 0.08 + r1 * 0.08
        const y = ((r0 + k * speed) % 1.15) - 0.07
        const x = ((r2 + k * 0.05 * (0.5 + r3)) % 1.1) - 0.05 + Math.sin(k * 1.3 + i) * 0.03
        const size = S * (0.03 + r3 * 0.03)
        ctx.translate(x * W, y * H)
        ctx.rotate(k * (1 + r0 * 2) + i)
        ctx.drawImage(glyph('🌸'), -size / 2, -size / 2, size, size)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        break
      }
    }
  }
}
