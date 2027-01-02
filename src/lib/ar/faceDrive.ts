import type { FaceShape, FaceShapes } from '../landmarkerConfig'
import type { ExpressionId, FacePose, MouthPose } from './mouth'
import type { Rig } from './scene'
import type { MoodHint } from '../show/dialogue'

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
//   It takes a clear look to change it, and it holds a moment, so a face
//   mid-word doesn't flicker between looks; and the face is always a blend,
//   each look's weight springing in and out, so nothing ever jumps. The
//   eyes, which can't be half one drawing and half another, change behind
//   a quick blink.
// • Everyone's face rests differently (heavy brows, a lopsided mouth), so
//   the scores are read against this wearer's own resting face.
//
// The scores alone mix some faces up: a wail or a roar stretches the mouth
// wide, and the model calls that a smile. What tells them apart was measured
// on real footage (see `hurt` and `fierce`); and in the video editor, where
// what's being said is known, the words are a second witness (MoodHint):
// they settle a face that could be read two ways, and bring out a faint
// one, but never put a look on a face that shows nothing of it.
//
// Without the scores the mouth follows the lips' geometry instead, and the
// face stays put.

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
  /** Teeth plainly bared, and not by a word: 0..1. */
  bare: number
  browDown: number
  browUp: number
  /** Each brow's own lift and scowl, at the viewer's left and right. */
  liftL: number
  liftR: number
  downL: number
  downR: number
  /** Corners pulled down (or the chin pushing up under them). */
  frown: number
  /** Eyes shut or screwed up tight. */
  shut: number
  /** Cheeks pushing the lower lids up. */
  squint: number
  eyeWide: number
  lookUp: number
  sneer: number
  press: number
  /** The raw jaw drop and pursed lips (an "oh!"). */
  jaw: number
  pucker: number
  /** Brows up in the middle more than at the ends: pleading, grieving. */
  plead: number
  /** A "smile" that's really a sob: the lower lip dragged down off the
   *  teeth under knotted brows. */
  hurt: number
  /** A "smile" that's really a roar: brows down hard, the jaw dropped, and
   *  the upper lip not lifted as a laugh lifts it. */
  fierce: number
  /** Brows down over a "smile" that shows no teeth: thinking, or cross. */
  sullen: number
}

