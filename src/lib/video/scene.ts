import { REACTIONS, hostCanvas, HOST_COLOR, type Host } from '../show/avatars'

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
  | 'speedlines'
  | 'heartbeat'
  | 'dolly'
  | 'closeup'
  | 'zoom3'
  | 'tremble'
  | 'spin'
  | 'thunder'
  | 'horror'
  | 'sinister'
  | 'pink'
  | 'fire'
  | 'rain'
  | 'bokeh'
  | 'laugh'
  | 'tr-stripes'
  | 'tr-pixel'
  | 'tr-heart'
  | 'tr-disco'
  | 'tr-glitch'
  | 'tr-whip'
  | 'tr-crash'
  | 'tr-burst'

export const SCENES: { id: SceneKind; label: string; icon: string; group: 'Camera' | 'Look' | 'Particles' | 'Transition'; len: number }[] = [
  { id: 'flash', label: 'Flash', icon: '⚡', group: 'Camera', len: 0.6 },
  { id: 'shake', label: 'Shake', icon: '〰️', group: 'Camera', len: 1 },
  { id: 'punch', label: 'Zoom punch', icon: '🔍', group: 'Camera', len: 0.8 },
  { id: 'blur', label: 'Dream blur', icon: '🌫️', group: 'Camera', len: 2 },
  { id: 'glitch', label: 'Glitch', icon: '📺', group: 'Camera', len: 1 },
  { id: 'rgb', label: 'RGB split', icon: '🌈', group: 'Camera', len: 1.5 },
  { id: 'heartbeat', label: 'Heartbeat', icon: '💓', group: 'Camera', len: 2.2 },
  { id: 'dolly', label: 'Slow push', icon: '🎬', group: 'Camera', len: 3 },
  { id: 'closeup', label: 'Close-up', icon: '🎯', group: 'Camera', len: 1.6 },
  { id: 'zoom3', label: 'Triple zoom', icon: '🔎', group: 'Camera', len: 1.2 },
  { id: 'tremble', label: 'Tremble', icon: '🫨', group: 'Camera', len: 1.6 },
  { id: 'spin', label: 'Spin', icon: '🌀', group: 'Camera', len: 0.8 },
  { id: 'thunder', label: 'Lightning', icon: '🌩️', group: 'Camera', len: 1.6 },
  { id: 'vignette', label: 'Vignette', icon: '⚫', group: 'Look', len: 3 },
  { id: 'mono', label: 'Black & white', icon: '◐', group: 'Look', len: 3 },
  { id: 'film', label: 'Old film', icon: '🎞️', group: 'Look', len: 3 },
  { id: 'leak', label: 'Light leak', icon: '🌅', group: 'Look', len: 3 },
  { id: 'speedlines', label: 'Speed lines', icon: '💥', group: 'Look', len: 1.2 },
  { id: 'horror', label: 'Horror', icon: '👻', group: 'Look', len: 3 },
  { id: 'sinister', label: 'Sinister', icon: '😈', group: 'Look', len: 3 },
  { id: 'pink', label: 'Pink glow', icon: '💕', group: 'Look', len: 3 },
  { id: 'fire', label: 'Rage', icon: '🔥', group: 'Look', len: 2 },
  { id: 'snow', label: 'Snow', icon: '❄️', group: 'Particles', len: 4 },
  { id: 'hearts', label: 'Hearts', icon: '💗', group: 'Particles', len: 3 },
  { id: 'stars', label: 'Twinkle', icon: '✨', group: 'Particles', len: 3 },
  { id: 'confetti', label: 'Confetti', icon: '🎉', group: 'Particles', len: 3 },
  { id: 'bubbles', label: 'Bubbles', icon: '🫧', group: 'Particles', len: 4 },
  { id: 'petals', label: 'Petals', icon: '🌸', group: 'Particles', len: 4 },
  { id: 'rain', label: 'Rain', icon: '🌧️', group: 'Particles', len: 4 },
  { id: 'bokeh', label: 'Bokeh', icon: '🌟', group: 'Particles', len: 4 },
  { id: 'laugh', label: 'LOL rain', icon: '😂', group: 'Particles', len: 3 },
  // Transitions: they cover the picture by their middle and uncover it,
  // so a cut there (or a jump in time) happens out of sight.
  { id: 'tr-crash', label: 'Host crash', icon: '💥', group: 'Transition', len: 1 },
  { id: 'tr-burst', label: 'Emoji burst', icon: '🤩', group: 'Transition', len: 1 },
  { id: 'tr-stripes', label: 'Stripe swipe', icon: '🎏', group: 'Transition', len: 0.9 },
  { id: 'tr-pixel', label: 'Pixel dissolve', icon: '👾', group: 'Transition', len: 0.9 },
  { id: 'tr-heart', label: 'Heart iris', icon: '💖', group: 'Transition', len: 1.2 },
  { id: 'tr-disco', label: 'Disco flash', icon: '🪩', group: 'Transition', len: 1.1 },
  { id: 'tr-glitch', label: 'Glitch cut', icon: '📼', group: 'Transition', len: 0.7 },
  { id: 'tr-whip', label: 'Whip pan', icon: '💨', group: 'Transition', len: 0.7 },
]

export interface SceneClip {
  id: number
  kind: SceneKind
  /** seconds, in the source video's own time */
  start: number
  end: number
  /** 0..1 */
  strength: number
  /** Made by the show's auto edit. */
  auto?: boolean
  /** where a close-up goes, in fractions of the frame (else the middle) */
  focus?: { x: number; y: number }
  /** A transition over a cut: the part cut out (source seconds), not
   *  counted in its time, so it covers the picture right where the cut is. */
  skip?: [number, number]
  /** The hosts a transition shows, left to right, when set; else the
   *  video's own (drawScenes' `hosts`). */
  cast?: Host[]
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
 *  frame, W × H). `hosts`: the video's hosts, left to right (the animal
 *  heads worn), whose pixel heads and colours the transitions use. */
