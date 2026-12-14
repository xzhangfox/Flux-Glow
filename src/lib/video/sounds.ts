// Sound effects for the video editor. Most of the library is recorded,
// professionally made sound design (SFX Kit by Wyzowl, CC0: public/sfx/,
// docs/ASSETS.md), loaded when first heard; the meme and 8-bit cues are
// synthesised here on the device (Web Audio, rendered offline once each).
// Any sound file of the user's own can be added as well. A placed sound is a clip on the timeline: what it is,
// when it starts (source seconds) and how loud.

export type SoundSource = { type: 'lib'; id: string } | { type: 'file'; blob: Blob; name: string }

export interface SoundClip {
  id: number
  src: SoundSource
  /** seconds, in the source video's own time */
  start: number
  /** its length, seconds (from the sound) */
  length: number
  /** 0..2 */
  volume: number
  /** Background music: where in the song it starts (seconds), and fades
   *  in and out (seconds) over `length`. */
  offset?: number
  fade?: number
}

/** Background music: a long sound, under the whole video. */
export interface Music extends SoundClip {
  /** Beat times in the song (seconds), found once it's added. */
  beats: number[]
  bpm: number
}

type Build = (c: OfflineAudioContext, out: AudioNode) => void

const env = (_c: BaseAudioContext, g: GainNode, t0: number, a: number, peak: number, d: number) => {
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(peak, t0 + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d)
}
function tone(c: OfflineAudioContext, out: AudioNode, type: OscillatorType, f0: number, f1: number, t0: number, len: number, peak = 0.6, a = 0.005) {
  const o = c.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, t0)
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + len)
  const g = c.createGain()
  env(c, g, t0, a, peak, len)
  o.connect(g).connect(out)
  o.start(t0)
  o.stop(t0 + a + len + 0.05)
}
function noise(c: OfflineAudioContext, out: AudioNode, t0: number, len: number, filter: BiquadFilterType, f0: number, f1: number, peak = 0.6, a = 0.01, q = 1) {
  const n = Math.ceil(c.sampleRate * (len + a + 0.1))
  const buf = c.createBuffer(1, n, c.sampleRate)
  const d = buf.getChannelData(0)
  let seed = 1234567
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    d[i] = (seed / 0x3fffffff - 1) * 0.9
  }
  const s = c.createBufferSource()
  s.buffer = buf
  const f = c.createBiquadFilter()
  f.type = filter
  f.Q.value = q
  f.frequency.setValueAtTime(f0, t0)
  f.frequency.exponentialRampToValueAtTime(f1, t0 + a + len)
  const g = c.createGain()
  env(c, g, t0, a, peak, len)
  s.connect(f).connect(g).connect(out)
  s.start(t0)
}
const chord = (c: OfflineAudioContext, out: AudioNode, notes: number[], t0: number, len: number, type: OscillatorType = 'triangle', peak = 0.35) => notes.forEach((f) => tone(c, out, type, f, f, t0, len, peak, 0.01))

/** A soft-clipping distortion (for horns, booms). */
function crunch(c: OfflineAudioContext, k: number): WaveShaperNode {
  const n = 1024
  const curve = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1
    curve[i] = Math.tanh(k * x) / Math.tanh(k)
  }
  const w = c.createWaveShaper()
  w.curve = curve
  w.oversample = '2x'
  return w
}

export const SOUND_GROUPS = ['Whoosh', 'Hit', 'Pop', 'Sparkle', 'Party', 'Fail', 'Life', 'Glitch', 'Meme', '8-bit'] as const
export type SoundGroup = (typeof SOUND_GROUPS)[number]

/** A library sound: recorded (a file in public/sfx/, `len` its length) or
 *  synthesised (`build`). */
interface LibSound { id: string; label: string; group: SoundGroup; len: number; build?: Build }

