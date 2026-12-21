// Reference inserts: the places in a talk where something is mentioned that
// the audience would like to see — a photo or a place, a scene from a film,
// a song's music video — marked on a track of their own by the auto edit,
// each to be filled: by the AI (photos from free-to-use libraries; a film
// or a music video from a clip the user brings, found and cut for them),
// by hand, or with a title card that names it.
//
// A slot sits in the source video's own time (like everything else in the
// editor) and is drawn over the frame: the whole frame (cut away to it),
// a picture-in-picture in the top corner, or the right half of a split
// screen. A video's sound can play over the talk, the talk dipped under it.

export type RefKind = 'photo' | 'film' | 'mv'
export type RefPlace = 'full' | 'pip' | 'split'
/** The sound while it's on: the talk only, the clip with the talk dipped
 *  under it, or the clip only. */
export type RefSound = 'voice' | 'duck' | 'ref'

export interface RefMedia {
  type: 'image' | 'video'
  blob: Blob
  name: string
  /** Size, px. */
  w: number
  h: number
  /** A video: where in it the slot starts (s), and how long it is. */
  in: number
  dur: number
  /** Who made it and under what licence, shown on it ("Photo: X / Pexels"). */
  credit?: string
  /** Where it came from (a library's page for it). */
  link?: string
  /** The user's own file (not from a free library): its rights are theirs to
   *  check. */
  own?: boolean
}

export interface RefSlot {
  id: number
  kind: RefKind
  /** source seconds */
  start: number
  end: number
  /** The line that brought it up. */
  quote: string
  /** What it should show, in a few words ("sunset at the beach"). */
  subject: string
  /** The work it names (a film's or a song's title), if any. */
  title: string
  /** English words to search free photo libraries with. */
  query: string
  place: RefPlace
  sound: RefSound
  media: RefMedia | null
  /** Shown as a title card (no picture of its own needed). */
  card?: boolean
  /** Marked by the auto edit. */
  auto?: boolean
}

export const REF_KINDS: { id: RefKind; icon: string; label: string; zh: string; len: number }[] = [
  { id: 'photo', icon: '🖼️', label: 'Photo', zh: '照片/场景', len: 3 },
  { id: 'film', icon: '🎬', label: 'Film clip', zh: '电影片段', len: 5 },
  { id: 'mv', icon: '🎵', label: 'Music video', zh: 'MV', len: 4 },
]
export const refKind = (k: RefKind) => REF_KINDS.find((x) => x.id === k)!

/** How it's placed and heard unless changed: a photo beside the hosts; a
 *  film or a music video cut away to, its sound over the talk. */
export const defaultPlace = (k: RefKind): RefPlace => (k === 'photo' ? 'pip' : 'full')
export const defaultSound = (k: RefKind): RefSound => (k === 'photo' ? 'voice' : 'duck')

/** How far the talk dips while a clip's sound plays over it. */
export const DUCK_LEVEL = 0.25

let nextId = 1
export const newRefId = () => nextId++
export const reserveRefIds = (ids: number[]) => void (nextId = Math.max(nextId, ...ids.map((i) => i + 1)))

export function newSlot(kind: RefKind, start: number, o: Partial<RefSlot> = {}): RefSlot {
  return { id: newRefId(), kind, start, end: start + refKind(kind).len, quote: '', subject: '', title: '', query: '', place: defaultPlace(kind), sound: defaultSound(kind), media: null, ...o }
}

/** Filled: something to show. */
export const filled = (r: RefSlot) => !!r.media || !!r.card

// ---- Finding them in the talk without the AI ------------------------------------

/** Words that bring each up (Chinese and English). The AI does this far
 *  better; these are for the on-device edit. */
