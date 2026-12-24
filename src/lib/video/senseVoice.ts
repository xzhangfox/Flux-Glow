// SenseVoice (FunAudioLLM's SenseVoice Small, as exported by sherpa-onnx):
// speech to text in Mandarin, English, Japanese, Korean and Cantonese,
// telling the language itself, with punctuation, plus the speaker's mood
// and sounds like laughter. These are the pieces around the model, kept
// free of the browser so a test can check them: the sound as the model
// reads it (Kaldi filterbank → stacked frames → normalised) and its
// answer as text with times.

const SR = 16000
const LEN = 400 // 25 ms
const SHIFT = 160 // 10 ms
const NFFT = 512
const BINS = 80
/** frames stacked into one model step, and how far a step moves */
const LFR_M = 7
const LFR_N = 6
/** seconds per model step */
export const STEP = (LFR_N * SHIFT) / SR

/** The model's language codes. */
export const LANG_ID: Record<string, number> = { auto: 0, zh: 3, en: 4, yue: 7, ja: 11, ko: 12 }
/** "with inverse text normalisation" (numbers as digits, punctuation) */
export const WITH_ITN = 14

const banks = new Map<number, { lo: number; hi: number; w: Float32Array }[]>()
const melOf = (f: number) => 1127 * Math.log(1 + f / 700)
function melBank(top: number) {
  const had = banks.get(top)
  if (had) return had
  const lo = melOf(20)
  const hi = melOf(top)
  const d = (hi - lo) / (BINS + 1)
  const bank: { lo: number; hi: number; w: Float32Array }[] = []
  banks.set(top, bank)
  for (let b = 0; b < BINS; b++) {
    const l = lo + b * d
    const c = l + d
    const r = c + d
    const w = new Float32Array(NFFT / 2)
    let first = NFFT / 2
    let last = 0
    for (let i = 0; i < NFFT / 2; i++) {
      const m = melOf((i * SR) / NFFT)
      if (m > l && m < r) {
        w[i] = m <= c ? (m - l) / d : (r - m) / d
        first = Math.min(first, i)
        last = i + 1
      }
    }
    bank.push({ lo: first, hi: last, w })
  }
  return bank
}

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len
    for (let i = 0; i < n; i += len)
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(a * k)
        const wi = Math.sin(a * k)
        const xr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi
        const xi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr
        re[i + k + len / 2] = re[i + k] - xr
        im[i + k + len / 2] = im[i + k] - xi
        re[i + k] += xr
        im[i + k] += xi
      }
  }
}

const hamming = Float64Array.from({ length: LEN }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (LEN - 1)))
const povey = Float64Array.from({ length: LEN }, (_, i) => Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (LEN - 1)), 0.85))

/** Kaldi's options that differ between the models: SenseVoice's (the
 *  default) and the speaker model's (`VOICE_FBANK`). */
export interface FbankOpts {
  window: 'hamming' | 'povey'
  /** frames only where they fit (else centred every 10 ms, edges mirrored) */
  snip: boolean
  /** the top mel edge (Hz) */
  high: number
}
const SENSEVOICE_FBANK: FbankOpts = { window: 'hamming', snip: true, high: SR / 2 }
export const VOICE_FBANK: FbankOpts = { window: 'povey', snip: false, high: SR / 2 - 400 }

/** Kaldi's log mel filterbank (80 bins, no dither) of `audio` (16 kHz,
 *  -1..1): frames × 80. */
export function fbank(audio: Float32Array, o: FbankOpts = SENSEVOICE_FBANK): Float32Array {
  const n = audio.length
  const T = o.snip ? (n < LEN ? 0 : 1 + Math.floor((n - LEN) / SHIFT)) : Math.floor((n + SHIFT / 2) / SHIFT)
  const out = new Float32Array(T * BINS)
  const re = new Float64Array(NFFT)
  const im = new Float64Array(NFFT)
  const mb = melBank(o.high)
  const win = o.window === 'povey' ? povey : hamming
  for (let t = 0; t < T; t++) {
    const st = o.snip ? t * SHIFT : t * SHIFT + SHIFT / 2 - LEN / 2
    let mean = 0
    for (let i = 0; i < LEN; i++) {
      let k = st + i
      if (k < 0) k = -k - 1
      else if (k >= n) k = 2 * n - k - 1
      re[i] = audio[Math.min(n - 1, Math.max(0, k))] * 32768
      mean += re[i]
    }
    mean /= LEN
    for (let i = 0; i < LEN; i++) re[i] -= mean
    for (let i = LEN - 1; i > 0; i--) re[i] -= 0.97 * re[i - 1]
    re[0] -= 0.97 * re[0]
    for (let i = 0; i < LEN; i++) re[i] *= win[i]
    re.fill(0, LEN)
    im.fill(0)
    fft(re, im)
    for (let b = 0; b < BINS; b++) {
      const { lo, hi, w } = mb[b]
      let e = 0
      for (let i = lo; i < hi; i++) e += w[i] * (re[i] * re[i] + im[i] * im[i])
      out[t * BINS + b] = Math.log(Math.max(e, 1.19209e-7))
    }
  }
  return out
}

