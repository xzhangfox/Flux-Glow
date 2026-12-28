import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { MIN_LEN, lanesOf, overlayLabel, type Overlay } from '../../lib/video/overlays'
import type { Range } from '../../lib/video/cuts'
import { IconEye, IconEyeOff } from '../icons'
import { tr } from '../../lib/i18n'

// The video editor's timeline, laid out as phone video editors do: the clip
// as a strip of pictures that scrolls under a fixed playhead in the middle
// (drag it to scrub; pinch, or ctrl + wheel, to zoom), the cut's two ends as
// handles on the strip, where each person is on screen, and a row of bars
// for text and stickers — tap one to pick it; drag a picked one to move
// it, or its ends to change when it starts and stops.

export interface TimelineHandle {
  /** Playback: keep the playhead on `t` (every frame; no re-render). */
  follow(t: number): void
}

const STRIP_H = 40
const LANE_H = 26
const HANDLE_W = 14
/** Snapping distance, px. */
const SNAP_PX = 8

/** A row of other things on the timeline (sounds, comments): picked by a
 *  tap, moved by dragging a picked one. */
export interface TimelineRow {
  key: string
  items: { id: number; start: number; end: number; label: string; className: string }[]
  selected: number | null
  onSelect: (id: number | null) => void
  onMove: (id: number, start: number) => void
  /** Its ends can be dragged too. */
  onResize?: (id: number, start: number, end: number) => void
}

type Drag =
  | { kind: 'trim'; which: 'start' | 'end'; x0: number; t0: number; moved: boolean }
  | { kind: 'item'; row: string; id: number; x0: number; s0: number; len: number; moved: boolean }
  | { kind: 'itemedge'; row: string; id: number; which: 'start' | 'end'; x0: number; s0: number; e0: number; moved: boolean }
  | { kind: 'cut'; i: number; which: 'start' | 'end'; x0: number; t0: number; moved: boolean }
  | { kind: 'move'; id: number; x0: number; s0: number; e0: number; moved: boolean }
  | { kind: 'edge'; id: number; which: 'start' | 'end'; x0: number; t0: number; moved: boolean }

export interface TimelineProps {
  duration: number
  time: number
  frames: (string | undefined)[]
  trim: { start: number; end: number }
  people: { id: number; spans: [number, number][]; color: string; dim: boolean }[]
  overlays: Overlay[]
  selected: number | null
  disabled?: boolean
  onScrubStart: () => void
  onScrub: (t: number) => void
  onTrim: (start: number, end: number, which: 'start' | 'end') => void
  onSelect: (id: number | null) => void
  onOverlay: (id: number, patch: Partial<Overlay>) => void
  /** A drag finished (one step to undo). */
  onDragEnd?: () => void
  rows?: TimelineRow[]
  /** Parts cut out of the middle. */
  cuts?: Range[]
  selectedCut?: number | null
  onSelectCut?: (i: number | null) => void
  onCut?: (i: number, a: number, b: number) => void
  /** The music's beats (source seconds): marked, and snapped to. */
  beats?: number[]
  /** On a computer: each track named at the left (by row key; 'clip' and
   *  'overlays' for the two built in), and the clip dragged with a mouse. */
  labels?: Record<string, string>
  /** Tracks left out of the export (and the preview), by key: shown
   *  hatched, with an eye by the label to bring them back (`onHide`). */
  hidden?: ReadonlySet<string>
  onHide?: (key: string) => void
}

