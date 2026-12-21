import type { Host } from './avatars'
import { emotionOf, speakerOf, voiceHosts, voicesOf, type EmotionId, type FaceAt, type Said } from './emotions'

// Who says each caption line, for the little avatar in front of it: with
// animal heads worn, the head of whoever says it (by voice, matched to the
// heads by whose mouth moves; else by the mouths alone); without, one emoji
// per voice heard. A line nobody can be told for keeps the speaker of the
// line just before it when it follows close on, else gets none.

/** Emoji faces that change with the mood, one family per speaker: its
 *  calm face (the speaker's emoji, as `who`), then its face for each mood. */
export const FACE_FAMILIES: Record<string, Partial<Record<EmotionId, string>>> = {
  '🙂': { lol: '😂', shocked: '😱', scared: '😨', sob: '😭', eyeroll: '🙄', speechless: '😑', shy: '😳', shrink: '🫣', extra: '😏' },
  '😺': { lol: '😹', shocked: '🙀', scared: '🙀', sob: '😿', eyeroll: '😾', speechless: '😼', shy: '😽', shrink: '😿', extra: '😼' },
  '🐵': { lol: '🙊', shocked: '🙊', scared: '🙈', sob: '🙈', shy: '🙈', shrink: '🙈' },
}

/** The emoji given to the voices heard, in the order they first talk (the
 *  first three's faces change with the mood). */
export const VOICE_EMOJI = ['🙂', '😺', '🐵', '🤓', '🤠', '👻']
/** Emoji to pick from for a speaker (the panel). */
export const SPEAKER_EMOJI = [...VOICE_EMOJI, '😎', '🥸', '🐶', '🐼', '🐸', '🐯', '🦄', '🤖', '👽', '😈', '🧐', '🥳']

// what the speech model hears in a voice, as the show's moods
const HEARD: Record<string, EmotionId> = { HAPPY: 'lol', SAD: 'sob', ANGRY: 'eyeroll', DISGUSTED: 'eyeroll', FEARFUL: 'scared', SURPRISED: 'shocked', Laughter: 'lol', Cry: 'sob' }

/** The mood of a caption line, for its avatar's face: the words first (they
 *  say most: 无语, 笑死, 吓死…), then a laugh or a cry heard, then the
 *  mood heard in the voice, then a line asked or cried out (？！). None:
 *  calm. */
export function moodOf(l: { text: string; mood?: string; event?: string }): EmotionId | null {
  return emotionOf(l.text)?.id ?? (l.event ? HEARD[l.event] : undefined) ?? (l.mood ? HEARD[l.mood] : undefined) ?? (/[？?][！!]|[！!][？?]/.test(l.text) ? 'shocked' : null)
}

/** The face to show for speaker `who` in `mood`: a host's reaction (its
 *  id in REACTIONS), or an emoji of the speaker's family. */
export function faceOf(who: string, mood: EmotionId | null | undefined, hosts: readonly string[]): { reaction: string } | { emoji: string } {
  if (hosts.includes(who)) return { reaction: mood ? `${who}-${mood}` : who }
  return { emoji: (mood && FACE_FAMILIES[who]?.[mood]) || who }
}

const FOLLOWS = 1.2 // (s: a line this soon after the last, print-less, is the same speaker)

/** The avatar for each line: a host (the head they wear), an emoji, or ''
 *  (none). All '' when fewer than two speakers are heard: one person
 *  talking needs no avatars. */
export function speakersOf(lines: Said[], face: FaceAt | null, cast: Host[]): string[] {
  const out: string[] = lines.map(() => '')
  if (cast.length && face) {
    if (cast.length < 2) return out
    const byVoice = voiceHosts(lines, face, cast)
    lines.forEach((l, i) => (out[i] = byVoice.get(l) ?? speakerOf(l, face, cast) ?? ''))
    if (!out.some(Boolean)) {
      // (the mouths can't tell, so a guess, to fix by hand: the voices
      // that talk most, in the order they first talk, are the heads left
      // to right)
      const { of, rank } = voiceRanks(lines, cast.length)
      lines.forEach((_, i) => {
        const r = rank.get(of[i])
        if (r !== undefined) out[i] = cast[r]
      })
    }
  } else {
    const { of, rank } = voiceRanks(lines, VOICE_EMOJI.length)
    lines.forEach((_, i) => {
      const r = rank.get(of[i])
      if (r !== undefined) out[i] = VOICE_EMOJI[r]
    })
  }
  for (let i = 1; i < lines.length; i++) if (!out[i] && out[i - 1] && lines[i].start - lines[i - 1].end < FOLLOWS) out[i] = out[i - 1]
  return new Set(out.filter(Boolean)).size < 2 ? out.map(() => '') : out
}

/** The voices in the lines (voicesOf), and for the `most` that talk most
 *  (each for at least a second and a half: less is more likely a cough or
 *  a mis-hear than a person), their number in the order they first talk.
 *  A line of some other voice whose print is still like one of those
 *  voices (a cold, a shout, a laugh changes how someone sounds) is put
 *  with the one it's most like. */
function voiceRanks(lines: Said[], most: number): { of: number[]; rank: Map<number, number> } {
  const { of, talk } = voicesOf(lines)
  const top = new Set(talk.map((t, v) => [t, v]).filter(([t]) => t >= 1.5).sort((x, y) => y[0] - x[0]).slice(0, most).map(([, v]) => v))
  const rank = new Map<number, number>()
  of.forEach((v) => top.has(v) && !rank.has(v) && rank.set(v, rank.size))
  const cents = new Map<number, number[]>()
  lines.forEach((l, i) => {
    if (!rank.has(of[i])) return
    const c = cents.get(of[i])
    cents.set(of[i], c ? c.map((x, j) => x + l.voice![j]) : [...l.voice!])
  })
  const fixed = of.map((v, i) => {
    const p = lines[i].voice
    if (v < 0 || rank.has(v) || !p) return v
    let best = v, bc = 0.35
    for (const [u, c] of cents) {
      const s = cos(p, c)
      if (s > bc) [best, bc] = [u, s]
    }
    return best
  })
  return { of: fixed, rank }
}

const cos = (a: number[], b: number[]) => {
  let d = 0, x = 0, y = 0
  for (let i = 0; i < a.length; i++) {
    d += a[i] * b[i]
    x += a[i] * a[i]
    y += b[i] * b[i]
  }
  return d / Math.sqrt(x * y || 1)
}
