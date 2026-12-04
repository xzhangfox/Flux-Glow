/** Winter on the Depends glass: snowfall in the sky behind the frost, and,
 *  on frosty or snowy days, a breath of condensation on the pane with ice
 *  flowers (fern-like frost) growing in from its edges. Now and then an
 *  invisible finger writes a short, cheerful line somewhere on the misted
 *  glass, slightly askew; through the letters the sky shows sharp, and
 *  after a moment the mist creeps back over them. Patterns are seeded, so
 *  nothing flickers between frames. Canvas coordinates are CSS pixels. */
import { windowBoxes } from './frost';

const random = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const smooth = (n: number) => { const t = clamp(n); return t * t * (3 - 2 * t); };

/** Snow behind the frost: hazy specks far off, and nearer flakes drawn as
 *  little six-armed crystals, swaying as they fall. Through a window they
 *  are sharp; through the frost, soft. */
export function paintSnow(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, amount: number) {
  if (amount <= .01) return;
  ctx.save();
  const n = Math.round(150 * amount * clamp(width * height / 900000, .5, 1.4));
  for (let i = 0; i < n; i++) {
    const depth = .25 + random(i + 5) * .75;
    const sway = Math.sin(time * (.35 + depth * .3) + i * 1.7) * (10 + depth * 18);
    const x = (random(i + 9) * (width + 40) + sway + time * depth * 6) % (width + 40) - 20;
    const y = (random(i + 81) * (height + 40) + time * (10 + depth * 34)) % (height + 40) - 20;
    if (depth > .8) {
      // A crystal: six arms with a pair of barbs each, slowly turning.
      const r = 2.4 + (depth - .8) * 22, a = time * .4 * (random(i) - .5) + i;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.strokeStyle = `rgba(246,251,255,${.55 + depth * .4})`; ctx.lineWidth = Math.max(.7, r * .16); ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const dx = Math.cos(k * Math.PI / 3), dy = Math.sin(k * Math.PI / 3);
        ctx.moveTo(0, 0); ctx.lineTo(dx * r, dy * r);
        const bx = dx * r * .55, by = dy * r * .55, l = r * .32;
        for (const s of [-1, 1]) { const b = k * Math.PI / 3 + s * .9; ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(b) * l, by + Math.sin(b) * l); }
      }
      ctx.stroke(); ctx.restore();
    } else {
      ctx.globalAlpha = .3 + depth * .6; ctx.fillStyle = '#f2f8ff';
      ctx.beginPath(); ctx.arc(x, y, .6 + depth * 1.9, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

/** One frond of frost: a gently curling stem feathered with short side
 *  barbs at the ice crystal's 60°, each feathered again, finer. */
function fern(c: CanvasRenderingContext2D, x: number, y: number, angle: number, len: number, depth: number, seed: number) {
  let px = x, py = y, a = angle;
  const steps = Math.max(3, Math.round(len / 5)), curl = (random(seed + .7) - .5) * .09;
  c.lineWidth = .3 + depth * .22;
  c.beginPath(); c.moveTo(px, py);
  const joints: [number, number, number, number][] = [];
  for (let i = 1; i <= steps; i++) {
    a += curl + (random(seed + i * 1.9) - .5) * .12;
    px += Math.cos(a) * len / steps; py += Math.sin(a) * len / steps;
    c.lineTo(px, py);
    if (depth > 0 && i < steps) joints.push([px, py, a, 1 - i / steps]);
  }
  c.stroke();
  if (!depth) return;
  joints.forEach(([jx, jy, ja, rest], j) => {
    const side = j % 2 ? 1 : -1;
    for (const s of random(seed + j * 2.7) < .55 ? [side, -side] : [side]) {
      const l = len * rest * (.22 + random(seed + j * 3.1 + s * 5) * .2);
      if (l > 2) fern(c, jx, jy, ja + s * (Math.PI / 3 + (random(seed + j + s) - .5) * .3), l, depth - 1, seed * 1.37 + j * 11 + s * 3);
    }
  });
}

/** Ice flowers grown in from the pane's edges: a frosted rim, thickest
 *  along the bottom and in the corners as real frost forms, feathered
 *  with fronds, many short and a few long. Baked once per size. */
function bakeIce(width: number, height: number, amount: number) {
  const canvas = document.createElement('canvas');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
  const c = canvas.getContext('2d')!;
  c.scale(dpr, dpr); c.lineCap = 'round'; c.lineJoin = 'round';
  const reach = Math.min(width, height) * (.12 + amount * .12);
  // The frosted rim the fronds grow from.
  const rim = (x0: number, y0: number, x1: number, y1: number, depth: number, a: number) => {
    const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, `rgba(238,247,255,${a})`); g.addColorStop(1, 'rgba(238,247,255,0)');
    c.fillStyle = g; c.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || width, Math.abs(y1 - y0) || height);
    void depth;
  };
  rim(0, height, 0, height - reach * .55, 0, .5); rim(0, 0, 0, reach * .3, 0, .3);
  rim(0, 0, reach * .35, 0, 0, .35); rim(width, 0, width - reach * .35, 0, 0, .35);
  for (const [x, y, k] of [[0, height, 1], [width, height, 1], [0, 0, .6], [width, 0, .6]] as const) {
    const g = c.createRadialGradient(x, y, 0, x, y, reach * 1.3 * k); g.addColorStop(0, 'rgba(238,247,255,.55)'); g.addColorStop(1, 'rgba(238,247,255,0)');
    c.fillStyle = g; c.fillRect(x - reach * 2, y - reach * 2, reach * 4, reach * 4);
  }
  c.strokeStyle = 'rgba(244,251,255,.62)'; c.shadowColor = 'rgba(230,245,255,.8)'; c.shadowBlur = 2;
  const grow = (x: number, y: number, inward: number, weight: number, s: number) => {
    const size = reach * weight * (.15 + Math.pow(random(s), 1.8) * .95);
    fern(c, x, y, inward + (random(s * 1.3) - .5) * 1.2, size, size > reach * .35 ? 2 : 1, s * 7.1);
  };
  let s = 1;
  for (let x = 0; x < width; x += 9) grow(x + random(s) * 9, height + 2, -Math.PI / 2, 1, s++);
  for (let x = 0; x < width; x += 22) grow(x + random(s) * 22, -2, Math.PI / 2, .45, s++);
  for (let y = height * .25; y < height; y += 14) { const w = .3 + .6 * (y / height); grow(-2, y, 0, w, s++); grow(width + 2, y, Math.PI, w, s++); }
  for (const [x, y, a] of [[0, height, -Math.PI / 4], [width, height, -Math.PI * 3 / 4], [0, 0, Math.PI / 4], [width, 0, Math.PI * 3 / 4]] as const)
    for (let k = 0; k < 7; k++) fern(c, x, y, a + (k - 3) * .2, reach * (y ? 1.1 : .7) * (.6 + random(k + x + y) * .5), 2, k * 31 + x + y);
  return canvas;
}

