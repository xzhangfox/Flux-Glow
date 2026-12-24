/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web/webgpu'
import { LAUGH_CLASSES, LAUGH_HOP, LAUGH_WIN, laughFeatures } from '../show/cues'
import { LANG_ID, WITH_ITN, decode, modelInput, voiceInput } from './senseVoice'

// Speech to text on the device, in a worker of its own: SenseVoice Small
// (FunAudioLLM, FunASR Model License: commercial use allowed with credit;
// the sherpa-onnx int8 export). It tells Mandarin, English, Japanese,
// Korean and Cantonese apart by itself, sentence by sentence, and writes
// punctuation. The model comes from Hugging Face once (~240 MB) and is kept
// in the browser's cache; the ONNX runtime is served from this site (/ort/).

ort.env.wasm.wasmPaths = {
  mjs: new URL('/ort/ort-wasm-simd-threaded.asyncify.mjs', self.location.origin).href,
  wasm: new URL('/ort/ort-wasm-simd-threaded.asyncify.wasm', self.location.origin).href,
}

export const MODEL = 'SenseVoice Small (FunAudioLLM)'
const HF = 'https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17/resolve/main/'

type In = { type: 'run'; audio: Float32Array; language: string | null; laughs?: boolean; voices?: boolean }
export type CaptionOut =
  | { type: 'loading'; file: string; progress: number }
  | { type: 'listening'; progress?: number }
  | { type: 'done'; chunks: Chunk[]; laugh?: Float32Array }
  | { type: 'error'; message: string }

const post = (m: CaptionOut, keep: Transferable[] = []) => (self as unknown as Worker).postMessage(m, keep)
// The laughter model (public/models/, ~10 MB, cached by the browser):
// a laugh score every LAUGH_HOP s of `audio`.
let tagger: Promise<ort.InferenceSession> | null = null
async function laughScores(audio: Float32Array): Promise<Float32Array | undefined> {
  try {
    tagger ??= ort.InferenceSession.create(new URL('/models/ced-mini.int8.onnx', self.location.origin).href, { executionProviders: ['wasm'] })
    const s = await tagger
    const step = LAUGH_HOP * 16000
    const n = Math.max(0, Math.floor((audio.length - LAUGH_WIN) / step) + 1)
    const out = new Float32Array(n)
    const B = 16
    for (let i = 0; i < n; i += B) {
      const m = Math.min(B, n - i)
      let T = 0
      const feats: Float32Array[] = []
      for (let k = 0; k < m; k++) {
        const f = laughFeatures(audio.subarray((i + k) * step, (i + k) * step + LAUGH_WIN))
        T = f.length / 64
        feats.push(f)
      }
      const x = new Float32Array(m * 64 * T)
      feats.forEach((f, k) => x.set(f, k * 64 * T))
      const r = await s.run({ feats: new ort.Tensor('float32', x, [m, 64, T]) })
      const p = Object.values(r)[0].data as Float32Array
      for (let k = 0; k < m; k++) out[i + k] = Math.max(...LAUGH_CLASSES.map((c) => p[k * 527 + c]))
    }
    return out
  } catch {
    tagger = null
    return undefined // (the loudness rule stands in)
  }
}

/** A piece said, with when; `voice`: what the speaker's voice is like
 *  (a 192-number print, for telling who's talking), where asked for. */
export type Chunk = { text: string; timestamp: [number, number | null]; voice?: number[]; mood?: string; event?: string; conf?: number; weak?: string }

/** `url`'s bytes, from the browser's cache when it's been fetched before
 *  (the model is big: read into one buffer as it streams, the cache filled
 *  from a copy of the stream alongside). */
async function cached(url: string, file: string): Promise<Uint8Array> {
  const cache = await caches.open('glow-speech-v1').catch(() => null)
  const hit = await cache?.match(url)
  if (hit) return new Uint8Array(await hit.arrayBuffer())
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`Couldn't fetch the speech model (${res.status})`)
  const saving = cache?.put(url, res.clone()).catch(() => {}) // (no room: fetched again next time)
  const total = Number(res.headers.get('content-length')) || 0
  let buf = new Uint8Array(total || 1 << 20)
  let got = 0
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (got + value.length > buf.length) {
      const more = new Uint8Array(Math.max(buf.length * 2, got + value.length))
      more.set(buf.subarray(0, got))
      buf = more
    }
    buf.set(value, got)
    got += value.length
    if (total) post({ type: 'loading', file, progress: (100 * got) / total })
  }
  await saving
  return buf.subarray(0, got)
}

type Speech = { session: ort.InferenceSession; tokens: string[]; negMean: Float32Array; invStd: Float32Array }
let speech: Promise<Speech> | null = null
async function loadSpeech(): Promise<Speech> {
  const [model, tokens, cmvn] = await Promise.all([
    cached(HF + 'model.int8.onnx', 'model.int8.onnx'),
    cached(HF + 'tokens.txt', 'tokens.txt').then((b) => new TextDecoder().decode(b)),
    fetch(new URL('/models/sensevoice-cmvn.json', self.location.origin).href).then((r) => r.json() as Promise<{ negMean: number[]; invStd: number[] }>),
  ])
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] })
  return {
    session,
    tokens: tokens.trim().split('\n').map((l) => l.slice(0, l.lastIndexOf(' '))),
    negMean: Float32Array.from(cmvn.negMean),
    invStd: Float32Array.from(cmvn.invStd),
  }
}

const LANGS: Record<string, string> = { chinese: 'zh', english: 'en', japanese: 'ja', korean: 'ko', cantonese: 'yue' }