export function signalsOf(f: FaceShapes | undefined, rig: Rig): Signals {
  // The lips' own gap (relative to the mouth's width): what talking moves.
  const gap = ramp(rig.mouthOpen, 0.06, 0.42)
  // (lips met — an m, b or p — shut the mouth though the jaw hangs)
  const parted = ramp(rig.mouthOpen, 0.015, 0.06)
  if (!f) {
    // From the landmarks alone: the gap, and the corners against the lips.
    const L = rig.local(61)
    const R = rig.local(291)
    const mid = rig.local(13).add(rig.local(14)).multiplyScalar(0.5)
    const lift = ((L.y + R.y) / 2 - mid.y) / Math.max(0.2, Math.abs(R.x - L.x))
    return { open: gap, smile: Math.max(-1, Math.min(1, lift * 6)), skew: 0, stretch: 0, round: 0, teeth: 0, bare: 0, browDown: 0, browUp: 0, liftL: 0, liftR: 0, downL: 0, downR: 0, frown: 0, shut: 0, squint: 0, eyeWide: 0, lookUp: 0, sneer: 0, press: 0, jaw: 0, pucker: 0, plead: 0, hurt: 0, fierce: 0, sullen: 0 }
  }
  const g = (k: keyof FaceShapes) => f[k] ?? 0
  const sm = (g('mouthSmileLeft') + g('mouthSmileRight')) / 2
  const fr = (g('mouthFrownLeft') + g('mouthFrownRight')) / 2
  const down = (g('browDownLeft') + g('browDownRight')) / 2
  const upper = (g('mouthUpperUpLeft') + g('mouthUpperUpRight')) / 2
  const lower = (g('mouthLowerDownLeft') + g('mouthLowerDownRight')) / 2
  const outer = (g('browOuterUpLeft') + g('browOuterUpRight')) / 2
  return {
    open: Math.max(ramp(g('jawOpen'), 0.03, 0.45) * parted, gap),
    smile: Math.max(-1, Math.min(1, ramp(sm, 0.06, 0.6) - ramp(fr, 0.05, 0.45))),
    skew: Math.max(-1, Math.min(1, (g('mouthSmileLeft') - g('mouthSmileRight')) * 2.5)),
    stretch: ramp((g('mouthStretchLeft') + g('mouthStretchRight')) / 2, 0.05, 0.4),
    round: ramp(Math.max(g('mouthPucker') * 0.9, g('mouthFunnel') * 1.6), 0.2, 0.75),
    teeth: ramp(upper, 0.15, 0.6),
    bare: 0,
    browDown: down,
    browUp: g('browInnerUp'),
    liftL: ramp(Math.max(g('browInnerUp'), g('browOuterUpRight')), 0.06, 0.7),
    liftR: ramp(Math.max(g('browInnerUp'), g('browOuterUpLeft')), 0.06, 0.7),
    downL: ramp(g('browDownRight'), 0.08, 0.7),
    downR: ramp(g('browDownLeft'), 0.08, 0.7),
    frown: ramp(Math.max(fr, g('mouthShrugLower') * 0.8), 0.12, 0.3),
    shut: Math.max(ramp(((rig.eyes?.l ?? 0) + (rig.eyes?.r ?? 0)) / 2, 0.4, 0.6), ramp((g('eyeSquintLeft') + g('eyeSquintRight')) / 2, 0.35, 0.6)),
    squint: ramp((g('eyeSquintLeft') + g('eyeSquintRight')) / 2, 0.12, 0.6),
    eyeWide: (g('eyeWideLeft') + g('eyeWideRight')) / 2,
    lookUp: (g('eyeLookUpLeft') + g('eyeLookUpRight')) / 2,
    sneer: (g('noseSneerLeft') + g('noseSneerRight')) / 2,
    press: (g('mouthPressLeft') + g('mouthPressRight')) / 2,
    jaw: g('jawOpen'),
    pucker: g('mouthPucker'),
    plead: Math.max(0, g('browInnerUp') - 0.75 * outer),
    // (measured: a real smile, however broad, lifts the upper lip at least
    // as much as it drops the lower)
    hurt: Math.max(
      ramp(lower, 0.28, 0.45) * Math.max(ramp(g('browInnerUp') - 0.5 * outer, 0.03, 0.12), ramp(fr, 0.05, 0.12) * (1 - ramp(down, 0.2, 0.35))),
      ramp(lower, 0.3, 0.45) * ramp(lower - upper, 0.25, 0.45) * (1 - ramp(down, 0.12, 0.28)) * ramp(g('browInnerUp'), 0.03, 0.08),
    ),
    fierce: ramp(down, 0.24, 0.36) * ramp(g('jawOpen'), 0.2, 0.34) * (1 - ramp(upper, 0.3, 0.55)),
    sullen: ramp(down, 0.14, 0.3) * (1 - ramp(upper, 0.03, 0.15)) * (1 - ramp(g('jawOpen'), 0.1, 0.25)),
  }
}

/** The scores read against the wearer's own resting face, and the most
 *  of each that can be put down to it (so a look held long never fades to
 *  nothing). */
const RESTS: Partial<Record<FaceShape, number>> = {
  browDownLeft: 0.2, browDownRight: 0.2, browInnerUp: 0.15, browOuterUpLeft: 0.15, browOuterUpRight: 0.15,
  mouthSmileLeft: 0.12, mouthSmileRight: 0.12, mouthFrownLeft: 0.15, mouthFrownRight: 0.15,
  mouthPressLeft: 0.15, mouthPressRight: 0.15, mouthUpperUpLeft: 0.12, mouthUpperUpRight: 0.12,
  mouthPucker: 0.15, noseSneerLeft: 0.12, noseSneerRight: 0.12, eyeSquintLeft: 0.4, eyeSquintRight: 0.4, eyeLookUpLeft: 0.15, eyeLookUpRight: 0.15,
}

