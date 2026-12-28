import { useRef, useState } from 'react'
import { SOUNDS, SOUND_GROUPS, findSound, playSound, soundLabel, type SoundClip, type SoundGroup, type SoundSource } from '../../lib/video/sounds'
import { IconClose, IconPlay, IconPlus } from '../icons'
import MoodChips, { useMood } from '../MoodChips'
import { tr } from '../../lib/i18n'

// Sound effects: the library (tap to hear one, Add to put it at the
// playhead) or a sound file of your own. A placed sound, picked on the
// timeline: its volume, a copy, or delete. And the clip's own sound: its
// volume, or muted.

function Volume({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3">
      <span className="text-[11.5px] text-white/70 w-24 flex-shrink-0">{tr(label)}</span>
      <input type="range" min={0} max={200} step={5} value={Math.round(value * 100)} onChange={(e) => onChange(Number(e.target.value) / 100)} className="flex-1 accent-primary" aria-label={label} />
      <span className="text-[11px] text-white/70 tabular-nums w-10 text-right">{Math.round(value * 100)}%</span>
    </label>
  )
}

export function SoundLibraryPanel({ count, onAdd, onClearAll }: { count: number; onAdd: (src: SoundSource) => void; onClearAll: () => void }) {
  const [group, setGroup] = useState<SoundGroup | 'Mood'>('Mood')
  const [mood, setMood] = useMood()
  const list = group === 'Mood' ? mood.sounds.flatMap((id) => findSound(id) ?? []) : SOUNDS.filter((s) => s.group === group)
  const [picked, setPicked] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2">
        <span className="text-[13px] font-semibold text-white">{tr('Sound effects')}</span>
        <button onClick={onClearAll} disabled={!count} className="text-[11px] font-medium text-white/70 disabled:opacity-30">
          Clear all{count ? ` (${count})` : ''}
        </button>
      </div>
      <div className="flex gap-1.5 mb-2.5 overflow-x-auto no-scrollbar -mx-1 px-1" role="tablist">
        {(['Mood', ...SOUND_GROUPS] as const).map((g) => (
          <button key={g} role="tab" aria-selected={group === g} onClick={() => setGroup(g)} className={`h-7 px-3 rounded-full text-[11.5px] font-semibold flex-shrink-0 ${group === g ? 'bg-primary text-black' : 'bg-white/[0.07] text-white/75'}`}>
            {g}
          </button>
        ))}
        <button onClick={() => fileRef.current?.click()} className="h-7 px-3 rounded-full text-[11.5px] font-semibold flex-shrink-0 bg-white/[0.07] text-white/75 flex items-center gap-1">
          <IconPlus className="w-3.5 h-3.5" />
          {tr('Your own')}
        </button>
      </div>
      {group === 'Mood' && <MoodChips value={mood.id} onChange={setMood} className="mb-2" />}
      <div className="grid grid-cols-3 gap-1.5 mb-1">
        {list.map((s) => {
          const on = picked === s.id
          return (
            <div key={s.id} className={`h-10 rounded-xl flex items-center overflow-hidden border ${on ? 'border-primary bg-primary/10' : 'border-white/10 bg-white/[0.05]'}`}>
              <button
                onClick={() => {
                  setPicked(s.id)
                  void playSound({ type: 'lib', id: s.id })
                }}
                className="flex-1 min-w-0 h-full flex items-center gap-1.5 pl-2 text-left"
                aria-label={`Hear ${s.label}`}
              >
                <IconPlay className={`w-3 h-3 flex-shrink-0 ${on ? 'text-primary' : 'text-white/50'}`} />
                <span className={`text-[11.5px] font-semibold truncate ${on ? 'text-primary' : 'text-white/85'}`}>{tr(s.label)}</span>
              </button>
              {on && (
                <button onClick={() => onAdd({ type: 'lib', id: s.id })} aria-label={`Add ${s.label}`} className="h-full px-2 bg-primary text-black text-[11px] font-bold">
                  {tr('Add')}
                </button>
              )}
            </div>
          )
        })}
      </div>
      <p className="text-[10.5px] text-white/45">{tr('Tap to hear one, then Add to put it at the playhead.')}</p>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onAdd({ type: 'file', blob: f, name: f.name })
        }}
      />
    </div>
  )
}

export function SoundClipPanel({ clip, onVolume, onDuplicate, onDelete, onDone }: { clip: SoundClip; onVolume: (v: number) => void; onDuplicate: () => void; onDelete: () => void; onDone: () => void }) {
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2.5">
        <button onClick={() => void playSound(clip.src, clip.volume)} className="flex items-center gap-1.5 text-[13px] font-semibold text-white min-w-0">
          <IconPlay className="w-3.5 h-3.5 text-primary flex-shrink-0" />
          <span className="truncate">{soundLabel(clip.src)}</span>
          <span className="text-white/45 font-medium flex-shrink-0">· {clip.length.toFixed(1)} s</span>
        </button>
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
      <Volume label={tr('Volume')} value={clip.volume} onChange={onVolume} />
      <p className="text-[10.5px] text-white/45 mt-2">{tr('Drag it on the timeline to move it.')}</p>
    </div>
  )
}

export function OriginalSoundPanel({ volume, onVolume }: { volume: number; onVolume: (v: number) => void }) {
  const muted = volume === 0
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2.5">
        <span className="text-[13px] font-semibold text-white">{tr('Original sound')}</span>
        <button onClick={() => onVolume(muted ? 1 : 0)} aria-pressed={muted} className={`h-7 px-3 rounded-full text-[11px] font-semibold ${muted ? 'bg-primary text-black' : 'bg-white/[0.08] text-white/85'}`}>
          {muted ? 'Muted' : 'Mute'}
        </button>
      </div>
      <Volume label={tr('Volume')} value={volume} onChange={onVolume} />
      <p className="text-[10.5px] text-white/45 mt-2">{tr('The video\'s own sound. Sound effects keep their own volume.')}</p>
    </div>
  )
}
