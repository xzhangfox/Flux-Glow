import { useRef, useState } from 'react'
import type { Music } from '../../lib/video/sounds'
import type { SceneKind } from '../../lib/video/scene'
import { IconPlus } from '../icons'
import { tr } from '../../lib/i18n'

// Background music: a song of your own (from Files), its volume, where in
// it to start, fades; its beats are found and marked on the timeline (and
// things snap to them), and an effect can be put on every beat.

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-3 mb-2">
      <span className="text-[11.5px] text-white/70 w-20 flex-shrink-0">{tr(label)}</span>
      {children}
    </label>
  )
}

export default function MusicPanel({
  music,
  name,
  busy,
  onPick,
  onChange,
  onRemove,
  onBeats,
}: {
  music: Music | null
  name: string
  busy: boolean
  onPick: (f: File) => void
  onChange: (patch: Partial<Music>) => void
  onRemove: () => void
  onBeats: (kind: SceneKind, every: number) => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [every, setEvery] = useState(1)
  const input = (
    <input
      ref={fileRef}
      type="file"
      accept="audio/*"
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) onPick(f)
      }}
    />
  )
  if (!music)
    return (
      <div>
        <div className="flex items-center justify-between h-7 mb-2">
          <span className="text-[13px] font-semibold text-white">{tr('Music')}</span>
        </div>
        <button onClick={() => fileRef.current?.click()} disabled={busy} className="w-full h-[4.5rem] rounded-xl border border-dashed border-white/25 bg-white/[0.04] flex flex-col items-center justify-center gap-1 text-white/85 disabled:opacity-50">
          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold">
            <IconPlus className="w-4 h-4 text-primary" />
            {busy ? 'Reading the music…' : 'Add music from your files'}
          </span>
          <span className="text-[10.5px] text-white/45">{tr('MP3, M4A, WAV… Its beats are found and marked on the timeline')}</span>
        </button>
        <p className="text-[10.5px] text-white/45 mt-2">{tr('Use music you have the rights to share.')}</p>
        {input}
      </div>
    )
  const songLen = music.length
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2">
        <span className="text-[13px] font-semibold text-white truncate pr-2">
          ♫ {name} <span className="text-white/45 font-medium">· {music.bpm} BPM</span>
        </span>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={() => fileRef.current?.click()} className="h-7 px-2.5 rounded-full bg-white/[0.08] text-[11px] font-semibold text-white/85">
            {tr('Change')}
          </button>
          <button onClick={onRemove} className="h-7 px-2.5 rounded-full bg-danger/20 text-[11px] font-semibold text-danger">
            {tr('Remove')}
          </button>
        </div>
      </div>
      <Row label={tr('Volume')}>
        <input type="range" min={0} max={200} step={5} value={Math.round(music.volume * 100)} onChange={(e) => onChange({ volume: Number(e.target.value) / 100 })} className="flex-1 accent-primary" aria-label={tr('Music volume')} />
        <span className="text-[11px] text-white/70 tabular-nums w-10 text-right">{Math.round(music.volume * 100)}%</span>
      </Row>
      <Row label={tr('Song from')}>
        <input type="range" min={0} max={Math.max(1, Math.floor(songLen - 1))} step={0.5} value={music.offset ?? 0} onChange={(e) => onChange({ offset: Number(e.target.value) })} className="flex-1 accent-primary" aria-label={tr('Where in the song to start')} />
        <span className="text-[11px] text-white/70 tabular-nums w-10 text-right">{Math.floor((music.offset ?? 0) / 60)}:{String(Math.floor((music.offset ?? 0) % 60)).padStart(2, '0')}</span>
      </Row>
      <div className="flex items-center gap-1.5 mb-2">
        <span className="text-[11.5px] text-white/70 w-20 flex-shrink-0">{tr('On the beat')}</span>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              ['punch', 'Zoom'],
              ['flash', 'Flash'],
              ['shake', 'Shake'],
              ['rgb', 'RGB'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => onBeats(k, every)} className="h-7 px-2.5 rounded-full text-[11px] font-semibold flex-shrink-0 bg-white/[0.07] text-white/80">
              + {l}
            </button>
          ))}
          <button onClick={() => setEvery((e) => (e === 1 ? 2 : e === 2 ? 4 : 1))} className="h-7 px-2.5 rounded-full text-[11px] font-semibold flex-shrink-0 bg-white/[0.12] text-white">
            every {every === 1 ? 'beat' : `${every} beats`}
          </button>
        </div>
      </div>
      <button role="switch" aria-checked={!!music.fade} onClick={() => onChange({ fade: music.fade ? 0 : 1.5 })} className="flex items-center gap-2 text-[11.5px] text-white/70">
        <span className={`relative w-8 h-[18px] rounded-full transition ${music.fade ? 'bg-primary' : 'bg-white/20'}`}>
          <span className={`absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow transition-all ${music.fade ? 'left-[16px]' : 'left-[2px]'}`} />
        </span>
        {tr('Fade in and out')}
      </button>
      {input}
    </div>
  )
}