export function drawScenes(ctx: CanvasRenderingContext2D, list: SceneClip[], t: number, W: number, H: number, hosts: Host[] = DUO) {
  const on = list.filter((s) => t >= s.start && t < s.end)
  if (!on.length) return
  // Camera moves first (they move the picture), then looks, then particles.
  const order: Record<string, number> = { Camera: 0, Look: 1, Particles: 2, Transition: 3 }
  on.sort((a, b) => order[SCENES.find((s) => s.id === a.kind)!.group] - order[SCENES.find((s) => s.id === b.kind)!.group])
  for (const s of on) {
    cast = s.cast?.length ? s.cast : hosts.length ? hosts : DUO
    const cut = s.skip ? s.skip[1] - s.skip[0] : 0
    const k = t - s.start - (s.skip && t >= s.skip[1] ? cut : 0)
    const len = s.end - s.start - cut
    const g = s.strength
    ctx.save()
    switch (s.kind) {
      case 'tr-stripes': {
        // Diagonal bars in the show's colours, the hosts riding them, sweep
        // in from the left, cover the frame with a big double LOL popping in
        // the middle, and sweep on out to the right.
        const p = clamp01(k / len)
        const c = 1 - Math.abs(2 * p - 1)
        if (p > 0.5) shakePicture(ctx, W, H, (1 - c) < 0.35 ? 0.03 * (1 - (1 - c) / 0.35) : 0, k)
        const cols = [col(0), col(-1), '#2a1550', light(1), light(0)]
        const riders = ['lol', 'shocked', 'extra', 'lol', 'shocked'].map((e, i) => nth(i, e))
        const n = cols.length
        const slant = H * 0.35
        const lag = 0.08
        const span = W + 2 * slant
        for (let i = 0; i < n; i++) {
          const ph = p < 0.5 ? p / 0.5 : (p - 0.5) / 0.5
          const q = clamp01((ph - i * lag) / (1 - (n - 1) * lag))
          const e = q < 0.5 ? 2 * q * q : 1 - 2 * (1 - q) * (1 - q)
          const x = p < 0.5 ? -span * (1 - e) : span * e
          const y0 = (i * H) / n
          const y1 = ((i + 1) * H) / n + 1
          ctx.fillStyle = cols[i]
          ctx.beginPath()
          ctx.moveTo(x - slant, y0)
          ctx.lineTo(x + W + slant, y0)
          ctx.lineTo(x + W + slant * 0.6, y1)
          ctx.lineTo(x - slant * 1.4, y1)
          ctx.closePath()
          ctx.fill()
          // (white speed streaks along each bar's leading edge)
          ctx.fillStyle = 'rgba(255,255,255,0.75)'
          const lead = p < 0.5 ? x + W + slant * 0.8 : x - slant
          for (let j = 0; j < 3; j++) ctx.fillRect(lead - (j + 1) * W * 0.09 * (p < 0.5 ? 1 : -1) - W * 0.06, y0 + ((j + 1) * (y1 - y0)) / 4, W * 0.06, Math.max(2, H * 0.006))
          // (a host riding the bar's front, spinning)
          const hs = (y1 - y0) * 1.05
          head(ctx, riders[i], p < 0.5 ? x + W + slant * 0.1 - hs * 0.6 : x - slant * 0.3 + hs * 0.6, (y0 + y1) / 2, hs, (p < 0.5 ? 1 : -1) * k * 9)
        }
        if (c > 0.6) {
          const b = backOut(clamp01((c - 0.6) / 0.4))
          star(ctx, W / 2, H / 2, H * 0.48 * b, H * 0.3 * b, 14, k * 2, '#ffe14d', DISCO_INK)
          head(ctx, lhs('lol'), W / 2 - H * 0.2 * b, H / 2, H * 0.42 * b, -0.15)
          head(ctx, rhs('lol'), W / 2 + H * 0.2 * b, H / 2, H * 0.42 * b, 0.15)
        }
        break
      }
      case 'tr-pixel': {
        // Big pixels in the show's colours pop in at random till the frame
        // is covered, some of them the hosts' heads, then pop out again.
        const c = 1 - Math.abs(2 * clamp01(k / len) - 1)
        const cell = Math.ceil(Math.max(W, H) / 14)
        const cols = [col(0), col(-1), '#2a1550', light(-1)]
        const half = k / len > 0.5 ? 1 : 0
        const faces = ['lol', 'lol', 'shocked', 'extra'].map((e, i) => nth(i, e))
        for (let y = 0, j = 0; y < H; y += cell)
          for (let x = 0; x < W; x += cell, j++) {
            const r = rnd(j, 7 + half)
            if (r > c * 1.08) continue
            // (each pixel pops: a little big as it lands)
            const pop = 1 + 0.25 * Math.max(0, 1 - (c * 1.08 - r) * 8)
            const s = cell * pop
            ctx.fillStyle = cols[Math.floor(rnd(j, 9) * cols.length)]
            ctx.fillRect(x + cell / 2 - s / 2, y + cell / 2 - s / 2, s + 1, s + 1)
            if (rnd(j, 11) < 0.16) head(ctx, faces[Math.floor(rnd(j, 13) * faces.length)], x + cell / 2, y + cell / 2, s * 0.95, 0)
          }
        break
      }
      case 'tr-heart': {
        // A cartoon iris for love-story talk: the picture shrinks to a heart
        // with hearts floating up, the hosts (buddies, never a couple) each in
        // their own corner rolling their eyes at it; at the cut the big heart
        // cracks in two and drifts apart, then it opens again.
        const p = clamp01(k / len)
        const c = Math.abs(2 * p - 1)
        const r = Math.hypot(W, H) * 0.62 * c * c
        ctx.fillStyle = '#1a0b2e'
        ctx.beginPath()
        ctx.rect(0, 0, W, H)
        if (r > 1) heartPath(ctx, W / 2, H / 2 + r * 0.1, r)
        ctx.fill('evenodd')
        if (r > 1) {
          ctx.strokeStyle = '#ff6f9c'
          ctx.lineWidth = Math.max(3, H * 0.012)
          ctx.beginPath()
          heartPath(ctx, W / 2, H / 2 + r * 0.1, r)
          ctx.stroke()
        }
        const shut = 1 - c
        // (little hearts rising round the edge)
        for (let i = 0; i < 14; i++) {
          const y = H * (1.1 - ((rnd(i, 21) + k * (0.6 + rnd(i, 22))) % 1.2))
          const x = W * (i % 2 ? 0.05 + rnd(i, 23) * 0.22 : 0.73 + rnd(i, 23) * 0.22)
          ctx.globalAlpha = 0.85 * shut
          ctx.fillStyle = i % 3 ? '#ff6f9c' : '#ffd1e0'
          ctx.beginPath()
          heartPath(ctx, x, y, H * (0.025 + rnd(i, 24) * 0.03))
          ctx.fill()
        }
        ctx.globalAlpha = 1
        // (a cracked heart in the middle, its halves drifting apart)
        if (shut > 0.6) {
          const g = backOut(clamp01((shut - 0.6) / 0.4))
          const hr = H * 0.14 * g
          const apart = H * 0.05 * g
          for (const side of [-1, 1]) {
            ctx.save()
            ctx.translate(W / 2 + side * apart, H * 0.36)
            ctx.rotate(side * 0.18 * g)
            ctx.beginPath()
            // (each half: its side of the frame, cut along a zigzag crack)
            const z = [0, -1, 0, -0.45, 0.12, -0.2, -0.1, 0.15, 0.08, 0.5, 0, 0.95]
            ctx.moveTo(0, z[1] * hr)
            for (let j = 2; j < z.length; j += 2) ctx.lineTo(z[j] * hr, z[j + 1] * hr)
            ctx.lineTo(side * hr * 1.4, hr)
            ctx.lineTo(side * hr * 1.4, -hr)
            ctx.closePath()
            ctx.clip()
            ctx.fillStyle = '#ff3d7f'
            ctx.beginPath()
            heartPath(ctx, 0, 0, hr)
            ctx.fill()
            ctx.restore()
          }
        }
        // (each host in their own corner, unimpressed)
        const peek = backOut(clamp01((shut - 0.3) / 0.45))
        const hs = H * 0.4
        head(ctx, lhs('eyeroll'), W * 0.13, H * (1.15 - 0.32 * peek), hs, 0.2)
        head(ctx, rhs('speechless'), W * 0.87, H * (1.15 - 0.32 * peek), hs, -0.2)
        break
      }
      case 'tr-disco': {
        // The disco ball drops in, beams sweep round faster and brighter,
        // the hosts dance in from the sides, confetti bursts, and a white
        // flash at the cut.
        const p = clamp01(k / len)
        const c = 1 - Math.abs(2 * p - 1)
        if (p > 0.5) shakePicture(ctx, W, H, 0.025 * c, k)
        ctx.fillStyle = `rgba(20,8,40,${0.45 * c})`
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'lighter'
        const cols = ['#ff3da6', '#3dd6ff', '#ffe14d', '#8a6cff', '#5dffb0']
        const R = Math.hypot(W, H)
        const by = -H * 0.3 + H * 0.42 * backOut(clamp01(c * 1.6))
        for (let i = 0; i < 14; i++) {
          const a = i * ((Math.PI * 2) / 14) + p * Math.PI * 4 * (i % 2 ? 1 : -1)
          ctx.globalAlpha = 0.6 * c * g
          ctx.fillStyle = cols[i % cols.length]
          ctx.beginPath()
          ctx.moveTo(W / 2, by)
          ctx.arc(W / 2, by, R, a, a + 0.13)
          ctx.closePath()
          ctx.fill()
        }
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
        discoBall(ctx, W / 2, by, H * 0.13, k)
        // (the hosts bopping in from the sides)
        const inn = backOut(clamp01(c * 1.5))
        const bop = Math.abs(Math.sin(k * 14)) * H * 0.05
        head(ctx, lhs('extra'), -H * 0.3 + (W * 0.2 + H * 0.3) * inn, H * 0.7 - bop, H * 0.42, Math.sin(k * 14) * 0.2)
        head(ctx, rhs('lol'), W + H * 0.3 - (W * 0.2 + H * 0.3) * inn, H * 0.7 - (H * 0.05 - bop), H * 0.42, -Math.sin(k * 14) * 0.2)
        if (p > 0.4) confetti(ctx, W / 2, H / 2, (p - 0.4) * 1.6, W, H, 60)
        ctx.globalAlpha = Math.max(0, (c - 0.7) / 0.3) ** 1.5
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, W, H)
        break
      }
      case 'tr-glitch': {
        // A burst of glitch peaking at the cut: the screen torn, gone dark,
        // and a giant shocked host face glitching through it.
        const c = 1 - Math.abs(2 * clamp01(k / len) - 1)
        const tick = Math.floor(k * 24)
        scratch = canvasOf(scratch, W, H)
        const sc = scratch.getContext('2d')!
        sc.clearRect(0, 0, W, H)
        sc.drawImage(ctx.canvas, 0, 0)
        for (let i = 0; i < 12; i++) {
          const y = rnd(tick * 7 + i, 3) * H
          const h = (0.02 + rnd(tick * 5 + i, 4) * 0.12) * H
          ctx.drawImage(scratch, 0, y, W, h, (rnd(tick * 3 + i, 5) - 0.5) * 0.5 * W * c, y, W, h)
        }
        rgbSplit(ctx, W, H, 0.04 * c)
        ctx.globalAlpha = Math.max(0, (c - 0.6) / 0.4)
        ctx.fillStyle = '#0b0614'
        ctx.fillRect(0, 0, W, H)
        ctx.globalAlpha = 1
        if (c > 0.55) {
          const id = tick % 4 < 2 ? rhs('shocked') : lhs('shocked')
          const s = H * 0.9 * (0.9 + 0.1 * rnd(tick, 31))
          const off = (rnd(tick, 32) - 0.5) * W * 0.04
          ctx.globalCompositeOperation = 'lighter'
          ctx.globalAlpha = 0.7
          tinted(ctx, id, W / 2 + off - s * 0.03, H / 2, s, '#ff2bd6')
          tinted(ctx, id, W / 2 + off + s * 0.03, H / 2, s, '#2bf0ff')
          ctx.globalCompositeOperation = 'source-over'
          ctx.globalAlpha = 1
          head(ctx, id, W / 2 + off, H / 2, s, 0)
          // (torn through: a few slices of it slipped)
          scratch = canvasOf(scratch, W, H)
          sc.clearRect(0, 0, W, H)
          sc.drawImage(ctx.canvas, 0, 0)
          for (let i = 0; i < 4; i++) {
            const y = rnd(tick * 11 + i, 33) * H
            const h = (0.02 + rnd(tick * 13 + i, 34) * 0.06) * H
            ctx.drawImage(scratch, 0, y, W, h, (rnd(tick * 17 + i, 35) - 0.5) * 0.12 * W, y, W, h)
          }
        }
        break
      }
      case 'tr-whip': {
        // A fast pan: the picture smears off to the left with speed lines,
        // the fox shooting across, and the next comes smearing in from the
        // right (squeezed narrow and stretched back: a sideways blur).
        const p = clamp01(k / len)
        const c = 1 - Math.abs(2 * p - 1)
        const dx = (p < 0.5 ? -1 : 1) * c * c * W * 0.6
        const sw = Math.max(8, Math.round(W / (1 + 60 * c * c)))
        small = canvasOf(small, sw, H)
        const sm = small.getContext('2d')!
        sm.imageSmoothingQuality = 'high'
        sm.drawImage(ctx.canvas, 0, 0, sw, H)
        ctx.imageSmoothingEnabled = true
        ctx.drawImage(small, dx, 0, W, H)
        ctx.drawImage(small, dx + (dx < 0 ? W : -W), 0, W, H)
        ctx.fillStyle = 'rgba(255,255,255,0.8)'
        for (let i = 0; i < 26; i++) {
          if (rnd(i, 41) > c) continue
          const y = rnd(i, 42) * H
          const l = W * (0.15 + rnd(i, 43) * 0.4) * c
          const x = ((rnd(i, 44) * W * 2 - k * W * 6) % (W * 2)) + W * 0.5
          ctx.fillRect(x - l, y, l, Math.max(2, H * 0.005 * (1 + rnd(i, 45))))
        }
        // (the fox dashing across, a trail behind)
        const fx = W * 1.3 - p * W * 1.6
        for (let i = 5; i >= 0; i--) head(ctx, rhs('extra'), fx + i * H * 0.12, H * 0.5, H * 0.55, -0.15, i ? 0.12 : 1)
        break
      }
      case 'tr-crash': {
        // The hosts fly in from both sides and crash in the middle: a comic
        // POW, rays, a white hit and the screen shaking; the burst fills the
        // frame at the cut, then they bounce off and it shrinks away.
        const p = clamp01(k / len)
        const c = 1 - Math.abs(2 * p - 1)
        if (p > 0.5) shakePicture(ctx, W, H, 0.05 * c, k)
        const hs = H * 0.62
        if (p > 0.38) {
          const b = c * c
          const R = Math.hypot(W, H) * 0.75
          star(ctx, W / 2, H / 2, R * b, R * b * 0.72, 16, k * 1.5, col(-1), DISCO_INK)
          star(ctx, W / 2, H / 2, R * b * 0.72, R * b * 0.52, 16, -k * 1.5, '#ffe14d', null)
          star(ctx, W / 2, H / 2, R * b * 0.42, R * b * 0.3, 12, k * 3, '#fff', null)
          rays(ctx, W, H, W / 2, H / 2, 30, c, DISCO_INK)
        }
        if (p < 0.5) {
          const q = p / 0.5
          const e = q * q * (3 - 2 * q)
          head(ctx, lhs('shocked'), -hs + (W / 2 - hs * 0.3 + hs) * e, H * 0.52, hs, e * 0.3)
          head(ctx, rhs('shocked'), W + hs - (W / 2 - hs * 0.3 + hs) * e, H * 0.52, hs, -e * 0.3)
          // (a third host drops in from the top into the pile)
          if (cast.length > 2) head(ctx, nth(1, 'shocked'), W / 2, -hs + (H * 0.42 + hs) * e, hs * 0.9, 0)
          rays(ctx, W, H, W / 2, H / 2, 40, q, 'rgba(255,255,255,0.85)')
        }
        if (p >= 0.5) {
          const q = (p - 0.5) / 0.5
          const e = backOut(q)
          head(ctx, lhs('lol'), W / 2 - hs * 0.3 - W * 0.6 * e, H * 0.52 - H * 0.5 * q * (1 - q) * 2, hs * (1 - 0.3 * q), -q * 3)
          head(ctx, rhs('lol'), W / 2 + hs * 0.3 + W * 0.6 * e, H * 0.52 - H * 0.5 * q * (1 - q) * 2, hs * (1 - 0.3 * q), q * 3)
          if (cast.length > 2) head(ctx, nth(1, 'lol'), W / 2, H * 0.42 - (H * 0.42 + hs) * e, hs * 0.9 * (1 - 0.3 * q), q * 2)
        }
        ctx.globalAlpha = Math.max(0, 1 - Math.abs(p - 0.5) / 0.06)
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, W, H)
        break
      }
      case 'tr-burst': {
        // A burst of the hosts' faces: dozens fly out of the middle,
        // spinning and growing, till they and a purple glow cover the frame
        // at the cut, then scatter off the edges.
        const p = clamp01(k / len)
        const c = 1 - Math.abs(2 * p - 1)
        const grd = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2)
        grd.addColorStop(0, `rgba(255,138,61,${Math.min(1, c * 1.3)})`)
        grd.addColorStop(0.5, `rgba(138,108,255,${Math.min(1, c * 1.3)})`)
        grd.addColorStop(1, `rgba(42,21,80,${Math.min(1, c * 1.3)})`)
        ctx.fillStyle = grd
        ctx.fillRect(0, 0, W, H)
        rays(ctx, W, H, W / 2, H / 2, 36, c, 'rgba(255,255,255,0.5)')
        const ids = ['lol', 'lol', 'shocked', 'shocked', 'extra', 'extra', 'eyeroll', 'speechless'].map((e, i) => nth(i, e))
        const R = Math.hypot(W, H) * 0.75
        for (let i = 0; i < 46; i++) {
          const a = rnd(i, 51) * Math.PI * 2
          const sp = 0.4 + rnd(i, 52) * 0.8
          const d = R * Math.min(1.4, p * sp * 1.6)
          const s = H * (0.12 + rnd(i, 53) * 0.22) * (0.4 + p * 1.2)
          head(ctx, ids[i % ids.length], W / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d * 0.8, s, (rnd(i, 54) - 0.5) * 8 * p)
        }
        const b = backOut(clamp01(c * 1.6))
        head(ctx, p < 0.5 ? lhs('lol') : rhs('lol'), W / 2, H / 2, H * 0.55 * b * (0.6 + 0.4 * c), 0)
        break
      }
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
      case 'heartbeat': {
        // two thumps a beat, the picture jumping closer, the edges flushing red
        const p = (k % 0.75) / 0.75
        const pulse = Math.max(Math.exp(-((p / 0.07) ** 2)), 0.7 * Math.exp(-(((p - 0.25) / 0.07) ** 2)), Math.exp(-(((p - 1) / 0.07) ** 2))) * ramp(k, len, 0.2)
        movePicture(ctx, W, H, 1 + 0.07 * g * pulse, 0, 0, 0)
        vignetteFill(ctx, W, H, `rgba(170,0,20,${0.55 * g * pulse})`, 0.4)
        break
      }
      case 'closeup': {
        // A quick push in on one face (a reaction shot from a fixed
        // camera): there in 0.25 s, held, eased back out over the last 0.45 s.
        const e = k < 0.25 ? 1 - (1 - k / 0.25) ** 3 : k > len - 0.45 ? Math.max(0, (len - k) / 0.45) ** 2 : 1
        const z = 1 + 0.35 * g * e
        const f = s.focus ?? { x: 0.5, y: 0.5 }
        // (the face toward the middle, as far as the picture still fills the frame)
        const lim = ((z - 1) * W) / 2
        const limY = ((z - 1) * H) / 2
        const dx = Math.max(-lim, Math.min(lim, -z * (f.x - 0.5) * W))
        const dy = Math.max(-limY, Math.min(limY, -z * (f.y - 0.5) * H))
        movePicture(ctx, W, H, z, dx, dy, 0)
        break
      }
      case 'zoom3': {
        // Variety-show "shock" zoom: three hard cuts in, each closer
        // (toward the face, if one is set), held, then straight back.
        const step = k < len * 0.85 ? Math.min(3, 1 + Math.floor(k / (len * 0.22))) : 0
        const z = 1 + 0.17 * g * step
        const f = s.focus ?? { x: 0.5, y: 0.42 }
        const lim = ((z - 1) * W) / 2
        const limY = ((z - 1) * H) / 2
        movePicture(ctx, W, H, z, Math.max(-lim, Math.min(lim, -z * (f.x - 0.5) * W)), Math.max(-limY, Math.min(limY, -z * (f.y - 0.5) * H)), 0)
        break
      }
      case 'tremble': {
        // Nervous: a fast small jitter while the picture creeps in.
        const a = g * ramp(k, len, 0.15)
        const z = 1 + 0.02 * a + 0.06 * g * Math.min(1, k / len)
        movePicture(ctx, W, H, z, (Math.sin(k * 97) + Math.sin(k * 143) * 0.6) * 0.004 * W * a, Math.cos(k * 113) * 0.004 * H * a, Math.sin(k * 71) * 0.004 * a)
        break
      }
      case 'dolly': {
        const p = Math.min(1, k / len)
        movePicture(ctx, W, H, 1 + 0.16 * g * p * p * (3 - 2 * p), 0, 0, 0)
        break
      }
      case 'spin': {
        const p = Math.min(1, k / len)
        const e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2
        const rot = e * Math.PI * 2
        const co = Math.abs(Math.cos(rot))
        const si = Math.abs(Math.sin(rot))
        // (zoomed enough that the turned picture still fills the frame)
        const cover = Math.max((W * co + H * si) / W, (W * si + H * co) / H)
        movePicture(ctx, W, H, Math.max(cover, 1 + 0.3 * g * Math.sin(Math.PI * p)), 0, 0, rot)
        break
      }
      case 'thunder': {
        const a = ramp(k, len, 0.2) * g
        ctx.fillStyle = `rgba(0,8,25,${0.4 * a})`
        ctx.fillRect(0, 0, W, H)
        const f = Math.max(Math.exp(-(((k - 0.05) / 0.04) ** 2)), 0.8 * Math.exp(-(((k - 0.3) / 0.05) ** 2)))
        if (f > 0.02) {
          ctx.globalAlpha = Math.min(1, f * g * 0.6)
          ctx.fillStyle = '#dfe8ff'
          ctx.globalCompositeOperation = 'screen'
          ctx.fillRect(0, 0, W, H)
          ctx.globalCompositeOperation = 'source-over'
          bolt(ctx, W, H, f * g, Math.floor(k > 0.18 ? 2 : 1))
        }
        break
      }
      case 'horror': {
        const a = ramp(k, len, 0.4) * g
        ctx.globalCompositeOperation = 'saturation'
        ctx.globalAlpha = a * 0.75
        ctx.fillStyle = '#808080'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'color'
        ctx.globalAlpha = a * 0.35
        ctx.fillStyle = '#2f6e5e'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'source-over'
        // (the light failing now and then)
        const tick = Math.floor(k * 10)
        const out = rnd(tick, 21) > 0.82 ? 0.55 : 0.12 + 0.1 * rnd(tick, 22)
        ctx.globalAlpha = a * out
        ctx.fillStyle = '#000'
        ctx.fillRect(0, 0, W, H)
        ctx.globalAlpha = 1
        vignetteFill(ctx, W, H, `rgba(0,0,0,${0.92 * a})`, 0.25)
        break
      }
      case 'sinister': {
        const a = ramp(k, len, 0.4) * g
        ctx.globalCompositeOperation = 'multiply'
        ctx.globalAlpha = a * 0.55
        ctx.fillStyle = '#6b3fb0'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
        for (const side of [0, 1]) {
          const gr = ctx.createLinearGradient(side ? W : 0, 0, side ? W * 0.55 : W * 0.45, 0)
          gr.addColorStop(0, `rgba(5,0,15,${0.8 * a})`)
          gr.addColorStop(1, 'rgba(5,0,15,0)')
          ctx.fillStyle = gr
          ctx.fillRect(0, 0, W, H)
        }
        break
      }
      case 'pink': {
        const a = ramp(k, len, 0.5) * g
        const sw = Math.max(4, Math.round(W / 10))
        const sh = Math.max(4, Math.round(H / 10))
        small = canvasOf(small, sw, sh)
        const sc = small.getContext('2d')!
        sc.drawImage(ctx.canvas, 0, 0, sw, sh)
        ctx.imageSmoothingEnabled = true
        ctx.globalCompositeOperation = 'screen'
        ctx.globalAlpha = a * 0.45
        ctx.drawImage(small, 0, 0, W, H)
        ctx.globalAlpha = a * 0.3
        ctx.fillStyle = '#ff7fb0'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
        vignetteFill(ctx, W, H, `rgba(255,150,200,${0.5 * a})`, 0.45)
        break
      }
      case 'fire': {
        const a = ramp(k, len, 0.2) * g
        const fl = 0.75 + 0.25 * Math.sin(k * 23) * Math.sin(k * 7)
        movePicture(ctx, W, H, 1 + 0.012 * a, Math.sin(k * 47) * 0.006 * W * a, Math.cos(k * 39) * 0.004 * H * a, 0)
        ctx.globalCompositeOperation = 'multiply'
        ctx.globalAlpha = a * 0.35
        ctx.fillStyle = '#ff5030'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
        vignetteFill(ctx, W, H, `rgba(200,20,0,${0.75 * a * fl})`, 0.35)
        const gr = ctx.createLinearGradient(0, H, 0, H * 0.6)
        gr.addColorStop(0, `rgba(255,120,0,${0.55 * a * fl})`)
        gr.addColorStop(1, 'rgba(255,60,0,0)')
        ctx.globalCompositeOperation = 'screen'
        ctx.fillStyle = gr
        ctx.fillRect(0, 0, W, H)
        break
      }
      case 'speedlines': {
        // manga focus lines, redrawn 12 times a second
        const a = ramp(k, len, 0.1) * g
        const tick = Math.floor(k * 12)
        const R = Math.hypot(W, H) * 0.6
        const S = Math.min(W, H)
        ctx.fillStyle = `rgba(255,255,255,${0.9 * a})`
        for (let i = 0; i < 90; i++) {
          if (rnd(tick * 101 + i, 31) < 0.3) continue
          const ang = ((i + rnd(tick * 7 + i, 32)) / 90) * Math.PI * 2
          const r0 = (0.62 + rnd(tick * 3 + i, 33) * 0.35) * 0.5
          const w = S * (0.004 + rnd(i, tick) * 0.014)
          const x0 = W / 2 + Math.cos(ang) * W * r0
          const y0 = H / 2 + Math.sin(ang) * H * r0
          const nx = -Math.sin(ang) * w
          const ny = Math.cos(ang) * w
          ctx.beginPath()
          ctx.moveTo(x0, y0)
          ctx.lineTo(W / 2 + Math.cos(ang) * R + nx, H / 2 + Math.sin(ang) * R + ny)
          ctx.lineTo(W / 2 + Math.cos(ang) * R - nx, H / 2 + Math.sin(ang) * R - ny)
          ctx.closePath()
          ctx.fill()
        }
        break
      }
      default:
        particles(ctx, s.kind, k, len, W, H, g)
    }
    ctx.restore()
  }
}