// Recorded sounds, in the order the panel shows them.
const RECORDED: LibSound[] = [
  { id: 'whoosh-fast-hard', label: 'Whoosh', group: 'Whoosh', len: 0.27 },
  { id: 'whoosh-medium-hard', label: 'Whoosh big', group: 'Whoosh', len: 0.57 },
  { id: 'whoosh-slow-medium', label: 'Slow whoosh', group: 'Whoosh', len: 1.02 },
  { id: 'swish-hard', label: 'Swish', group: 'Whoosh', len: 0.19 },
  { id: 'zip-in-hard', label: 'Zip in', group: 'Whoosh', len: 0.3 },
  { id: 'zip-out-hard', label: 'Zip out', group: 'Whoosh', len: 0.22 },
  { id: 'reverse-whoosh-medium-strong', label: 'Reverse', group: 'Whoosh', len: 0.86 },
  { id: 'reverse-whoosh-long-strong', label: 'Long reverse', group: 'Whoosh', len: 1.38 },
  { id: 'riser-2s-strong', label: 'Riser', group: 'Whoosh', len: 2.21 },
  { id: 'riser-4s-strong', label: 'Long riser', group: 'Whoosh', len: 4.21 },
  { id: 'faller-2s-strong', label: 'Drop down', group: 'Whoosh', len: 1.9 },
  { id: 'move-zoom-in', label: 'Zoom in', group: 'Whoosh', len: 0.59 },
  { id: 'move-zoom-out', label: 'Zoom out', group: 'Whoosh', len: 0.57 },
  { id: 'move-spin', label: 'Spin', group: 'Whoosh', len: 1.16 },
  { id: 'move-bounce', label: 'Bounce', group: 'Whoosh', len: 0.95 },
  { id: 'impact-deep-hard', label: 'Deep hit', group: 'Hit', len: 1.23 },
  { id: 'impact-heavy-hard', label: 'Heavy hit', group: 'Hit', len: 0.32 },
  { id: 'impact-medium-hard', label: 'Punch', group: 'Hit', len: 0.18 },
  { id: 'cinematic-drum-big', label: 'Drum hit', group: 'Hit', len: 2.2 },
  { id: 'cinematic-drum-massive', label: 'Epic drum', group: 'Hit', len: 3.35 },
  { id: 'cinematic-metal-big', label: 'Metal clang', group: 'Hit', len: 2.14 },
  { id: 'cinematic-slam-massive', label: 'Slam', group: 'Hit', len: 3.16 },
  { id: 'cinematic-thunder-big', label: 'Thunder', group: 'Hit', len: 3.83 },
  { id: 'bass-808-medium', label: '808', group: 'Hit', len: 1.49 },
  { id: 'bass-sub-drop-medium', label: 'Sub drop', group: 'Hit', len: 2.17 },
  { id: 'boom-drop-strong', label: 'Bass drop', group: 'Hit', len: 4.31 },
  { id: 'boom-hit-strong', label: 'Boom', group: 'Hit', len: 1.71 },
  { id: 'pop-large-bubble', label: 'Bubble pop', group: 'Pop', len: 0.23 },
  { id: 'pop-medium-in', label: 'Pop in', group: 'Pop', len: 0.08 },
  { id: 'pop-small-bubble', label: 'Blip', group: 'Pop', len: 0.1 },
  { id: 'appear-burst', label: 'Burst', group: 'Pop', len: 1.02 },
  { id: 'appear-poof', label: 'Poof', group: 'Pop', len: 0.64 },
  { id: 'appear-materialise', label: 'Appear', group: 'Pop', len: 1.23 },
  { id: 'appear-flip-quick', label: 'Flip', group: 'Pop', len: 0.2 },
  { id: 'transform-inflate', label: 'Inflate', group: 'Pop', len: 0.91 },
  { id: 'transform-deflate', label: 'Deflate', group: 'Pop', len: 0.91 },
  { id: 'transform-stretch', label: 'Stretch', group: 'Pop', len: 0.62 },
  { id: 'transform-morph', label: 'Morph', group: 'Pop', len: 0.82 },
  { id: 'click-snap-firm', label: 'Snap', group: 'Pop', len: 0.14 },
  { id: 'click-clap-firm', label: 'Clap', group: 'Pop', len: 0.17 },
  { id: 'shimmer-long-sparkle', label: 'Sparkle', group: 'Sparkle', len: 1.87 },
  { id: 'shimmer-medium-bright', label: 'Shimmer', group: 'Sparkle', len: 1.13 },
  { id: 'shimmer-short-sparkle', label: 'Twinkle', group: 'Sparkle', len: 0.55 },
  { id: 'notification-success-sparkle', label: 'Magic', group: 'Sparkle', len: 0.65 },
  { id: 'notification-success-chime', label: 'Chime', group: 'Sparkle', len: 0.98 },
  { id: 'notification-success-ding-ding', label: 'Ding ding', group: 'Sparkle', len: 1.01 },
  { id: 'notification-success-fanfare', label: 'Fanfare', group: 'Sparkle', len: 0.54 },
  { id: 'tone-ding-high', label: 'Ding', group: 'Sparkle', len: 0.83 },
  { id: 'sting-playful-short', label: 'Playful', group: 'Sparkle', len: 1.26 },
  { id: 'sting-bright-short', label: 'Bright sting', group: 'Sparkle', len: 1.55 },
  { id: 'sting-bold-short', label: 'Bold sting', group: 'Sparkle', len: 1.73 },
  { id: 'celebration-applause-big', label: 'Applause', group: 'Party', len: 4.6 },
  { id: 'celebration-applause-small', label: 'Clapping', group: 'Party', len: 2.96 },
  { id: 'celebration-confetti', label: 'Confetti', group: 'Party', len: 2.07 },
  { id: 'celebration-fireworks', label: 'Fireworks', group: 'Party', len: 3.35 },
  { id: 'celebration-popper', label: 'Party popper', group: 'Party', len: 0.97 },
  { id: 'money-register', label: 'Cha-ching', group: 'Party', len: 0.93 },
  { id: 'money-coins-pour', label: 'Coins', group: 'Party', len: 1.15 },
  { id: 'money-coin-drop', label: 'Coin', group: 'Party', len: 0.7 },
  { id: 'money-notes', label: 'Cash', group: 'Party', len: 0.83 },
  { id: 'notification-failure-fall', label: 'Fail', group: 'Fail', len: 1.34 },
  { id: 'notification-failure-wobble', label: 'Wobble', group: 'Fail', len: 0.56 },
  { id: 'notification-failure-deflate', label: 'Womp', group: 'Fail', len: 0.56 },
  { id: 'notification-failure-thud', label: 'Thud', group: 'Fail', len: 1.0 },
  { id: 'notification-failure-knock', label: 'Knock', group: 'Fail', len: 0.34 },
  { id: 'notification-error-clear', label: 'Error', group: 'Fail', len: 0.93 },
  { id: 'digital-denied', label: 'Denied', group: 'Fail', len: 0.37 },
  { id: 'faller-1s-strong', label: 'Fall', group: 'Fail', len: 0.9 },
  { id: 'phone-ring-modern', label: 'Ringtone', group: 'Life', len: 2.1 },
  { id: 'phone-vibrate-table', label: 'Buzz', group: 'Life', len: 1.14 },
  { id: 'notification-message-in-clear', label: 'Message', group: 'Life', len: 0.63 },
  { id: 'notification-message-out-clear', label: 'Sent', group: 'Life', len: 0.59 },
  { id: 'keyboard-typing-quick-medium', label: 'Typing', group: 'Life', len: 1.68 },
  { id: 'mechanical-shutter-heavy', label: 'Camera', group: 'Life', len: 0.2 },
  { id: 'props-doorbell', label: 'Doorbell', group: 'Life', len: 1.73 },
  { id: 'props-shop-bell', label: 'Shop bell', group: 'Life', len: 1.44 },
  { id: 'props-page-turn', label: 'Page turn', group: 'Life', len: 0.56 },
  { id: 'props-splash', label: 'Splash', group: 'Life', len: 0.69 },
  { id: 'props-box-open', label: 'Unbox', group: 'Life', len: 0.71 },
  { id: 'props-scissors', label: 'Snip', group: 'Life', len: 0.21 },
  { id: 'time-clock-fast', label: 'Tick-tock', group: 'Life', len: 2.55 },
  { id: 'time-countdown', label: 'Countdown', group: 'Life', len: 3.62 },
  { id: 'time-alarm', label: 'Alarm', group: 'Life', len: 2.33 },
  { id: 'writing-marker-write', label: 'Marker', group: 'Life', len: 1.36 },
  { id: 'writing-scribble', label: 'Scribble', group: 'Life', len: 1.02 },
  { id: 'digital-glitch-clear', label: 'Glitch', group: 'Glitch', len: 0.26 },
  { id: 'digital-corrupt', label: 'Corrupt', group: 'Glitch', len: 0.67 },
  { id: 'digital-scramble', label: 'Scramble', group: 'Glitch', len: 0.97 },
  { id: 'digital-hacker', label: 'Hacker', group: 'Glitch', len: 1.59 },
  { id: 'digital-power-up', label: 'Power up', group: 'Glitch', len: 1.15 },
  { id: 'digital-power-down', label: 'Power down', group: 'Glitch', len: 0.9 },
  { id: 'digital-static', label: 'Static', group: 'Glitch', len: 0.67 },
  { id: 'digital-scan-clear', label: 'Scan', group: 'Glitch', len: 0.86 },
  { id: 'data-countup-medium', label: 'Count up', group: 'Glitch', len: 1.24 },
]

