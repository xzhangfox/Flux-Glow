import type { Freeze, Speed } from '../../lib/video/timemap'
import { REVERSE_MAX } from '../../lib/video/timemap'

// Speed: a part of the clip faster or slower (its own sound goes quiet
// there), played backwards (on a computer: up to 3 s), or a frame held
// still. Added at the playhead, then dragged on the timeline.

const RATES = [0.25, 0.5, 0.75, 1.5, 2, 3, 4]
const rateLabel = (r: number) => `${r}×`

function Chips<T extends string | number>({ items, value, onPick, label }: { items: { v: T; l: string }[]; value: T | null; onPick: (v: T) => void; label: (v: T) => string }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
      {items.map(({ v, l }) => (
        <button key={String(v)} aria-label={label(v)} aria-pressed={value === v} onClick={() => onPick(v)} className={`h-8 px-3 rounded-full text-[12px] font-semibold flex-shrink-0 ${value === v ? 'bg-primary text-black' : 'bg-white/[0.07] text-white/85'}`}>
          {l}
        </button>
      ))}
    </div>
  )
}

export default function SpeedPanel({
  speed,
  freeze,
  desktop,
  onAddSpeed,
  onAddFreeze,
  onAddReverse,
  onSpeed,
  onFreeze,
  onDelete,
  onDone,
}: {
  speed: Speed | null
  freeze: Freeze | null
  desktop: boolean
  onAddSpeed: (rate: number) => void
  onAddFreeze: () => void
  onAddReverse: () => void
  onSpeed: (patch: Partial<Speed>) => void
  onFreeze: (patch: Partial<Freeze>) => void
  onDelete: () => void
  onDone: () => void
}) {
  const head = (title: string) => (
    <div className="flex items-center justify-between h-7 mb-2">
      <span className="text-[13px] font-semibold text-white">{title}</span>
      {(speed || freeze) && (
        <div className="flex items-center gap-1.5">
          <button onClick={onDelete} className="h-7 px-2.5 rounded-full bg-danger/20 text-[11px] font-semibold text-danger">
            Delete
          </button>
          <button onClick={onDone} className="h-7 px-3 rounded-full bg-white text-black text-[11px] font-semibold">
            Done
          </button>
        </div>
      )}
    </div>
  )
  if (speed)
    return (
      <div>
        {head(speed.reverse ? `Backwards · ${(speed.end - speed.start).toFixed(1)} s` : `Speed · ${(speed.end - speed.start).toFixed(1)} s of the clip`)}
        <Chips items={RATES.concat(speed.reverse ? [1] : []).sort((a, b) => a - b).map((r) => ({ v: r, l: rateLabel(r) }))} value={speed.rate} onPick={(r) => onSpeed({ rate: r })} label={(r) => `Speed ${r} times`} />
        <p className="text-[10.5px] text-white/45 mt-2">
          {speed.reverse ? `Plays backwards (up to ${REVERSE_MAX} s). ` : ''}Its own sound is quiet here; music and sounds play on. Drag its ends on the timeline.
        </p>
      </div>
    )
  if (freeze)
    return (
      <div>
        {head('Freeze frame')}
        <label className="flex items-center gap-3">
          <span className="text-[11.5px] text-white/70 w-16 flex-shrink-0">Hold for</span>
          <input type="range" min={0.3} max={5} step={0.1} value={freeze.hold} onChange={(e) => onFreeze({ hold: Number(e.target.value) })} className="flex-1 accent-primary" aria-label="How long it holds" />
          <span className="text-[11px] text-white/70 tabular-nums w-10 text-right">{freeze.hold.toFixed(1)} s</span>
        </label>
      </div>
    )
  return (
    <div>
      {head('Speed')}
      <p className="text-[10.5px] text-white/45 mb-2">Added at the playhead; drag it on the timeline after.</p>
      <div className="text-[11.5px] text-white/70 mb-1.5">Slow motion / fast</div>
      <Chips items={RATES.map((r) => ({ v: r, l: rateLabel(r) }))} value={null} onPick={onAddSpeed} label={(r) => `Add ${r} times speed`} />
      <div className="flex gap-1.5 mt-2.5">
        <button onClick={onAddFreeze} className="h-8 px-3 rounded-full text-[12px] font-semibold bg-white/[0.07] text-white/85">
          ❄ Freeze frame
        </button>
        {desktop ? (
          <button onClick={onAddReverse} className="h-8 px-3 rounded-full text-[12px] font-semibold bg-white/[0.07] text-white/85">
            ◀ Play backwards
          </button>
        ) : (
          <span className="h-8 px-1 flex items-center text-[10.5px] text-white/40">Playing backwards is on the computer version</span>
        )}
      </div>
    </div>
  )
}
