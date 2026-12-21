import { test } from 'node:test'
import assert from 'node:assert/strict'
import { speakersOf, VOICE_EMOJI, moodOf, faceOf } from '../src/lib/show/speakers.ts'

// two voices (prints near [1,0,0] and [0,1,0]), and a line with no print
const A = [1, 0.05, 0]
const B = [0.02, 1, 0.05]
const lines = [
  { text: '你知道吗我昨天中奖了', start: 0.2, end: 2.0, voice: A },
  { text: '真的假的', start: 2.2, end: 3.0, voice: B },
  { text: '哈哈哈哈笑死我了', start: 3.1, end: 4.8, voice: B },
  { text: '嗯', start: 5.0, end: 5.3 },
  { text: '行吧随便你', start: 6.0, end: 7.6, voice: A },
]

test('no heads worn: an emoji per voice, in the order they first talk', () => {
  const who = speakersOf(lines, null, [])
  assert.deepEqual(who, [VOICE_EMOJI[0], VOICE_EMOJI[1], VOICE_EMOJI[1], VOICE_EMOJI[1], VOICE_EMOJI[0]])
})

test('heads worn: the head of whoever moves their mouth with that voice', () => {
  // the husky (left) talks while voice B does, the fox while A does (and
  // through the print-less line: the mouths tell that one)
  const talkB = (t) => (t >= 2.2 && t < 4.8)
  const face = (host, t) => {
    const talk = host === 'husky' ? talkB(t) : !talkB(t)
    return { open: talk ? 0.15 + 0.15 * Math.sin(t * 25) : 0.05, wide: 0.6, smile: 0, brow: 0.3, eye: 0.25 }
  }
  assert.deepEqual(speakersOf(lines, face, ['husky', 'fox']), ['fox', 'husky', 'husky', 'fox', 'fox'])
})

test('heads worn but the mouths can tell nothing: voices to heads left to right as they first talk', () => {
  const still = () => ({ open: 0.05, wide: 0.6, smile: 0, brow: 0.3, eye: 0.25 })
  assert.deepEqual(speakersOf(lines, still, ['shiba', 'bear']), ['shiba', 'bear', 'bear', 'bear', 'shiba'])
})

test('one voice: no avatars', () => {
  const one = lines.map((l) => ({ ...l, voice: l.voice && A }))
  assert.ok(speakersOf(one, null, []).every((w) => w === ''))
})

test('a print a little off (a laugh, a shout) still goes with its voice', () => {
  const off = [0.7, 0.35, 0.3] // (unlike A enough to start a voice of its own, still nearer A than B)
  const more = [...lines, { text: '哈哈哈哈哈', start: 8, end: 9, voice: off }]
  assert.equal(speakersOf(more, null, []).at(-1), VOICE_EMOJI[0])
})

test("the avatar's face follows the mood: words first, then what the voice sounds like", () => {
  assert.equal(moodOf({ text: '笑死我了' }), 'lol')
  assert.equal(moodOf({ text: '我真的无语' }), 'speechless')
  assert.equal(moodOf({ text: '今天天气不错', mood: 'SAD' }), 'sob')
  assert.equal(moodOf({ text: '今天天气不错', event: 'Laughter' }), 'lol')
  assert.equal(moodOf({ text: '你说什么？！' }), 'shocked')
  assert.equal(moodOf({ text: '今天天气不错' }), null)
  assert.deepEqual(faceOf('fox', 'lol', ['husky', 'fox']), { reaction: 'fox-lol' })
  assert.deepEqual(faceOf('fox', null, ['husky', 'fox']), { reaction: 'fox' })
  assert.deepEqual(faceOf('🙂', 'lol', []), { emoji: '😂' })
  assert.deepEqual(faceOf('😺', 'shocked', []), { emoji: '🙀' })
  assert.deepEqual(faceOf('🤓', 'shocked', []), { emoji: '🤓' })
})
