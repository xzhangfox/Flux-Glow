// Flux "Depends" theme backdrop: a blue sky, two layers of slowly drifting
// clouds, and now and then a morpho butterfly that flies in, rests behind
// the frosted glass for a few seconds, and leaves. Shared by every Flux app
// (same code as Flux Trends' web/sky.js); ported from the portfolio hero
// (xzhangfox.github.io lib/morpho.ts) to plain 2D canvas. The whole sky sits
// behind one pane of frosted glass (.sky-frost), and every card adds its
// own, differently blurred glass on top. Add ?morpho to the URL to make it come quickly.

type Variant = { w: number; border: string; blue: [string, string, string]; inner: number; dots: string; dark?: number; band?: string };

const VARIANTS: Record<string, Variant> = {
  classic: { w: 0.8, border: '#0a0d18', blue: ['#06215e', '#1667ea', '#46c2ff'], inner: 0.84, dots: '#f4f7ff' },
  achilles: { w: 0.08, border: '#07080d', blue: ['#0a3fb0', '#1f8bff', '#57d3ff'], inner: 0.8, dots: '#dfe9ff', dark: 0.42 },
  helena: { w: 0.07, border: '#06070f', blue: ['#061a5c', '#0f49d4', '#2c9cff'], inner: 0.86, dots: '#e8f0ff', band: '#dcecff' },
  pearl: { w: 0.05, border: '#5c6185', blue: ['#8597d6', '#cdd6ff', '#fbf6ff'], inner: 0.9, dots: '#ffffff' },
};
const SPRITE = 256;
const SPAN = 0.7;
type Ctx = CanvasRenderingContext2D;
const forewing = (c: Ctx) => { c.beginPath(); c.moveTo(6, -14); c.bezierCurveTo(50, -70, 120, -112, 176, -118); c.bezierCurveTo(184, -90, 160, -40, 140, 6); c.bezierCurveTo(100, 16, 40, 14, 6, 6); c.closePath(); };
const hindwing = (c: Ctx) => { c.beginPath(); c.moveTo(6, 0); c.bezierCurveTo(60, -2, 120, 4, 146, 20); c.bezierCurveTo(162, 60, 134, 118, 84, 140); c.bezierCurveTo(50, 152, 22, 120, 8, 60); c.closePath(); };

function drawSprite(canvas: HTMLCanvasElement, name: string) {
  const v = VARIANTS[name];
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, SPRITE, SPRITE);
  c.translate(SPRITE / 2, SPRITE / 2 + 2); c.scale(SPRITE * SPAN / 2 / 178, SPRITE * SPAN / 2 / 178);
  for (const side of [1, -1]) {
    c.save(); c.scale(side, 1);
    for (const wing of [hindwing, forewing]) {
      wing(c); c.fillStyle = v.border; c.fill();
      c.save(); c.clip();
      const g = c.createRadialGradient(10, 0, 4, 10, 0, 190);
      g.addColorStop(0, v.blue[0]); g.addColorStop(0.32, v.blue[1]); g.addColorStop(0.72, v.blue[2]); g.addColorStop(1, v.blue[1]);
      c.save(); c.translate(6, 0); c.scale(v.inner, v.inner); c.translate(-6, 0); wing(c); c.restore();
      c.fillStyle = g; c.fill();
      if (v.dark) { c.save(); c.translate(6, 0); c.scale(v.dark, v.dark); c.translate(-6, 0); wing(c); c.restore(); c.fillStyle = v.border; c.globalAlpha = 0.9; c.fill(); c.globalAlpha = 1; }
      if (v.band && wing === forewing) { c.strokeStyle = v.band; c.lineWidth = 15; c.globalAlpha = 0.85; c.beginPath(); c.moveTo(70, -98); c.quadraticCurveTo(110, -40, 128, 2); c.stroke(); c.globalAlpha = 1; }
      c.restore();
    }
    c.fillStyle = v.dots;
    for (const [x, y, r] of [[156, -104, 4], [163, -82, 3.5], [154, -58, 3.2], [144, -34, 2.8], [128, 70, 2.6], [112, 104, 2.6], [86, 126, 2.4]]) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = '#1b130d'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(3, -30); c.quadraticCurveTo(14, -80, 32, -116); c.stroke();
    c.restore();
  }
  c.fillStyle = '#2b1e15';
  for (const [y, rx, ry] of [[-26, 7, 7], [-4, 10, 19], [42, 7, 42]]) { c.beginPath(); c.ellipse(0, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); }
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function pick() { let r = Math.random(); for (const [n, v] of Object.entries(VARIANTS)) { r -= v.w; if (r <= 0) return n; } return 'classic'; }

