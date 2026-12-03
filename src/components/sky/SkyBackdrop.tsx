import { useEffect, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { createSky } from './sky';
import { createFrost } from './frost';

/** The living sky behind the Depends theme, under one pane of frosted
 *  glass with the controls cut out as clearer windows. Sits just above
 *  .global-bg and under every card. */
function SkyLayers() {
  const sky = useRef<HTMLCanvasElement>(null);
  const frost = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sky.current || !frost.current) return;
    const s = createSky(sky.current);
    const f = createFrost(frost.current);
    s.start();
    f.start();
    return () => { s.stop(); f.stop(); };
  }, []);
  return (
    <>
      <canvas ref={sky} className="sky-canvas" aria-hidden="true" />
      <div ref={frost} className="sky-frost" aria-hidden="true" />
    </>
  );
}

/** Mount next to <div className="global-bg" />; renders only in Depends. */
export function SkyBackdrop() {
  const { theme } = useTheme();
  return theme === 'sky' ? <SkyLayers /> : null;
}
