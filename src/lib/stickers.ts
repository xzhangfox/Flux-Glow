import { CJK_HEAVY, PIXEL, fontReady } from './textFonts'
import { ANIM_EMOJI, EMOJI_3D } from './stickerPacks'
import { REACTIONS, cyberGlitch, hostCanvas } from './show/avatars'
import type { AnimationConfigWithData } from 'lottie-web'

// Stickers for a captured/edited photo. Every sticker — preset art, emoji,
// styled text or the user's own photo — is turned into one bitmap when it's
// added, then placed with a center, a width (as a fraction of the photo's
// width, so it survives the preview→export size change) and a rotation.

export interface Sticker {
  id: number
  img: CanvasImageSource
  /** height / width of the bitmap */
  ratio: number
  /** center, normalized to the photo */
  x: number
  y: number
  /** width as a fraction of the photo width */
  w: number
  rot: number
}

let nextId = 1

export function placeSticker(img: CanvasImageSource, ratio: number, w: number, photoAspect: number): Sticker {
  // Keep tall stickers from overflowing a landscape frame.
  const maxW = Math.min(w, (0.6 * photoAspect) / ratio)
  return { id: nextId++, img, ratio, x: 0.5, y: 0.45, w: maxW, rot: 0 }
}

/** Draws stickers in order (last on top) onto a canvas of the photo's size. */
export function drawStickers(ctx: CanvasRenderingContext2D, stickers: Sticker[], width: number, height: number) {
  for (const s of stickers) {
    const w = s.w * width
    const h = w * s.ratio
    ctx.save()
    ctx.translate(s.x * width, s.y * height)
    ctx.rotate(s.rot)
    ctx.drawImage(s.img, -w / 2, -h / 2, w, h)
    ctx.restore()
  }
}

/** Topmost sticker under a normalized point, honoring rotation. */
export function hitSticker(stickers: Sticker[], px: number, py: number, width: number, height: number): Sticker | null {
  for (let i = stickers.length - 1; i >= 0; i--) {
    const s = stickers[i]
    const dx = (px - s.x) * width
    const dy = (py - s.y) * height
    const lx = dx * Math.cos(-s.rot) - dy * Math.sin(-s.rot)
    const ly = dx * Math.sin(-s.rot) + dy * Math.cos(-s.rot)
    const hw = (s.w * width) / 2
    const hh = (s.w * width * s.ratio) / 2
    // A little slack so small stickers are easy to grab with a finger.
    const pad = Math.max(0, 22 - Math.min(hw, hh))
    if (Math.abs(lx) <= hw + pad && Math.abs(ly) <= hh + pad) return s
  }
  return null
}

// ---- Preset art --------------------------------------------------------------
// Hand-drawn SVG, so they stay sharp at any size the sticker is scaled to.

const G = {
  pink: '<linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9ac1"/><stop offset="1" stop-color="#ff3d85"/></linearGradient>',
  gold: '<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FCF6BA"/><stop offset=".5" stop-color="#E6B93A"/><stop offset="1" stop-color="#AA771C"/></linearGradient>',
  sky: '<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dbe9ff"/></linearGradient>',
}
const svg = (defs: string, body: string, vb = '0 0 120 120') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><defs>${defs}</defs>${body}</svg>`
const bubble = (text: string, fill: string, color: string) =>
  svg('', `<path d="M14 18h92a10 10 0 0 1 10 10v46a10 10 0 0 1-10 10H52l-20 18 4-18H14A10 10 0 0 1 4 74V28a10 10 0 0 1 10-10z" fill="${fill}" stroke="#111" stroke-width="4" stroke-linejoin="round"/><text x="60" y="61" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${text.length > 4 ? 22 : 28}" fill="${color}">${text}</text>`)

const BASE_ART: { id: string; label: string; svg: string }[] = [
  { id: 'heart', label: 'Heart', svg: svg(G.pink, '<path d="M60 104C24 80 8 60 8 38a24 24 0 0 1 52-14 24 24 0 0 1 52 14c0 22-16 42-52 66z" fill="url(#p)" stroke="#fff" stroke-width="5"/><path d="M28 34c4-8 12-11 18-9" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".8"/>') },
  { id: 'sparkle', label: 'Sparkle', svg: svg(G.gold, '<path d="M60 4c5 30 12 44 52 56-40 12-47 26-52 56-5-30-12-44-52-56 40-12 47-26 52-56z" fill="url(#g)"/><path d="M98 6c2 10 4 14 14 16-10 2-12 6-14 16-2-10-4-14-14-16 10-2 12-6 14-16z" fill="#fff"/>') },
  { id: 'star', label: 'Star', svg: svg(G.gold, '<path d="M60 6l15 33 36 4-27 24 8 36-32-19-32 19 8-36L9 43l36-4z" fill="url(#g)" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>') },
  { id: 'crown', label: 'Crown', svg: svg(G.gold, '<path d="M10 92l-4-60 30 26 24-40 24 40 30-26-4 60z" fill="url(#g)" stroke="#8a5f12" stroke-width="4" stroke-linejoin="round"/><circle cx="60" cy="72" r="8" fill="#ff4d6d"/><circle cx="32" cy="76" r="6" fill="#4dc3ff"/><circle cx="88" cy="76" r="6" fill="#4dc3ff"/>') },
  { id: 'bow', label: 'Bow', svg: svg(G.pink, '<path d="M60 58C40 30 6 26 8 54c2 26 34 26 52 4zM60 58c20-28 54-32 52-4-2 26-34 26-52 4z" fill="url(#p)" stroke="#fff" stroke-width="4"/><path d="M50 62l-10 40 14-8 6 12 6-12 14 8-10-40z" fill="url(#p)" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><ellipse cx="60" cy="58" rx="12" ry="14" fill="#ff6aa4" stroke="#fff" stroke-width="4"/>') },
  { id: 'flower', label: 'Flower', svg: svg('', '<g fill="#ffd1e3" stroke="#ff7fb0" stroke-width="3">' + [0, 72, 144, 216, 288].map((a) => `<ellipse cx="60" cy="32" rx="18" ry="26" transform="rotate(${a} 60 60)"/>`).join('') + '</g><circle cx="60" cy="60" r="15" fill="#ffd36b" stroke="#f5a623" stroke-width="3"/>') },
  { id: 'cloud', label: 'Cloud', svg: svg(G.sky, '<path d="M30 92a22 22 0 0 1-2-44 28 28 0 0 1 52-10 22 22 0 0 1 20 34 18 18 0 0 1-8 20z" fill="url(#s)" stroke="#9cc3ff" stroke-width="4"/><circle cx="46" cy="70" r="4" fill="#333"/><circle cx="72" cy="70" r="4" fill="#333"/><path d="M53 78q6 6 12 0" stroke="#333" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="38" cy="78" r="5" fill="#ffb3c8"/><circle cx="80" cy="78" r="5" fill="#ffb3c8"/>') },
  { id: 'bolt', label: 'Bolt', svg: svg(G.gold, '<path d="M70 4L20 68h32l-8 48 56-68H66z" fill="url(#g)" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>') },
  { id: 'rainbow', label: 'Rainbow', svg: svg('', ['#ff5a5f', '#ffb347', '#ffe066', '#7bd389', '#5ab0ff', '#a07bff'].map((c, i) => `<path d="M${10 + i * 7} 92a${50 - i * 7} ${50 - i * 7} 0 0 1 ${100 - i * 14} 0" stroke="${c}" stroke-width="7" fill="none"/>`).join('') + '<ellipse cx="18" cy="94" rx="16" ry="10" fill="#fff"/><ellipse cx="102" cy="94" rx="16" ry="10" fill="#fff"/>') },
  { id: 'cherry', label: 'Cherry', svg: svg('', '<path d="M40 74C44 44 58 24 82 12M80 80C76 52 78 30 82 12" stroke="#4a8a2a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M82 12c10 2 18 10 18 20-12 0-18-8-18-20z" fill="#6cc04a"/><circle cx="40" cy="84" r="22" fill="#e8263c"/><circle cx="82" cy="88" r="22" fill="#d81f34"/><circle cx="33" cy="76" r="6" fill="#fff" opacity=".7"/><circle cx="75" cy="80" r="6" fill="#fff" opacity=".7"/>') },
  { id: 'butterfly', label: 'Butterfly', svg: svg('<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9ad7ff"/><stop offset="1" stop-color="#b48bff"/></linearGradient>', '<path d="M58 60C40 20 8 14 10 40c2 18 22 22 48 20zM62 60c18-40 50-46 48-20-2 18-22 22-48 20zM58 64c-22 0-40 10-34 30 8 18 28 0 34-30zM62 64c22 0 40 10 34 30-8 18-28 0-34-30z" fill="url(#b)" stroke="#fff" stroke-width="4"/><rect x="56" y="40" width="8" height="48" rx="4" fill="#3b2a55"/>') },
  { id: 'paw', label: 'Paw', svg: svg(G.pink, '<ellipse cx="60" cy="80" rx="30" ry="24" fill="url(#p)"/><ellipse cx="28" cy="50" rx="11" ry="14" fill="url(#p)"/><ellipse cx="48" cy="34" rx="11" ry="14" fill="url(#p)"/><ellipse cx="72" cy="34" rx="11" ry="14" fill="url(#p)"/><ellipse cx="92" cy="50" rx="11" ry="14" fill="url(#p)"/>') },
  { id: 'fire', label: 'Fire', svg: svg('<linearGradient id="f" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff3d00"/><stop offset=".6" stop-color="#ff9100"/><stop offset="1" stop-color="#ffd54f"/></linearGradient>', '<path d="M60 4c8 26 34 36 34 66a34 34 0 0 1-68 0c0-16 8-26 16-32 0 12 6 18 12 20-6-20 0-38 6-54z" fill="url(#f)"/><path d="M60 62c4 12 16 16 16 30a16 16 0 0 1-32 0c0-12 10-16 16-30z" fill="#ffe082"/>') },
  { id: 'note', label: 'Music', svg: svg('', '<path d="M44 86V26l52-12v58" stroke="#1d1d1f" stroke-width="8" fill="none" stroke-linejoin="round"/><ellipse cx="32" cy="88" rx="16" ry="12" fill="#1d1d1f"/><ellipse cx="84" cy="74" rx="16" ry="12" fill="#1d1d1f"/><path d="M44 40l52-12" stroke="#1d1d1f" stroke-width="8"/>') },
  { id: 'shades', label: 'Shades', svg: svg('', '<path d="M4 40h112v8h-6l-4 22c-2 12-14 18-26 18s-20-8-22-20l-2-8h-6l-2 8c-2 12-10 20-22 20S6 82 4 70L2 48z" fill="#111"/><path d="M14 50l10 0-8 18zM72 50l10 0-8 18z" fill="#fff" opacity=".45"/>', '0 20 120 80') },
  { id: 'lips', label: 'Kiss', svg: svg('', '<path d="M60 44c10-14 24-18 34-12 8 4 14 12 22 16-10 6-12 30-56 36C16 78 14 54 4 48c8-4 14-12 22-16 10-6 24-2 34 12z" fill="#e8263c"/><path d="M8 48c16 4 34 6 52 6s36-2 52-6" stroke="#9c0f22" stroke-width="3" fill="none"/>', '0 20 120 80') },
  { id: 'wow', label: 'WOW', svg: bubble('WOW!', '#ffe14d', '#111') },
  { id: 'love', label: 'LOVE', svg: bubble('LOVE', '#ff7eb6', '#fff') },
  { id: 'omg', label: 'OMG', svg: bubble('OMG', '#7fe3ff', '#111') },
  { id: 'cute', label: 'CUTE', svg: bubble('so cute', '#ffffff', '#ff3d85') },
]

