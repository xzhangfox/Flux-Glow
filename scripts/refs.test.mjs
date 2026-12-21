import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardText, dipAt, dipsOf, refRect, refsByWords, refsFromMarks, titleIn } from '../src/lib/video/refs.ts'
import { bestParts, features } from '../src/lib/video/chorus.ts'

test('mentions in the talk become places to insert, by kind', () => {
  const lines = [
    { text: '今天天气不错', start: 0, end: 2 },
    { text: '我昨晚又看了《泰坦尼克号》船头那段', start: 3, end: 6 },
    { text: '你哭了吧', start: 6, end: 7 },
    { text: '最近一直在单曲循环那首新歌', start: 40, end: 43 },
    { text: '那天在海边看日落天全是紫的', start: 50, end: 53 },
    { text: '那天在海边拍了好多照片', start: 90, end: 93 },
  ]
  const r = refsByWords(lines, { busy: [52], cuts: [[85, 95]] })
  assert.deepEqual(r.map((x) => x.kind), ['film', 'mv'])
  assert.equal(r[0].title, '泰坦尼克号')
  assert.equal(r[0].place, 'full')
  assert.equal(r[0].start, 4)
  assert.equal(r[0].end, 9)
  // (a beat right there, and a part cut out: left out; 20 s apart)
  assert.equal(refsByWords(lines, { gap: 60 }).length, 2)
  assert.equal(titleIn('he said "Shake It Off" again'), 'Shake It Off')
})

test("Gemini's marks are placed off the beats", () => {
  const lines = [{ text: 'a', start: 10, end: 12 }, { text: 'b', start: 30, end: 31 }]
  const r = refsFromMarks([{ moment: 1, kind: 'photo', subject: '海边日落', title: '', query: 'purple sunset beach', seconds: 3 }, { moment: 0, kind: 'mv', subject: '副歌', title: '晴天 - 周杰伦', query: '', seconds: 9 }], lines, { busy: [11.2] })
  assert.equal(r.length, 2)
  assert.equal(r[0].kind, 'mv')
  // (seconds kept to 2–6; starting after the beat at 11.2)
  assert.ok(Math.abs(r[0].start - 12.4) < 1e-9)
  assert.ok(Math.abs(r[0].end - r[0].start - 6) < 1e-9)
  assert.equal(r[1].query, 'purple sunset beach')
  assert.equal(r[1].place, 'pip')
  assert.match(cardText(r[0]), /《晴天 - 周杰伦》/)
})

test('the talk dips under a clip and ramps back', () => {
  const dips = dipsOf([
    { media: { type: 'video' }, sound: 'duck', start: 10, end: 14 },
    { media: { type: 'video' }, sound: 'voice', start: 20, end: 24 },
    { media: { type: 'image' }, sound: 'ref', start: 30, end: 34 },
    { media: { type: 'video' }, sound: 'ref', start: 40, end: 44 },
  ])
  assert.equal(dips.length, 2)
  assert.equal(dipAt(dips, 5), 1)
  assert.equal(dipAt(dips, 12), 0.25)
  assert.equal(dipAt(dips, 42), 0)
  assert.ok(dipAt(dips, 14.1) > 0.25 && dipAt(dips, 14.1) < 1)
})

test('a corner picture keeps its shape inside the frame', () => {
  const b = refRect('pip', 1920, 1080, 1600, 900)
  assert.ok(b.x > 1000 && b.x + b.w < 1920 && b.y > 0)
  assert.ok(Math.abs(b.w / b.h - 16 / 9) < 0.01)
  const t = refRect('pip', 1920, 1080, 600, 900)
  assert.ok(t.h <= 540 + 1e-6)
  assert.deepEqual(refRect('split', 1920, 1080, 1, 1), { x: 960, y: 0, w: 960, h: 1080 })
})

test('the chorus: loud, and heard again', () => {
  const sr = 11025
  const tone = (fs, s, amp) => {
    const x = new Float32Array(Math.round(s * sr))
    for (let i = 0; i < x.length; i++) for (const f of fs) x[i] += (amp * Math.sin((2 * Math.PI * f * i) / sr)) / fs.length
    return x
  }
  // intro, verse (A minor), chorus (C major, loud), verse, chorus, a loud noisy bridge, outro
  const A = [220, 261.63, 329.63]
  const C = [261.63, 329.63, 392]
  const parts = [tone(A, 8, 0.1), tone(A, 20, 0.2), tone(C, 15, 0.6), tone(A, 20, 0.2), tone(C, 15, 0.6), tone([311, 370, 466], 10, 0.62), tone(A, 8, 0.1)]
  const x = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) (x.set(p, o), (o += p.length))
  const f = features(x, sr)
  const best = bestParts(f, 4)
  // (inside one of the choruses: 28–43 or 63–78 s, not the bridge at 78–88)
  assert.ok((best[0] >= 28 && best[0] + 4 <= 43.5) || (best[0] >= 63 && best[0] + 4 <= 78.5), `chorus at ${best[0]}`)
  // (without the repeat: the loudest part may be the bridge)
  assert.ok(bestParts(f, 4, 0)[0] >= 28)
})
