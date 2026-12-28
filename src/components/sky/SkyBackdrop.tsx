import { useEffect, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { createSky } from './sky';
import { createFrost } from './frost';

/** The colour of the frosted sky where it meets the top and bottom of the
 *  screen, deepened toward the glass bars that usually sit there. iOS
 *  home-screen apps can leave a strip under the status bar or over the
 *  home indicator that no element draws into; iOS fills it with the page
 *  background, so the page background (--sky-edge) and the browser bar
 *  (theme-color) take this colour instead of the bare azure sky. */
function edgeColor(e: { top: number[]; milk: number[]; fog: number }) {
  const a = 0.2 + e.fog * 0.2;
  const tint = [20, 70, 130];
  const glass = [12, 40, 80];
  return `rgb(${e.top
    .map((v, i) => {
      const frosted = (v * 255 * 0.88 + tint[i] * 0.12) * (1 - a) + e.milk[i] * 255 * a;
      return Math.round(frosted * 0.65 + glass[i] * 0.35);
    })
    .join(',')})`;
}

/** The living sky behind the Depends theme, under one pane of frosted
 *  glass with the controls cut out as clearer windows, and beads of rain
 *  on the glass. Sits just above .global-bg and under every card. The
 *  frost takes the sky's colour as the hours pass (--frost-rgb). */
function SkyLayers() {
  const sky = useRef<HTMLCanvasElement>(null);
  const frost = useRef<HTMLDivElement>(null);
  const drops = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!sky.current || !frost.current) return;
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"]');
    const before = meta?.getAttribute('content') ?? null;
    let key = '';
    let painted = '';
    const s = createSky(sky.current, {
      drops: drops.current,
      // (the camera, the photo and video editors and the caption studio cover
      // it: it holds still there, so the camera and the export get the GPU)
      pauseWhen: '.fg-app-viewport:not(.fg-welcome)',
      onEnv(e) {
        const milk = e.milk.map((v) => Math.round(v * 255)).join(',');
        const next = e.weather + '|' + e.phase + '|' + milk + '|' + Math.round(e.fog * 20) + '|' + Math.round(e.night * 20);
        if (next === key) return;
        key = next;
        root.style.setProperty('--frost-rgb', milk);
        root.style.setProperty('--frost-a', String(0.2 + e.fog * 0.2));
        root.dataset.skyPhase = e.phase;
        root.dataset.skyWeather = e.weather;
        painted = edgeColor(e);
        root.style.setProperty('--sky-edge', painted);
        meta?.setAttribute('content', painted);
      },
    });
    const f = createFrost(frost.current);
    s.start();
    f.start();
    return () => {
      s.stop();
      f.stop();
      for (const p of ['--frost-rgb', '--frost-a', '--sky-edge']) root.style.removeProperty(p);
      delete root.dataset.skyPhase;
      delete root.dataset.skyWeather;
      // Give the browser bar back, unless the app has already repainted it.
      if (meta && before !== null && meta.getAttribute('content') === painted) meta.setAttribute('content', before);
    };
  }, []);
  return (
    <>
      <canvas ref={sky} className="sky-canvas" aria-hidden="true" />
      <div ref={frost} className="sky-frost" aria-hidden="true" />
      <canvas ref={drops} className="sky-drops" aria-hidden="true" />
    </>
  );
}

/** Mount next to <div className="global-bg" />; renders only in Depends. */
export function SkyBackdrop() {
  const { theme } = useTheme();
  return theme === 'sky' ? <SkyLayers /> : null;
}
