// The show's B-roll insert card: a full 16:9 frame cut to for two or three
// seconds — a picture (a photo, a chat screenshot, an album cover) and one
// line about it, in the show's colours. A Christmas or New Year corner can
// be put on, and a "reveal" (for the New Year chart) starts on a question
// mark and turns into the cover, rank, song and artist.

import { PIXEL, fontReady } from '../textFonts'
import { DISCO } from './avatars'

export type Badge = 'none' | 'xmas' | 'newyear'

export interface CardSpec {
  photo?: Blob
  text: string
  badge: Badge
  /** a reveal: what's shown after the question mark, `at` seconds in */
  reveal?: { at: number; rank: string; title: string; artist: string }
}

export const CARD_W = 1920
export const CARD_H = 1080
/** How long a new card is on, seconds (a reveal: long enough to see both). */
export const cardLen = (c: CardSpec) => (c.reveal ? c.reveal.at + 2.2 : 2.5)

// pixel font, at multiples of its 12 px grid so the pixels stay square
const SANS = `${PIXEL}, "Smiley Sans", "Noto Sans SC", "PingFang SC", sans-serif`
const BIG = SANS
const IMG = { x: 110, y: 120, w: 1060, h: 840 }
const TXT = { x: 1260, w: 560 }

async function bitmapOf(b: Blob): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(b)
  } catch {
    return null
  }
}

/** Splits text into lines that fit `w` (Chinese by character, other
 *  scripts by word). */
function wrap(ctx: CanvasRenderingContext2D, text: string, w: number, max: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    const units = para.match(/[　-鿿＀-￯]|[^\s　-鿿＀-￯]+\s*|\s+/g) ?? []
    let line = ''
    for (const u of units) {
      if (line && ctx.measureText(line + u).width > w) {
        out.push(line.trimEnd())
        line = u.trimStart()
      } else line += u
    }
    if (line.trim()) out.push(line.trimEnd())
  }
  if (out.length > max) {
    const kept = out.slice(0, max)
    kept[max - 1] = kept[max - 1].replace(/.$/, '…')
    return kept
  }
  return out
}

function backdrop(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, 0, CARD_H)
  g.addColorStop(0, '#3a2b6b')
  g.addColorStop(1, '#1d1538')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  // disco floor lines and a few twinkles
  ctx.fillStyle = 'rgba(255,199,154,0.07)'
  for (let i = 0; i < 16; i++) ctx.fillRect(0, CARD_H - 230 + i * 15, CARD_W, 6)
  const stars: [number, number, number][] = [[1230, 120, 22], [1840, 260, 14], [1780, 980, 18], [60, 60, 12], [1200, 1010, 10]]
  ctx.fillStyle = DISCO.peach
  for (const [x, y, r] of stars) {
    ctx.beginPath()
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      const rr = k % 2 ? r * 0.28 : r
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    }
    ctx.fill()
  }
}

/** The picture panel: the photo fitted in (whole, never cropped), or a
 *  record (with a question mark on it, before a reveal). */
function picture(ctx: CanvasRenderingContext2D, bmp: ImageBitmap | null, question: boolean) {
  const { x, y, w, h } = IMG
  const r = 30
  ctx.save()
  ctx.fillStyle = DISCO.ink
  ctx.beginPath()
  ctx.roundRect(x + 16, y + 18, w, h, r)
  ctx.fill()
  ctx.fillStyle = DISCO.peach
  ctx.beginPath()
  ctx.roundRect(x - 10, y - 10, w + 20, h + 20, r + 6)
  ctx.fill()
  ctx.fillStyle = '#140f29'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
  ctx.clip()
  if (bmp && !question) {
    const s = Math.min((w - 40) / bmp.width, (h - 40) / bmp.height)
    const bw = bmp.width * s
    const bh = bmp.height * s
    // (a blurred copy fills the gaps round a picture that isn't 4:3)
    const cover = Math.max(w / bmp.width, h / bmp.height)
    ctx.filter = 'blur(28px) brightness(0.55)'
    ctx.drawImage(bmp, x + (w - bmp.width * cover) / 2, y + (h - bmp.height * cover) / 2, bmp.width * cover, bmp.height * cover)
    ctx.filter = 'none'
    ctx.drawImage(bmp, x + (w - bw) / 2, y + (h - bh) / 2, bw, bh)
  } else {
    record(ctx, x + w / 2, y + h / 2, Math.min(w, h) * 0.4, question)
  }
  ctx.restore()
}

