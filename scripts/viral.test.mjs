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

test('mood music: after a scared beat, where talk turns to love, spaced out; never on a shy beat', async () => {
  const { moodMusic } = await import('../src/lib/show/emotions.ts')
  const lines = [
    { text: '我们那时候刚开始约会', start: 10, end: 12 },
    { text: '然后突然有人敲门', start: 30, end: 32 },
    { text: '今天天气不错', start: 80, end: 82 },
    { text: '他跟我表白了', start: 120, end: 122 },
  ]
  const out = moodMusic(lines, [{ at: 50, emotion: 'scared' }])
  assert.deepEqual(out.map((c) => c.id), ['bgm-suspense', 'bgm-romance'])
  assert.equal(out[0].at, 50.3)
  assert.equal(out[1].at, 120) // (10 and 30 are within 60 s of the beat's)
  assert.ok(moodMusic([{ text: '今天吃了饭', start: 1, end: 2 }], []).length === 0)
  assert.ok(moodMusic([{ text: '今天吃了饭', start: 1, end: 2 }], [{ at: 50, emotion: 'shy' }]).length === 0)
})

test('voices: two voices told apart and matched to the hosts by mouth', async () => {
  const { voicesOf, voiceHosts } = await import('../src/lib/show/emotions.ts')
  const rnd = ((s) => () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5))(7)
  const A = Array.from({ length: 192 }, rnd)
  const B = Array.from({ length: 192 }, rnd)
  const near = (v) => v.map((x) => x + rnd() * 0.3)
  const lines = Array.from({ length: 12 }, (_, i) => ({ text: 'x', start: i * 3, end: i * 3 + 2, voice: near(i % 3 === 0 ? B : A) }))
  const { of, talk } = voicesOf(lines)
  assert.equal(talk.length, 2)
  lines.forEach((l, i) => assert.equal(of[i] === of[0], i % 3 === 0))
  // the fox's mouth moves on the B lines (only some seen)
  const face = (h, t) => {
    const i = Math.floor(t / 3)
    const talking = (h === 'fox') === (i % 3 === 0) && i < 7
    return { open: talking ? 0.3 + 0.2 * Math.sin(t * 20) : 0.1, smile: 0, brow: 0, eyes: 0 }
  }
  const who = voiceHosts(lines, face)
  lines.forEach((l, i) => assert.equal(who.get(l), i % 3 === 0 ? 'fox' : 'husky'))
})

test('voices: three hosts (any heads) matched by mouth; one host takes every line', async () => {
  const { voiceHosts, speakerOf, findMoments } = await import('../src/lib/show/emotions.ts')
  const rnd = ((s) => () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5))(11)
  const V = [0, 1, 2].map(() => Array.from({ length: 192 }, rnd))
  const near = (v) => v.map((x) => x + rnd() * 0.3)
  // lines go round the three voices, voice k said by cast[k]
  const cast = ['shiba', 'alien', 'bear']
  const lines = Array.from({ length: 15 }, (_, i) => ({ text: 'x', start: i * 3, end: i * 3 + 2, voice: near(V[i % 3]) }))
  const face = (h, t) => {
    const i = Math.floor(t / 3)
    const talking = cast.indexOf(h) === i % 3 && i < 9
    return { open: talking ? 0.3 + 0.2 * Math.sin(t * 20) : 0.1, smile: 0, brow: 0, eyes: 0 }
  }
  assert.equal(speakerOf(lines[1], face, cast), 'alien')
  const who = voiceHosts(lines, face, cast)
  lines.forEach((l, i) => assert.equal(who.get(l), cast[i % 3]))
  // one host alone: every pick is theirs
  const solo = ['bear']
  const one = (h, t) => (h === 'bear' ? { open: 0.3 + 0.2 * Math.sin(t * 20), smile: 0, brow: 0, eyes: 0 } : null)
  const ms = findMoments([{ text: '哈哈哈哈笑死我了', start: 1, end: 3 }, { text: '真的假的', start: 5, end: 6 }], one, null, { start: 0, end: 8 }, solo)
  assert.ok(ms.length >= 2)
  for (const m of ms) if (m.rule) assert.equal(m.rule.host, 'bear')
})

