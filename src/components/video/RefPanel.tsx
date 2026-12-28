import { useEffect, useRef, useState } from 'react'
import { REF_KINDS, defaultPlace, defaultSound, refKind, type RefKind, type RefMedia, type RefPlace, type RefSlot, type RefSound } from '../../lib/video/refs'
import { cutClip, findChorus, findPhotos, findScene, imageMedia, fetchPhoto, videoInfo, type FoundPhoto } from '../../lib/video/refMedia'
import { IconClose } from '../icons'
import { tr } from '../../lib/i18n'

// A reference slot picked on its track: the line that brought it up, what
// it should show, and three ways to fill it — the AI finds it (photos from
// free libraries; a film or a song's video from a clip the user brings, the
// scene or the chorus found and cut), the user's own file, or a title card.
// Then how it sits on the frame and how it sounds. (Keyed by the slot: a
// new one starts afresh.)

const PLACES: { id: RefPlace; label: string }[] = [
  { id: 'full', label: 'Full screen' },
  { id: 'pip', label: 'Corner' },
  { id: 'split', label: 'Split' },
]
const SOUNDS: { id: RefSound; label: string }[] = [
  { id: 'voice', label: 'Talk only' },
  { id: 'duck', label: 'Clip, talk low' },
  { id: 'ref', label: 'Clip only' },
]

