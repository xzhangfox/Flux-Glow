import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from 'mediabunny'
import type { CaptionOut } from './captionWorker'

// Captions made from what's said in the clip (on a computer: the model is
// big, and slow on a phone). The clip's sound at 16 kHz goes to a worker
// running Whisper; what comes back is cut into short lines, timed in the
// clip's own seconds.

const SR = 16000

/** The clip's sound from `start` to `end` (seconds), mono, 16 kHz. */
export async function speechAudio(file: Blob, start: number, end: number): Promise<Float32Array | null> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const at = await input.getPrimaryAudioTrack()
    if (!at || !(await at.canDecode())) return null
    const n = Math.ceil((end - start) * SR)
    const out = new Float32Array(n)
    for await (const { buffer, timestamp } of new AudioBufferSink(at).buffers(start, end)) {
      const sr = buffer.sampleRate
      const chans = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c))
      const m = Math.floor((buffer.length * SR) / sr)
      const k0 = Math.round((timestamp - start) * SR)
      for (let j = 0; j < m; j++) {
        const k = k0 + j
        if (k < 0) continue
        if (k >= n) break
        const q = Math.min(buffer.length - 1, Math.round((j * sr) / SR))
        let v = 0
        for (const ch of chans) v += ch[q]
        out[k] = v / chans.length
      }
    }
    return out
  } finally {
    input.dispose()
  }
}

export interface CaptionLine {
  text: string
  start: number
  end: number
}

const wide = (s: string) => /[　-鿿가-힯＀-￯]/.test(s)

/** What was said, as lines short enough to read (up to ~16 characters of
 *  Chinese / Japanese / Korean, ~40 otherwise), each with its share of the
 *  time; `offset`: where the audio started in the clip. */
export function captionLines(chunks: { text: string; timestamp: [number, number | null] }[], offset: number, total: number): CaptionLine[] {
  const out: CaptionLine[] = []
  chunks.forEach((c, i) => {
    const text = c.text.trim()
    if (!text) return
    const s = c.timestamp[0]
    const e = c.timestamp[1] ?? chunks[i + 1]?.timestamp[0] ?? Math.min(total, s + 3)
    const max = wide(text) ? 16 : 40
    const parts: string[] = []
    if (text.length <= max) parts.push(text)
    else if (wide(text)) {
      // (at punctuation where there is some, else evenly)
      const bits = text.split(/(?<=[，。！？、,.!?])/)
      let cur = ''
      for (const b of bits) {
        if ((cur + b).length > max && cur) {
          parts.push(cur)
          cur = ''
        }
        cur += b
        while (cur.length > max) {
          parts.push(cur.slice(0, max))
          cur = cur.slice(max)
        }
      }
      if (cur) parts.push(cur)
    } else {
      let cur = ''
      for (const w of text.split(/\s+/)) {
        if ((cur + ' ' + w).trim().length > max && cur) {
          parts.push(cur)
          cur = w
        } else cur = (cur + ' ' + w).trim()
      }
      if (cur) parts.push(cur)
    }
    const len = parts.reduce((a, p) => a + p.length, 0)
    let t = s
    for (const p of parts) {
      const d = ((e - s) * p.length) / len
      out.push({ text: p.replace(/[，。、,.]$/, ''), start: offset + t, end: offset + Math.max(t + 0.3, t + d) })
      t += d
    }
  })
  return out
}

/** Whisper in its worker (made once, kept: the model stays loaded). */
let worker: Worker | null = null
export function transcribe(audio: Float32Array, language: string | null, onStatus: (m: CaptionOut) => void, onLaugh?: (score: Float32Array) => void): Promise<{ text: string; timestamp: [number, number | null] }[]> {
  worker ??= new Worker(new URL('./captionWorker.ts', import.meta.url), { type: 'module' })
  const w = worker
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<CaptionOut>) => {
      const m = e.data
      if (m.type === 'done') {
        if (m.laugh) onLaugh?.(m.laugh)
        resolve(m.chunks)
      }
      else if (m.type === 'error') reject(new Error(m.message))
      else onStatus(m)
    }
    w.onerror = (e) => reject(new Error(e.message || 'Captions failed'))
    w.postMessage({ type: 'run', audio, language, laughs: !!onLaugh }, [audio.buffer])
  })
}
