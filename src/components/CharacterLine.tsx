import { useSyncExternalStore } from 'react'
import { getPreferences, getServerPreferences, subscribe } from '../../flux-ui/ambient'
import { effectLabel, findEffect } from '../lib/effects'

/** Under the Effects strip: who the character you're wearing is. */
export default function CharacterLine({ id }: { id: string }) {
  const zh = useSyncExternalStore(subscribe, getPreferences, getServerPreferences).language === 'zh'
  const e = findEffect(id)
  if (!e.trait) return null
  return (
    <p className="text-[11.5px] text-white/70 mt-2.5 text-center" data-testid="character-line">
      <span className="font-semibold text-white">{effectLabel(e)}</span>
      <span className="ml-2">{zh ? e.trait.zh : e.trait.en}</span>
    </p>
  )
}
