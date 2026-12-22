import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { getPreferences, getServerPreferences, subscribe } from '../../flux-ui/ambient'
import { ACCESSORIES, SLOT, type AccessoryId } from '../lib/ar/headAccessories'
import { headAccessories, setHeadAccessories } from '../lib/effectPrefs'
import { effectsChanged } from '../lib/effects'

// What an animal head can wear: hold a head in the Effects strip and it
// lifts up with its accessories in a ring of bubbles around it; tap one to
// put it on, again to take it off (any mix, but one hat, one pair of
// glasses and one earring at a time; remembered per head).

const LABELS: Record<AccessoryId, { en: string; zh: string }> = {
  guapi: { en: 'Silk cap', zh: '瓜皮帽' },
  glasses2027: { en: '2027 glasses', zh: '2027 眼镜' },
  firecrackers: { en: 'Firecrackers', zh: '鞭炮耳饰' },
  hat: { en: 'Santa hat', zh: '圣诞帽' },
  glasses: { en: 'Candy cane', zh: '拐杖糖眼镜' },
  lights: { en: 'Lights', zh: '圣诞彩灯' },
  beret: { en: 'Beret', zh: '导演贝雷帽' },
  hoop: { en: 'Clapper hoop', zh: '场记板耳环' },
}

function Art({ id }: { id: AccessoryId }) {
  if (id === 'guapi')
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path d="M8 33 C8 20 15 13 24 13 C33 13 40 20 40 33 Z" fill="#1c1c26" />
        <path d="M24 13 L24 33 M16 15.5 C14 21 13.5 27 14 33 M32 15.5 C34 21 34.5 27 34 33" stroke="#c9973a" strokeWidth="1.2" fill="none" />
        <rect x="6" y="31" width="36" height="5" rx="2.5" fill="#0e0e14" />
        <circle cx="24" cy="10.5" r="4" fill="#d81e28" />
        <ellipse cx="24" cy="33.5" rx="3" ry="2.4" fill="#2fae6a" stroke="#e8b84a" strokeWidth="1" />
      </svg>
    )
  if (id === 'glasses2027')
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <g fontSize="12" fontWeight="900" fontFamily="Arial Black, Impact, sans-serif" fill="#f2c14e" stroke="#b30f19" strokeWidth="1.3" paintOrder="stroke" textAnchor="middle">
          <text x="14" y="15">20</text>
          <text x="34" y="15">27</text>
        </g>
        <g stroke="#e8b84a" strokeWidth="1.4">
          <path d="M11 16 V22 M17 16 V22 M31 16 V22 M37 16 V22" />
        </g>
        <g fill="#e8b84a">
          {[11, 17, 31, 37].map((x) => <circle key={x} cx={x} cy="22.5" r="1.4" />)}
        </g>
        <g fill="#ffcf6a55" stroke="#e8b84a" strokeWidth="2.4">
          <circle cx="14" cy="30" r="7" />
          <circle cx="34" cy="30" r="7" />
        </g>
        <path d="M21 29 Q24 26.5 27 29 M7 29 L4 26 M41 29 L44 26" stroke="#d0141f" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </svg>
    )
  if (id === 'firecrackers')
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <circle cx="24" cy="6" r="3" fill="none" stroke="#e8b84a" strokeWidth="1.8" />
        <path d="M24 9 L24 15" stroke="#c8101c" strokeWidth="1.6" />
        <rect x="21" y="14" width="6" height="6" transform="rotate(45 24 17)" fill="#d0141f" />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x="13" y={21 + i * 6} width="10" height="4.6" rx="1" fill="#d0141f" stroke="#f2c14e" strokeWidth="0.8" transform={`rotate(-30 23 ${23 + i * 6})`} />
            <rect x="25" y={21 + i * 6} width="10" height="4.6" rx="1" fill="#d0141f" stroke="#f2c14e" strokeWidth="0.8" transform={`rotate(30 25 ${23 + i * 6})`} />
          </g>
        ))}
        <path d="M21 41 L27 41 L28.5 47 L19.5 47 Z" fill="#e0202b" />
      </svg>
    )
  if (id === 'beret')
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path d="M24 9 L24 14" stroke="#5a443b" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M6 27 C4 17 14 12 24 12 C34 12 44 17 42 27 C41 31 36 32 24 32 C12 32 7 31 6 27 Z" fill="#5a443b" />
        <path d="M11 21 C14 17 19 15.5 23 15.5" stroke="#8a6d5f" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <path d="M10 30 Q24 34 38 30 L38 33 Q24 37 10 33 Z" fill="#1d1714" />
        <path d="M11 33 Q24 37 37 33 Q34 41 24 41 Q14 41 11 33 Z" fill="#48362f" />
        <rect x="19.5" y="22.5" width="9" height="6.5" rx="1" fill="#e8b84a" />
        <rect x="21" y="25.2" width="6" height="2.6" fill="#1d1714" />
      </svg>
    )
  if (id === 'hoop')
    return (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <circle cx="24" cy="25" r="14" fill="none" stroke="#f4f2ec" strokeWidth="6.5" />
        <circle cx="24" cy="25" r="14" fill="none" stroke="#17191c" strokeWidth="6.5" strokeDasharray="5.5 5.5" />
        <circle cx="24" cy="25" r="17.4" fill="none" stroke="#c9ccd1" strokeWidth="0.9" />
        <circle cx="24" cy="25" r="10.6" fill="none" stroke="#c9ccd1" strokeWidth="0.9" />
        <circle cx="24" cy="9" r="2.6" fill="#e8b84a" />
      </svg>
    )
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

