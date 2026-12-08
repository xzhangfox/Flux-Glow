import { FaceLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import { buildSkinMask } from './skinMask'
import { smoothSkin } from './smoothing'
import { applyWhitening, applyAcneRemoval, applyWrinkleRemoval, applyMouthCornerSmoothing } from './beauty'
import { applyLiveTonePass } from './livePass'
import { applyReshape } from './reshape'
import { SHAPE_PARAMS, deformTargets, type ReshapeParams } from './deform'
import { drawEffect, hidesFace, withEffectBoost } from './effects'
import { LEFT_MOUTH_CORNER, RIGHT_MOUTH_CORNER } from './meshWarp'
import { applyFilter, findPreset } from './filters'
import { connectorsToLoop, loopBoundsPx } from './landmarks'
import { eyeClosureOf, withEyeClosure } from './faceLandmarker'

export interface EditParams extends ReshapeParams {
  smoothness: number
  fillLight: number
  whitening: number
  acneRemoval: number
  wrinkleRemoval: number
  mouthCornerSmooth: number
  filterId: string
  filterStrength: number
  /** Face-tracked AR effect (see effects.ts), 'none' for off. */
  effectId: string
  /** Warp only the person, never the background beside them (see
   *  bgProtect.ts). */
  protectBackground: boolean
}

export type NumericParam = Exclude<keyof EditParams, 'filterId' | 'effectId' | 'protectBackground'>

/** The untouched starting point — also what each panel's Reset restores
 *  and what "has this control been changed" is measured against. Light
 *  smoothing and a slight jaw slim are on by default, the same "natural"
 *  baseline commercial beauty cameras open with. */
export const DEFAULT_PARAMS: EditParams = {
  smoothness: 0.6,
  fillLight: 0,
  whitening: 0,
  acneRemoval: 0,
  wrinkleRemoval: 0,
  mouthCornerSmooth: 0,
  ...(Object.fromEntries(SHAPE_PARAMS.map((k) => [k, 0])) as Record<(typeof SHAPE_PARAMS)[number], number>),
  face: 0.25,
  filterId: 'none',
  filterStrength: 0.8,
  effectId: 'none',
  protectBackground: false,
}

/** Beauty sliders whose raw effect is too strong at the top of the track:
 *  full fill light blew the face out and full whitening went grey, so the
 *  slider's 100 maps to the strongest setting that still looks like skin. */
/** A face turned further than this (degrees) shows no face to retouch. */
const AWAY_DEG = 75
/** How far a face is turned, degrees (0 toward the camera), from the depth
 *  of its eye corners. */
function yawOfFace(l: NormalizedLandmark[]) {
  return (Math.atan2(l[263].z - l[33].z, l[263].x - l[33].x) * 180) / Math.PI
}

function calibrate(p: EditParams): EditParams {
  return { ...p, fillLight: p.fillLight * 0.4, whitening: p.whitening * 0.75 }
}

/** Square crop around the face oval (padded) in pixel space, for the
 *  filter strip's thumbnails. */
export function faceFocus(landmarks: NormalizedLandmark[] | null, w: number, h: number): { x: number; y: number; size: number } | null {
  if (!landmarks) return null
  const b = loopBoundsPx(connectorsToLoop(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL), landmarks, w, h, 0)
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, size: Math.max(b.maxX - b.minX, b.maxY - b.minY) * 1.35 }
}

/** The full edit pipeline, shared by the static photo editor and the live
 *  camera preview so the two never drift into visibly different results:
 *  skin mask -> beauty (whitening, acne, wrinkles) -> frequency-separation
 *  smoothing -> per-region reshape + 3D relighting (face/eyes/nose/
 *  mouth/fill light/...) -> filter. Reshape and fill light both run as
 *  part of the same GPU triangulated-mesh pass (see meshWarp.ts) — fill
 *  light specifically needs the mesh's 3D vertex geometry for its per-
 *  vertex surface normals, which only exists in that pass, so it isn't a
 *  CPU beauty.ts effect the way whitening/acne/wrinkles are. Unlike the
 *  CPU per-pixel reshape approach this replaced, the GPU pass doesn't
 *  need a precision/cost tradeoff between static photos and live video,
 *  so there's no grid-step parameter to thread through here the way the
 *  old MLS version needed, and no highQuality branch for it below either.
 */
