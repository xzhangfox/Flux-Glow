import { soundBuffer, type SoundClip } from './sounds'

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
   *  `skip`: source seconds skipped (cut out) before each time — they start
   *  that much sooner. */
  async start(sounds: SoundClip[], t: number, skip: (s: number) => number = () => 0) {
    this.stop()
    if (!sounds.length) return
    const run = ++this.run
    const ctx = this.context()
    const now = ctx.currentTime
    const base = skip(t)
    for (const c of sounds) {
      let buf: AudioBuffer
      try {
        buf = await soundBuffer(c.src)
      } catch {
        continue
      }
      if (run !== this.run) return
      const at = c.start - t - (skip(c.start) - base)
      if (at + buf.duration <= 0) continue
      const s = ctx.createBufferSource()
      s.buffer = buf
      const g = ctx.createGain()
      g.gain.value = c.volume
      s.connect(g).connect(ctx.destination)
      const late = ctx.currentTime - now
      if (at - late >= 0) s.start(ctx.currentTime + at - late)
      else s.start(ctx.currentTime, late - at)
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