const WORDS: Record<RefKind, RegExp> = {
  mv: /\bMV\b|mv|这首歌|那首歌|首新歌|新歌|单曲|副歌|单曲循环|循环播放|演唱会|music video|this song|that song|new song|the chorus/i,
  film: /电影|看了《|看《|这部片|那部片|那部剧|这部剧|电视剧|影片|名场面|那场戏|那一幕|经典台词|动画片|\bmovie\b|\bfilm\b|the scene|that scene|tv show/i,
  photo: /照片|相片|那张图|这张图|截图|海边|日落|雪山|风景|夜景|那家店|那个餐厅|景点|\bphoto\b|\bpicture\b|\bpic\b|selfie|the view|sunset/i,
}

export interface Line {
  text: string
  start: number
  end: number
}

/** A work named in the line: 《…》 or “…” / "…" after a film or song word. */
export function titleIn(text: string): string {
  const m = text.match(/《([^》]{1,30})》/) ?? text.match(/[“"]([^”"]{1,30})[”"]/)
  return m ? m[1].trim() : ''
}

/** The mentions in the talk worth a picture (on-device: by words): at most
 *  `max`, at least `gap` s apart, none on `busy` (beats and their
 *  reactions, source seconds) or in parts cut out. */
export function refsByWords(lines: Line[], o: { busy?: number[]; cuts?: [number, number][]; end?: number; max?: number; gap?: number } = {}): RefSlot[] {
  const { busy = [], cuts = [], end = Infinity, max = 8, gap = 20 } = o
  const out: RefSlot[] = []
  for (const l of lines) {
    if (out.length >= max) break
    const kind = (['mv', 'film', 'photo'] as RefKind[]).find((k) => WORDS[k].test(l.text))
    if (!kind) continue
    const len = refKind(kind).len
    const start = l.start + Math.min(1, (l.end - l.start) / 2)
    const stop = Math.min(end, start + len)
    if (stop - start < 1.5) continue
    if (out.length && start - out[out.length - 1].start < gap) continue
    if (busy.some((b) => b > start - 1 && b < stop + 1)) continue
    if (cuts.some(([a, b]) => start < b && stop > a)) continue
    const title = titleIn(l.text)
    out.push(newSlot(kind, start, { end: stop, quote: l.text, subject: title || l.text.slice(0, 20), title, query: '', auto: true }))
  }
  return out
}

/** Gemini's marks (moment numbers into `lines`) as slots, under the same
 *  rules as refsByWords. */
export function refsFromMarks(
  marks: { moment: number; kind: RefKind; subject: string; title: string; query: string; seconds: number }[],
  lines: Line[],
  o: { busy?: number[]; cuts?: [number, number][]; end?: number; max?: number; gap?: number } = {},
): RefSlot[] {
  const { busy = [], cuts = [], end = Infinity, max = 8, gap = 15 } = o
  const out: RefSlot[] = []
  for (const m of [...marks].sort((a, b) => a.moment - b.moment)) {
    const l = lines[m.moment]
    if (!l || out.length >= max) continue
    const len = Math.max(2, Math.min(6, m.seconds || refKind(m.kind).len))
    let start = l.start + Math.min(1, (l.end - l.start) / 2)
    // (off a beat that lands right there: just after it)
    const hit = busy.find((b) => b > start - 1 && b < start + len + 1)
    if (hit !== undefined && hit - start < len / 2) start = hit + 1.2
    const stop = Math.min(end, start + len)
    if (stop - start < 1.5) continue
    if (out.length && start - out[out.length - 1].end < gap - len) continue
    if (cuts.some(([a, b]) => start < b && stop > a)) continue
    out.push(newSlot(m.kind, start, { end: stop, quote: l.text, subject: m.subject, title: m.title, query: m.query, auto: true }))
  }
  return out
}

// ---- Drawing --------------------------------------------------------------------

/** What to draw for a slot now: a picture (an image, a video's frame or a
 *  title card) and its size. */
export type RefPicture = { img: CanvasImageSource; w: number; h: number } | null

/** Fades in and out this long (s). */
const EASE = 0.25

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (x: number) => x * x * (3 - 2 * x)

/** The part of `w`×`h` that covers a `bw`×`bh` box (centred). */
function cover(w: number, h: number, bw: number, bh: number) {
  const k = Math.max(bw / w, bh / h)
  const sw = bw / k
  const sh = bh / k
  return { sx: (w - sw) / 2, sy: (h - sh) / 2, sw, sh }
}

/** Where a slot sits in a `W`×`H` frame (its picture `w`×`h`). */
export function refRect(place: RefPlace, W: number, H: number, w: number, h: number) {
  if (place === 'full') return { x: 0, y: 0, w: W, h: H }
  if (place === 'split') return { x: W / 2, y: 0, w: W / 2, h: H }
  // (picture-in-picture: in the top right, its own shape, within limits)
  const m = Math.round(Math.min(W, H) * 0.04)
  let bw = W * (W > H ? 0.36 : 0.56)
  let bh = (bw * h) / Math.max(1, w)
  const maxH = H * (W > H ? 0.5 : 0.36)
  if (bh > maxH) {
    bh = maxH
    bw = Math.min(W * 0.6, (bh * w) / Math.max(1, h))
  }
  return { x: W - m - bw, y: m, w: bw, h: bh }
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
}

let splitCanvas: HTMLCanvasElement | OffscreenCanvas | null = null
function scratch(W: number, H: number) {
  if (!splitCanvas) splitCanvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H })
  if (splitCanvas.width !== W || splitCanvas.height !== H) {
    splitCanvas.width = W
    splitCanvas.height = H
  }
  return splitCanvas
}

