/** Synchronous clipping, plus a permanent thin pane. A new mask image
 *  must never briefly remove the entire frosted backdrop while loading. */
/** Anything inside [data-sky-solid] (a screen or a bar an app marks) never
 *  becomes a window: no clear porthole, no cut in the frost — except an
 *  element marked [data-sky-open] (the calendar's Food / Training switch). */
export const SKY_WINDOWS = 'header,nav,input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=hidden]),select,textarea,.sky-window,.sky-clear,[data-flux-window],.fx-launcher,.settings-trigger,.fg-mode,button[aria-haspopup=dialog]';
let current: number[][] = [];
/** The open windows' boxes right now ([x, y, w, h, radius], CSS px), so
 *  the glass canvas can keep its mist and ice out of them. */
export const windowBoxes = () => current;
export function createFrost(layer: HTMLElement, selector = SKY_WINDOWS) {
  let raf = 0, signature = '', previousFrame = -Infinity;
  const marked = new Set<Element>(), clearMarked = new Set<Element>();
  let base: HTMLDivElement | null = null;
  function tick(time: number) {
    raf = requestAnimationFrame(tick);
    if (document.hidden || time - previousFrame < 45) return;
    previousFrame = time;
    const W = innerWidth, H = innerHeight, boxes: number[][] = [], nextMarked = new Set<Element>(), clear = new Set<Element>();
    const hasDialog = !!document.querySelector('dialog[open],[role=dialog][aria-modal=true]:not([hidden])');
    if (!hasDialog) for (const element of document.querySelectorAll(selector)) {
      if (boxes.length >= 100 || element.closest('[hidden],.fx-dialog') || (element.closest('[data-sky-solid]') && !element.hasAttribute('data-sky-open'))) continue;
      const rect = element.getBoundingClientRect(), css = getComputedStyle(element);
      if (rect.width < 12 || rect.height < 12 || rect.width * rect.height > W * H * .45 || rect.bottom <= 0 || rect.top >= H || rect.right <= 0 || rect.left >= W || css.visibility === 'hidden') continue;
      if (element.matches('header,nav') && !['fixed','sticky'].includes(css.position)) continue;
      if (!element.matches('.sky-window,.sky-clear,[data-flux-window],.fx-launcher,.settings-trigger,.fg-mode,button[aria-haspopup=dialog],header,nav') && !(parseFloat(css.borderTopWidth) > 0 || !/^(transparent|rgba\(.*,[ ]*0\))$/.test(css.backgroundColor))) continue;
      let nested = false;
      for (let parent = element.parentElement; parent; parent = parent.parentElement) if (nextMarked.has(parent)) { nested = true; break; }
      if (nested) continue;
      nextMarked.add(element);
      const radius = css.borderTopLeftRadius.endsWith('%') ? parseFloat(css.borderTopLeftRadius) / 100 * Math.min(rect.width,rect.height) : parseFloat(css.borderTopLeftRadius) || 0;
      boxes.push([rect.left,rect.top,rect.width,rect.height,Math.min(radius,rect.width/2,rect.height/2)].map(n=>Math.round(n*2)/2));
    }
    // Portholes: a few round icon buttons on screen become open windows
    // (clear glass, data-sky-clear), so every app shows the sky outside
    // sharp somewhere, as through a small round window.
    let holes = 0;
    // Ones already open stay first in line, so a porthole never hops from
    // button to button (that read as flicker). Sizes come from the layout
    // box (offsetWidth), not the transformed one, so a hover lift or a
    // press scale can't push a button in and out of the size range.
    const candidates = [...clearMarked, ...document.querySelectorAll('button,a[href]')];
    if (!hasDialog) for (const element of candidates) {
      if (holes >= 4 || boxes.length >= 100) break;
      if (nextMarked.has(element) || !element.isConnected || element.closest('[hidden],.fx-dialog,[data-sky-solid]')) continue;
      const rect = element.getBoundingClientRect(), html = element as HTMLElement, ow = html.offsetWidth || rect.width, oh = html.offsetHeight || rect.height;
      if (ow < 28 || ow > 72 || Math.abs(ow - oh) > 4 || rect.bottom <= 0 || rect.top >= H || rect.right <= 0 || rect.left >= W) continue;
      const css = getComputedStyle(element);
      if (css.visibility === 'hidden' || parseFloat(css.opacity) < .5) continue;
      const round = css.borderTopLeftRadius.endsWith('%') ? parseFloat(css.borderTopLeftRadius) >= 49 : parseFloat(css.borderTopLeftRadius) >= rect.width / 2 - 1;
      if (!round || !(parseFloat(css.borderTopWidth) > 0 || !/^(transparent|rgba\(.*,[ ]*0\))$/.test(css.backgroundColor))) continue;
      let nested = false;
      for (let parent = element.parentElement; parent; parent = parent.parentElement) if (nextMarked.has(parent)) { nested = true; break; }
      if (nested) continue;
      nextMarked.add(element); clear.add(element); holes++;
      boxes.push([rect.left, rect.top, rect.width, rect.height, rect.width / 2].map(n => Math.round(n * 2) / 2));
    }
    for (const element of marked) if (!nextMarked.has(element)) element.removeAttribute('data-sky-window');
    for (const element of clearMarked) if (!clear.has(element)) element.removeAttribute('data-sky-clear');
    clearMarked.clear();
    for (const element of clear) { if (!element.hasAttribute('data-sky-clear')) element.setAttribute('data-sky-clear', ''); clearMarked.add(element); }
    marked.clear();
    for (const element of nextMarked) { if (!element.hasAttribute('data-sky-window')) element.setAttribute('data-sky-window',''); marked.add(element); }
    current = boxes;
    const next = `${W}x${H}:${boxes.join('|')}`;
    if (next === signature) return;
    signature = next;
    const paths = [`M0 0H${W}V${H}H0Z`, ...boxes.map(([x,y,w,h,r]) => `M${x+r} ${y}H${x+w-r}Q${x+w} ${y} ${x+w} ${y+r}V${y+h-r}Q${x+w} ${y+h} ${x+w-r} ${y+h}H${x+r}Q${x} ${y+h} ${x} ${y+h-r}V${y+r}Q${x} ${y} ${x+r} ${y}Z`)];
    const clip = `path(evenodd, '${paths.join('')}')`;
    // The thin base pane gets the same holes, so a window shows the sky
    // with no blur at all.
    if (CSS.supports('clip-path',clip)) for (const pane of [layer, base]) if (pane) { pane.style.clipPath = clip; pane.style.setProperty('-webkit-clip-path',clip); }
  }
  return {
    start() {
      if (raf) return;
      layer.style.maskImage = 'none'; layer.style.setProperty('-webkit-mask-image','none');
      base = document.createElement('div'); base.className = 'sky-frost-base'; base.setAttribute('aria-hidden','true');
      base.style.cssText = 'position:fixed;inset:0;z-index:-8;pointer-events:none;background:rgba(186,217,240,.075);backdrop-filter:blur(1.5px) saturate(1.05);-webkit-backdrop-filter:blur(1.5px) saturate(1.05)';
      layer.before(base); signature = ''; previousFrame = -Infinity; raf = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(raf); raf = 0; base?.remove(); base = null; current = [];
      for (const element of marked) element.removeAttribute('data-sky-window'); marked.clear();
      for (const element of clearMarked) element.removeAttribute('data-sky-clear'); clearMarked.clear();
      layer.style.clipPath = ''; layer.style.setProperty('-webkit-clip-path',''); layer.style.maskImage = ''; layer.style.setProperty('-webkit-mask-image','');
    },
  };
}
