// Display fonts for text stickers and video titles. All are free to use
// commercially and embed (SIL Open Font License, or Apache 2.0 for Special Elite, Luckiest
// Guy and Permanent Marker), served by Google Fonts, except Smiley Sans
// (得意黑, OFL), served from public/fonts/, and Fusion Pixel (OFL) in public/fonts/fusion-pixel/; see docs/ASSETS.md.
// They're only fetched when text is first styled, and Google's CSS splits the
// Chinese ones into small pieces by character, so only the characters
// actually typed are downloaded.

const CSS =
  'https://fonts.googleapis.com/css2?family=Bangers&family=Bungee&family=Luckiest+Guy&family=Pacifico&family=Permanent+Marker' +
  '&family=Anton&family=Bebas+Neue&family=Titan+One&family=Monoton&family=Rubik+Glitch&family=Playfair+Display:ital,wght@1,700' +
  '&family=Creepster&family=Special+Elite&family=Great+Vibes&family=Caveat:wght@700&family=Noto+Serif+SC:wght@700;900' +
  '&family=Ma+Shan+Zheng&family=Long+Cang&family=ZCOOL+KuaiLe&family=ZCOOL+QingKe+HuangYou&family=ZCOOL+XiaoWei&family=Zhi+Mang+Xing&family=Liu+Jian+Mao+Cao&family=Noto+Sans+SC:wght@700;900&display=swap'

/** Chinese fallback after a Latin display font (which has no CJK glyphs). */
export const CJK_HEAVY = '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'

const PIXEL_CSS = '/fonts/fusion-pixel/fusion-pixel.css'
/** The pixel font for the show kit (Chinese + Latin), 12 px glyphs: draw it at multiples of 12. */
export const PIXEL = '"Fusion Pixel 12px Proportional Simplified Chinese"'

let linked = false
function link() {
  if (linked || typeof document === 'undefined') return
  linked = true
  const l = document.createElement('link')
  l.rel = 'stylesheet'
  l.href = CSS
  document.head.appendChild(l)
  // Fusion Pixel (OFL, self-hosted): split by character like Google's, for the show's pixel bubbles.
  const px = document.createElement('link')
  px.rel = 'stylesheet'
  px.href = PIXEL_CSS
  document.head.appendChild(px)
  // 得意黑 is slanted by design; registered as the normal style of its family.
  if (typeof FontFace !== 'undefined') document.fonts.add(new FontFace('Smiley Sans', 'url(/fonts/smiley-sans.woff2) format("woff2")', { display: 'swap' }))
}

/** Resolves once the faces in `font` that `text` needs are loaded (or after
 *  a few seconds, offline: the text is then drawn with the fallbacks). */
export async function fontReady(font: string, text: string): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  link()
  // The stylesheet has to arrive before the browser knows the faces exist.
  const sheet = new Promise<void>((resolve) => {
    const tick = (n: number) => {
      const hrefs = [...document.styleSheets].map((s) => s.href ?? '')
      const ok = hrefs.includes(CSS) && hrefs.some((h) => h.endsWith(PIXEL_CSS))
      if (ok || n > 60) resolve()
      else setTimeout(() => tick(n + 1), 50)
    }
    tick(0)
  })
  const load = sheet.then(() => document.fonts.load(font, text || 'Aa')).then(() => undefined)
  await Promise.race([load.catch(() => undefined), new Promise<void>((r) => setTimeout(r, 4000))])
}