/** Learns a wearer's resting face: the low edge of each score, found
 *  within a couple of seconds and then followed slowly — and only while the
 *  mouth is at rest, so a long laugh or a cry isn't taken for how they
 *  always look. */
class RestingFace {
  private rest: FaceShapes = {}
  private seen = 0

  read(f: FaceShapes, dt: number): FaceShapes {
    const out = { ...f }
    const up = this.seen < 3 ? 1.5 : 25
    const pulled = Math.max(f.jawOpen ?? 0, f.mouthSmileLeft ?? 0, f.mouthSmileRight ?? 0, f.mouthLowerDownLeft ?? 0, f.mouthFrownLeft ?? 0, f.mouthPucker ?? 0)
    const calm = pulled < 0.3
    if (dt < 1 && calm) this.seen += dt
    for (const [k, cap] of Object.entries(RESTS) as [FaceShape, number][]) {
      const x = f[k] ?? 0
      let r = this.rest[k] ?? 0
      if (dt < 1 && (calm || x < r)) r += (Math.min(x, cap) - r) * (1 - Math.exp(-dt / (x < r ? 0.3 : up)))
      this.rest[k] = r
      out[k] = Math.max(0, x - r) / (1 - r)
    }
    return out
  }
}

/** The looks of each mood the words can speak for. */
const MOODS: Record<keyof MoodHint['says'], ExpressionId[]> = {
  joy: ['smile', 'grin', 'laugh'],
  anger: ['angry', 'huff'],
  sorrow: ['cry', 'sad'],
  surprise: ['surprised'],
}

/** How strongly the face reads as each look it can pick on its own.
 *  `talking` (0..1): the lips are busy with words, so what only the mouth
 *  says counts for little. `hint`: what's being said meanwhile, if known. */
