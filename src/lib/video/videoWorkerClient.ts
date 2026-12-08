import type { AnalysisData, AnalyzeProgress, VideoAnalysis } from './analyze'
import type { Found } from './follow'

// The page's side of videoWorker.ts. Each job gets a worker of its own,
// ended with it. Where a worker can't do the job (it can't start, or the
// models can't load in one), these give null and the page does the job
// itself, as it always has.

/** How many frames' faces the export's worker finds ahead of the frame
 *  being rendered. */
const AHEAD = 24

type Out =
  | { type: 'ready' }
  | { type: 'unavailable'; message: string }
  | { type: 'progress'; p: AnalyzeProgress }
  | { type: 'done'; data: AnalysisData }
  | { type: 'found'; ts: number; found: Found[] }
  | { type: 'end' }
  | { type: 'error'; message: string }

let broken = false

function start(): Worker | null {
  if (broken || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null
  try {
    // (a classic worker, built as one script: the models' runtime loads as
    // on the page — see faceLandmarker.ts. The dev server only serves
    // module workers, and there the runtime can't load in one: the page
    // does the work.)
    return (import.meta.env.DEV ? new Worker(new URL('./videoWorker.ts', import.meta.url), { type: 'module' }) : new Worker(new URL('./videoWorker.ts', import.meta.url)))
  } catch {
    broken = true
    return null
  }
}

const aborted = () => new DOMException('Canceled', 'AbortError')

/** The analysis pass in a worker: its data, or null if a worker can't run
 *  it. */
export function analyseInWorker(file: Blob, onProgress: (p: AnalyzeProgress) => void, signal: AbortSignal | undefined, opts: { fixed?: boolean; cpu: boolean }): Promise<AnalysisData | null> {
  const w = start()
  if (!w) return Promise.resolve(null)
  return new Promise((resolve, reject) => {
    let ready = false
    const end = () => {
      signal?.removeEventListener('abort', abort)
      w.terminate()
    }
    const abort = () => {
      end()
      reject(aborted())
    }
    if (signal?.aborted) return abort()
    signal?.addEventListener('abort', abort)
    w.onmessage = (e: MessageEvent<Out>) => {
      const m = e.data
      if (m.type === 'ready') ready = true
      else if (m.type === 'progress') onProgress(m.p)
      else if (m.type === 'unavailable') {
        console.warn('Video worker unavailable:', m.message)
        broken = true
        end()
        resolve(null)
      } else if (m.type === 'done') {
        end()
        resolve(m.data)
      } else if (m.type === 'error') {
        end()
        reject(new Error(m.message))
      }
    }
    w.onerror = (e) => {
      e.preventDefault()
      end()
      // (it fell over before it was up: the page does it)
      if (!ready) {
        broken = true
        resolve(null)
      } else reject(new Error(e.message || 'The video analysis stopped.'))
    }
    w.postMessage({ type: 'analyse', file, fixed: !!opts.fixed, cpu: opts.cpu })
  })
}

/** The export's face finding in a worker, ahead of the frames asked for: as
 *  FaceScout (at, dispose). */
export class RemoteScout {
  private queue: { ts: number; found: Found[] }[] = []
  private ended = false
  private failed: Error | null = null
  private wake: (() => void) | null = null

  private w: Worker

  private constructor(w: Worker) {
    this.w = w
    w.onmessage = (e: MessageEvent<Out>) => {
      const m = e.data
      if (m.type === 'found') this.queue.push({ ts: m.ts, found: m.found })
      else if (m.type === 'end') this.ended = true
      else if (m.type === 'error') this.failed = new Error(m.message)
      else return
      this.wake?.()
    }
    w.onerror = (e) => {
      e.preventDefault()
      this.failed = new Error(e.message || 'Finding faces stopped.')
      this.wake?.()
    }
  }

  /** Starts one: null if a worker can't do it. Its models run on the CPU:
   *  then they truly run alongside the page, on a core of their own — on
   *  the GPU they'd queue behind the page's own GPU work, the 3D effects
   *  (as the live tracker found: trackerWorker.ts). */
  static open(file: Blob, an: VideoAnalysis, workMax: number, wanted: number[], from = 0): Promise<RemoteScout | null> {
    const w = start()
    if (!w) return Promise.resolve(null)
    return new Promise((resolve) => {
      w.onmessage = (e: MessageEvent<Out>) => {
        if (e.data.type === 'ready') {
          const s = new RemoteScout(w)
          w.postMessage({ type: 'credit', n: AHEAD })
          resolve(s)
        } else if (e.data.type === 'unavailable') {
          console.warn('Video worker unavailable:', e.data.message)
          broken = true
          w.terminate()
          resolve(null)
        }
      }
      w.onerror = (e) => {
        e.preventDefault()
        broken = true
        w.terminate()
        resolve(null)
      }
      w.postMessage({ type: 'scout', file, data: an.data(), workMax, wanted, cpu: true, from })
    })
  }

  private async more() {
    if (this.failed) throw this.failed
    await new Promise<void>((r) => (this.wake = r))
    this.wake = null
    if (this.failed) throw this.failed
  }

  /** The people in the source frame at `ts` (frames are asked for in
   *  order): the nearest frame the worker found. */
  async at(ts: number): Promise<Found[]> {
    for (;;) {
      // (done with a frame once the next one is nearer)
      while (this.queue.length >= 2 && Math.abs(this.queue[1].ts - ts) <= Math.abs(this.queue[0].ts - ts)) {
        this.queue.shift()
        this.w.postMessage({ type: 'credit', n: 1 })
      }
      if (this.queue.length >= 2 || (this.ended && this.queue.length)) return this.queue[0].found
      if (this.ended) return []
      await this.more()
    }
  }

  dispose() {
    this.w.terminate()
  }
}
