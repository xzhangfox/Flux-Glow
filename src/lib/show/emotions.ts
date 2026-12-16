// The show's emotions (California Disco): nine templates, each a host's
// reaction plus a talk bubble, one or two hand-picked sounds and one scene
// effect, so one tap (or the auto edit) drops in a whole matching beat.
// Everything here is in the libraries already (avatars.ts REACTIONS,
// sounds.ts, scene.ts). And the auto edit's picker: where in a talk the
// hosts get one, from what's said and from their mouths.

import type { SceneKind } from '../video/scene'
import type { Host } from './avatars'

export type EmotionId = 'eyeroll' | 'speechless' | 'shy' | 'shocked' | 'scared' | 'shrink' | 'lol' | 'extra' | 'sob'

export interface Emotion {
  id: EmotionId
  label: string
  icon: string
  /** the bubble's words when the line said isn't a short one */
  say: string
  /** sound ids (SOUNDS), each at a delay (s) after the moment, and a volume */
  sounds: { id: string; at: number; volume: number }[]
  /** a scene effect, how long and how strong */
  scene: { kind: SceneKind; len: number; strength: number }
  /** words that call for it (lower case; Chinese and English) */
  words: string[]
}

export const EMOTIONS: Emotion[] = [
  { id: 'eyeroll', label: 'Eye roll', icon: '🙄', say: '行吧', sounds: [{ id: 'swish-hard', at: 0.1, volume: 0.8 }, { id: 'pfft', at: 0.7, volume: 0.9 }], scene: { kind: 'vignette', len: 1.4, strength: 0.6 },
    words: ['切', '呵呵', '行吧', '随便', '得了吧', '拉倒', '就这', 'whatever', 'sure', 'ok then'] },
  { id: 'speechless', label: 'Speechless', icon: '😑', say: '……', sounds: [{ id: 'crickets', at: 0.1, volume: 0.9 }], scene: { kind: 'mono', len: 1.6, strength: 0.7 },
    words: ['无语', '服了', '离谱', '醉了', '绝了', '无话可说', '我不知道说什么', 'speechless', 'unbelievable'] },
  { id: 'shy', label: 'Shy', icon: '😳', say: '讨厌啦～', sounds: [{ id: 'sting-playful-short', at: 0, volume: 0.7 }, { id: 'pop-small-bubble', at: 0.35, volume: 0.8 }], scene: { kind: 'pink', len: 2, strength: 0.7 },
    words: ['害羞', '不好意思', '讨厌', '脸红', '嘿嘿', '喜欢你', '夸我', 'blush', 'stop it', 'cute'] },
  { id: 'shocked', label: 'Shocked', icon: '😱', say: '啊？！', sounds: [{ id: 'dundun', at: 0, volume: 1 }, { id: 'gasp', at: 0.25, volume: 0.9 }], scene: { kind: 'punch', len: 0.8, strength: 0.9 },
    words: ['什么？', '什么?', '啥？', '真的假的', '天哪', '我的天', '卧槽', '不会吧', '居然', '竟然', '震惊', 'what', 'omg', 'no way', 'seriously'] },
  { id: 'scared', label: 'Scared', icon: '😨', say: '救命！', sounds: [{ id: 'stinger', at: 0, volume: 0.8 }, { id: 'heart', at: 0.4, volume: 0.9 }], scene: { kind: 'horror', len: 2, strength: 0.6 },
    words: ['吓', '害怕', '可怕', '救命', '恐怖', '吓死', '好怕', 'scary', 'scared', 'help'] },
  { id: 'shrink', label: 'Shrink', icon: '🫣', say: '我错了…', sounds: [{ id: 'transform-deflate', at: 0, volume: 0.9 }, { id: 'gulp', at: 0.6, volume: 1 }], scene: { kind: 'vignette', len: 1.6, strength: 0.8 },
    words: ['对不起', '我错了', '不敢', '怂', '算了算了', '饶了我', 'sorry', 'my bad'] },
  { id: 'lol', label: 'LOL', icon: '😂', say: '笑死', sounds: [{ id: 'rimshot', at: 0, volume: 0.9 }], scene: { kind: 'laugh', len: 2.2, strength: 0.8 },
    words: ['哈哈', '笑死', '好笑', '绷不住', '太逗', '乐死', 'lol', 'haha', 'funny', 'hilarious'] },
  { id: 'extra', label: 'Extra', icon: '💅', say: '本宫知道了', sounds: [{ id: 'shimmer-medium-bright', at: 0, volume: 0.8 }, { id: 'magic', at: 0.3, volume: 0.6 }], scene: { kind: 'stars', len: 2, strength: 0.8 },
    words: ['本宫', '优雅', '高级', '精致', '美美', '不愧是我', 'fabulous', 'iconic', 'slay'] },
  { id: 'sob', label: 'Sobbing', icon: '😭', say: '呜呜呜', sounds: [{ id: 'sadpiano', at: 0, volume: 0.8 }], scene: { kind: 'rain', len: 2.6, strength: 0.7 },
    words: ['哭', '呜', '难过', '伤心', '心疼', '太惨', '泪目', '破防', 'cry', 'sad', 'heartbroken'] },
]

export const emotion = (id: EmotionId) => EMOTIONS.find((e) => e.id === id)!

/** A line said, in the clip's seconds. */
export interface Said {
  text: string
  start: number
  end: number
}

/** One beat the auto edit adds. */
export interface Beat {
  emotion: EmotionId
  host: Host
  /** seconds, in the clip */
  at: number
  /** the bubble's words */
  say: string
  /** the line it came from (or null: from a face alone) */
  line: Said | null
}