function scores(s: Signals, raw: boolean, talking: number, hint?: MoodHint): Partial<Record<ExpressionId, number>> {
  if (!raw) return {}
  const quiet = 1 - 0.8 * talking
  const says = hint?.says
  // Is the smile a smile? (words of grief or anger make a doubtful one
  // more so; words of joy, or a laugh heard, clear it)
  const clear = says ? 1 - 0.8 * says.joy : 1
  const hurt = Math.min(1, s.hurt * clear * (1 + (says?.sorrow ?? 0)))
  const fierce = Math.min(1, s.fierce * clear * (1 + (says?.anger ?? 0)))
  // (a faint smile, scowl or frown said out loud too counts for more: but
  // there has to be one)
  const nudge = (x: number, by: number, from: number) => x + by * ramp(x, from, 2 * from)
  if (says) s = { ...s, smile: nudge(s.smile, 0.22 * says.joy, 0.05), browDown: nudge(s.browDown, 0.12 * says.anger, 0.05), plead: nudge(s.plead, 0.1 * says.sorrow, 0.04), frown: nudge(s.frown, 0.3 * says.sorrow, 0.1) }
  const joy = s.smile * (1 - Math.max(hurt, fierce, 0.4 * s.sullen * clear))
  const smiling = ramp(joy, 0.3, 0.6)
  // (the mouth drawn out flat and shut, brows knotted: holding back tears,
  // not a scowl)
  const crumple = ramp(s.stretch, 0.65, 1) * (1 - ramp(s.open, 0.25, 0.5)) * Math.max(ramp(s.browDown, 0.2, 0.4), ramp(s.browUp, 0.15, 0.35)) * quiet * clear
  const v: Partial<Record<ExpressionId, number>> = {
    // (brows up and mouth open, or a dropped jaw with rounded lips: an
    // "oh!" — talking rounds the lips only with the jaw nearly shut, and
    // people lift their brows for emphasis as they talk, but not their
    // lids)
    surprised: Math.max(
      Math.min(ramp(s.browUp, 0.18, 0.4), ramp(Math.max(s.open, s.round), 0.2, 0.5), ramp(Math.max(s.eyeWide, (s.browUp - 0.15) * quiet), 0.04, 0.16)),
      Math.min(ramp(s.jaw, 0.12, 0.2), ramp(s.pucker, 0.22, 0.34)) * quiet,
      // (or a dropped jaw under wide eyes: talking never widens them)
      Math.min(ramp(s.jaw, 0.12, 0.22), ramp(s.eyeWide, 0.05, 0.1)),
      // (or brows right up over wide eyes, lips shut: startled)
      Math.min(ramp(s.browUp, 0.4, 0.65), ramp(s.eyeWide, 0.07, 0.14)),
    ) * (1 - smiling) * (1 - s.shut),
    // (a hard scowl with the eyes narrowed and the mouth open on it: the
    // model scarcely ever scores the nose's sneer)
    angry: Math.min(ramp(s.browDown, 0.2, 0.34), Math.max(ramp(s.sneer, 0.2, 0.45), fierce, Math.min(Math.max(ramp(s.squint, 0.4, 0.7), ramp(s.browDown, 0.28, 0.4) * quiet), ramp(Math.max(s.open, s.stretch), 0.12, 0.3)))) * (1 - smiling) * (1 - crumple) * (1 - 0.6 * talking * (1 - ramp(s.browDown, 0.45, 0.6))),
    // (a scowl kept to oneself: lips shut, pressed or pushed out, or just
    // the eyes narrowed under it)
    huff: Math.min(ramp(s.browDown, 0.16, 0.32), Math.max(ramp(Math.max(s.press, s.round, -s.smile), 0.15, 0.4), ramp(s.squint, 0.35, 0.7))) * (1 - ramp(s.open, 0.15, 0.3)) * (1 - ramp(s.smile, 0.1, 0.35)) * (1 - crumple) * quiet,
    // (a grin is teeth held together: talking through a broad smile is a
    // smile)
    grin: Math.min(ramp(joy, 0.6, 0.85), ramp(Math.max(s.teeth, s.open), 0.3, 0.6)) * quiet,
    smile: ramp(joy, 0.24, 0.46),
    // (a broad smile thrown wide open; talking through one opens it less)
    laugh: 1.3 * Math.min(ramp(joy, 0.5, 0.75), ramp(s.open, 0.45 + 0.15 * talking, 0.75 + 0.1 * talking)),
    // (a face crumpling: corners down with the brows up in the middle or
    // the eyes screwed shut; wailing, eyes shut and brows up; or the sob
    // the model takes for a smile)
    cry: Math.max(
      Math.min(s.frown, Math.max(ramp(s.browUp, 0.2, 0.4), s.shut)) * ramp(s.open, 0.05, 0.25),
      Math.min(s.shut, ramp(s.open, 0.2, 0.4), Math.max(ramp(s.browUp, 0.15, 0.35), s.stretch)),
      hurt * ramp(Math.max(s.open, s.shut), 0.25, 0.55),
    ) * (1 - smiling) * (1 - 0.25 * talking),
    // (sorrow short of tears: pleading brows over eyes that aren't wide, or
    // the corners down without a scowl)
    sad: 0.95 * Math.max(
      hurt,
      crumple,
      Math.min(s.frown, Math.max(ramp(s.browUp, 0.2, 0.4) * (1 - ramp(s.eyeWide, 0.03, 0.08)), s.shut)),
      ramp(s.plead, 0.12, 0.28) * (1 - ramp(s.eyeWide, 0.03, 0.08)) * (1 - ramp(s.open, 0.45, 0.7)),
      s.frown * ramp(-s.smile, 0.2, 0.5) * (1 - ramp(s.browDown, 0.12, 0.25)) * (1 - ramp(s.browUp, 0.3, 0.5) * ramp(s.eyeWide, 0.03, 0.08)),
    ) * (1 - smiling) * quiet,
    smirk: Math.min(ramp(Math.abs(s.skew), 0.5, 0.85), ramp(joy, 0.15, 0.35)) * quiet,
    eyeroll: ramp(s.lookUp, 0.45, 0.65),
  }
  if (!hint) return v
  // Strong feelings look alike on a face (crying scowls, and a smile with no
  // teeth may be a brave one): what's said decides which it is.
  const { says: said } = hint
  const shy = 1 - ramp(s.teeth, 0.1, 0.5)
  const recast = (to: ExpressionId, from: ExpressionId[], k: number) => {
    const got = Math.max(...from.map((id) => v[id] ?? 0))
    v[to] = Math.max(v[to] ?? 0, Math.min(1, got) * Math.min(1, 1.3 * k))
    for (const id of from) v[id] = (v[id] ?? 0) * (1 - 0.8 * k)
  }
  const most = (m: keyof typeof MOODS) => said[m] >= 0.5 && said[m] === Math.max(...Object.values(said))
  if (most('sorrow')) {
    recast('sad', MOODS.anger, said.sorrow)
    recast('sad', MOODS.joy, said.sorrow * Math.max(shy, hint.crying))
  } else if (most('anger')) {
    recast('huff', MOODS.sorrow, said.anger * ramp(s.browDown, 0.08, 0.25))
    recast('angry', MOODS.joy, said.anger * shy * ramp(s.browDown, 0.12, 0.28))
  }
  // And a look the words they agree with shows sooner, one they go
  // against needs a plainer face.
  const moods = Object.keys(MOODS) as (keyof typeof MOODS)[]
  for (const m of moods) {
    const mine = hint.says[m]
    const other = Math.max(...moods.map((k) => (k === m ? 0 : hint.says[k])))
    const lean = mine >= other ? 0.9 * mine : -0.45 * (other - mine)
    for (const id of MOODS[m]) v[id] = Math.max(0, (v[id] ?? 0) * (1 + lean))
  }
  // A laugh or a sob heard from someone whose face is hard to read (turned
  // away, a hand over it) still shows, mildly.
  const blank = 1 - ramp(Math.max(0, ...Object.values(v)), 0.3, 0.6)
  if (hint.laughing) v.smile = Math.max(v.smile ?? 0, 0.7 * hint.laughing * blank)
  if (hint.crying) v.sad = Math.max(v.sad ?? 0, 0.7 * hint.crying * blank)
  return v
}

