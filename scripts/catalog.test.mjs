// The emotion catalog (src/lib/moods.ts): every asset in the libraries is
// filed under at least one mood (or is a plain tool, GENERAL), every mood
// has something of each kind, and every id named is real.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MOODS, FAMILIES, GENERAL, moodsOf, showEmotionsOf } from '../src/lib/moods.ts'
import { EMOTIONS } from '../src/lib/show/emotions.ts'
import { ART, TEXT_STYLES } from '../src/lib/stickers.ts'
import { SOUNDS, findSound } from '../src/lib/video/sounds.ts'
import { SCENES } from '../src/lib/video/scene.ts'

const missing = (list) => assert.deepEqual(list, [])

test('every mood is in a family, and every family has moods', () => {
  const ids = new Set(FAMILIES.map((f) => f.id))
  missing(MOODS.filter((m) => !ids.has(m.family)).map((m) => m.id))
  missing(FAMILIES.filter((f) => moodsOf(f.id).length === 0).map((f) => f.id))
  assert.equal(new Set(MOODS.map((m) => m.id)).size, MOODS.length, 'mood ids are unique')
})

test('every mood has stickers, sounds, text styles and scene effects', () => {
  for (const m of MOODS) for (const k of ['stickers', 'sounds', 'text', 'effects']) assert.ok(m[k].length > 0, `${m.id} has no ${k}`)
})

test('every id a mood names exists', () => {
  const art = new Set(ART.map((a) => a.id))
  const text = new Set(TEXT_STYLES.map((t) => t.id))
  const scenes = new Set(SCENES.map((s) => s.id))
  missing(MOODS.flatMap((m) => m.stickers.filter((id) => !art.has(id)).map((id) => `${m.id}: ${id}`)))
  missing(MOODS.flatMap((m) => m.sounds.filter((id) => !findSound(id)).map((id) => `${m.id}: ${id}`)))
  missing(MOODS.flatMap((m) => m.text.filter((id) => !text.has(id)).map((id) => `${m.id}: ${id}`)))
  missing(MOODS.flatMap((m) => m.effects.filter((id) => !scenes.has(id)).map((id) => `${m.id}: ${id}`)))
})

test('every show template is filed under a mood', () => {
  missing(EMOTIONS.filter((e) => !MOODS.some((m) => m.id === e.mood)).map((e) => e.id))
})

test('every asset is filed under a mood, or is a plain tool', () => {
  const inMoods = (k) => new Set(MOODS.flatMap((m) => m[k]))
  const hostExpr = new Set(MOODS.flatMap((m) => showEmotionsOf(m.id).map((e) => e.id)))
  const stickers = inMoods('stickers')
  missing(ART.filter((a) => !stickers.has(a.id) && !GENERAL.stickerGroups.includes(a.group) && !GENERAL.stickers.includes(a.id) && !(a.host && hostExpr.has(a.id.split('-').pop()))).map((a) => a.id))
  const sounds = inMoods('sounds')
  missing(SOUNDS.filter((s) => !sounds.has(s.id) && !GENERAL.soundGroups.includes(s.group)).map((s) => s.id))
  const text = inMoods('text')
  missing(TEXT_STYLES.filter((t) => !text.has(t.id) && !GENERAL.text.includes(t.id)).map((t) => t.id))
  const scenes = inMoods('effects')
  missing(SCENES.filter((s) => !scenes.has(s.id) && !GENERAL.sceneGroups.includes(s.group)).map((s) => s.id))
})
