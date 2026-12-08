/// <reference lib="webworker" />
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'

// Speech to text on the device (Whisper, through transformers.js), in a
// worker of its own. The model comes from Hugging Face once and is kept in
// the browser's cache; the ONNX runtime is served from this site (/ort/).

env.allowLocalModels = false
const ort = env.backends.onnx.wasm
if (ort) {
  ort.wasmPaths = {
    mjs: new URL('/ort/ort-wasm-simd-threaded.asyncify.mjs', self.location.origin).href,
    wasm: new URL('/ort/ort-wasm-simd-threaded.asyncify.wasm', self.location.origin).href,
  }
}

export const MODEL = 'onnx-community/whisper-base'

let asr: Promise<AutomaticSpeechRecognitionPipeline> | null = null

type In = { type: 'run'; audio: Float32Array; language: string | null }
export type CaptionOut =
  | { type: 'loading'; file: string; progress: number }
  | { type: 'listening' }
  | { type: 'done'; chunks: { text: string; timestamp: [number, number | null] }[] }
  | { type: 'error'; message: string }

const post = (m: CaptionOut) => (self as unknown as Worker).postMessage(m)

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
    post({ type: 'done', chunks: ((r as { chunks?: { text: string; timestamp: [number, number | null] }[] }).chunks ?? []).map((c) => ({ text: c.text, timestamp: c.timestamp })) })
  } catch (err) {
    asr = null
    post({ type: 'error', message: (err as Error).message || String(err) })
  }
}
