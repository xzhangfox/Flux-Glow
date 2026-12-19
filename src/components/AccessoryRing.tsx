import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { getPreferences, getServerPreferences, subscribe } from '../../flux-ui/ambient'
import { ACCESSORIES, type AccessoryId } from '../lib/ar/headAccessories'
import { headAccessories, setHeadAccessories } from '../lib/effectPrefs'
import { effectsChanged } from '../lib/effects'

// What an animal head can wear: hold a head in the Effects strip and it
// lifts up with its accessories in a ring of bubbles around it; tap one to
// put it on, again to take it off (any mix, remembered per head).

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
    else next.add(id)
    setOn(next)
    setHeadAccessories(effectId, next)
    navigator.vibrate?.(8)
    // (whatever shows a still redraws with it)
    effectsChanged()
  }
  // The bubbles fan out over the head (up to 4 in the first arc, more in a
  // second arc further out), so the whole fan sits above the held tile and
  // the strip stays in view; kept on screen.
  const n = ACCESSORIES.length
  const inner = Math.min(n, 4)
  const R = [104, 172]
  const angle = (i: number) => {
    const ring = i < inner ? 0 : 1
    const m = ring ? n - inner : inner
    const k = ring ? i - inner : i
    const step = m > 1 ? Math.min(Math.PI / 3.6, (Math.PI * 5) / 6 / (m - 1)) : 0
    return { ring, a: -Math.PI / 2 + (k - (m - 1) / 2) * step }
  }
  const spots = ACCESSORIES.map((_, i) => angle(i))
  // (how far the bubbles, with their labels, reach below and above the centre)
  const below = Math.max(48, ...spots.map(({ ring, a }) => R[ring] * Math.sin(a) + 50))
  const above = Math.max(48, ...spots.map(({ ring, a }) => -R[ring] * Math.sin(a) + 34))
  const side = (n > inner ? R[1] : R[0]) + 40
  const W = window.innerWidth
  const cx = Math.min(Math.max(from.left + from.width / 2, side + 8), W - side - 8)
  const cy = Math.max(above + 40, from.top - 10 - below)
  const spot = (i: number) => ({ x: cx + Math.cos(spots[i].a) * R[spots[i].ring], y: cy + Math.sin(spots[i].a) * R[spots[i].ring] })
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
      {ACCESSORIES.map((id, i) => {
        const p = spot(i)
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
        {zh ? '点气泡戴上，再点一下摘下 · 可以叠戴' : 'Tap to wear, again to take off · mix freely'}
      </p>
    </div>,
    document.body,
  )
}

/** The hint under the strip: holding a head opens its accessories. */
export function AccessoryHint() {
  const zh = useSyncExternalStore(subscribe, getPreferences, getServerPreferences).language === 'zh'
  return <p className="text-[11px] text-white/55 mt-2.5">{zh ? '长按兽头，换圣诞配件。' : 'Hold a head to dress it up.'}</p>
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
