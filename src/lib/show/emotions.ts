// The show's emotions (California Disco): nine templates, each a host's
// reaction plus a talk bubble, one or two hand-picked sounds and one scene
// effect, so one tap (or the auto edit) drops in a whole matching beat.
// Everything here is in the libraries already (avatars.ts REACTIONS,
// sounds.ts, scene.ts). And the auto edit's picker: where in a talk the
// hosts get one, from what's said and from their mouths.

import type { SceneKind } from '../video/scene'
import type { FaceNow } from '../video/analyze'
import type { Host } from './avatars'
import { setTokens } from '../account.ts'
import { laughs, shouts, type Sound, type Span } from './cues.ts'

export type EmotionId = 'eyeroll' | 'speechless' | 'shy' | 'shocked' | 'scared' | 'shrink' | 'lol' | 'extra' | 'sob'

export interface Emotion {
  id: EmotionId
  /** the mood (moods.ts) it's filed under */
  mood: string
  label: string
  icon: string
  /** the bubble's words when the line said isn't a short one */
  say: string
  /** more of them, taken in turn so a long episode doesn't repeat itself */
  more: string[]
  /** sound ids (SOUNDS), each at a delay (s) after the moment, and a volume */
  sounds: { id: string; at: number; volume: number }[]
  /** a scene effect, how long and how strong */
  scene: { kind: SceneKind; len: number; strength: number }
  /** more effects layered on it (camera moves, looks, particles), each at a delay (s) */
  also?: { kind: SceneKind; at: number; len: number; strength: number }[]
  /** words that call for it (lower case; Chinese and English) */
  words: string[]
}

export const EMOTIONS: Emotion[] = [
  { id: 'eyeroll', mood: 'disdain', label: 'Eye roll', icon: '🙄', say: '行吧', more: ['呵呵', '就这？', '得了吧'], sounds: [{ id: 'vinyl-scratch', at: 0, volume: 0.8 }, { id: 'swish-hard', at: 0.55, volume: 0.6 }], scene: { kind: 'vignette', len: 1.4, strength: 0.6 },
    words: ['切', '呵呵', '行吧', '随便', '得了吧', '拉倒', '就这', 'whatever', 'sure', 'ok then'] },
  { id: 'speechless', mood: 'speechless', label: 'Speechless', icon: '😑', say: '……', more: ['无语了', '我真的会谢', '离谱'], sounds: [{ id: 'crickets-night', at: 0.1, volume: 0.9 }], scene: { kind: 'mono', len: 1.8, strength: 0.7 }, also: [{ kind: 'dolly', at: 0, len: 1.8, strength: 0.6 }],
    words: ['无语', '服了', '离谱', '醉了', '绝了', '无话可说', '我不知道说什么', 'speechless', 'unbelievable'] },
  { id: 'shy', mood: 'shy', label: 'Shy', icon: '😳', say: '讨厌啦～', more: ['哎呀～', '别说了别说了', '脸红了'], sounds: [{ id: 'wink-sparkle', at: 0, volume: 0.8 }, { id: 'pop-small-bubble', at: 0.4, volume: 0.6 }], scene: { kind: 'pink', len: 2, strength: 0.7 }, also: [{ kind: 'hearts', at: 0.1, len: 1.9, strength: 0.6 }],
    words: ['害羞', '不好意思', '讨厌', '脸红', '嘿嘿', '喜欢你', '夸我', 'blush', 'stop it', 'cute'] },
  { id: 'shocked', mood: 'shock', label: 'Shocked', icon: '😱', say: '啊？！', more: ['不会吧？！', '我的天', '真的假的？！'], sounds: [{ id: 'whoosh-fast-hard', at: 0, volume: 0.6 }, { id: 'boom-hit-strong', at: 0.05, volume: 0.9 }], scene: { kind: 'zoom3', len: 1.2, strength: 0.9 }, also: [{ kind: 'flash', at: 0, len: 0.4, strength: 0.6 }],
    words: ['什么？', '什么?', '啥？', '真的假的', '天哪', '我的天', '卧槽', '不会吧', '居然', '竟然', '震惊', 'what', 'omg', 'no way', 'seriously'] },
  { id: 'scared', mood: 'horror', label: 'Scared', icon: '😨', say: '救命！', more: ['好可怕', '别吓我', '溜了溜了'], sounds: [{ id: 'cinematic-metal-massive', at: 0, volume: 0.7 }, { id: 'heartbeat-real', at: 0.5, volume: 0.9 }], scene: { kind: 'horror', len: 2, strength: 0.6 }, also: [{ kind: 'tremble', at: 0.2, len: 1.6, strength: 0.7 }],
    words: ['吓', '害怕', '可怕', '救命', '恐怖', '吓死', '好怕', 'scary', 'scared', 'help'] },
  { id: 'shrink', mood: 'awkward', label: 'Shrink', icon: '🫣', say: '我错了…', more: ['我闭嘴', '对不起嘛', '算我输'], sounds: [{ id: 'sad-trombone', at: 0, volume: 0.7 }], scene: { kind: 'vignette', len: 1.6, strength: 0.8 }, also: [{ kind: 'tremble', at: 0, len: 1.4, strength: 0.4 }],
    words: ['对不起', '我错了', '不敢', '怂', '算了算了', '饶了我', 'sorry', 'my bad'] },
  { id: 'lol', mood: 'lol', label: 'LOL', icon: '😂', say: '笑死', more: ['哈哈哈哈', '绷不住了', '笑不活了', '救命好好笑', '笑到头掉'], sounds: [{ id: 'badumtss', at: 0, volume: 0.8 }], scene: { kind: 'laugh', len: 2.2, strength: 0.8 },
    words: ['哈哈', '笑死', '好笑', '绷不住', '太逗', '乐死', 'lol', 'haha', 'funny', 'hilarious'] },
  { id: 'extra', mood: 'smug', label: 'Extra', icon: '💅', say: '本宫知道了', more: ['不愧是我', '优雅永不过时', '高级'], sounds: [{ id: 'harp-run', at: 0, volume: 0.7 }, { id: 'shimmer-medium-bright', at: 0.4, volume: 0.5 }], scene: { kind: 'stars', len: 2, strength: 0.8 }, also: [{ kind: 'leak', at: 0, len: 2, strength: 0.6 }],
    words: ['本宫', '优雅', '高级', '精致', '美美', '不愧是我', 'fabulous', 'iconic', 'slay'] },
  { id: 'sob', mood: 'sobbing', label: 'Sobbing', icon: '😭', say: '呜呜呜', more: ['破防了', '泪目', '心疼'], sounds: [{ id: 'violin-sad', at: 0, volume: 0.8 }], scene: { kind: 'rain', len: 2.6, strength: 0.7 }, also: [{ kind: 'mono', at: 0, len: 2.6, strength: 0.5 }],
    words: ['哭', '呜', '难过', '伤心', '心疼', '太惨', '泪目', '破防', 'cry', 'sad', 'heartbroken'] },
]

