import { useState } from 'react'
import { findArt, artThumb, TEXT_STYLES } from '../../lib/stickers'
import { findSound, playSound } from '../../lib/video/sounds'
import { SCENES, type SceneKind } from '../../lib/video/scene'
import { showEmotionsOf, type Mood } from '../../lib/moods'
import type { Host } from '../../lib/show/avatars'
import { DUO, type EmotionId } from '../../lib/show/emotions'
import { IconPlay, IconPlus } from '../icons'
import MoodChips, { moodSample, useMood } from '../MoodChips'
import { StylePreview } from '../StickerPanel'
import { tr } from '../../lib/i18n'

// Moods: pick one (horror, shock, romance…) to see the text styles,
// stickers, sounds and scene effects made for it, each added at the playhead
// with a tap — or the whole set at once.

export function MoodPanel({ onText, onSticker, onSound, onEffect, onApply, onBeat, hosts: worn = [] }: { onBeat: (id: EmotionId, host: Host) => void; hosts?: Host[]; onText: (text: string, style: string) => void; onSticker: (id: string) => void; onSound: (id: string) => void; onEffect: (k: SceneKind) => void; onApply: (m: Mood) => void }) {
  const [mood, setMood] = useMood()
  const [heard, setHeard] = useState<string | null>(null)
  const sample = moodSample(mood)
  // the show hosts' reactions filed under this mood: the heads worn (else the usual pair)
  const hosts = showEmotionsOf(mood.id).flatMap((e) => (worn.length ? worn : DUO).map((host) => ({ e, host, art: findArt(`show-${host}-${e.id}`) })))
  const row = 'flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1'
  const head = 'text-[10.5px] font-semibold uppercase tracking-wide text-white/45 mb-1'
  return (
    <div>
      <div className="flex items-center justify-between h-7 mb-2">
        <span className="text-[13px] font-semibold text-white">{tr('Mood')}</span>
        <button onClick={() => onApply(mood)} className="h-7 px-3 rounded-full bg-primary text-black text-[11.5px] font-bold flex items-center gap-1 active:scale-95 transition">
          <IconPlus className="w-3.5 h-3.5" />
          {tr('Add the set')}
        </button>
      </div>
      <MoodChips value={mood.id} onChange={setMood} className="mb-2.5" />

      {hosts.length > 0 && (
        <>
          <p className={head}>{tr('Show hosts · whole beat')}</p>
          <div className={`${row} mb-2`}>
            {hosts.map(({ e, host, art }) => (
              // the show's whole beat: the reaction, its bubble, sounds and scene effect
              <button key={art.id} onClick={() => onBeat(e.id, host)} aria-label={`Add ${art.label} with its bubble and sounds`} className="w-11 h-11 flex-shrink-0 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center active:scale-95 transition">
                <img src={artThumb(art)} alt="" loading="lazy" className="w-9 h-9 object-contain" draggable={false} />
              </button>
            ))}
          </div>
        </>
      )}

      <p className={head}>{tr('Text')}</p>
      <div className={`${row} mb-2`}>
        {mood.text.map((id) => (
          <StylePreview key={id} id={id} label={TEXT_STYLES.find((t) => t.id === id)?.label ?? id} sample={sample} selected={false} onClick={() => onText(sample, id)} />
        ))}
      </div>

      <p className={head}>{tr('Stickers')}</p>
      <div className={`${row} mb-2`}>
        {mood.stickers.map((id) => {
          const a = findArt(id)
          return (
            <button key={id} onClick={() => onSticker(id)} aria-label={`Add ${a.label} sticker`} className="w-11 h-11 flex-shrink-0 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center active:scale-95 transition">
              <img src={artThumb(a)} alt="" loading="lazy" className="w-8 h-8 object-contain" draggable={false} />
            </button>
          )
        })}
      </div>

      <p className={head}>{tr('Sounds')}</p>
      <div className={`${row} mb-2`}>
        {mood.sounds.map((id) => {
          const s = findSound(id)
          if (!s) return null
          const on = heard === id
          return (
            <div key={id} className={`h-9 flex-shrink-0 rounded-xl flex items-center overflow-hidden border ${on ? 'border-primary bg-primary/10' : 'border-white/10 bg-white/[0.05]'}`}>
              <button
                onClick={() => {
                  setHeard(id)
                  void playSound({ type: 'lib', id })
                }}
                className="h-full flex items-center gap-1.5 pl-2 pr-2"
                aria-label={`Hear ${s.label}`}
              >
                <IconPlay className={`w-3 h-3 ${on ? 'text-primary' : 'text-white/50'}`} />
                <span className={`text-[11.5px] font-semibold whitespace-nowrap ${on ? 'text-primary' : 'text-white/85'}`}>{tr(s.label)}</span>
              </button>
              <button onClick={() => onSound(id)} aria-label={`Add ${s.label}`} className="h-full px-2 bg-white/[0.08] text-white/85 border-l border-white/10">
                <IconPlus className="w-3.5 h-3.5" />
              </button>
            </div>
          )
        })}
      </div>

      <p className={head}>{tr('Effects')}</p>
      <div className={`${row} mb-1`}>
        {mood.effects.map((k) => {
          const e = SCENES.find((x) => x.id === k)!
          return (
            <button key={k} onClick={() => onEffect(k)} aria-label={`Add ${e.label}`} className="h-9 px-2.5 flex-shrink-0 rounded-xl border border-white/10 bg-white/[0.05] flex items-center gap-1.5 active:scale-95 transition">
              <span className="text-[15px] leading-none">{e.icon}</span>
              <span className="text-[11.5px] font-semibold text-white/85 whitespace-nowrap">{tr(e.label)}</span>
            </button>
          )
        })}
      </div>
      <p className="text-[10.5px] text-white/45">{tr('Everything is added at the playhead.')}</p>
    </div>
  )
}
