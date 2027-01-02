import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import { closureFrom, LIVE_OPTIONS, MODEL_URL, WASM_BASE_URL, type FaceShapes } from './landmarkerConfig'
import type { MoodHint } from './show/dialogue'

export { closureFrom }

// ---- Eye closure ----
//
// The face model also scores expressions ("blendshapes"); its eyeBlink
// scores say how shut each eye is far more reliably than the gap between
// lid landmarks (which shifts with eye size, gaze and perspective). They
// ride along on the landmark array as a non-enumerable property, so every
// copy step (cropping, mirroring, reshaping) can carry them across.

/** How shut each eye is, 0..1, by anatomy: `r` the eye at landmarks 33 /
 *  133 (the subject's right), `l` the one at 362 / 263 (their left). */
export interface EyeClosure {
  r: number
  l: number
  /** The face model's expression scores, when it gave them (what an
   *  animal head's face follows: faceDrive.ts). */
  face?: FaceShapes
  /** What's being said at that moment, in a video whose words are known
   *  (show/dialogue.ts). */
  said?: MoodHint
}

export function eyeClosureOf(lm: readonly unknown[] | null | undefined): EyeClosure | undefined {
  return (lm as { eyes?: EyeClosure } | null | undefined)?.eyes
}

/** The eye closure and expression scores part-way (`k`) from `a` to `b`. */
export function mixClosure(a: EyeClosure | undefined, b: EyeClosure | undefined, k: number): EyeClosure | undefined {
  if (!a || !b) return k < 0.5 ? a : b
  const mix = (x = 0, y = 0) => x + (y - x) * k
  const out: EyeClosure = { r: mix(a.r, b.r), l: mix(a.l, b.l) }
  if (a.face && b.face) {
    out.face = {}
    for (const key of Object.keys(b.face) as (keyof FaceShapes)[]) out.face[key] = mix(a.face[key], b.face[key])
  } else out.face = k < 0.5 ? a.face : b.face
  return out
}

/** Tags `lm` with `eyes` (returns `lm`). */
export function withEyeClosure<T extends object>(lm: T, eyes: EyeClosure | undefined): T {
  if (eyes) Object.defineProperty(lm, 'eyes', { value: eyes, enumerable: false, configurable: true })
  return lm
}


let landmarkerPromise: Promise<FaceLandmarker> | null = null
let currentMode: 'IMAGE' | 'VIDEO' = 'IMAGE'

let filesetPromise: ReturnType<typeof FilesetResolver.forVisionTasks> | null = null
let making: Promise<unknown> = Promise.resolve()
/** Makes a model with `make`. In a worker (videoWorker.ts), one at a time:
 *  each is made from a fresh run of the runtime's script, which leaves its
 *  factory on `self` for the model to take — two made at once could take
 *  each other's. */
export function makeModel<T>(make: () => Promise<T>): Promise<T> {
  if (typeof document !== 'undefined') return make()
  const p = making.then(make, make)
  making = p.catch(() => {})
  return p
}

/** The vision WASM runtime (loaded once, shared by every task). */
// (A module worker — the live tracker's — can only load the runtime's
// ES-module build; the video editor's is a classic one, which loads the
// classic build as the page does: see videoWorkerClient.ts.)
export const visionFileset = () => (filesetPromise ??= FilesetResolver.forVisionTasks(WASM_BASE_URL, typeof document === 'undefined' && typeof (self as { importScripts?: unknown }).importScripts !== 'function'))

/** A landmarker of its own (the video editor's, tracking several faces),
 *  as lenient as the camera's — or more (`conf`: the least a face must
 *  score to be found, to still be a face, and to keep being tracked).
 *  (`delegate`: dev tests on a machine with a software GPU run the model
 *  on the CPU instead.) */
export async function createLandmarker(runningMode: 'IMAGE' | 'VIDEO', numFaces: number, delegate: 'GPU' | 'CPU' = 'GPU', conf: { detect?: number; presence?: number; track?: number } = {}): Promise<FaceLandmarker> {
  const fileset = await visionFileset()
  return makeModel(() => FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode,
    numFaces,
    outputFaceBlendshapes: true,
    minFaceDetectionConfidence: conf.detect ?? 0.35,
    minFacePresenceConfidence: conf.presence ?? 0.4,
    minTrackingConfidence: conf.track ?? 0.35,
  }))
}

function getLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      return FaceLandmarker.createFromOptions(await visionFileset(), {
        ...LIVE_OPTIONS,
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
        runningMode: 'IMAGE',
      })
    })()
  }
  return landmarkerPromise
}