const CJK_SVG = 'PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, Noto Sans SC, WenQuanYi Zen Hei, sans-serif'
const BLACK = 'Arial Black, Arial, sans-serif'
const bubbleZh = (text: string, fill: string, color: string) =>
  svg('', `<path d="M14 18h92a10 10 0 0 1 10 10v46a10 10 0 0 1-10 10H52l-20 18 4-18H14A10 10 0 0 1 4 74V28a10 10 0 0 1 10-10z" fill="${fill}" stroke="#111" stroke-width="4" stroke-linejoin="round"/><text x="60" y="60" text-anchor="middle" dominant-baseline="middle" font-family="${CJK_SVG}" font-weight="900" font-size="${text.length > 2 ? 26 : 32}" fill="${color}" stroke="${color}" stroke-width="1">${text}</text>`)
/** A comic starburst with a word in it. */
const burst = (text: string, fill: string, color: string) => {
  const pts = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2
    const r = i % 2 ? 40 : 56 - (i % 4) * 3
    return `${(60 + Math.cos(a) * r).toFixed(1)},${(60 + Math.sin(a) * r * 0.86).toFixed(1)}`
  }).join(' ')
  return svg('', `<polygon points="${pts}" fill="${fill}" stroke="#111" stroke-width="4" stroke-linejoin="round"/><text x="60" y="61" text-anchor="middle" dominant-baseline="middle" font-family="${BLACK}" font-weight="900" font-size="${text.length > 3 ? 24 : 30}" fill="${color}" stroke="#111" stroke-width="2" paint-order="stroke" transform="rotate(-8 60 60)">${text}</text>`)
}
const sparkle4 = (x: number, y: number, r: number, fill: string) => `<path d="M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}z" fill="${fill}" stroke="#f5b400" stroke-width="3" stroke-linejoin="round"/>`

export const ART_GROUPS = ['Show', 'Animated', '3D', 'Cute', 'React', 'Live', 'Doodle'] as const
export type ArtGroup = (typeof ART_GROUPS)[number]

/** Live-stream and short-video sticker art: drawn for this app (no logos
 *  or anything copied), in the common genres — badges, buttons, reaction
 *  words, and hand-drawn marks. */