/** A soft frame of `color` around the edges (the centre `clear` of the radius left alone). */
function vignetteFill(ctx: CanvasRenderingContext2D, W: number, H: number, color: string, clear: number) {
  const r = Math.hypot(W, H) / 2
  const gr = ctx.createRadialGradient(W / 2, H / 2, r * clear, W / 2, H / 2, r)
  gr.addColorStop(0, color.replace(/[\d.]+\)$/, '0)'))
  gr.addColorStop(1, color)
  ctx.fillStyle = gr
  ctx.fillRect(0, 0, W, H)
}

/** A forked lightning bolt from the top of the frame. */
function bolt(ctx: CanvasRenderingContext2D, W: number, H: number, a: number, seed: number) {
  ctx.save()
  ctx.globalAlpha = Math.min(1, a)
  ctx.strokeStyle = '#f4f8ff'
  ctx.shadowColor = '#9cc4ff'
  ctx.shadowBlur = W * 0.03
  ctx.lineJoin = 'round'
  const branch = (x: number, y: number, dir: number, w: number, depth: number, salt: number) => {
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let i = 0; i < 9 && y < H * 0.85; i++) {
      x += (rnd(salt + i, seed) - 0.5 + dir * 0.25) * W * 0.12
      y += H * (0.05 + rnd(salt + i, seed + 1) * 0.05)
      ctx.lineTo(x, y)
      if (depth < 1 && rnd(salt + i, seed + 2) > 0.75) {
        ctx.stroke()
        branch(x, y, rnd(salt, i) > 0.5 ? 1 : -1, w * 0.5, depth + 1, salt * 7 + i)
        ctx.lineWidth = w
        ctx.beginPath()
        ctx.moveTo(x, y)
      }
    }
    ctx.stroke()
  }
  branch(W * (0.3 + rnd(seed, 40) * 0.4), 0, 0, Math.max(2, W * 0.008), 0, 13)
  ctx.restore()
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
  rain: { n: 130 },
  bokeh: { n: 18 },
  laugh: { n: 20, glyphs: ['😂', '🤣'] },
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
  if (kind === 'rain') {
    ctx.globalCompositeOperation = 'multiply'
    ctx.globalAlpha = a * 0.3
    ctx.fillStyle = '#7d96c8'
    ctx.fillRect(0, 0, W, H)
    ctx.globalCompositeOperation = 'source-over'
  }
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
      case 'rain': {
        const speed = 1.4 + r1 * 0.8
        const y = ((r0 + k * speed) % 1.2) - 0.1
        const x = r2 * 1.1 - 0.05 + y * 0.06
        const l = S * (0.04 + r3 * 0.05)
        ctx.globalAlpha = a * (0.35 + 0.4 * r3)
        ctx.strokeStyle = '#dce8ff'
        ctx.lineWidth = Math.max(1, S * 0.0025)
        ctx.beginPath()
        ctx.moveTo(x * W, y * H)
        ctx.lineTo(x * W - l * 0.12, y * H + l)
        ctx.stroke()
        break
      }
      case 'bokeh': {
        const x = (r2 + Math.sin(k * 0.3 + i) * 0.04) * W
        const y = (r0 + Math.cos(k * 0.25 + i * 2) * 0.04) * H
        const rad = S * (0.05 + r3 * 0.08)
        const c = r1 > 0.5 ? '255,214,150' : '255,170,210'
        const gr = ctx.createRadialGradient(x, y, 0, x, y, rad)
        gr.addColorStop(0, `rgba(${c},0.5)`)
        gr.addColorStop(0.7, `rgba(${c},0.32)`)
        gr.addColorStop(1, `rgba(${c},0)`)
        ctx.globalCompositeOperation = 'screen'
        ctx.globalAlpha = a * (0.6 + 0.4 * Math.sin(k * (1 + r3) + i))
        ctx.fillStyle = gr
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
        ctx.globalCompositeOperation = 'source-over'
        break
      }
      case 'laugh': {
        const speed = 0.25 + r1 * 0.2
        const y = ((r0 + k * speed) % 1.2) - 0.1
        const x = r2
        const size = S * (0.09 + r3 * 0.08)
        ctx.translate(x * W, y * H)
        ctx.rotate(Math.sin(k * 3 + i) * 0.4)
        ctx.drawImage(glyph(spec.glyphs![i % spec.glyphs!.length]), -size / 2, -size / 2, size, size)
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

// ---- Transition helpers ----------------------------------------------------------

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
/** Overshoots a little and settles: a pop. */
const backOut = (x: number) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2
const DISCO_INK = '#241a3d'

// Who the transitions show: the clip's cast, left to right.
const DUO: Host[] = ['husky', 'fox']
let cast: Host[] = DUO
/** The leftmost / rightmost host's reaction `e` (e.g. lol), as a sprite id. */
const lhs = (e: string) => `${cast[0]}-${e}`
const rhs = (e: string) => `${cast[cast.length - 1]}-${e}`
/** Host `i` (going round the cast)'s reaction `e`. */
const nth = (i: number, e: string) => `${cast[i % cast.length]}-${e}`
/** Host `i`'s colour, bold or light (negative: from the right). */
const hostAt = (i: number) => cast[((i % cast.length) + cast.length) % cast.length]
const col = (i: number) => HOST_COLOR[hostAt(i)][0]
const light = (i: number) => HOST_COLOR[hostAt(i)][1]

// The hosts' pixel heads (show/avatars.ts), drawn once each at their
// reaction's end pose.
const sprites = new Map<string, HTMLCanvasElement>()
function sprite(id: string) {
  let s = sprites.get(id)
  if (!s) {
    s = hostCanvas(id, REACTIONS[id]?.len ?? 0, 256)
    sprites.set(id, s)
  }
  return s
}
/** A host's head (`id`: a reaction, e.g. fox-lol) `size` across at x, y. */
function head(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, rot = 0, alpha = 1) {
  if (size < 2) return
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(sprite(id), -size / 2, -size / 2, size, size)
  ctx.restore()
}
let tint: HTMLCanvasElement | null = null
/** A head as a flat colour silhouette (for an RGB-split ghost). */
function tinted(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, color: string) {
  tint = canvasOf(tint, 256, 256)
  const t = tint.getContext('2d')!
  t.globalCompositeOperation = 'source-over'
  t.clearRect(0, 0, 256, 256)
  t.drawImage(sprite(id), 0, 0)
  t.globalCompositeOperation = 'source-in'
  t.fillStyle = color
  t.fillRect(0, 0, 256, 256)
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(tint, x - size / 2, y - size / 2, size, size)
  ctx.restore()
}
/** A comic starburst: `n` points between radii r1 (out) and r2 (in). */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, r1: number, r2: number, n: number, rot: number, fill: string, stroke: string | null) {
  if (r1 < 1) return
  ctx.beginPath()
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1
    const a = rot + (i * Math.PI) / n
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = Math.max(3, r1 * 0.03)
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
}
/** Manga speed lines rushing in toward x, y (`a`: 0..1, how many and how far). */
function rays(ctx: CanvasRenderingContext2D, W: number, H: number, x: number, y: number, n: number, a: number, color: string) {
  if (a <= 0.01) return
  const R = Math.hypot(W, H)
  ctx.fillStyle = color
  for (let i = 0; i < n; i++) {
    if (rnd(i, 61) > a) continue
    const ang = (i / n) * Math.PI * 2 + rnd(i, 62) * 0.1
    const w = 0.012 + rnd(i, 63) * 0.02
    const inner = R * (0.55 - 0.3 * a) * (0.8 + rnd(i, 64) * 0.4)
    ctx.beginPath()
    ctx.moveTo(x + Math.cos(ang - w) * R, y + Math.sin(ang - w) * R)
    ctx.lineTo(x + Math.cos(ang + w) * R, y + Math.sin(ang + w) * R)
    ctx.lineTo(x + Math.cos(ang) * inner, y + Math.sin(ang) * inner)
    ctx.closePath()
    ctx.fill()
  }
}
function heartPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.moveTo(cx, cy + r * 0.6)
  ctx.bezierCurveTo(cx - r * 1.1, cy - r * 0.1, cx - r * 0.55, cy - r * 0.95, cx, cy - r * 0.45)
  ctx.bezierCurveTo(cx + r * 0.55, cy - r * 0.95, cx + r * 1.1, cy - r * 0.1, cx, cy + r * 0.6)
}
/** A mirror ball, its tiles glinting as it turns. */
function discoBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, k: number) {
  ctx.strokeStyle = '#ccc'
  ctx.lineWidth = Math.max(2, r * 0.04)
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.lineTo(x, y - r * 4)
  ctx.stroke()
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = '#8d8aa6'
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
  const t = r / 4
  for (let i = 0, j = 0; i < 8; i++)
    for (let m = 0; m < 8; m++, j++) {
      const v = 0.5 + 0.5 * Math.sin(k * 10 + rnd(j, 71) * 6)
      ctx.fillStyle = `rgb(${180 + 75 * v},${180 + 75 * v},${200 + 55 * v})`
      ctx.fillRect(x - r + m * t + 1, y - r + i * t + 1, t - 2, t - 2)
    }
  ctx.restore()
}
/** Confetti flung out from x, y (`q`: 0..1 how far it's flown). */
function confetti(ctx: CanvasRenderingContext2D, x: number, y: number, q: number, W: number, H: number, n: number) {
  const cols = ['#ff3da6', '#3dd6ff', '#ffe14d', '#8a6cff', '#ff8a3d', '#fff']
  for (let i = 0; i < n; i++) {
    const a = rnd(i, 81) * Math.PI * 2
    const d = Math.hypot(W, H) * 0.6 * q * (0.4 + rnd(i, 82))
    const s = H * 0.02 * (0.6 + rnd(i, 83))
    ctx.save()
    ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8 + H * 0.3 * q * q)
    ctx.rotate(q * 12 * (rnd(i, 84) - 0.5))
    ctx.fillStyle = cols[i % cols.length]
    ctx.fillRect(-s / 2, -s / 4, s, s / 2)
    ctx.restore()
  }
}
/** Shakes the picture itself (the hit after an impact), `a` of the frame. */
function shakePicture(ctx: CanvasRenderingContext2D, W: number, H: number, a: number, k: number) {
  if (a <= 0.001) return
  movePicture(ctx, W, H, 1 + a * 2, Math.sin(k * 71) * a * W, Math.cos(k * 57) * a * H, Math.sin(k * 43) * a * 0.5)
}
