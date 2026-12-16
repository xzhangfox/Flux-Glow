import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emotionOf, pickBeats, speakerOf, bubbleWords, emotion, findMoments, beatsFrom } from '../src/lib/show/emotions.ts'
import { soundOf, laughs, pauses } from '../src/lib/show/cues.ts'

// a steady little wobble, so the faces have a usual spread
const jit = (t, k) => 0.01 * Math.sin(t * (7 + k) + k)
// faces: the fox talks from 0–2 s and 3–4.5 s, the husky 2–3 s; the husky
// gasps at 7 s and smiles big through 5–6.2 s
const face = (host, t) => {
  const talk = host === 'fox' ? t < 2 || (t >= 3 && t < 4.5) : t >= 2 && t < 3
  const f = { open: talk ? 0.15 + 0.15 * Math.sin(t * 25) : 0.05 + jit(t, 1), wide: 0.6, smile: 0.02 + jit(t, 2), brow: 0.3 + jit(t, 3), eye: 0.25 }
  if (host === 'husky' && t >= 7 && t < 7.6) return { ...f, open: 0.9, brow: 0.5 }
  if (host === 'husky' && t >= 5 && t < 6.2) return { ...f, smile: 0.2, open: 0.4 }
  return f
}

// sound (16 kHz): talk where the lines are, a laugh (loud, 5 pulses a
// second) at 5–6.2 s, near silence elsewhere
const SR = 16000
function clip(lines, laugh) {
  const a = new Float32Array(SR * 10)
  let seed = 1
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  for (let k = 0; k < a.length; k++) {
    const t = k / SR
    let amp = 0.001
    if (lines.some((l) => t >= l.start && t < l.end)) amp = 0.05 * (0.6 + 0.4 * Math.abs(Math.sin(t * 9.1) * Math.sin(t * 3.3)))
    if (laugh && t >= laugh[0] && t < laugh[1]) amp = 0.4 * Math.max(0, Math.sin(2 * Math.PI * 5 * t)) ** 2 + 0.02
    a[k] = amp * rnd()
  }
  return a
}

test('words pick the emotion', () => {
  assert.equal(emotionOf('哈哈哈哈笑死我了').id, 'lol')
  assert.equal(emotionOf('真的假的').id, 'shocked')
  assert.equal(emotionOf('行吧随便你').id, 'eyeroll')
  assert.equal(emotionOf('今天天气不错'), null)
  assert.equal(emotionOf('OMG no way').id, 'shocked')
})

test('the speaker is whoever moves their mouth', () => {
  assert.equal(speakerOf({ text: '', start: 0.2, end: 1.8 }, face), 'fox')
  assert.equal(speakerOf({ text: '', start: 2.1, end: 2.9 }, face), 'husky')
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
  const beats = pickBeats(lines, face, { start: 0, end: 10 })
  // the husky's 真的假的 and the gasp at 7 s; the laugh is too close to the first (3 s apart)
  assert.deepEqual(beats.map((b) => [b.emotion, b.host]), [['shocked', 'husky'], ['shocked', 'husky']])
  assert.ok(beats[1].at >= 6.9 && beats[1].at <= 7.2, `gasp at ${beats[1].at}`)
  const more = pickBeats(lines, face, { start: 0, end: 10, gap: 0.5 })
  assert.ok(more.some((b) => b.emotion === 'lol' && b.host === 'fox'))
})

test('a laugh is heard, and found between the loudness pulses of talk', () => {
  const lines = [{ text: '', start: 0.2, end: 1.6 }, { text: '', start: 2.1, end: 4.4 }]
  const s = soundOf(clip(lines, [5, 6.2]), 0)
  const l = laughs(s)
  assert.equal(l.length, 1, JSON.stringify(l))
  assert.ok(l[0].start >= 4.8 && l[0].start <= 5.3 && l[0].end >= 5.9, JSON.stringify(l[0]))
  // no laugh in talk alone
  assert.equal(laughs(soundOf(clip(lines, null), 0)).length, 0)
  // the pauses: 1.6–2.1 is too short; 6.2–10 is one
  const p = pauses(s, 1.2)
  assert.ok(p.some((x) => x.start >= 6.1 && x.start <= 6.4 && x.end >= 9.9), JSON.stringify(p))
  assert.ok(!p.some((x) => x.start < 2.1 && x.end > 1.6))
})

test('a line followed by a laugh: LOL on whoever laughs', () => {
  const lines = [
    { text: '你知道吗我昨天中奖了', start: 0.2, end: 1.6 },
    { text: '我买了一张彩票结果中了五块钱', start: 3.0, end: 4.4 },
  ]
  const moments = findMoments(lines, face, soundOf(clip(lines, [5, 6.2]), 0), { start: 0, end: 10 })
  const punch = moments.find((m) => m.line === lines[1])
  assert.ok(punch.cues.includes('laugh:husky'), JSON.stringify(punch.cues))
  assert.deepEqual([punch.rule.emotion, punch.rule.host], ['lol', 'husky'])
  assert.ok(punch.at >= 5 && punch.at <= 5.5, `at ${punch.at}`)
})

test("Gemini's picks replace the on-device ones, by moment", () => {
  const lines = [
    { text: '你知道吗我昨天中奖了', start: 0.2, end: 1.6 },
    { text: '哈哈哈哈笑死我了', start: 5.0, end: 6.4 },
  ]
  const moments = findMoments(lines, face, null, { start: 0, end: 10 })
  const picks = new Map([[0, { emotion: 'shocked', host: 'husky', say: '啥？！' }]])
  const beats = beatsFrom(moments, picks)
  // line 0 picked for the husky (the listener); the rest not picked, though their words or faces would
  assert.deepEqual(beats.map((b) => [b.emotion, b.host, b.say]), [['shocked', 'husky', '啥？！']])
})

test('the beats endpoint checks what it gets before calling Gemini', async () => {
  const { POST } = await import('../api/beats.ts')
  delete process.env.GEMINI_API_KEY
  const call = (body, origin) => POST(new Request('https://glow.test/api/beats', { method: 'POST', headers: origin ? { origin } : {}, body: JSON.stringify(body) }))
  const one = [{ text: 'x', start: 0, end: 1, cues: ['laugh:fox', 'evil'] }]
  assert.equal((await call({ moments: [] })).status, 400)
  assert.equal((await call({ moments: [{ text: 'x', start: 'a', end: 1 }] })).status, 400)
  assert.equal((await call({ moments: one }, 'https://evil.test')).status, 403)
  const res = await call({ moments: one, frames: [{ moment: 0, jpeg: 'AAAA' }] }, 'https://glow.test')
  assert.equal(res.status, 503)
  assert.match((await res.json()).error, /GEMINI_API_KEY/)
})