/** How much of each floating or painted mark shows, 0..1. */
export interface MarkLevels {
  sweat: number
  bigDrop: number
  vein: number
  steam: number
  gloom: number
  /** Tears down the cheeks. */
  tears: number
  /** Cross hatching and creases; a blush. */
  cross: number
  blush: number
}

/** Everything a head's face shows at one moment. */
export interface FaceState {
  /** The look it's in, or on its way to. */
  look: ExpressionId
  mouth: MouthPose
  brow: FacePose['brow']
  lid: number
  lidTilt: number
  eyes: FacePose['eyes']
  /** Lids drawn shut over the eyes while they change, 0..1. */
  cover: number
  marks: MarkLevels
}

const marksOf = (p: FacePose): MarkLevels => ({
  sweat: p.sweat ? 1 : 0,
  bigDrop: p.bigDrop ? 1 : 0,
  vein: p.vein ? 1 : 0,
  steam: p.steam ? 1 : 0,
  gloom: p.gloom ? 1 : 0,
  tears: p.tears ? 1 : 0,
  cross: p.cheeks === 'angry' ? 1 : 0,
  blush: p.cheeks === 'blush' ? 1 : 0,
})

/** A look held still, as posed. */
export const stillFace = (look: ExpressionId, p: FacePose): FaceState => ({ look, mouth: p.mouth, brow: p.brow, lid: p.lid, lidTilt: p.lidTilt, eyes: p.eyes, cover: 0, marks: marksOf(p) })

