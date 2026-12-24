import { captionLines, isFiller, splitAtWords } from '../video/captions.ts'
import type { Chunk } from '../video/captionWorker.ts'
import { voicesOf } from '../show/emotions.ts'

// The caption studio's workings, kept free of the browser so a test can
// check them: who says each line (by voice, a few rounds of k-means over
// the voice prints, with lines whose speaker was set by hand held fixed),
// how sure that is, which lines a person should look at, and the SRT file.

/** A caption line in the studio. Times are the file's seconds. */
export interface StudioLine {
  id: number
  start: number
  end: number
  text: string
  /** the speaker (0 = A, 1 = B, 2 = C), -1 when nobody can tell */
  who: number
  /** how far the line's voice is nearer its speaker than the next (0–2); small: unsure */
  margin: number
  voice?: number[]
  /** how sure the speech model was of its least sure word, and that word */
  conf?: number
  weak?: string
  /** the speaker was set by hand: kept, and a guide for the rest */
  locked?: boolean
  /** looked at and confirmed */
  done?: boolean
  /** what the AI review says: a fix it wasn't sure of, to accept or not */
  ai?: { text?: string; who?: number; why: string }
  /** the words before the AI changed them (it was sure), to put back */
  was?: string
  /** said over another speaker (the line was added for them) */
  overlap?: boolean
}

/** A voice this much nearer one speaker than the next is taken as theirs. */
export const SURE_MARGIN = 0.1
/** A word the speech model gave less than this is worth a look. */
export const SURE_WORD = 0.55
const FOLLOWS = 1.2 // (s: a print-less line this soon after another is the same speaker)

const cos = (a: number[], b: number[]) => {
  let d = 0, x = 0, y = 0
  for (let i = 0; i < a.length; i++) {
    d += a[i] * b[i]
    x += a[i] * a[i]
    y += b[i] * b[i]
  }
  return d / Math.sqrt(x * y || 1)
}

/** What was said, as studio lines (whole sentences, cut between words). */
export function linesOf(chunks: Chunk[], total: number): StudioLine[] {
  return captionLines(chunks, 0, total)
    .filter((l) => !isFiller(l.text))
    .map((l, id) => ({ id, start: l.start, end: l.end, text: l.text, who: -1, margin: 0, ...(l.voice ? { voice: l.voice } : {}), ...(l.conf !== undefined ? { conf: l.conf } : {}), ...(l.weak ? { weak: l.weak } : {}) }))
}

/** How many people talk, by voice: those who talk for at least 1.5 s and
 *  8% of all the talk (1–3). */
export function countSpeakers(lines: Pick<StudioLine, 'voice' | 'start' | 'end'>[]): number {
  if (!lines.some((l) => l.voice)) return 1
  const { talk } = voicesOf(lines as never)
  const all = talk.reduce((a, t) => a + t, 0)
  return Math.max(1, Math.min(3, talk.filter((t) => t >= 1.5 && t >= all * 0.08).length))
}

/** Who says each line, for `k` speakers: k-means over the voice prints
 *  (cosine), started from the lines set by hand and else from the voices
 *  furthest apart; hand-set lines stay as they are and count three times
 *  in their speaker's voice. Unset, the speakers are numbered in the order
 *  they first talk. A line with no print (too short to tell a voice by)
 *  goes with the line just before or after it when close, else nobody. */
export function assignSpeakers(lines: StudioLine[], k: number): { who: number[]; margin: number[] } {
  const n = lines.length
  const who = lines.map((l) => (l.locked ? l.who : -1))
  const margin: number[] = lines.map((l) => (l.locked ? 2 : 0))
  const printed = lines.map((_, i) => i).filter((i) => lines[i].voice)
  if (k <= 1) return { who: lines.map((l) => (l.locked ? l.who : 0)), margin: lines.map(() => 2) }
  if (printed.length) {
    const dim = lines[printed[0]].voice!.length
    const mean = (ids: number[]) => {
      const c = new Array<number>(dim).fill(0)
      for (const i of ids) lines[i].voice!.forEach((x, j) => (c[j] += x * (lines[i].locked ? 3 : 1)))
      return c
    }
    // start: each speaker's hand-set lines; the rest, the prints least like those chosen
    const cents: (number[] | null)[] = Array.from({ length: k }, (_, s) => {
      const ids = printed.filter((i) => lines[i].locked && lines[i].who === s)
      return ids.length ? mean(ids) : null
    })
    const longest = [...printed].sort((a, b) => lines[b].end - lines[b].start - (lines[a].end - lines[a].start))[0]
    for (let s = 0; s < k; s++) {
      if (cents[s]) continue
      const have = cents.filter(Boolean) as number[][]
      if (!have.length) {
        cents[s] = [...lines[longest].voice!]
        continue
      }
      let far = printed[0], fd = Infinity
      for (const i of printed) {
        const d = Math.max(...have.map((c) => cos(lines[i].voice!, c)))
        if (d < fd) [far, fd] = [i, d]
      }
      cents[s] = [...lines[far].voice!]
    }
    let cs = cents as number[][]
    for (let pass = 0; pass < 6; pass++) {
      for (const i of printed) {
        const sims = cs.map((c) => cos(lines[i].voice!, c))
        const best = sims.indexOf(Math.max(...sims))
        const next = Math.max(-1, ...sims.filter((_, j) => j !== best))
        if (!lines[i].locked) {
          who[i] = best
          margin[i] = sims[best] - next
        }
      }
      cs = cs.map((c, s) => {
        const ids = printed.filter((i) => who[i] === s)
        return ids.length ? mean(ids) : c
      })
    }
    // (how sure: against each voice without the line's own print in it,
    // so a doubtful line doesn't vouch for itself)
    const size = cs.map((_, s) => printed.filter((i) => who[i] === s).length)
    for (const i of printed) {
      if (lines[i].locked) continue
      const v = lines[i].voice!
      const sims = cs.map((c, s) => cos(v, s === who[i] && size[s] > 1 ? c.map((x, j) => x - v[j]) : c))
      const best = sims.indexOf(Math.max(...sims))
      who[i] = best
      margin[i] = sims[best] - Math.max(-1, ...sims.filter((_, j) => j !== best))
    }
  }
  // (print-less lines: the speaker of a line next to them, unsure)
  for (let i = 0; i < n; i++) {
    if (who[i] >= 0) continue
    const prev = lines[i - 1], next = lines[i + 1]
    if (prev && who[i - 1] >= 0 && lines[i].start - prev.end < FOLLOWS) who[i] = who[i - 1]
    else if (next && lines[i + 1].voice && next.start - lines[i].end < FOLLOWS) who[i] = who[i + 1]
  }
  if (!lines.some((l) => l.locked)) {
    // (A is whoever talks first)
    const order: number[] = []
    for (const w of who) if (w >= 0 && !order.includes(w)) order.push(w)
    for (let s = 0; s < k; s++) if (!order.includes(s)) order.push(s)
    return { who: who.map((w) => (w < 0 ? -1 : order.indexOf(w))), margin }
  }
  return { who, margin }
}