export const emotion = (id: EmotionId) => EMOTIONS.find((e) => e.id === id)!

/** Words worth picking out in a caption: what the emotions listen for (not
 *  the one-character ones, which turn up everywhere), and the usual
 *  intensifiers. Lower case. */
export const KEY_WORDS = [
  ...EMOTIONS.flatMap((e) => e.words).filter((w) => (/[\u3000-\u9fff]/.test(w) ? w.length >= 2 : w.length >= 3)),
  '真的', '绝对', '从来', '永远', '千万', '一定', '超级', '第一次', 'never', 'always', 'literally', 'insane',
]

/** A line said, in the clip's seconds. */
export interface Said {
  text: string
  start: number
  end: number
  /** the speaker's voice print (captionWorker), where taken */
  voice?: number[]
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

/** A host's face at `t` (analyze.ts faceAt), or null when not seen. */
export type FaceAt = (host: Host, t: number) => FaceNow | null

/** How much each host's mouth moves over `t0..t1`: the spread of how open
 *  it is, sampled (talking opens and closes it). */
function talking(face: FaceAt, host: Host, t0: number, t1: number): number {
  const v: number[] = []
  for (let t = t0; t <= t1; t += 0.1) {
    const m = face(host, t)
    if (m) v.push(m.open)
  }
  if (v.length < 3) return 0
  const mean = v.reduce((a, b) => a + b, 0) / v.length
  return Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length)
}

/** The show's usual pair: the husky on the left, the fox on the right. */
export const DUO: Host[] = ['husky', 'fox']

/** Who said `line`: the host (of `cast`, the heads worn) whose mouth moves most through it. */
export function speakerOf(line: Said, face: FaceAt, cast: Host[] = DUO): Host | null {
  let best: Host | null = null
  let most = 0.02
  for (const h of cast) {
    const m = talking(face, h, line.start, line.end)
    if (m >= most) [best, most] = [h, m]
  }
  return best
}

/** Every order of `xs` (the cast: at most 3, so at most 6). */
const orders = <T,>(xs: T[]): T[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])))

