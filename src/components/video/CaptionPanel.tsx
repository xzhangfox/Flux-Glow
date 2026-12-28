import { useMemo, useState } from 'react'
import { HOST_LABEL, type Host } from '../../lib/show/avatars'
import { avatarBadge } from '../../lib/video/overlays'
import { tr } from '../../lib/i18n'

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

/** A speaker's avatar as the captions show it (a host's pixel head or an emoji, in its badge). */
export function SpeakerAvatar({ who, size = 28 }: { who: string; size?: number }) {
  const url = useMemo(() => (who ? avatarBadge(who, size * 2).toDataURL() : ''), [who, size])
  if (!who) return <span style={{ width: size, height: size }} className="inline-flex items-center justify-center rounded-full border border-dashed border-white/30 text-[10px] text-white/50 flex-shrink-0">–</span>
  return <img src={url} alt={HOST_LABEL[who as Host] ?? who} width={size} height={size} className="flex-shrink-0" />
}

/** Avatars to pick from, in a row. */
export function SpeakerPicker({ value, choices, onPick, none }: { value: string; choices: string[]; onPick: (who: string) => void; none?: boolean }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 py-0.5">
      {none && (
        <button onClick={() => onPick('')} aria-pressed={value === ''} aria-label={tr('No avatar')} className={`rounded-full p-0.5 flex-shrink-0 ${value === '' ? 'ring-2 ring-primary' : ''}`}>
          <SpeakerAvatar who="" />
        </button>
      )}
      {choices.map((w) => (
        <button key={w} onClick={() => onPick(w)} aria-pressed={value === w} aria-label={HOST_LABEL[w as Host] ?? w} className={`rounded-full p-0.5 flex-shrink-0 ${value === w ? 'ring-2 ring-primary' : ''}`}>
          <SpeakerAvatar who={w} />
        </button>
      ))}
    </div>
  )
}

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
  who,
  onWho,
  speakers,
  choices,
  onSpeaker,
}: {
  who: boolean
  onWho: (v: boolean) => void
  /** the speakers in the captions, with how many captions each */
  speakers: { who: string; n: number }[]
  choices: string[]
  onSpeaker: (from: string, to: string) => void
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
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2">
        <span className="text-[13px] font-semibold text-white">{tr('Auto captions')}</span>
        {count > 0 && !busy && (
          <button onClick={onClear} className="h-7 px-2.5 rounded-full bg-danger/20 text-[11px] font-semibold text-danger">
            Remove {count}
          </button>
        )}
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar mb-2.5">
        {CAPTION_LANGS.map((l) => (
          <button key={l.label} aria-pressed={lang === l.id} disabled={busy} onClick={() => onLang(l.id)} className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex-shrink-0 disabled:opacity-50 ${lang === l.id ? 'bg-primary text-black' : 'bg-white/[0.07] text-white/80'}`}>
            {tr(l.label)}
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label={tr('Caption look')} className="grid grid-cols-2 gap-1.5 mb-2.5">
        {([
          [true, 'Pop-up words', 'a few words at a time, key words yellow'],
          [false, 'Full lines', 'one plain line at a time'],
        ] as const).map(([v, label, hint]) => (
          <button key={label} role="radio" aria-checked={pop === v} disabled={busy} onClick={() => onPop(v)} className={`rounded-xl px-2.5 py-2 text-left border transition-colors disabled:opacity-50 ${pop === v ? 'border-primary bg-primary/10' : 'border-white/10 bg-white/[0.04]'}`}>
            <span className={`block text-[12px] font-bold ${pop === v ? 'text-primary' : 'text-white/85'}`}>{tr(label)}</span>
            <span className="block text-[10.5px] text-white/50 leading-snug">{hint}</span>
          </button>
        ))}
      </div>
      <button role="switch" aria-checked={who} disabled={busy} onClick={() => onWho(!who)} className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 mb-2.5 border border-white/10 bg-white/[0.04] text-left disabled:opacity-50">
        <span className="flex -space-x-1.5">
          <SpeakerAvatar who="😎" size={22} />
          <SpeakerAvatar who="🤓" size={22} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[12px] font-bold text-white/85">{tr('Who\'s talking')}</span>
          <span className="block text-[10.5px] text-white/50 leading-snug">an avatar before each line: the animal head they wear, else an emoji per voice</span>
        </span>
        <span className={`w-9 h-5 rounded-full p-0.5 transition-colors flex-shrink-0 ${who ? 'bg-primary' : 'bg-white/15'}`}>
          <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${who ? 'translate-x-4' : ''}`} />
        </span>
      </button>
      {speakers.length > 0 && !busy && (
        <div className="mb-2.5">
          <div className="flex flex-wrap gap-1.5">
            {speakers.map((s) => (
              <button key={s.who} onClick={() => setOpen((o) => (o === s.who ? null : s.who))} aria-expanded={open === s.who} className={`h-9 pl-1 pr-2.5 rounded-full flex items-center gap-1.5 text-[11px] font-semibold ${open === s.who ? 'bg-primary/15 text-primary' : 'bg-white/[0.07] text-white/80'}`}>
                <SpeakerAvatar who={s.who} />
                {s.n} lines
              </button>
            ))}
          </div>
          {open && (
            <div className="mt-2">
              <p className="text-[10.5px] text-white/50 mb-1">{tr('Change this speaker\'s avatar on all their lines:')}</p>
              <SpeakerPicker
                value={open}
                choices={choices.filter((c) => c === open || !speakers.some((s) => s.who === c))}
                onPick={(to) => {
                  onSpeaker(open, to)
                  setOpen(to || null)
                }}
                none
              />
            </div>
          )}
          <p className="text-[10.5px] text-white/45 mt-1.5">{tr('Tap a caption on the video to fix who says that line.')}</p>
        </div>
      )}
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
