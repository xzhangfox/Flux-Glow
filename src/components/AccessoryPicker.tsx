import { useState, useSyncExternalStore } from 'react'
import { getPreferences, getServerPreferences, subscribe } from '../../flux-ui/ambient'
import { ACCESSORIES, type AccessoryId } from '../lib/ar/headAccessories'
import { headAccessories, setHeadAccessories } from '../lib/effectPrefs'
import { effectsChanged } from '../lib/effects'
import { IconClose } from './icons'

// What an animal head can wear (opened by holding the head in the Effects
// strip): each a toggle, any mix, remembered per head.

/** The effects that can wear accessories. */
export const ACCESSORY_HEADS = new Set(['foxhead', 'huskyhead', 'shibahead', 'alienhead', 'bearhead'])

const LABELS: Record<AccessoryId, { en: string; zh: string }> = {
  hat: { en: 'Santa hat', zh: '圣诞帽' },
  glasses: { en: 'Candy cane', zh: '拐杖糖眼镜' },
  lights: { en: 'Lights', zh: '圣诞彩灯' },
}

function Art({ id }: { id: AccessoryId }) {
  if (id === 'hat')
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path d="M10 34 C14 20 22 10 31 9 C38 9 41 15 41 21 C38 17 34 16 32 19 C34 24 36 29 38 34 Z" fill="#d3192b" />
        <circle cx="41" cy="22" r="4.2" fill="#fbf8f3" />
        <rect x="7" y="32" width="34" height="7" rx="3.5" fill="#fbf8f3" />
      </svg>
    )
  if (id === 'glasses')
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <defs>
          <pattern id="acc-cane" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" fill="#fbf7f2" />
            <rect width="2.6" height="5" fill="#d3192b" />
          </pattern>
        </defs>
        <g fill="none" stroke="url(#acc-cane)" strokeWidth="3.2" strokeLinecap="round">
          <circle cx="15" cy="26" r="8" />
          <circle cx="33" cy="26" r="8" />
          <path d="M23 24 Q24 21 25 24" />
          <path d="M7 24 L4 20 Q3 16 6 16" />
          <path d="M41 24 L44 20 Q45 16 42 16" />
        </g>
      </svg>
    )
  const bulbs = [
    [9, 22, '#ff2a2a'],
    [19, 28, '#ffc21a'],
    [29, 28, '#19c45a'],
    [39, 22, '#1f8bff'],
  ] as const
  return (
    <svg viewBox="0 0 48 48" className="w-9 h-9">
      <path d="M3 14 Q14 26 24 20 Q34 26 45 14" fill="none" stroke="#2f6b40" strokeWidth="1.8" />
      {bulbs.map(([x, y, c], i) => (
        <g key={i}>
          <circle cx={x} cy={y + 6} r="6" fill={c} opacity="0.25" />
          <rect x={x - 2} y={y - 2} width="4" height="4" rx="1" fill="#1a4a2a" />
          <ellipse cx={x} cy={y + 6} rx="3.4" ry="5" fill={c} />
        </g>
      ))}
    </svg>
  )
}

export default function AccessoryPicker({ effectId, label, onClose }: { effectId: string; label: string; onClose: () => void }) {
  const zh = useSyncExternalStore(subscribe, getPreferences, getServerPreferences).language === 'zh'
  const [on, setOn] = useState(() => new Set(headAccessories(effectId)))
  const toggle = (id: AccessoryId) => {
    const next = new Set(on)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setOn(next)
    setHeadAccessories(effectId, next)
    // (whatever shows a still redraws with it)
    effectsChanged()
  }
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-3">
        <span className="text-[13px] font-semibold text-white">
          {zh ? '配饰' : 'Accessories'} <span className="text-white/45 font-normal">· {label}</span>
        </span>
        <button onClick={onClose} aria-label={zh ? '完成' : 'Done'} className="h-7 px-3 rounded-full bg-white/10 text-[11.5px] font-medium text-white/85 flex items-center gap-1">
          <IconClose className="w-3.5 h-3.5" />
          {zh ? '完成' : 'Done'}
        </button>
      </div>
      <div className="flex gap-2.5">
        {ACCESSORIES.map((id) => {
          const sel = on.has(id)
          return (
            <button key={id} onClick={() => toggle(id)} aria-pressed={sel} className="flex flex-col items-center gap-1.5 flex-1 min-w-0">
              <span className={`relative w-full h-14 rounded-xl flex items-center justify-center bg-white/[0.06] transition ${sel ? 'ring-2 ring-primary ring-offset-2 ring-offset-black/60 bg-white/[0.12]' : 'ring-1 ring-white/10'}`}>
                <Art id={id} />
              </span>
              <span className={`text-[10.5px] font-medium leading-none whitespace-nowrap ${sel ? 'text-primary' : 'text-white/75'}`}>{zh ? LABELS[id].zh : LABELS[id].en}</span>
            </button>
          )
        })}
      </div>
      <p className="text-[11px] text-white/55 mt-2.5">{zh ? '可同时佩戴多件，每个兽头单独记住。' : 'Wear any mix. Each head remembers its own.'}</p>
    </div>
  )
}

/** The hint under the strip while an animal head is on. */
export function AccessoryHint() {
  const zh = useSyncExternalStore(subscribe, getPreferences, getServerPreferences).language === 'zh'
  return <p className="text-[11px] text-white/55 mt-2.5">{zh ? '长按兽头可添加圣诞配饰。' : 'Hold a head to add holiday accessories.'}</p>
}