export default function AccessoryRing({ effectId, label, thumb, from, onClose }: {
  effectId: string
  label: string
  /** the head's preview picture */
  thumb?: string
  /** where the held tile is on screen: the head lifts out of it */
  from: DOMRect
  onClose: () => void
}) {
  const zh = useSyncExternalStore(subscribe, getPreferences, getServerPreferences).language === 'zh'
  const [on, setOn] = useState(() => new Set(headAccessories(effectId)))
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    first.current?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    // The hold that opened the ring ends in a click (on whatever is under
    // the finger now): swallowed, so it doesn't count as a tap outside the
    // panel; a fresh press after that is a real tap.
    let held = true
    const press = () => (held = false)
    const release = (e: MouseEvent) => {
      if (!held) return
      held = false
      e.stopPropagation()
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('click', release, true)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('pointerdown', press, true)
      window.removeEventListener('click', release, true)
      back?.focus?.({ preventScroll: true })
    }
  }, [onClose])
  const toggle = (id: AccessoryId) => {
    const next = new Set(on)
    if (next.has(id)) next.delete(id)
    else {
      // (one hat, one pair of glasses, one earring: the other comes off)
      for (const x of next) if (SLOT[x] && SLOT[x] === SLOT[id]) next.delete(x)
      next.add(id)
    }
    setOn(next)
    setHeadAccessories(effectId, next)
    navigator.vibrate?.(8)
    // (whatever shows a still redraws with it)
    effectsChanged()
  }
  // Eight places in a ring round the lifted head, clockwise from the top
  // (the ones not used yet stay as empty bubbles); kept on screen.
  const SLOTS = 8
  const R = 120
  const ids: (AccessoryId | null)[] = Array.from({ length: SLOTS }, (_, i) => ACCESSORIES[i] ?? null)
  const angle = (i: number) => -Math.PI / 2 + (i / SLOTS) * Math.PI * 2
  const reach = R + 44
  const W = window.innerWidth
  const cx = Math.min(Math.max(from.left + from.width / 2, reach + 8), W - reach - 8)
  // (above the held tile where there's room, else as high as fits)
  const cy = Math.min(Math.max(reach + 40, from.top - 10 - reach), window.innerHeight - reach - 8)
  const above = reach
  const spot = (i: number) => ({ x: cx + Math.cos(angle(i)) * R, y: cy + Math.sin(angle(i)) * R })
  const lift = { '--fg-from-x': `${from.left + from.width / 2 - cx}px`, '--fg-from-y': `${from.top + from.height / 2 - cy}px` } as CSSProperties
  return createPortal(
    <div data-keep-panel role="dialog" aria-modal="true" aria-label={zh ? `${label} 的配件` : `${label} accessories`} className="fixed inset-0 z-[80] fg-ring-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <button
        onClick={onClose}
        aria-label={zh ? '完成' : 'Done'}
        className="absolute w-24 h-24 -ml-12 -mt-12 rounded-full overflow-hidden ring-2 ring-white/80 shadow-[0_10px_40px_rgba(0,0,0,0.55)] bg-white/10 fg-ring-head"
        style={{ left: cx, top: cy, ...lift }}
      >
        {thumb && <img src={thumb} alt="" className="w-full h-full object-cover" draggable={false} />}
      </button>
      {ids.map((id, i) => {
        const p = spot(i)
        if (!id)
          return <span key={`empty-${i}`} aria-hidden="true" className="absolute -ml-8 -mt-8 w-16 h-16 rounded-full border border-dashed border-white/25 bg-white/[0.04] fg-ring-bubble" style={{ left: p.x, top: p.y, animationDelay: `${60 + i * 45}ms` }} />
        const sel = on.has(id)
        return (
          <button
            key={id}
            ref={i === 0 ? first : undefined}
            onClick={() => toggle(id)}
            aria-pressed={sel}
            className="absolute -ml-8 -mt-8 w-16 flex flex-col items-center gap-1 fg-ring-bubble"
            style={{ left: p.x, top: p.y, animationDelay: `${60 + i * 45}ms` }}
          >
            <span className={`relative w-16 h-16 rounded-full flex items-center justify-center backdrop-blur-md transition-transform duration-150 active:scale-90 ${sel ? 'bg-primary/25 ring-2 ring-primary shadow-[0_0_18px_rgba(var(--primary-rgb),0.55)]' : 'bg-white/15 ring-1 ring-white/30'}`}>
              <Art id={id} />
              {sel && (
                <span className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full bg-primary text-black flex items-center justify-center shadow">
                  <svg viewBox="0 0 16 16" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5l3 3 6-7" /></svg>
                </span>
              )}
            </span>
            <span className={`text-[11px] font-semibold leading-none whitespace-nowrap drop-shadow ${sel ? 'text-primary' : 'text-white'}`}>{zh ? LABELS[id].zh : LABELS[id].en}</span>
          </button>
        )
      })}
      <p className="absolute -translate-x-1/2 text-center text-[12px] font-medium text-white/85 whitespace-nowrap fg-ring-bubble" style={{ left: cx, top: cy - above - 26, animationDelay: '200ms' }}>
        {zh ? '点气泡戴上，再点一下摘下 · 帽子、眼镜、耳饰各戴一件' : 'Tap to wear, again to take off · one hat, glasses, earring'}
      </p>
    </div>,
    document.body,
  )
}

/** The hint under the strip: holding a head opens its accessories. */
export function AccessoryHint() {
  const zh = useSyncExternalStore(subscribe, getPreferences, getServerPreferences).language === 'zh'
  return <p className="text-[11px] text-white/55 mt-2.5">{zh ? '长按兽头，换配件。' : 'Hold a head to dress it up.'}</p>
}

/** The corner mark on a head that has accessories to try. */
export function AccessoryMark() {
  return (
    <svg viewBox="0 0 16 16" className="w-2.5 h-2.5" aria-hidden="true">
      <path d="M3 12 C4.5 7 7.5 3.5 10.5 3.5 C13 3.5 13.5 6 13.5 7.5 L11 7 Z" fill="#ff4d5e" />
      <circle cx="13.6" cy="7.6" r="1.6" fill="#fff" />
      <rect x="2" y="11" width="10" height="2.6" rx="1.3" fill="#fff" />
    </svg>
  )
}
