import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decode, fbank, modelInput, STEP } from '../src/lib/video/senseVoice.ts'

test('filterbank: Kaldi frame count and a pure tone lands in its mel bin', () => {
  const a = Float32Array.from({ length: 16000 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 1000 * i) / 16000))
  const f = fbank(a)
  assert.equal(f.length / 80, 1 + Math.floor((16000 - 400) / 160))
  const row = f.subarray(40 * 80, 41 * 80)
  const peak = row.indexOf(Math.max(...row))
  // 1 kHz on Kaldi's mel scale (20 Hz–8 kHz, 80 bins) is bin ~27
  assert.ok(peak >= 26 && peak <= 28, `peak bin ${peak}`)
  const { T, x } = modelInput(a, new Float32Array(560), new Float32Array(560).fill(1))
  assert.equal(T, Math.floor((f.length / 80 + 3 - 7) / 6) + 1)
  assert.equal(x.length, T * 560)
})

test('decode: tags, CTC collapse, timed pieces cut at punctuation', () => {
  const tokens = ['<blank>', '<|zh|>', '<|HAPPY|>', '<|Laughter|>', '<|withitn|>', '你', '好', '，', '再', '见', '。']
  const seq = [1, 2, 3, 4, 5, 5, 0, 6, 7, 0, 8, 9, 9, 10, 0, 10]
  const V = tokens.length
  const logits = new Float32Array(seq.length * V)
  seq.forEach((id, t) => (logits[t * V + id] = 1))
  const h = decode(logits, seq.length, tokens)
  assert.equal(h.lang, 'zh')
  assert.equal(h.emotion, 'HAPPY')
  assert.equal(h.event, 'Laughter')
  assert.deepEqual(h.pieces.map((p) => p.text), ['你好，', '再见。'])
  assert.equal(h.pieces[0].start, 0)
  assert.ok(Math.abs(h.pieces[1].start - 6 * STEP) < 1e-9)
})
