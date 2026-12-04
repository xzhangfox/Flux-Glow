/** Procedural clouds for the Depends sky: they take their shape and colour
 *  from the hour and the weather. Fair daylight has white cumulus on blue;
 *  rain and storms pull in low, heavy, slate-grey decks; dawn and dusk
 *  bring long fire-lit streaks, glowing orange underneath and rose to
 *  mauve on top; night clouds are dim blue-grey with a faint moonlit rim.
 *  Every cloud is baked once into a small sprite (an alpha body plus a
 *  shade map) and only tinted and drifted per frame, so it stays cheap. */

type RGB = number[];
const seeded = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const smooth = (n: number) => { const t = clamp(n); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixRGB = (a: RGB, b: RGB, t: number) => a.map((v, i) => mix(v, b[i], t));
const css = (c: RGB, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v) * 255)).join(',')},${a})`;

type Kind = 'cumulus' | 'stratus' | 'streak';
type Cloud = { kind: Kind; body: HTMLCanvasElement; shade: HTMLCanvasElement; w: number; h: number; x: number; y: number; speed: number; rank: number; depth: number };

/** Bake one cloud: soft puffs into an alpha body, and the same body
 *  darkened toward its base (or, for a streak, lit along its underside). */
function bake(kind: Kind, seed: number, scale: number) {
  const r = (k: number) => seeded(seed * 13.7 + k * 3.31);
  const w = Math.round(kind === 'streak' ? 440 * scale : kind === 'stratus' ? 520 * scale : 340 * scale);
  const h = Math.round(kind === 'streak' ? 70 * scale : kind === 'stratus' ? 170 * scale : 220 * scale);
  const body = document.createElement('canvas'); body.width = w; body.height = h;
  const c = body.getContext('2d')!;
  const puff = (x: number, y: number, rx: number, ry: number, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(.35, `rgba(255,255,255,${a * .7})`); g.addColorStop(.7, `rgba(255,255,255,${a * .25})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.save(); c.translate(x, y); c.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); c.translate(-x, -y);
    c.fillStyle = g; c.beginPath(); c.arc(x, y, Math.max(rx, ry), 0, Math.PI * 2); c.fill(); c.restore();
  };
  if (kind === 'cumulus') {
    // A flat base and a domed, lumpy top: big puffs in the middle, smaller
    // ones climbing the shoulders.
    const base = h * .78;
    for (let i = 0; i < 12; i++) { const u = (i + r(i + 90)) / 12, x = w * (.1 + u * .8); puff(x, base - h * .08, w * (.08 + r(i + 20) * .07), h * .13, .75); }
    for (let i = 0; i < 34; i++) {
      const u = r(i), x = w * (.14 + u * .72), dome = Math.sin(Math.PI * clamp((x / w - .08) / .84));
      const rad = h * (.08 + r(i + 40) * .15) * (.55 + dome * .7);
      puff(x, base - rad * .4 - dome * h * (.12 + r(i + 70) * .34), rad * (1 + r(i + 5) * .3), rad, .7 + r(i + 9) * .3);
    }
    // Wisps torn off the edges.
    for (let i = 0; i < 10; i++) { const x = w * (r(i + 200) < .5 ? .05 + r(i + 210) * .15 : .8 + r(i + 210) * .15); puff(x, base - h * r(i + 220) * .3, w * .05, h * .05, .35); }
    c.globalCompositeOperation = 'destination-out';
    const cut = c.createLinearGradient(0, base - h * .06, 0, h); cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(.6, 'rgba(0,0,0,.85)');
    c.fillStyle = cut; c.fillRect(0, base - h * .06, w, h - base + h * .06);
  } else if (kind === 'stratus') {
    // A heavy, ragged deck: wide overlapping lobes, darker and flatter.
    for (let i = 0; i < 46; i++) { const u = r(i), x = w * (.04 + u * .92), y = h * (.3 + r(i + 30) * .4); puff(x, y, w * (.05 + r(i + 60) * .1), h * (.14 + r(i + 90) * .2), .55 + r(i + 3) * .35); }
  } else {
    // Fire-cloud streaks: a long thin band of small tufts, slightly tilted,
    // the way altocumulus lines up at sunset.
    const tilt = (r(5) - .5) * .18;
    for (let i = 0; i < 40; i++) { const u = i / 39, x = w * (.04 + u * .92), y = h * (.5 + tilt * (u - .5) * 4 + (r(i + 11) - .5) * .35), k = Math.sin(Math.PI * u) * .7 + .3; puff(x, y, w * .055 * (.7 + r(i + 7) * .6) * (k + .3), h * .32 * k, .8); }
  }
  const shade = document.createElement('canvas'); shade.width = w; shade.height = h;
  const s = shade.getContext('2d')!;
  s.drawImage(body, 0, 0);
  s.globalCompositeOperation = 'destination-in';
  const g = s.createLinearGradient(0, 0, 0, h);
  if (kind === 'streak') { g.addColorStop(0, 'rgba(0,0,0,.05)'); g.addColorStop(.55, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,1)'); }
  else { g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.45, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,.95)'); }
  s.fillStyle = g; s.fillRect(0, 0, w, h);
  return { body, shade, w, h };
}

