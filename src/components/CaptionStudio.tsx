import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import { useZh } from './MoodChips'
import { IconBack, IconCheck, IconDownload, IconPause, IconPlay, IconPlus, IconSparkle, IconSpinner, IconTrash } from './icons'
import { speechAudio, transcribe } from '../lib/video/captions'
import type { Chunk } from '../lib/video/captionWorker'
import { speechFile } from '../lib/show/cues'
import { sigOf } from '../lib/video/draft'
import { isDesktop } from '../lib/device'
import { setTokens } from '../lib/account'
import { LETTERS, applyReview, countSpeakers, doubtsOf, linesOf, toChunks, toSrt, withSpeakers, type StudioLine } from '../lib/studio/studio'

// The caption studio: captions only, as right as they can be made. The
// whole computer listens (no faces, no effects): the speech model writes
// what's said and how sure it is of each word, voice prints tell the
// speakers apart (as many as the person says), and an optional AI review
// listens to the whole talk and fixes misheard words and wrong speakers.
// What anyone is unsure of is marked for a person to look at, quickly,
// from the keyboard. Out comes an SRT file for 剪映 and other editors, or
// the captions go into the video editor.

type Stage = 'setup' | 'running' | 'review'
type Filter = 'todo' | 'who' | 'words' | 'all'
type Run = { at: 'audio' | 'model' | 'listen' | 'voices' | 'ai'; progress?: number }

const SPEAKER_STYLE = [
  { chip: 'bg-[#4a3418] text-[#ffc98a]', bar: 'bg-[#8a5a1f]', text: 'text-[#ffc98a]' },
  { chip: 'bg-[#1e3050] text-[#a9c4ff]', bar: 'bg-[#2f4f86]', text: 'text-[#a9c4ff]' },
  { chip: 'bg-[#1d3a26] text-[#a6e3b0]', bar: 'bg-[#2f6b40]', text: 'text-[#a6e3b0]' },
]
const NOBODY = { chip: 'bg-white/10 text-white/70', bar: 'bg-white/25', text: 'text-white/70' }
const styleOf = (who: number) => SPEAKER_STYLE[who] ?? NOBODY

