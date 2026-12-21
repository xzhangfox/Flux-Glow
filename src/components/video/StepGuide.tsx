import { IconCheck } from '../icons'
import { HOST_LABEL, type Host } from '../../lib/show/avatars'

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

export function StepGuide({ zh, step, done, onStep, hint, action, skip }: { zh: boolean; step: number; done: boolean[]; onStep: (i: number) => void; hint: string; action?: StepAction; skip?: () => void }) {
  return (
    <div className="mx-3 rounded-2xl bg-black/55 backdrop-blur-md border border-white/10 px-2 pt-2 pb-2.5">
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
                  {p.host ? `${HOST_LABEL[p.host]} ›` : zh ? '选兽头' : 'Pick a head'}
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
