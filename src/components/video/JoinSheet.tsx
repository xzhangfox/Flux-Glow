import { useEffect, useRef, useState } from 'react'
import { TRANSITIONS, joinClips, joinPlan, probeClip, type ClipInfo, type Transition } from '../../lib/video/join'
import { stripFrames } from '../../lib/video/strip'
import { holdScreenOn } from '../../lib/wakeLock'
import { IconClose, IconPlus, IconSpinner, IconTrash } from '../icons'
import { tr } from '../../lib/i18n'

// Joining clips: this one and others from Files, in an order, with a
// transition between each two. Makes one new video, which then opens to be
// edited (what's been edited on this one so far isn't carried over).

interface Clip {
  key: number
  file: Blob
  name: string
  info: ClipInfo | null
  thumb: string | null
}

let nextKey = 1
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export default function JoinSheet({ first, onJoined, onClose }: { first: Blob; onJoined: (b: Blob) => void; onClose: () => void }) {
  const [clips, setClips] = useState<Clip[]>(() => [{ key: nextKey++, file: first, name: 'This video', info: null, thumb: null }])
  const [trans, setTrans] = useState<Transition[]>([])
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const ac = useRef<AbortController | null>(null)

  // Each clip's length and a picture of it.
  useEffect(() => {
    for (const c of clips) {
      if (c.info) continue
      void probeClip(c.file).then(
        (info) => setClips((l) => l.map((x) => (x.key === c.key ? { ...x, info } : x))),
        () => {
          setError(`Couldn't read ${c.name}`)
          setClips((l) => l.filter((x) => x.key !== c.key))
        },
      )
      void stripFrames(c.file, 1, 96, (_i, url) => setClips((l) => l.map((x) => (x.key === c.key ? { ...x, thumb: url } : x)))).catch(() => {})
    }
  }, [clips])
  useEffect(() => () => ac.current?.abort(), [])

  const add = (files: FileList) => {
    const more = [...files].filter((f) => f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name))
    setClips((l) => [...l, ...more.map((f) => ({ key: nextKey++, file: f as Blob, name: f.name, info: null, thumb: null }))])
    setTrans((t) => [...t, ...more.map(() => t[t.length - 1] ?? ('fade' as Transition))])
  }
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= clips.length) return
    setClips((l) => {
      const n = [...l]
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })
  }
  const remove = (i: number) => {
    setClips((l) => l.filter((_, k) => k !== i))
    setTrans((t) => t.filter((_, k) => k !== Math.min(i, t.length - 1)))
  }
  const ready = clips.length > 1 && clips.every((c) => c.info)
  const total = ready ? joinPlan(clips.map((c) => c.info!.duration), trans).total : 0

  const join = async () => {
    setError('')
    setBusy(0)
    const c = new AbortController()
    ac.current = c
    const release = holdScreenOn()
    try {
      const out = await joinClips(
        clips.map((x) => x.file),
        trans,
        (p) => setBusy(p),
        c.signal,
      )
      onJoined(out)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message || "Couldn't join these clips")
      setBusy(null)
    } finally {
      release()
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center" onClick={() => busy === null && onClose()}>
      <div className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#14161c] border border-white/10 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[15px] font-bold text-white">{tr('Join clips')}</span>
          <button aria-label={tr('Close')} onClick={() => (busy === null ? onClose() : ac.current?.abort())} className="w-8 h-8 rounded-full bg-white/[0.08] flex items-center justify-center text-white">
            <IconClose className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[11px] text-white/50 mb-3">{tr('Makes one new video to edit. Edits made on this one so far aren\'t carried over.')}</p>
        {clips.map((c, i) => (
          <div key={c.key}>
            <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.05] p-2">
              <div className="w-11 h-11 rounded-lg bg-white/[0.08] flex-shrink-0 bg-cover bg-center" style={c.thumb ? { backgroundImage: `url(${c.thumb})` } : undefined} />
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold text-white truncate">
                  {i + 1}. {c.name}
                </div>
                <div className="text-[11px] text-white/50">{c.info ? fmt(c.info.duration) : 'Reading…'}</div>
              </div>
              <button aria-label={`Move clip ${i + 1} up`} disabled={i === 0 || busy !== null} onClick={() => move(i, -1)} className="w-7 h-7 rounded-full bg-white/[0.07] text-white/80 text-[12px] disabled:opacity-25">
                ↑
              </button>
              <button aria-label={`Move clip ${i + 1} down`} disabled={i === clips.length - 1 || busy !== null} onClick={() => move(i, 1)} className="w-7 h-7 rounded-full bg-white/[0.07] text-white/80 text-[12px] disabled:opacity-25">
                ↓
              </button>
              {clips.length > 1 && (
                <button aria-label={`Remove clip ${i + 1}`} disabled={busy !== null} onClick={() => remove(i)} className="w-7 h-7 rounded-full bg-white/[0.07] text-white/70 flex items-center justify-center disabled:opacity-25">
                  <IconTrash className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {i < clips.length - 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2 pl-3">
                <span className="text-[10.5px] text-white/45 flex-shrink-0 mr-1">then</span>
                {TRANSITIONS.map((t) => (
                  <button
                    key={t.id}
                    aria-pressed={(trans[i] ?? 'fade') === t.id}
                    aria-label={`${t.label} between ${i + 1} and ${i + 2}`}
                    onClick={() => setTrans((l) => Object.assign([...l], { [i]: t.id }))}
                    className={`h-7 px-2.5 rounded-full text-[11px] font-semibold flex-shrink-0 ${(trans[i] ?? 'fade') === t.id ? 'bg-primary text-black' : 'bg-white/[0.07] text-white/80'}`}
                  >
                    {tr(t.label)}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        <button onClick={() => fileRef.current?.click()} disabled={busy !== null} className="mt-2 w-full h-11 rounded-xl border border-dashed border-white/25 text-[12.5px] font-semibold text-white/85 flex items-center justify-center gap-1.5 disabled:opacity-40">
          <IconPlus className="w-4 h-4 text-primary" /> Add clips
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) add(e.target.files)
            e.target.value = ''
          }}
        />
        {error && <p className="text-[11.5px] text-danger mt-2">{error}</p>}
        <button onClick={() => void join()} disabled={!ready || busy !== null} className="mt-3 w-full h-11 rounded-full bg-primary text-black text-[13.5px] font-bold flex items-center justify-center gap-2 disabled:opacity-40">
          {busy !== null ? (
            <>
              <IconSpinner className="w-4 h-4 animate-spin" /> Joining… {Math.round(busy * 100)}%
            </>
          ) : clips.length > 1 ? (
            `Join ${clips.length} clips${total ? ` · ${fmt(total)}` : ''}`
          ) : (
            'Add a clip to join'
          )}
        </button>
      </div>
    </div>
  )
}
