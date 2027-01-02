import { cardImage, type CardSpec } from '../show/card'
import { HOSTS, REACTIONS, hostCanvas, type Host } from '../show/avatars'
import { faceOf } from '../show/speakers'
import type { EmotionId } from '../show/emotions'
import { artFrames, artStill, emojiCanvas, findArt, photoSticker, textCanvas, textReady } from '../stickers'

// Text and stickers laid over a video, each for a stretch of time: where it
// sits (a center, a width as a fraction of the frame's width, a rotation —
// as photo stickers), when it shows, and how it comes in, moves while it's
// on, and goes out. The same drawing serves the preview and the export, so
// what's seen while editing is what's written.

export type InAnim = 'none' | 'fade' | 'pop' | 'slide' | 'drop' | 'zoom' | 'wipe'
export type OutAnim = 'none' | 'fade' | 'pop' | 'slide' | 'wipe'
export type LoopAnim = 'none' | 'pulse' | 'wiggle' | 'float' | 'beat' | 'spin' | 'swing' | 'flicker' | 'bounce'

export const IN_ANIMS: { id: InAnim; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade' },
  { id: 'pop', label: 'Pop' },
  { id: 'slide', label: 'Slide up' },
  { id: 'drop', label: 'Drop' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'wipe', label: 'Typewriter' },
]
export const OUT_ANIMS: { id: OutAnim; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade' },
  { id: 'pop', label: 'Pop' },
  { id: 'slide', label: 'Slide down' },
  { id: 'wipe', label: 'Wipe' },
]
export const LOOP_ANIMS: { id: LoopAnim; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'wiggle', label: 'Wiggle' },
  { id: 'float', label: 'Float' },
  { id: 'beat', label: 'Heartbeat' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'swing', label: 'Swing' },
  { id: 'spin', label: 'Spin' },
  { id: 'flicker', label: 'Twinkle' },
]

/** Stickers that move on their own while they're on (the art's own
 *  motion): added with this loop. */
export const ART_LOOP: Record<string, LoopAnim> = {
  heart: 'beat',
  sparkle: 'flicker',
  star: 'spin',
  crown: 'swing',
  bow: 'swing',
  flower: 'spin',
  cloud: 'float',
  bolt: 'flicker',
  rainbow: 'pulse',
  cherry: 'swing',
  butterfly: 'float',
  paw: 'bounce',
  fire: 'flicker',
  note: 'bounce',
  shades: 'bounce',
  lips: 'beat',
  wow: 'wiggle',
  love: 'beat',
  omg: 'wiggle',
  cute: 'bounce',
  live: 'pulse',
  rec: 'flicker',
  like: 'beat',
  follow: 'bounce',
  bell: 'swing',
  subscribe: 'pulse',
  chat: 'float',
  gift: 'wiggle',
  hot: 'flicker',
  new: 'pulse',
  swipe: 'float',
  pin: 'bounce',
  soundon: 'pulse',
  '666': 'bounce',
  haha: 'wiggle',
  xiaosi: 'wiggle',
  jue: 'pulse',
  pofang: 'wiggle',
  yyds: 'beat',
  lol: 'wiggle',
  pow: 'pulse',
  boomword: 'pulse',
  huh: 'swing',
  excl: 'bounce',
  arrow: 'bounce',
  focus: 'pulse',
  sweat: 'float',
  anger: 'beat',
  blush: 'pulse',
  shine: 'flicker',
  zzz: 'float',
}

/** What an overlay was made from: enough to make it again (a saved draft
 *  keeps this, not the bitmap). */
export type OverlaySource = { type: 'text'; text: string; style: string; who?: string; mood?: EmotionId } | { type: 'art'; id: string } | { type: 'emoji'; char: string } | { type: 'photo'; blob: Blob } | { type: 'card'; card: CardSpec }

export interface Overlay {
  id: number
  src: OverlaySource
  img: CanvasImageSource
  /** An animated sticker's frames: the bitmap `t` seconds after it starts. */
  frame?: (t: number) => CanvasImageSource
  /** height / width of the bitmap */
  ratio: number
  /** center, normalized to the frame */
  x: number
  y: number
  /** width as a fraction of the frame width */
  w: number
  rot: number
  /** seconds, in the source video's own time */
  start: number
  end: number
  animIn: InAnim
  animOut: OutAnim
  loop: LoopAnim
  /** Following a person's face: their id, and where it sits from the
   *  face's centre and how wide (in face widths / heights). */
  follow?: Follow | null
  /** Keyframes: where it is at given times (source seconds), eased in
   *  between. With none, it stays where x, y, w, rot put it. */
  keys?: Key[]
  /** Made by auto captions (removed together, made again together). */
  caption?: boolean
  /** Which caption line it's (part of): its bursts change speaker together. */
  line?: number
  /** What the speech model heard in that line's voice: a mood (HAPPY) and a
   *  sound (Laughter). The animal heads' faces are checked against it. */
  heard?: { mood?: string; event?: string }
  /** Made by the show's auto edit (cleared together when it runs again). */
  auto?: boolean
  /** Shown only in the cold open (its title), not when that part plays again. */
  intro?: boolean
}

