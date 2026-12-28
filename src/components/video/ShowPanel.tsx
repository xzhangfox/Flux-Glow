import { useEffect, useRef, useState } from 'react'
import { ART, artThumb } from '../../lib/stickers'
import { cardImage, type Badge, type CardSpec } from '../../lib/show/card'
import { HOSTS, HOST_LABEL, type Host } from '../../lib/show/avatars'
import { EMOTIONS, type EmotionId, type Short } from '../../lib/show/emotions'
import { IconImage, IconPlus } from '../icons'
import { tr } from '../../lib/i18n'

// The show kit (California Disco): the hosts' heads and reactions, talk
// bubbles that sit by whoever is talking, a title bar, and the B-roll insert
// card cut to for a moment (photo + one line, a holiday corner, a reveal).

export type BubbleWho = Host | 'bar'

const seg = (on: boolean) => `h-8 px-3 rounded-full text-[11.5px] font-semibold flex-shrink-0 border transition ${on ? 'bg-white text-black border-white' : 'bg-white/[0.06] text-white/80 border-white/10'}`
const field = 'w-full min-w-0 h-9 px-3 rounded-xl bg-white/[0.08] border border-white/15 text-[13px] text-white placeholder:text-white/40 outline-none focus:border-primary/70'
const head = 'text-[10.5px] font-semibold uppercase tracking-wide text-white/45 mb-1.5'

