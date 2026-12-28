# Flux Glow

A beauty camera that runs entirely in the browser: retouching, face shaping, and color grading. No uploads, no account, no VIP paywall.

Part of the [Flux](https://xzhangfox.github.io) family of apps.

## Features

- **Welcome screen**: a spinning sphere of the app's own screens and results (React Bits' InfiniteMenu), the picture in front in color with what it does, beside the two ways in — Camera and Edit (a photo or video you already have). Tapping the picture in front tries it: the camera opens with that look, filter or effect already on. Back returns to it; `/?mode=camera` (the home-screen shortcut) skips it.
- **Camera**: front/back switch, real optical zoom where the browser exposes it, and zooming out below 1x to the camera's full field of view (tap the zoom pill to cycle stops, hold or swipe it for a fine-control ruler), 3:4 / 1:1 / full-screen framing, a rule-of-thirds grid, and a 3s/10s self-timer. The viewfinder is exactly what gets saved — no hidden crop.
- **Beauty**: skin smoothing, whitening, blemish removal, wrinkle softening, smile-fold softening, and 3D fill light.
- **Shape**: jaw, temple, cheekbone, eyes, brow height, nose width, nose bridge, and mouth (size, upper lip, lower lip, corners), each bidirectional.
- **Filter**: ten graded looks (Natural, Peach, Cream, Fresh, Warm, Cool, Soft Glow, Film, Vivid, Mono), previewed as thumbnails on your own face, with an intensity slider.
- **Holiday accessories**: hold an animal head (Phos the fox, Depay the husky, Mugi the shiba, Xeo the alien, Kuma the bear) in the Effects strip to dress it in a Santa hat, candy-cane glasses, and a string of twinkling Christmas lights — any mix, fitted to each head's own shape and remembered per head.
- **Review**: hold the compare button to see the original, then Save (via the share sheet on iOS, where that's the only route into Photos) or Share. Every panel has a Reset, and any single slider reverts with one tap.

Everything runs client-side; nothing is uploaded.

## How it works

- **Face detection**: [MediaPipe FaceLandmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) (478-point face mesh), self-hosted under `public/mediapipe/` rather than fetched from a CDN. Live preview uses the video tracker; a captured or uploaded still is re-detected in image mode on that exact frame.
- **Skin mask**: the face oval minus eyes, eyebrows, and lips, so skin effects only ever touch skin.
- **Smoothing**: frequency separation — fine texture (pores) is kept and only the blotchy tone layer is smoothed, with a guided filter so real edges (brows, lids, lips) stay sharp.
- **Whitening**: CIELAB tone mapping baked into a 3D LUT, applied to the low-frequency layer only so texture survives.
- **Fill light**: per-vertex surface normals from the 3D face mesh, lit in a WebGL shader (Lambert + Blinn-Phong, with a warm terminator tint approximating subsurface scattering).
- **Reshape**: a GPU triangulated-mesh warp over MediaPipe's canonical face topology (`faceTriangulation.ts`, `meshWarp.ts`); nose width is a separate isolated radial warp.
- **Filters**: a grading model (exposure curve, white balance, split-toning, fade, contrast, saturation) blended by intensity — not CSS `filter()` presets.
- **Head masks** (Spider, Bat): the face part is the live face mesh, smoothed and lifted off the skin; the rest of the hood is traced onto a skull-jaw-neck shape. Hair, and ears or head showing past the mask's edge, are found with MediaPipe's hair and person segmenters (also self-hosted) and painted over with the surrounding background.
- **Live performance**: the live preview fuses the CPU tone effects into a single pass and swaps the guided filter for a cheaper blur; the full-quality pass runs once a photo is captured.

## Development

```bash
npm install
npm run dev
npm run build
```

The show's auto edit can let Gemini pick the moments (`api/beats.ts`, a Vercel
function). It needs `GEMINI_API_KEY` in the Vercel project's environment
variables; without it the app says so and uses its on-device picks.

The AI features (auto edit `api/beats.ts`, caption check `api/captions.ts`,
scene finding `api/refs.ts`) are metered on the shared Flux AI ledger
(`flux-billing/`, the same copy as Flux Nutrition's, with
`flux-billing/app.ts` set to `glow`): each Gemini call reserves budget first
and is settled at its real usage (1 Flux Token = US$0.001). It needs the
shared account database's service-role key (`SUPABASE_SERVICE_ROLE_KEY`) or
its JWT secret (`SUPABASE_JWT_SECRET`); without them paid AI fails closed and
everything else keeps working. Signed-in people accept the usage policy once
(the dialog comes from `flux-billing/policy.tsx`); Settings shows the balance
and recent receipts.

## Language

English and 简体中文 (Settings → Language). The English is written in place
and is the key; `src/lib/i18n/zh.ts` has the Chinese, looked up by `tr()`
from `src/lib/i18n` (the same approach as Nutrition's `utils/i18n.ts`). Add
new words there when adding UI text.