const cos = (a: number[], b: number[]) => {
  let d = 0, x = 0, y = 0
  for (let i = 0; i < a.length; i++) {
    d += a[i] * b[i]
    x += a[i] * a[i]
    y += b[i] * b[i]
  }
  return d / Math.sqrt(x * y || 1)
}

/** The voices in the lines: each line's print joins the voice it's most
 *  like (cosine over `same`), else starts one; then each line is placed
 *  again with the voices' averages. Voice ids per line (-1: no print), and
 *  how long each voice talks (s). */
export function voicesOf(lines: Said[], same = 0.5): { of: number[]; talk: number[] } {
  let cents: number[][] = []
  const near = (v: number[]) => {
    let best = -1, bc = -Infinity
    cents.forEach((c, i) => {
      const s = cos(v, c)
      if (s > bc) [best, bc] = [i, s]
    })
    return { best, bc }
  }
  for (const l of lines) {
    if (!l.voice) continue
    const { best, bc } = near(l.voice)
    if (best >= 0 && bc >= same) cents[best] = cents[best].map((x, i) => x + l.voice![i])
    else cents.push([...l.voice])
  }
  let of: number[] = []
  for (let pass = 0; pass < 3; pass++) {
    of = lines.map((l) => (l.voice ? near(l.voice).best : -1))
    const sum = cents.map(() => null as number[] | null)
    lines.forEach((l, i) => {
      if (!l.voice) return
      const k = of[i]
      sum[k] = sum[k] ? sum[k]!.map((x, j) => x + l.voice![j]) : [...l.voice]
    })
    cents = sum.map((c, i) => c ?? cents[i])
  }
  const talk = cents.map(() => 0)
  lines.forEach((l, i) => of[i] >= 0 && (talk[of[i]] += l.end - l.start))
  return { of, talk }
}

/** Who says each line by their voice: the voices that talk most (one per
 *  host in `cast`) are the hosts, matched up by whose mouth moves while
 *  each one talks. Then every print is placed again with the hosts' voices
 *  alone (a few rounds, each voice the average of its lines): a stray
 *  cluster of one host's lines joins them. A line whose print sits about
 *  as close to two hosts' voices goes by the mouths, where they tell. Lines
 *  like no host's voice (a guest) or with no print are left out, for the
 *  mouths to tell; nothing when the mouths can't match the voices. */