const MORE_ART: { id: string; label: string; group: ArtGroup; svg: string }[] = [
  // Live
  { id: 'live', label: 'LIVE', group: 'Live', svg: svg('<linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff2d6f"/><stop offset="1" stop-color="#ff1f3b"/></linearGradient>', `<rect x="4" y="6" width="132" height="44" rx="12" fill="url(#l)"/><circle cx="27" cy="28" r="8" fill="#fff"/><text x="82" y="39" text-anchor="middle" font-family="${BLACK}" font-weight="900" font-size="28" fill="#fff">LIVE</text>`, '0 0 140 56') },
  { id: 'rec', label: 'REC', group: 'Live', svg: svg('', `<rect x="4" y="6" width="122" height="44" rx="22" fill="#000" fill-opacity=".55" stroke="#fff" stroke-width="3"/><circle cx="32" cy="28" r="10" fill="#ff2d2d"/><text x="80" y="38" text-anchor="middle" font-family="${BLACK}" font-weight="900" font-size="26" fill="#fff">REC</text>`, '0 0 130 56') },
  { id: 'like', label: 'Like', group: 'Live', svg: svg('<radialGradient id="k" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff8fb4"/><stop offset="1" stop-color="#ff1f5a"/></radialGradient>', '<circle cx="60" cy="60" r="52" fill="url(#k)" stroke="#fff" stroke-width="5"/><path d="M60 92C36 76 26 63 26 49a16 16 0 0 1 34-8 16 16 0 0 1 34 8c0 14-10 27-34 43z" fill="#fff"/>') },
  { id: 'follow', label: 'Follow', group: 'Live', svg: svg('', '<circle cx="60" cy="60" r="50" fill="#ff2d6f" stroke="#fff" stroke-width="6"/><path d="M60 34v52M34 60h52" stroke="#fff" stroke-width="12" stroke-linecap="round"/>') },
  { id: 'bell', label: 'Bell', group: 'Live', svg: svg(G.gold, '<path d="M60 18c-20 0-32 16-32 36v20l-10 14h84l-10-14V54c0-20-12-36-32-36z" fill="url(#g)" stroke="#8a5f12" stroke-width="4" stroke-linejoin="round"/><circle cx="60" cy="14" r="6" fill="url(#g)" stroke="#8a5f12" stroke-width="3"/><circle cx="60" cy="98" r="10" fill="#8a5f12"/><path d="M16 38q-8 14 0 28M104 38q8 14 0 28M6 30q-10 22 0 44M114 30q10 22 0 44" stroke="#ffd34d" stroke-width="5" fill="none" stroke-linecap="round"/>') },
  { id: 'subscribe', label: 'Subscribe', group: 'Live', svg: svg('', `<rect x="4" y="6" width="192" height="48" rx="12" fill="#e8132b"/><text x="100" y="40" text-anchor="middle" font-family="${BLACK}" font-weight="900" font-size="24" fill="#fff">SUBSCRIBE</text>`, '0 0 200 60') },
  { id: 'chat', label: 'Comment', group: 'Live', svg: svg('', '<path d="M60 14c30 0 52 18 52 42s-22 42-52 42c-7 0-14-1-20-3l-22 12 6-20C14 79 8 68 8 56 8 32 30 14 60 14z" fill="#fff" stroke="#111" stroke-width="4" stroke-linejoin="round"/><circle cx="38" cy="56" r="7" fill="#111"/><circle cx="60" cy="56" r="7" fill="#111"/><circle cx="82" cy="56" r="7" fill="#111"/>') },
  { id: 'gift', label: 'Gift', group: 'Live', svg: svg(G.gold + G.pink, '<rect x="18" y="54" width="84" height="56" rx="6" fill="url(#p)" stroke="#fff" stroke-width="4"/><rect x="12" y="38" width="96" height="20" rx="5" fill="url(#p)" stroke="#fff" stroke-width="4"/><rect x="52" y="38" width="16" height="72" fill="url(#g)"/><path d="M60 38C46 14 22 18 28 32c4 8 20 8 32 6zM60 38c14-24 38-20 32-6-4 8-20 8-32 6z" fill="url(#g)" stroke="#8a5f12" stroke-width="3"/>') },
  { id: 'viewers', label: 'Viewers', group: 'Live', svg: svg('', `<rect x="4" y="6" width="152" height="44" rx="22" fill="#000" fill-opacity=".55"/><path d="M18 28q14-14 28 0q-14 14-28 0z" fill="none" stroke="#fff" stroke-width="3.5"/><circle cx="32" cy="28" r="5" fill="#fff"/><text x="100" y="38" text-anchor="middle" font-family="${BLACK}" font-weight="900" font-size="24" fill="#fff">9,999+</text>`, '0 0 160 56') },
  { id: 'hot', label: 'HOT', group: 'Live', svg: svg('<linearGradient id="h" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff9100"/><stop offset="1" stop-color="#ff1f3b"/></linearGradient>', `<path d="M10 8h104l-10 20 10 20H10z" fill="url(#h)"/><text x="58" y="38" text-anchor="middle" font-family="${BLACK}" font-weight="900" font-size="26" fill="#fff" font-style="italic">HOT</text>`, '0 0 124 56') },
  { id: 'new', label: 'NEW', group: 'Live', svg: burst('NEW', '#ffe14d', '#ff1f3b') },
  { id: 'swipe', label: 'Swipe up', group: 'Live', svg: svg('', `<g fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))"><path d="M34 50l26-24 26 24"/><path d="M34 76l26-24 26 24" opacity=".7"/></g><text x="60" y="108" text-anchor="middle" font-family="${BLACK}" font-weight="900" font-size="16" fill="#fff" stroke="#000" stroke-opacity=".5" stroke-width="3" paint-order="stroke">SWIPE UP</text>`) },
  { id: 'pin', label: 'Location', group: 'Live', svg: svg('<linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6b6b"/><stop offset="1" stop-color="#e8132b"/></linearGradient>', '<path d="M60 112C40 84 22 66 22 46a38 38 0 0 1 76 0c0 20-18 38-38 66z" fill="url(#n)" stroke="#fff" stroke-width="5"/><circle cx="60" cy="46" r="14" fill="#fff"/>') },
  { id: 'soundon', label: 'Sound on', group: 'Live', svg: svg('', '<circle cx="60" cy="60" r="52" fill="#000" fill-opacity=".55"/><path d="M28 48h14l18-16v56L42 72H28z" fill="#fff"/><path d="M72 44q10 16 0 32M82 34q18 26 0 52" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>') },
  // React
  { id: '666', label: '666', group: 'React', svg: bubble('666', '#ffd400', '#111') },
  { id: 'haha', label: '哈哈哈', group: 'React', svg: bubbleZh('哈哈哈', '#ffe14d', '#ff3d00') },
  { id: 'xiaosi', label: '笑死', group: 'React', svg: bubbleZh('笑死', '#ffffff', '#111') },
  { id: 'jue', label: '绝了', group: 'React', svg: bubbleZh('绝了', '#ff4f9a', '#fff') },
  { id: 'pofang', label: '破防了', group: 'React', svg: bubbleZh('破防了', '#7fe3ff', '#111') },
  { id: 'yyds', label: 'YYDS', group: 'React', svg: bubble('YYDS', '#b6ff3b', '#111') },
  { id: 'lol', label: 'LOL', group: 'React', svg: burst('LOL', '#ffe14d', '#fff') },
  { id: 'pow', label: 'POW', group: 'React', svg: burst('POW!', '#ff4d4d', '#ffe14d') },
  { id: 'boomword', label: 'BOOM', group: 'React', svg: burst('BOOM', '#ff9100', '#fff') },
  { id: 'huh', label: '???', group: 'React', svg: svg('', `<text x="60" y="84" text-anchor="middle" font-family="${BLACK}" font-weight="900" font-size="64" fill="#ffe14d" stroke="#111" stroke-width="6" paint-order="stroke" transform="rotate(-6 60 60)">???</text>`) },
  { id: 'excl', label: '!!', group: 'React', svg: svg('', `<text x="60" y="94" text-anchor="middle" font-family="${BLACK}" font-weight="900" font-size="86" fill="#ff2d55" stroke="#fff" stroke-width="7" paint-order="stroke" transform="rotate(8 60 60)">!!</text>`) },
  // Doodle
  { id: 'arrow', label: 'Arrow', group: 'Doodle', svg: svg('', '<g fill="none" stroke="#ff2d55" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 100C24 54 56 30 98 30"/><path d="M80 14l20 16-18 18"/></g>') },
  { id: 'circle', label: 'Circle', group: 'Doodle', svg: svg('', '<path d="M64 16C30 12 8 36 10 62c2 26 30 44 58 42 30-2 46-22 44-46-2-26-28-44-62-38" stroke="#ff2d55" stroke-width="6" fill="none" stroke-linecap="round"/>') },
  { id: 'underline', label: 'Underline', group: 'Doodle', svg: svg('', '<path d="M8 22c16-12 24 12 40 0s24 12 40 0 24 12 40 0 18 6 24 2" stroke="#ffd400" stroke-width="8" fill="none" stroke-linecap="round"/>', '0 0 160 40') },
  { id: 'focus', label: 'Shock lines', group: 'Doodle', svg: svg('', '<g stroke="#111" stroke-linecap="round">' + Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; const r0 = 34 + (i % 3) * 4; return `<line x1="${(60 + Math.cos(a) * r0).toFixed(1)}" y1="${(60 + Math.sin(a) * r0).toFixed(1)}" x2="${(60 + Math.cos(a) * 58).toFixed(1)}" y2="${(60 + Math.sin(a) * 58).toFixed(1)}" stroke-width="${i % 2 ? 3 : 5}"/>` }).join('') + '</g>') },
  { id: 'sweat', label: 'Sweat', group: 'Doodle', svg: svg('<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe9ff"/><stop offset="1" stop-color="#3aa8ff"/></linearGradient>', '<path d="M60 10C48 40 30 58 30 80a30 30 0 0 0 60 0c0-22-18-40-30-70z" fill="url(#w)" stroke="#fff" stroke-width="5"/><path d="M44 78c0-8 4-14 8-18" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>') },
  { id: 'anger', label: 'Angry', group: 'Doodle', svg: svg('', '<g stroke="#ff2d3d" stroke-width="10" fill="none" stroke-linecap="round">' + [0, 90, 180, 270].map((a) => `<path d="M50 22Q54 50 22 50" transform="rotate(${a} 60 60)"/>`).join('') + '</g>') },
  { id: 'blush', label: 'Blush', group: 'Doodle', svg: svg('', '<g fill="#ff8fb4" opacity=".85"><ellipse cx="30" cy="30" rx="26" ry="16"/><ellipse cx="130" cy="30" rx="26" ry="16"/></g><g stroke="#ff4f8a" stroke-width="4" stroke-linecap="round">' + [18, 30, 42, 118, 130, 142].map((x) => `<line x1="${x + 4}" y1="22" x2="${x - 4}" y2="38"/>`).join('') + '</g>', '0 0 160 60') },
  { id: 'shine', label: 'Shine', group: 'Doodle', svg: svg('', sparkle4(50, 62, 40, '#fff') + sparkle4(96, 26, 18, '#fff7c2') + sparkle4(94, 92, 14, '#fff7c2')) },
  { id: 'zzz', label: 'Zzz', group: 'Doodle', svg: svg('', `<g font-family="${BLACK}" font-weight="900" fill="#8fc8ff" stroke="#fff" stroke-width="4" paint-order="stroke"><text x="14" y="104" font-size="44">Z</text><text x="52" y="70" font-size="34">z</text><text x="84" y="40" font-size="26">z</text></g>`) },
]