/** m:ss.s */
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`

export function ShowPanel({ cast = [], onHost, onEmotion, auto, onAuto, onBrain, onCutPauses, onHook, onClearIntro, onClearAuto, shorts = [], onShort, onSeekShort, onBubble, onCard, editing, onDoneEditing }: {
  /** the hosts in this video, left to right: the animal heads worn (none: all are offered) */
  cast?: Host[]
  onHost: (artId: string) => void
  /** a whole emotion beat (sticker, bubble, sounds, effect) for a host at the playhead */
  onEmotion: (id: EmotionId, host: Host) => void
  /** the auto edit: why it can't run (or null), what it's doing (or null), whether it's made anything */
  auto: { blocked: string | null; busy: string | null; made: boolean; brain: 'rules' | 'gemini'; cutPauses: boolean; signedIn: boolean; hook: boolean; intro: { s0: number; s1: number } | null }
  onAuto: () => void
  onBrain: (b: 'rules' | 'gemini') => void
  onCutPauses: (on: boolean) => void
  onHook: (on: boolean) => void
  onClearIntro: () => void
  onClearAuto: () => void
  /** the best stretches the auto edit found, to export as 9:16 shorts */
  shorts?: Short[]
  onShort?: (i: number) => void
  onSeekShort?: (i: number) => void
  onBubble: (text: string, who: BubbleWho, tail: 'l' | 'r') => void
  onCard: (card: CardSpec, editId?: number) => void
  editing?: { id: number; card: CardSpec } | null
  onDoneEditing?: () => void
}) {
  const [tab, setTab] = useState<'talk' | 'card'>(editing ? 'card' : 'talk')
  const [text, setText] = useState('')
  // the hosts offered: whoever's heads are worn, else every head
  const shown = cast.length ? cast : HOSTS
  // (the tail points at them: left of the middle → their bubble sits to their right)
  //  (as the editor places them: the rightmost, or one alone, on the right; no heads worn: the husky left, the rest right)
  const tailOf = (h: Host): 'l' | 'r' => (!cast.length ? (h === 'husky' ? 'l' : 'r') : cast.indexOf(h) === cast.length - 1 ? 'r' : 'l')
  const [pick, setWho] = useState<BubbleWho>(shown[shown.length - 1])
  // (a head taken off since: the rightmost one now)
  const who: BubbleWho = pick === 'bar' || shown.includes(pick) ? pick : shown[shown.length - 1]
  const host: Host = who === 'bar' ? shown[shown.length - 1] : who
  const [tailPick, setTail] = useState<'l' | 'r' | null>(null)
  const tail = tailPick ?? (who === 'bar' ? 'l' : tailOf(who))
  const hosts = ART.filter((a) => a.group === 'Show')

  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2">
        <span className="text-[13px] font-semibold text-white">{tr('Show kit')}</span>
        <div className="flex gap-1.5" role="tablist">
          <button role="tab" aria-selected={tab === 'talk'} onClick={() => setTab('talk')} className={seg(tab === 'talk')}>{tr('Hosts & bubbles')}</button>
          <button role="tab" aria-selected={tab === 'card'} onClick={() => setTab('card')} className={seg(tab === 'card')}>{tr('Insert card')}</button>
        </div>
      </div>

      {tab === 'talk' && (
        <>
          <div className="mb-3 p-2.5 rounded-xl bg-primary/10 border border-primary/25">
            <div className="flex items-center gap-2">
              <button
                onClick={onAuto}
                disabled={!!auto.busy}
                aria-disabled={!!auto.blocked}
                className={`h-9 px-3.5 rounded-xl text-[13px] font-semibold flex-shrink-0 active:scale-95 transition ${auto.blocked || auto.busy ? 'bg-white/10 text-white/50' : 'bg-primary text-black'}`}
              >
                {auto.busy ? 'Working…' : auto.made ? '✨ Auto edit again' : '✨ Auto edit'}
              </button>
              {auto.made && !auto.busy && (
                <button onClick={onClearAuto} className="h-9 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-[12px] text-white/80 flex-shrink-0">
                  {tr('Clear it')}
                </button>
              )}
              <div className="ml-auto flex gap-1 flex-shrink-0" role="radiogroup" aria-label={tr('Who picks the moments')}>
                {(['rules', 'gemini'] as const).map((b) => (
                  <button key={b} role="radio" aria-checked={auto.brain === b} disabled={!!auto.busy} onClick={() => onBrain(b)} className={seg(auto.brain === b)}>
                    {b === 'rules' ? 'On device' : 'Gemini'}
                  </button>
                ))}
              </div>
            </div>
            <label className="mt-2 flex items-center gap-2 text-[11.5px] text-white/75">
              <input type="checkbox" checked={auto.cutPauses} disabled={!!auto.busy} onChange={(e) => onCutPauses(e.target.checked)} className="accent-primary" />
              {tr('Cut the pauses nobody talks in')}
            </label>
            <label className="mt-1 flex items-center gap-2 text-[11.5px] text-white/75">
              <input type="checkbox" checked={auto.hook} disabled={!!auto.busy} onChange={(e) => onHook(e.target.checked)} className="accent-primary" />
              {tr('Start with a hook: the best moment plays first')}
            </label>
            {auto.intro && (
              <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-white/80">
                <span>
                  Cold open: {clock(auto.intro.s0)}–{clock(auto.intro.s1)} plays first
                </span>
                <button onClick={onClearIntro} className="h-6 px-2 rounded-full bg-white/10 text-white/80 text-[11px]">{tr('Remove')}</button>
              </div>
            )}
            <p className="text-[11px] text-white/60 mt-1.5 leading-snug">
              {auto.busy ?? auto.blocked ?? (auto.brain === 'gemini' && !auto.signedIn
                ? 'Gemini needs your Flux account (charged by actual usage, usually a few Flux Tokens a clip): Auto edit asks you to sign in. On device is free.'
                : auto.brain === 'gemini'
                ? 'Captions, laughs and faces found here; Gemini then listens to the whole episode and edits it like an editor would: the jokes that land (setup kept with the punchline), dull stretches cut, transitions where the topic changes, the cold open and the shorts. All on the tracks to change.'
                : 'Captions, then a reaction, bubble, sound and effect wherever the hosts laugh, gasp, say something that calls for one… All on the tracks to change.')}
            </p>
          </div>

          {shorts.length > 0 && (
            <div className="mb-3">
              <p className={head}>{tr('Shorts · 9:16, both hosts stacked, captions on the seam')}</p>
              <div className="flex flex-col gap-1.5">
                {shorts.map((sh, i) => (
                  <div key={i} className="flex items-center gap-2 p-2 rounded-xl bg-white/[0.06] border border-white/10">
                    <button onClick={() => onSeekShort?.(i)} className="flex-1 min-w-0 text-left" aria-label={`Watch short ${i + 1}`}>
                      <span className="block text-[12px] text-white/90 truncate">{sh.title ?? `Short ${i + 1}`}</span>
                      <span className="block text-[10.5px] text-white/50">
                        {clock(sh.start)}–{clock(sh.end)} · {Math.round(sh.end - sh.start)} s
                      </span>
                    </button>
                    <button onClick={() => onShort?.(i)} disabled={!!auto.busy} className="h-8 px-3 rounded-full bg-primary text-black text-[12px] font-semibold flex-shrink-0 active:scale-95 transition disabled:opacity-50">
                      Export 9:16
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className={head}>{tr('Emotions · sticker, bubble, sound and effect in one')}</p>
          {!cast.length && <p className="text-[10.5px] text-white/45 mb-1.5">{tr('No animal head on anyone yet: every head is here. Put heads on in Effects and only theirs show.')}</p>}
          <div className="flex gap-1.5 mb-1.5 overflow-x-auto no-scrollbar">
            {shown.map((h) => (
              <button
                key={h}
                onClick={() => {
                  setWho(h)
                  setTail(null)
                }}
                className={seg(host === h)}
              >
                <img src={artThumb(hosts.find((a) => a.host === h)!)} alt="" className="w-5 h-5 -ml-1 mr-1 inline-block object-contain" draggable={false} />
                {HOST_LABEL[h]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {EMOTIONS.map((e) => (
              <button key={e.id} onClick={() => onEmotion(e.id, host)} aria-label={`Add ${e.label}`} className="h-9 px-2.5 rounded-xl bg-white/[0.06] border border-white/10 text-[12px] text-white/85 flex items-center gap-1 active:scale-95 transition">
                <span className="text-[15px] leading-none">{e.icon}</span>
                {tr(e.label)}
              </button>
            ))}
          </div>

          {shown.map((h) => (
            <div key={h}>
              <p className={head}>{HOST_LABEL[h]}</p>
              <div className="flex flex-wrap gap-2 mb-3">
                {hosts
                  .filter((a) => a.host === h || a.host?.startsWith(`${h}-`))
                  .map((a) => (
                    <button key={a.id} onClick={() => onHost(a.id)} aria-label={`Add ${h} ${a.label}`} className="w-14 flex flex-col items-center gap-1 active:scale-95 transition">
                      <span className="w-14 h-14 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center">
                        <img src={artThumb(a)} alt="" className="w-12 h-12 object-contain" draggable={false} />
                      </span>
                      <span className="text-[10px] text-white/70 leading-none">{a.host === h ? 'Plain' : a.label}</span>
                    </button>
                  ))}
              </div>
            </div>
          ))}

          <p className={head}>{tr('Talk bubble')}</p>
          <div className="flex gap-2 mb-2">
            <input value={text} onChange={(e) => setText(e.target.value.slice(0, 30))} placeholder={who === 'bar' ? 'Chapter title' : '你确定？'} aria-label={tr('Bubble text')} className={field} onKeyDown={(e) => e.key === 'Enter' && onBubble(text.trim() || '你确定？', who, tail)} />
            <button onClick={() => onBubble(text.trim() || (who === 'bar' ? 'Chapter 1' : '你确定？'), who, tail)} className="h-9 px-3.5 rounded-xl bg-primary text-black text-[13px] font-semibold flex items-center gap-1 flex-shrink-0 active:scale-95 transition">
              <IconPlus className="w-4 h-4" />
              {tr('Add')}
            </button>
          </div>
          <div className="flex gap-1.5 mb-1.5 overflow-x-auto no-scrollbar">
            {[...shown, 'bar' as const].map((w) => (
              <button
                key={w}
                onClick={() => {
                  setWho(w)
                  // (the tail points at them, by where they sit)
                  setTail(null)
                }}
                className={seg(who === w)}
              >
                {w === 'bar' ? 'Title bar' : `${HOST_LABEL[w]} says`}
              </button>
            ))}
            {who !== 'bar' && (
              <button onClick={() => setTail(tail === 'l' ? 'r' : 'l')} className={seg(false)} aria-label={tr('Flip the tail')}>
                Tail {tail === 'l' ? '◀' : '▶'}
              </button>
            )}
          </div>
          <p className="text-[10.5px] text-white/45 mb-1">{who === 'bar' ? 'Added at the top, at the playhead.' : 'Pops in by their head at the playhead and follows them; gone again in 1.5 s.'}</p>
        </>
      )}

      {tab === 'card' && <CardEditor key={editing?.id ?? 'new'} initial={editing?.card} onSave={(c) => onCard(c, editing?.id)} onCancel={editing ? onDoneEditing : undefined} />}
    </div>
  )
}

function CardEditor({ initial, onSave, onCancel }: { initial?: CardSpec; onSave: (c: CardSpec) => void; onCancel?: () => void }) {
  const [photo, setPhoto] = useState<Blob | undefined>(initial?.photo)
  const [text, setText] = useState(initial?.text ?? '')
  const [badge, setBadge] = useState<Badge>(initial?.badge ?? 'none')
  const [reveal, setReveal] = useState(!!initial?.reveal)
  const [rank, setRank] = useState(initial?.reveal?.rank ?? '1')
  const [title, setTitle] = useState(initial?.reveal?.title ?? '')
  const [artist, setArtist] = useState(initial?.reveal?.artist ?? '')
  const [preview, setPreview] = useState('')
  const [after, setAfter] = useState(true)
  const fileRef = useRef<HTMLInputElement>(null)
  const spec: CardSpec = { photo, text: text.trim(), badge, reveal: reveal ? { at: 1.2, rank: rank.trim(), title: title.trim(), artist: artist.trim() } : undefined }

  // a small live preview (with a reveal: before or after, as picked)
  const key = JSON.stringify({ ...spec, photo: photo ? photo.size : 0, after })
  useEffect(() => {
    let live = true
    const t = setTimeout(async () => {
      const made = await cardImage(spec)
      const c = made.frame && after ? made.frame(9) : made.img
      const s = document.createElement('canvas')
      s.width = 480
      s.height = 270
      s.getContext('2d')!.drawImage(c, 0, 0, 480, 270)
      if (live) setPreview(s.toDataURL('image/jpeg', 0.8))
    }, 150)
    return () => {
      live = false
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return (
    <div>
      <div className="flex gap-3 mb-2">
        <button onClick={() => reveal && setAfter((v) => !v)} className="w-[46%] flex-shrink-0 aspect-video rounded-lg overflow-hidden bg-white/[0.05] border border-white/10" aria-label={tr('Card preview')}>
          {preview && <img src={preview} alt="" className="w-full h-full object-cover" draggable={false} />}
        </button>
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <button onClick={() => fileRef.current?.click()} className="h-9 px-3 rounded-xl bg-white/[0.08] border border-white/15 text-[12px] font-semibold text-white/85 flex items-center gap-1.5">
            <IconImage className="w-4 h-4 text-primary" />
            {photo ? 'Change picture' : 'Picture'}
          </button>
          {photo && (
            <button onClick={() => setPhoto(undefined)} className="text-[11px] text-white/55 text-left">
              {tr('Remove picture')}
            </button>
          )}
          {reveal && <p className="text-[10px] text-white/45 leading-snug">{tr('Tap the preview to see before / after the reveal.')}</p>}
        </div>
      </div>
      <input value={text} onChange={(e) => setText(e.target.value.slice(0, 60))} placeholder={tr('One line about it')} aria-label={tr('Card text')} className={`${field} mb-2`} />
      <div className="flex gap-1.5 mb-2 overflow-x-auto no-scrollbar">
        {(['none', 'xmas', 'newyear'] as const).map((b) => (
          <button key={b} onClick={() => setBadge(b)} className={seg(badge === b)}>
            {b === 'none' ? 'No corner' : b === 'xmas' ? '🎄 Xmas' : '🎆 New Year'}
          </button>
        ))}
        <button onClick={() => setReveal((v) => !v)} className={seg(reveal)}>
          ❓ Reveal
        </button>
      </div>
      {reveal && (
        <div className="flex gap-1.5 mb-2">
          <input value={rank} onChange={(e) => setRank(e.target.value.slice(0, 4))} placeholder="#" aria-label={tr('Rank')} className={`${field} !w-14 flex-shrink-0 text-center`} />
          <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 40))} placeholder={tr('Song')} aria-label={tr('Song')} className={field} />
          <input value={artist} onChange={(e) => setArtist(e.target.value.slice(0, 40))} placeholder={tr('Artist')} aria-label={tr('Artist')} className={field} />
        </div>
      )}
      <div className="flex gap-2">
        {onCancel && (
          <button onClick={onCancel} className="h-9 px-4 rounded-xl bg-white/[0.08] text-white/85 text-[13px] font-semibold">
            {tr('Cancel')}
          </button>
        )}
        <button onClick={() => onSave(spec)} className="flex-1 h-9 rounded-xl bg-primary text-black text-[13px] font-semibold flex items-center justify-center gap-1 active:scale-[0.98] transition">
          {onCancel ? 'Save card' : (
            <>
              <IconPlus className="w-4 h-4" />
              {tr('Add card at the playhead')}
            </>
          )}
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) setPhoto(f)
        }}
      />
    </div>
  )
}