/** The model's input: 7 frames stacked every 6 (the first repeated to
 *  centre the first step), normalised with the model's own mean/scale.
 *  Returns [steps, 560] and the step count. */
export function modelInput(audio: Float32Array, negMean: Float32Array, invStd: Float32Array): { x: Float32Array; T: number } {
  const f = fbank(audio)
  const n = f.length / BINS
  const pad = (LFR_M - 1) / 2
  const T = n === 0 ? 0 : Math.floor((n + pad - LFR_M) / LFR_N) + 1
  const D = LFR_M * BINS
  const x = new Float32Array(Math.max(0, T) * D)
  for (let t = 0; t < T; t++)
    for (let k = 0; k < LFR_M; k++) {
      const src = Math.min(n - 1, Math.max(0, t * LFR_N + k - pad))
      for (let b = 0; b < BINS; b++) {
        const d = k * BINS + b
        x[t * D + d] = (f[src * BINS + b] + negMean[d]) * invStd[d]
      }
    }
  return { x, T: Math.max(0, T) }
}

export interface Heard {
  /** the language, mood and sound event the model names (e.g. zh, HAPPY, Laughter) */
  lang: string
  emotion: string
  event: string
  /** pieces of text with their start/end (s, from the audio's start);
   *  `conf`: how sure the model was of its least sure word in the piece
   *  (0–1, that word's probability), and that word (`weak`) */
  pieces: { text: string; start: number; end: number; conf: number; weak: string }[]
}

const tag = (s: string) => s.replace(/^<\|(.*)\|>$/, '$1')

/** The model's answer (logits, steps × vocabulary) read greedily (CTC):
 *  its first four steps name the language, mood, event and text style;
 *  the rest is text, cut at punctuation into timed pieces. */
export function decode(logits: Float32Array, steps: number, tokens: string[]): Heard {
  const V = tokens.length
  const ids: number[] = []
  // (each step's winner's probability: softmax over the vocabulary)
  const prob: number[] = []
  for (let t = 0; t < steps; t++) {
    let best = 0
    for (let v = 1; v < V; v++) if (logits[t * V + v] > logits[t * V + best]) best = v
    ids.push(best)
    const top = logits[t * V + best]
    let sum = 0
    for (let v = 0; v < V; v++) sum += Math.exp(logits[t * V + v] - top)
    prob.push(1 / sum)
  }
  const head = ids.slice(0, 4).map((i) => tag(tokens[i] ?? ''))
  const pieces: Heard['pieces'] = []
  let cur: Heard['pieces'][number] | null = null
  let prev = -1
  for (let t = 4; t < steps; t++) {
    const id = ids[t]
    if (id === prev || id === 0) {
      prev = id
      continue
    }
    prev = id
    const tok = tokens[id]
    if (!tok || /^<\|.*\|>$/.test(tok)) continue
    const time = (t - 4) * STEP
    const text = tok.replace(/▁/g, ' ')
    cur ??= { text: '', start: time, end: time, conf: 1, weak: '' }
    cur.text += text
    cur.end = time + STEP
    // (punctuation's own sureness says nothing about the words)
    if (prob[t] < cur.conf && !/^[，。！？、,.!?\s]+$/.test(text)) {
      cur.conf = prob[t]
      cur.weak = text.trim()
    }
    if (/[，。！？、,.!?]$/.test(text)) {
      pieces.push(cur)
      cur = null
    }
  }
  if (cur) pieces.push(cur)
  for (const p of pieces) {
    p.text = p.text.trim()
    p.conf = Math.round(p.conf * 1000) / 1000
  }
  return { lang: head[0] ?? '', emotion: head[1] ?? '', event: head[2] ?? '', pieces: pieces.filter((p) => p.text.replace(/[，。！？、,.!?\s]/g, '')) }
}

/** The speaker model's input (3D-Speaker CAM++): its filterbank, each bin's
 *  mean over the stretch taken off. [frames, 80] and the frame count. */
export function voiceInput(audio: Float32Array): { x: Float32Array; T: number } {
  const x = fbank(audio, VOICE_FBANK)
  const T = x.length / BINS
  for (let b = 0; b < BINS; b++) {
    let m = 0
    for (let t = 0; t < T; t++) m += x[t * BINS + b]
    m /= T || 1
    for (let t = 0; t < T; t++) x[t * BINS + b] -= m
  }
  return { x, T }
}