async function inMode(mode: 'IMAGE' | 'VIDEO') {
  const landmarker = await getLandmarker()
  if (currentMode !== mode) {
    await landmarker.setOptions({ runningMode: mode })
    currentMode = mode
  }
  return landmarker
}

// ---- Regions of interest ----
//
// The face detector looks at the whole frame shrunk to 128px, so a face
// much under a fifth of the frame (a mirror selfie from a step back) is
// too small for it to see. When the whole frame finds nothing, we also
// try zoomed-in windows of it — where a face that small is plenty big —
// and map the landmarks back.

/** A region of a frame, in fractions of its width and height. */
export interface Roi {
  x: number
  y: number
  w: number
  h: number
}

const FULL: Roi = { x: 0, y: 0, w: 1, h: 1 }
const isFull = (r: Roi) => r.w > 0.98 && r.h > 0.98
const ROI_MAX = 640
/** The whole frame is handed to the tracker at up to this size. */
const FULL_MAX = 1920
/** …and to the tracker's worker at up to this size: a selfie's face is
 *  hundreds of px wide at it, more than the landmark model's 192 px — and
 *  on an iPhone each picture handed over cost by its size. (Small faces
 *  are tracked in a window around them, at ROI_MAX.) */
const WORKER_FULL_MAX = 960

/** A square window `side` px wide, centred on (cx, cy) and kept inside
 *  the frame. */
function windowAt(cx: number, cy: number, side: number, W: number, H: number): Roi {
  const w = Math.min(1, side / W)
  const h = Math.min(1, side / H)
  return { x: Math.min(1 - w, Math.max(0, cx - w / 2)), y: Math.min(1 - h, Math.max(0, cy - h / 2)), w, h }
}

// [centre x, centre y, side as a fraction of the frame's short side]:
// where faces sit in selfies and mirror shots — upper middle first.
const SEARCH: [number, number, number][] = [
  [0.5, 0.4, 0.6],
  [0.5, 0.3, 0.4],
  [0.3, 0.35, 0.5],
  [0.7, 0.35, 0.5],
  [0.5, 0.6, 0.6],
  [0.3, 0.3, 0.35],
  [0.7, 0.3, 0.35],
  [0.5, 0.5, 0.35],
]

function searchWindows(W: number, H: number) {
  const m = Math.min(W, H)
  return SEARCH.map(([cx, cy, s]) => windowAt(cx, cy, s * m, W, H))
}

/** For a still: a grid of overlapping half-size windows over the whole
 *  frame, after the likely spots. */
function gridWindows(W: number, H: number) {
  const m = Math.min(W, H)
  const out: Roi[] = []
  for (const s of [0.5, 0.33]) {
    const side = s * m
    const nx = Math.max(1, Math.ceil((W - side) / (side / 2))) + 1
    const ny = Math.max(1, Math.ceil((H - side) / (side / 2))) + 1
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push(windowAt((side / 2 + ((W - side) * i) / Math.max(1, nx - 1)) / W, (side / 2 + ((H - side) * j) / Math.max(1, ny - 1)) / H, side, W, H))
  }
  return out
}

function faceBox(lm: NormalizedLandmark[]) {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0
  for (const p of lm) {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x)
    y1 = Math.max(y1, p.y)
  }
  return { x0, y0, x1, y1 }
}

