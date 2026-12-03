import assert from 'node:assert/strict'
import test from 'node:test'
import { SynchronizedBlink } from '../src/lib/ar/blink.ts'

const open = { r: 0.05, l: 0.08 }
const closed = { r: 0.95, l: 0.9 }

test('a held closure creates one short blink at different frame rates', () => {
  for (const fps of [12, 24, 30, 60, 120]) {
    const blink = new SynchronizedBlink()
    const samples = []
    for (let i = 0; i < fps * 6; i++) {
      const t = i / fps
      const value = blink.update(t < 0.5 ? open : closed, t)
      assert.ok(value >= 0 && value <= 1)
      samples.push({ t, value })
    }
    const shut = samples.filter(s => s.value > 0)
    assert.ok(shut.length > 0, `${fps} fps: missed the blink`)
    assert.ok(shut.at(-1).t - shut[0].t < 0.205, `${fps} fps: prolonged blink`)
    assert.ok(samples.filter(s => s.t > 0.8).every(s => s.value === 0), `${fps} fps: retriggered while held`)
  }
})

test('winks, asymmetric noise and looking down do not trigger a blink', () => {
  for (const eyes of [{ r: 1, l: 0.05 }, { r: 0.05, l: 1 }, { r: 0.3, l: 0.35 }]) {
    const blink = new SynchronizedBlink()
    blink.update(open, 0)
    for (let i = 1; i < 300; i++) assert.equal(blink.update(eyes, i / 30), 0)
  }
})

test('reopening permits a new blink, without canceling the current pulse', () => {
  const blink = new SynchronizedBlink()
  blink.update(open, 0)
  blink.update(closed, 0.02)
  assert.equal(blink.update(open, 0.09), 1)
  assert.equal(blink.update(open, 0.25), 0)
  blink.update(open, 0.4)
  blink.update(closed, 0.5)
  assert.equal(blink.update(closed, 0.57), 1)
  assert.equal(blink.update(closed, 0.75), 0)
})

test('brief noisy reopening cannot cause rapid repeated blinking', () => {
  const blink = new SynchronizedBlink()
  blink.update(open, 0)
  blink.update(closed, 0.02)
  blink.update(open, 0.15)
  blink.update(closed, 0.2)
  assert.equal(blink.update(closed, 0.3), 0)
  assert.equal(blink.update(closed, 0.4), 0)
})

test('first-frame photos and repeated paused redraws start with open eyes', () => {
  const blink = new SynchronizedBlink()
  for (let i = 0; i < 100; i++) assert.equal(blink.update(closed, 0.6), 0)
  for (let i = 1; i < 60; i++) assert.equal(blink.update(closed, 0.6 + i / 30), 0)
})

test('paused redraws of the same video frame do not advance animation', () => {
  const blink = new SynchronizedBlink()
  blink.update(open, 0)
  blink.update(closed, 0.02)
  const value = blink.update(closed, 0.12)
  assert.ok(value > 0)
  for (let i = 0; i < 100; i++) assert.equal(blink.update(open, 0.12), value)
  assert.equal(blink.update(closed, 0.25), 0)
})

test('seeking, long tracking gaps, disabling and invalid input clear stale closure', () => {
  for (const interrupt of ['seek', 'gap', 'reset', 'nan', 'infinity']) {
    const blink = new SynchronizedBlink()
    blink.update(open, 1)
    blink.update(closed, 1.02)
    assert.equal(blink.update(closed, 1.09), 1)
    let t = 1.12
    if (interrupt === 'seek') t = 0
    if (interrupt === 'gap') t = 2
    if (interrupt === 'reset') blink.reset()
    if (interrupt === 'nan') assert.equal(blink.update({ r: NaN, l: 1 }, 1.1), 0)
    if (interrupt === 'infinity') assert.equal(blink.update(closed, Infinity), 0)
    assert.equal(blink.update(closed, t), 0, interrupt)
    assert.equal(blink.update(closed, t + 0.1), 0, interrupt)
  }
})

test('different faces never share blink state', () => {
  const first = new SynchronizedBlink(), second = new SynchronizedBlink()
  first.update(open, 0)
  second.update(open, 0)
  first.update(closed, 0.02)
  assert.equal(first.update(closed, 0.09), 1)
  assert.equal(second.update(open, 0.09), 0)
  first.reset()
  second.update(closed, 0.1)
  assert.equal(second.update(closed, 0.17), 1)
})

test('camera and video time origins produce the same blink curve', () => {
  const times = [0, 0.033, 0.066, 0.1, 0.133, 0.166, 0.2, 0.233, 0.266, 0.3]
  const run = (offset) => {
    const blink = new SynchronizedBlink()
    return times.map(t => blink.update(t < 0.066 ? open : closed, t + offset))
  }
  const video = run(0), camera = run(10000)
  for (let i = 0; i < video.length; i++) assert.ok(Math.abs(video[i] - camera[i]) < 1e-8)
  const blink = new SynchronizedBlink()
  for (let i = 0; i < 60; i++) blink.update(open, i / 60)
  blink.update(closed, 1)
  assert.equal(blink.update(closed, 1.07), 1)
  assert.equal(blink.update(closed, 1.22), 0)
})