/** Draws the slots on at `t` (source seconds) over the frame in `c`.
 *  `picture(r, t)`: what to show for each; `paused` (the editor): a slot
 *  with nothing yet drawn as a dashed outline (else left out), and each
 *  shown fully, not mid-fade. */
export function drawRefs(c: CanvasRenderingContext2D, refs: RefSlot[], t: number, W: number, H: number, picture: (r: RefSlot, t: number) => RefPicture, paused = false) {
  for (const r of refs) {
    if (t < r.start || t >= r.end) continue
    const pic = picture(r, t)
    const k = paused ? 1 : smooth(clamp01(Math.min((t - r.start) / EASE, (r.end - t) / EASE)))
    if (!pic) {
      if (paused) drawGhost(c, r, W, H)
      continue
    }
    const box = refRect(r.place, W, H, pic.w, pic.h)
    // (a still: a slow push in)
    const zoom = r.media?.type === 'image' ? 1 + 0.06 * clamp01((t - r.start) / Math.max(0.1, r.end - r.start)) : 1
    c.save()
    if (r.place === 'split') {
      // the frame squeezed into the left half (its middle), the picture sliding in on the right
      const sc = scratch(W, H)
      const s2 = sc.getContext('2d') as CanvasRenderingContext2D
      s2.drawImage(c.canvas, 0, 0)
      const slide = (1 - k) * (W / 2)
      const left = cover(W, H, W / 2 + slide, H)
      c.drawImage(sc, left.sx, left.sy, left.sw, left.sh, 0, 0, W / 2 + slide, H)
      c.translate(slide, 0)
    } else if (r.place === 'full') {
      c.globalAlpha = k
    } else {
      const s = 0.85 + 0.15 * k
      c.globalAlpha = k
      c.translate(box.x + box.w, box.y)
      c.scale(s, s)
      c.translate(-(box.x + box.w), -box.y)
      const rad = Math.min(box.w, box.h) * 0.06
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = Math.min(W, H) * 0.02
      roundRect(c, box.x, box.y, box.w, box.h, rad)
      c.fillStyle = '#fff'
      c.fill()
      c.shadowColor = 'transparent'
      const b = Math.max(2, Math.min(W, H) * 0.006)
      roundRect(c, box.x + b, box.y + b, box.w - 2 * b, box.h - 2 * b, Math.max(1, rad - b))
      c.clip()
      box.x += b
      box.y += b
      box.w -= 2 * b
      box.h -= 2 * b
    }
    const src = cover(pic.w, pic.h, box.w, box.h)
    const zw = src.sw / zoom
    const zh = src.sh / zoom
    c.drawImage(pic.img, src.sx + (src.sw - zw) / 2, src.sy + (src.sh - zh) / 2, zw, zh, box.x, box.y, box.w, box.h)
    if (r.media?.credit) drawCredit(c, r.media.credit, box, W, H)
    c.restore()
  }
}