test('shorts: the densest stretches, from a line after a pause to just after the laugh', async () => {
  const { shortsOf } = await import('../src/lib/show/emotions.ts')
  const lines = Array.from({ length: 60 }, (_, i) => ({ text: `第${i}句话`, start: i * 5 + (i % 10 === 0 ? 1.5 : 0), end: i * 5 + 4 }))
  const mk = (at, score, laugh) => ({ start: at - 1, end: at + 1, at, text: '', line: null, who: null, cues: laugh ? ['laugh'] : [], rule: null, score })
  const moments = [mk(100, 3, true), mk(110, 2, true), mk(250, 1, false)]
  const beats = moments.map((m) => ({ emotion: 'lol', host: 'fox', at: m.at, say: '', line: null }))
  const out = shortsOf(moments, beats, lines)
  assert.ok(out.length >= 1 && out.length <= 3)
  const [a] = out
  assert.ok(a.start <= 100 && a.end >= 111 && a.end - a.start <= 56 && a.end - a.start >= 20, JSON.stringify(a))
  for (const x of out) for (const y of out) if (x !== y) assert.ok(x.end <= y.start || y.end <= x.start)
})

test('vertical: two hosts stacked, crops inside the frame and shaped for their half', async () => {
  const { verticalOf } = await import('../src/lib/video/vertical.ts')
  const husky = [{ x0: 0.2, y0: 0.25, x1: 0.32, y1: 0.47 }]
  const fox = [{ x0: 0.66, y0: 0.22, x1: 0.78, y1: 0.45 }]
  const v = verticalOf([husky, fox], 16 / 9)
  assert.equal(v.crops.length, 2)
  for (const c of v.crops) {
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 1 + 1e-9 && c.y + c.h <= 1 + 1e-9)
    assert.ok(Math.abs((c.w * 16) / (c.h * 9) - 9 / 8) < 1e-6)
  }
  assert.ok(v.crops[0].x < 0.3 && v.crops[1].x > 0.4)
  assert.equal(verticalOf([husky, []], 16 / 9).crops.length, 1)
  // three hosts: three bands, left to right going top down
  const mid = [{ x0: 0.44, y0: 0.24, x1: 0.56, y1: 0.46 }]
  const three = verticalOf([husky, mid, fox], 16 / 9)
  assert.equal(three.crops.length, 3)
  for (const c of three.crops) assert.ok(c.x >= 0 && c.x + c.w <= 1 + 1e-9 && Math.abs((c.w * 16) / (c.h * 9) - 27 / 16) < 1e-6)
  assert.ok(three.crops[0].x < three.crops[1].x && three.crops[1].x < three.crops[2].x)
})

test('whole-video speed: sound stretched to length at its own pitch, in pieces or at once', async () => {
  const { stretch, Stretch } = await import('../src/lib/video/stretch.ts')
  const sr = 44100
  const n = sr * 2
  const x = Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / sr))
  for (const r of [1.1, 1.2, 1.3, 1.5]) {
    const [y] = stretch([x], sr, r)
    assert.equal(y.length, Math.round(n / r))
    let z = 0
    for (let i = 1; i < y.length; i++) if (y[i - 1] < 0 && y[i] >= 0) z++
    assert.ok(Math.abs(z / (y.length / sr) - 440) < 3, `${r}: pitch kept`)
    const s = new Stretch(r, sr, 1)
    let m = 0
    for (let i = 0; i < n; i += 1000) m += s.push([x.subarray(i, i + 1000)])[0].length
    m += s.flush()[0].length
    assert.equal(m, y.length)
  }
})

test("Gemini's listened plan: moment numbers become clip times", async () => {
  const { planOf } = await import('../src/lib/show/emotions.ts')
  const moments = Array.from({ length: 10 }, (_, i) => ({ start: i * 5, end: i * 5 + 4, at: i * 5 + 4 }))
  const plan = planOf(moments, [{ moment: 6, setup: 4, emotion: 'lol', host: 'fox', say: '哈' }, { moment: 2, emotion: 'shy', host: 'husky', say: 'x' }], {
    dull: [{ from: 1, to: 2 }, { from: 3, to: 3 }, { from: 5, to: 99 }],
    topics: [{ from: 7, title: '圣诞礼物' }],
    hook: { from: 4, to: 6, title: '他居然…' },
    shorts: [{ from: 3, to: 8, title: '礼物翻车' }],
  })
  assert.deepEqual(plan.dull, [[5, 14], [15, 19]]) // (the bad range dropped)
  assert.equal(plan.setups.get(6), 20)
  assert.equal(plan.setups.has(2), false)
  assert.deepEqual(plan.topics, [{ at: 35, title: '圣诞礼物' }])
  assert.deepEqual(plan.hook.span, [Math.max(19.8, 34.4 - 6), 34.4]) // (≤ 6 s, ending on the reaction)
  assert.deepEqual(plan.shorts[0], { start: 14.8, end: 44.5, title: '礼物翻车', score: 1 })
})