/** Captions for `audio` (16 kHz, ≤ 30 s), timed from `at` seconds. */
async function transcribe(sp: Speech, audio: Float32Array, language: number, at: number): Promise<Chunk[]> {
  const { x, T } = modelInput(audio, sp.negMean, sp.invStd)
  if (T < 2) return []
  const r = await sp.session.run({
    x: new ort.Tensor('float32', x, [1, T, x.length / T]),
    x_length: new ort.Tensor('int32', Int32Array.from([T]), [1]),
    language: new ort.Tensor('int32', Int32Array.from([language]), [1]),
    text_norm: new ort.Tensor('int32', Int32Array.from([WITH_ITN]), [1]),
  })
  const logits = Object.values(r)[0]
  const heard = decode(logits.data as Float32Array, logits.dims[1], sp.tokens)
  // (the mood and sound event the model heard, for every piece of the stretch)
  const mood = heard.emotion && heard.emotion !== 'NEUTRAL' && heard.emotion !== 'EMO_UNKNOWN' ? { mood: heard.emotion } : {}
  const event = heard.event && heard.event !== 'Speech' ? { event: heard.event } : {}
  return heard.pieces.map((p) => ({ text: p.text, timestamp: [at + p.start, at + p.end], conf: p.conf, ...(p.weak ? { weak: p.weak } : {}), ...mood, ...event }))
}

/** Where someone is talking in `audio` (16 kHz): [start, end] samples,
 *  pauses under 0.6 s bridged. */
function speechRuns(audio: Float32Array): [number, number][] {
  const F = 480 // (30 ms)
  const n = Math.floor(audio.length / F)
  const rms = new Float32Array(n)
  for (let f = 0; f < n; f++) {
    let s = 0
    for (let i = f * F; i < (f + 1) * F; i++) s += audio[i] * audio[i]
    rms[f] = Math.sqrt(s / F)
  }
  const floor = Float32Array.from(rms).sort()[Math.floor(n * 0.1)] ?? 0
  const on = Math.max(floor * 3, 0.004)
  const runs: [number, number][] = []
  for (let f = 0; f < n; f++) {
    if (rms[f] < on) continue
    const last = runs[runs.length - 1]
    if (last && f * F - last[1] < 0.6 * 16000) last[1] = (f + 1) * F
    else runs.push([f * F, (f + 1) * F])
  }
  return runs.filter(([a, b]) => b - a > 0.25 * 16000)
}

/** Captions for all of `audio`: the talk cut at pauses into stretches of
 *  up to 28 s (what the model reads at once), each in whatever language
 *  is spoken there (or `language`). */
async function captions(sp: Speech, audio: Float32Array, language: number): Promise<Chunk[]> {
  const MAX = 28 * 16000
  // (stretches of talk are put together up to 8 s, not more: the model names
  // one mood per stretch, so short stretches let each line have its own)
  const JOIN = 8 * 16000
  const windows: [number, number][] = []
  for (const r of speechRuns(audio)) {
    // (a run longer than a window is cut into window-sized pieces)
    for (let a = r[0]; a < r[1]; a += MAX) {
      const b = Math.min(r[1], a + MAX)
      const w = windows[windows.length - 1]
      if (w && b - w[0] <= JOIN) w[1] = b
      else windows.push([a, b])
    }
  }
  const out: Chunk[] = []
  const pad = 0.15 * 16000
  for (let i = 0; i < windows.length; i++) {
    const a = Math.max(0, windows[i][0] - pad)
    out.push(...(await transcribe(sp, audio.subarray(a, Math.min(audio.length, windows[i][1] + pad)), language, a / 16000)))
    post({ type: 'listening', progress: (100 * (i + 1)) / windows.length })
  }
  return out
}

// The speaker model (3D-Speaker CAM++, public/models/, ~28 MB, cached by
// the browser): a voice print for a stretch of talk.
let voiceModel: Promise<ort.InferenceSession> | null = null
async function voicePrints(audio: Float32Array, chunks: Chunk[]): Promise<void> {
  try {
    voiceModel ??= ort.InferenceSession.create(new URL('/models/campplus.onnx', self.location.origin).href, { executionProviders: ['wasm'] })
    const s = await voiceModel
    for (const c of chunks) {
      const a = Math.max(0, Math.round(c.timestamp[0] * 16000))
      const b = Math.min(audio.length, Math.round((c.timestamp[1] ?? c.timestamp[0] + 2) * 16000))
      if (b - a < 0.6 * 16000) continue // (too short to tell a voice by)
      const { x, T } = voiceInput(audio.subarray(a, Math.min(b, a + 8 * 16000)))
      const r = await s.run({ x: new ort.Tensor('float32', x, [1, T, 80]) })
      c.voice = Array.from(Object.values(r)[0].data as Float32Array, (v) => Math.round(v * 1000) / 1000)
    }
  } catch {
    voiceModel = null // (who's talking falls back to the faces)
  }
}

self.onmessage = async (e: MessageEvent<In>) => {
  if (e.data.type !== 'run') return
  try {
    speech ??= loadSpeech()
    const sp = await speech
    post({ type: 'listening', progress: 0 })
    const code = LANG_ID[LANGS[e.data.language ?? ''] ?? e.data.language ?? 'auto'] ?? LANG_ID.auto
    const chunks = await captions(sp, e.data.audio, code)
    if (e.data.voices) await voicePrints(e.data.audio, chunks)
    const laugh = e.data.laughs ? await laughScores(e.data.audio) : undefined
    post({ type: 'done', chunks, laugh }, laugh ? [laugh.buffer] : [])
  } catch (err) {
    speech = null
    post({ type: 'error', message: (err as Error).message || String(err) })
  }
}