/**
 * `highQuality` switches the CPU tone-based effects (whitening, acne,
 * wrinkle removal, skin smoothing) between a guided filter — edge-aware,
 * but a CPU per-pixel operation costing 100ms+ per call at face-region
 * size — and a plain Gaussian blur. The static photo editor always wants
 * the accurate pass; the live preview, which must redo all of this every
 * frame at 30fps, uses the cheaper one so the viewfinder stays responsive
 * and gets upgraded to full quality the moment a photo is actually
 * captured or confirmed. Fill light's GPU relighting is unaffected by
 * this flag — it's equally cheap (a shader, not a CPU blur) either way.
 */
export function processFrame(base: HTMLCanvasElement, landmarks: NormalizedLandmark[] | null, rawParams: EditParams, highQuality = true): HTMLCanvasElement {
  return processFaces(base, landmarks ? [{ landmarks, params: rawParams }] : [], rawParams, highQuality)
}

/** One face in a frame and the edit it gets. `slot` keeps a 3D effect's
 *  model to this face when several faces wear the same effect. */
export interface FaceEdit {
  landmarks: NormalizedLandmark[]
  params: EditParams
  slot?: string
}

/**
 * The same pipeline for any number of faces, each with its own Beauty,
 * Shape and Effect (the video editor gives each person their own): every
 * face's tone work on one shared canvas, then every face's reshape in
 * turn (each warp leaves everything outside its own mesh untouched), then
 * every face's effect — after all the reshapes, so one face's warp never
 * bends another's ears — and finally the frame-wide filter, which comes
 * from `frame` (one look for the whole picture). `t`: the effects' clock
 * (animated props), defaulting to now for live frames.
 */
export function processFaces(base: HTMLCanvasElement, faces: FaceEdit[], frame: Pick<EditParams, 'filterId' | 'filterStrength'>, highQuality = true, t?: number): HTMLCanvasElement {
  const steps = faceSteps(base, faces, frame, highQuality, t)
  let r = steps.next()
  while (!r.done) r = steps.next()
  return r.value
}

/** How long the live retouch works before letting the page in (ms). */
const SLICE_MS = 12

/** processFrame for the live camera, with `pause` awaited between its
 *  stages (tone, reshape, effects, filter) once they've run SLICE_MS, so
 *  a tap or a slider move waiting to be handled doesn't wait for the
 *  whole frame. Every stage makes its own output, so whatever runs in
 *  between can't disturb it. `t`: the frame's moment (s), for a frame
 *  rendered after it was taken (a Live Photo's). */
export async function processFrameInSteps(base: HTMLCanvasElement, landmarks: NormalizedLandmark[] | null, params: EditParams, pause: () => Promise<void>, t?: number, stageMs?: number[]): Promise<HTMLCanvasElement> {
  const steps = faceSteps(base, landmarks ? [{ landmarks, params }] : [], params, false, t)
  // (`stageMs`: each stage's time, for the live camera's perf readout —
  // skin, shape, effect, filter)
  // A pause only once the work since the last one is long enough to hold
  // up a tap: each pause waits its turn behind whatever else the page has
  // queued (on an iPhone, often a whole paint), and pausing after every
  // stage made a 10 ms frame take 50.
  let slice = performance.now()
  let t0 = slice
  let r = steps.next()
  stageMs?.push(performance.now() - t0)
  while (!r.done) {
    if (performance.now() - slice > SLICE_MS) {
      await pause()
      slice = performance.now()
    }
    t0 = performance.now()
    r = steps.next()
    stageMs?.push(performance.now() - t0)
  }
  return r.value
}

