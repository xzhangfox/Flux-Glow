// What's said in a video checking the animal heads' faces
// (src/lib/show/dialogue.ts with src/lib/ar/faceDrive.ts).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FaceDriver } from '../src/lib/ar/faceDrive.ts'
import { poseOf } from '../src/lib/ar/mouth.ts'
import { Dialogue, moodsIn, saidOf } from '../src/lib/show/dialogue.ts'
import { FACE_SHAPES } from '../src/lib/landmarkerConfig.ts'
import { FRAME, STRIDE, pack, unpack } from '../src/lib/video/faces.ts'
import { meshOf } from '../src/lib/video/pose.ts'

const top = (l) => {
  const [m, v] = Object.entries(moodsIn(l).says).sort((a, b) => b[1] - a[1])[0]
  return v >= 0.5 ? m : null
}

test('the mood of what is said', () => {
  for (const [text, mood] of [
    ['哈哈哈哈太好笑了', 'joy'], ['我今天特别开心', 'joy'], ['笑哭了', 'joy'], ["I'm so happy", 'joy'], ['haha that is funny', 'joy'],
    ['气死我了', 'anger'], ['你太过分了', 'anger'], ['I hate this', 'anger'],
    ['我好难过', 'sorrow'], ['心里特别难受', 'sorrow'], ['她走的那天我哭了', 'sorrow'], ['it was so sad', 'sorrow'],
    ['真的假的？！', 'surprise'], ['oh my god', 'surprise'],
    // (taken back, or only looking like it)
    ['我不开心', 'sorrow'], ['别哭', null], ['我没生气', null], ["I'm not angry", null], ['屏幕往下滚动', null], ['我今天去买菜', null], ['what time is it', null], ['a saddle', null],
  ]) assert.equal(top({ text }), mood, text)
})

test('the voice backs the words up, and a laugh or sob heard settles it', () => {
  assert.ok(moodsIn({ text: '我好难过', mood: 'SAD' }).says.sorrow > moodsIn({ text: '我好难过' }).says.sorrow)
  assert.equal(top({ text: '我去买菜', mood: 'ANGRY' }), 'anger')
  const l = moodsIn({ text: '太惨了', event: 'Laughter' })
  assert.ok(l.laughing === 1 && l.says.joy > 2 * l.says.sorrow)
})

test('captions as they stand: bursts joined, hand-made text left out', () => {
  const cap = (id, text, start, end, more = {}) => ({ id, src: { type: 'text', text, style: 'punch', ...more.src }, start, end, caption: true, line: 0, heard: { mood: 'SAD' }, ...more.o })
  const said = saidOf([cap(2, '难过', 1, 1.5, { src: { who: 'fox' } }), cap(1, '我好', 0.5, 1, { src: { who: 'fox' } }), { ...cap(3, '哈哈', 0, 9), caption: false }])
  assert.equal(said.length, 1)
  assert.deepEqual([said[0].text, said[0].start, said[0].end, said[0].who, said[0].mood], ['我好难过', 0.5, 1.5, 'fox', 'SAD'])
})

test('the words count for whoever says them, while they say them', () => {
  const d = new Dialogue([{ text: '气死我了', start: 2, end: 3, who: 'fox' }, { text: '哈哈哈', start: 6, end: 7, who: 'husky', event: 'Laughter' }], 2)
  assert.ok(d.at(2.5, 'fox').says.anger > 0.6)
  assert.equal(d.at(2.5, 'husky').says.anger, 0)
  assert.equal(d.at(0.5, 'fox'), undefined)
  assert.equal(d.at(4.5, 'fox'), undefined)
  assert.equal(d.at(6.5, 'husky').laughing, 1)
  // (the other one laughs along, but only if their face does)
  assert.equal(d.at(6.5, 'fox').laughing, 0)
  assert.ok(d.at(6.5, 'fox').says.joy > 0.2 && d.at(6.5, 'fox').says.joy < 0.5)
  // (alone on screen: whatever's said, they say)
  assert.ok(new Dialogue([{ text: '气死我了', start: 2, end: 3 }], 1).at(2.5, null).says.anger > 0.6)
})

const look = (text, face, gap = 0, extra = {}) => {
  const g = new Dialogue(text || extra.event ? [{ text, start: 0, end: 9, ...extra }] : [], 1)
  const d = new FaceDriver((id) => poseOf(id, false))
  let f
  for (let i = 0; i < 60; i++) f = d.update({ mouthOpen: i < 15 ? 0 : gap, eyes: { l: 0, r: 0, face: i < 15 ? { jawOpen: 0.001 } : face, said: g.at(i / 30, null) } }, i / 30)
  return f.look
}

test('face and words together decide a look', () => {
  // (a man crying, scowling and with his mouth drawn: angry by his face alone)
  const scowl = { browDownLeft: 0.85, browDownRight: 0.85, eyeSquintLeft: 0.72, eyeSquintRight: 0.72 }
  assert.ok(['angry', 'huff'].includes(look('', scowl, 0.09)))
  assert.equal(look('我好想哭', scowl, 0.09), 'sad')
  // (a closed-lipped smile on sad news isn't a happy one; a broad one is,
  // whatever's said)
  const faint = { mouthSmileLeft: 0.4, mouthSmileRight: 0.4 }
  assert.equal(look('', faint), 'smile')
  assert.equal(look('我好难过', faint), 'sad')
  assert.ok(['smile', 'grin'].includes(look('我昨天特别难过', { mouthSmileLeft: 0.8, mouthSmileRight: 0.8, mouthUpperUpLeft: 0.8, mouthUpperUpRight: 0.8 }, 0.1)))
  // (a faint one the words agree with)
  const hint = { mouthSmileLeft: 0.24, mouthSmileRight: 0.24 }
  assert.equal(look('', hint), 'neutral')
  assert.equal(look('太好了，好开心', hint), 'smile')
  // (words alone put nothing on a still face…)
  for (const t of ['气死我了', '我好难过', '太好了', '真的假的？！']) assert.equal(look(t, { jawOpen: 0.01 }), 'neutral', t)
  // (…but a laugh heard does)
  assert.equal(look('嗯', { jawOpen: 0.01 }, 0, { event: 'Laughter' }), 'smile')
})

test('a face keeps its expression through the tracks of a video', () => {
  const lm = Array.from({ length: 478 }, (_, i) => ({ x: i / 478, y: 0.5, z: 0 }))
  const face = Object.fromEntries(FACE_SHAPES.map((k, i) => [k, i / 40]))
  const a = pack(lm, { r: 0.25, l: 0.5, face })
  assert.equal(a.length, FRAME)
  const b = unpack(a).eyes
  assert.ok(b.r === 0.25 && b.l === 0.5)
  for (const k of FACE_SHAPES) assert.ok(Math.abs(b.face[k] - face[k]) < 1e-6)
  const pose = { o: [0, 0, 0], s: 1, q: [0, 0, 0, 1] }
  assert.deepEqual([...meshOf(pose, new Float32Array(STRIDE), 100, 100, a).slice(STRIDE)], [...a.slice(STRIDE)])
  // (none known: none made up)
  assert.equal(unpack(pack(lm, undefined)).eyes.face, undefined)
})
