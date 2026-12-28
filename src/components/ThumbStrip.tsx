import { tr } from '../lib/i18n'
import { useRef, useState, type ReactNode } from 'react'
import { FADE_RIGHT_STYLE, useScrollFade, useStartAtChosen } from './useScrollFade'
import { IconSpinner } from './icons'

// A row of previews rendered on the user's own face (Looks, Effects), the
// same pattern as the filter strip.

export default function ThumbStrip({
  items,
  thumbs,
  selected,
  onSelect,
  fallback,
  onLongPress,
  holdable,
}: {
  items: { id: string; label: string; badge?: ReactNode }[]
  thumbs: Record<string, string>
  selected: string | null
  onSelect: (id: string) => void
  /** Rendered in place of a thumbnail (e.g. an icon for "None"). */
  fallback?: (id: string) => ReactNode | null
  /** Held (not tapped): items it returns true for open something more
   *  (an animal head's accessories), from the held tile `el`. */
  onLongPress?: (id: string, el: HTMLElement) => boolean
  /** the items a hold does something for (they show it filling up) */
  holdable?: ReadonlySet<string>
}) {
  const rowRef = useRef<HTMLDivElement>(null)
  // Long press: fires after a beat held still; the tap that ends it is
  // swallowed. Scrolling the strip (moving) cancels it.
  const hold = useRef<{ timer: number; x: number; y: number; fired: boolean } | null>(null)
  const [holding, setHolding] = useState<string | null>(null)
  const cancelHold = () => {
    if (hold.current) clearTimeout(hold.current.timer)
    setHolding(null)
  }
  const fadeRight = useScrollFade(rowRef)
  useStartAtChosen(rowRef)
  return (
    <div ref={rowRef} className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1 pt-1" style={fadeRight ? FADE_RIGHT_STYLE : undefined}>
      {items.map((it) => {
        const on = it.id === selected
        const custom = fallback?.(it.id)
        const src = thumbs[it.id]
        return (
          <button
            key={it.id}
            onClick={() => {
              if (hold.current?.fired) {
                hold.current = null
                return
              }
              onSelect(it.id)
            }}
            onPointerDown={(e) => {
              if (!onLongPress) return
              cancelHold()
              const el = e.currentTarget
              const h = { x: e.clientX, y: e.clientY, fired: false, timer: 0 }
              h.timer = window.setTimeout(() => {
                setHolding(null)
                if (onLongPress(it.id, el)) {
                  h.fired = true
                  navigator.vibrate?.(12)
                }
              }, 450)
              hold.current = h
              if (holdable?.has(it.id)) setHolding(it.id)
            }}
            onPointerMove={(e) => {
              const h = hold.current
              if (h && !h.fired && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) cancelHold()
            }}
            onPointerUp={cancelHold}
            onPointerCancel={cancelHold}
            onPointerLeave={cancelHold}
            onContextMenu={(e) => onLongPress && e.preventDefault()}
            aria-label={tr(it.label)}
            aria-pressed={on}
            className="flex flex-col items-center gap-1.5 flex-shrink-0 select-none [-webkit-touch-callout:none]"
          >
            <span className={`relative w-14 h-14 rounded-xl overflow-hidden flex items-center justify-center bg-white/[0.06] transition ${on ? 'ring-2 ring-primary ring-offset-2 ring-offset-black/60' : 'ring-1 ring-white/10'}`}>
              {custom ?? (src ? <img src={src} alt="" className="w-full h-full object-cover" draggable={false} /> : <IconSpinner className="w-4 h-4 text-white/40 animate-spin" />)}
              {it.badge && <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-black/60 text-[9px] text-[#ff8fb1] flex items-center justify-center">{it.badge}</span>}
              {/* (held down: a ring fills, so a long press shows it's coming) */}
              {holding === it.id && <span className="absolute inset-0 rounded-xl fg-hold-ring" />}
            </span>
            <span className={`text-[10.5px] font-medium leading-none whitespace-nowrap ${on ? 'text-primary' : 'text-white/75'}`}>{tr(it.label)}</span>
          </button>
        )
      })}
    </div>
  )
}