export interface Key {
  t: number
  x: number
  y: number
  w: number
  rot: number
}

/** Two keyframes this close (seconds) are the same one. */
export const KEY_SNAP = 0.06

const smooth = (u: number) => u * u * (3 - 2 * u)

/** Its own place at `t`: from the keyframes, if it has any. */
function keyed(o: Overlay, t: number): { x: number; y: number; w: number; rot: number } {
  const ks = o.keys
  if (!ks?.length) return o
  if (t <= ks[0].t) return ks[0]
  const last = ks[ks.length - 1]
  if (t >= last.t) return last
  let i = 0
  while (i + 1 < ks.length && ks[i + 1].t <= t) i++
  const a = ks[i]
  const b = ks[i + 1]
  const u = smooth((t - a.t) / Math.max(1e-6, b.t - a.t))
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, w: a.w + (b.w - a.w) * u, rot: a.rot + (b.rot - a.rot) * u }
}

/** Sets (or adds) the keyframe at `t`. */
export function withKey(o: Overlay, t: number, pose: { x: number; y: number; w: number; rot: number }): Key[] {
  const ks = (o.keys ?? []).filter((k) => Math.abs(k.t - t) > KEY_SNAP)
  ks.push({ t, x: pose.x, y: pose.y, w: pose.w, rot: pose.rot })
  return ks.sort((a, b) => a.t - b.t)
}

export interface Follow {
  id: number
  ox: number
  oy: number
  fw: number
}

/** A face box (normalized to the frame). */
export type FaceBox = { x0: number; y0: number; x1: number; y1: number }
/** Where person `id`'s face is at `t` (null: not on screen). */
export type FaceAt = (id: number, t: number) => FaceBox | null

/** Where an overlay is at `t`: its own place, or — following a face —
 *  that face's, kept at the same offset and size to it. null: the face
 *  isn't there. */
export function placeAt(o: Overlay, t: number, faceAt?: FaceAt): { x: number; y: number; w: number; rot: number } | null {
  const k = keyed(o, t)
  if (!o.follow || !faceAt) return { x: k.x, y: k.y, w: k.w, rot: k.rot }
  const b = faceAt(o.follow.id, t)
  if (!b) return null
  const fw = b.x1 - b.x0
  const fh = b.y1 - b.y0
  return { x: (b.x0 + b.x1) / 2 + o.follow.ox * fw, y: (b.y0 + b.y1) / 2 + o.follow.oy * fh, w: o.follow.fw * fw, rot: k.rot }
}

/** Ties an overlay at (x, y, w) to the face in `b`. */
export function followFrom(id: number, x: number, y: number, w: number, b: FaceBox): Follow {
  const fw = Math.max(1e-3, b.x1 - b.x0)
  const fh = Math.max(1e-3, b.y1 - b.y0)
  return { id, ox: (x - (b.x0 + b.x1) / 2) / fw, oy: (y - (b.y0 + b.y1) / 2) / fh, fw: w / fw }
}

/** Shortest an overlay can be, seconds. */
export const MIN_LEN = 0.2
/** A new overlay's length, seconds. */
export const NEW_LEN = 3

let nextId = 1
export const newOverlayId = () => nextId++
/** (after restoring a draft: new ids carry on past the restored ones) */
export const reserveOverlayIds = (ids: number[]) => void (nextId = Math.max(nextId, ...ids.map((i) => i + 1)))

/** The bitmap for an overlay's source. */
export async function overlayImage(src: OverlaySource): Promise<{ img: CanvasImageSource; ratio: number; frame?: (t: number) => CanvasImageSource }> {
  let img: CanvasImageSource
  let ratio: number
  if (src.type === 'art') {
    const a = findArt(src.id)
    const anim = await artFrames(a)
    if (anim) return { img: anim.frame(0), ratio: anim.ratio, frame: anim.frame }
  }
  if (src.type === 'card') return cardImage(src.card)
  if (src.type === 'text') {
    await textReady(src.text, src.style)
    const c = src.who ? withAvatar(textCanvas(src.text, src.style), src.who, src.mood) : textCanvas(src.text, src.style)
    img = c
    ratio = c.height / c.width
  } else if (src.type === 'emoji') {
    img = emojiCanvas(src.char)
    ratio = 1
  } else if (src.type === 'art') {
    ;({ img, ratio } = await artStill(findArt(src.id)))
  } else {
    const c = await photoSticker(src.blob instanceof File ? src.blob : new File([src.blob], 'photo', { type: src.blob.type }))
    img = c
    ratio = c.height / c.width
  }
  return { img, ratio }
}

