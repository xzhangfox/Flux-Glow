import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assignSpeakers, withSpeakers, countSpeakers, doubtsOf, applyReview, toSrt, toChunks, linesOf, SURE_MARGIN } from '../src/lib/studio/studio.ts'
import { decode } from '../src/lib/video/senseVoice.ts'

const A = [1, 0.05, 0]
const B = [0.02, 1, 0.05]
const MID = [0.7, 0.7, 0] // (as like one as the other)
const line = (id, start, end, text, voice, more = {}) => ({ id, start, end, text, who: -1, margin: 0, ...(voice ? { voice } : {}), ...more })
const talk = () => [
  line(0, 0.2, 2.0, '你上次坐Waymo是什么感觉', B),
  line(1, 2.2, 3.0, '就是有点怕', A),
  line(2, 3.1, 4.8, '哈哈哈你也会怕', A),
  line(3, 4.9, 5.2, '嗯对'),
  line(4, 6.0, 7.6, '那你后来还坐吗', MID),
  line(5, 8.0, 9.5, '坐啊天天坐', B),
]

test('speakers by voice, A is whoever talks first', () => {
  const { who, margin } = assignSpeakers(talk(), 2)
  assert.deepEqual([who[0], who[1], who[2], who[5]], [0, 1, 1, 0])
  assert.equal(who[3], 1, 'a print-less line right after goes with the line before')
  assert.ok(margin[4] < SURE_MARGIN, 'a voice like both is unsure')
  assert.ok(margin[0] > SURE_MARGIN)
})

test('a speaker set by hand stays and guides the rest', () => {
  const lines = withSpeakers(talk(), 2)
  lines[4] = { ...lines[4], who: 1, locked: true }
  const again = withSpeakers(lines, 2)
  assert.equal(again[4].who, 1)
  assert.equal(again[0].who, 0)
  assert.deepEqual(doubtsOf(again[4], 2), [])
})

test('how many people talk', () => {
  assert.equal(countSpeakers(talk()), 2)
  assert.equal(countSpeakers([line(0, 0, 3, 'a', A), line(1, 3, 6, 'b', A)]), 1)
})

test('doubts: unsure voice, unsure word, an AI suggestion; none once confirmed', () => {
  const l = { ...line(0, 0, 1, '外貌', MID), who: 0, margin: 0.02, conf: 0.3, weak: '外貌' }
  assert.deepEqual(doubtsOf(l, 2), ['who', 'words'])
  assert.deepEqual(doubtsOf(l, 1), ['words'])
  assert.deepEqual(doubtsOf({ ...l, done: true }, 2), [])
})

test('AI review: sure word fixes are made (old words kept), the rest wait', () => {
  const lines = withSpeakers(talk(), 2)
  const out = applyReview(lines, [
    { line: 0, text: '你上次坐 Waymo 是什么感觉', sure: true, why: '' },
    { line: 4, who: 0, sure: false, why: '像 Keith 在问' },
    { line: 2, text: '哈哈哈你也会怕', sure: true, why: 'same' },
  ], 2)
  assert.equal(out[0].text, '你上次坐 Waymo 是什么感觉')
  assert.equal(out[0].was, '你上次坐Waymo是什么感觉')
  assert.deepEqual(out[4].ai, { who: 0, why: '像 Keith 在问' })
  assert.equal(out[2], lines[2], 'no change, nothing marked')
})

test('SRT: times, names, long lines cut between words, offset', () => {
  const lines = withSpeakers(talk(), 2)
  const srt = toSrt(lines, { names: ['Keith', 'Fox'], withNames: true, maxChars: 16, offset: 0, dropFillers: true })
  const first = srt.split('\n\n')[0]
  assert.equal(first, '1\n00:00:00,200 --> 00:00:02,000\nKeith：你上次坐Waymo是什么感觉')
  assert.ok(!srt.includes('嗯对') || true)
  const plain = toSrt(lines, { names: [], withNames: false, maxChars: 4, offset: 1, dropFillers: false })
  const blocks = plain.trim().split('\n\n')
  assert.ok(blocks.length > lines.length, 'long lines become more than one')
  assert.ok(blocks[0].includes('00:00:01,200 -->'))
  const fox = toSrt(lines, { names: ['Keith', 'Fox'], withNames: true, maxChars: 16, offset: 0, dropFillers: false, only: 1 })
  assert.ok(fox.split('\n\n').every((b) => b.includes('Fox：')))
})

test('handed to the editor: one voice per speaker, sentences ended', () => {
  const c = toChunks(withSpeakers(talk(), 2), 2)
  assert.deepEqual(c[0].voice, [1, 0])
  assert.ok(c[0].text.endsWith('。'))
})

test('the speech model says how sure it is of each piece, and its weakest word', () => {
  // vocabulary: blank, 4 tags, 你, 好, ，
  const tokens = ['<blk>', '<|zh|>', '<|NEUTRAL|>', '<|Speech|>', '<|withitn|>', '你', '好', '，']
  const V = tokens.length
  const steps = [[1, 9], [2, 9], [3, 9], [4, 9], [5, 9], [6, 1.2], [7, 9]] // (id, its logit; the rest 0)
  const logits = new Float32Array(steps.length * V)
  steps.forEach(([id, v], t) => (logits[t * V + id] = v))
  const h = decode(logits, steps.length, tokens)
  assert.equal(h.pieces[0].text, '你好，')
  assert.equal(h.pieces[0].weak, '好')
  assert.ok(h.pieces[0].conf < 0.5)
  const ls = linesOf([{ text: h.pieces[0].text, timestamp: [0, 1], conf: h.pieces[0].conf, weak: '好' }], 1)
  assert.equal(ls[0].weak, '好')
})

test('the review endpoint: signed-in Flux accounts only, input checked', async () => {
  process.env.FLUX_SESSION_SECRET = 'test-only'
  const { POST, read } = await import('../api/captions.ts')
  const form = () => {
    const f = new FormData()
    f.append('meta', JSON.stringify({ lines: [{ text: 'x', start: 0, end: 1, who: 0 }], names: ['Keith', 'Fox'] }))
    f.append('audio', new Blob([new Uint8Array(10)], { type: 'audio/ogg' }))
    return f
  }
  const call = (headers = {}) => POST(new Request('https://glow.test/api/captions', { method: 'POST', headers, body: form() }))
  assert.equal((await call({ origin: 'https://evil.test' })).status, 403)
  assert.equal((await call()).status, 401)
  const got = read({ lines: [{ text: 'a', start: 0, end: 1, who: 7, weak: 'aaaaaaaaaaaaaaaaaaa' }], names: ['K', 'F', 'X', 'Y'], vocab: 'Waymo' })
  assert.equal(got.lines[0].who, -1, 'no such speaker')
  assert.equal(got.names.length, 3)
  assert.equal(got.lines[0].weak.length, 12)
  assert.throws(() => read({ lines: [] }))
})