const KIND_COLOR: Record<RefKind, string> = { photo: '#a3e635', film: '#f472b6', mv: '#c084fc' }

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex items-center gap-2 mt-2">
      <span className="text-[11px] text-white/55 w-12 flex-shrink-0">{tr(label)}</span>
      <div className="flex-1 flex bg-white/[0.07] rounded-xl p-0.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.id} role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} className={`flex-1 h-7 rounded-[10px] text-[11px] font-semibold transition ${value === o.id ? 'bg-white text-black' : 'text-white/70'}`}>
            {tr(o.label)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** The user's own clip, kept while this slot is open: other spots in it to try. */
type Clip = { file: File; dur: number; at: number[]; k: number; how?: 'ai' | 'sound' }

export interface RefPanelProps {
  slot: RefSlot
  desktop: boolean
  signedIn: boolean
  onChange: (patch: Partial<RefSlot>) => void
  onDelete: () => void
  onDone: () => void
  onSignIn: () => void
  toast: (text: string) => void
}

export default function RefPanel({ slot, desktop, signedIn, onChange, onDelete, onDone, onSignIn, toast }: RefPanelProps) {
  const kind = refKind(slot.kind)
  const len = slot.end - slot.start
  const [busy, setBusy] = useState<string | null>(null)
  const [found, setFound] = useState<FoundPhoto[] | null>(null)
  // the user's own clip, kept while this slot is open: other spots in it to try
  const [clip, setClip] = useState<Clip | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const clipInput = useRef<HTMLInputElement>(null)

  const run = async (label: string, job: () => Promise<void>) => {
    setBusy(label)
    try {
      await job()
    } catch (e) {
      toast((e as Error).message || "That didn't work")
    } finally {
      setBusy(null)
    }
  }

  const findPics = () => {
    if (!signedIn) return onSignIn()
    if (!(slot.query || slot.subject || slot.title).trim()) return toast('Type what it shows first (a few words)')
    void run('Looking in free photo libraries…', async () => {
      const list = await findPhotos(slot.query || slot.subject || slot.title, slot.subject)
      setFound(list)
      if (!list.length) toast('No free photos found — try other words, or import your own')
    })
  }
  const pick = (p: FoundPhoto) =>
    run('Getting the photo…', async () => {
      onChange({ media: await fetchPhoto(p), card: false })
    })

  const cutAt = async (c: Clip, k: number) => {
    setBusy(`Cutting ${len.toFixed(1)} s…`)
    const media = await cutClip(c.file, c.file.name, c.at[k], len, c.dur)
    setClip({ ...c, k })
    onChange({ media, card: false, sound: slot.sound === 'voice' ? defaultSound(slot.kind) : slot.sound })
  }
  const importClip = (file: File) =>
    run('Reading the clip…', async () => {
      const info = await videoInfo(file)
      setBusy(slot.kind === 'mv' ? 'Finding the chorus…' : slot.kind === 'film' ? (signedIn ? 'Gemini is looking for the scene…' : 'Finding the part…') : 'Reading the clip…')
      let at: number[] = [0]
      let how: 'ai' | 'sound' | undefined
      if (info.dur > len + 1) {
        if (slot.kind === 'mv') at = await findChorus(file, len)
        else if (slot.kind === 'film') ({ at, how } = await findScene(file, info.dur, slot, len))
      }
      await cutAt({ file, dur: info.dur, at, k: 0, how }, 0)
      if (slot.kind === 'film' && how === 'sound') toast(signedIn ? "Gemini couldn't find the scene — took the most intense part; nudge it below" : 'Sign in to let Gemini find the scene — took the most intense part for now')
    })
  const importPhoto = (file: File) =>
    run('Reading it…', async () => {
      if (file.type.startsWith('video/')) {
        const info = await videoInfo(file)
        await cutAt({ file, dur: info.dur, at: [0], k: 0 }, 0)
      } else onChange({ media: await imageMedia(file, file.name), card: false })
    })

  const media = slot.media
  const room = media?.type === 'video' ? Math.max(0, media.dur - len) : 0
  const official = slot.title || slot.subject
  const searchUrl = official ? `https://www.youtube.com/results?search_query=${encodeURIComponent(`${official} ${slot.kind === 'mv' ? 'official MV' : ''}`.trim())}` : null

  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2">
        <span className="text-[13px] font-semibold text-white truncate">
          {kind.icon} {kind.label} <span className="text-white/45 font-medium">· {len.toFixed(1)} s{slot.media || slot.card ? '' : ' · empty'}</span>
        </span>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={onDelete} className="h-7 px-2.5 rounded-full bg-danger/20 text-[11px] font-semibold text-danger">
            {tr('Delete')}
          </button>
          <button onClick={onDone} aria-label={tr('Done')} className="h-7 w-7 rounded-full bg-white/[0.08] text-white/80 flex items-center justify-center">
            <IconClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex gap-1.5 mb-2" role="radiogroup" aria-label={tr('What to insert')}>
        {REF_KINDS.map((k) => (
          <button
            key={k.id}
            role="radio"
            aria-checked={slot.kind === k.id}
            onClick={() => k.id !== slot.kind && onChange({ kind: k.id, place: defaultPlace(k.id), sound: defaultSound(k.id), ...(Math.abs(len - kind.len) < 0.05 ? { end: slot.start + k.len } : {}) })}
            className={`h-7 px-3 rounded-full text-[11.5px] font-semibold border ${slot.kind === k.id ? 'text-black' : 'bg-white/[0.07] text-white/75 border-transparent'}`}
            style={slot.kind === k.id ? { background: KIND_COLOR[k.id], borderColor: KIND_COLOR[k.id] } : undefined}
          >
            {k.icon} {tr(k.label)}
          </button>
        ))}
      </div>

      {slot.quote && <p className="text-[12px] leading-snug text-white/80 bg-white/[0.06] rounded-xl px-3 py-2 mb-2">“{slot.quote}”</p>}
      <div className="grid grid-cols-2 gap-1.5 mb-2">
        <input value={slot.subject} onChange={(e) => onChange({ subject: e.target.value })} placeholder={tr('What it shows')} aria-label={tr('What it shows')} className="h-8 rounded-lg bg-white/[0.07] px-2.5 text-[12px] text-white placeholder:text-white/35 outline-none focus:ring-1 focus:ring-primary" />
        <input value={slot.title} onChange={(e) => onChange({ title: e.target.value })} placeholder={slot.kind === 'photo' ? 'Name (optional)' : slot.kind === 'mv' ? 'Song – singer' : 'Film or show'} aria-label={tr('Title')} className="h-8 rounded-lg bg-white/[0.07] px-2.5 text-[12px] text-white placeholder:text-white/35 outline-none focus:ring-1 focus:ring-primary" />
      </div>

      {media && (
        <div className="flex items-center gap-2 mb-2 rounded-xl bg-white/[0.06] p-1.5">
          <Thumb media={media} />
          <div className="flex-1 min-w-0">
            <p className="text-[11.5px] text-white font-semibold truncate">{media.type === 'video' ? `Clip · ${len.toFixed(1)} s from ${media.name}` : media.name}</p>
            <p className="text-[10.5px] text-white/55 truncate">{media.credit ?? (media.own ? 'Your own file' : '')}</p>
          </div>
          <button onClick={() => onChange({ media: null })} className="h-7 px-2.5 rounded-full bg-white/[0.08] text-[11px] font-semibold text-white/80 flex-shrink-0">
            {tr('Remove')}
          </button>
        </div>
      )}

      {busy ? (
        <p className="h-10 flex items-center justify-center text-[12px] text-white/80 animate-pulse">{busy}</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {slot.kind === 'photo' ? (
            <button onClick={findPics} className="h-10 rounded-xl bg-primary text-black text-[12.5px] font-semibold">
              ✨ {media ? 'Find other photos' : 'Find photos with AI'}
              <span className="font-normal text-black/60"> · free to use</span>
            </button>
          ) : desktop ? (
            <>
              <button onClick={() => clipInput.current?.click()} className="h-10 rounded-xl bg-primary text-black text-[12.5px] font-semibold">
                ✨ {media ? 'Use another clip' : `Import the ${slot.kind === 'mv' ? 'music video' : 'film clip'} — AI finds the part`}
              </button>
              {media?.type === 'video' && clip && clip.at.length > 1 && (
                <button onClick={() => run('', () => cutAt(clip, (clip.k + 1) % clip.at.length))} className="h-8 rounded-xl bg-white/[0.08] text-[11.5px] font-semibold text-white/85">
                  Try another spot ({clip.k + 1}/{clip.at.length})
                </button>
              )}
            </>
          ) : (
            <p className="text-[11px] text-white/55 px-1">{tr('Film and music-video clips go in on a computer. Here: a photo, or a title card.')}</p>
          )}
          <div className="flex gap-1.5">
            <button onClick={() => photoInput.current?.click()} className="flex-1 h-9 rounded-xl bg-white/[0.08] text-[11.5px] font-semibold text-white/85">
              {tr('Import my own')}
            </button>
            <button onClick={() => onChange({ card: !slot.card, ...(slot.card ? {} : { media: null }) })} aria-pressed={!!slot.card} className={`flex-1 h-9 rounded-xl text-[11.5px] font-semibold ${slot.card && !media ? 'bg-white text-black' : 'bg-white/[0.08] text-white/85'}`}>
              🪧 Title card
            </button>
          </div>
        </div>
      )}

      {found && found.length > 0 && !busy && (
        <div className="grid grid-cols-3 gap-1.5 mt-2">
          {found.map((p) => (
            <button key={p.id} onClick={() => void pick(p)} aria-label={`Use ${p.credit}`} className="relative h-16 rounded-lg overflow-hidden bg-white/[0.05] active:scale-95 transition">
              <img src={p.thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
              <span className="absolute left-1 bottom-1 text-[8.5px] font-semibold bg-black/60 text-white rounded px-1">{p.source === 'Pexels' ? 'Pexels' : `Commons · ${p.license}`}</span>
            </button>
          ))}
        </div>
      )}

      {media?.type === 'video' && room > 0.05 && (
        <label className="flex items-center gap-2 mt-2">
          <span className="text-[11px] text-white/55 w-12 flex-shrink-0">{tr('Nudge')}</span>
          <input type="range" min={0} max={room} step={0.1} value={Math.min(room, media.in)} onChange={(e) => onChange({ media: { ...media, in: Number(e.target.value) } })} className="flex-1 accent-primary" aria-label={tr('Where in the clip it starts')} />
          <span className="text-[10.5px] text-white/60 tabular-nums w-10 text-right">{media.in.toFixed(1)} s</span>
        </label>
      )}

      <Seg label={tr('Place')} value={slot.place} options={PLACES} onChange={(place) => onChange({ place })} />
      {media?.type === 'video' && <Seg label={tr('Sound')} value={slot.sound} options={SOUNDS} onChange={(sound) => onChange({ sound })} />}

      {slot.kind !== 'photo' && (
        <p className="text-[10.5px] text-white/45 mt-2 leading-snug">
          Films and music videos are copyrighted: Glow never downloads them — bring a clip you may use{searchUrl ? <> (<a href={searchUrl} target="_blank" rel="noopener noreferrer" className="underline">find the official one</a>)</> : null}. YouTube, Bilibili and Douyin may still flag it; keep it short.
        </p>
      )}
      {slot.kind === 'photo' && !media && <p className="text-[10.5px] text-white/45 mt-2">{tr('Photos from Pexels and Wikimedia Commons are free to use; the credit goes on the picture.')}</p>}

      <input ref={photoInput} type="file" accept={desktop ? 'image/*,video/*' : 'image/*'} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importPhoto(f) }} />
      <input ref={clipInput} type="file" accept="video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importClip(f) }} />
    </div>
  )
}

function Thumb({ media }: { media: RefMedia }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const u = URL.createObjectURL(media.blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [media.blob])
  if (!url) return <div className="w-14 h-10 rounded-lg bg-white/10" />
  return media.type === 'video' ? <video src={`${url}#t=${media.in}`} muted playsInline className="w-14 h-10 rounded-lg object-cover bg-black" /> : <img src={url} alt="" className="w-14 h-10 rounded-lg object-cover" />
}
