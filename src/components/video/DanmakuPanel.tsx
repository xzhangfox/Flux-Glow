import { useState } from 'react'
import { DANMAKU_COLORS, type Danmaku, type DanmakuMode, type DanmakuSize } from '../../lib/video/danmaku'
import { IconClose, IconPlus } from '../icons'
import { tr } from '../../lib/i18n'

// Bullet comments: type one, or paste several (one a line) and they're
// spread out from the playhead. With one picked on the timeline: change
// it, or delete it.

const MODES: { id: DanmakuMode; label: string }[] = [
  { id: 'scroll', label: 'Fly across' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
]
const SIZES: { id: DanmakuSize; label: string }[] = [
  { id: 'small', label: 'S' },
  { id: 'normal', label: 'M' },
  { id: 'large', label: 'L' },
]

export interface DanmakuStyle {
  mode: DanmakuMode
  color: string
  size: DanmakuSize
}

function StyleRow({ style, onChange }: { style: DanmakuStyle; onChange: (s: Partial<DanmakuStyle>) => void }) {
  return (
    <>
      <div className="flex items-center gap-1.5 mb-2 overflow-x-auto no-scrollbar -mx-1 px-1">
        {MODES.map((m) => (
          <button key={m.id} onClick={() => onChange({ mode: m.id })} aria-pressed={style.mode === m.id} className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex-shrink-0 ${style.mode === m.id ? 'bg-primary text-black' : 'bg-white/[0.07] text-white/75'}`}>
            {tr(m.label)}
          </button>
        ))}
        <span className="w-px h-5 bg-white/15 mx-1 flex-shrink-0" />
        {SIZES.map((m) => (
          <button key={m.id} onClick={() => onChange({ size: m.id })} aria-pressed={style.size === m.id} aria-label={`Size ${m.label}`} className={`h-7 w-7 rounded-full text-[11px] font-bold flex-shrink-0 ${style.size === m.id ? 'bg-white text-black' : 'bg-white/[0.07] text-white/75'}`}>
            {tr(m.label)}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 mb-2.5">
        {DANMAKU_COLORS.map((c) => (
          <button key={c} onClick={() => onChange({ color: c })} aria-label={`Colour ${c}`} aria-pressed={style.color === c} className={`w-6 h-6 rounded-full flex-shrink-0 ${style.color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-black/60' : 'ring-1 ring-white/20'}`} style={{ background: c }} />
        ))}
      </div>
    </>
  )
}

export default function DanmakuPanel({
  count,
  selected,
  style,
  onStyle,
  onAdd,
  onChange,
  onDelete,
  onClearAll,
  onDone,
}: {
  count: number
  selected: Danmaku | null
  style: DanmakuStyle
  onStyle: (s: Partial<DanmakuStyle>) => void
  onAdd: (lines: string[]) => void
  onChange: (patch: Partial<Danmaku>) => void
  onDelete: () => void
  onClearAll: () => void
  onDone: () => void
}) {
  const [text, setText] = useState('')
  const [edit, setEdit] = useState(selected?.text ?? '')
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (selected)
    return (
      <div>
        <div className="flex items-center justify-between h-7 mb-2">
          <span className="text-[13px] font-semibold text-white">{tr('Comment')}</span>
          <div className="flex items-center gap-1.5">
            <button onClick={onDelete} className="h-7 px-2.5 rounded-full bg-danger/20 text-[11px] font-semibold text-danger">
              {tr('Delete')}
            </button>
            <button onClick={onDone} aria-label={tr('Done')} className="h-7 w-7 rounded-full bg-white/[0.08] text-white/80 flex items-center justify-center">
              <IconClose className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <input
          value={edit}
          onChange={(e) => {
            const v = e.target.value.slice(0, 60)
            setEdit(v)
            if (v.trim()) onChange({ text: v })
          }}
          aria-label={tr('Comment')}
          className="w-full h-9 px-3 rounded-xl bg-white/[0.08] border border-white/15 text-sm text-white outline-none focus:border-primary/70 mb-2"
        />
        <StyleRow style={selected} onChange={onChange} />
      </div>
    )
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2">
        <span className="text-[13px] font-semibold text-white">{tr('Comments')}</span>
        <button onClick={onClearAll} disabled={!count} className="text-[11px] font-medium text-white/70 disabled:opacity-30">
          Clear all{count ? ` (${count})` : ''}
        </button>
      </div>
      <div className="flex gap-2 mb-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 2000))}
          placeholder={'Type a comment — or paste several, one a line'}
          aria-label={tr('Comments to add')}
          rows={2}
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white/[0.08] border border-white/15 text-sm text-white placeholder:text-white/40 outline-none focus:border-primary/70 resize-none leading-snug"
        />
        <button
          onClick={() => {
            if (!lines.length) return
            onAdd(lines.map((l) => l.slice(0, 60)))
            setText('')
          }}
          disabled={!lines.length}
          className="w-[4.2rem] rounded-xl bg-primary text-black text-[12.5px] font-semibold flex flex-col items-center justify-center gap-0.5 disabled:opacity-40"
        >
          <IconPlus className="w-4 h-4" />
          {lines.length > 1 ? `Add ${lines.length}` : 'Add'}
        </button>
      </div>
      <StyleRow style={style} onChange={onStyle} />
      <p className="text-[10.5px] text-white/45 -mt-1">From the playhead{lines.length > 1 ? ', about one a second' : ''}. Comments fade where they'd cross a face.</p>
    </div>
  )
}
