// Sound effects for the video editor. The library is synthesised here, on
// the device (Web Audio, rendered offline once each), so there are no
// recordings to license or download; any sound file of the user's own can
// be added as well. A placed sound is a clip on the timeline: what it is,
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

export const SOUND_GROUPS = ['Funny', 'Pop', 'Swoosh', 'Mood'] as const
export type SoundGroup = (typeof SOUND_GROUPS)[number]

export const SOUNDS: { id: string; label: string; group: SoundGroup; len: number; build: Build }[] = [
  // Funny
  { id: 'boing', label: 'Boing', group: 'Funny', len: 0.7, build: (c, o) => {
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
  { id: 'fail', label: 'Wah-wah', group: 'Funny', len: 1.9, build: (c, o) => {
    ;[392, 370, 349, 330].forEach((f, i) => tone(c, o, 'sawtooth', f, i === 3 ? f * 0.94 : f, i * 0.38, i === 3 ? 0.8 : 0.3, 0.18, 0.03))
  } },
  { id: 'slide', label: 'Slide whistle', group: 'Funny', len: 0.8, build: (c, o) => tone(c, o, 'sine', 500, 1600, 0, 0.7, 0.45, 0.05) },
  { id: 'drop', label: 'Fall', group: 'Funny', len: 1, build: (c, o) => tone(c, o, 'sine', 1400, 160, 0, 0.9, 0.45, 0.02) },
  { id: 'honk', label: 'Honk', group: 'Funny', len: 0.45, build: (c, o) => {
    tone(c, o, 'square', 330, 300, 0, 0.35, 0.25, 0.01)
    tone(c, o, 'square', 415, 380, 0, 0.35, 0.18, 0.01)
  } },
  { id: 'rimshot', label: 'Ba-dum-tss', group: 'Funny', len: 1.1, build: (c, o) => {
    tone(c, o, 'sine', 180, 60, 0, 0.18, 0.8, 0.002)
    tone(c, o, 'sine', 150, 50, 0.22, 0.2, 0.8, 0.002)
    noise(c, o, 0.45, 0.6, 'highpass', 7000, 9000, 0.35, 0.002)
  } },
  // Pop
  { id: 'pop', label: 'Pop', group: 'Pop', len: 0.15, build: (c, o) => tone(c, o, 'sine', 900, 300, 0, 0.1, 0.8, 0.001) },
  { id: 'ding', label: 'Ding', group: 'Pop', len: 1.4, build: (c, o) => {
    tone(c, o, 'sine', 1318, 1318, 0, 1.3, 0.5, 0.002)
    tone(c, o, 'sine', 2637, 2637, 0, 0.6, 0.15, 0.002)
  } },
  { id: 'coin', label: 'Coin', group: 'Pop', len: 0.5, build: (c, o) => {
    tone(c, o, 'square', 988, 988, 0, 0.07, 0.22, 0.001)
    tone(c, o, 'square', 1319, 1319, 0.08, 0.4, 0.22, 0.001)
  } },
  { id: 'click', label: 'Click', group: 'Pop', len: 0.08, build: (c, o) => noise(c, o, 0, 0.04, 'bandpass', 3000, 2500, 0.8, 0.001, 2) },
  { id: 'shutter', label: 'Camera', group: 'Pop', len: 0.35, build: (c, o) => {
    noise(c, o, 0, 0.05, 'bandpass', 2500, 2000, 0.8, 0.001, 1.5)
    noise(c, o, 0.12, 0.12, 'bandpass', 1800, 1200, 0.7, 0.001, 1.5)
  } },
  { id: 'bubble', label: 'Bubbles', group: 'Pop', len: 0.8, build: (c, o) => {
    ;[0, 0.12, 0.2, 0.33, 0.45, 0.55].forEach((t, i) => tone(c, o, 'sine', 500 + i * 90, 1100 + i * 120, t, 0.08, 0.4, 0.003))
  } },
  { id: 'notify', label: 'Notify', group: 'Pop', len: 0.6, build: (c, o) => {
    tone(c, o, 'sine', 880, 880, 0, 0.18, 0.4, 0.003)
    tone(c, o, 'sine', 1320, 1320, 0.14, 0.4, 0.4, 0.003)
  } },
  // Swoosh
  { id: 'whoosh', label: 'Whoosh', group: 'Swoosh', len: 0.7, build: (c, o) => noise(c, o, 0, 0.5, 'bandpass', 400, 3000, 0.7, 0.15, 1.2) },
  { id: 'swish', label: 'Swish', group: 'Swoosh', len: 0.4, build: (c, o) => noise(c, o, 0, 0.25, 'bandpass', 3000, 800, 0.7, 0.05, 1.5) },
  { id: 'rise', label: 'Riser', group: 'Swoosh', len: 1.8, build: (c, o) => {
    noise(c, o, 0, 0.2, 'bandpass', 300, 300, 0.01, 1.4, 2)
    noise(c, o, 0, 1.6, 'bandpass', 300, 5000, 0.5, 1.5, 2)
    tone(c, o, 'sawtooth', 110, 880, 0, 1.6, 0.08, 1.5)
  } },
  { id: 'laser', label: 'Zap', group: 'Swoosh', len: 0.35, build: (c, o) => tone(c, o, 'square', 1800, 200, 0, 0.3, 0.25, 0.002) },
  { id: 'boom', label: 'Boom', group: 'Swoosh', len: 1.4, build: (c, o) => {
    tone(c, o, 'sine', 120, 35, 0, 1.2, 1, 0.003)
    noise(c, o, 0, 0.8, 'lowpass', 1200, 80, 0.6, 0.003)
  } },
  // Mood
  { id: 'tada', label: 'Ta-da', group: 'Mood', len: 1.6, build: (c, o) => {
    chord(c, o, [523, 659], 0, 0.15)
    chord(c, o, [523, 659, 784, 1047], 0.18, 1.3)
  } },
  { id: 'sparkle', label: 'Sparkle', group: 'Mood', len: 1.4, build: (c, o) => {
    ;[1568, 2093, 2637, 3136, 2637, 3520].forEach((f, i) => tone(c, o, 'sine', f, f, i * 0.07, 0.7, 0.18, 0.002))
  } },
  { id: 'magic', label: 'Magic', group: 'Mood', len: 1.6, build: (c, o) => {
    for (let i = 0; i < 10; i++) tone(c, o, 'triangle', 600 * Math.pow(2, i / 6), 600 * Math.pow(2, i / 6), i * 0.06, 0.6, 0.12, 0.005)
  } },
  { id: 'heart', label: 'Heartbeat', group: 'Mood', len: 1.6, build: (c, o) => {
    ;[0, 0.25, 0.8, 1.05].forEach((t, i) => tone(c, o, 'sine', i % 2 ? 55 : 65, 40, t, 0.18, 0.9, 0.004))
  } },
  { id: 'tick', label: 'Tick-tock', group: 'Mood', len: 2, build: (c, o) => {
    for (let i = 0; i < 4; i++) noise(c, o, i * 0.5, 0.03, 'bandpass', i % 2 ? 1800 : 2600, i % 2 ? 1700 : 2500, 0.8, 0.001, 8)
  } },
  { id: 'sad', label: 'Sad', group: 'Mood', len: 2, build: (c, o) => {
    chord(c, o, [220, 262, 330], 0, 0.9, 'sine', 0.25)
    chord(c, o, [196, 233, 294], 0.9, 1, 'sine', 0.25)
  } },
  { id: 'alarm', label: 'Alarm', group: 'Mood', len: 1.2, build: (c, o) => {
    for (let i = 0; i < 4; i++) tone(c, o, 'square', i % 2 ? 660 : 880, i % 2 ? 660 : 880, i * 0.28, 0.24, 0.2, 0.005)
  } },
]

export const findSound = (id: string) => SOUNDS.find((s) => s.id === id)

const RATE = 48000
const made = new Map<string, Promise<AudioBuffer>>()

/** The sound, as audio (made once). */
export function soundBuffer(src: SoundSource): Promise<AudioBuffer> {
  if (src.type === 'lib') {
    const key = src.id
    let p = made.get(key)
    if (!p) {
      const s = findSound(src.id) ?? SOUNDS[0]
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
