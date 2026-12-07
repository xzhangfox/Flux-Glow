// The live camera's face tracking, off the page's main thread (see
// LiveFaceTracker in faceLandmarker.ts): the page hands over a small
// picture of each frame and gets the landmarks back, while it retouches
// the frame before — the two run side by side instead of one after the
// other, and taps never wait on the tracking.
import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import { closureFrom, LIVE_OPTIONS, MODEL_URL, WASM_BASE_URL } from './landmarkerConfig'

let landmarker: FaceLandmarker | null = null
let delegate: 'GPU' | 'CPU' = 'CPU'
let first = true
let readMs = 0
/** How the trial went, for the perf readout. */
let trialNote = ''
const post = (m: unknown) => (self as unknown as Worker).postMessage(m)

type Make = (delegate: 'GPU' | 'CPU') => Promise<FaceLandmarker>
let make: Make | null = null

async function init() {
  // (the ES-module build of the runtime: a module worker can't load the
  // classic one)
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE_URL, true)
  // (Each model is made from a fresh load of the runtime's script, which
  // leaves its factory for the model to take — a module worker loads a
  // URL once, so each gets one of its own.)
  let made = 0
  make = (d) => FaceLandmarker.createFromOptions(made++ ? { ...fileset, wasmLoaderPath: `${fileset.wasmLoaderPath}?${made}` } : fileset, { ...LIVE_OPTIONS, baseOptions: { modelAssetPath: MODEL_URL, delegate: d }, runningMode: 'VIDEO' })
  // On the CPU first: then it runs truly alongside the page, on a core of
  // its own. (On the GPU it can queue behind the page's own GPU work — the
  // retouch, the 3D effects.) But a phone whose CPU is slow at it (an
  // iPhone's Safari took ~70 ms a read) tries the GPU too, on the frames
  // themselves, and keeps whichever reads faster.
  try {
    landmarker = await make('CPU')
  } catch {
    landmarker = await make('GPU')
    delegate = 'GPU'
    trial = 'done'
  }
}

// The delegate trial: reads timed on the CPU, then on the GPU.
const TRIAL_READS = 20
/** A CPU this quick needs no trial. */
const CPU_FAST_MS = 30
let trial: 'cpu' | 'gpu' | 'done' = 'cpu'
let times: number[] = []
let cpuMs = 0
let cpuLandmarker: FaceLandmarker | null = null
let switching = false

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]

/** After each read (with a face in it): moves the trial along. */
function timed(ms: number) {
  if (trial === 'done' || switching) return
  times.push(ms)
  if (times.length < TRIAL_READS) return
  const m = median(times)
  times = []
  if (trial === 'cpu') {
    cpuMs = m
    if (m <= CPU_FAST_MS) {
      trialNote = `CPU ${Math.round(m)}`
      trial = 'done'
      return
    }
    switching = true
    make!('GPU').then(
      (gpu) => {
        cpuLandmarker = landmarker
        landmarker = gpu
        first = true
        delegate = 'GPU'
        trial = 'gpu'
        switching = false
      },
      (e) => {
        trialNote = `CPU ${Math.round(cpuMs)}, GPU failed: ${String(e).slice(0, 40)}`
        trial = 'done'
        switching = false
      },
    )
  } else {
    trial = 'done'
    trialNote = `CPU ${Math.round(cpuMs)} / GPU ${Math.round(m)}`
    if (m < cpuMs * 0.85) cpuLandmarker?.close()
    else {
      landmarker?.close()
      landmarker = cpuLandmarker
      first = true
      delegate = 'CPU'
    }
    cpuLandmarker = null
  }
}

self.onmessage = async (e: MessageEvent<{ type: 'init' } | { type: 'detect'; id: number; image: ImageBitmap; ts: number }>) => {
  const m = e.data
  if (m.type === 'init') {
    try {
      await init()
      post({ type: 'ready', delegate })
    } catch (err) {
      post({ type: 'failed', error: String(err) })
    }
    return
  }
  let out: { lm: NormalizedLandmark[]; eyes?: { r: number; l: number } } | null = null
  try {
    const t0 = performance.now()
    const res = landmarker!.detectForVideo(m.image, m.ts)
    readMs = performance.now() - t0
    const f = res.faceLandmarks[0]
    // (the first read on a new delegate sets it up: not timed)
    if (f && !first) timed(readMs)
    first = false
    if (f) out = { lm: f.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })), eyes: closureFrom(res.faceBlendshapes, 0) }
  } catch {
    // (a frame lost)
  } finally {
    m.image.close()
  }
  post({ type: 'result', id: m.id, out, delegate: trial === 'done' ? delegate : `${delegate} (trying)`, readMs, trial: trialNote })
}
