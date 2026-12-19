import { useState, useSyncExternalStore } from 'react'
import { getPreferences, getServerPreferences, subscribe } from '../../flux-ui/ambient'
import { FAMILIES, MOODS, moodsOf, type Mood } from '../lib/moods'

// The emotion picker the mood, sticker, text, sound and scene panels share:
// a family (Happy, Surprised, Awkward…), then a mood in it. The mood picked
// last stays picked in every panel.

let last = MOODS[0].id

export function useMood(): [Mood, (id: string) => void] {
  const [id, setId] = useState(last)
  return [MOODS.find((m) => m.id === id) ?? MOODS[0], (v: string) => setId((last = v))]
}

export const useZh = () => useSyncExternalStore(subscribe, getPreferences, getServerPreferences).language === 'zh'

/** `value` '' shows the families with no mood picked (a panel showing
 *  everything); picking a family then picks its first mood. */
export default function MoodChips({ value, onChange, className = '' }: { value: string; onChange: (id: string) => void; className?: string }) {
  const zh = useZh()
  const current = MOODS.find((m) => m.id === value)
  const [open, setOpen] = useState(current?.family ?? MOODS[0].family)
  const family = current?.family ?? open
  const chip = 'h-7 rounded-full text-[11.5px] font-semibold flex items-center gap-1 flex-shrink-0 border transition-[background-color,color,border-color,transform] duration-200 active:scale-95'
  return (
    <div className={className}>
      <div className="flex gap-1 overflow-x-auto no-scrollbar -mx-1 px-1 mb-1.5" role="tablist" aria-label={zh ? '情绪大类' : 'Feelings'}>
        {FAMILIES.map((f) => {
          const on = !!current && f.id === family
          return (
            <button
              key={f.id}
              role="tab"
              aria-selected={on}
              onClick={() => {
                setOpen(f.id)
                onChange(moodsOf(f.id)[0].id)
              }}
              className={`${chip} pl-1.5 pr-2.5 ${on ? 'bg-primary/20 text-primary border-primary/60' : 'bg-transparent text-white/60 border-transparent hover:text-white/85'}`}
            >
              <span className="text-[14px] leading-none">{f.icon}</span>
              {zh ? f.zh : f.label}
            </button>
          )
        })}
      </div>
      {current && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1" role="tablist" aria-label={zh ? '情绪' : 'Moods'}>
          {moodsOf(family).map((m) => (
            <button
              key={m.id}
              role="tab"
              aria-selected={value === m.id}
              onClick={() => onChange(m.id)}
              className={`${chip} pl-1.5 pr-2.5 ${value === m.id ? 'bg-white text-black border-white' : 'bg-white/[0.06] text-white/80 border-white/10'}`}
            >
              <span className="text-[14px] leading-none">{m.icon}</span>
              {zh ? m.zh : m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** The mood's ready line, in the device's language. */
export const moodSample = (m: Mood) => (typeof navigator !== 'undefined' && navigator.language.startsWith('zh') ? m.sample[0] : m.sample[1])