const REACT_BASE = new Set(['wow', 'love', 'omg', 'cute'])
/** A preset sticker: drawn here (`svg`), an image file (`url`), or an
 *  animation (`lottie`, with `url` its still for the picker). */
export interface Art {
  id: string
  label: string
  group: ArtGroup
  svg?: string
  url?: string
  lottie?: string
  /** one of the show's hosts (src/lib/show/avatars.ts), drawn and moving */
  host?: string
}
export const ART: Art[] = [
  ...Object.entries(REACTIONS).map(([id, r]): Art => ({ id: `show-${id}`, label: r.label, group: 'Show', host: id })),
  ...ANIM_EMOJI.map(([f, label]): Art => ({ id: `a-${f}`, label, group: 'Animated', lottie: `/stickers/anim/${f}.json`, url: `/stickers/anim-thumb/${f}.svg` })),
  ...EMOJI_3D.map(([f, label]): Art => ({ id: `3d-${f}`, label, group: '3D', url: `/stickers/3d/${f}.webp` })),
  ...BASE_ART.map((a): Art => ({ ...a, group: REACT_BASE.has(a.id) ? 'React' : 'Cute' })),
  ...MORE_ART,
]
export const findArt = (id: string) => ART.find((a) => a.id === id) ?? ART[ART.length - 1]

const hostThumbs = new Map<string, string>()
/** What the picker shows for a sticker. */
export const artThumb = (a: Art) => {
  if (a.host) {
    let u = hostThumbs.get(a.host)
    if (!u) hostThumbs.set(a.host, (u = hostCanvas(a.host, REACTIONS[a.host]?.len ?? 0, 160).toDataURL()))
    return u
  }
  return a.url ?? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(a.svg!)
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

/** An animated sticker, played frame by frame on its own canvas: `frame(t)`
 *  draws the frame `t` seconds in (looping) and returns the canvas. */
export interface ArtFrames {
  frame: (t: number) => HTMLCanvasElement
  ratio: number
}
const LOTTIE_PX = 360
let lottieLib: Promise<typeof import('lottie-web/build/player/lottie_light_canvas').default> | null = null
const lottieData = new Map<string, Promise<unknown>>()
const HOST_PX = 512
export async function artFrames(a: Art): Promise<ArtFrames | null> {
  if (a.host && REACTIONS[a.host]?.len) {
    const host = a.host
    const c = document.createElement('canvas')
    let shown = -1
    // (it plays once, then holds its last frame)
    return { ratio: 1, frame: (t) => {
      const f = Math.min(REACTIONS[host].len, Math.max(0, t))
      if (Math.abs(f - shown) > 1 / 60) hostCanvas(host, (shown = f), HOST_PX, c)
      return c
    } }
  }
  if (!a.lottie) return null
  lottieLib ??= import('lottie-web/build/player/lottie_light_canvas').then((m) => m.default)
  let data = lottieData.get(a.lottie)
  if (!data) {
    data = fetch(a.lottie).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText))))
    data.catch(() => lottieData.delete(a.lottie!))
    lottieData.set(a.lottie, data)
  }
  const [lottie, json] = await Promise.all([lottieLib, data])
  const c = document.createElement('canvas')
  c.width = c.height = LOTTIE_PX
  const ctx = c.getContext('2d')!
  // (a copy of the data each time: the player keeps state in it)
  // No container: it draws only into our canvas, at the canvas's size.
  const config = { renderer: 'canvas', loop: true, autoplay: false, animationData: structuredClone(json), rendererSettings: { context: ctx, clearCanvas: true } }
  const anim = lottie.loadAnimation(config as unknown as AnimationConfigWithData<'canvas'>)
  const total = Math.max(1, Math.floor(anim.totalFrames))
  const rate = anim.frameRate || 30
  let shown = -1
  const frame = (t: number) => {
    const f = Math.floor(Math.max(0, t) * rate) % total
    if (f !== shown) {
      anim.goToAndStop(f, true)
      shown = f
    }
    return c
  }
  return { frame, ratio: 1 }
}

/** A still bitmap of a preset sticker (an animated one: a frame from it). */
export async function artStill(a: Art): Promise<{ img: CanvasImageSource; ratio: number }> {
  if (a.host) return { img: hostCanvas(a.host, REACTIONS[a.host]?.len ?? 0, HOST_PX), ratio: 1 }
  const anim = await artFrames(a)
  if (anim) {
    const src = anim.frame(0.6)
    const c = document.createElement('canvas')
    c.width = src.width
    c.height = src.height
    c.getContext('2d')!.drawImage(src, 0, 0)
    return { img: c, ratio: 1 }
  }
  const im = await loadImage(artThumb(a))
  return { img: im, ratio: im.naturalHeight / im.naturalWidth || 1 }
}

export const EMOJI = ['😍', '🥰', '😎', '🤩', '🥳', '😜', '😘', '🙈', '✨', '💖', '💕', '🔥', '🌈', '⭐', '🌸', '🍓', '🍒', '🎀', '👑', '🦋', '🐱', '🐶', '🐰', '🐻', '🍀', '☁️', '⚡', '💫', '🎉', '💯', '🫶', '👀', '😂', '🤣', '😭', '🥺', '😱', '🤯', '🫠', '💀', '👏', '🙌', '👍', '💪', '🎁', '🎶', '📍', '❤️‍🔥']


export function emojiCanvas(char: string): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '200px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
  ctx.fillText(char, 128, 140)
  return c
}

export interface TextStyle {
  id: string
  label: string
}
// Styles in the spirit of short-video and live-stream captions (title cards,
// variety-show "flower text", comic, 3D, glitch, brush…). The looks are drawn
// here; the fonts are open-licensed (src/lib/textFonts.ts, docs/ASSETS.md).
export const TEXT_STYLES: TextStyle[] = [
  { id: 'title', label: 'Title' },
  { id: 'reels', label: 'Reels' },
  { id: 'vlog', label: 'Vlog' },
  { id: 'bubbly', label: 'Bubbly' },
  { id: 'hand', label: 'Handwrite' },
  { id: 'elegant', label: 'Elegant' },
  { id: 'tube', label: 'Neon tube' },
  { id: 'cyber', label: 'Cyber' },
  { id: 'cursive', label: 'Ink' },
  { id: 'say-husky-l', label: 'Husky ◀' },
  { id: 'say-husky-r', label: 'Husky ▶' },
  { id: 'say-fox-l', label: 'Fox ◀' },
  { id: 'say-fox-r', label: 'Fox ▶' },
  { id: 'say-bar', label: 'Title bar' },
  { id: 'horror', label: 'Horror' },
  { id: 'shock', label: 'Shock' },
  { id: 'trailer', label: 'Trailer' },
  { id: 'stamp', label: 'Top secret' },
  { id: 'love', label: 'Love' },
  { id: 'blush', label: 'Blush' },
  { id: 'blue', label: 'Blue' },
  { id: 'tears', label: 'Tears' },
  { id: 'deadpan', label: 'Deadpan' },
  { id: 'rage', label: 'Rage' },
  { id: 'cozy', label: 'Cozy' },
  { id: 'pop', label: 'Pop' },
  { id: 'classic', label: 'Box' },
  { id: 'boxdark', label: 'Dark box' },
  { id: 'variety', label: 'Variety' },
  { id: 'comic', label: 'Comic' },
  { id: 'block3d', label: '3D' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'gamer', label: 'Gamer' },
  { id: 'cute', label: 'Cute' },
  { id: 'retro', label: 'Retro' },
  { id: 'brush', label: 'Brush' },
  { id: 'marker', label: 'Marker' },
  { id: 'news', label: 'Breaking' },
  { id: 'neonscript', label: 'Neon sign' },
  { id: 'gold', label: 'Gold' },
  { id: 'bubble', label: 'Bubble' },
  { id: 'neon', label: 'Neon' },
  { id: 'tag', label: 'Tag' },
  { id: 'script', label: 'Script' },
  { id: 'subtitle', label: 'Caption' },
  { id: 'punch', label: 'Pop caption' },
  { id: 'punch-hot', label: 'Pop caption · key word' },
  { id: 'candy', label: 'Candy' },
]