/** `lines` with their speakers worked out again (after a speaker was set by hand). */
export function withSpeakers(lines: StudioLine[], k: number): StudioLine[] {
  const { who, margin } = assignSpeakers(lines, k)
  return lines.map((l, i) => (l.locked ? l : { ...l, who: who[i], margin: margin[i] }))
}

/** Why a line wants a look: whose it is isn't clear, a word may be misheard,
 *  the AI suggests a change. Empty: none (or it's been confirmed). */
export function doubtsOf(l: StudioLine, k: number): ('who' | 'words' | 'ai')[] {
  if (l.done) return []
  const out: ('who' | 'words' | 'ai')[] = []
  if (k > 1 && !l.locked && (l.who < 0 || l.margin < SURE_MARGIN)) out.push('who')
  if (l.conf !== undefined && l.conf < SURE_WORD && !l.ai) out.push('words')
  if (l.ai) out.push('ai')
  return out
}

/** The AI review's answer, applied: fixes it was sure of are made (the
 *  old words kept, to put back); the rest wait on the line for a person. */
export function applyReview(lines: StudioLine[], fixes: { line: number; text?: string; who?: number; sure: boolean; why: string }[], k: number): StudioLine[] {
  const by = new Map(fixes.map((f) => [f.line, f]))
  return lines.map((l) => {
    const f = by.get(l.id)
    if (!f || l.done) return l
    const text = f.text?.trim() && f.text.trim() !== l.text ? f.text.trim() : undefined
    const who = f.who !== undefined && f.who >= 0 && f.who < k && f.who !== l.who && !l.locked ? f.who : undefined
    if (text === undefined && who === undefined) return l
    if (f.sure && who === undefined) return { ...l, text: text!, was: l.text, conf: 1 }
    return { ...l, ai: { ...(text !== undefined ? { text } : {}), ...(who !== undefined ? { who } : {}), why: f.why } }
  })
}

export const LETTERS = ['A', 'B', 'C']

const clock = (t: number) => {
  const ms = Math.max(0, Math.round(t * 1000))
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`
}
const wide = (s: string) => /[　-鿿가-힯＀-￯]/.test(s)

export interface SrtOptions {
  /** each speaker's name, by number */
  names: string[]
  /** the speaker's name in front of each line */
  withNames: boolean
  /** the most characters on a line: longer ones are cut, between words */
  maxChars: number
  /** seconds added to every time (negative: earlier) */
  offset: number
  /** leave out lines that are only um, uh… */
  dropFillers: boolean
  /** only this speaker's lines (one file per speaker) */
  only?: number
}

/** The lines as an SRT file (what 剪映, Premiere, Final Cut, Resolve take). */
export function toSrt(lines: StudioLine[], o: SrtOptions): string {
  const out: string[] = []
  const sorted = [...lines].sort((a, b) => a.start - b.start)
  for (const l of sorted) {
    if (o.only !== undefined && l.who !== o.only) continue
    const text = l.text.trim()
    if (!text || (o.dropFillers && isFiller(text))) continue
    const name = o.withNames && l.who >= 0 ? (o.names[l.who] || LETTERS[l.who]) : ''
    const parts = splitAtWords(text, Math.max(4, o.maxChars))
    const len = parts.reduce((a, p) => a + p.length, 0)
    let t = l.start
    for (const p of parts) {
      const d = ((l.end - l.start) * p.length) / len
      const s = t + o.offset
      const e = t + d + o.offset
      t += d
      if (e <= 0) continue
      out.push(`${out.length + 1}\n${clock(s)} --> ${clock(e)}\n${name ? `${name}${wide(p) ? '：' : ': '}` : ''}${p}\n`)
    }
  }
  return out.join('\n')
}

/** The lines as the video editor takes them: in time order, the speaker as
 *  a voice of its own (one number per speaker). */
export function toChunks(lines: StudioLine[], k: number): Chunk[] {
  return [...lines]
    .sort((a, b) => a.start - b.start)
    .map((l) => ({
      // (a sentence end, so the editor doesn't run lines together)
      text: /[。！？!?.…]$/.test(l.text) ? l.text : l.text + (wide(l.text) ? '。' : '.'),
      timestamp: [l.start, l.end] as [number, number],
      ...(k > 1 && l.who >= 0 ? { voice: Array.from({ length: k }, (_, s) => (s === l.who ? 1 : 0)) } : {}),
    }))
}
