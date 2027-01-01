import type { FaceShapes } from '../landmarkerConfig'
import type { ExpressionId, FacePose, MouthPose } from './mouth'
import type { Rig } from './scene'

// ---- An animal head's face, following the wearer's ----
//
// The face model scores 52 ARKit-style expressions every frame
// (landmarkerConfig.ts FACE_SHAPES keeps the ones used here). From them:
//
// • The mouth follows continuously: the jaw drops as the wearer's does (or
//   as far as their lips part — talking barely moves the jaw, jawOpen
//   rarely passes 0.25), corners turn up or down, purse, stretch.
// • The face picks one of the head's expressions (mouth.ts POSES) for
//   what the mouth can't show: manga eyes, brows, lids, sweat and steam.
//   It takes a clear, held look to change it, and it holds a moment, so a
//   face mid-word doesn't flicker between looks.
//
// Without the scores (a video's stored tracks carry only the landmarks)
// the mouth follows the lips' geometry instead, and the face stays put.

const ramp = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)))

/** The wearer's face, boiled down (each 0..1 unless noted). */
export interface Signals {
  open: number
  /** -1 corners down .. 1 up. */
  smile: number
  /** The wearer's left corner up more than their right (+), -1..1. */
  skew: number
  stretch: number
  round: number
  /** Upper lip lifted off the teeth (a laugh). */
  teeth: number
  browDown: number
  browUp: number
  eyeWide: number
  lookUp: number
  sneer: number
  press: number
  /** The raw jaw drop and pursed lips (an "oh!"). */
  jaw: number
  pucker: number
}

export function signalsOf(f: FaceShapes | undefined, rig: Rig): Signals {
  // The lips' own gap (relative to the mouth's width): what talking moves.
  const gap = ramp(rig.mouthOpen, 0.06, 0.42)
  if (!f) {
    // From the landmarks alone: the gap, and the corners against the lips.
    const L = rig.local(61)
    const R = rig.local(291)
    const mid = rig.local(13).add(rig.local(14)).multiplyScalar(0.5)
    const lift = ((L.y + R.y) / 2 - mid.y) / Math.max(0.2, Math.abs(R.x - L.x))
    return { open: gap, smile: Math.max(-1, Math.min(1, lift * 6)), skew: 0, stretch: 0, round: 0, teeth: 0, browDown: 0, browUp: 0, eyeWide: 0, lookUp: 0, sneer: 0, press: 0, jaw: 0, pucker: 0 }
  }
  const g = (k: keyof FaceShapes) => f[k] ?? 0
  const sm = (g('mouthSmileLeft') + g('mouthSmileRight')) / 2
  const fr = (g('mouthFrownLeft') + g('mouthFrownRight')) / 2
  return {
    open: Math.max(ramp(g('jawOpen'), 0.03, 0.45), gap),
    smile: Math.max(-1, Math.min(1, ramp(sm, 0.08, 0.75) - ramp(fr, 0.05, 0.45))),
    skew: Math.max(-1, Math.min(1, (g('mouthSmileLeft') - g('mouthSmileRight')) * 2.5)),
    stretch: ramp((g('mouthStretchLeft') + g('mouthStretchRight')) / 2, 0.05, 0.4),
    round: ramp(Math.max(g('mouthPucker') * 0.9, g('mouthFunnel') * 1.6), 0.2, 0.75),
    teeth: ramp((g('mouthUpperUpLeft') + g('mouthUpperUpRight')) / 2, 0.15, 0.6),
    browDown: (g('browDownLeft') + g('browDownRight')) / 2,
    browUp: g('browInnerUp'),
    eyeWide: (g('eyeWideLeft') + g('eyeWideRight')) / 2,
    lookUp: (g('eyeLookUpLeft') + g('eyeLookUpRight')) / 2,
    sneer: (g('noseSneerLeft') + g('noseSneerRight')) / 2,
    press: (g('mouthPressLeft') + g('mouthPressRight')) / 2,
    jaw: g('jawOpen'),
    pucker: g('mouthPucker'),
  }
}