/** A host's mouth at `t` (eye distances), or null when not seen. */
export type MouthAt = (host: Host, t: number) => { open: number; wide: number } | null

/** How much each host's mouth moves over `t0..t1`: the spread of how open
 *  it is, sampled (talking opens and closes it). */
function talking(mouth: MouthAt, host: Host, t0: number, t1: number): number {
  const v: number[] = []
  for (let t = t0; t <= t1; t += 0.1) {
    const m = mouth(host, t)
    if (m) v.push(m.open)
  }
  if (v.length < 3) return 0
  const mean = v.reduce((a, b) => a + b, 0) / v.length
  return Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length)
}

/** Who said `line`: the host whose mouth moves most through it. */
export function speakerOf(line: Said, mouth: MouthAt): Host | null {
  const h = talking(mouth, 'husky', line.start, line.end)
  const f = talking(mouth, 'fox', line.start, line.end)
  if (Math.max(h, f) < 0.02) return null
  return h > f ? 'husky' : 'fox'
}

/** The emotion a line's words call for, and the bit that called it. */
export function emotionOf(text: string): { id: EmotionId; word: string } | null {
  const low = text.toLowerCase()
  let best: { id: EmotionId; word: string; at: number } | null = null
  for (const e of EMOTIONS)
    for (const w of e.words) {
      const at = low.indexOf(w)
      // (the first one said wins; a longer word over a shorter one at the same place)
      if (at >= 0 && (!best || at < best.at || (at === best.at && w.length > best.word.length))) best = { id: e.id, word: w, at }
    }
  return best && { id: best.id, word: best.word }
}

/** The bubble's words: the line itself when it's short, else the template's. */
export function bubbleWords(line: string, e: Emotion): string {
  const t = line.trim().replace(/[，。,.]+$/, '')
  return t.length > 0 && t.length <= 8 ? t : e.say
}

export interface PickOptions {
  /** the clip's span (s) */
  start: number
  end: number
  /** at least this long between two beats (s) */
  gap?: number
  /** the lines' beats chosen elsewhere (Gemini, by line index), in place
   *  of the word lists; gasps are still found from the mouths */
  picks?: Map<number, Pick>
}

/** A line's beat as Gemini chose it (api/beats.ts). */
export interface Pick {
  emotion: EmotionId
  host: Host
  say: string
}

/** Asks Gemini (api/beats.ts) which lines get a beat. Throws with a
 *  message to show when it can't. */
export async function askGemini(lines: Said[], mouth: MouthAt): Promise<Map<number, Pick>> {
  const res = await fetch('/api/beats', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ lines: lines.map((l) => ({ ...l, who: speakerOf(l, mouth) })) }),
  })
  const data = (await res.json().catch(() => ({}))) as { picks?: ({ line: number } & Pick)[]; error?: string }
  if (!res.ok || !data.picks) throw new Error(data.error ?? `Gemini couldn't be reached (${res.status})`)
  return new Map(data.picks.filter((p) => EMOTIONS.some((e) => e.id === p.emotion)).map((p) => [p.line, { emotion: p.emotion, host: p.host, say: p.say }]))
}

/** Where the hosts get a beat: lines whose words call for an emotion (on
 *  whoever said them), and gasps — a mouth suddenly wide open with no
 *  line about — as shocked. Spaced out, the stronger cue first. */
export function pickBeats(lines: Said[], mouth: MouthAt, o: PickOptions): Beat[] {
  const gap = o.gap ?? 3
  const cands: (Beat & { score: number })[] = []
  lines.forEach((line, i) => {
    const pick = o.picks?.get(i)
    const hit = o.picks ? pick && { id: pick.emotion, word: '' } : emotionOf(line.text)
    if (!hit) return
    const host = pick?.host ?? speakerOf(line, mouth) ?? 'fox'
    const e = emotion(hit.id)
    // (on the word: about where in the line it's said; mid-line for Gemini's)
    const frac = hit.word ? Math.min(0.8, line.text.toLowerCase().indexOf(hit.word) / Math.max(1, line.text.length)) : 0.5
    const at = Math.min(line.end - 0.2, line.start + (line.end - line.start) * frac + 0.2)
    cands.push({ emotion: hit.id, host, at: Math.max(line.start, at), say: pick?.say || bubbleWords(line.text, e), line, score: 2 })
  })
  // gasps: a mouth open much wider than it's been just before, outside the lines said
  const spoken = (t: number) => lines.some((l) => t >= l.start - 0.3 && t <= l.end + 0.3)
  for (const host of ['husky', 'fox'] as Host[]) {
    let base: number | null = null
    for (let t = o.start; t < o.end; t += 0.1) {
      const m = mouth(host, t)
      if (!m) continue
      base = base === null ? m.open : base * 0.9 + m.open * 0.1
      if (m.open > 0.55 && m.open > base * 2.2 && !spoken(t)) {
        cands.push({ emotion: 'shocked', host, at: t, say: emotion('shocked').say, line: null, score: 1 })
        t += gap
        base = null
      }
    }
  }
  cands.sort((a, b) => b.score - a.score || a.at - b.at)
  const out: Beat[] = []
  for (const c of cands) {
    if (c.at < o.start || c.at > o.end - 0.5) continue
    if (out.some((b) => Math.abs(b.at - c.at) < gap)) continue
    const { score: _, ...beat } = c
    out.push(beat)
  }
  return out.sort((a, b) => a.at - b.at)
}