export function voiceHosts(lines: Said[], face: FaceAt, cast: Host[] = DUO): Map<Said, Host> {
  const out = new Map<Said, Host>()
  const { of, talk } = voicesOf(lines)
  const top = talk.map((t, i) => [t, i]).sort((x, y) => y[0] - x[0]).map(([, i]) => i).slice(0, cast.length)
  if (top.length < cast.length) return out
  // votes[voice][host]: the lines whose mouths say that host
  const mouth = lines.map((l) => speakerOf(l, face, cast))
  const votes = new Map(top.map((v) => [v, new Map<Host, number>()]))
  lines.forEach((_, i) => {
    const row = votes.get(of[i])
    const h = row && mouth[i]
    if (row && h) row.set(h, (row.get(h) ?? 0) + 1)
  })
  // the matching of voices to hosts the mouths agree with most (a tie: none)
  const scored = orders(cast)
    .map((o) => ({ o, n: top.reduce((a, v, k) => a + (votes.get(v)!.get(o[k]) ?? 0), 0) }))
    .sort((x, y) => y.n - x.n)
  if (!scored[0].n || (scored[1] && scored[1].n === scored[0].n)) return out
  const hostOf = scored[0].o
  // the hosts' voices, refined over every print (k-means, k = the cast)
  const dim = lines.find((l) => l.voice)!.voice!.length
  let cents = top.map((v) => {
    const c = new Array<number>(dim).fill(0)
    lines.forEach((l, i) => of[i] === v && l.voice!.forEach((x, j) => (c[j] += x)))
    return c
  })
  const GUEST = 0.3 // (like no host's voice under this)
  let near: { k: number; best: number; next: number }[] = []
  for (let pass = 0; pass < 4; pass++) {
    near = lines.map((l) => {
      if (!l.voice) return { k: -1, best: 0, next: 0 }
      const sims = cents.map((c) => cos(l.voice!, c))
      const k = sims.indexOf(Math.max(...sims))
      return { k: sims[k] >= GUEST ? k : -1, best: sims[k], next: Math.max(-1, ...sims.filter((_, j) => j !== k)) }
    })
    cents = cents.map((c, k) => {
      const sum = new Array<number>(dim).fill(0)
      let n = 0
      lines.forEach((l, i) => near[i].k === k && (n++, l.voice!.forEach((x, j) => (sum[j] += x))))
      return n ? sum : c
    })
  }
  lines.forEach((l, i) => {
    const { k, best, next } = near[i]
    if (k < 0) return
    // (about as like two voices: the mouths say, where they can)
    out.set(l, best - next < 0.05 && mouth[i] ? mouth[i]! : hostOf[k])
  })
  return out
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

/** A line's beat (or a moment's): which emotion, on which host, the bubble's words. */
export interface Pick {
  emotion: EmotionId
  host: Host
  say: string
}

/** A moment worth a look: a line said, or a laugh or gasp between lines. */
export interface Moment {
  start: number
  end: number
  /** where a beat would go (s) */
  at: number
  text: string
  line: Said | null
  /** who said it, as their mouths tell */
  who: Host | null
  /** what was seen and heard: laugh, loud, and laugh/gasp/smile/brows with
   *  the host (`laugh:fox`) */
  cues: string[]
  /** the on-device pick, and how sure it is */
  rule: Pick | null
  score: number
}


/** A host's usual face over the clip, and how much it varies: to tell a
 *  smile or raised brows from their resting face. */
function usual(face: FaceAt, host: Host, t0: number, t1: number) {
  const v: Record<'smile' | 'brow' | 'open', number[]> = { smile: [], brow: [], open: [] }
  const step = Math.max(0.2, (t1 - t0) / 1500)
  for (let t = t0; t < t1; t += step) {
    const f = face(host, t)
    if (f) for (const k of ['smile', 'brow', 'open'] as const) if (Number.isFinite(f[k])) v[k].push(f[k])
  }
  const stat = (a: number[]) => {
    if (a.length < 10) return null
    a.sort((x, y) => x - y)
    const med = a[a.length >> 1]
    const dev = a.map((x) => Math.abs(x - med)).sort((x, y) => x - y)[a.length >> 1] * 1.48 || 1e-3
    return { med, dev }
  }
  return { smile: stat(v.smile), brow: stat(v.brow), open: stat(v.open) }
}

/** The moment in `t0..t1` a host's `k` is furthest above their usual, in
 *  spreads (z), or null below 2.5. */
function peak(face: FaceAt, host: Host, u: ReturnType<typeof usual>, k: 'smile' | 'brow' | 'open', t0: number, t1: number) {
  const st = u[k]
  if (!st) return null
  let best: { t: number; z: number } | null = null
  for (let t = t0; t <= t1; t += 0.1) {
    const f = face(host, t)
    const z = f ? (f[k] - st.med) / st.dev : 0
    if (z > 2.5 && (!best || z > best.z)) best = { t, z }
  }
  return best
}

/** The moments in a talk worth a beat, with the on-device pick for each:
 *  - a line whose words call for an emotion: on whoever said it;
 *  - a line followed by a laugh: LOL, on whoever laughs (else the listener);
 *  - a laugh between lines: LOL; a gasp (mouth suddenly wide open, brows up):
 *    shocked.
 *  Every line is a moment, with what was seen and heard on it, so the
 *  Gemini picker can choose others. */
export function findMoments(lines: Said[], face: FaceAt, sound: Sound | null, o: { start: number; end: number }, cast: Host[] = DUO): Moment[] {
  const HOSTS = cast
  const u = Object.fromEntries(cast.map((h) => [h, usual(face, h, o.start, o.end)])) as Record<Host, ReturnType<typeof usual>>
  // (when no one can be told: the host on the right, as in the show the fox)
  const fallback = cast[cast.length - 1]
  // the one listening to `h` (with three, the next along)
  const other = (h: Host): Host => cast[(cast.indexOf(h) + 1) % cast.length]
  const laughSpans = sound ? (sound.laughs ?? laughs(sound)) : []
  const loud = sound ? shouts(sound) : []
  const overlaps = (a: Span, t0: number, t1: number) => a.start < t1 && a.end > t0
  // who laughs: the host whose face smiles (or mouth opens) most through it
  const laugher = (sp: Span): Host | null => {
    let best: { h: Host; z: number } | null = null
    for (const h of HOSTS) {
      const z = Math.max(peak(face, h, u[h], 'smile', sp.start, sp.end)?.z ?? 0, peak(face, h, u[h], 'open', sp.start, sp.end)?.z ?? 0)
      if (z > 0 && (!best || z > best.z)) best = { h, z }
    }
    return best?.h ?? null
  }
  // each laugh goes to the line it follows: the last one begun before it
  const used = new Set<Span>()
  const laughAfter = new Map<Said, Span>()
  for (const sp of laughSpans) {
    const l = lines.filter((x) => x.start <= sp.start + 0.3 && x.end + 1.2 >= sp.start).pop()
    if (l && !laughAfter.has(l)) laughAfter.set(l, sp)
  }
  // who's talking: by voice where it tells, else by mouth
  const byVoice = voiceHosts(lines, face, cast)
  const out: Moment[] = lines.map((line) => {
    const who = byVoice.get(line) ?? speakerOf(line, face, cast)
    const cues: string[] = []
    const after = laughAfter.get(line)
    if (after) used.add(after)
    const lh = after && laugher(after)
    if (after) cues.push(lh ? `laugh:${lh}` : 'laugh')
    if (loud.some((sp) => overlaps(sp, line.start, line.end))) cues.push('loud')
    for (const h of HOSTS) {
      if (peak(face, h, u[h], 'smile', line.start, line.end + 0.8)) cues.push(`smile:${h}`)
      if (peak(face, h, u[h], 'brow', line.start, line.end + 0.8)) cues.push(`brows:${h}`)
    }
    const hit = emotionOf(line.text)
    let rule: Pick | null = null
    let score = 0
    let at = (line.start + line.end) / 2
    if (hit) {
      const e = emotion(hit.id)
      // (on the word: about where in the line it's said)
      const frac = Math.min(0.8, line.text.toLowerCase().indexOf(hit.word) / Math.max(1, line.text.length))
      at = Math.min(line.end - 0.2, line.start + (line.end - line.start) * frac + 0.2)
      rule = { emotion: hit.id, host: who ?? fallback, say: bubbleWords(line.text, e) }
      // (a word alone is weak in a long talk; a laugh or a face that agrees makes it)
      score = hit.id === 'lol' && after ? 3 : 1.2 + Math.min(0.8, cues.length * 0.4)
    } else if (after) {
      at = Math.max(line.start, after.start + 0.2)
      rule = { emotion: 'lol', host: lh ?? (who ? other(who) : fallback), say: emotion('lol').say }
      score = 2 + after.strength
    }
    // (with the laugh it got: the cold open ends on it)
    return { start: line.start, end: Math.max(line.end, after?.end ?? 0), at: Math.max(line.start, at), text: line.text, line, who, cues, rule, score }
  })
  const spoken = (t: number) => lines.some((l) => t >= l.start - 0.3 && t <= l.end + 0.3)
  // laughs between lines
  for (const sp of laughSpans) {
    if (used.has(sp)) continue
    const h = laugher(sp)
    out.push({ start: sp.start, end: sp.end, at: sp.start + 0.2, text: '', line: null, who: null, cues: [h ? `laugh:${h}` : 'laugh'], rule: { emotion: 'lol', host: h ?? fallback, say: emotion('lol').say }, score: 2 + sp.strength })
  }
  // gasps: a mouth open much wider than it's been just before (or brows shot up), outside the lines said
  for (const host of HOSTS) {
    let base: number | null = null
    for (let t = o.start; t < o.end; t += 0.1) {
      const m = face(host, t)
      if (!m) continue
      base = base === null ? m.open : base * 0.9 + m.open * 0.1
      const brows = u[host].brow && Number.isFinite(m.brow) ? (m.brow - u[host].brow!.med) / u[host].brow!.dev : 0
      if (((m.open > 0.55 && m.open > base * 2.2) || (brows > 4 && m.open > 0.3)) && !spoken(t)) {
        out.push({ start: t - 0.3, end: t + 0.7, at: t, text: '', line: null, who: null, cues: [`gasp:${host}`], rule: { emotion: 'shocked', host, say: emotion('shocked').say }, score: 1 })
        t += 3
        base = null
      }
    }
  }
  return out.filter((m) => m.at >= o.start && m.at <= o.end - 0.5).sort((a, b) => a.start - b.start)
}

/** The beats: each moment's pick (Gemini's, by moment index, when given;
 *  else the on-device one), the surer first, spaced out: `gap` s apart, the
 *  same emotion SAME_GAP apart, and at most PER_MIN a minute (tuned on a
 *  27-minute episode: 50 beats, 35 of them LOL, was too many). */
const SAME_GAP = 25
const PER_MIN = 1.2
export function beatsFrom(moments: Moment[], picks: Map<number, Pick> | null, gap = 3): Beat[] {
  const cands = moments.flatMap((m, i) => {
    const p = picks ? picks.get(i) : m.rule
    return p ? [{ m, p, score: picks ? 2 + m.cues.length / 10 : m.score }] : []
  })
  cands.sort((a, b) => b.score - a.score || a.m.at - b.m.at)
  const span = moments.length ? Math.max(...moments.map((m) => m.end)) - Math.min(...moments.map((m) => m.start)) : 0
  const most = Math.max(4, Math.round((span / 60) * PER_MIN))
  const out: Beat[] = []
  for (const { m, p } of cands) {
    if (out.length >= most) break
    if (out.some((b) => Math.abs(b.at - m.at) < gap || (b.emotion === p.emotion && Math.abs(b.at - m.at) < SAME_GAP))) continue
    out.push({ emotion: p.emotion, host: p.host, at: m.at, say: p.say || emotion(p.emotion).say, line: m.line })
  }
  out.sort((a, b) => a.at - b.at)
  // the template's words, taken in turn
  const turn = new Map<EmotionId, number>()
  for (const b of out) {
    const e = emotion(b.emotion)
    if (b.say !== e.say) continue
    const k = turn.get(b.emotion) ?? 0
    turn.set(b.emotion, k + 1)
    b.say = [e.say, ...e.more][k % (e.more.length + 1)]
  }
  return out
}

/** Where the hosts get a beat, all on the device (see findMoments). */
export const pickBeats = (lines: Said[], face: FaceAt, o: { start: number; end: number; gap?: number; sound?: Sound | null }): Beat[] =>
  beatsFrom(findMoments(lines, face, o.sound ?? null, o), null, o.gap)

/** The moments Gemini gets a frame of: the busiest (most cues, surest picks). */
export function framed(moments: Moment[], n = 24): number[] {
  return moments
    .map((m, i) => ({ i, w: m.cues.length + m.score }))
    .filter((x) => x.w > 0)
    .sort((a, b) => b.w - a.w)
    .slice(0, n)
    .map((x) => x.i)
    .sort((a, b) => a - b)
}

/** What Gemini planned after listening to the whole episode (times in the
 *  clip, from the captions): stretches to cut, each beat's setup (kept with
 *  it), where topics change, the cold open, and the shorts. */
export interface Plan {
  dull: [number, number][]
  /** beat moment index → where its setup starts (s) */
  setups: Map<number, number>
  topics: { at: number; title: string }[]
  hook: { span: [number, number]; title: string } | null
  shorts: Short[]
}

/** A mention worth a picture, as Gemini marked it (moment numbers). */
export type RefMark = { moment: number; kind: 'photo' | 'film' | 'mv'; subject: string; title: string; query: string; seconds: number }

type Answer = {
  picks: ({ moment: number; setup?: number } & Pick)[]
  refs?: RefMark[]
  plan?: { dull: Idx[]; topics: { from: number; title: string }[]; hook: (Idx & { title: string }) | null; shorts: (Idx & { title: string })[] }
}
type Idx = { from: number; to: number }

const hex = async (b: BufferSource) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('')

/** Asks Gemini (api/beats.ts) which moments get a beat, with frames of
 *  some (index into `moments`, base64 JPEG); given the episode's sound
 *  (`listen`: the file and its start in the clip, s), it listens to all of
 *  it and plans the edit too. The same question twice (same clip, same
 *  captions) is answered from this browser's memory, unpaid. Throws with a
 *  message to show when it can't. */
export async function askGemini(
  moments: Moment[],
  frames: { moment: number; jpeg: string }[],
  listen?: { audio: Blob; t0: number },
  cast: Host[] = DUO,
): Promise<{ picks: Map<number, Pick>; plan: Plan | null; refs: RefMark[] }> {
  const duo = cast.join() === DUO.join()
  const meta = JSON.stringify({
    moments: moments.map((m) => ({ text: m.text, start: +m.start.toFixed(2), end: +m.end.toFixed(2), who: m.who, cues: m.cues })),
    frames,
    ...(listen ? { t0: +listen.t0.toFixed(3) } : {}),
    // (who's in it, left to right, when not the usual pair)
    ...(duo ? {} : { cast }),
  })
  const key = 'glow_beats:' + (await hex(new TextEncoder().encode(meta))) + (listen ? ':' + (await hex(await listen.audio.arrayBuffer())).slice(0, 16) : '')
  let got: Answer | null = null
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? 'null')
    // (remembered from before plans: just the picks)
    got = Array.isArray(kept) ? { picks: kept } : kept
  } catch {
    got = null
  }
  if (!got) {
    let init: RequestInit
    if (listen) {
      const form = new FormData()
      form.append('meta', meta)
      form.append('audio', listen.audio)
      init = { method: 'POST', body: form }
    } else init = { method: 'POST', headers: { 'content-type': 'application/json' }, body: meta }
    const res = await fetch('/api/beats', init)
    const data = (await res.json().catch(() => ({}))) as Partial<Answer> & { tokens?: number; error?: string }
    if (!res.ok || !data.picks) throw new Error(data.error ?? `Gemini couldn't be reached (${res.status})`)
    got = { picks: data.picks, plan: data.plan, refs: data.refs ?? [] }
    if (typeof data.tokens === 'number') setTokens(data.tokens)
    try {
      localStorage.setItem(key, JSON.stringify(got))
    } catch {
      /* (full: just not remembered) */
    }
  }
  const picks = new Map(got.picks.filter((p) => EMOTIONS.some((e) => e.id === p.emotion) && moments[p.moment] && cast.includes(p.host)).map((p) => [p.moment, { emotion: p.emotion, host: p.host, say: p.say }]))
  return { picks, plan: got.plan ? planOf(moments, got.picks, got.plan) : null, refs: (got.refs ?? []).filter((r) => moments[r.moment]) }
}