const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`
const KEPT = 'glow_studio:'

interface Kept {
  lines: StudioLine[]
  k: number
  names: string[]
  vocab: string
  reviewed: boolean
}

// (a two-person talk without the speech model: ?captions=mock, for trying the studio)
const MOCK: Chunk[] = [
  ['你上次坐外貌是什么感觉？', 0.4, 2.6, [1, 0.05, 0], 0.31, '外貌'],
  ['就是有点怕它突然停下来。', 2.9, 5.1, [0.6, 0.62, 0], 0.93],
  ['哈哈哈你也会怕？', 5.3, 6.6, [0.02, 1, 0.05], 0.97],
  ['我第一次坐的时候一直抓着门把手。', 6.9, 9.6, [0.05, 1, 0.02], 0.95],
  ['那你后来还坐吗？', 10, 11.4, [1, 0.03, 0.02], 0.96],
  ['坐啊，现在天天坐，比打车便宜多了。', 11.7, 14.6, [0.04, 1, 0.03], 0.9],
  ['我们加州迪斯科下期就聊这个。', 15, 17.4, [1, 0.06, 0], 0.42, '迪斯科'],
  ['好啊，记得叫上湾区的朋友。', 17.8, 20.2, [0.03, 0.98, 0.06], 0.94],
].map(([text, s, e, voice, conf, weak]) => ({ text: text as string, timestamp: [s as number, e as number] as [number, number], voice: voice as number[], conf: conf as number, ...(weak ? { weak: weak as string } : {}) }))

async function durationOf(file: Blob): Promise<number> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    return await input.computeDuration()
  } finally {
    input.dispose()
  }
}

export default function CaptionStudio({ file: startFile, onClose, onEdit }: { file: File | null; onClose: () => void; onEdit: (file: File, chunks: Chunk[]) => void }) {
  const zh = useZh()
  const t = (en: string, cn: string) => (zh ? cn : en)
  const mock = new URLSearchParams(location.search).get('captions') === 'mock'
  const [file, setFile] = useState<File | null>(startFile)
  const [stage, setStage] = useState<Stage>('setup')
  const [count, setCount] = useState(2) // (0: tell by itself)
  const [names, setNames] = useState(['', '', ''])
  const [vocab, setVocab] = useState('')
  const [aiOn, setAiOn] = useState(true)
  const [run, setRun] = useState<Run | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lines, setLines] = useState<StudioLine[]>([])
  const [k, setK] = useState(2)
  const [reviewed, setReviewed] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [filter, setFilter] = useState<Filter>('todo')
  const [sel, setSel] = useState<number | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [kept, setKept] = useState<Kept | null>(null)
  const audioRef = useRef<Float32Array | null>(null)
  // (the sound is at hand: the AI check can run again)
  const [heard, setHeard] = useState(false)
  const durRef = useRef(0)
  const [dur, setDur] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)

  // ---- The file: picked here, or brought from the home screen ----
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file) return
    const u = URL.createObjectURL(file)
    setUrl(u)
    try {
      const k = JSON.parse(localStorage.getItem(KEPT + sigOf(file)) ?? 'null') as Kept | null
      setKept(k?.lines?.length ? k : null)
    } catch {
      setKept(null)
    }
    return () => URL.revokeObjectURL(u)
  }, [file])
  const isVideo = !!file && (file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name))
  const pick = () => {
    const input = fileRef.current
    if (!input) return
    input.accept = 'video/*,audio/*'
    input.click()
  }

  // ---- Kept on this device as it's worked on (a reload loses nothing) ----
  useEffect(() => {
    if (!file || stage !== 'review' || !lines.length) return
    const id = setTimeout(() => {
      try {
        localStorage.setItem(KEPT + sigOf(file), JSON.stringify({ lines: lines.map(({ voice: _v, ...l }) => l), k, names, vocab, reviewed } satisfies Kept))
      } catch {
        /* (full: just not kept) */
      }
    }, 400)
    return () => clearTimeout(id)
  }, [file, stage, lines, k, names, vocab, reviewed])
  const resume = (kp: Kept) => {
    setLines(kp.lines)
    setK(kp.k)
    setNames([...kp.names, '', '', ''].slice(0, 3))
    setVocab(kp.vocab)
    setReviewed(kp.reviewed)
    setStage('review')
  }

  // ---- Listening ----
  const nameOf = (who: number) => (who < 0 ? '?' : names[who]?.trim() || (zh ? `说话人 ${LETTERS[who]}` : `Speaker ${LETTERS[who]}`))
  const start = async () => {
    if (!file) return
    setError(null)
    setStage('running')
    try {
      setRun({ at: 'audio' })
      const dur = mock ? 21 : await durationOf(file)
      durRef.current = dur
      setDur(dur)
      const audio = mock ? new Float32Array(16000 * 21) : await speechAudio(file, 0, dur)
      if (!audio) throw new Error(t('This file has no sound.', '这个文件没有声音。'))
      audioRef.current = audio
      setHeard(true)
      setRun({ at: 'listen', progress: 0 })
      const chunks = mock
        ? MOCK
        : await transcribe(audio.slice(), null, (m) => {
            if (m.type === 'loading') setRun({ at: 'model', progress: m.progress })
            else if (m.type === 'listening') setRun(m.progress !== undefined && m.progress >= 100 ? { at: 'voices' } : { at: 'listen', progress: m.progress })
          }, undefined, count !== 1)
      let ls = linesOf(chunks, dur)
      if (!ls.length) throw new Error(t('No speech found.', '没听到有人说话。'))
      const n = count || countSpeakers(ls)
      ls = withSpeakers(ls, n)
      setK(n)
      setLines(ls)
      setReviewed(false)
      if (aiOn) await review(ls, n)
      setRun(null)
      setStage('review')
    } catch (e) {
      setRun(null)
      setError((e as Error).message || String(e))
      setStage('setup')
    }
  }

  /** The AI review (api/captions.ts): sure fixes made, the rest marked. */
  const review = async (ls: StudioLine[], n: number) => {
    const audio = audioRef.current
    if (!audio) {
      setAiError(t('Listen to the file again to use the AI review.', '要先重新识别一次，才能用 AI 初审。'))
      return
    }
    setAiBusy(true)
    setAiError(null)
    setRun((r) => (r ? { at: 'ai' } : r))
    try {
      if (mock) {
        await new Promise((r) => setTimeout(r, 600))
        setLines(applyReview(ls, [
          { line: 0, text: '你上次坐 Waymo 是什么感觉？', sure: false, why: t('Sounds like “Waymo” (in your word list)', '听起来是「Waymo」（你的常用词里有）') },
          { line: 6, text: '我们加州迪斯科下期就聊这个。', sure: true, why: '' },
        ], n))
        setReviewed(true)
        return
      }
      const sound = await speechFile(audio)
      if (!sound) throw new Error(t('The talk is too long to send in one go.', '这段太长了，没法一次发给 AI。'))
      const form = new FormData()
      form.append('meta', JSON.stringify({
        lines: ls.map((l) => ({ text: l.text, start: +l.start.toFixed(2), end: +l.end.toFixed(2), who: l.who, ...(l.weak && (l.conf ?? 1) < 0.55 ? { weak: l.weak } : {}) })),
        names: Array.from({ length: n }, (_, i) => nameOf(i)),
        vocab,
      }))
      form.append('audio', sound.blob)
      const res = await fetch('/api/captions', { method: 'POST', body: form })
      const data = (await res.json().catch(() => ({}))) as { fixes?: { line: number; text?: string; who?: number; sure: boolean; why: string }[]; tokens?: number; error?: string }
      if (!res.ok || !data.fixes) throw new Error(res.status === 401 ? t('Sign in to your Flux account to use the AI review.', '登录 Flux 账号后才能用 AI 初审。') : data.error ?? `(${res.status})`)
      if (typeof data.tokens === 'number') setTokens(data.tokens)
      // (its line numbers are places in the list sent)
      setLines(applyReview(ls, data.fixes.map((f) => ({ ...f, line: ls[f.line]?.id ?? -1 })), n))
      setReviewed(true)
    } catch (e) {
      setAiError((e as Error).message)
    } finally {
      setAiBusy(false)
    }
  }

  // ---- Editing ----
  const update = (id: number, f: (l: StudioLine) => StudioLine) => setLines((ls) => ls.map((l) => (l.id === id ? f(l) : l)))
  /** Line `id` is `who`'s: kept so, and the other lines placed again with it as a guide. */
  const setWho = (id: number, who: number) => setLines((ls) => withSpeakers(ls.map((l) => (l.id === id ? { ...l, who, locked: true, margin: 2, ai: l.ai?.who !== undefined ? undefined : l.ai } : l)), k))
  const confirm = (id: number) => update(id, (l) => ({ ...l, done: true, locked: true, ai: undefined }))
  const acceptAi = (l: StudioLine) => {
    if (!l.ai) return
    if (l.ai.who !== undefined) setWho(l.id, l.ai.who)
    update(l.id, (x) => ({ ...x, ...(l.ai!.text !== undefined ? { text: l.ai!.text, was: x.text, conf: 1 } : {}), ai: undefined }))
  }
  const rejectAi = (id: number) => update(id, (l) => ({ ...l, ai: undefined, conf: Math.max(l.conf ?? 1, 0.99) }))
  const undoAi = (id: number) => update(id, (l) => ({ ...l, text: l.was ?? l.text, was: undefined }))
  const remove = (id: number) => setLines((ls) => ls.filter((l) => l.id !== id))
  /** Someone else talking over line `id`: a line of theirs at the same time, to type. */
  const addOver = (l: StudioLine) => {
    const id = Math.max(...lines.map((x) => x.id)) + 1
    const who = l.who === 0 ? 1 : 0
    setLines((ls) => {
      const i = ls.findIndex((x) => x.id === l.id)
      return [...ls.slice(0, i + 1), { id, start: l.start, end: l.end, text: '', who, margin: 2, locked: true, overlap: true }, ...ls.slice(i + 1)]
    })
    setSel(id)
    setTimeout(() => document.getElementById(`studio-text-${id}`)?.focus(), 50)
  }
  const changeCount = (n: number) => {
    setK(n)
    setLines((ls) => withSpeakers(ls.map((l) => (l.who >= n ? { ...l, locked: false, done: false } : l)), n))
  }

  // ---- What's still to look at ----
  const doubts = useMemo(() => new Map(lines.map((l) => [l.id, doubtsOf(l, k)])), [lines, k])
  const todo = lines.filter((l) => doubts.get(l.id)!.length)
  const shown = lines.filter((l) => {
    const d = doubts.get(l.id)!
    return filter === 'all' ? true : filter === 'todo' ? d.length > 0 : filter === 'who' ? d.includes('who') : d.includes('words') || d.includes('ai')
  })
  const counts = { todo: todo.length, who: todo.filter((l) => doubts.get(l.id)!.includes('who')).length, words: todo.filter((l) => doubts.get(l.id)!.some((d) => d !== 'who')).length, all: lines.length }

  // ---- Playing ----
  const mediaRef = useRef<HTMLVideoElement | null>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const stopAt = useRef<number | null>(null)
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const tick = () => {
      const m = mediaRef.current
      if (m) {
        setTime(m.currentTime)
        if (stopAt.current !== null && m.currentTime >= stopAt.current) {
          m.pause()
          stopAt.current = null
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])
  const seek = (to: number) => {
    const m = mediaRef.current
    const d = durRef.current || m?.duration || lines[lines.length - 1]?.end || 0
    const at = Math.max(0, Math.min(d, to))
    if (m) m.currentTime = at
    setTime(at)
  }
  const playLine = (l: StudioLine) => {
    const m = mediaRef.current
    if (!m) return
    m.currentTime = Math.max(0, l.start - 0.15)
    stopAt.current = l.end + 0.2
    void m.play()
  }
  const toggle = () => {
    const m = mediaRef.current
    if (!m) return
    stopAt.current = null
    if (m.paused) void m.play()
    else m.pause()
  }
  const select = (l: StudioLine, play = false) => {
    setSel(l.id)
    seek(l.start)
    if (play) playLine(l)
    document.getElementById(`studio-row-${l.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  const current = lines.find((l) => time >= l.start && time <= l.end && !l.overlap) ?? null

  // ---- Keys (computer): ↑↓ line, A/B/C or 1/2/3 speaker, Enter confirm, Space play the line, ←→ 5 s ----
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {})
  keysRef.current = (e: KeyboardEvent) => {
    if (stage !== 'review' || exportOpen) return
    const el = e.target as HTMLElement
    if (el.closest('input, textarea, select, [contenteditable]')) {
      if (e.key === 'Escape') el.blur()
      return
    }
    const list = shown.length ? shown : lines
    const i = list.findIndex((l) => l.id === sel)
    const l = list[i]
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const next = list[Math.max(0, Math.min(list.length - 1, i < 0 ? 0 : i + (e.key === 'ArrowDown' ? 1 : -1)))]
      if (next) select(next)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      seek((mediaRef.current?.currentTime ?? time) + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 5))
    } else if (e.key === ' ') {
      e.preventDefault()
      if (l) playLine(l)
      else toggle()
    } else if (l && e.key === 'Enter') {
      e.preventDefault()
      confirm(l.id)
      // (on to the next one still to look at)
      const after = lines.slice(lines.findIndex((x) => x.id === l.id) + 1).find((x) => x.id !== l.id && doubts.get(x.id)!.length)
      if (after) select(after)
    } else if (l && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const s = 'abc'.indexOf(e.key.toLowerCase()) >= 0 ? 'abc'.indexOf(e.key.toLowerCase()) : '123'.indexOf(e.key)
      if (s >= 0 && s < k) {
        e.preventDefault()
        setWho(l.id, s)
      }
    }
  }
  useEffect(() => {
    const on = (e: KeyboardEvent) => keysRef.current(e)
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  const input = (
    <input
      ref={fileRef}
      type="file"
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) {
          setFile(f)
          setStage('setup')
          setLines([])
        }
      }}
    />
  )

  // ======== Setup ========
  if (stage !== 'review')
    return (
      <div className="fg-app-viewport flex flex-col overflow-y-auto bg-[#0d1219] text-[#eef2f6]">
        {input}
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-5 pb-8" style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}>
          <div className="flex items-center gap-3">
            <button onClick={onClose} aria-label={t('Back', '返回')} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 active:scale-95">
              <IconBack className="h-5 w-5" />
            </button>
            <span className="text-[13px] font-semibold text-primary">{t('Caption studio', '字幕工作台')}</span>
          </div>
          <div>
            <h1 className="text-[26px] font-extrabold leading-tight">{t('Captions only, as right as can be', '只做字幕，越准越好')}</h1>
            <p className="mt-1.5 text-[14px] leading-relaxed text-white/65">
              {t('Tell Glow how many people talk. The whole computer listens: no effects, no editing. About a third of the video’s length.', '告诉 Glow 有几个人在说话，它会把整台电脑都用来听，不做特效、不剪辑。大约要视频三分之一的时长。')}
            </p>
          </div>

          {stage === 'running' && run ? (
            <Progress zh={zh} run={run} ai={aiOn} />
          ) : (
            <>
              {file ? (
                <div className="flex items-center gap-3 rounded-2xl bg-white/[0.06] px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{file.name}</p>
                    <p className="text-[12px] text-white/55">{t('A video, or just its sound (mp3, wav, m4a)', '视频，或者只放音频（mp3 / wav / m4a）')}</p>
                  </div>
                  <button onClick={pick} className="h-9 shrink-0 rounded-xl border border-white/20 px-3 text-[13px]">
                    {t('Change', '换一个')}
                  </button>
                </div>
              ) : (
                <button onClick={pick} className="flex h-28 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-white/25 bg-white/[0.04] text-[15px] font-semibold active:scale-[0.99]">
                  <IconPlus className="h-6 w-6 text-primary" />
                  {t('Choose a video or audio file', '选一个视频或音频')}
                </button>
              )}
              {kept && file && (
                <button onClick={() => resume(kept)} className="flex items-center justify-between rounded-2xl border border-primary/50 bg-primary/10 px-4 py-3 text-left">
                  <span>
                    <span className="block text-[14px] font-semibold">{t('Carry on where you left off', '继续上次的审核')}</span>
                    <span className="block text-[12px] text-white/60">
                      {kept.lines.length} {t('lines', '句')} · {kept.lines.filter((l) => doubtsOf(l, kept.k).length).length} {t('still to check', '处还没看')}
                    </span>
                  </span>
                  <span className="text-[13px] font-semibold text-primary">{t('Open', '打开')}</span>
                </button>
              )}

              <fieldset>
                <legend className="mb-2.5 text-[15px] font-bold">{t('How many people talk?', '几个人在说话？')}</legend>
                <div className="flex flex-wrap gap-2.5">
                  {[1, 2, 3, 0].map((n) => (
                    <button key={n} aria-pressed={count === n} onClick={() => setCount(n)} className={`h-11 min-w-[72px] rounded-xl px-3 text-[15px] font-bold ${count === n ? 'bg-primary/15 ring-2 ring-primary' : 'ring-1 ring-white/15'}`}>
                      {n ? (zh ? `${n} 人` : `${n}`) : t('Auto', '自动')}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[12px] text-white/55">{t('Not sure? Pick Auto: Glow counts the voices, and you can change it after.', '不确定就选「自动」，Glow 会按声音自己数，之后也能改。')}</p>
              </fieldset>

              {count !== 1 && (
                <div>
                  <p className="mb-2.5 text-[15px] font-bold">{t('Their names (in front of each line in the file)', '他们叫什么？（导出时写在每句前面）')}</p>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {[0, 1, 2].slice(0, count || 3).map((i) => (
                      <label key={i} className="flex h-12 items-center gap-2.5 rounded-xl bg-white/[0.06] px-3.5">
                        <span className={`text-[13px] font-bold ${styleOf(i).text}`}>{LETTERS[i]}</span>
                        <input
                          value={names[i]}
                          onChange={(e) => setNames((ns) => ns.map((x, j) => (j === i ? e.target.value.slice(0, 24) : x)))}
                          placeholder={t(`Speaker ${LETTERS[i]}`, `说话人 ${LETTERS[i]}`)}
                          aria-label={t(`Name of speaker ${LETTERS[i]}`, `说话人 ${LETTERS[i]} 的名字`)}
                          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-white/35"
                        />
                      </label>
                    ))}
                  </div>
                  <p className="mt-2 text-[12px] text-white/55">{t('A is whoever talks first. You can swap them later.', 'A 是第一个开口的人，之后可以换。')}</p>
                </div>
              )}

              <label className="block">
                <span className="mb-2 block text-[15px] font-bold">{t('Words that come up (names, titles, foreign words)', '常用词（人名、节目名、外语词）')}</span>
                <input
                  value={vocab}
                  onChange={(e) => setVocab(e.target.value.slice(0, 400))}
                  placeholder={t('e.g. Waymo, California Disco', '比如：Waymo、加州迪斯科')}
                  className="h-11 w-full rounded-xl bg-white/[0.06] px-3.5 text-[14px] outline-none placeholder:text-white/35"
                />
                <span className="mt-1.5 block text-[12px] text-white/55">{t('The AI review spells these exactly so.', 'AI 初审会按这里的写法改。')}</span>
              </label>

              <button role="switch" aria-checked={aiOn} onClick={() => setAiOn((v) => !v)} className={`flex items-start gap-3.5 rounded-2xl px-4 py-3.5 text-left ring-1 ${aiOn ? 'bg-primary/10 ring-primary/60' : 'bg-white/[0.04] ring-white/10'}`}>
                <span className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition ${aiOn ? 'bg-primary' : 'bg-white/20'}`}>
                  <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-all ${aiOn ? 'left-[19px]' : 'left-[3px]'}`} />
                </span>
                <span>
                  <span className="block text-[15px] font-bold">{t('Let the AI check it first', '让 AI 先初审一遍')}</span>
                  <span className="block text-[13px] leading-relaxed text-white/70">
                    {t('It listens to the whole thing, fixes plain mistakes and marks what it isn’t sure of. Uses 2 Flux Tokens.', 'AI 听完整段，改掉明显的错字和同音字，把拿不准的地方标出来给你看。用 2 个 Flux Tokens。')}
                  </span>
                </span>
              </button>

              {error && <p className="rounded-xl bg-red-500/15 px-3.5 py-2.5 text-[13px] text-red-200">{error}</p>}
              {!isDesktop && !mock && (
                <p className="rounded-xl bg-[#ffd166]/10 px-3.5 py-2.5 text-[13px] text-[#ffe3a3]">
                  {t('The speech model runs on a computer: open Glow there to make captions. Captions you made are opened here too.', '语音模型要在电脑上跑：请在电脑上打开 Glow 来识别。识别好的字幕在手机上也能继续审。')}
                </p>
              )}
              <button
                onClick={() => void start()}
                disabled={!file || (!isDesktop && !mock)}
                className="mt-auto h-[52px] rounded-2xl bg-primary text-[16px] font-extrabold text-black transition active:scale-[0.99] disabled:opacity-40"
              >
                {t('Start listening', '开始识别')}
              </button>
            </>
          )}
        </div>
      </div>
    )

  // ======== Review ========
  const total = Math.max(dur, lines[lines.length - 1]?.end ?? 0, 1)
  const W = Math.min(40, total) // (seconds shown in the lanes)
  const from = Math.max(0, Math.min(total - W, time - W / 3))
  const steps = [t('Import', '导入'), t('Listen', '识别'), t('AI check', 'AI 初审'), t('Your check', '人工审核'), t('Export', '导出')]
  const stepAt = todo.length ? 3 : 4
  return (
    <div className="fg-app-viewport flex flex-col bg-[#0d1219] text-[#eef2f6]">
      {input}
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-white/[0.08] px-3 py-2.5 lg:px-6" style={{ paddingTop: 'max(0.6rem, env(safe-area-inset-top))' }}>
        <button onClick={onClose} aria-label={t('Back', '返回')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 active:scale-95">
          <IconBack className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 lg:flex-none">
          <p className="text-[15px] font-bold leading-tight">{t('Caption studio', '字幕工作台')}</p>
          <p className="truncate text-[11.5px] text-white/55">
            {file?.name} · {clock(total)}
          </p>
        </div>
        <nav aria-label={t('Steps', '步骤')} className="order-3 w-full lg:order-none lg:flex lg:w-auto lg:flex-1 lg:justify-center">
          <ol className="flex items-center justify-between gap-1 text-[12px] lg:justify-center lg:gap-2.5">
            {steps.map((s, i) => (
              <li key={s} aria-current={i === stepAt ? 'step' : undefined} className={`flex items-center gap-1.5 ${i === stepAt ? 'font-semibold text-white' : i < stepAt ? 'text-primary/90' : 'text-white/45'}`}>
                <span className={`flex h-[22px] w-[22px] items-center justify-center rounded-full text-[11px] font-bold ${i < stepAt ? 'bg-primary text-black' : i === stepAt ? 'bg-primary/20 ring-2 ring-primary' : 'ring-1 ring-white/25'}`}>
                  {i < stepAt ? <IconCheck className="h-3 w-3" /> : i + 1}
                </span>
                <span className={i === stepAt ? '' : 'hidden sm:inline'}>{s}</span>
                {i < steps.length - 1 && <span aria-hidden className="ml-1 hidden h-0.5 w-5 rounded bg-white/15 lg:block" />}
              </li>
            ))}
          </ol>
        </nav>
        <button onClick={() => setExportOpen(true)} className="h-10 shrink-0 rounded-full bg-primary px-4 text-[14px] font-bold text-black active:scale-95">
          {t('Export SRT', '导出 SRT')}
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* the picture (or the sound), and the speakers along one timeline */}
        <section aria-label={t('Player and timeline', '画面和时间轴')} className="flex shrink-0 flex-col gap-2.5 px-3 pt-3 lg:w-[56%] lg:px-6 lg:pt-4 lg:pb-3">
          <div className="relative overflow-hidden rounded-2xl bg-[#1d2733]">
            {url &&
              (isVideo ? (
                <video ref={mediaRef} src={url} playsInline onLoadedMetadata={(e) => {
                    const d = e.currentTarget.duration || 0
                    setDur((x) => Math.max(x, d))
                  }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onClick={toggle} className="mx-auto block max-h-[30vh] w-full object-contain lg:max-h-[52vh]" />
              ) : (
                <>
                  <audio ref={mediaRef as never} src={url} onLoadedMetadata={(e) => {
                    const d = e.currentTarget.duration || 0
                    setDur((x) => Math.max(x, d))
                  }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
                  <div className="flex h-[22vh] items-center justify-center gap-6 lg:h-[36vh]">
                    {Array.from({ length: k }, (_, s) => (
                      <span key={s} className={`flex h-20 w-20 items-center justify-center rounded-full text-[13px] font-semibold transition lg:h-28 lg:w-28 ${styleOf(s).chip} ${current?.who === s ? 'scale-110 ring-2 ring-white/70' : 'opacity-60'}`}>
                        {LETTERS[s]} · {nameOf(s)}
                      </span>
                    ))}
                  </div>
                </>
              ))}
            {current && (
              <p className="pointer-events-none absolute inset-x-3 bottom-3 text-center text-[17px] font-bold [text-shadow:0_2px_6px_rgba(0,0,0,.7)] lg:text-[22px]">
                {k > 1 && <span className={styleOf(current.who).text}>{nameOf(current.who)}{zh ? '：' : ': '}</span>}
                {current.text}
              </p>
            )}
            <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[12px] tabular-nums">{clock(time)}</span>
            <button onClick={toggle} aria-label={playing ? t('Pause', '暂停') : t('Play', '播放')} className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/55">
              {playing ? <IconPause className="h-5 w-5" /> : <IconPlay className="h-5 w-5" />}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11.5px] text-white/55">
            <span>{k > 1 ? t('One timeline, a lane per speaker: talk at once, and both lanes have it', '同一时间轴，每人一条轨，同时说话时两条都有') : t('One speaker', '一位说话人')}</span>
            <span className="flex items-center gap-1.5">
              {t('Speakers', '人数')}
              {[1, 2, 3].map((n) => (
                <button key={n} aria-pressed={k === n} onClick={() => changeCount(n)} className={`h-7 w-8 rounded-lg text-[12px] font-bold ${k === n ? 'bg-primary text-[#06131c]' : 'bg-white/10 text-white/80'}`}>
                  {n}
                </button>
              ))}
            </span>
          </div>

          <div className="relative select-none rounded-xl bg-[#121a23] py-2">
            {/* the whole file, with what's still to check */}
            <button
              aria-label={t('Jump in the file', '跳到文件某处')}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                seek(((e.clientX - r.left) / r.width) * total)
              }}
              className="relative mx-3 mb-2 block h-3 w-[calc(100%-1.5rem)] rounded-full bg-white/[0.06]"
            >
              <span className="absolute inset-y-0 rounded-full bg-white/15" style={{ left: `${(from / total) * 100}%`, width: `${(W / total) * 100}%` }} />
              {todo.map((l) => (
                <span key={l.id} className="absolute top-0 h-3 w-[3px] rounded bg-[#ffd166]" style={{ left: `${(l.start / total) * 100}%` }} />
              ))}
            </button>
            {Array.from({ length: k }, (_, s) => (
              <div key={s} className="flex h-9 items-center gap-2 pl-3">
                <span className={`w-16 shrink-0 truncate text-[12px] font-bold ${styleOf(s).text}`}>
                  {LETTERS[s]} {nameOf(s)}
                </span>
                <div className="relative mr-3 h-7 flex-1 overflow-hidden">
                  {lines
                    .filter((l) => l.who === s && l.end > from && l.start < from + W)
                    .map((l) => {
                      const doubt = doubts.get(l.id)!.length > 0
                      return (
                        <button
                          key={l.id}
                          title={`${clock(l.start)} ${l.text}`}
                          onClick={() => select(l, true)}
                          className={`absolute inset-y-0 flex items-center justify-center overflow-hidden rounded-md text-[11px] font-black ${styleOf(s).bar} ${sel === l.id ? 'ring-2 ring-white' : doubt ? 'ring-2 ring-[#ffd166] text-[#ffd166]' : ''} hover:brightness-125`}
                          style={{ left: `${((l.start - from) / W) * 100}%`, width: `${Math.max(0.6, ((l.end - l.start) / W) * 100)}%` }}
                        >
                          {doubt ? '?' : ''}
                        </button>
                      )
                    })}
                </div>
              </div>
            ))}
            {lines.some((l) => l.who < 0) && (
              <div className="flex h-9 items-center gap-2 pl-3">
                <span className="w-16 shrink-0 text-[12px] font-bold text-white/60">{t('? Unknown', '? 不确定')}</span>
                <div className="relative mr-3 h-7 flex-1 overflow-hidden">
                  {lines
                    .filter((l) => l.who < 0 && l.end > from && l.start < from + W)
                    .map((l) => (
                      <button key={l.id} onClick={() => select(l, true)} className={`absolute inset-y-0 rounded-md bg-white/25 ring-2 ${sel === l.id ? 'ring-white' : 'ring-[#ffd166]'}`} style={{ left: `${((l.start - from) / W) * 100}%`, width: `${Math.max(0.6, ((l.end - l.start) / W) * 100)}%` }} />
                    ))}
                </div>
              </div>
            )}
            <span aria-hidden className="pointer-events-none absolute bottom-0 top-7 w-0.5 bg-white" style={{ left: `calc(5.5rem + (100% - 6.25rem) * ${(time - from) / W})` }} />
          </div>

          {isDesktop && (
            <div className="hidden flex-wrap gap-2 text-[11.5px] text-white/70 lg:flex">
              {[t('↑↓ line', '↑↓ 上下一条'), k > 1 ? t('A / B / C speaker', 'A / B / C 改说话人') : '', t('Enter confirm', 'Enter 确认'), t('Space play the line', '空格 播放这句'), t('← → 5 s', '← → 快退快进 5 秒')]
                .filter(Boolean)
                .map((s) => (
                  <span key={s} className="rounded-lg bg-white/[0.06] px-2.5 py-1.5">
                    {s}
                  </span>
                ))}
            </div>
          )}
        </section>

        {/* what's said, line by line, and what to look at */}
        <section aria-label={t('Lines to check', '审核列表')} className="flex min-h-0 flex-1 flex-col border-white/[0.08] lg:border-l">
          <div className="px-3 pb-2 pt-3 lg:px-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h1 className="text-[17px] font-bold">
                {todo.length
                  ? reviewed
                    ? t(`AI check done: ${todo.length} for you to look at`, `AI 初审完了，还有 ${todo.length} 处要你看一眼`)
                    : t(`${todo.length} for you to look at`, `有 ${todo.length} 处要你看一眼`)
                  : t('All checked. Ready to export.', '全部看完了，可以导出了。')}
              </h1>
              <span className="text-[12px] text-white/55">
                {t('Checked', '已确认')} {lines.length - todo.length} / {lines.length}
              </span>
            </div>
            {(aiError || aiBusy || (!reviewed && heard)) && (
              <div className="mt-2 flex items-center gap-2.5 rounded-xl bg-white/[0.05] px-3 py-2 text-[12.5px]">
                {aiBusy ? (
                  <>
                    <IconSpinner className="h-4 w-4 animate-spin text-primary" />
                    {t('The AI is listening…', 'AI 正在听…')}
                  </>
                ) : (
                  <>
                    <span className="flex-1 text-white/75">{aiError ? `${t('The AI check didn’t run:', 'AI 初审没跑成：')} ${aiError}` : t('Not checked by the AI yet.', '还没让 AI 初审。')}</span>
                    {heard && (
                      <button onClick={() => void review(lines, k)} className="flex h-8 items-center gap-1 rounded-lg bg-primary/15 px-2.5 font-semibold text-primary">
                        <IconSparkle className="h-3.5 w-3.5" />
                        {aiError ? t('Try again', '重试') : t('AI check (2 tokens)', 'AI 初审（2 tokens）')}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
            <div role="tablist" aria-label={t('Show', '筛选')} className="mt-2.5 flex gap-2 overflow-x-auto">
              {(
                [
                  ['todo', t('To check', '待审核')],
                  ...(k > 1 ? [['who', t('Speaker unsure', '说话人存疑')]] : []),
                  ['words', t('Words unsure', '内容存疑')],
                  ['all', t('All', '全部')],
                ] as [Filter, string][]
              ).map(([f, label]) => (
                <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className={`h-[34px] shrink-0 rounded-full px-3 text-[13px] ${filter === f ? 'bg-primary/15 font-bold ring-2 ring-primary' : 'ring-1 ring-white/15'}`}>
                  {label} {counts[f]}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-6 lg:px-5">
            {!shown.length && (
              <p className="py-10 text-center text-[14px] text-white/55">
                {filter === 'all' ? '' : t('Nothing here. Every line is checked.', '这里没有了，都看过了。')}
              </p>
            )}
            {shown.map((l) => (
              <Row
                key={l.id}
                zh={zh}
                l={l}
                k={k}
                doubts={doubts.get(l.id)!}
                selected={sel === l.id}
                nameOf={nameOf}
                onSelect={() => select(l)}
                onPlay={() => select(l, true)}
                onText={(text) => update(l.id, (x) => ({ ...x, text, conf: 1 }))}
                onWho={(w) => setWho(l.id, w)}
                onConfirm={() => confirm(l.id)}
                onAccept={() => acceptAi(l)}
                onReject={() => rejectAi(l.id)}
                onUndo={() => undoAi(l.id)}
                onRemove={() => remove(l.id)}
                onOver={() => addOver(l)}
              />
            ))}
          </div>
        </section>
      </div>

      {exportOpen && file && (
        <ExportSheet
          zh={zh}
          file={file}
          lines={lines}
          k={k}
          names={Array.from({ length: k }, (_, i) => nameOf(i))}
          left={todo.length}
          canEdit={isVideo}
          onClose={() => setExportOpen(false)}
          onEdit={() => onEdit(file, toChunks(lines, k))}
        />
      )}
    </div>
  )
}

/** Where listening has got to. */
function Progress({ zh, run, ai }: { zh: boolean; run: Run; ai: boolean }) {
  const order: Run['at'][] = ['audio', 'model', 'listen', 'voices', ...(ai ? (['ai'] as const) : [])]
  const label: Record<Run['at'], string> = {
    audio: zh ? '读取声音' : 'Reading the sound',
    model: zh ? '下载语音模型（只有第一次，约 240 MB）' : 'Getting the speech model (first time only, ~240 MB)',
    listen: zh ? '听写' : 'Writing down what’s said',
    voices: zh ? '认声音，分说话人' : 'Telling the voices apart',
    ai: zh ? 'AI 初审：听整段，改错字、标存疑' : 'AI check: listening, fixing, marking',
  }
  const at = order.indexOf(run.at)
  return (
    <div className="space-y-3 rounded-2xl bg-white/[0.05] p-4" role="status">
      {order.map((s, i) => (
        <div key={s} className={`flex items-center gap-3 text-[14px] ${i > at ? 'text-white/40' : ''}`}>
          <span className="flex h-6 w-6 items-center justify-center">
            {i < at ? <IconCheck className="h-4 w-4 text-primary" /> : i === at ? <IconSpinner className="h-4 w-4 animate-spin text-primary" /> : <span className="h-2 w-2 rounded-full bg-white/25" />}
          </span>
          <span className="flex-1">{label[s]}</span>
          {i === at && run.progress !== undefined && <span className="tabular-nums text-white/60">{Math.round(run.progress)}%</span>}
        </div>
      ))}
      <p className="pt-1 text-[12px] text-white/50">{zh ? '请保持这个页面打开。' : 'Keep this page open.'}</p>
    </div>
  )
}

/** One line in the list: its time (plays it), speaker, words, and what to look at. */
function Row(p: {
  zh: boolean
  l: StudioLine
  k: number
  doubts: ('who' | 'words' | 'ai')[]
  selected: boolean
  nameOf: (who: number) => string
  onSelect: () => void
  onPlay: () => void
  onText: (text: string) => void
  onWho: (who: number) => void
  onConfirm: () => void
  onAccept: () => void
  onReject: () => void
  onUndo: () => void
  onRemove: () => void
  onOver: () => void
}) {
  const { zh, l, k } = p
  const t = (en: string, cn: string) => (zh ? cn : en)
  const doubt = p.doubts.length > 0
  const note = (tag: string, why: ReactNode, actions: ReactNode) => (
    <div className="flex flex-wrap items-center gap-2 pl-0 sm:pl-[64px]">
      <span className="rounded-md bg-[#ffd166] px-2 py-0.5 text-[11.5px] font-bold text-[#2a1d00]">{tag}</span>
      <span className="min-w-[180px] flex-1 text-[12.5px] text-white/80">{why}</span>
      {actions}
    </div>
  )
  const btn = (label: string, onClick: () => void, main = false) => (
    <button onClick={onClick} className={`h-8 rounded-lg px-2.5 text-[12.5px] ${main ? 'bg-primary font-bold text-black' : 'border border-white/20'}`}>
      {label}
    </button>
  )
  return (
    <article
      id={`studio-row-${l.id}`}
      onClick={p.onSelect}
      className={`flex flex-col gap-2 rounded-2xl px-3 py-2.5 transition ${p.selected ? 'bg-white/[0.09] ring-2 ring-primary/70' : doubt ? 'bg-[#ffd166]/[0.06] ring-1 ring-[#ffd166]/40' : 'bg-white/[0.035]'}`}
    >
      <div className="flex items-center gap-2">
        <button onClick={(e) => (e.stopPropagation(), p.onPlay())} aria-label={t('Play this line', '播放这句')} className="flex h-8 w-14 shrink-0 items-center gap-1 rounded-lg text-[11.5px] tabular-nums text-white/60 hover:bg-white/10">
          <IconPlay className="h-3 w-3" />
          {clock(l.start)}
        </button>
        {k > 1 && (
          <select
            value={l.who}
            onChange={(e) => p.onWho(Number(e.target.value))}
            onClick={(e) => e.stopPropagation()}
            aria-label={t('Who says it', '谁说的')}
            className={`h-8 max-w-[110px] shrink-0 cursor-pointer appearance-none truncate rounded-full px-2.5 text-[12px] font-bold outline-none ${styleOf(l.who).chip}`}
          >
            {l.who < 0 && <option value={-1}>?</option>}
            {Array.from({ length: k }, (_, s) => (
              <option key={s} value={s}>
                {LETTERS[s]} {p.nameOf(s)}
              </option>
            ))}
          </select>
        )}
        <input
          id={`studio-text-${l.id}`}
          value={l.text}
          onChange={(e) => p.onText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur()
              p.onConfirm()
            }
          }}
          aria-label={t('What’s said', '这句说的是')}
          placeholder={l.overlap ? t('What they said over it', '同时说的内容') : ''}
          className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-1 text-[15px] outline-none focus:bg-white/[0.07]"
        />
        {l.done && !doubt && <span className="shrink-0 text-[12px] text-[#5fe0c8]">{t('Checked', '已确认')}</span>}
      </div>
      {p.selected && (
        <div className="flex flex-wrap items-center gap-1.5 pl-0 sm:pl-[64px]">
          {k > 1 && (
            <button onClick={p.onOver} className="flex h-8 items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 text-[12px] text-white/80">
              <IconPlus className="h-3.5 w-3.5" />
              {t('Someone talked over this', '有人同时在说')}
            </button>
          )}
          <button onClick={p.onRemove} className="flex h-8 items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 text-[12px] text-white/80">
            <IconTrash className="h-3.5 w-3.5" />
            {t('Delete line', '删掉这句')}
          </button>
          {doubt && <span className="ml-auto">{btn(t('Confirm', '确认'), p.onConfirm, true)}</span>}
        </div>
      )}
      {p.doubts.includes('ai') && l.ai &&
        note(
          t('AI suggests', 'AI 建议'),
          l.ai.why || t('This may be misheard.', '这里可能听错了。'),
          <>
            {btn(
              l.ai.text !== undefined ? t(`Change to “${l.ai.text}”`, `改成「${l.ai.text.length > 14 ? l.ai.text.slice(0, 14) + '…' : l.ai.text}」`) : t(`It’s ${p.nameOf(l.ai.who!)}`, `是 ${p.nameOf(l.ai.who!)}`),
              p.onAccept,
              true,
            )}
            {btn(t('Keep as is', '保持原文'), p.onReject)}
          </>,
        )}
      {p.doubts.includes('who') &&
        note(
          t('Speaker unsure', '说话人存疑'),
          l.who < 0 ? t('Too short to tell by the voice.', '太短了，听不出是谁。') : t(`Sounds a lot like more than one person. Press ${LETTERS.slice(0, k).join(' / ')}.`, `声音和不止一个人都像。按 ${LETTERS.slice(0, k).join(' / ')} 选。`),
          <>{Array.from({ length: k }, (_, s) => <span key={s}>{btn(t(`It’s ${p.nameOf(s)}`, `是 ${p.nameOf(s)}`), () => p.onWho(s), s === l.who)}</span>)}</>,
        )}
      {p.doubts.includes('words') &&
        note(
          t('Words unsure', '内容存疑'),
          l.weak ? t(`“${l.weak}” wasn’t heard clearly. Play it and fix the words if needed.`, `「${l.weak}」这里没听清，播一下，有错就直接改字。`) : t('Not heard clearly.', '这句没听清。'),
          btn(t('It’s right', '没问题'), p.onConfirm),
        )}
      {l.was && (
        <p className="pl-0 text-[11.5px] text-white/50 sm:pl-[64px]">
          {t('Fixed by the AI. Was:', 'AI 改过，原文：')} 「{l.was}」{' '}
          <button onClick={p.onUndo} className="font-semibold text-primary underline-offset-2 hover:underline">
            {t('Undo', '撤回')}
          </button>
        </p>
      )}
    </article>
  )
}

/** The SRT file: speaker names in front or not, or a file per speaker; line length, a time shift. */
function ExportSheet(p: { zh: boolean; file: File; lines: StudioLine[]; k: number; names: string[]; left: number; canEdit: boolean; onClose: () => void; onEdit: () => void }) {
  const { zh } = p
  const t = (en: string, cn: string) => (zh ? cn : en)
  const [mode, setMode] = useState<'names' | 'plain' | 'each'>(p.k > 1 ? 'names' : 'plain')
  const [maxChars, setMaxChars] = useState(16)
  const [offset, setOffset] = useState(0)
  const [dropFillers, setDropFillers] = useState(true)
  const base = p.file.name.replace(/\.[^.]+$/, '')
  const opts = { names: p.names, withNames: mode === 'names', maxChars, offset, dropFillers }
  const preview = toSrt(p.lines, opts).split('\n\n').slice(0, 3).join('\n\n')
  const save = (name: string, text: string) => {
    // (with a BOM: some Windows editors read it as UTF-8 only so)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'application/x-subrip' }))
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  const download = () => {
    if (mode !== 'each') save(`${base}.srt`, toSrt(p.lines, opts))
    else p.names.forEach((n, s) => setTimeout(() => save(`${base}-${n.replace(/[\\/:*?"<>|]/g, '')}.srt`, toSrt(p.lines, { ...opts, withNames: false, only: s })), s * 400))
  }
  const modes: ['names' | 'plain' | 'each', string, string][] = [
    ['names', t('Names in front', '名字写在前面'), `${p.names[0]}${zh ? '：' : ': '}…`],
    ['plain', t('No names', '不写名字'), t('Just the words', '只有字')],
    ['each', t('A file per speaker', '每人一个文件'), p.names.map((n) => `${n}.srt`).join(' / ')],
  ]
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center" onClick={p.onClose}>
      <div role="dialog" aria-modal="true" aria-label={t('Export captions', '导出字幕文件')} onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-[640px] overflow-y-auto rounded-t-3xl bg-[#121a23] px-5 pb-6 pt-5 sm:rounded-3xl sm:px-8" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[22px] font-extrabold">{t('Export captions', '导出字幕文件')}</h2>
            <p className="text-[13px] text-white/60">{t('SRT goes straight into 剪映 (CapCut), Premiere, Final Cut and Resolve.', 'SRT 能直接拖进剪映、Premiere、Final Cut、达芬奇。')}</p>
          </div>
          <button onClick={p.onClose} aria-label={t('Close', '关闭')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-lg">
            ×
          </button>
        </div>
        {p.k > 1 && (
          <fieldset className="mt-5">
            <legend className="mb-2 text-[14px] font-bold">{t('Speakers', '说话人怎么放')}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {modes.map(([m, label, sub]) => (
                <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`flex min-h-[64px] flex-col items-start justify-center rounded-xl px-3.5 text-left ${mode === m ? 'bg-primary/15 ring-2 ring-primary' : 'ring-1 ring-white/15'}`}>
                  <span className="text-[14px] font-bold">{label}</span>
                  <span className="truncate text-[12px] text-white/55">{sub}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
          <label className="flex h-12 items-center justify-between gap-2 rounded-xl bg-white/[0.06] px-3.5 text-[14px]">
            {t('Line up to', '每行最多')}
            <select value={maxChars} onChange={(e) => setMaxChars(Number(e.target.value))} className="bg-transparent font-bold outline-none">
              {[10, 12, 14, 16, 18, 20, 24, 32, 42].map((n) => (
                <option key={n} value={n} className="bg-[#121a23]">
                  {n} {t('chars', '字')}
                </option>
              ))}
            </select>
          </label>
          <label className="flex h-12 items-center justify-between gap-2 rounded-xl bg-white/[0.06] px-3.5 text-[14px]">
            {t('Shift (s)', '偏移（秒）')}
            <input type="number" step={0.1} value={offset} onChange={(e) => setOffset(Number(e.target.value) || 0)} className="w-16 bg-transparent text-right font-bold outline-none" />
          </label>
          <button role="switch" aria-checked={dropFillers} onClick={() => setDropFillers((v) => !v)} className="flex h-12 items-center justify-between gap-2 rounded-xl bg-white/[0.06] px-3.5 text-left text-[14px]">
            {t('Drop um / uh', '去掉嗯、啊')}
            <span className={`relative h-6 w-10 shrink-0 rounded-full ${dropFillers ? 'bg-primary' : 'bg-white/20'}`}>
              <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-all ${dropFillers ? 'left-[19px]' : 'left-[3px]'}`} />
            </span>
          </button>
        </div>
        <p className="mb-1.5 mt-4 text-[12px] text-white/55">
          {t('Preview', '预览')} {mode === 'each' ? `${base}-${p.names[0]}.srt` : `${base}.srt`}
        </p>
        <pre className="max-h-44 overflow-hidden whitespace-pre-wrap rounded-xl bg-black/30 px-4 py-3 font-mono text-[12.5px] leading-relaxed text-white/80">{mode === 'each' ? toSrt(p.lines, { ...opts, withNames: false, only: 0 }).split('\n\n').slice(0, 3).join('\n\n') : preview}</pre>
        {p.left > 0 && <p className="mt-3 rounded-xl bg-[#ffd166]/10 px-3.5 py-2.5 text-[13px] text-[#ffe3a3]">{t(`${p.left} lines aren’t checked yet. You can export now: they go in as they are.`, `还有 ${p.left} 处没审核。可以先导出，存疑的句子照常写进去。`)}</p>}
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          {p.canEdit && (
            <button onClick={p.onEdit} className="h-[52px] flex-1 rounded-2xl border border-white/20 text-[15px] font-bold">
              {t('Put them in the video and keep editing', '放回视频里继续剪')}
            </button>
          )}
          <button onClick={download} className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-primary text-[16px] font-extrabold text-black">
            <IconDownload className="h-5 w-5" />
            {t('Download SRT', '下载 SRT')}
          </button>
        </div>
      </div>
    </div>
  )
}
