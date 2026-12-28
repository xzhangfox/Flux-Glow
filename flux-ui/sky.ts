import { currentEnvironment, startWeatherService, subscribe } from './ambient';
import { paintSnow, createGlass } from './winter';
import { createClouds, cloudMood } from './clouds';
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// Flux "Depends" theme backdrop, shared by every Flux app (same as Flux
// Trends' web/sky.js). A sky that follows the local time (deep night,
// before dawn, morning, day, dusk, night) and the weather (clear, mist,
// light rain, heavy rain): two layers of drifting clouds tinted by the
// hour, stars and moonlight at night, rain streaks, beads of water on the
// glass, and, in fair daylight, now and then a morpho butterfly that flies
// in, rests for a few seconds and leaves. The palette table and the rain
// cycle are the portfolio hero's (xzhangfox.github.io
// lib/sceneEnvironment.ts, renderHeroScene.ts; the butterfly is
// lib/morpho.ts), so the homepage and every Flux app show the same sky at
// the same moment. It all sits behind one pane of frosted glass
// (.sky-frost, frost.ts). Add ?morpho to the URL to make the butterfly
// come quickly, ?hour=19.5&weather=storm to preview a moment.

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

const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const smooth = (n: number) => { const t = clamp(n); return t * t * (3 - 2 * t); };
const approach = (cur: number, target: number, seconds: number, dt: number) => mix(cur, target, 1 - Math.exp(-Math.max(0, dt) / seconds));

// The homepage's "aesthetic weather": at most one shower per 6 hours,
// deterministic, not a forecast.

