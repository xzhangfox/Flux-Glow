// Display fonts for text stickers and video titles. All are free to use
// commercially and embed (SIL Open Font License, or Apache 2.0 for Luckiest
// Guy and Permanent Marker), served by Google Fonts; see docs/ASSETS.md.
// They're only fetched when text is first styled, and Google's CSS splits the
// Chinese ones into small pieces by character, so only the characters
// actually typed are downloaded.

const CSS =
  'https://fonts.googleapis.com/css2?family=Bangers&family=Bungee&family=Luckiest+Guy&family=Pacifico&family=Permanent+Marker' +
  '&family=Ma+Shan+Zheng&family=Long+Cang&family=ZCOOL+KuaiLe&family=ZCOOL+QingKe+HuangYou&family=Noto+Sans+SC:wght@700;900&display=swap'

/** Chinese fallback after a Latin display font (which has no CJK glyphs). */
export const CJK_HEAVY = '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'

let linked = false
function link() {
  if (linked || typeof document === 'undefined') return
  linked = true
  const l = document.createElement('link')
  l.rel = 'stylesheet'
  l.href = CSS
  document.head.appendChild(l)
}

/** Resolves once the faces in `font` that `text` needs are loaded (or after
 *  a few seconds, offline: the text is then drawn with the fallbacks). */
export async function fontReady(font: string, text: string): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  link()
  // The stylesheet has to arrive before the browser knows the faces exist.
  const sheet = new Promise<void>((resolve) => {
    const tick = (n: number) => {
      const ok = [...document.styleSheets].some((s) => s.href === CSS)
      if (ok || n > 60) resolve()
      else setTimeout(() => tick(n + 1), 50)
    }
    tick(0)
  })
  const load = sheet.then(() => document.fonts.load(font, text || 'Aa')).then(() => undefined)
  await Promise.race([load.catch(() => undefined), new Promise<void>((r) => setTimeout(r, 4000))])
}
