// The animal heads' faces following a wearer's (src/lib/ar/faceDrive.ts).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FaceDriver } from '../src/lib/ar/faceDrive.ts'
import { poseOf } from '../src/lib/ar/mouth.ts'

const FPS = 30
/** Runs `wearer(t)` → [lip gap, scores] for `secs`, a face per frame. */
const run = (secs, wearer) => {
  const d = new FaceDriver((id) => poseOf(id, false))
  return Array.from({ length: secs * FPS }, (_, i) => {
    const t = i / FPS
    const [mouthOpen, face] = wearer(t)
    return { t, ...d.update({ mouthOpen, eyes: { l: 0, r: 0, face } }, t) }
  })
}
const SMILE = { mouthSmileLeft: 0.8, mouthSmileRight: 0.8 }
const OH = { jawOpen: 0.5, browInnerUp: 0.7, eyeWideLeft: 0.3, eyeWideRight: 0.3 }
/** Words: the lips part and meet four times a second. */
const word = (t) => Math.max(0, Math.sin(t * 2 * Math.PI * 4))

test('nothing on the face jumps as its look changes', () => {
  const f = run(4, (t) => (t > 1 && t < 2.5 ? [0.35, OH] : [0, {}]))
  assert.ok(f.some((x) => x.look === 'surprised') && f.at(-1).look === 'neutral')
  for (let i = 1; i < f.length; i++) {
    const [a, b] = [f[i - 1], f[i]]
    assert.ok(Math.abs(a.brow[0].raise - b.brow[0].raise) < 0.06, `brow at ${b.t}`)
    assert.ok(Math.abs(a.mouth.box - b.mouth.box) < 0.45, `mouth at ${b.t}`)
    assert.ok(Math.abs(a.marks.sweat - b.marks.sweat) < 0.45, `sweat at ${b.t}`)
    // (the eyes change only behind shut lids)
    if (a.eyes !== b.eyes) assert.equal(a.cover, 1)
  }
  assert.equal(f.at(-1).cover, 0)
})

test('a photo shows its look at once', () => {
  const [f] = run(1, () => [0.35, OH])
  assert.equal(f.look, 'surprised')
  assert.equal(f.eyes, 'blank')
  assert.equal(f.cover, 0)
})

test('words are not expressions, and show no teeth', () => {
  const f = run(4, (t) => [0.25 * word(t), { jawOpen: 0.18 * word(t), mouthPucker: 0.4 * word(t / 2), browInnerUp: 0.4, mouthUpperUpLeft: 0.5 * word(t), mouthUpperUpRight: 0.5 * word(t) }]).slice(FPS)
  assert.deepEqual([...new Set(f.map((x) => x.look))], ['neutral'])
  assert.ok(Math.max(...f.map((x) => x.mouth.teeth)) < 0.05)
})

test('a smile holds through talking', () => {
  const f = run(4, (t) => [0.25 * word(t), { ...SMILE, jawOpen: 0.18 * word(t) }]).slice(FPS)
  assert.deepEqual([...new Set(f.map((x) => x.look))], ['smile'])
})

test('the mouth shuts when the lips meet, though the jaw hangs', () => {
  const f = run(2, (t) => [t < 1 ? 0.3 : 0, { jawOpen: 0.3 }])
  assert.ok(f[25].mouth.open > 0.4)
  assert.ok(f[FPS + 8].mouth.open < 0.05)
})

test('a brow that always sits low is not a scowl', () => {
  const low = { browDownLeft: 0.35, browDownRight: 0.35 }
  const f = run(5, () => [0, low])
  assert.ok(Math.abs(f.at(-1).brow[0].tilt) < 0.1)
})