function drawCredit(c: CanvasRenderingContext2D, text: string, box: { x: number; y: number; w: number; h: number }, W: number, H: number) {
  const fs = Math.max(9, Math.round(Math.min(W, H) * 0.022))
  c.font = `500 ${fs}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`
  const s = text.length > 60 ? text.slice(0, 59) + '…' : text
  const tw = Math.min(box.w - fs, c.measureText(s).width)
  const px = fs * 0.5
  const x = box.x + box.w - tw - px * 2 - fs * 0.4
  const y = box.y + box.h - fs * 1.6 - fs * 0.4
  c.globalAlpha *= 0.9
  c.fillStyle = 'rgba(0,0,0,0.5)'
  roundRect(c, x, y, tw + px * 2, fs * 1.6, fs * 0.5)
  c.fill()
  c.fillStyle = '#fff'
  c.textBaseline = 'middle'
  c.fillText(s, x + px, y + fs * 0.8, tw)
}

function drawGhost(c: CanvasRenderingContext2D, r: RefSlot, W: number, H: number) {
  const box = refRect(r.place, W, H, 16, 9)
  const kind = refKind(r.kind)
  c.save()
  const lw = Math.max(2, Math.min(W, H) * 0.006)
  c.setLineDash([lw * 4, lw * 3])
  c.lineWidth = lw
  c.strokeStyle = r.kind === 'photo' ? '#a3e635' : r.kind === 'film' ? '#f472b6' : '#c084fc'
  c.fillStyle = 'rgba(15,23,42,0.35)'
  const inset = lw * 2
  roundRect(c, box.x + inset, box.y + inset, box.w - 2 * inset, box.h - 2 * inset, Math.min(box.w, box.h) * 0.05)
  c.fill()
  c.stroke()
  const fs = Math.max(12, Math.round(Math.min(box.w, box.h) * 0.09))
  c.font = `600 ${fs}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`
  c.fillStyle = '#fff'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(`${kind.icon} ${r.title || r.subject || kind.label}`, box.x + box.w / 2, box.y + box.h / 2, box.w * 0.85)
  c.restore()
}

// ---- Sound ----------------------------------------------------------------------

/** Where the talk dips under a clip's sound (source seconds; level 0: muted). */
export function dipsOf(refs: RefSlot[]): { start: number; end: number; level: number }[] {
  return refs
    .filter((r) => r.media?.type === 'video' && r.sound !== 'voice')
    .map((r) => ({ start: r.start, end: r.end, level: r.sound === 'ref' ? 0 : DUCK_LEVEL }))
}

/** How loud the talk is at `t` (source seconds), ramping over 0.2 s. */
export function dipAt(dips: { start: number; end: number; level: number }[], t: number): number {
  let g = 1
  for (const d of dips) {
    if (t < d.start - 0.2 || t > d.end + 0.2) continue
    const k = t < d.start ? (d.start - t) / 0.2 : t > d.end ? (t - d.end) / 0.2 : 0
    g = Math.min(g, d.level + (1 - d.level) * k)
  }
  return g
}

/** The slot's title card text: what it names, and what it shows. */
export function cardText(r: RefSlot): string {
  const k = refKind(r.kind)
  const name = r.title ? (/[\u4e00-\u9fff]/.test(r.title) ? `《${r.title}》` : `“${r.title}”`) : ''
  return [`${k.icon} ${name || r.subject || k.zh}`, name && r.subject && r.subject !== r.title ? r.subject : ''].filter(Boolean).join('\n')
}

/** Credits for the export sheet: what's in the video that isn't the user's
 *  own footage. */
export function refCredits(refs: RefSlot[]): { own: RefSlot[]; free: RefSlot[] } {
  const used = refs.filter((r) => r.media)
  return { own: used.filter((r) => r.media!.own), free: used.filter((r) => !r.media!.own) }
}
