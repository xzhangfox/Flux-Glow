// The live camera's own numbers, for finding out why a phone's preview runs
// slow: frames the camera gave, frames shown, how long the tracker and the
// retouch take, and how far apart in time each shown frame and the face
// drawn on it are. Kept always (it's a few counters); shown on screen with
// ?perf=1 (or localStorage glow_perf=1), and on window.__livePerf for tests.

export interface LivePerfSnapshot {
  /** Frames a second: the camera's, the tracker's, shown. */
  cameraFps: number
  trackFps: number
  shownFps: number
  /** ms: the tracker's turnaround (picture handed over → landmarks back). */
  trackMs: number
  /** ms: a frame's retouch (drawn → on screen). */
  retouchMs: number
  /** ms: how long before a frame the tracker last read the face drawn on
   *  it (0: that very frame; otherwise moved to the frame's moment). */
  faceLagMs: number
  /** ms: a frame's age when it's shown. */
  delayMs: number
  /** The camera's frame size, and the retouch's working size. */
  camera: string
  working: number
  /** ms of the retouch's own work: before it (drawing the frame, waiting
   *  its turn), then each stage — skin, shape, effect, filter. The rest of
   *  retouchMs is the page's other work in between. */
  waitMs: number
  stageMs: number[]
  tracker: string
}

const WINDOW_MS = 2000

class Rate {
  private times: number[] = []
  tick(t = performance.now()) {
    this.times.push(t)
    while (this.times.length && t - this.times[0] > WINDOW_MS) this.times.shift()
  }
  get fps() {
    if (this.times.length < 2) return 0
    return ((this.times.length - 1) * 1000) / (this.times[this.times.length - 1] - this.times[0])
  }
}

class Avg {
  private v = 0
  private n = 0
  add(x: number) {
    this.n = Math.min(this.n + 1, 30)
    this.v += (x - this.v) / this.n
  }
  get value() {
    return this.v
  }
}

export class LivePerf {
  readonly camera = new Rate()
  readonly track = new Rate()
  readonly shown = new Rate()
  readonly trackMs = new Avg()
  readonly retouchMs = new Avg()
  readonly faceLagMs = new Avg()
  readonly delayMs = new Avg()
  readonly waitMs = new Avg()
  private stageAvg: Avg[] = []
  cameraSize = ''

  stages(ms: number[], wait: number) {
    this.waitMs.add(wait)
    ms.forEach((m, i) => (this.stageAvg[i] ??= new Avg()).add(m))
  }
  working = 0
  tracker = ''

  snapshot(): LivePerfSnapshot {
    return {
      cameraFps: this.camera.fps,
      trackFps: this.track.fps,
      shownFps: this.shown.fps,
      trackMs: this.trackMs.value,
      retouchMs: this.retouchMs.value,
      faceLagMs: this.faceLagMs.value,
      delayMs: this.delayMs.value,
      camera: this.cameraSize,
      working: this.working,
      waitMs: this.waitMs.value,
      stageMs: this.stageAvg.map((a) => a.value),
      tracker: this.tracker,
    }
  }
}

export const perfWanted = () => {
  try {
    return new URLSearchParams(location.search).get('perf') === '1' || localStorage.getItem('glow_perf') === '1'
  } catch {
    return false
  }
}