const PHRASES = [
  'Hello, sunshine', "You've got this", 'Stay cozy', 'Make today count', 'Dream big', 'You are loved',
  'Good things ahead', 'Keep shining', 'Today is yours', 'Little joys', 'Be kind to yourself', 'Warm wishes',
  'Smile, it suits you', 'One step at a time', 'Hi there :)', 'So proud of you', 'Breathe, enjoy',
];
const FONT = "'Caveat','Segoe Print','Bradley Hand','Snell Roundhand','Noteworthy','Chalkboard SE','Comic Sans MS',cursive";

/** A handwriting face for the finger writing (Caveat), fetched only once
 *  the glass first mists over; the platform's script fonts stand in. */
let handLoaded = false;
function loadHand() {
  if (handLoaded || typeof document === 'undefined') return; handLoaded = true;
  if (!document.querySelector('link[data-flux-hand]')) {
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.dataset.fluxHand = '';
    link.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@500&display=swap'; document.head.appendChild(link);
    link.onload = () => { void document.fonts?.load("40px 'Caveat'"); };
  }
}

/** Is the glass bare at this point (no card, bar or text over it)? */
function bare(x: number, y: number) {
  if (typeof document === 'undefined' || !document.elementFromPoint) return true;
  for (let el = document.elementFromPoint(x, y); el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const css = getComputedStyle(el);
    if (!/^(transparent|rgba\(.*,[ ]*0\))$/.test(css.backgroundColor) || css.backgroundImage !== 'none' || (css.backdropFilter && css.backdropFilter !== 'none')) return false;
    if (/^(P|H[1-6]|SPAN|LABEL|BUTTON|A|INPUT|IMG|SVG|LI)$/i.test(el.tagName)) return false;
  }
  return true;
}

