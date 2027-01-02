import type { Overlay } from '../video/overlays'

// What's being said, as a second witness to the faces in a video: an
// animal head picks its look from its wearer's face (ar/faceDrive.ts), and
// where the clip has captions, the words said at that very moment — and how
// the speech model heard them said: happy, sad, angry, a laugh, a sob —
// back the face up or make it prove itself.

export interface MoodHint {
  /** How much what's said speaks for each mood, 0..1. */
  says: { joy: number; anger: number; sorrow: number; surprise: number }
  /** A laugh or a sob heard from them (not only words), 0..1. */
  laughing: number
  crying: number
}
type Mood = keyof MoodHint['says']

/** A caption line: its words, when, whose (a host's id, an emoji per voice,
 *  or none), and what the speech model heard in the voice. */
export interface SaidLine {
  text: string
  start: number
  end: number
  who?: string
  mood?: string
  event?: string
}

// (not the words people say with any face: 真的, 好, 喜欢, what)
const WORDS: Record<Mood, RegExp> = {
  joy: /哈哈|嘻嘻|嘿嘿|笑死|好笑|笑哭|笑不活|绷不住|太逗|乐死|开心|高兴|快乐|太好了|太棒|好棒|好耶|爽|幸福|激动|恭喜|中奖|(?:^|[^a-z])(?:lol|lmao|ha(?:ha)+|funny|hilarious|happy|yay|awesome|amazing|so glad|love (?:it|this|that))(?![a-z])/gi,
  anger: /气死|生气|火大|发火|愤怒|烦死|好烦|太烦|烦人|讨厌|可恶|混蛋|(?<![打摇翻])滚(?![动烫圆床筒轮])|闭嘴|凭什么|过分|欺负人|受够|忍不了|恶心|有病吧|神经病|(?:^|[^a-z])(?:angry|furious|pissed|mad at|hate|shut up|how dare|sick of|ridiculous|damn)(?![a-z])/gi,
  sorrow: /哭|呜呜|难过|伤心|难受|委屈|心疼|心痛|心碎|太惨|好惨|可怜|泪|破防|崩溃|绝望|舍不得|遗憾|想念|去世|走了以后|分手|失恋|(?:^|[^a-z])(?:cry(?:ing)?|cried|sad|heartbroken|tears?|devastated|miss (?:him|her|them|you)|passed away|broke up|lonely)(?![a-z])/gi,
  surprise: /什么[？?！!]|啥[？?！!]|啊[？?][！!]?|真的假的|天哪|天啊|我的天|卧槽|我去[！!]|不会吧|不是吧|怎么可能|居然|竟然|震惊|吓|(?:^|[^a-z])(?:omg|oh my god|no way|seriously|what[？?！!]|shocked|can'?t believe)(?![a-z])/gi,
}
/** Words that take a feeling back when they come just before it (不开心,
 *  没生气, 别哭, not happy). */
const NOT = /(?:不是|不|没有|没|别|不要|不用|不太|不怎么|(?:not|never|don'?t|didn'?t|isn'?t|wasn'?t|no)(?: \w+)?\s*)$/i
/** …but not in these, which only look like it. */
const NOT_NOT = /(?:要不|是不|好不|差点没|特别|个别|区别|忍不住|受不了|绷不住|能不)$/

// What the speech model hears (SenseVoice), as moods.
const HEARD: Record<string, Mood> = { HAPPY: 'joy', SAD: 'sorrow', ANGRY: 'anger', DISGUSTED: 'anger', SURPRISED: 'surprise', FEARFUL: 'surprise' }

/** What a line's words say of the speaker's mood, and how they were said. */
export function moodsIn(l: { text: string; mood?: string; event?: string }): MoodHint {
  const says = { joy: 0, anger: 0, sorrow: 0, surprise: 0 }
  // (笑哭了, 笑到流泪, 笑死: laughing, whatever else the words are)
  const laughed = /笑[^，。！？,.!?]{0,3}(?:哭|泪|死|疯|崩)|哭笑不得|lmao|crying laughing/i.test(l.text)
  for (const m of Object.keys(WORDS) as Mood[]) {
    for (const hit of l.text.matchAll(WORDS[m])) {
      const before = l.text.slice(0, hit.index + (/^[^a-z]/i.test(hit[0]) && /[a-z]/i.test(hit[0]) ? 1 : 0))
      if (NOT.test(before) && !NOT_NOT.test(before)) {
        // (不开心 isn't happy, it's a little sad; 没生气, 别哭 say nothing)
        if (m === 'joy' && !/^哈|^嘻|^嘿|ha/i.test(hit[0])) says.sorrow = Math.max(says.sorrow, 0.5)
      } else says[m] = Math.max(says[m], 0.65)
    }
  }
  if (laughed) {
    says.joy = Math.max(says.joy, 0.8)
    says.sorrow = 0
  }
  // The voice: agreeing with the words, surer still; by itself, a little
  // less than words (it's one mood for the whole stretch).
  const voice = l.mood ? HEARD[l.mood] : undefined
  if (voice) says[voice] = Math.min(1, says[voice] ? says[voice] + 0.3 : 0.5)
  const laughing = l.event === 'Laughter' ? 1 : 0
  const crying = l.event === 'Cry' ? 1 : 0
  if (laughing) {
    says.joy = 1
    says.sorrow *= 0.3
    says.anger *= 0.5
  }
  if (crying) {
    says.sorrow = 1
    says.joy *= 0.3
  }
  return { says, laughing, crying }
}

/** The caption lines on a clip (as they now stand: words fixed by hand,
 *  speakers changed, lines taken off), a line's bursts put together again. */
export function saidOf(overlays: readonly Overlay[]): SaidLine[] {
  const by = new Map<number | string, SaidLine>()
  for (const o of overlays) {
    if (!o.caption || o.src.type !== 'text') continue
    const k = o.line ?? `o${o.id}`
    const l = by.get(k)
    if (l) {
      const first = o.start < l.start
      l.text = first ? o.src.text + l.text : l.text + (/[a-z]$/i.test(l.text) ? ' ' : '') + o.src.text
      l.start = Math.min(l.start, o.start)
      l.end = Math.max(l.end, o.end)
    } else by.set(k, { text: o.src.text, start: o.start, end: o.end, who: o.src.who, ...o.heard })
  }
  return [...by.values()].sort((a, b) => a.start - b.start)
}

/** A face readies itself a little before the words, and a feeling outlasts
 *  them (s). */
const BEFORE = 0.35
const AFTER = 0.8

/** What's said around each moment, and by whom. */
export class Dialogue {
  private lines: (SaidLine & { hint: MoodHint })[]
  /** How many people are on screen in the clip (one: whatever's said, they
   *  say). */
  private people: number

  constructor(lines: SaidLine[], people: number) {
    this.lines = lines.map((l) => ({ ...l, hint: moodsIn(l) })).filter((l) => l.hint.laughing || l.hint.crying || Object.values(l.hint.says).some((x) => x > 0))
    this.people = people
  }

  /** What `t` (s) has to say about the person wearing head `host`:
   *  undefined when nothing. */
  at(t: number, host: string | null): MoodHint | undefined {
    let out: MoodHint | undefined
    for (const l of this.lines) {
      if (l.start - BEFORE > t) break
      if (l.end + AFTER < t) continue
      // (fading in and out with the line)
      const near = t < l.start ? 1 - (l.start - t) / BEFORE : t > l.end ? 1 - (t - l.end) / AFTER : 1
      // Theirs, or someone else's: the others tend to laugh, cry and gasp
      // along, so it still counts a little — but their anger is their own.
      // Not known whose: half.
      const mine = this.people <= 1 || (!!l.who && l.who === host)
      const k = near * (mine ? 1 : l.who ? 0.3 : 0.5)
      const own = near * (mine ? 1 : l.who ? 0 : 0.5)
      out ??= { says: { joy: 0, anger: 0, sorrow: 0, surprise: 0 }, laughing: 0, crying: 0 }
      for (const m of Object.keys(out.says) as Mood[]) out.says[m] = Math.max(out.says[m], (m === 'anger' ? own : k) * l.hint.says[m])
      // (a laugh heard is put on a face only when it's surely theirs)
      if (mine) {
        out.laughing = Math.max(out.laughing, near * l.hint.laughing)
        out.crying = Math.max(out.crying, near * l.hint.crying)
      }
    }
    return out
  }
}
