import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from 'mediabunny'
import type { CaptionOut, Chunk } from './captionWorker'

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
  /** the speaker's voice print, where it was taken (captionWorker) */
  voice?: number[]
}

const wide = (s: string) => /[　-鿿가-힯＀-￯]/.test(s)

/** What was said, as lines short enough to read (up to ~16 characters of
 *  Chinese / Japanese / Korean, ~40 otherwise), each with its share of the
 *  time; `offset`: where the audio started in the clip. */
export function captionLines(chunks: Chunk[], offset: number, total: number): CaptionLine[] {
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
      out.push({ text: p.replace(/[，。、,.]$/, ''), start: offset + t, end: offset + Math.max(t + 0.3, t + d), ...(c.voice ? { voice: c.voice } : {}) })
      t += d
    }
  })
  return out
}

/** A caption line as the short bursts short-video captions pop up in: up
 *  to 7 characters of Chinese / Japanese / Korean (else 3 words) at a
 *  time, broken at punctuation where it can be, each with its share of the
 *  line's time. */
export function popPhrases(l: CaptionLine): CaptionLine[] {
  const text = l.text.trim()
  const parts: string[] = []
  if (wide(text)) {
    for (const bit of text.split(/[，。！？、,.!?\s]+/).filter(Boolean)) {
      // (evenly, so no burst is a lone character)
      const n = Math.ceil(bit.length / 7)
      const each = Math.ceil(bit.length / n)
      for (let i = 0; i < bit.length; i += each) parts.push(bit.slice(i, i + each))
    }
  } else {
    const words = text.split(/\s+/).filter(Boolean)
    for (let i = 0; i < words.length; i += 3) parts.push(words.slice(i, i + 3).join(' ').replace(/[,.]$/, ''))
  }
  if (parts.length < 2) return [{ ...l, text: parts[0] ?? text }]
  const len = parts.reduce((a, p) => a + p.length, 0)
  let t = l.start
  return parts.map((p) => {
    const d = ((l.end - l.start) * p.length) / len
    const out = { text: p, start: t, end: t + d }
    t += d
    return out
  })
}

/** A line that's nothing but um, uh, er (嗯、呃、啊…): cut, not captioned. */
export const isFiller = (text: string) => {
  const t = text.toLowerCase().replace(/[\s，。！？、,.!?…~～-]/g, '')
  return !!t && /^(嗯|呃|额|啊|哦|唔|噢|诶|欸|那个|就是|um+|uh+|er+|ah+|hmm+|mm+)+$/.test(t)
}

/** The speech model in its worker (made once, kept: the model stays loaded). */
let worker: Worker | null = null
export function transcribe(audio: Float32Array, language: string | null, onStatus: (m: CaptionOut) => void, onLaugh?: (score: Float32Array) => void, voices = !!onLaugh): Promise<Chunk[]> {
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
    // (the show's auto edit also wants laughs; it and the captions' speaker avatars, who's talking)
    w.postMessage({ type: 'run', audio, language, laughs: !!onLaugh, voices }, [audio.buffer])
  })
}
