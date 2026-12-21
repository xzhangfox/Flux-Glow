import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emotionOf, pickBeats, speakerOf, bubbleWords, emotion, findMoments, beatsFrom, hookOf } from '../src/lib/show/emotions.ts'
import { soundOf, laughs, pauses, laughsFrom, laughFeatures } from '../src/lib/show/cues.ts'
import { TimeMap } from '../src/lib/video/timemap.ts'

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
  // the fox's 笑死 (its smile agrees, so it beats the husky's bare 真的假的, under 3 s before) and the gasp at 7 s
  assert.deepEqual(beats.map((b) => [b.emotion, b.host]), [['lol', 'fox'], ['shocked', 'husky']])
  assert.ok(beats[1].at >= 6.9 && beats[1].at <= 7.2, `gasp at ${beats[1].at}`)
  const more = pickBeats(lines, face, { start: 0, end: 10, gap: 0.5 })
  assert.ok(more.some((b) => b.emotion === 'shocked' && b.host === 'husky' && b.at < 3))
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

test('the beats endpoint: signed-in Flux accounts only, input checked', async () => {
  process.env.FLUX_SESSION_SECRET = 'test-only'
  const { POST } = await import('../api/beats.ts')
  const call = (body, headers = {}) => POST(new Request('https://glow.test/api/beats', { method: 'POST', headers, body: JSON.stringify(body) }))
  const one = [{ text: 'x', start: 0, end: 1, cues: ['laugh:fox', 'evil'] }]
  assert.equal((await call({ moments: one }, { origin: 'https://evil.test' })).status, 403)
  const res = await call({ moments: one })
  assert.equal(res.status, 401)
  assert.match((await res.json()).error, /sign in/i)
  // a forged session cookie is refused too
  assert.equal((await call({ moments: one }, { cookie: 'flux_session=eyJ1aWQiOiJ4In0.bad' })).status, 401)
})

test('the hook: the line that got the laugh, with the laugh', () => {
  const lines = [
    { text: '你知道吗我昨天中奖了', start: 0.2, end: 1.6 },
    { text: '我买了一张彩票结果中了五块钱', start: 3.0, end: 4.4 },
  ]
  const moments = findMoments(lines, face, soundOf(clip(lines, [5, 6.2]), 0), { start: 0, end: 10 })
  const h = hookOf(moments, beatsFrom(moments, null))
  assert.ok(h[0] >= 2.5 && h[0] <= 3 && h[1] >= 6 && h[1] - h[0] <= 5, JSON.stringify(h))
})

test('a cold open plays first, then everything from the start', () => {
  const map = new TimeMap({ start: 0, end: 10 }, [[6, 7]], [], [], [4, 6.5])
  assert.equal(map.duration, 2.5 + 9)
  assert.equal(map.src(1), 5) // in the cold open
  assert.equal(map.src(2.5), 0) // then from the start
  // source times map to their own place, not the cold open
  assert.equal(map.out(5), 2.5 + 5)
  assert.ok(map.spans(4, 5).every((x) => !x.seg.intro))
  assert.equal(map.simple, false)
  // too short to be one, or none: the plain map
  assert.equal(new TimeMap({ start: 0, end: 10 }, [], [], [], [4, 4.5]).intro, null)
  assert.equal(new TimeMap({ start: 0, end: 10 }, [], [], [], [2, 20]).intro.s1, 8) // (6 s at most)
})

test('laughs from the model: windows over the bar, merged; the bubble words take turns', () => {
  const score = new Float32Array([0, 0.1, 0.3, 0.5, 0.2, 0, 0, 0.4, 0])
  assert.deepEqual(laughsFrom(score, 10).map((l) => [l.start, l.end, l.strength]), [[11, 12.5, 0.5], [13.5, 14.5, 0.4000000059604645]])
  const ms = [0, 40, 80].map((t) => ({ start: t, end: t + 2, at: t + 1, text: '', line: null, who: null, cues: ['laugh'], rule: { emotion: 'lol', host: 'fox', say: '笑死' }, score: 2.5 }))
  assert.deepEqual(beatsFrom(ms, null).map((b) => b.say), ['笑死', '哈哈哈哈', '绷不住了'])
})