const SANS = `Manrope, "Arial Black", Arial, ${CJK_HEAVY}`
const SMILEY = `"Smiley Sans", ${CJK_HEAVY}`
const SERIF = '"Noto Serif SC", "Songti SC", serif'
const FONT: Record<string, string> = {
  'say-husky-l': `400 %SIZE% ${PIXEL}, ${SMILEY}`,
  'say-husky-r': `400 %SIZE% ${PIXEL}, ${SMILEY}`,
  'say-fox-l': `400 %SIZE% ${PIXEL}, ${SMILEY}`,
  'say-fox-r': `400 %SIZE% ${PIXEL}, ${SMILEY}`,
  'say-bar': `400 %SIZE% ${PIXEL}, ${SMILEY}`,
  horror: `400 %SIZE% Creepster, "Ma Shan Zheng", cursive`,
  shock: `400 %SIZE% Bangers, "ZCOOL QingKe HuangYou", ${CJK_HEAVY}`,
  trailer: `900 %SIZE% ${SERIF}`,
  stamp: `900 %SIZE% "Special Elite", ${SERIF}`,
  love: `400 %SIZE% "Great Vibes", "ZCOOL XiaoWei", cursive`,
  blush: `400 %SIZE% "Titan One", "ZCOOL KuaiLe", ${CJK_HEAVY}`,
  blue: `700 %SIZE% ${SERIF}`,
  tears: `400 %SIZE% "Titan One", "ZCOOL KuaiLe", ${CJK_HEAVY}`,
  deadpan: `700 %SIZE% ${SANS}`,
  rage: `400 %SIZE% Bangers, "Ma Shan Zheng", ${CJK_HEAVY}`,
  cozy: `700 %SIZE% Caveat, "Long Cang", cursive`,
  title: `400 %SIZE% ${SMILEY}`,
  reels: `400 %SIZE% Anton, ${SMILEY}`,
  vlog: `400 %SIZE% "Bebas Neue", ${SMILEY}`,
  bubbly: `400 %SIZE% "Titan One", "ZCOOL KuaiLe", ${CJK_HEAVY}`,
  hand: `400 %SIZE% "Zhi Mang Xing", cursive`,
  elegant: `italic 700 %SIZE% "Playfair Display", "ZCOOL XiaoWei", serif`,
  tube: `400 %SIZE% Monoton, ${SMILEY}`,
  cyber: `400 %SIZE% "Rubik Glitch", ${SMILEY}`,
  cursive: `400 %SIZE% "Liu Jian Mao Cao", cursive`,
  script: `italic 700 %SIZE% "Snell Roundhand", "Brush Script MT", "Segoe Script", "Long Cang", cursive`,
  variety: `400 %SIZE% "ZCOOL QingKe HuangYou", ${CJK_HEAVY}`,
  comic: `400 %SIZE% Bangers, "ZCOOL QingKe HuangYou", ${CJK_HEAVY}`,
  block3d: `400 %SIZE% "Luckiest Guy", "ZCOOL KuaiLe", ${CJK_HEAVY}`,
  brush: `400 %SIZE% "Ma Shan Zheng", cursive`,
  marker: `400 %SIZE% "Permanent Marker", "Long Cang", cursive`,
  retro: `400 %SIZE% Pacifico, "ZCOOL KuaiLe", cursive`,
  neonscript: `400 %SIZE% Pacifico, "ZCOOL KuaiLe", cursive`,
  gamer: `400 %SIZE% Bungee, "ZCOOL QingKe HuangYou", ${CJK_HEAVY}`,
  cute: `400 %SIZE% "ZCOOL KuaiLe", ${CJK_HEAVY}`,
  news: `italic 900 %SIZE% ${SANS}`,
}
const textFont = (style: string, size: number) => (FONT[style] ?? `900 %SIZE% ${SANS}`).replace('%SIZE%', `${size}px`)

/** Waits for the fonts a style needs for this text (call before textCanvas). */
export const textReady = (text: string, style: string) => fontReady(textFont(style, 120), text)

/** Styles that sit on a box, drawn per line. */
const LINE_BOX: Record<string, { bg: string; fg: string; r: number }> = {
  classic: { bg: '#ffffff', fg: '#111111', r: 26 },
  boxdark: { bg: 'rgba(0,0,0,0.72)', fg: '#ffffff', r: 26 },
}

