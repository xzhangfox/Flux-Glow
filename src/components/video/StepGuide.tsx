import type { ReactNode } from 'react'
import { IconCheck } from '../icons'
import { HOST_LABEL, HOST_LABEL_ZH, type Host } from '../../lib/show/avatars'

// The way from a raw clip to the finished video, as five steps along the
// top: what's done gets a tick, the step you're on says in one line what it
// does and offers the one button it needs. Any step can be opened again.

export const STEPS = [
  { en: 'Import', zh: '导入' },
  { en: 'Captions', zh: '字幕' },
  { en: 'AI edit', zh: 'AI 剪辑' },
  { en: 'Polish', zh: '精修' },
  { en: 'Export', zh: '导出' },
] as const

export interface StepAction {
  label: string
  onClick: () => void
  disabled?: boolean
}

export function StepGuide({ zh, step, done, onStep, hint, action, skip, children }: { zh: boolean; step: number; done: boolean[]; onStep: (i: number) => void; hint: string; action?: StepAction; skip?: () => void; children?: ReactNode }) {
  return (
    <div className="mx-3 sm:mx-auto sm:max-w-lg rounded-2xl bg-black/55 backdrop-blur-md border border-white/10 px-2 pt-2 pb-2.5">
      <nav aria-label={zh ? '剪辑步骤' : 'Editing steps'}>
        <ol className="flex items-start">
          {STEPS.map((s, i) => (
            <li key={s.en} className="flex-1 flex items-start">
              <button
                data-keep-panel
                aria-current={i === step ? 'step' : undefined}
                onClick={() => onStep(i)}
                className={`flex-1 min-h-11 flex flex-col items-center gap-1 text-[10.5px] leading-none ${i === step ? 'text-white font-semibold' : done[i] ? 'text-primary/90' : 'text-white/50'}`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold transition ${
                    done[i] && i !== step ? 'bg-primary text-black' : i === step ? 'ring-2 ring-primary bg-primary/20 text-white' : 'ring-1 ring-white/25'
                  }`}
                >
                  {done[i] && i !== step ? <IconCheck className="w-3.5 h-3.5" /> : i + 1}
                </span>
                {zh ? s.zh : s.en}
              </button>
              {i < STEPS.length - 1 && <span aria-hidden className={`mt-3 w-2.5 h-0.5 rounded-full flex-shrink-0 ${done[i] ? 'bg-primary' : 'bg-white/15'}`} />}
            </li>
          ))}
        </ol>
      </nav>
      <div className="mt-1.5 flex items-center gap-2 px-1">
        <p className="flex-1 text-[11.5px] leading-snug text-white/80" aria-live="polite">
          {hint}
        </p>
        {skip && (
          <button data-keep-panel onClick={skip} className="h-9 px-2.5 rounded-full text-white/60 text-[12px] font-semibold flex-shrink-0">
            {zh ? '跳过' : 'Skip'}
          </button>
        )}
        {action && (
          <button data-keep-panel onClick={action.onClick} disabled={action.disabled} className="h-9 px-3.5 rounded-full bg-primary text-black text-[12px] font-semibold flex-shrink-0 disabled:opacity-40 active:scale-95 transition">
            {action.label}
          </button>
        )}
      </div>
      {children}
    </div>
  )
}

export interface SetupPerson {
  id: number
  thumb: string
  color: string
  host: Host | null
  off: boolean
}

/** Step 1: what kind of video (a fixed-camera show needs a head on every
 *  host, 1–3 of them), and a head for each. */
export function SetupPanel({ zh, fixedCam, onMode, people, hosts, onHosts, onHead }: { zh: boolean; fixedCam: boolean; onMode: (fixed: boolean) => void; people: SetupPerson[]; hosts: number; onHosts: (n: number) => void; onHead: (id: number) => void }) {
  const option = (fixed: boolean, title: string, detail: string) => (
    <button
      aria-pressed={fixedCam === fixed}
      onClick={() => fixedCam !== fixed && onMode(fixed)}
      className={`w-full text-left rounded-2xl px-3 py-2.5 flex gap-2.5 items-start transition ${fixedCam === fixed ? 'ring-2 ring-primary bg-primary/10' : 'ring-1 ring-white/15'}`}
    >
      <span className={`mt-0.5 w-4 h-4 rounded-full flex-shrink-0 ${fixedCam === fixed ? 'border-[5px] border-primary' : 'border-2 border-white/30'}`} />
      <span>
        <span className="block text-white text-[13px] font-semibold">{title}</span>
        <span className="block text-white/55 text-[11px] leading-snug mt-0.5">{detail}</span>
      </span>
    </button>
  )
  const shown = people.filter((p) => !p.off)
  return (
    <div className="pb-2">
      <p className="text-white text-[13px] font-semibold mb-2">{zh ? '拍摄方式' : 'What kind of video'}</p>
      <div className="flex flex-col gap-2">
        {option(true, zh ? '固定机位节目（推荐）' : 'Fixed-camera show (recommended)', zh ? '机位不动的播客、对谈。每位主持人都要戴兽头，AI 剪辑靠兽头认人、抓笑点、配表情。' : 'Podcasts and talk shows from a still camera. Every host wears an animal head: the AI edit knows them by it.')}
        {option(false, zh ? '普通视频' : 'Regular video', zh ? '机位会动的 vlog、随手拍。兽头可戴可不戴，不能用 AI 剪辑。' : 'Vlogs, a moving camera. Heads are optional; no AI edit.')}
      </div>
      {fixedCam && (
        <>
          <div className="flex items-baseline justify-between mt-3.5 mb-2">
            <p className="text-white text-[13px] font-semibold">{zh ? '几位主持人' : 'How many hosts'}</p>
            <span className="text-[11px] text-primary">{zh ? `认出 ${people.length} 人` : `${people.length} found`}</span>
          </div>
          <div role="group" aria-label={zh ? '主持人数' : 'Hosts'} className="flex gap-2">
            {[1, 2, 3].map((n) => (
              <button key={n} aria-pressed={hosts === n} disabled={n > people.length} onClick={() => onHosts(n)} className={`flex-1 h-11 rounded-xl text-[13px] font-semibold transition disabled:opacity-30 ${hosts === n ? 'ring-2 ring-primary bg-primary/10 text-white' : 'ring-1 ring-white/15 text-white/80'}`}>
                {zh ? `${n} 人` : n}
              </button>
            ))}
          </div>
          <p className="text-white/45 text-[11px] mt-1.5">{zh ? '最多 3 人。出镜最多的几位当主持人，其他人保持原样、不戴头套。' : 'Up to 3. Whoever is on screen most hosts; anyone else is left as is, no head.'}</p>
        </>
      )}
      {shown.length > 0 && (
        <>
          <p className="text-white text-[13px] font-semibold mt-3.5 mb-2">{zh ? '给每人戴兽头' : 'A head for each'}</p>
          <div className="flex flex-col gap-1.5">
            {shown.map((p) => (
              <div key={p.id} className="flex items-center gap-2.5">
                <img src={p.thumb} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0" style={{ boxShadow: `0 0 0 1.5px ${p.color}` }} draggable={false} />
                <span className="flex-1 text-white/85 text-[12.5px]">{zh ? `${p.id} 号` : `Person ${p.id}`}</span>
                <button onClick={() => onHead(p.id)} className={`h-10 px-3 rounded-xl text-[12.5px] font-semibold ${p.host ? 'ring-1 ring-primary text-primary' : fixedCam ? 'bg-primary text-black' : 'ring-1 ring-white/20 text-white/80'}`}>
                  {p.host ? `${(zh ? HOST_LABEL_ZH : HOST_LABEL)[p.host]} ›` : zh ? '选兽头' : 'Pick a head'}
                </button>
              </div>
            ))}
          </div>
          <p className="text-white/45 text-[11px] mt-2">{zh ? '选好兽头后，表情贴纸、转场和反应都会换成这个兽头的版本。' : 'Reaction stickers, transitions and bubbles follow the heads you pick.'}</p>
        </>
      )}
    </div>
  )
}

/** What the AI edit is doing, item by item (the Gemini item only when it
 *  listens), and how far along it is. */
export interface AutoRun {
  /** The item it's on (index into AUTO_ITEMS). */
  at: number
  /** What each finished item found. */
  notes: Record<number, string>
  gemini: boolean
  /** How far into the captions (0–1), while it's on them. */
  captions: number
}

const AUTO_ITEMS = [
  { en: 'Listen and write captions', zh: '听整集、写字幕', w: 0.45 },
  { en: 'Find the moments', zh: '找笑点和反应', w: 0.05 },
  { en: 'Gemini reads the whole episode', zh: 'Gemini 通读整集', w: 0.25 },
  { en: 'Pick the best, cut pauses', zh: '挑最好的、剪掉停顿', w: 0.05 },
  { en: 'Add reactions, sounds, transitions', zh: '配反应、音效和转场', w: 0.2 },
]

export function autoPercent(r: AutoRun): number {
  const items = AUTO_ITEMS.map((x, i) => (i === 2 && !r.gemini ? 0 : x.w))
  const all = items.reduce((a, b) => a + b, 0)
  const before = items.slice(0, r.at).reduce((a, b) => a + b, 0)
  return Math.round((100 * (before + (r.at === 0 ? items[0] * r.captions : 0))) / all)
}

export function AutoProgress({ zh, run }: { zh: boolean; run: AutoRun }) {
  const pct = autoPercent(run)
  return (
    <div className="mt-2 px-1">
      <ul className="flex flex-col gap-1.5">
        {AUTO_ITEMS.map((x, i) =>
          i === 2 && !run.gemini ? null : (
            <li key={x.en} className="flex items-center gap-2 text-[11.5px]">
              {i < run.at ? (
                <span className="w-4 h-4 rounded-full bg-primary text-black flex items-center justify-center flex-shrink-0">
                  <IconCheck className="w-2.5 h-2.5" />
                </span>
              ) : i === run.at ? (
                <span className="w-4 h-4 rounded-full border-2 border-primary border-r-transparent animate-spin flex-shrink-0 motion-reduce:animate-none" />
              ) : (
                <span className="w-4 h-4 rounded-full border border-white/25 flex-shrink-0" />
              )}
              <span className={`flex-1 ${i === run.at ? 'text-white font-semibold' : i < run.at ? 'text-white/75' : 'text-white/45'}`}>{zh ? x.zh : x.en}</span>
              {run.notes[i] && <span className="text-white/55 tabular-nums">{run.notes[i]}</span>}
            </li>
          ),
        )}
      </ul>
      <div role="progressbar" aria-label={zh ? 'AI 剪辑进度' : 'AI edit progress'} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div className="h-full bg-primary transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-[10.5px] text-white/50 tabular-nums">{pct}% · {zh ? '做完会自动进入精修，请保持页面打开' : "Keep this page open; it moves on to Polish when it's done"}</p>
    </div>
  )
}

/** A first-time tip under the step bar (one per step, once). */
export function Tip({ zh, text, onDone }: { zh: boolean; text: string; onDone: () => void }) {
  return (
    <div role="note" className="relative mx-5 sm:mx-auto sm:max-w-md mt-2 rounded-xl bg-[#ffd166] text-[#2a1d00] px-3 py-2.5 text-[12px] leading-snug shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
      <span aria-hidden className="absolute -top-1.5 right-10 w-3 h-3 rotate-45 bg-[#ffd166]" />
      <span className="block">{text}</span>
      <span className="flex justify-end mt-1">
        <button data-keep-panel onClick={onDone} className="min-h-8 px-2 font-semibold">
          {zh ? '知道了' : 'Got it'}
        </button>
      </span>
    </div>
  )
}

/** The guide folded away: the step you're on, to open it again. */
export function StepPill({ zh, step, onOpen }: { zh: boolean; step: number; onOpen: () => void }) {
  return (
    <button data-keep-panel onClick={onOpen} className="mx-auto flex items-center gap-1.5 h-8 px-3 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-[11.5px] text-white/85">
      <span className="w-4 h-4 rounded-full ring-2 ring-primary text-[9.5px] font-semibold flex items-center justify-center">{step + 1}</span>
      {zh ? `第 ${step + 1}/5 步 · ${STEPS[step].zh}` : `Step ${step + 1}/5 · ${STEPS[step].en}`}
      <span className="text-primary font-semibold">{zh ? '展开' : 'Show'}</span>
    </button>
  )
}
