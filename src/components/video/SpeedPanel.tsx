import type { Freeze, Speed } from '../../lib/video/timemap'
import { REVERSE_MAX } from '../../lib/video/timemap'
import { tr } from '../../lib/i18n'

// Speed: a part of the clip faster or slower (its own sound goes quiet
// there), played backwards (on a computer: up to 3 s), or a frame held
// still. Added at the playhead, then dragged on the timeline.

const RATES = [0.25, 0.5, 0.75, 1.5, 2, 3, 4]
/** The whole video's pace: podcast clips usually go out a touch faster. */
const PACES = [1, 1.1, 1.2, 1.25, 1.3, 1.5]
const rateLabel = (r: number) => `${r}×`
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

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
  pace,
  length,
  onPace,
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
  /** the whole video's pace, and its length (s) at 1× */
  pace: number
  length: number
  onPace: (p: number) => void
}) {
  const head = (title: string) => (
    <div className="flex items-center justify-between h-7 mb-2">
      <span className="text-[13px] font-semibold text-white">{title}</span>
      {(speed || freeze) && (
        <div className="flex items-center gap-1.5">
          <button onClick={onDelete} className="h-7 px-2.5 rounded-full bg-danger/20 text-[11px] font-semibold text-danger">
            {tr('Delete')}
          </button>
          <button onClick={onDone} className="h-7 px-3 rounded-full bg-white text-black text-[11px] font-semibold">
            {tr('Done')}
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
          <span className="text-[11.5px] text-white/70 w-16 flex-shrink-0">{tr('Hold for')}</span>
          <input type="range" min={0.3} max={5} step={0.1} value={freeze.hold} onChange={(e) => onFreeze({ hold: Number(e.target.value) })} className="flex-1 accent-primary" aria-label={tr('How long it holds')} />
          <span className="text-[11px] text-white/70 tabular-nums w-10 text-right">{freeze.hold.toFixed(1)} s</span>
        </label>
      </div>
    )
  return (
    <div>
      {head('Speed')}
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-[11.5px] text-white/70">{tr('Whole video')}</span>
        <span className="text-[10.5px] text-white/45 tabular-nums">{clock(length / pace)}{pace !== 1 ? ` (was ${clock(length)})` : ''}</span>
      </div>
      <Chips items={PACES.map((r) => ({ v: r, l: rateLabel(r) }))} value={pace} onPick={onPace} label={(r) => `Whole video at ${r} times`} />
      <p className="text-[10.5px] text-white/45 mt-1.5 mb-3">{tr('Everything together: picture, captions, effects, sounds and music. Voices keep their pitch.')}</p>
      <div className="text-[11.5px] text-white/70 mb-1.5">{tr('A part: slow motion / fast')}</div>
      <p className="text-[10.5px] text-white/45 mb-2">{tr('Added at the playhead; drag it on the timeline after.')}</p>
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
          <span className="h-8 px-1 flex items-center text-[10.5px] text-white/40">{tr('Playing backwards is on the computer version')}</span>
        )}
      </div>
    </div>
  )
}
