import assert from 'node:assert/strict'
import test from 'node:test'
import { wornPeople } from '../src/lib/video/worn.ts'

// A person seen in frames 0..n-1, their face box (px) from `at(frame)`.
const person = (n, at, extra = {}) => {
  const idx = Int32Array.from({ length: n }, (_, i) => i)
  return { idx, box: (k) => at(idx[k]), sure: true, ...extra }
}
const box = (cx, cy, s) => ({ x0: cx - s / 2, y0: cy - s / 2, x1: cx + s / 2, y1: cy + s / 2 })
// A seated adult whose head sways and drifts (px 960-wide frame).
const sway = (f) => ({ x: 300 + 60 * Math.sin(f / 9), y: 200 + 20 * Math.sin(f / 13) })
const adult = (n = 120) => person(n, (f) => box(sway(f).x, sway(f).y, 120))

test('a print found only in broken pieces, never looked at, small on the chest', () => {
  const a = adult()
  const print = person(120, (f) => box(sway(f).x + 10, sway(f).y + 260, 50), { looks: { n: 0, small: 0, near: 0 } })
  assert.deepEqual([...wornPeople([a, print])], [1])
})

test('a big print the strict look took for a face, riding along with the wearer', () => {
  const a = adult()
  const print = person(120, (f) => box(sway(f).x + 20 + 3 * Math.sin(f), sway(f).y + 250, 66), { looks: { n: 12, small: 1, near: 9 } })
  assert.deepEqual([...wornPeople([a, print])], [1])
})

test('a print on the shoulder, far to the side of their face', () => {
  const a = adult()
  const print = person(120, (f) => box(sway(f).x - 230, sway(f).y + 150, 55))
  assert.deepEqual([...wornPeople([a, print])], [1])
})

test('a child on a lap who moves their own head stays a person', () => {
  const a = adult()
  const child = person(120, (f) => box(300 + 90 * Math.sin(f / 4), 420 + 40 * Math.cos(f / 5), 80), { looks: { n: 12, small: 0, near: 10 } })
  assert.equal(wornPeople([a, child]).size, 0)
})

test('a child standing beside a parent (the segmenter sees a gap) stays a person', () => {
  const a = adult()
  const child = person(120, (f) => box(sway(f).x + 200, sway(f).y + 260, 85), { looks: { n: 12, small: 0, near: 0 } })
  assert.equal(wornPeople([a, child]).size, 0)
})

test('two people side by side, and one in front lower down, stay people', () => {
  const a = adult()
  const b = person(120, (f) => box(700 + 20 * Math.sin(f / 7), 210, 115))
  const front = person(120, (f) => box(320 + 50 * Math.sin(f / 6), 480, 130))
  assert.equal(wornPeople([a, b, front]).size, 0)
})
