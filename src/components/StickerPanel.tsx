import { useEffect, useRef, useState } from 'react'
import { ART, ART_GROUPS, EMOJI, artThumb, findArt, type Art, type ArtGroup, TEXT_STYLES, textCanvas, textReady } from '../lib/stickers'
import MoodChips, { moodSample, useMood } from './MoodChips'
import { MOODS } from '../lib/moods'
import { IconImage, IconPlus } from './icons'
import { tr } from '../lib/i18n'

type Tab = 'art' | 'emoji' | 'text' | 'photo'

export type StickerRequest = { kind: 'art'; id: string } | { kind: 'emoji'; char: string } | { kind: 'text'; text: string; style: string } | { kind: 'photo'; file: File }

const TABS: { id: Tab; label: string }[] = [
  { id: 'art', label: 'Stickers' },
  { id: 'emoji', label: 'Emoji' },
  { id: 'text', label: 'Text' },
  { id: 'photo', label: 'Photo' },
]

// Two-row horizontally scrolling grids keep the panel short enough to leave
// the photo visible while picking. Tapping adds the sticker to the middle
// of the photo, selected, ready to drag/pinch into place.
export default function StickerPanel({ count, onAdd, onClearAll, initialTab = 'art', title = tr('Stickers') }: { count: number; onAdd: (req: StickerRequest) => void; onClearAll: () => void; initialTab?: Tab; title?: string }) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [text, setText] = useState('')
  const [style, setStyle] = useState(TEXT_STYLES[0].id)
  const [group, setGroup] = useState<ArtGroup | 'Mood'>('Mood')
  const [mood, setMood] = useMood()
  // Text: by mood, or every style
  const [textMood, setTextMood] = useState(false)
  const arts: Art[] = group === 'Mood' ? mood.stickers.map(findArt).filter((a): a is Art => !!a) : ART.filter((a) => a.group === group)
  const styles = textMood ? mood.text.map((id) => TEXT_STYLES.find((t) => t.id === id)!).filter(Boolean) : TEXT_STYLES
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-3">
        <span className="text-[13px] font-semibold text-white">{title}</span>
        <button onClick={onClearAll} disabled={!count} className="text-[11px] font-medium text-white/70 hover:text-white disabled:opacity-30 transition">
          {tr('Clear all')}
        </button>
      </div>
      <div className="flex gap-1.5 mb-3" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`h-7 px-3 rounded-full text-[11.5px] font-semibold transition ${tab === t.id ? 'bg-primary text-black' : 'bg-white/[0.07] text-white/75'}`}
          >
            {tr(t.label)}
          </button>
        ))}
      </div>

      {tab === 'art' && (
        <div className="flex gap-3 mb-2 -mt-1" role="tablist" aria-label={tr('Sticker sets')}>
          {(['Mood', ...ART_GROUPS] as const).map((g) => (
            <button key={g} role="tab" aria-selected={group === g} onClick={() => setGroup(g)} className={`text-[11px] font-semibold pb-0.5 border-b-2 transition ${group === g ? 'text-white border-primary' : 'text-white/50 border-transparent'}`}>
              {tr(g)}
            </button>
          ))}
        </div>
      )}
      {tab === 'art' && group === 'Mood' && <MoodChips value={mood.id} onChange={setMood} className="mb-2" />}
      {tab === 'art' && (
        <div className="grid grid-rows-2 grid-flow-col auto-cols-[3.25rem] gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
          {arts.map((a) => (
            <button key={a.id} onClick={() => onAdd({ kind: 'art', id: a.id })} aria-label={tr('Add {0} sticker', [a.label])} className="w-[3.25rem] h-[3.25rem] rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center active:scale-95 transition">
              <img src={artThumb(a)} alt="" loading="lazy" className="w-9 h-9 object-contain" draggable={false} />
            </button>
          ))}
        </div>
      )}
      {tab === 'art' && (group === 'Animated' || group === 'Mood') && <p className="text-[9px] text-white/35 mt-1">Animated emoji: Google Noto Emoji animations, CC BY 4.0</p>}

      {tab === 'emoji' && (
        <div className="grid grid-rows-2 grid-flow-col auto-cols-[3rem] gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
          {EMOJI.map((e) => (
            <button key={e} onClick={() => onAdd({ kind: 'emoji', char: e })} aria-label={`Add ${e}`} className="w-12 h-12 rounded-xl bg-white/[0.06] border border-white/10 text-[26px] leading-none flex items-center justify-center active:scale-95 transition">
              {e}
            </button>
          ))}
        </div>
      )}

      {tab === 'text' && (
        <div>
          <div className="flex gap-2 mb-3">
            <input
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 40))}
              placeholder={tr('Type something…')}
              aria-label={tr('Sticker text')}
              className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-white/[0.08] border border-white/15 text-sm text-white placeholder:text-white/40 outline-none focus:border-primary/70"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && text.trim()) onAdd({ kind: 'text', text: text.trim(), style })
              }}
            />
            <button
              onClick={() => text.trim() && onAdd({ kind: 'text', text: text.trim(), style })}
              disabled={!text.trim()}
              aria-label={tr('Add text')}
              className="h-10 px-3.5 rounded-xl bg-primary text-black text-sm font-semibold flex items-center gap-1 disabled:opacity-40 transition active:scale-95"
            >
              <IconPlus className="w-4 h-4" />
              Add
            </button>
          </div>
          <div className="flex items-start gap-1.5 mb-2.5">
            <button aria-pressed={!textMood} onClick={() => setTextMood(false)} className={`h-7 px-2.5 rounded-full text-[11.5px] font-semibold flex-shrink-0 border ${!textMood ? 'bg-white text-black border-white' : 'bg-white/[0.06] text-white/80 border-white/10'}`}>
              {tr('All')}
            </button>
            <MoodChips
              value={textMood ? mood.id : ''}
              onChange={(id) => {
                setMood(id)
                setTextMood(true)
                setStyle(MOODS.find((m) => m.id === id)!.text[0])
              }}
              className="min-w-0 flex-1"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
            {textMood && !text.trim() && (
              <button onClick={() => onAdd({ kind: 'text', text: moodSample(mood), style: mood.text[0] })} className="flex flex-col items-center gap-1.5 flex-shrink-0" aria-label={tr('Add {0}', [moodSample(mood)])}>
                <span className="h-11 px-2.5 rounded-xl bg-primary text-black text-[11px] font-bold flex items-center gap-1 whitespace-nowrap">
                  <IconPlus className="w-3.5 h-3.5" />
                  {moodSample(mood)}
                </span>
                <span className="text-[10.5px] font-medium leading-none text-white/75">{tr('Quick add')}</span>
              </button>
            )}
            {styles.map((t) => (
              <StylePreview key={t.id} id={t.id} label={t.label} sample={text.trim() || (textMood ? moodSample(mood) : 'Aa')} selected={style === t.id} onClick={() => setStyle(t.id)} />
            ))}
          </div>
        </div>
      )}

      {tab === 'photo' && (
        <button onClick={() => fileRef.current?.click()} className="w-full h-[6.75rem] rounded-xl border border-dashed border-white/25 bg-white/[0.04] flex flex-col items-center justify-center gap-2 text-white/80 active:scale-[0.99] transition">
          <IconImage className="w-7 h-7 text-primary" />
          <span className="text-[12.5px] font-medium">{tr('Add a photo from your album')}</span>
          <span className="text-[10.5px] text-white/45">{tr('PNGs with transparency are placed as cut-outs')}</span>
        </button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onAdd({ kind: 'photo', file })
          e.target.value = ''
        }}
      />
    </div>
  )
}

export function StylePreview({ id, label, sample, selected, onClick }: { id: string; label: string; sample: string; selected: boolean; onClick: () => void }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let live = true
    const s = sample.slice(0, 8)
    const t = setTimeout(() => {
      setUrl(textCanvas(s, id).toDataURL())
      // Again once its font has arrived (the first draw uses the fallback).
      void textReady(s, id).then(() => live && setUrl(textCanvas(s, id).toDataURL()))
    }, 120)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [id, sample])
  return (
    <button onClick={onClick} aria-label={tr('{0} text style', [label])} aria-pressed={selected} className="flex flex-col items-center gap-1.5 flex-shrink-0">
      <span className={`w-16 h-11 rounded-xl bg-white/[0.06] flex items-center justify-center overflow-hidden transition ${selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-black/60' : 'ring-1 ring-white/10'}`}>
        {url && <img src={url} alt="" className="max-w-[90%] max-h-[80%] object-contain" draggable={false} />}
      </span>
      <span className={`text-[10.5px] font-medium leading-none ${selected ? 'text-primary' : 'text-white/75'}`}>{label}</span>
    </button>
  )
}