/** Renders text in one of the styles above to a tightly-cropped canvas. */
export function textCanvas(text: string, style: string): HTMLCanvasElement {
  const size = 120
  const font = textFont(style, size)
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = font
  const spacing = style === 'vlog' ? '0.08em' : style === 'trailer' ? '0.22em' : ''
  if (spacing) (measure as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = spacing
  const lines = text.split('\n').slice(0, 3)
  const widths = lines.map((l) => Math.max(measure.measureText(l).width, size * 0.5))
  const tw = Math.max(...widths, size)
  const tall = style === 'retro' || style === 'neonscript' || style === 'brush' || style === 'hand' || style === 'cursive' || style === 'horror' || style === 'love' || style === 'cozy'
  const lineH = size * (tall ? 1.4 : 1.18)
  const pad = size * 0.7
  const c = document.createElement('canvas')
  c.width = Math.ceil(tw + pad * 2)
  c.height = Math.ceil(lineH * lines.length + pad * 2)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.font = font
  if (spacing) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = spacing
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const cx = c.width / 2
  const y0 = c.height / 2 - (lineH * (lines.length - 1)) / 2
  const blockH = lineH * lines.length
  const stroke = (line: string, x: number, y: number, w: number, color: string) => {
    ctx.lineWidth = w
    ctx.strokeStyle = color
    ctx.strokeText(line, x, y)
  }
  const fill = (line: string, x: number, y: number, color: string | CanvasGradient) => {
    ctx.fillStyle = color
    ctx.fillText(line, x, y)
  }
  const vgrad = (y: number, stops: string[]) => {
    const g = ctx.createLinearGradient(0, y - size * 0.45, 0, y + size * 0.45)
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s))
    return g
  }

  // Boxes behind the whole block
  if (style === 'bubble') {
    const h = blockH + 50
    ctx.fillStyle = '#ff6aa4'
    ctx.beginPath()
    ctx.roundRect(cx - tw / 2 - 60, c.height / 2 - h / 2, tw + 120, h, Math.min(h / 2, 90))
    ctx.fill()
  }
  if (style === 'tag') {
    ctx.save()
    ctx.translate(cx, c.height / 2)
    ctx.rotate(-0.03)
    ctx.fillStyle = '#ffe14d'
    ctx.fillRect(-tw / 2 - 50, -blockH / 2 - 25, tw + 100, blockH + 50)
    ctx.restore()
  }
  if (style === 'news') {
    ctx.save()
    ctx.translate(cx, c.height / 2)
    ctx.transform(1, 0, -0.2, 1, 0, 0)
    ctx.fillStyle = '#e8132b'
    ctx.fillRect(-tw / 2 - 50, -blockH / 2 - 18, tw + 100, blockH + 36)
    ctx.fillStyle = '#ffd400'
    ctx.fillRect(-tw / 2 - 50, blockH / 2 + 18, tw + 100, 16)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(-tw / 2 - 50, -blockH / 2 - 18, 18, blockH + 36)
    ctx.restore()
  }
  if (style.startsWith('say-')) sayBubble(ctx, cx, c.height / 2, tw, blockH, style)
  if (style === 'shock') starburst(ctx, cx, c.height / 2, tw / 2 + 70, blockH / 2 + 60, text)
  if (style === 'stamp') {
    ctx.save()
    ctx.translate(cx, c.height / 2)
    ctx.rotate(-0.07)
    ctx.strokeStyle = '#d4202a'
    ctx.lineWidth = 12
    ctx.strokeRect(-tw / 2 - 44, -blockH / 2 - 26, tw + 88, blockH + 52)
    ctx.lineWidth = 4
    ctx.strokeRect(-tw / 2 - 28, -blockH / 2 - 12, tw + 56, blockH + 24)
    ctx.restore()
  }
  const box = LINE_BOX[style]
  if (box) {
    ctx.fillStyle = box.bg
    lines.forEach((_, i) => {
      const y = y0 + i * lineH
      const w = widths[i] + 72
      ctx.beginPath()
      ctx.roundRect(cx - w / 2, y - lineH / 2 - 4, w, lineH + 8, box.r)
      ctx.fill()
    })
  }

  lines.forEach((line, i) => {
    const y = y0 + i * lineH
    switch (style) {
      case 'say-husky-l':
      case 'say-husky-r':
      case 'say-fox-l':
      case 'say-fox-r':
      case 'say-bar': {
        // bold neon pixel letters on a 3D block: a thin ink edge, a stepped
        // ink extrusion down-right and a magenta side; each layer drawn twice,
        // 4 px apart, for the bold
        const at = (col: string | CanvasGradient, dx: number, dy: number) => {
          ctx.fillStyle = col
          ctx.fillText(line, cx - 14 + dx, y - 12 + dy)
          ctx.fillText(line, cx - 10 + dx, y - 12 + dy)
        }
        for (let k = 22; k >= 8; k -= 2) at('#241a3d', k, k)
        for (const [ox, oy] of [[-5, -5], [0, -5], [5, -5], [-5, 0], [5, 0], [-5, 5], [0, 5], [5, 5]]) at('#241a3d', ox, oy)
        at('#ff2bd6', 7, 7)
        at('#241a3d', 3, 3)
        at(vgrad(y - 12, ['#ffffff', '#00f0ff', '#00b8ff']), 0, 0)
        break
      }
      case 'horror': {
        ctx.shadowColor = 'rgba(120,0,0,0.9)'
        ctx.shadowBlur = 24
        stroke(line, cx, y, 10, '#1a0000')
        ctx.shadowColor = 'transparent'
        drips(ctx, cx - widths[i] / 2, y + size * 0.25, widths[i], size, line)
        fill(line, cx, y, vgrad(y, ['#ff3b3b', '#c00000', '#6e0000']))
        break
      }
      case 'shock':
        stroke(line, cx, y, 26, '#111')
        stroke(line, cx, y, 14, '#e8132b')
        fill(line, cx, y, vgrad(y, ['#fff7a8', '#ffd400', '#ff9a00']))
        break
      case 'trailer':
        ctx.shadowColor = 'rgba(255,255,255,0.45)'
        ctx.shadowBlur = 18
        fill(line, cx, y, vgrad(y, ['#ffffff', '#dfe6ee', '#9aa7b5']))
        ctx.shadowBlur = 0
        ctx.fillStyle = '#c8102e'
        ctx.fillRect(cx - widths[i] / 2, y - size * 0.62, widths[i], 5)
        ctx.fillRect(cx - widths[i] / 2, y + size * 0.58, widths[i], 5)
        break
      case 'stamp':
        ctx.save()
        ctx.translate(cx, c.height / 2)
        ctx.rotate(-0.07)
        fill(line, 0, y - c.height / 2, '#d4202a')
        ctx.restore()
        break
      case 'love':
        ctx.shadowColor = '#ff4f9a'
        ctx.shadowBlur = 26
        stroke(line, cx, y, 8, '#fff')
        ctx.shadowBlur = 0
        fill(line, cx, y, vgrad(y, ['#ffd6ea', '#ff6fae', '#e0186e']))
        heart(ctx, cx + widths[i] / 2 + size * 0.28, y - size * 0.3, size * 0.32, '#ff3d7f')
        break
      case 'blush':
        stroke(line, cx, y, 22, '#fff')
        fill(line, cx, y, vgrad(y, ['#ffb3cf', '#ff7aa8']))
        for (const sx of [-1, 1]) blushMark(ctx, cx + sx * (widths[i] / 2 - size * 0.3), y + size * 0.2, size * 0.32)
        break
      case 'blue':
        ctx.shadowColor = 'rgba(40,90,220,0.9)'
        ctx.shadowBlur = 22
        fill(line, cx, y, vgrad(y, ['#ffffff', '#cfe0ff', '#7ea7ff']))
        ctx.shadowBlur = 0
        rainLines(ctx, cx, y, widths[i], size, line)
        break
      case 'tears':
        stroke(line, cx, y, 22, '#fff')
        stroke(line, cx, y, 8, '#1f4fa8')
        fill(line, cx, y, vgrad(y, ['#c9ecff', '#4aa8ff', '#2b6fe0']))
        tearDrops(ctx, cx, y, widths[i], size, line)
        break
      case 'deadpan':
        stroke(line, cx, y, 12, '#2b2b2b')
        fill(line, cx, y, '#d6d6d6')
        if (i === 0) sweat(ctx, cx + widths[i] / 2 + size * 0.15, y - size * 0.45, size * 0.4)
        break
      case 'rage':
        ctx.shadowColor = 'rgba(255,60,0,0.95)'
        ctx.shadowBlur = 30
        stroke(line, cx, y, 22, '#2a0000')
        ctx.shadowBlur = 0
        fill(line, cx, y, vgrad(y, ['#ffe259', '#ff7a00', '#e01010']))
        if (i === 0) angerMark(ctx, cx + widths[i] / 2 + size * 0.25, y - size * 0.45, size * 0.6)
        break
      case 'cozy':
        ctx.shadowColor = 'rgba(90,50,10,0.55)'
        ctx.shadowBlur = 6
        ctx.shadowOffsetY = 5
        fill(line, cx, y, '#fff1d6')
        ctx.shadowColor = 'transparent'
        break
      case 'pop':
        stroke(line, cx, y, 18, '#111')
        fill(line, cx, y, '#fff')
        break
      case 'classic':
      case 'boxdark':
        fill(line, cx, y + 4, box!.fg)
        break
      case 'gold':
        stroke(line, cx, y, 10, '#5a3d0a')
        fill(line, cx, y, vgrad(y, ['#FCF6BA', '#E6B93A', '#AA771C']))
        break
      case 'neon':
        ctx.shadowColor = '#3df2ff'
        ctx.shadowBlur = 30
        stroke(line, cx, y, 6, '#3df2ff')
        ctx.shadowBlur = 12
        fill(line, cx, y, '#e8feff')
        ctx.shadowBlur = 0
        break
      case 'neonscript':
        ctx.shadowColor = '#ff3df2'
        ctx.shadowBlur = 36
        stroke(line, cx, y, 7, '#ff5ef7')
        ctx.shadowBlur = 14
        fill(line, cx, y, '#ffe8fd')
        ctx.shadowBlur = 0
        break
      case 'subtitle':
        stroke(line, cx, y, 9, 'rgba(0,0,0,0.85)')
        fill(line, cx, y, '#fff')
        break
      // short-video pop captions: heavy, thick black edge; key words yellow
      case 'punch':
      case 'punch-hot':
        stroke(line, cx, y + size * 0.05, 26, 'rgba(0,0,0,0.55)')
        stroke(line, cx, y, 22, '#111')
        fill(line, cx, y, style === 'punch' ? '#fff' : '#ffd43b')
        break
      case 'candy': {
        const g = ctx.createLinearGradient(cx - tw / 2, 0, cx + tw / 2, 0)
        g.addColorStop(0, '#ff6ec4')
        g.addColorStop(0.5, '#ffd36b')
        g.addColorStop(1, '#5ad1ff')
        stroke(line, cx, y, 16, '#fff')
        fill(line, cx, y, g)
        break
      }
      case 'script':
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = 12
        fill(line, cx, y, '#fff')
        ctx.shadowBlur = 0
        break
      case 'variety':
        // Variety-show title: thick white rim with a drop shadow, a dark
        // inner outline, and a warm gradient face.
        ctx.shadowColor = 'rgba(60,20,0,0.45)'
        ctx.shadowOffsetY = 10
        ctx.shadowBlur = 6
        stroke(line, cx, y, 40, '#fff')
        ctx.shadowColor = 'transparent'
        stroke(line, cx, y, 18, '#7a2e00')
        fill(line, cx, y, vgrad(y, ['#fff7a8', '#ffd21f', '#ff8a00']))
        break
      case 'comic':
        stroke(line, cx + 12, y + 12, 18, '#ff2d55')
        fill(line, cx + 12, y + 12, '#ff2d55')
        stroke(line, cx, y, 18, '#111')
        fill(line, cx, y, '#fff')
        break
      case 'block3d':
        for (let k = 16; k >= 1; k--) {
          stroke(line, cx + k * 0.9, y + k * 1.3, 14, k > 14 ? '#2a0a26' : '#8c1f63')
          fill(line, cx + k * 0.9, y + k * 1.3, '#8c1f63')
        }
        stroke(line, cx, y, 14, '#fff')
        fill(line, cx, y, vgrad(y, ['#ffc2e6', '#ff5fa8']))
        break
      case 'glitch':
        ctx.globalAlpha = 0.95
        fill(line, cx - 9, y - 2, '#00f0ff')
        fill(line, cx + 9, y + 2, '#ff1f6b')
        ctx.globalAlpha = 1
        fill(line, cx, y, '#ffffff')
        break
      case 'gamer':
        stroke(line, cx, y, 30, '#111')
        stroke(line, cx, y, 16, '#8a2be2')
        fill(line, cx, y, vgrad(y, ['#e4ff8a', '#7cff3b']))
        break
      case 'cute':
        stroke(line, cx, y, 34, '#ffe3ef')
        stroke(line, cx, y, 18, '#ff6fae')
        fill(line, cx, y, '#fff')
        break
      case 'retro':
        stroke(line, cx + 9, y + 9, 16, '#3b1c6b')
        fill(line, cx + 9, y + 9, '#3b1c6b')
        stroke(line, cx, y, 14, '#fff')
        fill(line, cx, y, vgrad(y, ['#ffd36b', '#ff5e7e', '#a04bff']))
        break
      case 'brush':
        stroke(line, cx, y, 18, '#fff')
        fill(line, cx, y, '#141414')
        break
      case 'title': {
        // Bold slanted title: a colour block shadow, a thick white rim, ink
        // face (the look of Chinese short-video cover titles).
        stroke(line, cx + 10, y + 12, 26, '#2f5bff')
        fill(line, cx + 10, y + 12, '#2f5bff')
        stroke(line, cx, y, 26, '#fff')
        fill(line, cx, y, '#111')
        break
      }
      case 'reels':
        ctx.shadowColor = 'rgba(0,0,0,0.55)'
        ctx.shadowBlur = 14
        ctx.shadowOffsetY = 6
        stroke(line, cx, y, 16, '#000')
        ctx.shadowColor = 'transparent'
        fill(line, cx, y, '#fff')
        break
      case 'vlog':
        ctx.shadowColor = 'rgba(0,0,0,0.4)'
        ctx.shadowBlur = 10
        fill(line, cx, y, '#fff')
        ctx.shadowBlur = 0
        ctx.fillStyle = '#ffd400'
        ctx.fillRect(cx - widths[i] / 2, y + size * 0.42, widths[i], 8)
        break
      case 'bubbly':
        stroke(line, cx, y + 8, 34, '#4a1240')
        stroke(line, cx, y, 30, '#fff')
        stroke(line, cx, y, 10, '#4a1240')
        fill(line, cx, y, vgrad(y, ['#ffd1f0', '#ff5fa8', '#ff8a3d']))
        break
      case 'hand':
        ctx.shadowColor = 'rgba(0,0,0,0.5)'
        ctx.shadowBlur = 8
        ctx.shadowOffsetY = 3
        fill(line, cx, y, '#fff')
        ctx.shadowColor = 'transparent'
        break
      case 'elegant':
        ctx.shadowColor = 'rgba(40,20,0,0.45)'
        ctx.shadowBlur = 10
        fill(line, cx, y, vgrad(y, ['#fff6dc', '#e9cf94', '#c79a4b']))
        ctx.shadowColor = 'transparent'
        break
      case 'tube':
        ctx.shadowColor = '#ff3d9a'
        ctx.shadowBlur = 34
        fill(line, cx, y, '#ff6ab8')
        ctx.shadowBlur = 10
        fill(line, cx, y, '#ffe6f3')
        ctx.shadowBlur = 0
        break
      case 'cyber':
        fill(line, cx - 6, y, '#00f0ff')
        fill(line, cx + 6, y, '#ff1f8f')
        fill(line, cx, y, '#f4ff3b')
        break
      case 'cursive':
        stroke(line, cx, y, 16, 'rgba(255,255,255,0.92)')
        fill(line, cx, y, '#121212')
        break
      case 'marker':
        ctx.save()
        ctx.translate(cx, y)
        ctx.rotate(-0.025)
        ctx.fillStyle = 'rgba(255,225,40,0.9)'
        ctx.beginPath()
        ctx.roundRect(-widths[i] / 2 - 22, size * 0.02, widths[i] + 44, size * 0.42, 10)
        ctx.fill()
        ctx.restore()
        fill(line, cx, y, '#161616')
        break
      case 'news':
        fill(line, cx, y + 2, '#fff')
        break
      default:
        fill(line, cx, y, style === 'bubble' ? '#fff' : '#111')
    }
  })
  if (style === 'glitch') sliceGlitch(ctx, c.width, c.height, text)
  if (style.startsWith('say-')) cyberGlitch(c, 10, Math.floor(textRandom(text + style, 5)() * 0xffff), { slices: 2, shift: 2, noise: 10, bits: 5, edge: 3 })
  return trimCanvas(c, 6)
}