/** A window around a known face, roomy enough to keep it while it moves. */
function windowAround(lm: NormalizedLandmark[], W: number, H: number): Roi {
  const b = faceBox(lm)
  const m = Math.min(W, H)
  const face = Math.max((b.x1 - b.x0) * W, (b.y1 - b.y0) * H)
  return windowAt((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, Math.min(m, Math.max(0.3 * m, face * 3)), W, H)
}

let roiCanvas: HTMLCanvasElement | null = null

/** `r` of `source`, drawn into a reused canvas. */
function cropOf(source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement, W: number, H: number, r: Roi, max = ROI_MAX) {
  roiCanvas ??= document.createElement('canvas')
  const sw = r.w * W
  const sh = r.h * H
  const k = Math.min(1, max / Math.max(sw, sh))
  const cw = Math.max(1, Math.round(sw * k))
  const ch = Math.max(1, Math.round(sh * k))
  if (roiCanvas.width !== cw || roiCanvas.height !== ch) {
    roiCanvas.width = cw
    roiCanvas.height = ch
  }
  roiCanvas.getContext('2d')!.drawImage(source, r.x * W, r.y * H, sw, sh, 0, 0, cw, ch)
  return roiCanvas
}

/** Landmarks found in `r` back in the whole frame's coordinates (`z` is in
 *  units of the input's width, so it scales with x). */
const fromRoi = (lm: NormalizedLandmark[], r: Roi) => (isFull(r) ? lm : lm.map((p) => ({ ...p, x: r.x + p.x * r.w, y: r.y + p.y * r.h, z: p.z * r.w })))

const sizeOf = (src: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement) =>
  src instanceof HTMLVideoElement ? [src.videoWidth, src.videoHeight] : src instanceof HTMLImageElement ? [src.naturalWidth, src.naturalHeight] : [src.width, src.height]

/** Landmarks for a still. `hint`: where the face was last seen (e.g. the
 *  live preview's landmarks for a captured frame), tried right after the
 *  whole frame. */
export async function detectFaceLandmarks(image: HTMLImageElement | HTMLCanvasElement, hint?: NormalizedLandmark[] | null): Promise<NormalizedLandmark[] | null> {
  const landmarker = await inMode('IMAGE')
  const res = landmarker.detect(image)
  const found = res.faceLandmarks[0]
  if (found) return withEyeClosure(found, closureFrom(res.faceBlendshapes, 0))
  const [W, H] = sizeOf(image)
  const tries = [...(hint ? [windowAround(hint, W, H)] : []), ...searchWindows(W, H), ...gridWindows(W, H)]
  for (const r of tries) {
    const res = landmarker.detect(cropOf(image, W, H, r))
    const lm = res.faceLandmarks[0]
    if (lm) return withEyeClosure(fromRoi(lm, r), closureFrom(res.faceBlendshapes, 0))
  }
  return null
}

// ---- Tracking off the main thread ----
//
// The live tracker runs in a worker of its own where the browser allows
// (trackerWorker.ts): the page draws each frame's region small, hands it
// over, and goes on retouching the frame before meanwhile. Where the
// worker can't start (or stops), tracking stays on the page, as before.

type Found = { lm: NormalizedLandmark[]; eyes?: EyeClosure } | null
let worker: Worker | null = null
let workerStart: Promise<boolean> | null = null
const waiting = new Map<number, (f: Found) => void>()
let nextId = 1
let lastTs = -Infinity
let workerDelegate = ''
/** The worker tracker's times (ms, averaged), for the perf readout:
 *  taking the picture on the page, and the worker's own read of it. */
export const trackStats = { snapMs: 0, readMs: 0, trial: '' }
/** Where the live tracker runs (for the perf readout). */
export const trackerKind = () => (worker ? `worker ${workerDelegate}` : 'page GPU')

function dropWorker(w: Worker) {
  w.terminate()
  if (worker === w) worker = null
  waiting.forEach((resolve) => resolve(null))
  waiting.clear()
}

/** Starts the tracker's worker (once); whether it's up. */
function startWorker(): Promise<boolean> {
  workerStart ??= new Promise<boolean>((resolve) => {
    let w: Worker
    try {
      w = new Worker(new URL('./trackerWorker.ts', import.meta.url), { type: 'module' })
    } catch {
      resolve(false)
      return
    }
    const fail = () => {
      clearTimeout(timer)
      dropWorker(w)
      resolve(false)
    }
    const timer = setTimeout(fail, 20000)
    w.onmessage = (e: MessageEvent<{ type: 'ready' | 'failed' | 'result'; id?: number; out?: Found; delegate?: string; readMs?: number; trial?: string }>) => {
      const m = e.data
      if (m.type === 'ready') {
        clearTimeout(timer)
        workerDelegate = m.delegate ?? ''
        worker = w
        resolve(true)
      } else if (m.type === 'failed') fail()
      else {
        if (m.delegate) workerDelegate = m.delegate
        if (m.readMs !== undefined) trackStats.readMs += (m.readMs - trackStats.readMs) * 0.1
        if (m.trial) trackStats.trial = m.trial
        waiting.get(m.id!)?.(m.out ?? null)
        waiting.delete(m.id!)
      }
    }
    // (a crash, before or after it was up: the page takes over)
    w.onerror = fail
    w.postMessage({ type: 'init' })
  })
  return workerStart
}

let snapCanvas: OffscreenCanvas | null = null
/** `r` of the video's current frame at up to `max` px, as a picture that
 *  can be handed to the worker — taken now, synchronously, so it's the
 *  very frame the page is retouching. */
function snapshot(video: HTMLVideoElement, W: number, H: number, r: Roi, max: number): ImageBitmap | Promise<ImageBitmap> {
  const sw = r.w * W
  const sh = r.h * H
  const k = Math.min(1, max / Math.max(sw, sh))
  const cw = Math.max(1, Math.round(sw * k))
  const ch = Math.max(1, Math.round(sh * k))
  if (typeof OffscreenCanvas !== 'undefined') {
    snapCanvas ??= new OffscreenCanvas(cw, ch)
    if (snapCanvas.width !== cw || snapCanvas.height !== ch) {
      snapCanvas.width = cw
      snapCanvas.height = ch
    }
    snapCanvas.getContext('2d')!.drawImage(video, r.x * W, r.y * H, sw, sh, 0, 0, cw, ch)
    return snapCanvas.transferToImageBitmap()
  }
  return createImageBitmap(cropOf(video, W, H, r, max))
}

async function detectInWorker(w: Worker, image: ImageBitmap | Promise<ImageBitmap>, ts: number): Promise<Found> {
  const bmp = await image
  // (the landmarker wants its timestamps strictly increasing)
  lastTs = Math.max(ts, lastTs + 1)
  const id = nextId++
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    w.postMessage({ type: 'detect', id, image: bmp, ts: lastTs }, [bmp])
  })
}