/** Gemini's plan (in moment numbers) as times in the clip. */
export function planOf(moments: Moment[], picks: Answer['picks'], p: NonNullable<Answer['plan']>): Plan {
  const at = (i: number) => moments[i]
  const ok = (x: Idx) => at(x.from) && at(x.to) && x.from <= x.to
  const setups = new Map(picks.filter((x) => x.setup !== undefined && at(x.setup) && at(x.moment)).map((x) => [x.moment, at(x.setup!).start]))
  // (a cold open up to 6 s long, ending on the reaction)
  let hook: Plan['hook'] = null
  if (p.hook && ok(p.hook)) {
    const b = at(p.hook.to).end + 0.4
    hook = { span: [Math.max(at(p.hook.from).start - 0.2, b - 6), b], title: p.hook.title }
  }
  return {
    // (whole stretches only: nothing under 2 s, as pauses are cut anyway)
    dull: p.dull.filter(ok).map((x) => [at(x.from).start, at(x.to).end] as [number, number]).filter(([a, b]) => b - a >= 2),
    setups,
    topics: p.topics.filter((x) => at(x.from)).map((x) => ({ at: at(x.from).start, title: x.title })),
    hook,
    shorts: p.shorts.filter(ok).map((x, i) => ({ start: Math.max(0, at(x.from).start - 0.2), end: at(x.to).end + 0.5, title: x.title || null, score: p.shorts.length - i })),
  }
}