function record(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, question: boolean) {
  ctx.fillStyle = '#0b0818'
  ctx.beginPath()
  ctx.arc(cx, cy, R, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.lineWidth = 3
  for (let rr = R * 0.45; rr < R * 0.97; rr += 14) {
    ctx.beginPath()
    ctx.arc(cx, cy, rr, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.arc(cx, cy, R, -2.4, -1.9)
  ctx.fill()
  ctx.fillStyle = question ? DISCO.peach : DISCO.fox
  ctx.beginPath()
  ctx.arc(cx, cy, R * 0.36, 0, Math.PI * 2)
  ctx.fill()
  if (question) {
    ctx.fillStyle = DISCO.ink
    ctx.font = `400 ${Math.round(R * 0.5 / 12) * 12}px ${BIG}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('?', cx, cy + R * 0.02)
  } else {
    ctx.fillStyle = '#0b0818'
    ctx.beginPath()
    ctx.arc(cx, cy, R * 0.05, 0, Math.PI * 2)
    ctx.fill()
  }
}

function words(ctx: CanvasRenderingContext2D, spec: CardSpec, question: boolean) {
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const x = TXT.x
  if (spec.reveal) {
    const rv = spec.reveal
    ctx.fillStyle = DISCO.peach
    ctx.font = `400 240px ${BIG}`
    ctx.fillText(question ? '#?' : `#${rv.rank.replace(/^#/, '') || '?'}`, x, 400)
    ctx.font = `400 84px ${SANS}`
    ctx.fillStyle = DISCO.cream
    const title = wrap(ctx, question ? '? ? ?' : rv.title || ' ', TXT.w, 2)
    title.forEach((l, i) => ctx.fillText(l, x, 540 + i * 100))
    ctx.font = `400 60px ${SANS}`
    ctx.fillStyle = DISCO.husky
    if (!question && rv.artist) ctx.fillText(wrap(ctx, rv.artist, TXT.w, 1)[0], x, 560 + title.length * 100)
    if (spec.text) {
      ctx.font = `400 44px ${SANS}`
      ctx.fillStyle = 'rgba(255,243,226,0.7)'
      wrap(ctx, spec.text, TXT.w, 2).forEach((l, i) => ctx.fillText(l, x, 860 + i * 56))
    }
    return
  }
  ctx.font = `400 84px ${SANS}`
  const lines = spec.text ? wrap(ctx, spec.text, TXT.w, 5) : []
  const lh = 112
  const top = CARD_H / 2 - (lines.length * lh) / 2 + 80
  ctx.fillStyle = DISCO.cream
  lines.forEach((l, i) => ctx.fillText(l, x, top + i * lh))
  ctx.fillStyle = DISCO.peach
  if (lines.length) ctx.fillRect(x, top + (lines.length - 1) * lh + 44, 120, 12)
}

/** The corner ribbon (Christmas, New Year). */
function badge(ctx: CanvasRenderingContext2D, b: Badge) {
  if (b === 'none') return
  ctx.save()
  ctx.translate(CARD_W, 0)
  ctx.rotate(Math.PI / 4)
  const [bg, fg, label] = b === 'xmas' ? ['#e0344b', '#fff3e2', 'MERRY XMAS'] : ['#ffc84a', DISCO.ink, 'HAPPY NEW YEAR']
  ctx.fillStyle = DISCO.ink
  ctx.fillRect(-300, 150, 600, 96)
  ctx.fillStyle = bg
  ctx.fillRect(-300, 140, 600, 96)
  ctx.fillStyle = b === 'xmas' ? '#2fa45a' : '#fff3e2'
  ctx.fillRect(-300, 140, 600, 8)
  ctx.fillRect(-300, 228, 600, 8)
  ctx.fillStyle = fg
  ctx.font = `400 ${b === 'xmas' ? 48 : 36}px ${BIG}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 0, 191)
  ctx.restore()
}

function draw(spec: CardSpec, bmp: ImageBitmap | null, question: boolean) {
  const c = document.createElement('canvas')
  c.width = CARD_W
  c.height = CARD_H
  const ctx = c.getContext('2d')!
  backdrop(ctx)
  picture(ctx, bmp, question)
  words(ctx, spec, question)
  badge(ctx, spec.badge)
  return c
}

/** The card as bitmaps: still, or — with a reveal — a frame function that
 *  turns from the question mark to the answer with a flash. */
export async function cardImage(spec: CardSpec): Promise<{ img: HTMLCanvasElement; ratio: number; frame?: (t: number) => HTMLCanvasElement }> {
  const sample = [spec.text, spec.reveal?.title, spec.reveal?.artist].filter(Boolean).join('') || 'Aa'
  await Promise.all([fontReady(`400 80px ${SANS}`, sample), fontReady(`400 80px ${BIG}`, '#0123456789?' + sample)])
  const bmp = spec.photo ? await bitmapOf(spec.photo) : null
  const after = draw(spec, bmp, false)
  const ratio = CARD_H / CARD_W
  if (!spec.reveal) return { img: after, ratio }
  const before = draw(spec, bmp, true)
  const flash = document.createElement('canvas')
  flash.width = CARD_W
  flash.height = CARD_H
  const fx = flash.getContext('2d')!
  const at = spec.reveal.at
  let shown = -1
  return {
    img: before,
    ratio,
    frame: (t) => {
      if (t < at) return before
      const k = t - at
      if (k > 0.3) return after
      // (a white flash, fading off the answer)
      const f = Math.round(k * 60)
      if (f !== shown) {
        shown = f
        fx.clearRect(0, 0, CARD_W, CARD_H)
        fx.drawImage(after, 0, 0)
        fx.globalAlpha = Math.max(0, 1 - k / 0.3)
        fx.fillStyle = '#fff'
        fx.fillRect(0, 0, CARD_W, CARD_H)
        fx.globalAlpha = 1
      }
      return flash
    },
  }
}
