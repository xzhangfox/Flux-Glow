import { useState } from 'react'
import { MOODS, type Mood } from '../lib/moods'

// The row of moods (horror, shock, romance…) the sticker, text, sound and
// scene panels share: the one picked last stays picked in every panel.

let last = MOODS[0].id

export function useMood(): [Mood, (id: string) => void] {
  const [id, setId] = useState(last)
  return [MOODS.find((m) => m.id === id) ?? MOODS[0], (v: string) => setId((last = v))]
}

export default function MoodChips({ value, onChange, className = '' }: { value: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div className={`flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 ${className}`} role="tablist" aria-label="Moods">
      {MOODS.map((m) => (
        <button
          key={m.id}
          role="tab"
          aria-selected={value === m.id}
          onClick={() => onChange(m.id)}
          className={`h-7 pl-1.5 pr-2.5 rounded-full text-[11.5px] font-semibold flex items-center gap-1 flex-shrink-0 border transition ${value === m.id ? 'bg-white text-black border-white' : 'bg-white/[0.06] text-white/80 border-white/10'}`}
        >
          <span className="text-[14px] leading-none">{m.icon}</span>
          {m.label}
        </button>
      ))}
    </div>
  )
}

/** The mood's ready line, in the device's language. */
export const moodSample = (m: Mood) => (typeof navigator !== 'undefined' && navigator.language.startsWith('zh') ? m.sample[0] : m.sample[1])