/** The cold open: the strongest beat's moment, with the line and its
 *  reaction around it (2.5–5 s; null: no beat). */
export function hookOf(moments: Moment[], beats: Beat[]): [number, number] | null {
  let best: { m: Moment; w: number } | null = null
  for (const b of beats) {
    const m = moments.find((x) => Math.abs(x.at - b.at) < 1e-6)
    if (!m) continue
    // (a laugh heard is the surest sign it landed)
    const w = m.score + m.cues.length * 0.3 + (m.cues.some((c) => c.startsWith('laugh')) ? 1 : 0)
    if (!best || w > best.w) best = { m, w }
  }
  if (!best) return null
  const { m } = best
  // the line and the reaction to it, ending on the laugh: from the line's
  // start, or as near it as 5 s allows
  const b = Math.max(m.end, m.at + 2.2) + 0.3
  const a = Math.max(0, Math.min((m.line?.start ?? m.at - 1) - 0.3, b - 4), b - 5)
  return [a, b]
}

/** The cold open's title: the line in it that lands (one with a key word,
 *  else the longest), quoted and cut to about 14 characters (6 words) so it
 *  reads at a glance. null when nothing is said in it. */
export function hookText(lines: Said[], hook: [number, number]): string | null {
  const said = lines.filter((l) => l.start < hook[1] && l.end > hook[0] && l.text.trim())
  if (!said.length) return null
  const hot = said.filter((l) => KEY_WORDS.some((w) => l.text.toLowerCase().includes(w)))
  const l = (hot.length ? hot : said).reduce((a, b) => (b.text.length > a.text.length ? b : a))
  const t = l.text.trim().replace(/[，。！？,.!?\s]+$/, '')
  const cjk = /[\u3000-\u9fff]/.test(t)
  const words = t.split(/\s+/)
  const cut = cjk ? (t.length > 14 ? t.slice(0, 13) + '…' : t) : words.length > 6 ? words.slice(0, 6).join(' ') + '…' : t
  return cjk ? `「${cut}」` : `“${cut}”`
}

