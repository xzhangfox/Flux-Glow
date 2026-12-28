import { useState } from 'react'
import { TEXT_STYLES } from '../../lib/stickers'
import { IN_ANIMS, LOOP_ANIMS, OUT_ANIMS, overlayLabel, type InAnim, type LoopAnim, type OutAnim, type Overlay } from '../../lib/video/overlays'
import { IconClose } from '../icons'
import { SpeakerPicker } from './CaptionPanel'
import { tr } from '../../lib/i18n'

// The picked text or sticker: its words and style (text), how it comes in,
// moves and goes out, and copy / delete. Where it sits and how big is set
// on the video itself; when, on the timeline.

function Chips<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="mb-2">
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
        {items.map((it) => (
          <button
            key={it.id}
            onClick={() => onChange(it.id)}
            aria-pressed={value === it.id}
            className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex-shrink-0 transition ${value === it.id ? 'bg-primary text-black' : 'bg-white/[0.07] text-white/75'}`}
          >
            {it.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export default function OverlayPanel({
  overlay,
  onChange,
  onText,
  onDuplicate,
  onDelete,
  onDone,
  people = [],
  onFollow,
  keyed = false,
  keyCount = 0,
  onKey,
  onEditCard,
  speaker,
  onSpeaker,
}: {
  /** A caption with speaker avatars: who says it, the speakers so far, and every avatar there is. */
  speaker?: { who: string; choices: string[]; all: string[] }
  onSpeaker?: (who: string) => void
  overlay: Overlay
  onChange: (patch: Partial<Overlay>) => void
  onText: (text: string, style: string) => void
  onDuplicate: () => void
  onDelete: () => void
  onDone: () => void
  /** People in the clip (to follow one's face). */
  people?: { id: number; color: string }[]
  onFollow?: (person: number | null) => void
  /** A keyframe at the playhead; how many it has. */
  keyed?: boolean
  keyCount?: number
  onKey?: () => void
  /** An insert card: open it to change its picture and words. */
  onEditCard?: () => void
}) {
  const src = overlay.src
  const [text, setText] = useState(src.type === 'text' ? src.text : '')
  const [tab, setTab] = useState<'in' | 'loop' | 'out'>('in')
  const [more, setMore] = useState(false)
  const len = overlay.end - overlay.start
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2">
        <span className="text-[13px] font-semibold text-white truncate pr-2">
          {src.type === 'text' ? 'Text' : src.type === 'card' ? 'Insert card' : 'Sticker'} <span className="text-white/45 font-medium">· {len.toFixed(1)} s</span>
        </span>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={onDuplicate} className="h-7 px-2.5 rounded-full bg-white/[0.08] text-[11px] font-semibold text-white/85">
            {tr('Copy')}
          </button>
          <button onClick={onDelete} className="h-7 px-2.5 rounded-full bg-danger/20 text-[11px] font-semibold text-danger">
            {tr('Delete')}
          </button>
          <button onClick={onDone} aria-label={tr('Done')} className="h-7 w-7 rounded-full bg-white/[0.08] text-white/80 flex items-center justify-center">
            <IconClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      {speaker && onSpeaker && (
        <div className="mb-2.5">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-semibold text-white/60">{tr('Who says this line')}</span>
            <button onClick={() => setMore((m) => !m)} className="ml-auto h-6 px-2 rounded-full bg-white/[0.07] text-[10.5px] font-semibold text-white/70">
              {more ? 'Fewer' : 'Other avatar…'}
            </button>
          </div>
          <SpeakerPicker value={speaker.who} choices={more ? speaker.all : speaker.choices} onPick={onSpeaker} none />
        </div>
      )}
      {src.type === 'text' && (
        <div className="mb-2.5">
          <input
            value={text}
            onChange={(e) => {
              const v = e.target.value.slice(0, 60)
              setText(v)
              if (v.trim()) onText(v, src.style)
            }}
            aria-label={tr('Text')}
            className="w-full h-9 px-3 rounded-xl bg-white/[0.08] border border-white/15 text-sm text-white outline-none focus:border-primary/70 mb-2"
          />
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
            {TEXT_STYLES.map((t) => (
              <button
                key={t.id}
                onClick={() => onText(text.trim() || overlayLabel(overlay), t.id)}
                aria-pressed={src.style === t.id}
                className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex-shrink-0 ${src.style === t.id ? 'bg-white text-black' : 'bg-white/[0.07] text-white/75'}`}
              >
                {tr(t.label)}
              </button>
            ))}
          </div>
        </div>
      )}
      {onEditCard && (
        <button onClick={onEditCard} className="w-full h-9 mb-2.5 rounded-xl bg-white/[0.08] border border-white/15 text-[12.5px] font-semibold text-white/90">
          {tr('Edit picture and words')}
        </button>
      )}
      {onKey && (
        <div className="flex items-center gap-2 mb-2.5">
          <button onClick={onKey} aria-pressed={keyed} className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 flex-shrink-0 ${keyed ? 'bg-primary text-black' : 'bg-white/[0.07] text-white/80'}`}>
            <span className="text-[10px]">◆</span>
            {keyed ? 'Remove keyframe' : 'Add keyframe'}
          </button>
          <span className="text-[10.5px] text-white/45 truncate">{keyCount ? `${keyCount} keyframe${keyCount > 1 ? 's' : ''} · moving it adds one here` : 'Animate where it is, its size and turn'}</span>
        </div>
      )}
      {people.length > 0 && onFollow && (
        <div className="flex items-center gap-1.5 mb-2.5 overflow-x-auto no-scrollbar -mx-1 px-1">
          <span className="text-white/55 text-[10.5px] font-medium flex-shrink-0 mr-0.5">{tr('Follow a face')}</span>
          <button onClick={() => onFollow(null)} aria-pressed={!overlay.follow} className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex-shrink-0 ${!overlay.follow ? 'bg-white text-black' : 'bg-white/[0.07] text-white/75'}`}>
            {tr('Off')}
          </button>
          {people.map((p) => {
            const on = overlay.follow?.id === p.id
            return (
              <button key={p.id} onClick={() => onFollow(p.id)} aria-pressed={on} className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex-shrink-0 flex items-center gap-1.5 ${on ? 'bg-white text-black' : 'bg-white/[0.07] text-white/75'}`}>
                <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
                Person {p.id}
              </button>
            )
          })}
        </div>
      )}
      <div className="flex items-center gap-3 mb-1.5" role="tablist">
        <span className="text-white/55 text-[10.5px] font-medium">{tr('Animation')}</span>
        {(
          [
            ['in', 'In', overlay.animIn !== 'none'],
            ['loop', 'While on', overlay.loop !== 'none'],
            ['out', 'Out', overlay.animOut !== 'none'],
          ] as const
        ).map(([id, label, on]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`relative text-[11.5px] font-semibold pb-0.5 border-b-2 ${tab === id ? 'text-white border-primary' : 'text-white/50 border-transparent'}`}>
            {label}
            {on && <span className="absolute -right-1.5 top-0 w-1.5 h-1.5 rounded-full bg-primary" />}
          </button>
        ))}
      </div>
      {tab === 'in' && <Chips<InAnim> items={IN_ANIMS} value={overlay.animIn} onChange={(v) => onChange({ animIn: v })} />}
      {tab === 'loop' && <Chips<LoopAnim> items={LOOP_ANIMS} value={overlay.loop} onChange={(v) => onChange({ loop: v })} />}
      {tab === 'out' && <Chips<OutAnim> items={OUT_ANIMS} value={overlay.animOut} onChange={(v) => onChange({ animOut: v })} />}
    </div>
  )
}
