import type { EditParams } from '../pipeline'
import type { SavedOverlay } from './overlays'
import type { Range } from './cuts'
import type { Danmaku } from './danmaku'
import type { Music, SoundClip } from './sounds'
import type { SceneClip } from './scene'
import type { Freeze, Speed } from './timemap'
import type { RefSlot } from './refs'

// The video being edited, kept on this device as it's edited: the clip
// itself (so it can be opened again from the welcome screen) and every
// edit — retouching per person, the cut, text and stickers. One draft: the
// latest video edited. Opening the same clip again carries on from it.

export interface DraftEdits {
  all: EditParams
  per: Record<number, EditParams>
  off: Record<number, boolean>
  overlays: SavedOverlay[]
  trim: { start: number; end: number | null }
  fixedCam: boolean
  // (later additions: absent from older drafts)
  cuts?: Range[]
  danmaku?: Danmaku[]
  sounds?: SoundClip[]
  volume?: number
  scenes?: SceneClip[]
  music?: Music | null
  speeds?: Speed[]
  freezes?: Freeze[]
  /** the cold open (source seconds), played first */
  intro?: [number, number] | null
  /** the whole video's pace (1.2: 20% faster) */
  pace?: number
  /** Photos, film clips and music videos laid over the talk */
  refs?: RefSlot[]
  /** Tracks left out of the export (Timeline keys, and 'captions') */
  hidden?: string[]
}

export interface Draft {
  /** Which clip: its size, type and name. */
  sig: string
  /** Its file name. */
  name: string
  /** The clip (left out when too big to keep). */
  source: Blob | null
  edits: DraftEdits
  savedAt: number
  /** A small picture of it, for the welcome screen (data URL). */
  thumb: string | null
}

/** Clips bigger than this aren't copied into the draft (only the edits are
 *  kept, for when the same clip is opened again). */
const KEEP_MAX = 1.5e9

const DB = 'flux-glow-drafts'
const STORE = 'drafts'
const KEY = 'video'

export const sigOf = (b: Blob) => `${b.size}:${b.type}:${(b as File).name ?? ''}`

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

async function tx<R>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R>): Promise<R> {
  const db = await open()
  try {
    return await new Promise<R>((resolve, reject) => {
      const t = db.transaction(STORE, mode)
      const r = fn(t.objectStore(STORE))
      t.oncomplete = () => resolve(r.result)
      t.onerror = () => reject(t.error)
      t.onabort = () => reject(t.error)
    })
  } finally {
    db.close()
  }
}

export async function loadDraft(): Promise<Draft | null> {
  try {
    return ((await tx('readonly', (s) => s.get(KEY))) as Draft | undefined) ?? null
  } catch {
    return null
  }
}

/** Saves the edits for `source` (the clip itself too, the first time). */
export async function saveDraft(source: Blob, edits: DraftEdits, thumb: string | null): Promise<void> {
  const sig = sigOf(source)
  try {
    const old = await loadDraft()
    const keep = old?.sig === sig ? old.source : source.size <= KEEP_MAX ? source : null
    const d: Draft = { sig, name: (source as File).name || 'video.mp4', source: keep, edits, savedAt: Date.now(), thumb: thumb ?? (old?.sig === sig ? old.thumb : null) }
    await tx('readwrite', (s) => s.put(d, KEY))
  } catch (e) {
    console.warn("Couldn't save the video draft", e)
  }
}

export async function clearDraft(): Promise<void> {
  try {
    await tx('readwrite', (s) => s.delete(KEY))
  } catch {
    // (nothing to clear)
  }
}