/** A few seconds of mood music, and what in the talk calls for it. */
export const MOOD_MUSIC: { id: string; words: string[]; after?: EmotionId[] }[] = [
  { id: 'bgm-romance', words: ['恋爱', '喜欢', '约会', '表白', '浪漫', '初恋', '心动', '暗恋', '男朋友', '女朋友', '对象', '结婚', '求婚', '在一起', 'crush', 'romantic', 'date', 'in love'] },
  { id: 'bgm-suspense', after: ['scared'], words: ['突然', '没想到', '秘密', '真相', '那天晚上', '你猜', 'suddenly', 'turns out', 'secret', 'guess what'] },
  { id: 'bgm-epic', words: ['冲', '赢了', '太强了', '燃', '牛逼', '第一名', '成功了', '做到了', '厉害', '逆袭', 'we won', "let's go", 'legend'] },
  { id: 'bgm-comedy', words: ['偷偷', '假装', '翻车', '丢人', '社死', '尴尬死', 'awkward', 'sneak', 'pretend'] },
]

/** Where the auto edit lays mood music: after a beat that calls for it
 *  (scared → suspense), or where the talk turns to it (love, a story's
 *  twist, a win, a mishap). Romance only ever comes from the talk: the two
 *  hosts are buddies, so a shy beat never gets love music. At most one every `gap` s and
 *  not over a beat's own sounds. */
