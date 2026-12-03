type EyeClosure = { r: number; l: number }

const smooth = (x: number) => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}

/** One short, shared eyelid pulse per bilateral eye closure. Time is in
 *  seconds on the camera/video timeline, independent of render quality. */
export class SynchronizedBlink {
  private previous: number | null = null
  private started = -Infinity
  private nextAllowed = -Infinity
  private armed = false
  private base: EyeClosure = { r: 0.15, l: 0.15 }

  reset() {
    this.previous = null
    this.started = this.nextAllowed = -Infinity
    this.armed = false
    this.base = { r: 0.15, l: 0.15 }
  }

  update(raw: EyeClosure, t: number): number {
    if (![raw.r, raw.l, t].every(Number.isFinite)) {
      this.reset()
      return 0
    }
    const dt = this.previous === null ? Infinity : t - this.previous
    // Photos start open. Seeking, switching sources or losing tracking
    // must not resume an old blink or turn a closed first frame into one.
    if (dt < 0 || dt > 0.35) {
      this.reset()
      this.previous = t
      this.armed = Math.max(raw.r, raw.l) < 0.35
      return 0
    }
    this.previous = t
    if (dt > 0) {
      const out: EyeClosure = { r: 0, l: 0 }
      for (const k of ['r', 'l'] as const) {
        const v = Math.min(1, Math.max(0, raw[k]))
        // Calibrate resting eyes without learning a held closure as open.
        if (v < this.base[k]) this.base[k] = v
        else if (v < 0.5) this.base[k] += (v - this.base[k]) * (1 - Math.exp(-0.12 * dt))
        out[k] = smooth((v - Math.min(this.base[k], 0.35) - 0.12) / 0.3)
      }
      // Hysteresis: both eyes must reopen before another blink. A wink
      // or a noisy score from just one eye leaves both avatar eyes open.
      if (Math.max(out.r, out.l) < 0.25) this.armed = true
      if (this.armed && Math.min(out.r, out.l) > 0.65 && t >= this.nextAllowed) {
        this.started = t
        this.nextAllowed = t + 0.45
        this.armed = false
      }
    }
    const age = t - this.started
    // 60 ms close, 25 ms shut, 120 ms open: never follow a held closure.
    if (age < 0.06) return smooth(age / 0.06)
    if (age < 0.085) return 1
    if (age < 0.205) return 1 - smooth((age - 0.085) / 0.12)
    return 0
  }
}
