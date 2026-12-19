import { DUCK, soundBuffer, type SoundClip } from './sounds'

// The editor's sound while it plays: the clip's own at its chosen volume
// (through Web Audio once it's anything but full: iPhones ignore a video's
// own volume setting), and each sound effect started at its time.

export class PreviewAudio {
  private ctx: AudioContext | null = null
  private gain: GainNode | null = null
  private routed = false
  private playing: AudioBufferSourceNode[] = []
  private run = 0

  private video: HTMLVideoElement
  constructor(video: HTMLVideoElement) {
    this.video = video
  }

  private context() {
    if (!this.ctx) this.ctx = new AudioContext()
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  /** The clip's own sound: 0 (muted) .. 2. Call from a tap (an iPhone
   *  only starts sound then). */
  setVolume(v: number) {
    if (!this.routed && Math.abs(v - 1) < 1e-3) return
    const ctx = this.context()
    if (!this.routed) {
      this.routed = true
      this.gain = ctx.createGain()
      ctx.createMediaElementSource(this.video).connect(this.gain).connect(ctx.destination)
    }
    this.gain!.gain.value = v
  }

  /** Playback started at `t` (source seconds): the sounds from there on.
   *  `outAt`: a source time's time in the output (sounds run in the
   *  output's time: parts cut out, faster, slower or still change when
   *  each one comes). */
  async start(sounds: SoundClip[], t: number, outAt: (s: number) => number = (s) => s) {
    this.stop()
    if (!sounds.length) return
    const run = ++this.run
    const ctx = this.context()
    const now = ctx.currentTime
    const base = outAt(t)
    for (const c of sounds) {
      let buf: AudioBuffer
      try {
        buf = await soundBuffer(c.src)
      } catch {
        continue
      }
      if (run !== this.run) return
      const at = outAt(c.start) - base
      const off = c.offset ?? 0
      const len = Math.min(c.length, buf.duration - off)
      if (at + len <= 0) continue
      const s = ctx.createBufferSource()
      s.buffer = buf
      const g = ctx.createGain()
      // (music dips while someone talks: its own gain, under the fades)
      const dip = ctx.createGain()
      s.connect(dip).connect(g).connect(ctx.destination)
      const late = ctx.currentTime - now
      // (how far into it playback starts, and when, on the context's clock)
      const into = Math.max(0, late - at)
      const when = ctx.currentTime + Math.max(0, at - late)
      for (const [a, b] of c.duck ?? []) {
        if (b + DUCK.ramp <= into) continue
        const at0 = when + Math.max(0, a - DUCK.ramp - into)
        dip.gain.setValueAtTime(a - into > 0 ? 1 : DUCK.level, at0)
        if (a > into) dip.gain.linearRampToValueAtTime(DUCK.level, when + (a - into))
        dip.gain.setValueAtTime(DUCK.level, when + Math.max(0, b - into))
        dip.gain.linearRampToValueAtTime(1, when + (b + DUCK.ramp - into))
      }
      // Fades (background music).
      const f = c.fade ?? 0
      if (f > 0) {
        const env = (r: number) => c.volume * Math.max(0, Math.min(1, r / f, (len - r) / f))
        g.gain.setValueAtTime(env(into), when)
        if (into < f) g.gain.linearRampToValueAtTime(c.volume, when + (f - into))
        const fadeAt = len - f
        if (fadeAt > into) {
          g.gain.setValueAtTime(c.volume, when + (fadeAt - into))
          g.gain.linearRampToValueAtTime(0, when + (len - into))
        }
      } else g.gain.value = c.volume
      s.start(when, off + into, len - into)
      this.playing.push(s)
    }
  }

  stop() {
    this.run++
    for (const s of this.playing) {
      try {
        s.stop()
      } catch {
        // (already over)
      }
    }
    this.playing = []
  }

  dispose() {
    this.stop()
    void this.ctx?.close()
  }
}