type RGB = number[];
const NIGHT: [number, number][] = [[0, 1], [4, 1], [6, .08], [8, 0], [16, 0], [18, .05], [20, .75], [22, 1], [24, 1]];
const SKY: { h: number; top: RGB; bottom: RGB; cloud: RGB; milk: RGB }[] = [
  { h: 0, top: [.025, .045, .11], bottom: [.13, .20, .34], cloud: [.42, .51, .68], milk: [.105, .145, .22] },
  { h: 4, top: [.09, .08, .20], bottom: [.37, .31, .47], cloud: [.48, .44, .60], milk: [.23, .24, .34] },
  { h: 6, top: [.44, .57, .73], bottom: [.94, .78, .69], cloud: [1, .90, .85], milk: [.82, .83, .85] },
  { h: 8, top: [.25, .59, .82], bottom: [.70, .85, .92], cloud: [1, .98, .94], milk: [.82, .89, .91] },
  { h: 12, top: [.16, .53, .82], bottom: [.55, .78, .92], cloud: [1, 1, 1], milk: [.84, .90, .92] },
  { h: 16, top: [.28, .56, .78], bottom: [.81, .80, .81], cloud: [1, .96, .88], milk: [.85, .88, .90] },
  { h: 18.5, top: [.29, .27, .48], bottom: [.96, .53, .43], cloud: [1, .76, .65], milk: [.79, .73, .78] },
  { h: 20.5, top: [.06, .07, .19], bottom: [.26, .23, .40], cloud: [.43, .42, .60], milk: [.20, .22, .33] },
  { h: 22, top: [.025, .045, .11], bottom: [.13, .20, .34], cloud: [.42, .51, .68], milk: [.105, .145, .22] },
  { h: 24, top: [.025, .045, .11], bottom: [.13, .20, .34], cloud: [.42, .51, .68], milk: [.105, .145, .22] },
];
function between<T>(table: T[], hourOf: (r: T) => number, h: number, f: (a: T, b: T, t: number) => number | Record<string, RGB>) {
  const i = Math.max(1, table.findIndex((r, k) => k > 0 && h <= hourOf(r)));
  const a = table[i - 1], b = table[i];
  return f(a, b, smooth((h - hourOf(a)) / (hourOf(b) - hourOf(a))));
}
type Palette = { top: RGB; bottom: RGB; cloud: RGB; milk: RGB };
const palette = (h: number) => between(SKY, (r) => r.h, h, (a, b, t) => Object.fromEntries((['top', 'bottom', 'cloud', 'milk'] as const).map((k) => [k, a[k].map((v, i) => mix(v, b[k][i], t))]))) as Palette;
const nightAt = (h: number) => between(NIGHT, (r) => r[0], h, (a, b, t) => mix(a[1], b[1], t)) as number;
const sunsetAt = (h: number) => smooth((h - 16.25) / 1.25) * (1 - smooth((h - 19.25) / 1.25));
const rgb = (c: RGB, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v) * 255)).join(',')},${a})`;
export const PHASES = { deep: ['深夜', 'Deep night'], predawn: ['凌晨', 'Before dawn'], morning: ['清晨', 'Morning'], day: ['白天', 'Day'], dusk: ['傍晚', 'Dusk'], night: ['夜晚', 'Night'] };
export const WEATHERS = { snow: ['下雪', 'Snow'], frost: ['霜冻', 'Frost'], clear: ['晴朗', 'Clear'], mist: ['晨雾', 'Mist'], drizzle: ['小雨', 'Light rain'], storm: ['暴雨', 'Heavy rain'] };
export type SkyPhase = keyof typeof PHASES;
export type SkyWeather = keyof typeof WEATHERS;
const phaseAt = (h: number): SkyPhase => h < 4 ? 'deep' : h < 6 ? 'predawn' : h < 9 ? 'morning' : h < 17 ? 'day' : h < 20 ? 'dusk' : 'night';

/** Where the sky is now. Preview any moment with ?hour=19.5&weather=storm
 *  (clear | mist | drizzle | storm). */
export function environment(now = new Date()) {
  const weather = currentEnvironment(now), hour = weather.hour;
  return { ...weather, night: nightAt(hour), sunset: sunsetAt(hour), phase: phaseAt(hour) };
}

export type SkyEnv = ReturnType<typeof environment>;
/** What the frame hands back: the env (with eased rain/fog), the frost's
 *  milk colour and the sky's top colour, both 0..1 RGB. */
export type SkyFrame = SkyEnv & { milk: RGB; top: RGB };

/** Over the sky (not the butterfly or the beads), a thin veil of deep
 *  blue in daylight, so light text that sits on the frost still reads
 *  where a bright cloud drifts behind it. */
const VEIL = [14, 60, 124];

type Opts = { clouds?: string; drops?: HTMLCanvasElement | null; onEnv?: (f: SkyFrame) => void;
  /** While something matching this is on the page (a screen that covers the sky, or a modal over it), the sky holds still. */
  pauseWhen?: string };

export function createSky(canvas: HTMLCanvasElement, { clouds = '/themes/sky_clouds.webp', drops: dropCanvas = null, onEnv = () => {}, pauseWhen = '' }: Opts = {}) {
  const ctx = canvas.getContext('2d')!;
  const dctx = dropCanvas?.getContext('2d') ?? null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const forced = new URLSearchParams(location.search).has('morpho');
  const cloudDeck = createClouds(clouds), glass = createGlass();
  const sprite = document.createElement('canvas'); sprite.width = sprite.height = SPRITE;
  let variant = 'classic'; drawSprite(sprite, variant);
  let W = 0, H = 0, raf = 0, last = 0, t = 0, running = false, envAt = 0, glassDirty = true, touched = -1e9, coverAt = -1e9, covered = false;
  // How often the sky is repainted: it drifts slowly behind the frost, so
  // 30 times a second is as smooth as 60 there; and while a finger is on
  // the page (scrolling, tapping, dragging) it steps aside to 15, so the
  // page answers first.
  const STEP = 1000 / 30, BUSY_STEP = 1000 / 15, BUSY_MS = 700;
  const onTouch = () => { touched = performance.now(); };
  const TOUCH_EVENTS = ['pointerdown', 'pointermove', 'touchstart', 'touchmove', 'wheel', 'scroll'] as const;
  let env = environment(), rain = env.rain, fog = env.fog;
  let drops: { x: number; y: number; r: number; vy: number; stick: number; age: number }[] = [];
  const stars = Array.from({ length: 140 }, (_, i) => [hash(i * 3.1), hash(i * 7.7) * 0.75, 0.4 + hash(i * 1.3) * 1.1, hash(i * 9.2) * 6.28]);
  const streaks = Array.from({ length: 90 }, (_, i) => [hash(i * 2.3), hash(i * 5.9), 0.6 + hash(i * 4.4) * 0.8]);
  const b = { state: 'idle' as 'idle' | 'enter' | 'rest' | 'leave', wait: forced ? 1.5 : rand(10, 25), t: 0, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, angle: 0, phase: 0, flap: 0.4, rest: 0, restAngle: 0, span: 90, wobble: rand(0, 9) };

  function resize() {
    W = innerWidth; H = innerHeight;
    // The sky is only ever seen through the frost (or, in a porthole, as
    // soft clouds), so it is drawn a pixel to a CSS pixel: a quarter of the
    // work on a 2x screen, and nothing to see. The beads on the glass are
    // in front of it, sharp, and keep the screen's pixels.
    for (const [c, x, most] of [[canvas, ctx, 1], [dropCanvas, dctx, 2]] as const) {
      const dpr = Math.min(devicePixelRatio || 1, most);
      if (c && x) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); x.setTransform(dpr, 0, 0, dpr, 0, 0); }
    }
    glassDirty = true;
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
    // As on the homepage: only out in daylight, and not in heavy rain.
    if (b.state === 'idle') { if ((b.wait -= dt) <= 0) { if (forced || (env.night < 0.4 && rain < 0.3)) spawn(); else b.wait = 20; } return; }
    if (b.state === 'enter') { if (fly(dt, cruise) < 5) { b.state = 'rest'; b.t = 0; b.vx = b.vy = 0; } return; }
    if (b.state === 'rest') {
      b.angle = turn(b.angle, b.restAngle, Math.min(1, dt * 2.5));
      b.flap = mix(b.flap, 0.12 + 1.05 * Math.pow(Math.max(0, Math.sin(b.t * 0.85 - 0.6)), 4), Math.min(1, dt * 4));
      if (b.t > b.rest || rain > 0.4) { const a = rand(0, Math.PI * 2), far = Math.hypot(W, H) + b.span * 2; b.tx = b.x + Math.cos(a) * far; b.ty = b.y + Math.sin(a) * far; b.state = 'leave'; b.t = 0; }
      return;
    }
    fly(dt, cruise * 1.15);
    const m = b.span * 1.3;
    if (b.x < -m || b.y < -m || b.x > W + m || b.y > H + m) { b.state = 'idle'; b.wait = forced ? 4 : rand(40, 110); }
  }

  function stepDrops(dt: number) {
    if (!dctx) return;
    if (rain > 0.02 && drops.length < 90 && Math.random() < rain * dt * 40) drops.push({ x: rand(0, W), y: rand(-20, H * 0.9), r: rand(1.6, 4.2) * (rain > 0.5 ? 1.25 : 1), vy: 0, stick: rand(0.5, 3), age: 0 });
    for (const d of drops) {
      d.age += dt;
      // Stick and slip: now and then a big bead suddenly runs down a bit.
      if ((d.stick -= dt) < 0) { d.vy = d.r > 3 ? rand(40, 160) : rand(5, 30); d.stick = rand(0.3, 2.5); }
      d.vy = approach(d.vy, 0, 0.6, dt); d.y += d.vy * dt;
      const fade = rain < 0.02 ? Math.max(0, 1 - d.age / 40) : 1;
      const g = dctx.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.4, 0, d.x, d.y, d.r);
      g.addColorStop(0, `rgba(255,255,255,${0.85 * fade})`); g.addColorStop(0.35, `rgba(255,255,255,${0.12 * fade})`); g.addColorStop(0.85, `rgba(30,60,90,${0.1 * fade})`); g.addColorStop(1, `rgba(20,45,75,${0.35 * fade})`);
      dctx.fillStyle = g; dctx.beginPath(); dctx.ellipse(d.x, d.y, d.r, d.r * 1.15, 0, 0, Math.PI * 2); dctx.fill();
    }
    drops = drops.filter((d) => d.y < H + 10 && (rain > 0.02 || d.age < 40));
  }

  let stopWeather: (() => void) | null = null, stopPreferences: (() => void) | null = null;
  function frame(now: number) {
    if (!reduced) {
      raf = requestAnimationFrame(frame);
      // (a few ms early is on time: frames don't land exactly)
      if (last && now - last < (now - touched < BUSY_MS ? BUSY_STEP : STEP) - 4) return;
      if (pauseWhen && now - coverAt > 400) { coverAt = now; covered = !!document.querySelector(pauseWhen); }
      if (covered) { last = now; return; }
    }
    const dt = Math.min(0.12, (now - (last || now)) / 1000); last = now; t += reduced ? 0 : dt;
    if (now - envAt > 30e3 || !envAt) { envAt = now; env = environment(); }
    rain = approach(rain, env.rain, 2.5, dt || 1); fog = approach(fog, env.fog, 3, dt || 1);
    const p = palette(env.hour), night = env.night, grey = [0.27, 0.32, 0.4];
    const top = p.top.map((v, i) => mix(v, grey[i] * mix(1, 0.3, night), Math.min(1, rain * 0.8 + env.snow * .5 + fog * .3)));
    const bottom = p.bottom.map((v, i) => mix(v, grey[i] * mix(1.3, 0.35, night), Math.min(1, rain * 0.7 + env.snow * .5 + fog * .4)));
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(top)); g.addColorStop(1, rgb(bottom));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (night > 0.2) {
      for (const [x, y, r, ph] of stars) { ctx.globalAlpha = (night - 0.2) * (1 - rain) * (0.55 + 0.45 * Math.sin(t * 0.8 + ph)); ctx.fillStyle = '#dfe8ff'; ctx.beginPath(); ctx.arc(x * W, y * H, r, 0, 6.28); ctx.fill(); }
      const mx = W * 0.78, my = H * 0.16, m = ctx.createRadialGradient(mx, my, 0, mx, my, Math.min(W, H) * 0.35);
      m.addColorStop(0, `rgba(220,232,255,${0.55 * night * (1 - rain)})`); m.addColorStop(0.06, `rgba(200,215,245,${0.25 * night * (1 - rain)})`); m.addColorStop(1, 'rgba(200,215,245,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = m; ctx.fillRect(0, 0, W, H);
    }
    if (night < 0.8) {
      const sx = W * mix(0.82, 0.2, env.sunset), sy = H * mix(0.08, 0.7, env.sunset), sun = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(W, H) * 0.55);
      const warm = env.sunset > 0.05 ? '255,190,140' : '255,247,222';
      sun.addColorStop(0, `rgba(${warm},${0.5 * (1 - night) * (1 - rain * 0.8)})`); sun.addColorStop(1, `rgba(${warm},0)`);
      ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);
    }
    // Clouds change with the hour and the weather (clouds.ts): white
    // cumulus on a fair day, leaden decks in rain, fire clouds at dusk.
    cloudDeck.draw(ctx, W, H, t, dt, cloudMood({ ...env, rain, fog }));
    if (fog > .02) {
      // Mist: a pale haze that thickens toward the ground.
      const haze = ctx.createLinearGradient(0, H * .15, 0, H);
      haze.addColorStop(0, `rgba(222,232,240,${fog * .12 * (1 - night * .6)})`); haze.addColorStop(1, `rgba(222,232,240,${fog * .55 * (1 - night * .6)})`);
      ctx.fillStyle = haze; ctx.fillRect(0, 0, W, H);
    }
    paintSnow(ctx, W, H, t, env.snow);
    if (rain > 0.02) {
      ctx.strokeStyle = `rgba(210,225,240,${0.25 + rain * 0.3})`; ctx.lineWidth = 1;
      ctx.beginPath();
      for (const [x, y, s] of streaks.slice(0, Math.round(streaks.length * Math.min(1, rain * 1.6)))) {
        const yy = ((y * H + t * 900 * s) % (H + 60)) - 30, xx = x * W - yy * 0.12;
        ctx.moveTo(xx, yy); ctx.lineTo(xx - 4 * s, yy + 26 * s);
      }
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(${VEIL},${0.24 * (1 - night)})`; ctx.fillRect(0, 0, W, H);
    if (!reduced) {
      stepButterfly(dt);
      if (b.state !== 'idle') {
        const bob = Math.sin(b.phase) * b.span * 0.07 * Math.min(1, Math.hypot(b.vx, b.vy) / 60);
        const open = Math.max(0.08, Math.cos(b.flap)), size = b.span / SPAN;
        ctx.save(); ctx.translate(b.x, b.y - bob); ctx.rotate(b.angle + Math.PI / 2); ctx.scale(open, 1);
        ctx.globalAlpha = mix(1, 0.45, night); ctx.shadowColor = 'rgba(70,194,255,.55)'; ctx.shadowBlur = 18;
        ctx.drawImage(sprite, -size / 2, -size / 2, size, size); ctx.restore(); ctx.globalAlpha = 1;
      }
    }
    if (dctx) {
      // The glass in front of the frost: mist, ice flowers and finger
      // writing on frosty or snowy days (winter.ts), then the rain beads.
      // A bare pane is cleared once and then left alone (a canvas that is
      // repainted, even with nothing, is sent to the screen again).
      if (env.frost > .02 || rain > .02 || drops.length) {
        dctx.clearRect(0, 0, W, H);
        glass.paint(dctx, W, H, now / 1000, env.frost, canvas);
        if (!reduced) stepDrops(dt);
        glassDirty = true;
      } else if (glassDirty) { dctx.clearRect(0, 0, W, H); glassDirty = false; }
    }
    // The frost itself takes the sky's colour too.
    const milk = p.milk.map((v, i) => mix(v, grey[i] * 0.9, rain * 0.25));
    if(canvas.dataset.weather !== env.weather) {
      Object.assign(canvas.dataset,{weather:env.weather,snow:String(env.snow),frost:String(env.frost)});
    }
    onEnv({ ...env, rain, fog, milk, top });
  }

  const onVis = () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (running && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  };
  const onResize = () => { resize(); if (reduced && running) frame(performance.now()); };
  return {
    get env() { return env; },
    start() {
      if (running) return; running = true; resize();
      stopWeather = startWeatherService();
      stopPreferences = subscribe(() => { envAt = 0; if (running && reduced) frame(performance.now()); });
      addEventListener('resize', onResize); document.addEventListener('visibilitychange', onVis);
      for (const e of TOUCH_EVENTS) addEventListener(e, onTouch, { passive: true, capture: true });
      last = 0; envAt = 0; raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false; cancelAnimationFrame(raf); raf = 0;
      stopWeather?.(); stopWeather = null; stopPreferences?.(); stopPreferences = null;
      removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVis);
      for (const e of TOUCH_EVENTS) removeEventListener(e, onTouch, { capture: true });
      ctx.clearRect(0, 0, W, H); dctx?.clearRect(0, 0, W, H); drops = [];
    },
  };
}