const isHost = (who: string): who is Host => (HOSTS as string[]).includes(who)

/** A speaker's avatar (a caption's `who`: a host, whose pixel head it is,
 *  or an emoji), `d` px across, on its own (no frame round it), its face
 *  in `mood` (a host's reaction, held at its end; the emoji's family face). */
export function avatarBadge(who: string, d: number, mood?: EmotionId | null): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = d
  const ctx = c.getContext('2d')!
  const f = faceOf(who, mood, HOSTS)
  if ('reaction' in f) {
    ctx.imageSmoothingEnabled = false
    const r = REACTIONS[f.reaction] ?? REACTIONS[who]
    ctx.drawImage(hostCanvas(REACTIONS[f.reaction] ? f.reaction : who, r.len, 256), 0, 0, d, d)
  } else ctx.drawImage(emojiCanvas(f.emoji), 0, 0, d, d)
  return c
}

/** Caption text (textCanvas: 120 px letters) with its speaker's avatar in
 *  front of it, a little taller than the letters, a small gap before where
 *  the letters (their outline and shadow too) begin. */
function withAvatar(text: HTMLCanvasElement, who: string, mood?: EmotionId): HTMLCanvasElement {
  const d = 170
  const gap = 14
  const { data, width, height } = text.getContext('2d')!.getImageData(0, 0, text.width, text.height)
  let ink = 0
  find: for (; ink < width; ink++) for (let y = 0; y < height; y++) if (data[(y * width + ink) * 4 + 3] > 24) break find
  const left = Math.max(0, ink - d - gap)
  const shift = d + gap - ink + left
  const c = document.createElement('canvas')
  c.width = text.width + Math.max(0, shift)
  c.height = Math.max(text.height, d + 40)
  const ctx = c.getContext('2d')!
  ctx.drawImage(text, Math.max(0, shift), (c.height - text.height) / 2)
  ctx.drawImage(avatarBadge(who, d, mood), left, (c.height - d) / 2)
  return c
}

/** A label for the timeline. */
export function overlayLabel(o: Pick<Overlay, 'src'>) {
  const s = o.src
  return s.type === 'text' ? (s.who && !isHost(s.who) ? `${(faceOf(s.who, s.mood, HOSTS) as { emoji: string }).emoji} ${s.text}` : s.text) : s.type === 'emoji' ? s.char : s.type === 'art' ? findArt(s.id).label : s.type === 'card' ? `Card: ${s.card.reveal?.title || s.card.text || 'B-roll'}` : 'Photo'
}

/** Rows for the timeline: overlays that overlap in time go on separate
 *  rows (the first row each fits in, in start order). */
export function lanesOf(list: Overlay[]): { lane: Map<number, number>; count: number } {
  const ends: number[] = []
  const lane = new Map<number, number>()
  for (const o of [...list].sort((a, b) => a.start - b.start || a.id - b.id)) {
    let i = ends.findIndex((e) => e <= o.start + 1e-6)
    if (i < 0) i = ends.length
    ends[i] = o.end
    lane.set(o.id, i)
  }
  return { lane, count: ends.length }
}

const easeOut = (x: number) => 1 - Math.pow(1 - x, 3)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
function backOut(x: number) {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}
function bounceOut(x: number) {
  const n1 = 7.5625
  const d1 = 2.75
  if (x < 1 / d1) return n1 * x * x
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375
  return n1 * (x -= 2.625 / d1) * x + 0.984375
}

