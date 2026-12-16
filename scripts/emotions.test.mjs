import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emotionOf, pickBeats, speakerOf, bubbleWords, emotion } from '../src/lib/show/emotions.ts'

// mouths: the fox talks from 0–2 s and 3–4.5 s, the husky 2–3 s; the husky gasps at 7 s
const mouth = (host, t) => {
  const talk = host === 'fox' ? (t < 2 || (t >= 3 && t < 4.5)) : t >= 2 && t < 3
  if (host === 'husky' && t >= 7 && t < 7.6) return { open: 0.9, wide: 0.8 }
  return { open: talk ? 0.15 + 0.15 * Math.sin(t * 25) : 0.05, wide: 0.6 }
}

test('words pick the emotion', () => {
  assert.equal(emotionOf('哈哈哈哈笑死我了').id, 'lol')
  assert.equal(emotionOf('真的假的').id, 'shocked')
  assert.equal(emotionOf('行吧随便你').id, 'eyeroll')
  assert.equal(emotionOf('今天天气不错'), null)
  assert.equal(emotionOf('OMG no way').id, 'shocked')
})

test('the speaker is whoever moves their mouth', () => {
  assert.equal(speakerOf({ text: '', start: 0.2, end: 1.8 }, mouth), 'fox')
  assert.equal(speakerOf({ text: '', start: 2.1, end: 2.9 }, mouth), 'husky')
})

test('short lines become the bubble, long ones use the template words', () => {
  assert.equal(bubbleWords('真的假的', emotion('shocked')), '真的假的')
  assert.equal(bubbleWords('你知道吗我昨天去了一个特别远的地方', emotion('shocked')), '啊？！')
})

test('beats: from lines and gasps, spaced out', () => {
  const lines = [
    { text: '你知道吗我昨天中奖了', start: 0.2, end: 1.6 },
    { text: '真的假的', start: 2.1, end: 2.9 },
    { text: '哈哈哈哈笑死我了', start: 3.0, end: 4.4 },
  ]
  const beats = pickBeats(lines, mouth, { start: 0, end: 10 })
  // the husky's 真的假的 and the gasp at 7 s; the laugh is too close to the first (3 s apart)
  assert.deepEqual(beats.map((b) => [b.emotion, b.host]), [['shocked', 'husky'], ['shocked', 'husky']])
  assert.ok(beats[1].at >= 6.9 && beats[1].at <= 7.2, `gasp at ${beats[1].at}`)
  // closer spacing lets the laugh in, on the fox
  const more = pickBeats(lines, mouth, { start: 0, end: 10, gap: 0.5 })
  assert.ok(more.some((b) => b.emotion === 'lol' && b.host === 'fox'))
})

test("Claude's picks replace the word lists, and can name the listener", () => {
  const lines = [
    { text: '你知道吗我昨天中奖了', start: 0.2, end: 1.6 },
    { text: '哈哈哈哈笑死我了', start: 5.0, end: 6.4 },
  ]
  const picks = new Map([[0, { emotion: 'shocked', host: 'husky', say: '啥？！' }]])
  const beats = pickBeats(lines, mouth, { start: 0, end: 10, picks })
  // line 0 picked for the husky (the listener); line 1 not picked, though its words would match
  assert.deepEqual(beats.filter((b) => b.line).map((b) => [b.emotion, b.host, b.say]), [['shocked', 'husky', '啥？！']])
})

test('the beats endpoint checks what it gets before calling Claude', async () => {
  const { POST } = await import('../api/beats.ts')
  delete process.env.ANTHROPIC_API_KEY
  const call = (body, origin) => POST(new Request('https://glow.test/api/beats', { method: 'POST', headers: origin ? { origin } : {}, body: JSON.stringify(body) }))
  assert.equal((await call({ lines: [] })).status, 400)
  assert.equal((await call({ lines: [{ text: 'x', start: 'a', end: 1 }] })).status, 400)
  assert.equal((await call({ lines: [{ text: 'x', start: 0, end: 1 }] }, 'https://evil.test')).status, 403)
  const res = await call({ lines: [{ text: 'x', start: 0, end: 1 }] }, 'https://glow.test')
  assert.equal(res.status, 503)
  assert.match((await res.json()).error, /ANTHROPIC_API_KEY/)
})
