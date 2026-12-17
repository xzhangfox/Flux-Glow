/// <reference lib="webworker" />
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'
// (the runtime transformers.js itself uses, so one copy loads)
import * as ort from 'onnxruntime-web/webgpu'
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
    const out = await run(e.data.audio, {
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5,
      task: 'transcribe',
      ...(e.data.language ? { language: e.data.language } : {}),
    })
    const r = Array.isArray(out) ? out[0] : out
    const laugh = e.data.laughs ? await laughScores(e.data.audio) : undefined
    post({ type: 'done', chunks: ((r as { chunks?: { text: string; timestamp: [number, number | null] }[] }).chunks ?? []).map((c) => ({ text: c.text, timestamp: c.timestamp })), laugh }, laugh ? [laugh.buffer] : [])
  } catch (err) {
    asr = null
    post({ type: 'error', message: (err as Error).message || String(err) })
  }
}
