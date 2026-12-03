import { useEffect, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { createSky } from './sky';
import { createFrost } from './frost';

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
      onEnv(e) {
        const milk = e.milk.map((v) => Math.round(v * 255)).join(',');
        const next = e.weather + '|' + e.phase + '|' + milk + '|' + Math.round(e.fog * 20) + '|' + Math.round(e.night * 20);
        if (next === key) return;
        key = next;
        root.style.setProperty('--frost-rgb', milk);
        root.style.setProperty('--frost-a', String(0.2 + e.fog * 0.2));
        root.dataset.skyPhase = e.phase;
        root.dataset.skyWeather = e.weather;
        painted = `rgb(${e.top.map((v) => Math.round(v * 255)).join(',')})`;
        meta?.setAttribute('content', painted);
      },
    });
    const f = createFrost(frost.current);
    s.start();
    f.start();
    return () => {
      s.stop();
      f.stop();
      for (const p of ['--frost-rgb', '--frost-a']) root.style.removeProperty(p);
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