// Synthesised. Sounds without a group shown in the panel ('' below) were the
// first library; they stay so videos saved with them still play.
const SYNTH: (Omit<LibSound, 'group'> & { group: SoundGroup | '' })[] = [
  // Funny
  { id: 'boing', label: 'Boing', group: 'Meme', len: 0.7, build: (c, o) => {
    const osc = c.createOscillator()
    osc.type = 'sine'
    const lfo = c.createOscillator()
    lfo.frequency.value = 18
    const lg = c.createGain()
    lg.gain.setValueAtTime(60, 0)
    lg.gain.exponentialRampToValueAtTime(1, 0.6)
    lfo.connect(lg).connect(osc.frequency)
    osc.frequency.setValueAtTime(180, 0)
    osc.frequency.exponentialRampToValueAtTime(320, 0.6)
    const g = c.createGain()
    env(c, g, 0, 0.005, 0.7, 0.6)
    osc.connect(g).connect(o)
    osc.start(0)
    lfo.start(0)
    osc.stop(0.7)
    lfo.stop(0.7)
  } },
  { id: 'fail', label: 'Wah-wah', group: 'Meme', len: 1.9, build: (c, o) => {
    ;[392, 370, 349, 330].forEach((f, i) => tone(c, o, 'sawtooth', f, i === 3 ? f * 0.94 : f, i * 0.38, i === 3 ? 0.8 : 0.3, 0.18, 0.03))
  } },
  { id: 'slide', label: 'Slide whistle', group: 'Meme', len: 0.8, build: (c, o) => tone(c, o, 'sine', 500, 1600, 0, 0.7, 0.45, 0.05) },
  { id: 'drop', label: 'Fall', group: 'Meme', len: 1, build: (c, o) => tone(c, o, 'sine', 1400, 160, 0, 0.9, 0.45, 0.02) },
  { id: 'honk', label: 'Honk', group: 'Meme', len: 0.45, build: (c, o) => {
    tone(c, o, 'square', 330, 300, 0, 0.35, 0.25, 0.01)
    tone(c, o, 'square', 415, 380, 0, 0.35, 0.18, 0.01)
  } },
  { id: 'rimshot', label: 'Ba-dum-tss', group: 'Meme', len: 1.1, build: (c, o) => {
    tone(c, o, 'sine', 180, 60, 0, 0.18, 0.8, 0.002)
    tone(c, o, 'sine', 150, 50, 0.22, 0.2, 0.8, 0.002)
    noise(c, o, 0.45, 0.6, 'highpass', 7000, 9000, 0.35, 0.002)
  } },
  // Meme: the stock reactions of short videos and streams, made from scratch
  { id: 'airhorn', label: 'Air horn', group: 'Meme', len: 1.5, build: (c, o) => {
    ;[0, 0.22, 0.44].forEach((t, i) => {
      const len = i === 2 ? 0.9 : 0.16
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 1300
      bp.Q.value = 0.7
      const sh = crunch(c, 3)
      bp.connect(sh).connect(o)
      ;[466, 470, 932, 937, 1398].forEach((f, k) => tone(c, bp, 'sawtooth', f, f * (i === 2 ? 0.97 : 1), t, len, k < 2 ? 0.35 : 0.18, 0.01))
    })
  } },
  { id: 'scratch', label: 'Record scratch', group: 'Meme', len: 0.7, build: (c, o) => {
    noise(c, o, 0, 0.18, 'bandpass', 600, 3200, 0.8, 0.005, 3)
    noise(c, o, 0.2, 0.3, 'bandpass', 3400, 400, 0.8, 0.005, 3)
    tone(c, o, 'sawtooth', 120, 500, 0, 0.18, 0.15, 0.005)
    tone(c, o, 'sawtooth', 520, 90, 0.2, 0.32, 0.15, 0.005)
  } },
  { id: 'crickets', label: 'Crickets', group: 'Meme', len: 2.4, build: (c, o) => {
    for (let n = 0; n < 4; n++) for (let k = 0; k < 5; k++) tone(c, o, 'sine', 4600, 4500, n * 0.6 + k * 0.035, 0.02, 0.35, 0.004)
  } },
  { id: 'applause', label: 'Applause', group: 'Meme', len: 2.8, build: (c, o) => {
    let seed = 99
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 140; i++) {
      const t = rnd() * 2.2
      const fade = t > 1.6 ? 1 - (t - 1.6) / 0.7 : Math.min(1, t * 3 + 0.2)
      noise(c, o, t, 0.03 + rnd() * 0.03, 'bandpass', 1200 + rnd() * 1800, 1000 + rnd() * 1200, 0.6 * Math.max(0.1, fade), 0.002, 1.2)
    }
  } },
  { id: 'dundun', label: 'Dun dun dunnn', group: 'Meme', len: 2.6, build: (c, o) => {
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1400
    lp.connect(o)
    ;[[0, 0.3, [147, 220, 294]], [0.42, 0.3, [131, 196, 262]], [0.84, 1.6, [139, 208, 277]]].forEach(([t, len, notes]) =>
      (notes as number[]).forEach((f) => tone(c, lp, 'sawtooth', f, f, t as number, len as number, 0.2, 0.02)))
    tone(c, o, 'sine', 70, 40, 0.84, 1.4, 0.6, 0.01)
  } },
  { id: 'deepboom', label: 'Deep boom', group: 'Meme', len: 2.2, build: (c, o) => {
    const sh = crunch(c, 6)
    const g = c.createGain()
    g.gain.value = 0.7
    sh.connect(g).connect(o)
    tone(c, sh, 'sine', 90, 38, 0, 2, 0.5, 0.002)
    tone(c, o, 'sine', 180, 60, 0, 0.25, 0.3, 0.001)
    noise(c, o, 0, 0.06, 'lowpass', 3000, 400, 0.3, 0.001)
  } },
  { id: 'kaching', label: 'Ka-ching', group: 'Meme', len: 1.3, build: (c, o) => {
    noise(c, o, 0, 0.08, 'highpass', 4000, 6000, 0.5, 0.001)
    noise(c, o, 0.1, 0.12, 'bandpass', 3000, 2500, 0.4, 0.001, 4)
    ;[2093, 2637, 3136].forEach((f) => tone(c, o, 'sine', f, f, 0.18, 1, 0.18, 0.002))
    tone(c, o, 'triangle', 4186, 4186, 0.18, 0.8, 0.08, 0.002)
  } },
  { id: 'drumroll', label: 'Drumroll', group: 'Meme', len: 2.6, build: (c, o) => {
    for (let i = 0; i < 40; i++) noise(c, o, i * 0.045, 0.05, 'bandpass', 1800, 1200, 0.2 + i * 0.006, 0.002, 1.5)
    tone(c, o, 'sine', 160, 60, 1.82, 0.3, 0.6, 0.002)
    noise(c, o, 1.82, 0.8, 'highpass', 5000, 7000, 0.3, 0.002)
  } },
  { id: 'correct', label: 'Correct', group: 'Meme', len: 1, build: (c, o) => {
    tone(c, o, 'triangle', 1047, 1047, 0, 0.18, 0.4, 0.003)
    tone(c, o, 'triangle', 1568, 1568, 0.15, 0.7, 0.4, 0.003)
  } },
  { id: 'wrong', label: 'Wrong', group: 'Meme', len: 0.9, build: (c, o) => {
    tone(c, o, 'square', 155, 150, 0, 0.32, 0.25, 0.005)
    tone(c, o, 'square', 150, 140, 0.38, 0.45, 0.25, 0.005)
  } },
  { id: 'bonk', label: 'Bonk', group: 'Meme', len: 0.45, build: (c, o) => {
    tone(c, o, 'triangle', 520, 300, 0, 0.12, 0.7, 0.001)
    tone(c, o, 'sine', 1220, 900, 0, 0.3, 0.25, 0.001)
    noise(c, o, 0, 0.03, 'bandpass', 2000, 1500, 0.6, 0.001, 3)
  } },
  { id: 'squeak', label: 'Squeak', group: 'Meme', len: 0.4, build: (c, o) => tone(c, o, 'triangle', 1400, 2400, 0, 0.28, 0.35, 0.02) },
  // Game: 8-bit style
  { id: 'levelup', label: 'Level up', group: '8-bit', len: 1, build: (c, o) => {
    ;[523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(c, o, 'square', f, f, i * 0.07, i === 5 ? 0.5 : 0.08, 0.16, 0.002))
  } },
  { id: 'powerup', label: 'Power-up', group: '8-bit', len: 0.9, build: (c, o) => {
    for (let i = 0; i < 12; i++) tone(c, o, 'square', 300 * Math.pow(2, i / 8), 340 * Math.pow(2, i / 8), i * 0.06, 0.06, 0.15, 0.002)
  } },
  { id: 'jump', label: 'Jump', group: '8-bit', len: 0.3, build: (c, o) => tone(c, o, 'square', 280, 760, 0, 0.22, 0.2, 0.002) },
  { id: 'select', label: 'Select', group: '8-bit', len: 0.2, build: (c, o) => {
    tone(c, o, 'square', 1320, 1320, 0, 0.05, 0.18, 0.001)
    tone(c, o, 'square', 1760, 1760, 0.06, 0.08, 0.18, 0.001)
  } },
  { id: 'gameover', label: 'Game over', group: '8-bit', len: 1.8, build: (c, o) => {
    ;[784, 659, 523, 392].forEach((f, i) => tone(c, o, 'square', f, f, i * 0.28, i === 3 ? 0.9 : 0.24, 0.17, 0.004))
    tone(c, o, 'triangle', 98, 70, 0.84, 0.9, 0.35, 0.01)
  } },
  { id: 'bitboom', label: '8-bit boom', group: '8-bit', len: 0.9, build: (c, o) => {
    const sh = crunch(c, 12)
    sh.connect(o)
    noise(c, sh, 0, 0.8, 'lowpass', 2400, 120, 0.7, 0.001)
  } },
  // Hit: transitions and impacts
  { id: 'punch', label: 'Punch', group: '', len: 0.5, build: (c, o) => {
    tone(c, o, 'sine', 150, 45, 0, 0.3, 0.7, 0.001)
    noise(c, o, 0, 0.12, 'lowpass', 4000, 500, 0.45, 0.001)
  } },
  { id: 'whip', label: 'Whip', group: '', len: 0.4, build: (c, o) => {
    noise(c, o, 0, 0.12, 'bandpass', 800, 5000, 0.4, 0.08, 1.5)
    noise(c, o, 0.2, 0.06, 'highpass', 3000, 6000, 0.9, 0.001)
  } },
  { id: 'impact', label: 'Impact', group: '', len: 2.5, build: (c, o) => {
    tone(c, o, 'sine', 70, 32, 0, 2.3, 0.7, 0.002)
    noise(c, o, 0, 1.6, 'lowpass', 5000, 100, 0.4, 0.002)
    chord(c, o, [55, 82, 110], 0, 1.8, 'sawtooth', 0.1)
  } },
  { id: 'trailer', label: 'Trailer hit', group: '', len: 2.8, build: (c, o) => {
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(3000, 0)
    lp.frequency.exponentialRampToValueAtTime(200, 2.6)
    lp.connect(o)
    ;[55, 65.4, 82.4, 110, 111].forEach((f) => tone(c, lp, 'sawtooth', f, f, 0, 2.6, 0.22, 0.01))
    tone(c, o, 'sine', 60, 30, 0, 1.5, 0.6, 0.002)
  } },
  { id: 'reverse', label: 'Reverse swell', group: '', len: 1.3, build: (c, o) => {
    const n = Math.ceil(c.sampleRate * 1.2)
    const buf = c.createBuffer(1, n, c.sampleRate)
    const d = buf.getChannelData(0)
    let seed = 4242
    for (let i = 0; i < n; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      d[i] = (seed / 0x3fffffff - 1) * Math.pow(i / n, 3)
    }
    const s = c.createBufferSource()
    s.buffer = buf
    const f = c.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.setValueAtTime(500, 0)
    f.frequency.exponentialRampToValueAtTime(4000, 1.2)
    s.connect(f).connect(o)
    s.start(0)
    tone(c, o, 'sine', 200, 900, 0.4, 0.8, 0.12, 0.7)
  } },
  { id: 'glitch', label: 'Glitch', group: '', len: 0.6, build: (c, o) => {
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 12; i++) {
      const t = i * 0.045
      if (rnd() < 0.5) tone(c, o, 'square', 200 + rnd() * 2000, 200 + rnd() * 2000, t, 0.03, 0.18, 0.001)
      else noise(c, o, t, 0.03, 'highpass', 2000, 4000, 0.4, 0.001)
    }
  } },
  { id: 'typing', label: 'Typing', group: '', len: 1.6, build: (c, o) => {
    ;[0, 0.11, 0.19, 0.33, 0.41, 0.55, 0.62, 0.78, 0.86, 1].forEach((t) => noise(c, o, t, 0.02, 'bandpass', 3500, 3000, 0.7, 0.001, 3))
    tone(c, o, 'sine', 2637, 2637, 1.15, 0.4, 0.25, 0.002)
  } },
  { id: 'flash', label: 'Flash', group: '', len: 1.1, build: (c, o) => {
    tone(c, o, 'sine', 2000, 9000, 0, 0.7, 0.05, 0.6)
    noise(c, o, 0.75, 0.25, 'highpass', 3000, 2000, 0.8, 0.001)
  } },
  // Pop
  { id: 'pop', label: 'Pop', group: '', len: 0.15, build: (c, o) => tone(c, o, 'sine', 900, 300, 0, 0.1, 0.8, 0.001) },
  { id: 'ding', label: 'Ding', group: '', len: 1.4, build: (c, o) => {
    tone(c, o, 'sine', 1318, 1318, 0, 1.3, 0.5, 0.002)
    tone(c, o, 'sine', 2637, 2637, 0, 0.6, 0.15, 0.002)
  } },
  { id: 'coin', label: 'Coin', group: '', len: 0.5, build: (c, o) => {
    tone(c, o, 'square', 988, 988, 0, 0.07, 0.22, 0.001)
    tone(c, o, 'square', 1319, 1319, 0.08, 0.4, 0.22, 0.001)
  } },
  { id: 'click', label: 'Click', group: '', len: 0.08, build: (c, o) => noise(c, o, 0, 0.04, 'bandpass', 3000, 2500, 0.8, 0.001, 2) },
  { id: 'shutter', label: 'Camera', group: '', len: 0.35, build: (c, o) => {
    noise(c, o, 0, 0.05, 'bandpass', 2500, 2000, 0.8, 0.001, 1.5)
    noise(c, o, 0.12, 0.12, 'bandpass', 1800, 1200, 0.7, 0.001, 1.5)
  } },
  { id: 'bubble', label: 'Bubbles', group: '', len: 0.8, build: (c, o) => {
    ;[0, 0.12, 0.2, 0.33, 0.45, 0.55].forEach((t, i) => tone(c, o, 'sine', 500 + i * 90, 1100 + i * 120, t, 0.08, 0.4, 0.003))
  } },
  { id: 'notify', label: 'Notify', group: '', len: 0.6, build: (c, o) => {
    tone(c, o, 'sine', 880, 880, 0, 0.18, 0.4, 0.003)
    tone(c, o, 'sine', 1320, 1320, 0.14, 0.4, 0.4, 0.003)
  } },
  // Swoosh
  { id: 'whoosh', label: 'Whoosh', group: '', len: 0.7, build: (c, o) => noise(c, o, 0, 0.5, 'bandpass', 400, 3000, 0.7, 0.15, 1.2) },
  { id: 'swish', label: 'Swish', group: '', len: 0.4, build: (c, o) => noise(c, o, 0, 0.25, 'bandpass', 3000, 800, 0.7, 0.05, 1.5) },
  { id: 'rise', label: 'Riser', group: '', len: 1.8, build: (c, o) => {
    noise(c, o, 0, 0.2, 'bandpass', 300, 300, 0.01, 1.4, 2)
    noise(c, o, 0, 1.6, 'bandpass', 300, 5000, 0.5, 1.5, 2)
    tone(c, o, 'sawtooth', 110, 880, 0, 1.6, 0.08, 1.5)
  } },
  { id: 'laser', label: 'Zap', group: '', len: 0.35, build: (c, o) => tone(c, o, 'square', 1800, 200, 0, 0.3, 0.25, 0.002) },
  { id: 'boom', label: 'Boom', group: '', len: 1.4, build: (c, o) => {
    tone(c, o, 'sine', 120, 35, 0, 1.2, 1, 0.003)
    noise(c, o, 0, 0.8, 'lowpass', 1200, 80, 0.6, 0.003)
  } },
  // Mood
  { id: 'tada', label: 'Ta-da', group: '', len: 1.6, build: (c, o) => {
    chord(c, o, [523, 659], 0, 0.15)
    chord(c, o, [523, 659, 784, 1047], 0.18, 1.3)
  } },
  { id: 'sparkle', label: 'Sparkle', group: '', len: 1.4, build: (c, o) => {
    ;[1568, 2093, 2637, 3136, 2637, 3520].forEach((f, i) => tone(c, o, 'sine', f, f, i * 0.07, 0.7, 0.18, 0.002))
  } },
  { id: 'magic', label: 'Magic', group: '', len: 1.6, build: (c, o) => {
    for (let i = 0; i < 10; i++) tone(c, o, 'triangle', 600 * Math.pow(2, i / 6), 600 * Math.pow(2, i / 6), i * 0.06, 0.6, 0.12, 0.005)
  } },
  { id: 'heart', label: 'Heartbeat', group: '', len: 1.6, build: (c, o) => {
    ;[0, 0.25, 0.8, 1.05].forEach((t, i) => tone(c, o, 'sine', i % 2 ? 55 : 65, 40, t, 0.18, 0.9, 0.004))
  } },
  { id: 'tick', label: 'Tick-tock', group: '', len: 2, build: (c, o) => {
    for (let i = 0; i < 4; i++) noise(c, o, i * 0.5, 0.03, 'bandpass', i % 2 ? 1800 : 2600, i % 2 ? 1700 : 2500, 0.8, 0.001, 8)
  } },
  { id: 'sad', label: 'Sad', group: '', len: 2, build: (c, o) => {
    chord(c, o, [220, 262, 330], 0, 0.9, 'sine', 0.25)
    chord(c, o, [196, 233, 294], 0.9, 1, 'sine', 0.25)
  } },
  { id: 'alarm', label: 'Alarm', group: '', len: 1.2, build: (c, o) => {
    for (let i = 0; i < 4; i++) tone(c, o, 'square', i % 2 ? 660 : 880, i % 2 ? 660 : 880, i * 0.28, 0.24, 0.2, 0.005)
  } },
]