type Writing = { text: string; x: number; y: number; angle: number; size: number; chars: { ch: string; x: number; w: number; tilt: number; dy: number }[]; start: number; drips: { x: number; y: number; len: number }[] };

/** The misted pane: condensation, ice flowers and the finger writing,
 *  painted on the glass canvas in front of the frost. */
export function createGlass() {
  const forced = typeof location !== 'undefined' && new URLSearchParams(location.search).has('scribble');
  let ice: HTMLCanvasElement | null = null, iceKey = '';
  const mask = document.createElement('canvas'), mctx = mask.getContext('2d')!;
  const view = document.createElement('canvas'), vctx = view.getContext('2d')!;
  let writing: Writing | null = null, wait = forced ? 2 : 6 + Math.random() * 10, clock = 0, last = -1;
  const WRITE = .19, HOLD = 3.2, FADE = 2.6;

  function begin(width: number, height: number) {
    const text = PHRASES[Math.floor(Math.random() * PHRASES.length)];
    const size = clamp(Math.min(width, height) * .1, 34, 64);
    mctx.font = `${size}px ${FONT}`;
    const chars: Writing['chars'] = []; let x = 0;
    for (const ch of text) { const w = mctx.measureText(ch).width; chars.push({ ch, x, w, tilt: (Math.random() - .5) * .14, dy: (Math.random() - .5) * size * .1 }); x += w * (1 + (Math.random() - .5) * .08); }
    const total = x, margin = size;
    const angle = (Math.random() < .5 ? -1 : 1) * (.06 + Math.random() * .16);
    // Somewhere the glass is bare: try a few spots and keep the one least
    // covered by the app's cards and text.
    let best = { x: 0, y: 0, free: -1 };
    for (let k = 0; k < 40 && best.free < 15; k++) {
      const x = margin + Math.random() * Math.max(1, width - total - margin * 2), y = height * .12 + Math.random() * height * .74;
      let free = 0;
      for (let i = 0; i < 5; i++) for (const o of [-.45, 0, .45]) { const u = i / 4 * total, v = o * size; if (bare(x + Math.cos(angle) * u - Math.sin(angle) * v, y + Math.sin(angle) * u + Math.cos(angle) * v)) free++; }
      if (free > best.free) best = { x, y, free };
    }
    writing = { text, size, chars, angle, start: clock, x: best.x, y: best.y, drips: [] };
  }

  function drawMask(w: Writing, progress: number, alpha: number) {
    const c = mctx;
    c.save(); c.translate(w.x, w.y); c.rotate(w.angle);
    c.font = `${w.size}px ${FONT}`; c.textBaseline = 'middle';
    c.lineWidth = w.size * .045; c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = c.fillStyle = `rgba(0,0,0,${alpha})`; c.shadowColor = `rgba(0,0,0,${alpha})`; c.shadowBlur = w.size * .05;
    const shown = progress * w.chars.length;
    w.chars.forEach((ch, i) => {
      if (i >= shown) return;
      const part = clamp(shown - i);
      c.save(); c.translate(ch.x + ch.w / 2, ch.dy); c.rotate(ch.tilt);
      if (part < 1) { c.beginPath(); c.rect(-ch.w / 2 - w.size * .2, -w.size, (ch.w + w.size * .4) * part, w.size * 2); c.clip(); }
      c.strokeText(ch.ch, -ch.w / 2, 0); c.fillText(ch.ch, -ch.w / 2, 0);
      c.restore();
    });
    // Water gathered by the finger runs down from a letter or two.
    for (const d of w.drips) { c.lineWidth = w.size * .07; c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(d.x, d.y + d.len); c.stroke(); c.beginPath(); c.arc(d.x, d.y + d.len, w.size * .06, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }

  /** Paint the pane for this frame. amount: how misted (0..1); sky: the
   *  sky canvas, seen sharp through the writing. */
  function paint(ctx: CanvasRenderingContext2D, width: number, height: number, time: number, amount: number, sky: HTMLCanvasElement) {
    const dt = last < 0 ? 0 : clamp(time - last, 0, .1); last = time; clock += dt;
    if (amount <= .02) { writing = null; return; }
    loadHand();
    const film = smooth(amount / .5);
    // Condensation: a pale breath on the glass, heavier toward the edges.
    const g = ctx.createRadialGradient(width / 2, height * .45, Math.min(width, height) * .2, width / 2, height / 2, Math.hypot(width, height) * .62);
    g.addColorStop(0, `rgba(236,245,252,${.03 + .06 * film})`); g.addColorStop(.6, `rgba(236,245,252,${.07 + .1 * film})`); g.addColorStop(1, `rgba(236,245,252,${.16 + .22 * film})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, width, height);
    const key = `${width}x${height}:${Math.round(amount * 4)}`;
    if (key !== iceKey) { iceKey = key; ice = bakeIce(width, height, amount); }
    if (ice) { ctx.globalAlpha = clamp(.35 + amount * .75); ctx.drawImage(ice, 0, 0, width, height); ctx.globalAlpha = 1; }
    // Windows stay clear: no mist or ice inside them.
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
    for (const [x, y, w, h, r] of windowBoxes()) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.fill(); }
    ctx.restore();

    // The finger writing.
    if (!writing && (wait -= dt) <= 0) begin(width, height);
    if (!writing) return;
    const w = writing, age = clock - w.start, writeFor = w.chars.length * WRITE;
    const progress = clamp(age / writeFor), fade = 1 - smooth((age - writeFor - HOLD) / FADE);
    if (age > writeFor + .4 && w.drips.length < 2 && Math.random() < dt * .8) {
      const ch = w.chars[Math.floor(Math.random() * w.chars.length)];
      if (ch.ch.trim()) w.drips.push({ x: ch.x + ch.w * (.3 + Math.random() * .4), y: w.size * .25, len: 0 });
    }
    for (const d of w.drips) d.len = Math.min(w.size * 1.6, d.len + dt * w.size * .5);
    if (fade <= 0) { writing = null; wait = forced ? 3 : 18 + Math.random() * 26; return; }
    const dpr = Math.min(devicePixelRatio || 1, 1.5), mw = Math.round(width * dpr), mh = Math.round(height * dpr);
    if (mask.width !== mw || mask.height !== mh) { mask.width = view.width = mw; mask.height = view.height = mh; }
    mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, mw, mh); mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMask(w, progress, 1);
    // Wipe the mist and ice off under the strokes...
    ctx.save(); ctx.globalAlpha = fade; ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(mask, 0, 0, width, height); ctx.restore();
    // ...and show the sky through them, sharp, like wiped glass.
    vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.globalCompositeOperation = 'source-over'; vctx.clearRect(0, 0, mw, mh);
    vctx.drawImage(sky, 0, 0, mw, mh);
        vctx.globalCompositeOperation = 'destination-in'; vctx.drawImage(mask, 0, 0);
    ctx.save(); ctx.globalAlpha = fade * .95; ctx.drawImage(view, 0, 0, width, height); ctx.restore();
  }
  return { paint };
}
