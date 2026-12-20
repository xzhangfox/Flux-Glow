// Captions from what's said in the clip, made on this computer: pick the
// language (or let it tell), and they're added as caption text on the
// timeline, each one editable like any text.

export const CAPTION_LANGS: { id: string | null; label: string }[] = [
  { id: null, label: 'Auto (as spoken)' },
  { id: 'chinese', label: '中文' },
  { id: 'english', label: 'English' },
  { id: 'japanese', label: '日本語' },
  { id: 'korean', label: '한국어' },
  { id: 'cantonese', label: '粵語' },
]

export type CaptionStatus = { kind: 'idle' } | { kind: 'audio' } | { kind: 'loading'; progress: number } | { kind: 'listening'; progress?: number } | { kind: 'error'; message: string }

export default function CaptionPanel({
  lang,
  onLang,
  status,
  count,
  onMake,
  onClear,
  pop,
  onPop,
}: {
  pop: boolean
  onPop: (v: boolean) => void
  lang: string | null
  onLang: (l: string | null) => void
  status: CaptionStatus
  count: number
  onMake: () => void
  onClear: () => void
}) {
  const busy = status.kind === 'audio' || status.kind === 'loading' || status.kind === 'listening'
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2">
        <span className="text-[13px] font-semibold text-white">Auto captions</span>
        {count > 0 && !busy && (
          <button onClick={onClear} className="h-7 px-2.5 rounded-full bg-danger/20 text-[11px] font-semibold text-danger">
            Remove {count}
          </button>
        )}
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar mb-2.5">
        {CAPTION_LANGS.map((l) => (
          <button key={l.label} aria-pressed={lang === l.id} disabled={busy} onClick={() => onLang(l.id)} className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex-shrink-0 disabled:opacity-50 ${lang === l.id ? 'bg-primary text-black' : 'bg-white/[0.07] text-white/80'}`}>
            {l.label}
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label="Caption look" className="grid grid-cols-2 gap-1.5 mb-2.5">
        {([
          [true, 'Pop-up words', 'a few words at a time, key words yellow'],
          [false, 'Full lines', 'one plain line at a time'],
        ] as const).map(([v, label, hint]) => (
          <button key={label} role="radio" aria-checked={pop === v} disabled={busy} onClick={() => onPop(v)} className={`rounded-xl px-2.5 py-2 text-left border transition-colors disabled:opacity-50 ${pop === v ? 'border-primary bg-primary/10' : 'border-white/10 bg-white/[0.04]'}`}>
            <span className={`block text-[12px] font-bold ${pop === v ? 'text-primary' : 'text-white/85'}`}>{label}</span>
            <span className="block text-[10.5px] text-white/50 leading-snug">{hint}</span>
          </button>
        ))}
      </div>
      <button onClick={onMake} disabled={busy} className="w-full h-10 rounded-full bg-primary text-black text-[13px] font-bold disabled:opacity-60">
        {status.kind === 'audio'
          ? 'Reading the sound…'
          : status.kind === 'loading'
            ? `Getting the speech model… ${Math.round(status.progress)}%`
            : status.kind === 'listening'
              ? `Listening…${status.progress ? ` ${Math.round(status.progress)}%` : ''}`
              : count
                ? 'Make them again'
                : 'Make captions'}
      </button>
      <p className={`text-[10.5px] mt-2 ${status.kind === 'error' ? 'text-danger' : 'text-white/45'}`}>
        {status.kind === 'error'
          ? `Couldn't make captions: ${status.message}`
          : 'Made on this computer: nothing is uploaded. The first time, it fetches a speech model (about 240 MB), then keeps it. Speech model: SenseVoice Small by FunAudioLLM.'}
      </p>
    </div>
  )
}