/** The look of the clouds for one moment. */
export type CloudMood = { cover: number; storm: number; fire: number; night: number; dawn: number; light: RGB; dark: RGB; glow: RGB };

/** Mood from the hour's palette and the weather. */
export function cloudMood(e: { hour: number; night: number; sunset: number; rain: number; fog: number; snow: number; frost: number }): CloudMood {
  const h = e.hour;
  const dawn = smooth((h - 5) / .8) * (1 - smooth((h - 7.6) / 1));
  const fire = clamp(Math.max(e.sunset, dawn * .8)) * (1 - clamp(e.rain * 1.4)) * (1 - e.snow * .7);
  const overcast = clamp(Math.max(e.rain * 1.1, e.snow * .9, e.fog * .7));
  const cover = clamp(.34 + overcast * .66 + fire * .12 - e.frost * .08);
  const storm = clamp((e.rain - .3) / .6);
  const n = e.night;
  // Fair-weather day: bright white tops, cool blue-grey bellies.
  let light: RGB = [1, 1, 1], dark: RGB = [.72, .79, .88];
  // Rain: leaden; storms go slate, almost ink at the base.
  light = mixRGB(light, [.7, .74, .8], overcast); dark = mixRGB(dark, [.36, .4, .47], overcast);
  light = mixRGB(light, [.52, .56, .63], storm); dark = mixRGB(dark, [.2, .23, .29], storm);
  // Snow: soft and pale, a uniform milky grey.
  light = mixRGB(light, [.93, .95, .98], e.snow * .6); dark = mixRGB(dark, [.74, .78, .85], e.snow * .6);
  // Dawn / dusk fire clouds: rose-mauve tops over a blazing gold-orange base.
  light = mixRGB(light, dawn > e.sunset ? [1, .78, .8] : [.95, .6, .62], fire);
  dark = mixRGB(dark, dawn > e.sunset ? [1, .62, .45] : [1, .45, .22], fire);
  // Night: dim blue-grey, tops faintly moonlit.
  light = mixRGB(light, [.36, .42, .58], n * (1 - fire)); dark = mixRGB(dark, [.1, .12, .2], n * (1 - fire));
  const glow: RGB = dawn > e.sunset ? [1, .82, .62] : [1, .66, .34];
  return { cover, storm, fire, night: n, dawn, light, dark, glow };
}

/** A photograph of real cumulus (the portfolio hero's own texture),
 *  recoloured per mood: its bright tops take the lit colour, its folds the
 *  shadow, so it stays crisp and sharp-edged through an open window. The
 *  recolour runs only when the mood's colours move (a few times an hour). */