/** How long a look must be the one wanted before it shows (s). */
const WAIT = (id: ExpressionId) => (id === 'neutral' ? 0.2 : id === 'smirk' || id === 'sad' || id === 'huff' ? 0.35 : id === 'cry' ? 0.25 : 0.08)

/** Seconds the lids take to shut over eyes about to change, and to lift. */
const SHUT = 0.07
const LIFT = 0.14

/** Follows one wearer's face, frame to frame. */
export class FaceDriver {
  private s: Signals | null = null
  private at = -1
  /** Seconds watched (time may run backwards: a part played in reverse). */
  private clock = 0
  private look: ExpressionId = 'neutral'
  private since = 0
  private want: ExpressionId = 'neutral'
  private wantSince = 0
  private rest = new RestingFace()
  private sc: Partial<Record<ExpressionId, number>> = {}
  /** How fast the lips have been moving: words, or a held shape. */
  private busy = 0
  private lastOpen = 0
  /** Each look's share of the face, and how fast it's changing. */
  private w = new Map<ExpressionId, { x: number; v: number }>()
  private eyes: FacePose['eyes']
  private cover = 0
  private shutting = false
  private poses = new Map<ExpressionId, FacePose>()
  private poseOf: (id: ExpressionId) => FacePose

  constructor(poseOf: (id: ExpressionId) => FacePose) {
    this.poseOf = poseOf
  }

  private pose(id: ExpressionId): FacePose {
    let p = this.poses.get(id)
    if (!p) this.poses.set(id, (p = this.poseOf(id)))
    return p
  }

  update(rig: Rig, t: number): FaceState {
    // (played backwards, a face still moves from frame to frame)
    const dt = this.at < 0 || Math.abs(t - this.at) > 0.5 ? Infinity : Math.abs(t - this.at)
    this.at = t
    if (dt !== Infinity) this.clock += dt
    const now = this.clock
    const f = rig.eyes?.face
    const raw = signalsOf(f && this.rest.read(f, dt), rig)
    if (!this.s || dt === Infinity) this.start(raw, !!f, now, rig.eyes?.said)
    else if (dt > 0) this.step(this.s, raw, !!f, now, dt, rig.eyes?.said)
    return this.face(this.s!)
  }

  /** A face out of nowhere (the first frame, a photo): as it is, at once. */
  private start(raw: Signals, scored: boolean, t: number, hint?: MoodHint) {
    this.s = raw
    this.busy = 0
    this.lastOpen = raw.open
    this.sc = scores(raw, scored, 0, hint)
    this.look = this.want = this.best()
    this.since = this.wantSince = t
    this.w.clear()
    this.w.set(this.look, { x: 1, v: 0 })
    this.eyes = this.pose(this.look).eyes
    this.cover = 0
    this.shutting = false
  }