test('the model front end: 100 frames of 64 bands a second, edges mirrored', () => {
  const a = new Float32Array(16000).map((_, i) => Math.sin((2 * Math.PI * 440 * i) / 16000) * 0.5)
  const f = laughFeatures(a)
  assert.equal(f.length, 64 * 100)
  // a 440 Hz tone: loudest in its mel band (440 Hz is 12.6 bands up of 65)
  const T = 100
  const band = Array.from({ length: 64 }, (_, b) => f[b * T + 50])
  const top = band.indexOf(Math.max(...band))
  assert.ok(top >= 11 && top <= 13, `band ${top}`)
})

import { popPhrases, isFiller, captionLines, splitAtWords } from '../src/lib/video/captions.ts'

test('captions pop up a phrase at a time, never cutting a word, timed by their length', () => {
  const ps = popPhrases({ text: '你知道吗 我昨天去超市买彩票居然中奖了一百万', start: 10, end: 14 })
  const texts = ps.map((p) => p.text)
  assert.ok(texts.every((t) => t.length <= 10 && t.length >= 2), texts.join('|'))
  assert.equal(texts.join(''), '你知道吗我昨天去超市买彩票居然中奖了一百万')
  assert.equal(texts[0], '你知道吗')
  // (no word cut: 彩票, 中奖, 一百万 each in one burst)
  for (const w of ['彩票', '中奖', '一百万', '居然', '超市']) assert.ok(texts.some((t) => t.includes(w)), `${w} cut: ${texts.join('|')}`)
  assert.equal(ps[0].start, 10)
  assert.ok(Math.abs(ps.at(-1).end - 14) < 1e-9)
  assert.deepEqual(popPhrases({ text: 'no way that is totally insane', start: 0, end: 2 }).map((p) => p.text), ['no way that', 'is totally insane'])
  assert.equal(popPhrases({ text: '真的假的', start: 0, end: 1 }).length, 1)
})

test('long lines are cut between words into even parts', () => {
  const parts = splitAtWords('今天我们一起去海边看日落然后再去吃一顿特别好吃的海鲜大餐', 18)
  assert.equal(parts.length, 2)
  assert.ok(Math.abs(parts[0].length - parts[1].length) <= 4, parts.join('|'))
  for (const w of ['海边', '日落', '海鲜', '大餐', '好吃']) assert.ok(parts.some((p) => p.includes(w)), `${w} cut: ${parts.join('|')}`)
  // (a particle stays with its word)
  assert.ok(!splitAtWords('我真的不知道你在说什么了吧哈哈哈哈哈哈', 10).some((p) => /^[了吧吗的]/.test(p)))
})

test('pieces of one sentence come back together; a new voice or a pause starts a new line', () => {
  const A = [1, 0, 0]
  const B = [0, 1, 0]
  const lines = captionLines([
    { text: '你知道吗，', timestamp: [0, 0.8], voice: A },
    { text: '我昨天中奖了。', timestamp: [0.9, 2.0], voice: A },
    { text: '真的假的？', timestamp: [2.1, 2.8], voice: B },
    { text: '骗你的，', timestamp: [3.6, 4.2], voice: A },
    { text: '哈哈。', timestamp: [4.3, 4.8], voice: A },
  ], 0, 10)
  assert.deepEqual(lines.map((l) => l.text), ['你知道吗 我昨天中奖了', '真的假的？', '骗你的 哈哈'])
  assert.equal(lines[0].start, 0)
  assert.equal(lines[0].end, 2.0)
})

test('um / uh lines are fillers, real lines are not', () => {
  for (const t of ['嗯', '呃……', '嗯嗯，', 'Um.', 'uhh', '那个']) assert.ok(isFiller(t), t)
  for (const t of ['嗯，我觉得可以', '那个人是谁', 'umbrella', '']) assert.ok(!isFiller(t), t)
})