function createPhoto(src: string) {
  const out = document.createElement('canvas'), octx = out.getContext('2d')!;
  let lum: Uint8Array | null = null, alpha: Uint8Array | null = null, data: ImageData | null = null, key = '';
  const img = new Image(); img.decoding = 'async';
  img.onload = () => {
    const w = out.width = img.naturalWidth, h = out.height = img.naturalHeight;
    octx.drawImage(img, 0, 0); const px = octx.getImageData(0, 0, w, h).data;
    lum = new Uint8Array(w * h); alpha = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { lum[i] = Math.round(px[i * 4] * .299 + px[i * 4 + 1] * .587 + px[i * 4 + 2] * .114); alpha[i] = px[i * 4 + 3]; }
    data = octx.createImageData(w, h); key = '';
  };
  img.src = src;
  function tint(light: RGB, dark: RGB) {
    if (!lum || !alpha || !data) return false;
    const next = [...light, ...dark].map((v) => Math.round(v * 40)).join();
    if (next === key) return true;
    key = next;
    const lut = new Uint8Array(256 * 3);
    for (let l = 0; l < 256; l++) { const s = smooth((l / 255 - .32) / .66); for (let k = 0; k < 3; k++) lut[l * 3 + k] = Math.round(clamp(mix(dark[k], light[k], s)) * 255); }
    const d = data.data;
    for (let i = 0, n = lum.length; i < n; i++) { const l = lum[i] * 3, j = i * 4; d[j] = lut[l]; d[j + 1] = lut[l + 1]; d[j + 2] = lut[l + 2]; d[j + 3] = alpha[i]; }
    octx.putImageData(data, 0, 0);
    return true;
  }
  /** Mirror-tiled drift, like the hero: x wraps every two widths. */
  function draw(ctx: CanvasRenderingContext2D, x0: number, y: number, w: number, h: number, W: number) {
    const period = w * 2; let x = -(((x0 % period) + period) % period);
    for (; x < W; x += period) {
      ctx.drawImage(out, x, y, w, h);
      ctx.save(); ctx.translate(x + w * 2, y); ctx.scale(-1, 1); ctx.drawImage(out, 0, 0, w, h); ctx.restore();
    }
  }
  return { tint, draw };
}