  private step(s: Signals, raw: Signals, scored: boolean, t: number, dt: number, hint?: MoodHint) {
    const ease = (tau: number) => 1 - Math.exp(-dt / tau)
    const talking = ramp(this.busy, 0.5, 1.6)
    // (only through a smile: an "ee" or an "f" lifts the lip too)
    raw.bare = ramp(s.teeth, 0.5, 0.85) * ramp(s.smile, 0.35, 0.6) * (1 - ramp(this.busy, 0.15, 0.6))
    for (const k of Object.keys(raw) as (keyof Signals)[]) {
      const d = raw[k] - s[k]
      // (the jaw snaps open and eases shut, as a mouth does in speech; the
      // rest moves fast for a real change and slowly for the model's
      // jitter; sobs come in waves)
      s[k] += d * ease(k === 'hurt' && d < 0 ? 0.7 : k === 'fierce' ? (d > 0 ? 0.08 : 0.3) : k === 'open' ? (d > 0 ? 0.03 : 0.055) : k === 'bare' ? 0.13 : k.startsWith('lift') || k.startsWith('down') ? 0.08 : 0.045 + 0.11 / (1 + 12 * Math.abs(d)))
    }
    this.busy += (Math.abs(raw.open - this.lastOpen) / dt - this.busy) * ease(0.35)
    this.lastOpen = raw.open
    // The look: the strongest clear one, steadied, held for a moment
    // before it shows, and shown for a while before it goes.
    const now = scores(s, scored, talking, hint)
    // (a smile lives on through the "oo"s and "m"s of what's being said)
    for (const [k, v] of Object.entries(now) as [ExpressionId, number][]) {
      const p = this.sc[k] ?? 0
      this.sc[k] = p + (v - p) * ease(v > p ? 0.045 : k === 'smile' ? 0.22 + 0.6 * talking : 0.22)
    }
    if (!scored) this.sc = {}
    const best = this.best()
    if (best !== this.want) {
      this.want = best
      this.wantSince = t
    }
    // (an unmistakable one shows at once; a lopsided word is over sooner
    // than a smirk, a frown of thought than a sulk)
    const sure = (this.sc[best] ?? 0) > 0.85
    if (best !== this.look && t - this.wantSince >= (sure ? 0.6 : 1) * WAIT(best) && t - this.since >= (sure ? 0.3 : 0.45)) {
      this.look = best
      this.since = t
    }
    // The weights spring to the look (all alike, so they always add up to
    // one): briskly into an expression, gently back to rest.
    if (!this.w.has(this.look)) this.w.set(this.look, { x: 0, v: 0 })
    const om = this.look === 'neutral' ? 13 : 19
    const n = Math.ceil(dt / 0.008)
    const h = dt / n
    for (const [id, w] of this.w) {
      const to = id === this.look ? 1 : 0
      for (let i = 0; i < n; i++) {
        w.v += (om * om * (to - w.x) - 2 * 0.9 * om * w.v) * h
        w.x += w.v * h
      }
      if (!to && Math.abs(w.x) < 0.002 && Math.abs(w.v) < 0.02) this.w.delete(id)
    }
    // The eyes change while the lids are down.
    const eyes = this.pose(this.look).eyes
    if (eyes !== this.eyes) this.shutting = true
    if (this.shutting) {
      if (this.cover >= 1) {
        this.eyes = eyes
        this.shutting = false
      } else this.cover = Math.min(1, this.cover + dt / SHUT)
    }
    if (!this.shutting) this.cover = Math.max(0, this.cover - dt / LIFT)
  }

  private best(): ExpressionId {
    let best: ExpressionId = 'neutral'
    let bv = 0.5
    for (const [k, v] of Object.entries(this.sc) as [ExpressionId, number][]) if (v > bv) [best, bv] = [k, v]
    // (staying in a look is easier than getting into it)
    const held = this.sc[this.look] ?? 0
    return this.look !== 'neutral' && held > 0.3 && bv < held + 0.25 ? this.look : best
  }