/** The sky's own colours, top → middle → horizon. A touch deeper than a
 *  pale day sky so white text on the frosted panels keeps its contrast. */
export const SKY_STOPS = ['#1b6cc0', '#4b98d6', '#a7d2ef'] as const;
const VEIL = 'rgba(14, 60, 124, 0.22)';

export function createSky(canvas: HTMLCanvasElement, { clouds = '/themes/sky_clouds.webp' }: { clouds?: string } = {}) {
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const forced = new URLSearchParams(location.search).has('morpho');
  const img = new Image(); img.src = clouds;
  const sprite = document.createElement('canvas'); sprite.width = sprite.height = SPRITE;
  let variant = 'classic'; drawSprite(sprite, variant);
  let W = 0, H = 0, raf = 0, last = 0, t = 0, running = false;
  const b = { state: 'idle' as 'idle' | 'enter' | 'rest' | 'leave', wait: forced ? 1.5 : rand(10, 25), t: 0, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, angle: 0, phase: 0, flap: 0.4, rest: 0, restAngle: 0, span: 90, wobble: rand(0, 9) };

  function resize() {
    if (!ctx) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawn() {
    b.span = Math.max(60, Math.min(120, Math.min(W, H) * 0.13));
    const edge = Math.floor(Math.random() * 4), u = Math.random(), m = b.span;
    b.x = edge === 0 ? -m : edge === 1 ? W + m : u * W;
    b.y = edge === 2 ? -m : edge === 3 ? H + m : u * H;
    // Rest near the sides, away from the main column of content; it still
    // crosses the cards on its way in and out.
    const side = Math.random() < 0.5;
    b.tx = W * (side ? rand(0.04, 0.2) : rand(0.8, 0.96)); b.ty = H * rand(0.2, 0.85);
    b.vx = (b.tx - b.x) * 0.2; b.vy = (b.ty - b.y) * 0.2; b.angle = Math.atan2(b.vy, b.vx);
    b.rest = rand(4, 8); b.restAngle = -Math.PI / 2 + rand(-0.5, 0.5); b.state = 'enter'; b.t = 0;
    const next = pick(); if (next !== variant) { variant = next; drawSprite(sprite, variant); }
  }

  function fly(dt: number, speed: number) {
    const dx = b.tx - b.x, dy = b.ty - b.y, dist = Math.hypot(dx, dy);
    const wander = (Math.sin(b.t * 1.3 + b.wobble) * 0.55 + Math.sin(b.t * 3.1 + b.wobble * 2) * 0.25) * Math.min(1, dist / 160);
    const heading = Math.atan2(dy, dx) + wander, want = speed * Math.min(1, dist / (speed * 0.9) + 0.08), k = Math.min(1, dt * 3.2);
    b.vx += (Math.cos(heading) * want - b.vx) * k; b.vy += (Math.sin(heading) * want - b.vy) * k;
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.angle = turn(b.angle, Math.atan2(b.vy, b.vx), Math.min(1, dt * 6));
    b.phase += dt * Math.PI * 2 * 4.2; b.flap = 0.78 + 0.6 * Math.sin(b.phase);
    return dist;
  }

  function stepButterfly(dt: number) {
    b.t += dt;
    const cruise = Math.max(110, Math.min(230, W * 0.16));
    if (b.state === 'idle') { if ((b.wait -= dt) <= 0) spawn(); return; }
    if (b.state === 'enter') { if (fly(dt, cruise) < 5) { b.state = 'rest'; b.t = 0; b.vx = b.vy = 0; } return; }
    if (b.state === 'rest') {
      b.angle = turn(b.angle, b.restAngle, Math.min(1, dt * 2.5));
      b.flap = mix(b.flap, 0.12 + 1.05 * Math.pow(Math.max(0, Math.sin(b.t * 0.85 - 0.6)), 4), Math.min(1, dt * 4));
      if (b.t > b.rest) { const a = rand(0, Math.PI * 2), far = Math.hypot(W, H) + b.span * 2; b.tx = b.x + Math.cos(a) * far; b.ty = b.y + Math.sin(a) * far; b.state = 'leave'; b.t = 0; }
      return;
    }
    fly(dt, cruise * 1.15);
    const m = b.span * 1.3;
    if (b.x < -m || b.y < -m || b.x > W + m || b.y > H + m) { b.state = 'idle'; b.wait = forced ? 4 : rand(40, 110); }
  }

  function drawClouds(c: Ctx) {
    if (!img.complete || !img.naturalWidth) return;
    // Two layers: near (big, faster) and far (smaller, slower, fainter);
    // tiles alternate with their mirror image so there is no seam.
    for (const [scale, speed, alpha, y] of [[1.25, 6, 0.85, 0.02], [0.8, 2.2, 0.35, 0.1]]) {
      const h = H * scale * 0.75, w = h * img.naturalWidth / img.naturalHeight;
      const off = ((t * speed) % (w * 2) + w * 2) % (w * 2);
      c.globalAlpha = alpha;
      for (let x = -off; x < W; x += w * 2) {
        c.drawImage(img, x, H * y, w, h);
        c.save(); c.translate(x + w * 2, H * y); c.scale(-1, 1); c.drawImage(img, 0, 0, w, h); c.restore();
      }
    }
    c.globalAlpha = 1;
  }

  function frame(now: number) {
    if (!ctx) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += reduced ? 0 : dt;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, SKY_STOPS[0]); g.addColorStop(0.55, SKY_STOPS[1]); g.addColorStop(1, SKY_STOPS[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const sun = ctx.createRadialGradient(W * 0.82, H * 0.08, 0, W * 0.82, H * 0.08, Math.max(W, H) * 0.5);
    sun.addColorStop(0, 'rgba(255,247,222,.5)'); sun.addColorStop(1, 'rgba(255,247,222,0)');
    ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);
    drawClouds(ctx);
    // A thin veil of deep blue over sky and clouds, so light text that sits
    // straight on the sky still reads where a cloud drifts behind it.
    ctx.fillStyle = VEIL; ctx.fillRect(0, 0, W, H);
    if (!reduced) {
      stepButterfly(dt);
      if (b.state !== 'idle') {
        const bob = Math.sin(b.phase) * b.span * 0.07 * Math.min(1, Math.hypot(b.vx, b.vy) / 60);
        const open = Math.max(0.08, Math.cos(b.flap)), size = b.span / SPAN;
        ctx.save(); ctx.translate(b.x, b.y - bob); ctx.rotate(b.angle + Math.PI / 2); ctx.scale(open, 1);
        ctx.shadowColor = 'rgba(70,194,255,.55)'; ctx.shadowBlur = 18;
        ctx.drawImage(sprite, -size / 2, -size / 2, size, size); ctx.restore();
      }
    }
    raf = reduced ? 0 : requestAnimationFrame(frame);
  }

  const onVis = () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (running && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  };
  const onResize = () => { resize(); if (reduced && running) frame(performance.now()); };
  img.onload = () => { if (running && reduced) frame(performance.now()); };
  return {
    start() {
      if (running) return; running = true; resize();
      addEventListener('resize', onResize); document.addEventListener('visibilitychange', onVis);
      last = 0; raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false; cancelAnimationFrame(raf); raf = 0;
      removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVis);
      ctx?.clearRect(0, 0, W, H);
    },
  };
}