export function createClouds(src = '/themes/sky_clouds.webp') {
  let clouds: Cloud[] = [], W = 0, H = 0;
  const photo = createPhoto(src);
  const layer = document.createElement('canvas'), lctx = layer.getContext('2d')!;
  const shadeLayer = document.createElement('canvas'), sctx = shadeLayer.getContext('2d')!;
  let shown = new Map<Cloud, number>();

  function build(width: number, height: number) {
    W = width; H = height;
    const scale = clamp(Math.max(W, 520) / 1100, .55, 1.2);
    clouds = [];
    // Ranked so a rising cover adds clouds in a stable order.
    for (let i = 0; i < 8; i++) clouds.push({ kind: 'stratus', ...bake('stratus', i + 31, scale * (.9 + seeded(i + 8) * .7)), x: seeded(i + 121), y: -.04 + seeded(i + 141) * .5, speed: 5 + seeded(i + 161) * 6, rank: .3 + seeded(i + 181) * .7, depth: .7 + seeded(i + 9) * .3 });
    for (let i = 0; i < 9; i++) clouds.push({ kind: 'streak', ...bake('streak', i + 61, scale * (.8 + seeded(i + 12) * .9)), x: seeded(i + 221), y: .12 + seeded(i + 241) * .5, speed: 2 + seeded(i + 261) * 3, rank: seeded(i + 281), depth: .6 + seeded(i + 13) * .4 });
    shown = new Map();
    layer.width = shadeLayer.width = Math.max(1, Math.round(W));
    layer.height = shadeLayer.height = Math.max(1, Math.round(H));
  }

  /** Draw the clouds onto ctx (CSS-pixel transform) for this moment. */
  function draw(ctx: CanvasRenderingContext2D, width: number, height: number, t: number, dt: number, m: CloudMood) {
    if (width !== W || height !== H || !clouds.length) build(width, height);
    const lw = layer.width, lh = layer.height, k = lw / W;
    lctx.globalCompositeOperation = 'source-over'; lctx.clearRect(0, 0, lw, lh);
    sctx.globalCompositeOperation = 'source-over'; sctx.clearRect(0, 0, lw, lh);
    const fair = 1 - clamp(m.cover * 1.5 - .5);
    // The photographed cumulus: near layer drifting slowly, a faint far
    // layer the other way. Thinner in a storm (the decks take over) and at
    // night; tinted rose and gold at dawn and dusk.
    if (photo.tint(m.light, mixRGB(m.dark, m.glow, m.fire * .55))) {
      const ph = H * 1.12, pw = ph * 1.5;
      ctx.globalAlpha = .16 * (1 - m.storm) * (1 - m.night * .5); photo.draw(ctx, t * 1.2 + pw * .55, H * .02, pw * .8, ph * .8, W);
      ctx.globalAlpha = clamp((.92 + m.fire * .05) * (1 - m.storm * .45) * (1 - m.night * .4) * (1 - clamp((m.cover - .75) * 2) * .4));
      photo.draw(ctx, -t * 4.5 + pw * .14, -H * .2, pw, ph, W);
      ctx.globalAlpha = 1;
    }
    for (const c of clouds) {
      // How much of each family this moment wants.
      const want = c.kind === 'cumulus' ? (c.rank < .25 + m.cover * .75 ? 1 : 0) * (1 - m.storm * .6) * (1 - m.fire * .55)
        : c.kind === 'stratus' ? (c.rank < .2 + (m.cover - .45) * 1.6 ? 1 : 0)
        : (c.rank < .15 + m.fire * .85 ? 1 : 0) * m.fire + (c.rank < .25 ? .35 : 0) * fair * (1 - m.fire) * (1 - m.night * .5);
      const a = mix(shown.get(c) ?? want, want, 1 - Math.exp(-Math.max(dt, .016) / 4));
      shown.set(c, a);
      if (a < .01) continue;
      const span = W + c.w * 2, x = ((c.x * span + t * c.speed * c.depth) % span) - c.w;
      // Storm decks sag lower and spread; fire streaks sit lower in the sky.
      const y = H * (c.kind === 'streak' ? c.y * .9 + .08 : c.kind === 'stratus' ? c.y * mix(1, .7, m.storm) : c.y);
      const sx = c.kind === 'stratus' ? 1 + m.storm * .5 : 1;
      lctx.globalAlpha = sctx.globalAlpha = a * (c.kind === 'stratus' ? .95 : c.kind === 'streak' ? .9 : 1) * c.depth;
      lctx.drawImage(c.body, x * k, y * k, c.w * sx * k, c.h * k);
      sctx.drawImage(c.shade, x * k, y * k, c.w * sx * k, c.h * k);
    }
    lctx.globalAlpha = sctx.globalAlpha = 1;
    // A rising cover closes into a low, unbroken deck over the top of the sky.
    const deck = clamp((m.cover - .55) / .4);
    if (deck > .01) {
      const g = lctx.createLinearGradient(0, 0, 0, lh * .75); g.addColorStop(0, `rgba(255,255,255,${deck * .95})`); g.addColorStop(.55, `rgba(255,255,255,${deck * .6})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      lctx.fillStyle = g; lctx.fillRect(0, 0, lw, lh);
      const s2 = sctx.createLinearGradient(0, 0, 0, lh * .75); s2.addColorStop(0, `rgba(255,255,255,${deck * .5})`); s2.addColorStop(1, 'rgba(255,255,255,0)');
      sctx.fillStyle = s2; sctx.fillRect(0, 0, lw, lh);
    }
    // Tint: the body takes the lit colour, its base the shadow (or, at
    // dawn and dusk, the fire glow from the low sun).
    lctx.globalCompositeOperation = 'source-in'; lctx.fillStyle = css(m.light); lctx.fillRect(0, 0, lw, lh);
    sctx.globalCompositeOperation = 'source-in'; sctx.fillStyle = css(mixRGB(m.dark, m.glow, m.fire * .55)); sctx.fillRect(0, 0, lw, lh);
    lctx.globalCompositeOperation = 'source-over'; lctx.drawImage(shadeLayer, 0, 0);
    if (m.fire > .05) {
      // A hot gold seam along the undersides facing the sun.
      sctx.globalCompositeOperation = 'source-in'; sctx.fillStyle = css(m.glow); sctx.fillRect(0, 0, lw, lh);
      lctx.globalCompositeOperation = 'lighter'; lctx.globalAlpha = m.fire * .35; lctx.drawImage(shadeLayer, 0, 0); lctx.globalAlpha = 1;
      lctx.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(layer, 0, 0, W, H);
  }
  return { draw };
}