  /** The looks by their weights, and the wearer's own small movements on
   *  top: brows that lift and knit, eyes that crinkle. */
  private face(s: Signals): FaceState {
    const mouth = {} as MouthPose
    const brow: FacePose['brow'] = [{ raise: 0, tilt: 0 }, { raise: 0, tilt: 0 }]
    const marks: MarkLevels = { sweat: 0, bigDrop: 0, vein: 0, steam: 0, gloom: 0, tears: 0, cross: 0, blush: 0 }
    let lid = 0
    let lidTilt = 0
    let total = 0
    for (const w of this.w.values()) total += w.x
    for (const [id, { x }] of this.w) {
      const k = x / total
      const p = this.pose(id)
      const m = liveMouth(p, id, s)
      for (const key of Object.keys(m) as (keyof MouthPose)[]) {
        if (key === 'fang') mouth.fang = [(mouth.fang?.[0] ?? 0) + k * m.fang[0], (mouth.fang?.[1] ?? 0) + k * m.fang[1]]
        else mouth[key] = (mouth[key] ?? 0) + k * m[key]
      }
      brow.forEach((b, i) => {
        b.raise += k * p.brow[i].raise
        b.tilt += k * p.brow[i].tilt
      })
      lid += k * p.lid
      lidTilt += k * p.lidTilt
      const on = marksOf(p)
      for (const key of Object.keys(on) as (keyof MarkLevels)[]) marks[key] = Math.max(0, marks[key] + k * on[key])
    }
    // (less of the wearer's own brows once a look has posed them)
    const own = 0.4 + 0.6 * Math.max(0, Math.min(1, (this.w.get('neutral')?.x ?? 0) / total))
    const lift = [s.liftL, s.liftR]
    const down = [s.downL, s.downR]
    brow.forEach((b, i) => {
      b.raise += own * (0.11 * lift[i] - 0.05 * down[i] + 0.015 * s.open)
      b.tilt += own * (0.4 * down[i] - 0.15 * lift[i])
    })
    lid = Math.max(0, lid + own * (0.16 * s.squint * Math.max(0, s.smile) + 0.1 * (s.downL + s.downR) / 2 - 0.3 * s.eyeWide))
    // (sobbing, the mouth quivers)
    mouth.skew += 0.12 * Math.sin(this.at * 21) * marks.tears
    const c = this.cover
    return { look: this.look, mouth, brow, lid, lidTilt, eyes: this.eyes, cover: c * c * (3 - 2 * c), marks }
  }
}

/** The mouth for look `pose`, moved as the wearer's is. */
export function liveMouth(pose: FacePose, look: ExpressionId, s: Signals): MouthPose {
  const b = pose.mouth
  const cross = look === 'angry' || look === 'huff' || look === 'cry' || look === 'sad'
  // Talking (any look that keeps its teeth hidden): anime style, no teeth,
  // just a small soft mouth with the tongue low inside. It opens a little
  // less, rounds as it opens and draws in at the sides, and its corners
  // stay turned up, so a chatting head looks sweet rather than chomping.
  // Teeth show only for the looks that bare them (surprised, grin, angry),
  // or when the wearer plainly bares theirs.
  const talk = b.teeth === 0 && look !== 'cry'
  // (a laugh or a wail stays open between its "ha"s and sobs)
  const open = look === 'laugh' ? 0.4 + 0.6 * s.open : look === 'cry' ? 0.42 + 0.55 * s.open : talk ? s.open * 0.8 : s.open
  return {
    ...b,
    open,
    // (a cross face keeps its turned-down mouth; a smile can't go below
    // its own)
    smile: cross ? Math.min(b.smile, s.smile) : look === 'smile' || look === 'grin' || look === 'laugh' ? Math.max(b.smile * 0.8, s.smile * 1.3) : Math.max(talk ? 0.45 + 1.2 * Math.min(0, s.smile) : Math.min(0, s.smile), s.smile * 1.2),
    skew: look === 'smirk' ? b.skew : s.skew * 0.5,
    wide: b.wide * (1 + 0.25 * s.stretch - 0.3 * s.round) * (talk ? 1 - 0.22 * ramp(open, 0.05, 0.5) : 1),
    round: Math.max(s.round, b.round, look === 'surprised' ? 0.3 * open : talk ? 0.55 * ramp(open, 0.05, 0.45) : 0),
    line: b.line * (1 - ramp(open, 0.05, 0.2)),
    teeth: look === 'laugh' || look === 'cry' ? b.teeth : Math.max(b.teeth, 2 * s.bare),
    tongue: b.tongue || 0.6,
    box: b.box,
    // (teeth together only while the mouth's nearly shut)
    clench: b.clench * (1 - ramp(open, 0.2, 0.8)),
  }
}