/** A repeatable random source for a text (so a redraw matches). */
function textRandom(text: string, salt = 0) {
  let seed = 7 + salt
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) & 0xffff
  return () => ((seed = (seed * 1103 + 12345) & 0xffff) / 0xffff)
}

/** The show's talk bubble, as pixel art: the host's colour, stepped corners,
 *  a stepped tail down to the left or right (towards whoever is talking), and
 *  a hard offset shadow. One block is 10 px, the size of one pixel of the
 *  pixel font at 120 px. */
function sayBubble(ctx: CanvasRenderingContext2D, cx: number, cy: number, tw: number, bh: number, style: string) {
  const u = 10
  const snap = (v: number) => Math.round(v / u) * u
  const fox = style.includes('fox')
  const right = style.endsWith('-r')
  const bar = style === 'say-bar'
  const w = snap(tw + (bar ? 160 : 110))
  const h = snap(bh + (bar ? 30 : 50))
  const x0 = snap(cx - w / 2)
  const y0 = snap(cy - h / 2 - 20)
  const tx = snap(right ? x0 + w * 0.74 : x0 + w * 0.26)
  const dir = right ? 1 : -1
  // rectangles: the body as a stepped rounded box, the tail as a staircase
  const rects: [number, number, number, number][] = [
    [x0 + 3 * u, y0, w - 6 * u, h],
    [x0 + u, y0 + u, w - 2 * u, h - 2 * u],
    [x0, y0 + 3 * u, w, h - 6 * u],
  ]
  if (!bar)
    for (let i = 0; i < 5; i++) {
      const a = tx + dir * (2 + i) * u * 1.4
      const b = tx - dir * (4 - 2 * i) * u
      rects.push([Math.min(a, b), y0 + h + i * u - u, Math.abs(a - b), u])
    }
  const paint = (col: string, grow: number, dx: number, dy: number) => {
    ctx.fillStyle = col
    for (const [x, y, rw, rh] of rects) if (rw > 0) ctx.fillRect(snap(x - grow + dx), y - grow + dy, snap(rw + 2 * grow), rh + 2 * grow)
  }
  // a thick block: an ink edge round the whole volume, a darker side going
  // three blocks down-right, a thinner ink line round the face, then the face
  // with a light top-left and dark bottom-right bevel
  const [face, light, dark] = bar || fox ? ['#ffc79a', '#ffe6d1', '#e08a52'] : ['#d6cdff', '#f1edff', '#9d8de8']
  for (let k = 3; k >= 0; k--) paint('#241a3d', 2 * u, k * u, k * u)
  for (let k = 3; k >= 1; k--) paint('#4b3b80', 0, k * u, k * u)
  paint('#241a3d', u, 0, 0)
  paint(face, 0, 0, 0)
  ctx.fillStyle = light
  ctx.fillRect(x0 + 3 * u, y0, w - 6 * u, u)
  ctx.fillRect(x0, y0 + 3 * u, u, h - 6 * u)
  ctx.fillStyle = dark
  ctx.fillRect(x0 + 3 * u, y0 + h - u, w - 6 * u, u)
  ctx.fillRect(x0 + w - u, y0 + 3 * u, u, h - 6 * u)
  ctx.fillStyle = face // (the tail runs on from the face: no bevel line across it)
  for (const [x, y, rw, rh] of rects.slice(3)) if (rw > 0) ctx.fillRect(snap(x), y, snap(rw), rh)
  if (!bar) {
    // Y2K shine: a white glint in the top-left corner
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x0 + 2 * u, y0 + 2 * u, 3 * u, u)
    ctx.fillRect(x0 + 2 * u, y0 + 3 * u, u, u)
  } else {
    // (a title bar: no tail, an ink stripe at its left end)
    ctx.fillStyle = '#241a3d'
    ctx.fillRect(x0 + 3 * u, y0 + 2 * u, u, h - 4 * u)
  }
}

