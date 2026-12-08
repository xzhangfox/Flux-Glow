// Danmaku (bullet comments) over a video: lines of text that fly across
// from right to left, or sit centred at the top or bottom for a few
// seconds. Each comment only has a time and a mode; where it runs is
// worked out for the whole list at once (layoutDanmaku), so comments never
// run into one another and the preview and export lay them out alike.
// Comments that would pass over someone's face fade right down while
// they're over it.

export type DanmakuMode = 'scroll' | 'top' | 'bottom'
export type DanmakuSize = 'small' | 'normal' | 'large'

export interface Danmaku {
  id: number
  text: string
  /** seconds, in the source video's own time */
  start: number
  mode: DanmakuMode
  color: string
  size: DanmakuSize
}

export const DANMAKU_COLORS = ['#ffffff', '#ffe14d', '#ff7eb6', '#7fe3ff', '#8cff8c', '#ffa94d', '#b794f4', '#ff5a5f']

/** Text height as a fraction of the frame's short side. */
const SIZE: Record<DanmakuSize, number> = { small: 0.034, normal: 0.044, large: 0.058 }
/** Frame widths a second a scrolling comment moves. */
const SPEED = 0.17
/** How long a top or bottom comment stays, seconds. */
const FIXED_S = 4
const FONT = '700 100px Manrope, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", Arial, sans-serif'

export interface Placed {
  d: Danmaku
  /** text height, as a fraction of the frame height */
  h: number
  /** text width, as a fraction of the frame width */
  w: number
  /** row's top, as a fraction of the frame height */
  y: number
  /** seconds on screen */
  life: number
}

let measurer: CanvasRenderingContext2D | null = null
function widthOf(text: string) {
  measurer ??= document.createElement('canvas').getContext('2d')!
  measurer.font = FONT
  return measurer.measureText(text).width / 100
}

/** Where every comment runs, for a frame of this shape (width / height). */
export function layoutDanmaku(list: Danmaku[], aspect: number): Placed[] {
  const short = Math.min(1, aspect)
  const rowsEnd: Record<DanmakuMode, { free: number }[]> = { scroll: [], top: [], bottom: [] }
  const out: Placed[] = []
  for (const d of [...list].sort((a, b) => a.start - b.start || a.id - b.id)) {
    const h = SIZE[d.size] * short
    const w = (widthOf(d.text) * h) / aspect
    const rowH = SIZE.normal * short * 1.45
    const area = d.mode === 'scroll' ? 0.78 : 0.3
    const nRows = Math.max(1, Math.floor((area - 0.06) / rowH))
    const rows = rowsEnd[d.mode]
    const life = d.mode === 'scroll' ? (1 + w) / SPEED : FIXED_S
    // (scrolling: a row is free once the last one's tail is in from the
    // right edge, with a gap; all move at one speed, so none catch up)
    const busyFor = d.mode === 'scroll' ? (w + 0.04) / SPEED : FIXED_S
    let r = -1
    for (let i = 0; i < nRows; i++) {
      if (!rows[i] || rows[i].free <= d.start + 1e-6) {
        r = i
        break
      }
    }
    if (r < 0) {
      // (all busy: the one that frees up soonest)
      r = 0
      for (let i = 1; i < nRows; i++) if (rows[i].free < rows[r].free) r = i
    }
    rows[r] = { free: d.start + busyFor }
    const y = d.mode === 'bottom' ? 0.86 - (r + 1) * rowH : 0.05 + r * rowH
    out.push({ d, h, w, y, life })
  }
  return out
}

/** Face boxes (normalized) to keep comments off. */
export type Box = { x0: number; y0: number; x1: number; y1: number }

/** Draws the comments on at `t` onto a W × H frame. */
export function drawDanmaku(ctx: CanvasRenderingContext2D, placed: Placed[], t: number, W: number, H: number, faces: Box[] = [], opacity = 1) {
  ctx.save()
  ctx.textBaseline = 'top'
  ctx.lineJoin = 'round'
  for (const p of placed) {
    const k = t - p.d.start
    if (k < 0 || k >= p.life) continue
    const x = p.d.mode === 'scroll' ? 1 - k * SPEED : 0.5 - p.w / 2
    const px = p.h * H
    // Over a face: faded right down.
    let a = opacity
    for (const f of faces) {
      const pad = (f.x1 - f.x0) * 0.15
      if (x < f.x1 + pad && x + p.w > f.x0 - pad && p.y < f.y1 + pad && p.y + p.h > f.y0 - pad) {
        a *= 0.18
        break
      }
    }
    // (fixed ones fade in and out)
    if (p.d.mode !== 'scroll') a *= Math.min(1, k / 0.2, (p.life - k) / 0.3)
    if (a <= 0.01) continue
    ctx.globalAlpha = a
    ctx.font = FONT.replace('100px', `${px.toFixed(1)}px`)
    ctx.lineWidth = Math.max(1.5, px * 0.12)
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'
    ctx.strokeText(p.d.text, x * W, p.y * H)
    ctx.fillStyle = p.d.color
    ctx.fillText(p.d.text, x * W, p.y * H)
  }
  ctx.restore()
}

/** Comments spread out from `start`: one every `gap` seconds, give or
 *  take (so a batch pasted in doesn't arrive as one block). */
export function spreadTimes(n: number, start: number, gap: number) {
  const out: number[] = []
  let t = start
  for (let i = 0; i < n; i++) {
    out.push(t)
    // (a fixed pattern of jitter: the same batch lays out the same)
    t += gap * (0.6 + 0.8 * ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1)
  }
  return out
}

let nextId = 1
export const newDanmakuId = () => nextId++
export const reserveDanmakuIds = (ids: number[]) => void (nextId = Math.max(nextId, ...ids.map((i) => i + 1)))
