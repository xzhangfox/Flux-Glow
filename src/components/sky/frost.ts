// The Depends theme's full-screen frosted glass (same idea as Flux Trends'
// web/frost.js and the portfolio hero): the whole sky sits behind one pane
// of frost, and the controls are "windows" cut into it, glazed with a much
// thinner glass, so the sky and the butterfly show through them more
// clearly. Each frame the pane's mask is rebuilt with a hole at every
// window's rect (only when something moved).

/** Candidate windows: the app's bars, text fields and pickers, plus
 *  anything marked .sky-window. Bars count only when they are pinned
 *  (fixed/sticky), and fields only when they draw their own box, so a
 *  page's section <header> or a bare input inside a styled wrapper is
 *  left alone. Each window gets data-sky-window for its glass styling. */
export const SKY_WINDOWS = [
  'header',
  'nav',
  'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=hidden])',
  'select',
  'textarea',
  '.sky-window',
].join(',');

export function createFrost(layer: HTMLElement, windows: string = SKY_WINDOWS) {
  let raf = 0;
  let sig = '';
  const marked = new Set<Element>();
  function isWindow(el: Element) {
    if (el.classList.contains('sky-window')) return true;
    const cs = getComputedStyle(el);
    if (el.matches('header, nav')) return cs.position === 'fixed' || cs.position === 'sticky';
    const boxed = parseFloat(cs.borderTopWidth) > 0 || !/rgba\(.*,\s*0\)|transparent/.test(cs.backgroundColor);
    return boxed;
  }
  function radius(el: Element, w: number, h: number) {
    const r = getComputedStyle(el).borderTopLeftRadius;
    const v = r.endsWith('%') ? (Math.min(w, h) * parseFloat(r)) / 100 : parseFloat(r) || 0;
    return Math.min(v, w / 2, h / 2);
  }
  function tick() {
    const W = innerWidth, H = innerHeight;
    const holes: number[][] = [];
    for (const el of document.querySelectorAll(windows)) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
      // A window inside another window would just reopen the same hole.
      if (el.parentElement?.closest('[data-sky-window]')) continue;
      if (!isWindow(el)) continue;
      el.setAttribute('data-sky-window', '');
      marked.add(el);
      holes.push([r.left, r.top, r.width, r.height, radius(el, r.width, r.height)].map((n) => Math.round(n * 2) / 2));
    }
    const next = W + 'x' + H + holes.join('|');
    if (next !== sig) {
      sig = next;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="white"/>${holes
        .map(([x, y, w, h, rx]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="black"/>`)
        .join('')}</svg>`;
      const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
      layer.style.maskImage = url;
      layer.style.setProperty('-webkit-mask-image', url);
    }
    raf = requestAnimationFrame(tick);
  }
  return {
    start() { if (!raf) { sig = ''; raf = requestAnimationFrame(tick); } },
    stop() {
      cancelAnimationFrame(raf); raf = 0;
      for (const el of marked) el.removeAttribute('data-sky-window');
      marked.clear();
      layer.style.maskImage = '';
      layer.style.setProperty('-webkit-mask-image', '');
    },
  };
}