/** The sounds the panel offers, by group. */
export const SOUNDS: LibSound[] = [...RECORDED, ...(SYNTH.filter((s) => s.group) as LibSound[])]
const ALL = [...RECORDED, ...SYNTH]
export const findSound = (id: string) => ALL.find((s) => s.id === id)

const RATE = 48000
const made = new Map<string, Promise<AudioBuffer>>()

/** The sound, as audio (made once). */
export function soundBuffer(src: SoundSource): Promise<AudioBuffer> {
  if (src.type === 'lib') {
    const key = src.id
    let p = made.get(key)
    if (!p) {
      const s = findSound(src.id) ?? SOUNDS[0]
      if (!s.build) {
        p = fetch(`/sfx/${s.id}.m4a`).then((r) => r.arrayBuffer()).then((a) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(a))
        // A failed load (offline) can be tried again next time.
        p.catch(() => made.delete(key))
        made.set(key, p)
        return p
      }
      const c = new OfflineAudioContext(1, Math.ceil(RATE * s.len), RATE)
      const master = c.createGain()
      master.gain.value = 0.9
      master.connect(c.destination)
      s.build(c, master)
      p = c.startRendering()
      made.set(key, p)
    }
    return p
  }
  return fileBuffer(src.blob)
}

const files = new WeakMap<Blob, Promise<AudioBuffer>>()
function fileBuffer(blob: Blob): Promise<AudioBuffer> {
  let p = files.get(blob)
  if (!p) {
    p = blob.arrayBuffer().then((a) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(a))
    files.set(blob, p)
  }
  return p
}

export const soundLabel = (src: SoundSource) => (src.type === 'lib' ? (findSound(src.id)?.label ?? 'Sound') : src.name.replace(/\.[^.]+$/, ''))

/** A short preview of a library sound (a tap in the panel). */
let previewCtx: AudioContext | null = null
export async function playSound(src: SoundSource, volume = 1) {
  previewCtx ??= new AudioContext()
  if (previewCtx.state === 'suspended') await previewCtx.resume()
  const buf = await soundBuffer(src)
  const s = previewCtx.createBufferSource()
  s.buffer = buf
  const g = previewCtx.createGain()
  g.gain.value = volume
  s.connect(g).connect(previewCtx.destination)
  s.start()
}

let nextId = 1
export const newSoundId = () => nextId++
export const reserveSoundIds = (ids: number[]) => void (nextId = Math.max(nextId, ...ids.map((i) => i + 1)))
