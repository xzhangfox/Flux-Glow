import { useState } from 'react'
import { SCENES, sceneLabel, type SceneClip, type SceneKind } from '../../lib/video/scene'
import { IconClose } from '../icons'
import MoodChips, { useMood } from '../MoodChips'
import { tr } from '../../lib/i18n'

// Scene effects: pick one to add it at the playhead (its length on the
// timeline, from there); a picked one on the timeline: how strong, a copy,
// or delete.

const GROUPS = ['Mood', 'Camera', 'Look', 'Particles', 'Transition'] as const

export function SceneLibraryPanel({ count, onAdd, onClearAll }: { count: number; onAdd: (k: SceneKind) => void; onClearAll: () => void }) {
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('Mood')
  const [mood, setMood] = useMood()
  const list = group === 'Mood' ? mood.effects.map((id) => SCENES.find((s) => s.id === id)!) : SCENES.filter((s) => s.group === group)
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2">
        <span className="text-[13px] font-semibold text-white">{tr('Scene effects')}</span>
        <button onClick={onClearAll} disabled={!count} className="text-[11px] font-medium text-white/70 disabled:opacity-30">
          Clear all{count ? ` (${count})` : ''}
        </button>
      </div>
      <div className="flex gap-1.5 mb-2.5" role="tablist">
        {GROUPS.map((g) => (
          <button key={g} role="tab" aria-selected={group === g} onClick={() => setGroup(g)} className={`h-7 px-3 rounded-full text-[11.5px] font-semibold ${group === g ? 'bg-primary text-black' : 'bg-white/[0.07] text-white/75'}`}>
            {g}
          </button>
        ))}
      </div>
      {group === 'Mood' && <MoodChips value={mood.id} onChange={setMood} className="mb-2" />}
      <div className="grid grid-cols-3 gap-1.5 mb-1">
        {list.map((s) => (
          <button key={s.id} onClick={() => onAdd(s.id)} aria-label={`Add ${s.label}`} className="h-11 rounded-xl border border-white/10 bg-white/[0.05] flex items-center gap-1.5 px-2 active:scale-95 transition">
            <span className="text-[17px] leading-none">{s.icon}</span>
            <span className="text-[11.5px] font-semibold text-white/85 truncate">{tr(s.label)}</span>
          </button>
        ))}
      </div>
      <p className="text-[10.5px] text-white/45">{tr('Added at the playhead. Drag it on the timeline; pick it to change how strong.')}</p>
    </div>
  )
}

export function SceneClipPanel({ clip, onChange, onDuplicate, onDelete, onDone }: { clip: SceneClip; onChange: (p: Partial<SceneClip>) => void; onDuplicate: () => void; onDelete: () => void; onDone: () => void }) {
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2.5">
        <span className="text-[13px] font-semibold text-white truncate">
          {sceneLabel(clip.kind)} <span className="text-white/45 font-medium">· {(clip.end - clip.start).toFixed(1)} s</span>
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
      <label className="flex items-center gap-3">
        <span className="text-[11.5px] text-white/70 w-16 flex-shrink-0">{tr('Strength')}</span>
        <input type="range" min={10} max={100} step={5} value={Math.round(clip.strength * 100)} onChange={(e) => onChange({ strength: Number(e.target.value) / 100 })} className="flex-1 accent-primary" aria-label={tr('Strength')} />
        <span className="text-[11px] text-white/70 tabular-nums w-10 text-right">{Math.round(clip.strength * 100)}%</span>
      </label>
      <p className="text-[10.5px] text-white/45 mt-2">{tr('Drag its ends on the timeline to change when it starts and stops.')}</p>
    </div>
  )
}