// A face lost for a moment (a hand or the phone sweeping past) keeps its
// last landmarks this long, so effects don't flicker off and on.
const HOLD_MS = 300

/** Face tracking for a live `<video>`, called once per frame with a
 *  monotonically increasing timestamp (performance.now() is fine).
 *
 *  Tracks on the whole frame, or on a window around a face too small for
 *  the whole frame. While no face is found it alternates the whole frame
 *  with zoomed-in windows: the part of the frame on screen (`view`, when
 *  zoomed in), then the likely spots. */
export class LiveFaceTracker {
  private roi: Roi = FULL
  private misses = 0
  private step = 0
  private last: NormalizedLandmark[] | null = null
  private lastAt = -Infinity

  /** Resolves once tracking can start: its worker is up, or (where it
   *  can't be) the page's own landmarker is. */
  async ready(): Promise<void> {
    if (!(await startWorker())) await inMode('VIDEO')
  }

  async detect(video: HTMLVideoElement, timestampMs: number, view: Roi = FULL): Promise<NormalizedLandmark[] | null> {
    const W = video.videoWidth
    const H = video.videoHeight
    let roi = this.roi
    if (this.misses >= 2) {
      const windows = [...(view.w < 0.8 || view.h < 0.8 ? [view] : []), ...searchWindows(W, H)]
      roi = this.step % 2 === 0 ? FULL : windows[(this.step >> 1) % windows.length]
      this.step++
    }
    let found: Found
    const w = worker
    if (w) {
      const s0 = performance.now()
      const pic = snapshot(video, W, H, roi, isFull(roi) ? WORKER_FULL_MAX : ROI_MAX)
      trackStats.snapMs += (performance.now() - s0 - trackStats.snapMs) * 0.1
      found = await detectInWorker(w, pic, timestampMs)
    } else {
      // (A copy, taken now: the frame the caller drew at this moment —
      // by the time the landmarker's ready, the video may have moved on.)
      const input = cropOf(video, W, H, roi, isFull(roi) ? FULL_MAX : ROI_MAX)
      const landmarker = await inMode('VIDEO')
      const res = landmarker.detectForVideo(input, timestampMs)
      found = res.faceLandmarks[0] ? { lm: res.faceLandmarks[0], eyes: closureFrom(res.faceBlendshapes, 0) } : null
    }
    if (!found) {
      this.misses++
      return timestampMs - this.lastAt < HOLD_MS ? this.last : null
    }
    const lm = withEyeClosure(fromRoi(found.lm, roi), found.eyes)
    this.roi = this.follow(lm, roi, W, H)
    this.misses = 0
    this.step = 0
    this.last = lm
    this.lastAt = timestampMs
    return lm
  }

  /** The region to track in next: the same one while the face sits well
   *  inside it; otherwise re-centred on the face, or the whole frame once
   *  the face is big enough for it. */
  private follow(lm: NormalizedLandmark[], roi: Roi, W: number, H: number): Roi {
    if (isFull(roi)) return roi
    const b = faceBox(lm)
    const m = Math.min(W, H)
    const face = Math.max((b.x1 - b.x0) * W, (b.y1 - b.y0) * H)
    const side = Math.min(roi.w * W, roi.h * H)
    const cx = (b.x0 + b.x1) / 2
    const cy = (b.y0 + b.y1) / 2
    const centred = cx > roi.x + roi.w * 0.2 && cx < roi.x + roi.w * 0.8 && cy > roi.y + roi.h * 0.2 && cy < roi.y + roi.h * 0.8
    if (centred && face < side * 0.45 && face > side * 0.15) return roi
    if (face > m * 0.3) return FULL
    return windowAround(lm, W, H)
  }
}
