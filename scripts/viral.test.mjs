import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hookText } from '../src/lib/show/emotions.ts'
import { duckAt, duckRanges, DUCK } from '../src/lib/video/sounds.ts'
import { loudnessOf, TARGET_LUFS } from '../src/lib/video/mix.ts'

test('hookText quotes the line that lands, cut short', () => {
  const lines = [
    { text: '今天天气不错', start: 0, end: 1 },
    { text: '我真的笑死了你知道吗哈哈哈哈哈哈', start: 1, end: 3 },
    { text: '后面的', start: 9, end: 10 },
  ]
  assert.equal(hookText(lines, [0.5, 4]), '「我真的笑死了你知道吗哈哈哈…」')
  assert.equal(hookText(lines, [5, 8]), null)
  assert.equal(hookText([{ text: 'that was literally the best thing ever said.', start: 0, end: 2 }], [0, 2]), '“that was literally the best thing…”')
})

test('music dips under talk and comes back', () => {
  const d = duckRanges([[2, 3], [3.3, 4], [8, 9]], (s) => s - 1, 0)
  assert.deepEqual(d, [[1, 3], [7, 8]])
  assert.equal(duckAt(d, 0), 1)
  assert.equal(duckAt(d, 2), DUCK.level)
  assert.ok(duckAt(d, 3 + DUCK.ramp / 2) > DUCK.level && duckAt(d, 3 + DUCK.ramp / 2) < 1)
  assert.equal(duckAt(d, 5), 1)
  assert.equal(duckAt(d, 7.5), DUCK.level)
  assert.equal(duckAt(undefined, 2), 1)
})

test('loudness: a 1 kHz tone at -20 dBFS is about -23 LUFS', () => {
  const sr = 48000
  const x = new Float32Array(sr * 3).map((_, i) => 0.1 * Math.sin((2 * Math.PI * 997 * i) / sr))
  const L = loudnessOf([x], sr)
  assert.ok(Math.abs(L - -23.01) < 0.3, `got ${L}`)
  assert.equal(loudnessOf([new Float32Array(sr)], sr), -Infinity)
  assert.equal(TARGET_LUFS, -14)
})

test('every emotion template uses sounds and effects that exist', async () => {
  const { EMOTIONS } = await import('../src/lib/show/emotions.ts')
  const { findSound } = await import('../src/lib/video/sounds.ts')
  const { SCENES } = await import('../src/lib/video/scene.ts')
  for (const e of EMOTIONS) {
    for (const x of e.sounds) assert.ok(findSound(x.id), `${e.id}: sound ${x.id}`)
    for (const x of [e.scene, ...(e.also ?? [])]) assert.ok(SCENES.some((d) => d.id === x.kind), `${e.id}: effect ${x.kind}`)
  }
})
