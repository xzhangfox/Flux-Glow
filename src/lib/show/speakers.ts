import type { Host } from './avatars'
import { speakerOf, voiceHosts, voicesOf, type FaceAt, type Said } from './emotions'

// Who says each caption line, for the little avatar in front of it: with
// animal heads worn, the head of whoever says it (by voice, matched to the
// heads by whose mouth moves; else by the mouths alone); without, one emoji
// per voice heard. A line nobody can be told for keeps the speaker of the
// line just before it when it follows close on, else gets none.

/** The emoji given to the voices heard, in the order they first talk. */
export const VOICE_EMOJI = ['😎', '🤓', '🥸', '🤠', '😺', '👻']
/** Emoji to pick from for a speaker (the panel). */
export const SPEAKER_EMOJI = [...VOICE_EMOJI, '🐶', '🐱', '🐼', '🐸', '🐯', '🦄', '🤖', '👽', '😈', '🧐', '🥳', '😴']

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
 *  a mis-hear than a person), their number in the order they first talk. */
function voiceRanks(lines: Said[], most: number): { of: number[]; rank: Map<number, number> } {
  const { of, talk } = voicesOf(lines)
  const top = new Set(talk.map((t, v) => [t, v]).filter(([t]) => t >= 1.5).sort((x, y) => y[0] - x[0]).slice(0, most).map(([, v]) => v))
  const rank = new Map<number, number>()
  of.forEach((v) => top.has(v) && !rank.has(v) && rank.set(v, rank.size))
  return { of, rank }
}
