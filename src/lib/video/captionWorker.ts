/// <reference lib="webworker" />
import { Tensor, env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'
// (the runtime transformers.js itself uses, so one copy loads)
import * as ort from 'onnxruntime-web/webgpu'
import { Converter } from 'opencc-js/t2cn'
import { LAUGH_CLASSES, LAUGH_HOP, LAUGH_WIN, laughFeatures } from '../show/cues'

// Speech to text on the device (Whisper, through transformers.js), in a
// worker of its own. The model comes from Hugging Face once and is kept in
// the browser's cache; the ONNX runtime is served from this site (/ort/).

env.allowLocalModels = false
const wasm = env.backends.onnx.wasm
if (wasm) {
  wasm.wasmPaths = {
    mjs: new URL('/ort/ort-wasm-simd-threaded.asyncify.mjs', self.location.origin).href,
    wasm: new URL('/ort/ort-wasm-simd-threaded.asyncify.wasm', self.location.origin).href,
  }
}

export const MODEL = 'onnx-community/whisper-base'

let asr: Promise<AutomaticSpeechRecognitionPipeline> | null = null

type In = { type: 'run'; audio: Float32Array; language: string | null; laughs?: boolean }
export type CaptionOut =
  | { type: 'loading'; file: string; progress: number }
  | { type: 'listening' }
  | { type: 'done'; chunks: { text: string; timestamp: [number, number | null] }[]; laugh?: Float32Array }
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

type Chunk = { text: string; timestamp: [number, number | null] }

const simplified = Converter({ from: 't', to: 'cn' })

/** Captions for `audio` (16 kHz) in `language`, timed from `at` seconds. */
async function transcribe(run: AutomaticSpeechRecognitionPipeline, audio: Float32Array, language: string, at: number, long = false): Promise<Chunk[]> {
  const out = await run(audio, { return_timestamps: true, task: 'transcribe', language, ...(long ? { chunk_length_s: 30, stride_length_s: 5 } : {}) })
  const r = (Array.isArray(out) ? out[0] : out) as { chunks?: Chunk[] }
  // Whisper writes Mandarin in simplified or traditional characters at
  // random, even within one clip: all simplified.
  // ponytail: always simplified for Mandarin; a Taiwan/HK user would want traditional (upgrade: a setting)
  const zh = language === 'zh' || language === 'chinese'
  return (r.chunks ?? []).map((c) => ({ text: zh ? simplified(c.text) : c.text, timestamp: [c.timestamp[0] + at, c.timestamp[1] === null ? null : c.timestamp[1] + at] }))
}

// The languages it tells apart (Whisper knows ~100, but on a few seconds a
// small model mistakes Mandarin for Cantonese or Japanese; these are the
// ones the panel offers).
const CANDIDATES = ['zh', 'en', 'ja', 'ko', 'yue']

/** Which language `audio` (≤ 30 s) is spoken in: Whisper's own guess (its
 *  first word after "start of transcript"), among CANDIDATES, with how sure. */
async function languageOf(run: AutomaticSpeechRecognitionPipeline, audio: Float32Array): Promise<{ lang: string; p: number }> {
  const { input_features } = await run.processor(audio)
  const cfg = run.model.generation_config as unknown as { decoder_start_token_id: number; lang_to_id: Record<string, number> }
  const sot = new Tensor('int64', BigInt64Array.from([BigInt(cfg.decoder_start_token_id)]), [1, 1])
  const raw = ((await run.model({ input_features, decoder_input_ids: sot })) as { logits: Tensor }).logits
  const logits = raw.type === 'float32' ? raw : raw.to('float32')
  const v = logits.dims.at(-1)!
  const row = (logits.data as Float32Array).subarray(logits.data.length - v)
  const ids = CANDIDATES.flatMap((c) => (cfg.lang_to_id[`<|${c}|>`] !== undefined ? [[c, cfg.lang_to_id[`<|${c}|>`]] as const] : []))
  const m = Math.max(...ids.map(([, i]) => row[i]))
  const ex = ids.map(([c, i]) => [c, Math.exp(row[i] - m)] as const)
  const sum = ex.reduce((a, [, x]) => a + x, 0)
  const [lang, x] = ex.reduce((a, b) => (b[1] > a[1] ? b : a))
  return { lang, p: x / sum }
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

/** Captions in whatever language each person speaks: the talk is cut at
 *  pauses into stretches of up to 28 s; each stretch is captioned in the
 *  language it's in, and one that mixes languages, sentence by sentence.
 *  (transformers.js doesn't tell the language itself: unset, it's English.) */
async function byLanguage(run: AutomaticSpeechRecognitionPipeline, audio: Float32Array): Promise<Chunk[]> {
  const MAX = 28 * 16000
  const windows: [number, number][][] = []
  for (const r of speechRuns(audio)) {
    // (a run longer than a window is cut into window-sized pieces)
    for (let a = r[0]; a < r[1]; a += MAX) {
      const piece: [number, number] = [a, Math.min(r[1], a + MAX)]
      const w = windows[windows.length - 1]
      if (w && piece[1] - w[0][0] <= MAX) w.push(piece)
      else windows.push([piece])
    }
  }
  const out: Chunk[] = []
  const pad = 0.15 * 16000
  const cut = (a: number, b: number) => audio.subarray(Math.max(0, a - pad), Math.min(audio.length, b + pad))
  let prev = 'zh'
  for (const w of windows) {
    const a = w[0][0]
    const b = w[w.length - 1][1]
    const all = await languageOf(run, cut(a, b))
    // (one language throughout, or one sentence: as one)
    if (all.p >= 0.8 || w.length === 1) {
      prev = all.lang
      out.push(...(await transcribe(run, cut(a, b), all.lang, Math.max(0, a - pad) / 16000)))
      continue
    }
    // mixed: each sentence's own language (a short one unsure keeps the last)
    let group = null as { lang: string; a: number; b: number } | null
    for (const [x, y] of w) {
      const one = await languageOf(run, cut(x, y))
      const lang: string = one.p >= 0.6 ? one.lang : (group?.lang ?? prev)
      if (group && group.lang === lang) group.b = y
      else {
        if (group) out.push(...(await transcribe(run, cut(group.a, group.b), group.lang, Math.max(0, group.a - pad) / 16000)))
        group = { lang, a: x, b: y }
      }
      prev = lang
    }
    if (group) out.push(...(await transcribe(run, cut(group.a, group.b), group.lang, Math.max(0, group.a - pad) / 16000)))
  }
  return out
}

self.onmessage = async (e: MessageEvent<In>) => {
  if (e.data.type !== 'run') return
  try {
    const gpu = 'gpu' in navigator && !!(await (navigator as Navigator & { gpu: { requestAdapter: () => Promise<unknown> } }).gpu.requestAdapter().catch(() => null))
    asr ??= pipeline('automatic-speech-recognition', MODEL, {
      device: gpu ? 'webgpu' : 'wasm',
      dtype: gpu ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
      progress_callback: (p: { status: string; file?: string; progress?: number }) => {
        if (p.status === 'progress' && p.file) post({ type: 'loading', file: p.file, progress: p.progress ?? 0 })
      },
    }) as Promise<AutomaticSpeechRecognitionPipeline>
    const run = await asr
    post({ type: 'listening' })
    const chunks = e.data.language ? await transcribe(run, e.data.audio, e.data.language, 0, true) : await byLanguage(run, e.data.audio)
    const laugh = e.data.laughs ? await laughScores(e.data.audio) : undefined
    post({ type: 'done', chunks, laugh }, laugh ? [laugh.buffer] : [])
  } catch (err) {
    asr = null
    post({ type: 'error', message: (err as Error).message || String(err) })
  }
}