/** The pipeline's stages, one `yield` between each. */
function* faceSteps(base: HTMLCanvasElement, faces: FaceEdit[], frame: Pick<EditParams, 'filterId' | 'filterStrength'>, highQuality: boolean, t?: number): Generator<void, HTMLCanvasElement> {
  const preset = findPreset(frame.filterId)
  if (!faces.length) return applyFilter(base, preset, frame.filterStrength)

  // One shared canvas that every tone/beauty effect mutates in place over
  // just its own bounds rect, instead of each allocating a full-frame
  // copy and handing it to the next — chaining five full-frame
  // allocate+drawImage round trips was the dominant cost in the live
  // preview loop. A slider at its default 0 still skips its effect's own
  // work entirely, same as before.
  const working = document.createElement('canvas')
  working.width = base.width
  working.height = base.height
  working.getContext('2d')!.drawImage(base, 0, 0)
  const ovalLoop = connectorsToLoop(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL)
  // A face turned well past profile — a video's head held while it's
  // turned away (see video/follow.ts) — has no skin or features in sight to
  // retouch or reshape (they'd land on the hair): its effect alone is drawn.
  // And a face under an animal head (ready to be drawn) is hidden whole: it
  // isn't retouched or reshaped either — a video's export spent a fifth of
  // each frame on skin nobody would see.
  const prepared = faces.map((f) => ({ ...f, params: calibrate(withEffectBoost(f.params)), away: Math.abs(yawOfFace(f.landmarks)) > AWAY_DEG, hidden: hidesFace(f.params.effectId, f.slot) }))

  for (const { landmarks, params, away, hidden } of prepared) {
    if (away || hidden) continue
    const mask = buildSkinMask(landmarks, base.width, base.height)
    const bounds = loopBoundsPx(ovalLoop, landmarks, base.width, base.height, Math.max(20, base.width * 0.05))
    if (highQuality) {
      if (params.whitening > 0.001) applyWhitening(working, mask, params.whitening, bounds)
      if (params.acneRemoval > 0.001) applyAcneRemoval(working, mask, params.acneRemoval, bounds, true)
      if (params.wrinkleRemoval > 0.001) applyWrinkleRemoval(working, mask, params.wrinkleRemoval, bounds, true)
      smoothSkin(working, mask, params.smoothness, bounds, true)
    } else {
      // Even with each effect already cropping its own blurs to the face's
      // bounding box instead of the full frame, running the five separate
      // functions still cost 150-200ms/frame at live resolution — the
      // remaining dominant cost was each one doing its own
      // getImageData/putImageData round trip on the same ~500x600 region.
      // This fuses all five into one shared read, one shared per-pixel
      // loop, and one shared write (see livePass.ts for the accepted
      // fidelity tradeoffs that come with fusing them).
      applyLiveTonePass(working, mask, params, bounds)
    }
    if (params.mouthCornerSmooth > 0.001) {
      const corners = [LEFT_MOUTH_CORNER, RIGHT_MOUTH_CORNER].map((idx) => ({ x: landmarks[idx].x * base.width, y: landmarks[idx].y * base.height }))
      const radius = (bounds.maxX - bounds.minX) * 0.12
      applyMouthCornerSmoothing(working, corners, radius, params.mouthCornerSmooth)
    }
  }
  yield
  let reshaped = working
  for (const { landmarks, params, away, hidden } of prepared) if (!away && !hidden) reshaped = applyReshape(reshaped, landmarks, params, params.protectBackground, !highQuality)
  yield
  for (const { landmarks, params, slot, away } of prepared) {
    if (params.effectId === 'none') continue
    // Effects track the face as reshaped, so ears sit on the slimmed head.
    const tg = away ? null : deformTargets(landmarks, params, base.width / base.height)
    const pts = withEyeClosure(
      Array.from({ length: landmarks.length }, (_, i) => ({ x: (tg ? tg[i * 2] : landmarks[i].x) * base.width, y: (tg ? tg[i * 2 + 1] : landmarks[i].y) * base.height, z: landmarks[i].z * base.width })),
      eyeClosureOf(landmarks),
    )
    drawEffect(reshaped, pts, params.effectId, t ?? (highQuality ? 0.6 : performance.now() / 1000), !highQuality, slot)
  }
  if (preset.id !== 'none') yield
  return applyFilter(reshaped, preset, frame.filterStrength)
}