/** How an overlay looks at time `t`: null when it isn't on. */
export function poseAt(o: Overlay, t: number) {
  if (t < o.start || t >= o.end) return null
  const len = o.end - o.start
  const dIn = o.animIn === 'wipe' ? Math.min(len * 0.6, 0.12 * Math.max(4, o.src.type === 'text' ? o.src.text.length : 4)) : Math.min(0.45, len / 2)
  const dOut = Math.min(0.35, len / 2)
  const pi = clamp01((t - o.start) / dIn)
  const po = clamp01((o.end - t) / dOut)
  let alpha = 1
  let scale = 1
  let dx = 0
  let dy = 0
  let rot = 0
  /** 0..1 of the width shown, from the left */
  let reveal = 1
  /** 0..1 of the width hidden, from the left */
  let hide = 0
  if (pi < 1) {
    switch (o.animIn) {
      case 'fade':
        alpha *= easeOut(pi)
        break
      case 'pop':
        scale *= Math.max(0.01, backOut(pi))
        alpha *= clamp01(pi * 3)
        break
      case 'slide':
        dy += (1 - easeOut(pi)) * 0.08
        alpha *= easeOut(pi)
        break
      case 'drop':
        dy -= (1 - bounceOut(pi)) * 0.25
        alpha *= clamp01(pi * 4)
        break
      case 'zoom':
        scale *= 1 + (1 - easeOut(pi)) * 1.5
        alpha *= easeOut(pi)
        break
      case 'wipe':
        reveal = pi
        break
    }
  }
  if (po < 1) {
    switch (o.animOut) {
      case 'fade':
        alpha *= easeOut(po)
        break
      case 'pop':
        scale *= Math.max(0.01, easeOut(po))
        break
      case 'slide':
        dy += (1 - easeOut(po)) * 0.08
        alpha *= easeOut(po)
        break
      case 'wipe':
        hide = 1 - po
        break
    }
  }
  const k = t - o.start
  switch (o.loop) {
    case 'pulse':
      scale *= 1 + 0.06 * Math.sin(k * Math.PI * 2 * 1.2)
      break
    case 'wiggle':
      rot += 0.07 * Math.sin(k * Math.PI * 2 * 2.2)
      break
    case 'float':
      dy += 0.012 * Math.sin(k * Math.PI * 2 * 0.7)
      break
    case 'beat': {
      // (two quick beats, then a rest)
      const ph = (k * 1.1) % 1
      scale *= 1 + 0.12 * (Math.exp(-(((ph - 0.1) / 0.05) ** 2)) + 0.7 * Math.exp(-(((ph - 0.3) / 0.05) ** 2)))
      break
    }
    case 'spin':
      rot += k * Math.PI * 0.9
      break
    case 'swing':
      rot += 0.22 * Math.sin(k * Math.PI * 2 * 0.9)
      break
    case 'flicker':
      alpha *= 0.65 + 0.35 * Math.abs(Math.sin(k * 7.3) * Math.sin(k * 3.1 + 1))
      scale *= 1 + 0.05 * Math.sin(k * 9)
      break
    case 'bounce':
      dy -= 0.025 * Math.abs(Math.sin(k * Math.PI * 1.6))
      break
  }
  return { alpha, scale, dx, dy, rot, reveal, hide }
}

const STILL = { alpha: 1, scale: 1, dx: 0, dy: 0, rot: 0, reveal: 1, hide: 0 }

/** Draws every overlay on at `t`, in order (last on top), on a frame
 *  W × H. `still`: one shown as it is, without its animation (being placed
 *  in the editor). `inIntro`: the frame is in the cold open (its title shows). */
export function drawOverlays(ctx: CanvasRenderingContext2D, list: Overlay[], t: number, W: number, H: number, still: number | null = null, faceAt?: FaceAt, inIntro = false) {
  for (const o of list) {
    if (o.intro && !inIntro && o.id !== still) continue
    const p = o.id === still ? (t >= o.start && t < o.end ? STILL : null) : poseAt(o, t)
    if (!p || p.alpha <= 0.001 || p.reveal <= 0 || p.hide >= 1) continue
    const at = placeAt(o, t, faceAt)
    if (!at) continue
    const w = at.w * W * p.scale
    const h = at.w * W * o.ratio * p.scale
    ctx.save()
    ctx.globalAlpha = p.alpha
    ctx.translate((at.x + p.dx) * W, (at.y + p.dy) * H)
    ctx.rotate(at.rot + p.rot)
    if (p.reveal < 1 || p.hide > 0) {
      ctx.beginPath()
      ctx.rect(-w / 2 + w * p.hide, -h / 2, w * (p.reveal - p.hide), h)
      ctx.clip()
    }
    ctx.drawImage(o.frame ? o.frame(t - o.start) : o.img, -w / 2, -h / 2, w, h)
    ctx.restore()
  }
}

// ---- Saving --------------------------------------------------------------------------

export type SavedOverlay = Omit<Overlay, 'img' | 'ratio' | 'frame'>

export const saveOverlay = ({ img: _img, ratio: _ratio, frame: _frame, ...rest }: Overlay): SavedOverlay => rest

export async function loadOverlays(list: SavedOverlay[]): Promise<Overlay[]> {
  const out: Overlay[] = []
  for (const s of list) {
    try {
      out.push({ ...s, ...(await overlayImage(s.src)) })
    } catch {
      // (a sticker that can't be made again is left out)
    }
  }
  reserveOverlayIds(out.map((o) => o.id))
  return out
}