/** How strongly the face reads as each look it can pick on its own. */
function scores(s: Signals, raw: boolean): Partial<Record<ExpressionId, number>> {
  if (!raw) return {}
  const smiling = ramp(s.smile, 0.3, 0.6)
  return {
    // (brows up and mouth open, or a dropped jaw with rounded lips: an
    // "oh!" — talking rounds the lips only with the jaw nearly shut)
    surprised: Math.max(
      Math.min(ramp(s.browUp, 0.22, 0.45), ramp(Math.max(s.open, s.round), 0.25, 0.55), ramp(Math.max(s.eyeWide, s.browUp - 0.15), 0.05, 0.2)),
      Math.min(ramp(s.jaw, 0.14, 0.22), ramp(s.pucker, 0.24, 0.36)),
      // (or a dropped jaw under wide eyes: talking never widens them)
      Math.min(ramp(s.jaw, 0.15, 0.25), ramp(s.eyeWide, 0.06, 0.12)),
    ) * (1 - smiling),
    angry: Math.min(ramp(s.browDown, 0.45, 0.65), ramp(s.sneer, 0.2, 0.45)),
    huff: Math.min(ramp(s.browDown, 0.45, 0.65), ramp(Math.max(s.press, s.round, -s.smile), 0.25, 0.5)) * (1 - ramp(s.open, 0.15, 0.3)),
    grin: Math.min(ramp(s.smile, 0.55, 0.8), ramp(Math.max(s.teeth, s.open), 0.3, 0.6)),
    smile: ramp(s.smile, 0.45, 0.7),
    smirk: Math.min(ramp(Math.abs(s.skew), 0.55, 0.9), ramp(s.smile, 0.15, 0.35)),
    eyeroll: ramp(s.lookUp, 0.45, 0.65),
  }
}

/** Follows one wearer's face, frame to frame. */
export class FaceDriver {
  private s: Signals | null = null
  private at = -1
  private look: ExpressionId = 'neutral'
  private since = 0
  private want: ExpressionId = 'neutral'
  private wantSince = 0

  /** Today's look, and the smoothed signals. */
  update(rig: Rig, t: number): { look: ExpressionId; s: Signals } {
    const f = rig.eyes?.face
    const raw = signalsOf(f, rig)
    const dt = this.at < 0 || t < this.at || t - this.at > 0.5 ? Infinity : t - this.at
    this.at = t
    if (!this.s || dt === Infinity) {
      this.s = raw
      this.look = this.want = 'neutral'
      this.since = this.wantSince = t
    } else {
      const s = this.s
      for (const k of Object.keys(raw) as (keyof Signals)[]) {
        // (the jaw snaps open and eases shut, as a mouth does in speech;
        // the rest settles a little slower, to steady the model's jitter)
        const tau = k === 'open' ? (raw.open > s.open ? 0.03 : 0.06) : 0.08
        s[k] += (raw[k] - s[k]) * (1 - Math.exp(-dt / tau))
      }
    }
    // The look: the strongest clear one, held for a moment before it
    // shows, and shown for a while before it goes.
    const sc = scores(this.s, !!f)
    let best: ExpressionId = 'neutral'
    let bv = 0.5
    for (const [k, v] of Object.entries(sc) as [ExpressionId, number][]) if (v > bv) [best, bv] = [k, v]
    // (staying in a look is easier than getting into it)
    if (this.look !== 'neutral' && (sc[this.look] ?? 0) > 0.3 && best !== this.look && bv < (sc[this.look] ?? 0) + 0.25) best = this.look
    if (best !== this.want) {
      this.want = best
      this.wantSince = t
    }
    const needs = best === 'neutral' ? 0.35 : best === 'smile' ? 0.15 : 0.2
    if (best !== this.look && t - this.wantSince >= needs && t - this.since >= 0.5) {
      this.look = best
      this.since = t
    }
    return { look: this.look, s: this.s }
  }
}

/** The mouth for look `pose`, moved as the wearer's is. */
export function liveMouth(pose: FacePose, look: ExpressionId, s: Signals): MouthPose {
  const b = pose.mouth
  const cross = look === 'angry' || look === 'huff'
  // Talking (any look that keeps its teeth hidden): anime style, no teeth,
  // just a small soft mouth with the tongue low inside. It opens a little
  // less, rounds as it opens and draws in at the sides, and its corners
  // stay turned up, so a chatting head looks sweet rather than chomping.
  // Teeth show only for the looks that bare them (surprised, grin, angry),
  // or when the wearer plainly bares theirs.
  const talk = b.teeth === 0
  const open = talk ? s.open * 0.8 : s.open
  const baring = s.teeth > 0.6
  return {
    ...b,
    open,
    // (a cross face keeps its turned-down mouth; a smile can't go below
    // its own)
    smile: cross ? Math.min(b.smile, s.smile) : look === 'smile' || look === 'grin' ? Math.max(b.smile * 0.8, s.smile * 1.3) : Math.max(talk ? 0.45 : 0, s.smile * 1.2),
    skew: look === 'smirk' ? b.skew : s.skew * 0.5,
    wide: b.wide * (1 + 0.25 * s.stretch - 0.3 * s.round) * (talk ? 1 - 0.22 * ramp(open, 0.05, 0.5) : 1),
    round: Math.max(s.round, look === 'surprised' ? 0.3 * open : talk ? 0.55 * ramp(open, 0.05, 0.45) : 0),
    line: b.line * (1 - ramp(open, 0.05, 0.2)),
    teeth: talk ? (baring ? 2 : 0) : Math.max(b.teeth, baring ? 2 : 0),
    tongue: b.tongue || 0.6,
    box: b.box,
    // (teeth together only while the mouth's nearly shut)
    clench: b.clench * (1 - ramp(open, 0.3, 0.55)),
  }
}
