import type { AccessoryId } from './ar/headAccessories'

// How effects behave, remembered across visits (Settings).

const BLINK_KEY = 'glow_effects_blink'

let blink: boolean | null = null

/** Brief, synchronized animal-head blinks (on by default).
 *  Off, their eyes stay open whatever the wearer's do. */
export function effectsBlink(): boolean {
  if (blink === null) {
    try {
      blink = localStorage.getItem(BLINK_KEY) !== '0'
    } catch {
      blink = true
    }
  }
  return blink
}

export function setEffectsBlink(on: boolean) {
  blink = on
  try {
    localStorage.setItem(BLINK_KEY, on ? '1' : '0')
  } catch {
    // (private mode: just this session)
  }
}

// Holiday accessories on the animal heads (hold a head in the Effects
// strip), remembered per head.

const ACC_KEY = 'glow_head_accessories'
let acc: Record<string, AccessoryId[]> | null = null
const accSets = new Map<string, ReadonlySet<AccessoryId>>()

function loadAcc(): Record<string, AccessoryId[]> {
  if (acc === null) {
    try {
      const v = JSON.parse(localStorage.getItem(ACC_KEY) ?? '{}')
      acc = v && typeof v === 'object' ? v : {}
    } catch {
      acc = {}
    }
  }
  return acc!
}

/** The accessories worn with animal head `effectId` (e.g. 'foxhead'). */
export function headAccessories(effectId: string): ReadonlySet<AccessoryId> {
  let s = accSets.get(effectId)
  if (!s) accSets.set(effectId, (s = new Set(loadAcc()[effectId] ?? [])))
  return s
}

export function setHeadAccessories(effectId: string, on: Iterable<AccessoryId>) {
  const list = [...new Set(on)]
  loadAcc()[effectId] = list
  accSets.set(effectId, new Set(list))
  try {
    localStorage.setItem(ACC_KEY, JSON.stringify(acc))
  } catch {
    // (private mode: just this session)
  }
}