/** Blood drips hanging under a line of text. */
function drips(ctx: CanvasRenderingContext2D, x0: number, y: number, w: number, size: number, text: string) {
  const r = textRandom(text, 3)
  const n = Math.max(3, Math.round(w / (size * 0.55)))
  ctx.fillStyle = '#a80000'
  for (let k = 0; k < n; k++) {
    if (r() < 0.35) continue
    const x = x0 + ((k + 0.2 + r() * 0.6) / n) * w
    const len = size * (0.15 + r() * 0.45)
    const dw = size * (0.035 + r() * 0.035)
    ctx.beginPath()
    ctx.moveTo(x - dw, y - size * 0.1)
    ctx.lineTo(x - dw * 0.7, y + len)
    ctx.arc(x, y + len, dw * 0.75, Math.PI, 0, true)
    ctx.lineTo(x + dw, y - size * 0.1)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(x, y + len + dw * 1.6, dw * 0.85, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** A jagged comic starburst behind the text. */
function starburst(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, text: string) {
  const r = textRandom(text, 9)
  const pts = 22
  for (const [scale, color] of [[1.12, '#111'], [1, '#e8132b'], [0.86, '#fff']] as const) {
    ctx.beginPath()
    for (let k = 0; k < pts * 2; k++) {
      const a = (k / (pts * 2)) * Math.PI * 2
      const out = k % 2 === 0 ? 1 + r() * 0.12 : 0.72
      ctx.lineTo(cx + Math.cos(a) * rx * out * scale, cy + Math.sin(a) * ry * out * scale)
    }
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
}

/** A heart, centred at (x, y), `s` across. */
function heart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(0.25)
  ctx.beginPath()
  ctx.moveTo(0, s * 0.35)
  ctx.bezierCurveTo(-s * 0.6, -s * 0.05, -s * 0.35, -s * 0.55, 0, -s * 0.22)
  ctx.bezierCurveTo(s * 0.35, -s * 0.55, s * 0.6, -s * 0.05, 0, s * 0.35)
  ctx.fillStyle = color
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = s * 0.1
  ctx.stroke()
  ctx.fill()
  ctx.restore()
}

/** Pink cheeks with three little strokes. */
function blushMark(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save()
  ctx.fillStyle = 'rgba(255,110,150,0.75)'
  ctx.beginPath()
  ctx.ellipse(x, y, s * 0.55, s * 0.28, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#ff4f86'
  ctx.lineWidth = s * 0.07
  ctx.lineCap = 'round'
  for (let k = -1; k <= 1; k++) {
    ctx.beginPath()
    ctx.moveTo(x + k * s * 0.22 - s * 0.06, y + s * 0.12)
    ctx.lineTo(x + k * s * 0.22 + s * 0.06, y - s * 0.12)
    ctx.stroke()
  }
  ctx.restore()
}

/** Slanted rain streaks over a line. */
function rainLines(ctx: CanvasRenderingContext2D, cx: number, y: number, w: number, size: number, text: string) {
  const r = textRandom(text, 5)
  ctx.save()
  ctx.strokeStyle = 'rgba(200,220,255,0.7)'
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  for (let k = 0; k < Math.round(w / 40); k++) {
    const x = cx - w / 2 - size * 0.2 + r() * (w + size * 0.4)
    const yy = y - size * 0.7 + r() * size * 1.4
    const l = size * (0.12 + r() * 0.18)
    ctx.beginPath()
    ctx.moveTo(x, yy)
    ctx.lineTo(x - l * 0.25, yy + l)
    ctx.stroke()
  }
  ctx.restore()
}

/** A drop shape (tear, sweat), point up. */
function drop(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, fillColor: string) {
  ctx.beginPath()
  ctx.moveTo(x, y - s * 0.6)
  ctx.bezierCurveTo(x + s * 0.1, y - s * 0.3, x + s * 0.4, y - s * 0.05, x + s * 0.4, y + s * 0.18)
  ctx.arc(x, y + s * 0.18, s * 0.4, 0, Math.PI)
  ctx.bezierCurveTo(x - s * 0.4, y - s * 0.05, x - s * 0.1, y - s * 0.3, x, y - s * 0.6)
  ctx.fillStyle = fillColor
  ctx.fill()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = s * 0.08
  ctx.stroke()
}

function tearDrops(ctx: CanvasRenderingContext2D, cx: number, y: number, w: number, size: number, text: string) {
  const r = textRandom(text, 7)
  const n = Math.max(2, Math.round(w / (size * 1.2)))
  for (let k = 0; k < n; k++) drop(ctx, cx - w / 2 + ((k + 0.3 + r() * 0.4) / n) * w, y + size * (0.62 + r() * 0.25), size * (0.22 + r() * 0.1), '#58b6ff')
}

/** An anime sweat drop. */
const sweat = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number) => drop(ctx, x, y, s, '#7cc8ff')

/** An anime anger mark (four bent strokes). */
function angerMark(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = '#ff1a1a'
  ctx.lineWidth = s * 0.16
  ctx.lineCap = 'round'
  for (let k = 0; k < 4; k++) {
    ctx.rotate(Math.PI / 2)
    ctx.beginPath()
    ctx.moveTo(s * 0.12, -s * 0.45)
    ctx.quadraticCurveTo(s * 0.12, -s * 0.12, s * 0.45, -s * 0.12)
    ctx.stroke()
  }
  ctx.restore()
}

/** Shifts a few horizontal bands sideways (a "glitch"), the same way for the
 *  same text so a redraw matches. */
function sliceGlitch(ctx: CanvasRenderingContext2D, w: number, h: number, text: string) {
  let seed = 7
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) & 0xffff
  const rnd = () => ((seed = (seed * 1103 + 12345) & 0xffff) / 0xffff)
  for (let k = 0; k < 4; k++) {
    const y = Math.floor(h * (0.3 + rnd() * 0.4))
    const bh = Math.floor(6 + rnd() * 16)
    const dx = Math.round((rnd() - 0.5) * 50)
    const band = ctx.getImageData(0, y, w, bh)
    ctx.clearRect(0, y, w, bh)
    ctx.putImageData(band, dx, y)
  }
}

/** Crops away transparent edges (keeping a small margin). */
function trimCanvas(c: HTMLCanvasElement, margin: number): HTMLCanvasElement {
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const { width: w, height: h } = c
  const d = ctx.getImageData(0, 0, w, h).data
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) {
    const row = y * w * 4
    for (let x = 0; x < w; x++) {
      if (d[row + x * 4 + 3] > 6) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return c
  x0 = Math.max(0, x0 - margin)
  y0 = Math.max(0, y0 - margin)
  x1 = Math.min(w - 1, x1 + margin)
  y1 = Math.min(h - 1, y1 + margin)
  const out = document.createElement('canvas')
  out.width = x1 - x0 + 1
  out.height = y1 - y0 + 1
  out.getContext('2d')!.drawImage(c, -x0, -y0)
  return out
}

/** A photo from the album as a sticker: downscaled, and — unless it's a
 *  PNG that may already have its own transparent cut-out — given a white
 *  instant-photo border and soft shadow. */
export async function photoSticker(file: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 900 / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const framed = file.type !== 'image/png' && file.type !== 'image/webp' && file.type !== 'image/gif'
  const border = framed ? Math.round(Math.max(w, h) * 0.05) : 0
  const shadow = framed ? border : 0
  const c = document.createElement('canvas')
  c.width = w + border * 2 + shadow * 2
  c.height = h + border * 2 + shadow * 2
  const ctx = c.getContext('2d')!
  if (framed) {
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = shadow
    ctx.shadowOffsetY = shadow * 0.3
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.roundRect(shadow, shadow, w + border * 2, h + border * 2, border * 0.5)
    ctx.fill()
    ctx.shadowColor = 'transparent'
  }
  ctx.drawImage(bmp, shadow + border, shadow + border, w, h)
  bmp.close?.()
  return c
}
