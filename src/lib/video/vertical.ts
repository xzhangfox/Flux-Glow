// 9:16 shorts from a landscape show: the two hosts stacked, each in a half
// of their own (husky on top, fox below), cropped steady around where each
// one sits through the clip (a fixed camera), the captions on the seam.

import type { Box } from './faces'

/** A part of the landscape frame, in fractions of its width and height. */
export interface Crop {
  x: number
  y: number
  w: number
  h: number
}

/** What goes in the 9:16 frame: one crop filling it, or two stacked. */
export type Vertical = { crops: [Crop] | [Crop, Crop] }

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]

/** A crop of shape `shape` (output width ÷ height) around a face seen at
 *  `boxes` (fractions) in a frame of `aspect` (width ÷ height): head and
 *  shoulders, the face a little above the middle. */
function around(boxes: Box[], aspect: number, shape: number): Crop {
  const cx = median(boxes.map((b) => (b.x0 + b.x1) / 2))
  const cy = median(boxes.map((b) => (b.y0 + b.y1) / 2))
  const fh = median(boxes.map((b) => b.y1 - b.y0))
  let h = Math.min(1, fh * 2.2)
  let w = (h * shape) / aspect
  if (w > 1) {
    w = 1
    h = (w * aspect) / shape
  }
  const x = Math.min(1 - w, Math.max(0, cx - w / 2))
  const y = Math.min(1 - h, Math.max(0, cy + h * 0.1 - h / 2))
  return { x, y, w, h }
}

/** The layout for a clip: both hosts seen → stacked (`top` above
 *  `bottom`); one → that one, filling the frame; none → the middle. */
export function verticalOf(top: Box[], bottom: Box[], aspect: number): Vertical {
  if (top.length && bottom.length) return { crops: [around(top, aspect, 9 / 8), around(bottom, aspect, 9 / 8)] }
  const one = top.length ? top : bottom
  if (one.length) return { crops: [around(one, aspect, 9 / 16)] }
  const w = Math.min(1, 9 / 16 / aspect)
  return { crops: [{ x: (1 - w) / 2, y: 0, w, h: 1 }] }
}

/** Draws `src` (the landscape frame, any size) into `ctx`'s W × H frame as
 *  laid out. */
export function drawVertical(ctx: CanvasRenderingContext2D, src: CanvasImageSource & { width: number; height: number }, v: Vertical, W: number, H: number) {
  const n = v.crops.length
  v.crops.forEach((c, i) => {
    const y0 = Math.round((i * H) / n)
    const y1 = Math.round(((i + 1) * H) / n)
    ctx.drawImage(src, c.x * src.width, c.y * src.height, c.w * src.width, c.h * src.height, 0, y0, W, y1 - y0)
  })
  if (n === 2) {
    // (a thin seam between the two)
    ctx.fillStyle = 'rgba(0,0,0,0.85)'
    ctx.fillRect(0, Math.round(H / 2) - Math.round(H / 400), W, Math.round(H / 200))
  }
}