export function moodMusic(lines: Said[], beats: { at: number; emotion: EmotionId }[], gap = 60): { id: string; at: number }[] {
  const want: { id: string; at: number; rank: number }[] = []
  for (const b of beats) {
    const m = MOOD_MUSIC.find((x) => x.after?.includes(b.emotion))
    if (m) want.push({ id: m.id, at: b.at + 0.3, rank: 0 })
  }
  for (const l of lines) {
    const t = l.text.toLowerCase()
    const m = MOOD_MUSIC.find((x) => x.words.some((w) => t.includes(w)))
    if (m && !beats.some((b) => Math.abs(b.at - l.start) < 2)) want.push({ id: m.id, at: l.start, rank: 1 })
  }
  want.sort((a, b) => a.rank - b.rank || a.at - b.at)
  const out: { id: string; at: number }[] = []
  for (const w of want) if (out.every((o) => Math.abs(o.at - w.at) >= gap)) out.push({ id: w.id, at: w.at })
  return out.sort((a, b) => a.at - b.at)
}

/** A short clip cut from the episode for 9:16: its span (s) and title. */
export interface Short {
  start: number
  end: number
  title: string | null
  score: number
}

/** The episode's best stretches as shorts (`min`–`max` s, at most `count`,
 *  not overlapping): each ends just after a reaction lands, and starts at a
 *  line, after a pause where one comes in time, so it opens on a thought;
 *  scored by how much lands in it (laughs count most). Best first. */
export function shortsOf(moments: Moment[], beats: Beat[], lines: Said[], o: { count?: number; min?: number; max?: number } = {}): Short[] {
  const { count = 5, min = 20, max = 55 } = o
  const weighed = beats.flatMap((b) => {
    const m = moments.find((x) => Math.abs(x.at - b.at) < 1e-6)
    return m ? [{ m, w: m.score + m.cues.length * 0.3 + (m.cues.some((c) => c.startsWith('laugh')) ? 1 : 0) }] : []
  })
  const said = lines.filter((l) => l.text.trim())
  const cands: Short[] = []
  for (const { m } of weighed) {
    const end = Math.max(m.end, m.at + 2.2) + 1
    let best: Short | null = null
    for (let i = 0; i < said.length; i++) {
      const s = said[i].start
      if (s > end - min) break
      if (s < end - max) continue
      // (a pause before it: a new thought)
      const pause = i === 0 ? 2 : s - said[i - 1].end
      const inside = weighed.filter((x) => x.m.at >= s && x.m.at <= end).reduce((a, x) => a + x.w, 0)
      const score = inside + Math.min(1, pause) * 0.8
      if (!best || score > best.score) best = { start: Math.max(0, s - 0.2), end, title: null, score }
    }
    if (best) cands.push(best)
  }
  cands.sort((a, b) => b.score - a.score)
  const out: Short[] = []
  for (const c of cands) {
    if (out.length >= count) break
    if (out.some((x) => c.start < x.end && c.end > x.start)) continue
    out.push({ ...c, title: hookText(lines, [c.start, c.end]) })
  }
  return out
}