const Timeline = forwardRef<TimelineHandle, TimelineProps>(function Timeline(p, ref) {
  const scroller = useRef<HTMLDivElement>(null)
  const [cw, setCw] = useState(0)
  const [pps, setPps] = useState(0)
  const ppsRef = useRef(0)
  ppsRef.current = pps
  /** scrollLeft last set here (its scroll event isn't a scrub) */
  const setLeft = useRef(-1)
  const drag = useRef<Drag | null>(null)
  /** a drag just ended: the click that follows it isn't a tap */
  const dragged = useRef(false)
  /** a mouse dragging the clip along */
  const pan = useRef<{ x0: number; left0: number; moved: boolean } | null>(null)
  const { duration } = p
  const ok = duration > 0 && Number.isFinite(duration)

  // Width, and the zoom that fits the whole clip (the starting zoom).
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const update = () => setCw(el.clientWidth)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const fitPps = ok && cw ? (cw - 40) / duration : 0
  const minPps = fitPps * 0.5
  const maxPps = Math.max(fitPps * 2, 240)
  useEffect(() => {
    if (fitPps && !ppsRef.current) setPps(fitPps)
  }, [fitPps])

  const place = (t: number) => {
    const el = scroller.current
    if (!el || !ppsRef.current) return
    const x = Math.round(t * ppsRef.current)
    if (Math.abs(el.scrollLeft - x) < 0.5) return
    setLeft.current = x
    el.scrollLeft = x
  }
  useImperativeHandle(ref, () => ({ follow: place }), [])
  // Paused: the playhead goes where the clip was put (unless it's being
  // dragged there right now).
  const scrubbing = useRef(false)
  useEffect(() => {
    if (!scrubbing.current) place(p.time)
  }, [p.time, pps, cw])

  const onScroll = () => {
    const el = scroller.current
    if (!el || !pps) return
    if (Math.abs(el.scrollLeft - setLeft.current) < 1.5) return
    setLeft.current = -1
    p.onScrub(Math.min(duration, Math.max(0, el.scrollLeft / pps)))
  }

  // Pinch to zoom (the time at the playhead stays put).
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    let pinch: { d0: number; pps0: number; t: number } | null = null
    const dist = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
    const zoomTo = (n: number, t: number) => {
      const v = Math.min(maxPps, Math.max(minPps, n))
      ppsRef.current = v
      setPps(v)
      requestAnimationFrame(() => place(t))
    }
    const start = (e: TouchEvent) => {
      if (e.touches.length === 2 && ppsRef.current) pinch = { d0: dist(e), pps0: ppsRef.current, t: el.scrollLeft / ppsRef.current }
    }
    const move = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return
      e.preventDefault()
      zoomTo((pinch.pps0 * dist(e)) / Math.max(1, pinch.d0), pinch.t)
    }
    const end = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null
    }
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      if (!ppsRef.current) return
      zoomTo(ppsRef.current * Math.exp(-e.deltaY * 0.01), el.scrollLeft / ppsRef.current)
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
      el.removeEventListener('wheel', wheel)
    }
  }, [minPps, maxPps])

  const lanes = useMemo(() => lanesOf(p.overlays), [p.overlays])
  const x = (t: number) => cw / 2 + t * pps
  const width = ok ? duration * pps + cw : cw

  // ---- Dragging handles and bars ----
  const snap = (t: number, except?: number) => {
    const marks = [p.time, p.trim.start, p.trim.end, 0, duration]
    for (const o of p.overlays) if (o.id !== except) marks.push(o.start, o.end)
    if (p.beats) marks.push(...p.beats)
    let best = t
    let bd = SNAP_PX / Math.max(1e-6, pps)
    for (const m of marks) {
      const d = Math.abs(m - t)
      if (d < bd) {
        bd = d
        best = m
      }
    }
    return best
  }
  const begin = (e: React.PointerEvent, d: Drag) => {
    e.stopPropagation()
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    drag.current = d
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !pps) return
    const dt = (e.clientX - d.x0) / pps
    if (Math.abs(e.clientX - d.x0) > 3) d.moved = true
    if (!d.moved) return
    if (d.kind === 'trim') {
      if (d.which === 'start') p.onTrim(Math.min(p.trim.end - MIN_LEN * 2, Math.max(0, snap(d.t0 + dt))), p.trim.end, 'start')
      else p.onTrim(p.trim.start, Math.max(p.trim.start + MIN_LEN * 2, Math.min(duration, snap(d.t0 + dt))), 'end')
    } else if (d.kind === 'item') {
      const row = p.rows?.find((r) => r.key === d.row)
      if (!row) return
      let s0 = Math.min(duration - Math.min(d.len, 0.05), Math.max(0, d.s0 + dt))
      const sn = snap(s0, d.id)
      if (sn !== s0) s0 = sn
      row.onMove(d.id, Math.max(0, s0))
    } else if (d.kind === 'itemedge') {
      const row = p.rows?.find((r) => r.key === d.row)
      if (!row?.onResize) return
      const v = snap(d.which === 'start' ? d.s0 + dt : d.e0 + dt, d.id)
      if (d.which === 'start') row.onResize(d.id, Math.max(0, Math.min(d.e0 - MIN_LEN, v)), d.e0)
      else row.onResize(d.id, d.s0, Math.min(duration, Math.max(d.s0 + MIN_LEN, v)))
    } else if (d.kind === 'cut') {
      const c = p.cuts?.[d.i]
      if (!c) return
      const v = snap(d.t0 + dt)
      if (d.which === 'start') p.onCut?.(d.i, Math.max(0, Math.min(c[1] - 0.1, v)), c[1])
      else p.onCut?.(d.i, c[0], Math.min(duration, Math.max(c[0] + 0.1, v)))
    } else if (d.kind === 'move') {
      const len = d.e0 - d.s0
      let s = Math.min(duration - len, Math.max(0, d.s0 + dt))
      // (either end may snap)
      const ss = snap(s, d.id)
      const se = snap(s + len, d.id)
      if (ss !== s) s = ss
      else if (se !== s + len) s = se - len
      s = Math.min(duration - len, Math.max(0, s))
      p.onOverlay(d.id, { start: s, end: s + len })
    } else {
      const o = p.overlays.find((v) => v.id === d.id)
      if (!o) return
      if (d.which === 'start') p.onOverlay(d.id, { start: Math.min(o.end - MIN_LEN, Math.max(0, snap(d.t0 + dt, d.id))) })
      else p.onOverlay(d.id, { end: Math.max(o.start + MIN_LEN, Math.min(duration, snap(d.t0 + dt, d.id))) })
    }
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (d?.moved) {
      dragged.current = true
      setTimeout(() => (dragged.current = false), 0)
      p.onDragEnd?.()
    }
  }

  const nLanes = Math.max(1, lanes.count)
  const rows = (p.rows ?? []).filter((r) => r.items.length)
  const lanesH = (p.overlays.length || !rows.length ? Math.min(nLanes, 3.5) * LANE_H : 0)
  const peopleShown = p.people.slice(0, 4)
  const rowsTop = STRIP_H + 6 + peopleShown.length * 4 + lanesH + (lanesH ? 2 : 0)

  return (
    <div className={`relative select-none ${p.disabled ? 'opacity-40 pointer-events-none' : ''}`}>
      <div
        ref={scroller}
        onScroll={onScroll}
        onPointerDown={(e) => {
          if ((e.target as Element).closest('[data-tl-grab]')) return
          scrubbing.current = true
          p.onScrubStart()
          // (a mouse drags the clip along, as a finger does)
          if (e.pointerType === 'mouse' && e.button === 0) pan.current = { x0: e.clientX, left0: e.currentTarget.scrollLeft, moved: false }
        }}
        onPointerMove={(e) => {
          const g = pan.current
          if (!g) return
          if (!g.moved && Math.abs(e.clientX - g.x0) < 4) return
          if (!g.moved) e.currentTarget.setPointerCapture(e.pointerId)
          g.moved = true
          e.currentTarget.scrollLeft = g.left0 - (e.clientX - g.x0)
        }}
        onPointerUp={() => {
          scrubbing.current = false
          if (pan.current?.moved) {
            // (the click that ends a drag picks nothing)
            dragged.current = true
            setTimeout(() => (dragged.current = false), 0)
          }
          pan.current = null
        }}
        onPointerCancel={() => {
          scrubbing.current = false
          pan.current = null
        }}
        onTouchEnd={() => setTimeout(() => (scrubbing.current = false), 400)}
        className={`overflow-x-auto overflow-y-hidden no-scrollbar ${p.labels ? 'cursor-grab active:cursor-grabbing' : ''}`}
        style={{ touchAction: 'pan-x', overscrollBehaviorX: 'contain' }}
      >
        <div className="relative" style={{ width, height: rowsTop + rows.length * LANE_H + 4 }}>
          {/* The clip */}
          <div className="absolute top-0 rounded-md overflow-hidden flex bg-white/[0.06]" style={{ left: x(0), width: duration * pps, height: STRIP_H }}>
            {p.frames.map((u, i) => (
              <div key={i} className="h-full flex-1 min-w-0 bg-white/[0.04]" style={u ? { backgroundImage: `url(${u})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined} />
            ))}
          </div>
          {/* The music's beats */}
          {p.beats?.map((b, i) => (
            <div key={i} className="absolute pointer-events-none w-[2px] rounded-full bg-[#b9a6ff]" style={{ left: x(b) - 1, top: STRIP_H - 7, height: 6 }} />
          ))}
          {/* Cut off before and after */}
          {ok && (
            <>
              <div className="absolute top-0 bg-black/65 rounded-l-md pointer-events-none" style={{ left: x(0), width: p.trim.start * pps, height: STRIP_H }} />
              <div className="absolute top-0 bg-black/65 rounded-r-md pointer-events-none" style={{ left: x(p.trim.end), width: (duration - p.trim.end) * pps, height: STRIP_H }} />
              <div className="absolute top-0 border-y-2 border-primary pointer-events-none" style={{ left: x(p.trim.start), width: (p.trim.end - p.trim.start) * pps, height: STRIP_H }} />
              {(['start', 'end'] as const).map((which) => (
                <div
                  key={which}
                  data-tl-grab
                  role="slider"
                  aria-label={which === 'start' ? 'Start of the cut' : 'End of the cut'}
                  aria-valuenow={which === 'start' ? p.trim.start : p.trim.end}
                  onPointerDown={(e) => begin(e, { kind: 'trim', which, x0: e.clientX, t0: which === 'start' ? p.trim.start : p.trim.end, moved: false })}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  className={`absolute top-0 bg-primary flex items-center justify-center ${which === 'start' ? 'rounded-l-md' : 'rounded-r-md'}`}
                  style={{ left: which === 'start' ? x(p.trim.start) - HANDLE_W : x(p.trim.end), width: HANDLE_W, height: STRIP_H, touchAction: 'none' }}
                >
                  <span className="w-[3px] h-4 rounded-full bg-black/70" />
                </div>
              ))}
            </>
          )}
          {/* Parts cut out of the middle */}
          {(p.cuts ?? []).map(([a, b], i) => {
            const on = p.selectedCut === i
            return (
              <div key={`cut${i}`}>
                <div
                  data-tl-grab
                  onClick={(e) => {
                    e.stopPropagation()
                    if (!dragged.current) p.onSelectCut?.(on ? null : i)
                  }}
                  aria-label={tr('Part cut out')}
                  className={`absolute top-0 flex items-center justify-center ${on ? 'ring-2 ring-danger' : ''}`}
                  style={{ left: x(a), width: Math.max(4, (b - a) * pps), height: STRIP_H, background: 'repeating-linear-gradient(135deg, rgba(0,0,0,0.78) 0 6px, rgba(255,80,80,0.45) 6px 9px)', touchAction: 'pan-x' }}
                >
                  <span className="text-[13px] font-bold text-white/90 drop-shadow">✕</span>
                </div>
                {on &&
                  (['start', 'end'] as const).map((which) => (
                    <div
                      key={which}
                      data-tl-grab
                      role="slider"
                      aria-label={which === 'start' ? 'Start of the part cut out' : 'End of the part cut out'}
                      onPointerDown={(e) => begin(e, { kind: 'cut', i, which, x0: e.clientX, t0: which === 'start' ? a : b, moved: false })}
                      onPointerMove={onMove}
                      onPointerUp={onUp}
                      onPointerCancel={onUp}
                      className="absolute top-0 bg-danger flex items-center justify-center rounded-sm"
                      style={{ left: which === 'start' ? x(a) - 10 : x(b), width: 10, height: STRIP_H, touchAction: 'none' }}
                    >
                      <span className="w-[2px] h-3 rounded-full bg-white/80" />
                    </div>
                  ))}
              </div>
            )
          })}
          {/* Where each person is on screen */}
          {peopleShown.map((pe, i) => (
            <div key={pe.id} className="absolute h-[2px]" style={{ top: STRIP_H + 4 + i * 4, left: x(0), width: duration * pps }}>
              {pe.spans.map(([a, b], j) => (
                <span key={j} className="absolute h-full rounded-full" style={{ left: a * pps, width: Math.max(2, (b - a) * pps), background: pe.color, opacity: pe.dim ? 0.3 : 0.95 }} />
              ))}
            </div>
          ))}
          {/* Text and stickers */}
          <div className="absolute inset-x-0 overflow-y-auto no-scrollbar" style={{ top: STRIP_H + 6 + peopleShown.length * 4, height: lanesH + 2 }}>
            <div className="relative" style={{ height: nLanes * LANE_H }}>
              {p.overlays.map((o) => {
                const sel = o.id === p.selected
                const lane = lanes.lane.get(o.id) ?? 0
                const isText = o.src.type === 'text'
                return (
                  <div
                    key={o.id}
                    title={p.labels ? `${overlayLabel(o)} · ${clock(o.start)}–${clock(o.end)}` : undefined}
                    data-tl-grab={sel ? '' : undefined}
                    onClick={(e) => {
                      e.stopPropagation()
                      if (!dragged.current) p.onSelect(sel ? null : o.id)
                    }}
                    onPointerDown={sel ? (e) => begin(e, { kind: 'move', id: o.id, x0: e.clientX, s0: o.start, e0: o.end, moved: false }) : undefined}
                    onPointerMove={sel ? onMove : undefined}
                    onPointerUp={sel ? onUp : undefined}
                    onPointerCancel={sel ? onUp : undefined}
                    className={`absolute rounded-md flex items-center overflow-hidden text-[10.5px] font-semibold whitespace-nowrap ${isText ? 'bg-[#7c5cff]/80 text-white' : 'bg-[#ff8a3d]/80 text-black'} ${sel ? 'ring-2 ring-white z-10' : 'cursor-pointer hover:brightness-125 hover:ring-1 hover:ring-white/60'}`}
                    style={{ top: lane * LANE_H + 2, height: LANE_H - 4, left: x(o.start), width: Math.max(6, (o.end - o.start) * pps), touchAction: sel ? 'none' : 'pan-x' }}
                  >
                    {sel && (
                      <span
                        data-tl-grab
                        aria-label={tr('Change when it starts')}
                        onPointerDown={(e) => begin(e, { kind: 'edge', id: o.id, which: 'start', x0: e.clientX, t0: o.start, moved: false })}
                        onPointerMove={onMove}
                        onPointerUp={onUp}
                        onPointerCancel={onUp}
                        className="h-full w-3 flex-shrink-0 bg-white flex items-center justify-center"
                        style={{ touchAction: 'none' }}
                      >
                        <span className="w-[2px] h-2.5 bg-black/60 rounded-full" />
                      </span>
                    )}
                    <span className="px-1.5 truncate flex-1 min-w-0">{overlayLabel(o)}</span>
                    {o.keys?.map((k, ki) => (
                      <span key={ki} className="absolute top-1/2 w-[7px] h-[7px] bg-white rotate-45 border border-black/50 pointer-events-none" style={{ left: (k.t - o.start) * pps - 3.5, marginTop: -3.5 }} />
                    ))}
                    {sel && (
                      <span
                        data-tl-grab
                        aria-label={tr('Change when it stops')}
                        onPointerDown={(e) => begin(e, { kind: 'edge', id: o.id, which: 'end', x0: e.clientX, t0: o.end, moved: false })}
                        onPointerMove={onMove}
                        onPointerUp={onUp}
                        onPointerCancel={onUp}
                        className="h-full w-3 flex-shrink-0 bg-white flex items-center justify-center"
                        style={{ touchAction: 'none' }}
                      >
                        <span className="w-[2px] h-2.5 bg-black/60 rounded-full" />
                      </span>
                    )}
                  </div>
                )
              })}
              {!p.overlays.length && !rows.length && (
                <div className="absolute rounded-md border border-dashed border-white/15 text-white/35 text-[10.5px] flex items-center px-2" style={{ top: 2, height: LANE_H - 4, left: x(0), width: Math.max(40, duration * pps) }}>
                  {tr('Text, stickers, comments and sounds show here')}
                </div>
              )}
            </div>
          </div>
          {/* Sounds, comments */}
          {rows.map((r, ri) => (
            <div key={r.key} className={`absolute inset-x-0 ${p.labels ? 'hover:bg-white/[0.04]' : ''}`} style={{ top: rowsTop + ri * LANE_H, height: LANE_H }}>
              {r.items.map((it) => {
                const on = it.id === r.selected
                return (
                  <div
                    key={it.id}
                    title={p.labels ? `${it.label} · ${clock(it.start)}–${clock(it.end)}` : undefined}
                    data-tl-grab={on ? '' : undefined}
                    onClick={(e) => {
                      e.stopPropagation()
                      if (!dragged.current) r.onSelect(on ? null : it.id)
                    }}
                    onPointerDown={on ? (e) => begin(e, { kind: 'item', row: r.key, id: it.id, x0: e.clientX, s0: it.start, len: it.end - it.start, moved: false }) : undefined}
                    onPointerMove={on ? onMove : undefined}
                    onPointerUp={on ? onUp : undefined}
                    onPointerCancel={on ? onUp : undefined}
                    className={`absolute rounded-md flex items-center overflow-hidden text-[10.5px] font-semibold whitespace-nowrap ${on && r.onResize ? '' : 'px-1.5'} ${it.className} ${on ? 'ring-2 ring-white z-10' : 'cursor-pointer hover:brightness-125 hover:ring-1 hover:ring-white/60'}`}
                    style={{ top: 2, height: LANE_H - 4, left: x(it.start), width: Math.max(8, (it.end - it.start) * pps), touchAction: on ? 'none' : 'pan-x' }}
                  >
                    {on && r.onResize && (
                      <span
                        data-tl-grab
                        aria-label={tr('Change when it starts')}
                        onPointerDown={(e) => begin(e, { kind: 'itemedge', row: r.key, id: it.id, which: 'start', x0: e.clientX, s0: it.start, e0: it.end, moved: false })}
                        onPointerMove={onMove}
                        onPointerUp={onUp}
                        onPointerCancel={onUp}
                        className="h-full w-3 flex-shrink-0 bg-white flex items-center justify-center"
                        style={{ touchAction: 'none' }}
                      >
                        <span className="w-[2px] h-2.5 bg-black/60 rounded-full" />
                      </span>
                    )}
                    <span className={`truncate flex-1 min-w-0 ${on && r.onResize ? 'px-1.5' : ''}`}>{it.label}</span>
                    {on && r.onResize && (
                      <span
                        data-tl-grab
                        aria-label={tr('Change when it stops')}
                        onPointerDown={(e) => begin(e, { kind: 'itemedge', row: r.key, id: it.id, which: 'end', x0: e.clientX, s0: it.start, e0: it.end, moved: false })}
                        onPointerMove={onMove}
                        onPointerUp={onUp}
                        onPointerCancel={onUp}
                        className="h-full w-3 flex-shrink-0 bg-white flex items-center justify-center"
                        style={{ touchAction: 'none' }}
                      >
                        <span className="w-[2px] h-2.5 bg-black/60 rounded-full" />
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      {/* What each track is (on a computer) */}
      {p.labels && (
        <div className="absolute inset-x-0 top-0 pointer-events-none">
          {[
            { key: 'clip', top: 0, h: STRIP_H },
            ...(lanesH ? [{ key: 'overlays', top: STRIP_H + 6 + peopleShown.length * 4, h: lanesH }] : []),
            ...rows.map((r, ri) => ({ key: r.key, top: rowsTop + ri * LANE_H, h: LANE_H })),
          ].map((l) => {
            if (!p.labels![l.key]) return null
            const off = p.hidden?.has(l.key)
            // (the picture itself can't be left out; the time edits aren't tracks of things)
            const can = p.onHide && !['clip', 'speed', 'freeze'].includes(l.key)
            return (
              <div key={l.key}>
                {off && <div aria-hidden className="absolute inset-x-0 bg-[repeating-linear-gradient(135deg,rgba(13,18,25,0.75)_0_6px,rgba(13,18,25,0.45)_6px_12px)]" style={{ top: l.top, height: l.h }} />}
                <span className={`absolute left-0 flex items-center gap-1 pl-1 pr-3 text-[10px] font-semibold whitespace-nowrap bg-gradient-to-r from-black/85 via-black/70 to-transparent rounded-l-md ${off ? 'text-white/50' : 'text-white/85'}`} style={{ top: l.top, height: Math.min(l.h, LANE_H) }}>
                  {can && (
                    <button
                      onClick={() => p.onHide!(l.key)}
                      aria-pressed={off}
                      aria-label={`${off ? 'Show' : 'Hide'} ${p.labels![l.key]}`}
                      title={off ? 'Left out of the export: click to put back' : 'Leave out of the export'}
                      className="pointer-events-auto -my-1 flex h-6 w-6 items-center justify-center rounded hover:bg-white/15"
                    >
                      {off ? <IconEyeOff className="h-3.5 w-3.5" /> : <IconEye className="h-3.5 w-3.5" />}
                    </button>
                  )}
                  <span aria-hidden>{p.labels![l.key]}</span>
                </span>
              </div>
            )
          })}
        </div>
      )}
      {/* The playhead */}
      <div className="absolute top-[-4px] bottom-0 left-1/2 -translate-x-1/2 w-[2px] rounded-full bg-white shadow-[0_0_4px_rgba(0,0,0,0.6)] pointer-events-none" />
    </div>
  )
})

/** m:ss.s */
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`

export default Timeline
