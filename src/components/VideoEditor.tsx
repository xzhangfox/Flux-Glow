import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode, type RefObject, type SVGProps } from 'react'
import { DEFAULT_PARAMS, faceFocus, processFaces, type EditParams, type FaceEdit, type NumericParam } from '../lib/pipeline'
import { analyzeVideo, preloadVideoModels, type PersonInfo, type VideoAnalysis } from '../lib/video/analyze'
import { canExportVideo, exportVideo, fpsChoices, planExport, probeSource, sizeChoices, type BitrateTier, type ExportResult, type SourceInfo } from '../lib/video/export'
import { FaceFinder, LiveSmoother, type Found } from '../lib/video/follow'
import { boxOf, unpack } from '../lib/video/faces'
import { freeSpace, removeTemp, sweepTemp } from '../lib/video/disk'
import { ensureSeekable } from '../lib/video/source'
import { holdScreenOn } from '../lib/wakeLock'
import { ART_LOOP, KEY_SNAP, NEW_LEN, withKey, drawOverlays, followFrom, loadOverlays, newOverlayId, overlayImage, placeAt, poseAt, saveOverlay, type FaceAt, type Overlay, type OverlaySource } from '../lib/video/overlays'
import { loadDraft, saveDraft, sigOf, type DraftEdits } from '../lib/video/draft'
import { stripFrames } from '../lib/video/strip'
import { useHistory } from '../lib/history'
import { hitSticker } from '../lib/stickers'
import Timeline, { type TimelineHandle } from './video/Timeline'
import OverlayPanel from './video/OverlayPanel'
import DanmakuPanel, { type DanmakuStyle } from './video/DanmakuPanel'
import { OriginalSoundPanel, SoundClipPanel, SoundLibraryPanel } from './video/SoundPanels'
import { cutAt, tidy, type Range } from '../lib/video/cuts'
import { MIN_SPEED_LEN, REVERSE_MAX, TimeMap, newTimeId, reserveTimeIds, tidySpeeds, type Freeze, type Seg, type Speed } from '../lib/video/timemap'
import SpeedPanel from './video/SpeedPanel'
import JoinSheet from './video/JoinSheet'
import CaptionPanel, { type CaptionStatus } from './video/CaptionPanel'
import { Dialogue, saidOf } from '../lib/show/dialogue'
import { SPEAKER_EMOJI, moodOf, speakersOf } from '../lib/show/speakers'
import { captionLines, handedCaptions, isFiller, popPhrases, speechAudio, transcribe, type CaptionLine } from '../lib/video/captions'
import { isDesktop } from '../lib/device'
import { drawDanmaku, layoutDanmaku, newDanmakuId, reserveDanmakuIds, spreadTimes, type Danmaku, type Placed } from '../lib/video/danmaku'
import { duckRanges, newSoundId, reserveSoundIds, soundBuffer, soundLabel, type Music, type SoundClip, type SoundSource } from '../lib/video/sounds'
import { findBeats } from '../lib/video/beats'
import MusicPanel from './video/MusicPanel'
import { PreviewAudio } from '../lib/video/previewAudio'
import { SCENES, drawScenes, newSceneId, reserveSceneIds, sceneLabel, type SceneClip, type SceneKind } from '../lib/video/scene'
import { SceneClipPanel, SceneLibraryPanel } from './video/ScenePanel'
import { MoodPanel } from './video/MoodPanel'
import { ShowPanel, type BubbleWho } from './video/ShowPanel'
import { HOST_EFFECT, hostOfEffect, type Host } from '../lib/show/avatars'
import { KEY_WORDS, askGemini, type Plan, moodMusic, shortsOf, type Short, beatsFrom, emotion, findMoments, framed, hookOf, hookText, type EmotionId, type FaceAt as HostFaceAt, type Pick } from '../lib/show/emotions'
import { grabFrames, laughsFrom, pauses, soundOf, speechFile, type Sound } from '../lib/show/cues'
import { verticalOf } from '../lib/video/vertical'
import { DUCK_LEVEL, dipAt, dipsOf, drawRefs, filled, newSlot, refKind, refsByWords, refsFromMarks, reserveRefIds, type RefPicture, type RefSlot } from '../lib/video/refs'
import { refCard, stillOf } from '../lib/video/refMedia'
import RefPanel from './video/RefPanel'
import { cardLen, type CardSpec } from '../lib/show/card'
import type { Mood } from '../lib/moods'
import StickerPanel, { type StickerRequest } from './StickerPanel'
import StickerLayer from './StickerLayer'
import CharacterLine from './CharacterLine'
import { ANIMAL_HEADS, SHOWN_EFFECTS, EFFECT_THUMBS, effectLabel, effectsChanged, findEffect, onEffectReady, prepareEffect } from '../lib/effects'
import { effectsBlink, setEffectsBlink } from '../lib/effectPrefs'
import { LOOKS, applyLook, findLook } from '../lib/looks'
import { renderFaceThumbs } from '../lib/thumbs'
import { renderFilterThumbnails } from '../lib/filters'
import AdjustPanel from './AdjustPanel'
import BgProtectToggle from './BgProtectToggle'
import { loadBgProtect, saveBgProtect } from '../lib/bgProtect'
import FilterPanel from './FilterPanel'
import ThumbStrip from './ThumbStrip'
import AccessoryRing, { AccessoryHint, AccessoryMark } from './AccessoryRing'
import Slider from './Slider'
import VideoReview from './VideoReview'
import { BEAUTY_KEYS, SHAPE_KEYS, beautyItems, changedFrom, shapeItems } from './adjustItems'
import {
  IconCheck,
  IconClose,
  IconComment,
  IconCompare,
  IconEars,
  IconError,
  IconEye,
  IconEyeOff,
  IconFx,
  IconFaceOutline,
  IconImage,
  IconInfo,
  IconMerge,
  IconCaptions,
  IconMusic,
  IconDisc,
  IconTimer,
  IconPalette,
  IconPause,
  IconPeople,
  IconPlay,
  IconRedo,
  IconRefresh,
  IconScissors,
  IconSparkle,
  IconSpinner,
  IconSticker,
  IconText,
  IconUndo,
  IconVolume,
  IconVolumeOff,
  IconWand,
  IconMood,
} from './icons'
import { moodSample, useZh } from './MoodChips'
import { AutoProgress, SetupPanel, StepGuide, StepPill, Tip, type AutoRun, type StepAction } from './video/StepGuide'
import AccountSheet from './AccountSheet'
import { currentUser, subscribeAccount } from '../lib/account'
import { tr } from '../lib/i18n'

// The video editor: every person found in the clip gets their own Beauty,
// Shape, Look and Effect — or one setting for everyone — over a frame-wide
// Filter. The clip is analysed once up front (who is where, and who is who;
// see video/analyze.ts); after that, each frame shown or exported has its
// faces found again and put to the right person (video/follow.ts), so
// effects stay locked on each person through the whole clip, however long.
//
// Preview plays the real video (with its sound) and retouches each shown
// frame at a working size; the export (video/export.ts) redoes every frame
// at the chosen size, in order, at full quality.

/** The preview's working size (long side). */
const PREVIEW_MAX = 720
/** Tag and lane colours, one per person (cycled). */
const PERSON_COLORS = ['#f5c542', '#4fd1c5', '#f687b3', '#90cdf4', '#b794f4', '#f6ad55', '#68d391', '#fc8181']
const colorOf = (id: number) => PERSON_COLORS[(id - 1) % PERSON_COLORS.length]
/** Pictures along the timeline. */
const STRIP_FRAMES = 24

type Phase = 'preparing' | 'analyzing' | 'ready' | 'error'
type Panel = 'looks' | 'beauty' | 'shape' | 'effects' | 'filter' | 'text' | 'stickers' | 'overlay' | 'comments' | 'sounds' | 'sound' | 'audio' | 'cut' | 'scenes' | 'scene' | 'music' | 'speed' | 'captions' | 'moods' | 'show' | 'setup' | 'ref'
/** Panels about the clip's timeline, not the people in it. */
const CLIP_PANELS = new Set<Panel>(['text', 'stickers', 'overlay', 'comments', 'sounds', 'sound', 'audio', 'cut', 'scenes', 'scene', 'music', 'speed', 'captions', 'moods', 'show', 'ref'])
type Target = 'all' | number

/** The music as a sound under the finished video: from its start, for as
 *  long as the video or the song lasts, dipping under the captioned talk
 *  (`ovs`: the overlays, whose captions say when someone talks) and under
 *  any mood music (`snd`). */
function musicClip(m: Music, map: TimeMap, ovs: Overlay[] = [], snd: SoundClip[] = []): SoundClip {
  // ponytail: talk = the captions; a clip never captioned doesn't dip (upgrade: voice activity from the audio)
  const talk = [
    ...ovs.filter((o) => o.caption).map((o) => [o.start, o.end] as [number, number]),
    ...snd.filter((c) => c.src.type === 'lib' && c.src.id.startsWith('bgm-')).map((c) => [c.start, c.start + c.length] as [number, number]),
  ]
  const duck = talk.length ? duckRanges(talk, (s) => map.out(s), map.out(map.start)) : undefined
  return { ...m, start: map.start, length: Math.max(0.05, Math.min(map.duration, m.length - (m.offset ?? 0))), duck }
}

/** Its beats, as times in the clip (source seconds). */
/** The tracks that go out (`s.hidden`: those left out of the export and the
 *  preview; still there to edit, and to put back). */
function keptTracks<S extends { hidden: ReadonlySet<string>; overlays: Overlay[]; placed: unknown[]; sounds: SoundClip[]; music: Music | null; refs: unknown[]; scenes: unknown[] }>(s: S): S {
  const h = s.hidden
  if (!h.size) return s
  return {
    ...s,
    overlays: s.overlays.filter((o) => !h.has(o.caption ? 'captions' : 'overlays')),
    placed: h.has('comments') ? [] : s.placed,
    sounds: h.has('sounds') ? [] : s.sounds,
    music: h.has('music') ? null : s.music,
    refs: h.has('refs') ? [] : s.refs,
    scenes: h.has('scenes') ? [] : s.scenes,
  }
}

function beatTimes(m: Music, map: TimeMap) {
  const c = musicClip(m, map)
  const off = m.offset ?? 0
  const out: number[] = []
  for (const b of m.beats) {
    const o = b - off
    if (o < 0) continue
    if (o > c.length) break
    out.push(map.src(o))
  }
  return out
}

function fmt(s: number) {
  if (!Number.isFinite(s)) return '0:00'
  const t = Math.max(0, Math.floor(s))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` : `${m}:${String(t % 60).padStart(2, '0')}`
}

/** "About 3 min", "about 1 h 20 min". */
function fmtLeft(s: number) {
  if (s < 60) return tr('under a minute')
  const m = Math.round(s / 60)
  return m < 60 ? tr('about {0} min', [m]) : tr('about {0} h {1} min', [Math.floor(m / 60), m % 60])
}

const FIXED_KEY = 'glow_fixed_camera'
function loadFixedCamera() {
  try {
    return localStorage.getItem(FIXED_KEY) === '1'
  } catch {
    return false
  }
}
function saveFixedCamera(on: boolean) {
  try {
    localStorage.setItem(FIXED_KEY, on ? '1' : '0')
  } catch {
    // (private mode: just this session)
  }
}

function fmtBytes(b: number) {
  return b >= 1e9 ? `${(b / 1e9).toFixed(b >= 1e10 ? 0 : 1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`
}

function useElementSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setSize((s) => (s.width === el.clientWidth && s.height === el.clientHeight ? s : { width: el.clientWidth, height: el.clientHeight }))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}

function fitContain(box: { width: number; height: number }, aspect: number) {
  if (!box.width || !box.height || !aspect) return { width: 0, height: 0 }
  let width = box.width
  let height = width / aspect
  if (height > box.height) {
    height = box.height
    width = height * aspect
  }
  return { width: Math.round(width), height: Math.round(height) }
}

function Choice<T>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; detail?: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="mb-3">
      <p className="text-white/55 text-[11px] font-medium mb-1.5">{tr(label)}</p>
      <div className="flex gap-1.5">
        {options.map((o) => {
          const on = o.value === value
          return (
            <button key={String(o.value)} onClick={() => onChange(o.value)} aria-pressed={on} className={`flex-1 min-w-0 rounded-xl px-2 py-2 border text-center ${on ? 'border-primary bg-primary/10' : 'border-white/10 bg-white/[0.04]'}`}>
              <span className={`block text-[12.5px] font-semibold leading-tight ${on ? 'text-primary' : 'text-white'}`}>{tr(o.label)}</span>
              {o.detail && <span className="block text-white/45 text-[10px] mt-0.5 truncate">{o.detail}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

const sameParams = (a: EditParams, b: EditParams) =>
  (Object.keys(a) as (keyof EditParams)[]).every((k) => k === 'filterId' || k === 'filterStrength' || (typeof a[k] === 'number' ? Math.abs((a[k] as number) - (b[k] as number)) < 0.005 : a[k] === b[k]))

function TrayButton({ icon: Icon, label, onClick, active, dot }: { icon: ComponentType<SVGProps<SVGSVGElement>>; label: string; onClick: () => void; active?: boolean; dot?: boolean }) {
  return (
    <button onClick={onClick} aria-label={label} aria-pressed={active} data-panel-toggle="" className="flex flex-col items-center gap-1 w-[3.1rem] flex-shrink-0 text-white/85">
      <span className={`relative w-10 h-10 rounded-full flex items-center justify-center border transition ${active ? 'bg-primary text-black border-primary' : 'bg-white/[0.06] border-white/15'}`}>
        <Icon className="w-[18px] h-[18px]" />
        {dot && !active && <span className="absolute top-0 right-0 w-2 h-2 rounded-full bg-primary ring-2 ring-black/60" />}
      </span>
      <span className="text-[10px] font-medium leading-none">{tr(label)}</span>
    </button>
  )
}

/** One of the four main tools: bigger, labelled, first in the tray. */
function MainTool({ icon: Icon, label, onClick, active, alert, lead }: { icon: ComponentType<SVGProps<SVGSVGElement>>; label: string; onClick: () => void; active?: boolean; alert?: boolean; lead?: boolean }) {
  return (
    <button onClick={onClick} aria-pressed={active} data-panel-toggle="" className={`flex flex-col items-center gap-1 w-16 flex-shrink-0 text-[11px] leading-none ${active || lead ? 'text-primary font-semibold' : 'text-white/85 font-medium'}`}>
      <span className={`relative w-12 h-12 rounded-2xl flex items-center justify-center transition ${active ? 'bg-primary text-black' : lead ? 'bg-primary/20' : 'bg-white/[0.08]'}`}>
        <Icon className="w-[22px] h-[22px]" />
        {alert && !active && <span aria-hidden className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center">!</span>}
      </span>
      {label}
    </button>
  )
}

function Sheet({ children, onDismiss }: { children: ReactNode; onDismiss: () => void }) {
  return (
    <div className="absolute inset-0 z-40 bg-black/60 flex items-end justify-center" onClick={onDismiss}>
      <div data-keep-panel className="fg-panel w-full max-w-md rounded-t-[22px] bg-surface border-t border-white/10 px-5 pt-5" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}

export default function VideoEditor({ file, startParams, onClose, onReplace }: { file: Blob; startParams?: EditParams; onClose: () => void; onReplace?: (joined: Blob) => void }) {
  const [joining, setJoining] = useState(false)
  const [capLang, setCapLang] = useState<string | null>(null)
  // pop-up captions (a few words at a time, key words picked out), as short videos have them
  const [capPop, setCapPop] = useState(true)
  // each caption's speaker as an avatar in front of it (when two or more talk)
  const [capWho, setCapWho] = useState(true)
  const [capStatus, setCapStatus] = useState<CaptionStatus>({ kind: 'idle' })
  const initial = useMemo(() => ({ ...(startParams ?? { ...DEFAULT_PARAMS, protectBackground: loadBgProtect() }) }), [startParams])
  const [phase, setPhase] = useState<Phase>('preparing')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const [found, setFound] = useState(0)
  const [source, setSource] = useState<Blob | null>(null)
  const [srcInfo, setSrcInfo] = useState<SourceInfo | null>(null)
  // A fixed camera (interviews, talk shows): analysed knowing people stay
  // in their seats. Remembered: whoever edits those edits them every time.
  const [fixedCam, setFixedCam] = useState(loadFixedCamera)
  const [askReanalyze, setAskReanalyze] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [analyzeStart, setAnalyzeStart] = useState(0)
  const analysisRef = useRef<VideoAnalysis | null>(null)
  // The faces in the frame on show (found afresh for each one), and the
  // smoothing that steadies them while it plays.
  const finderRef = useRef<FaceFinder | null>(null)
  const smoother = useRef(new LiveSmoother())
  const shownRef = useRef<{ time: number; w: number; faces: Found[] } | null>(null)
  const [people, setPeople] = useState<PersonInfo[]>([])

  // Edits: `all` is the Everyone setting and also carries the frame-wide
  // filter; `per` each person's own; `off` people left untouched.
  const [all, setAll] = useState<EditParams>(initial)
  const [per, setPer] = useState<Record<number, EditParams>>({})
  const [off, setOff] = useState<Record<number, boolean>>({})
  const [target, setTarget] = useState<Target>('all')
  const [blink, setBlink] = useState(effectsBlink)
  const [lookSel, setLookSel] = useState<Record<string, { id: string | null; strength: number }>>({})
  const [panel, setPanel] = useState<Panel | null>(null)
  const [accFor, setAccFor] = useState<{ id: string; from: DOMRect } | null>(null)
  const [mergeFrom, setMergeFrom] = useState<number | null>(null)
  // The cut (source seconds; end null: to the end), and the text and
  // stickers laid over the clip.
  const [trim, setTrim] = useState<{ start: number; end: number | null }>({ start: 0, end: null })
  const [overlays, setOverlays] = useState<Overlay[]>([])
  const [selOv, setSelOv] = useState<number | null>(null)
  const [frames, setFrames] = useState<(string | undefined)[]>([])
  // Parts cut out of the middle; bullet comments; sound effects and the
  // clip's own volume.
  const [cuts, setCuts] = useState<Range[]>([])
  const [selCut, setSelCut] = useState<number | null>(null)
  const [danmaku, setDanmaku] = useState<Danmaku[]>([])
  const [selDm, setSelDm] = useState<number | null>(null)
  const [dmStyle, setDmStyle] = useState<DanmakuStyle>({ mode: 'scroll', color: '#ffffff', size: 'normal' })
  const [sounds, setSounds] = useState<SoundClip[]>([])
  const [selSound, setSelSound] = useState<number | null>(null)
  const [volume, setVolume] = useState(1)
  const [scenes, setScenes] = useState<SceneClip[]>([])
  const [selScene, setSelScene] = useState<number | null>(null)
  // photos, film clips and music videos laid over the talk (refs.ts)
  const [refs, setRefs] = useState<RefSlot[]>([])
  const [selRef, setSelRef] = useState<number | null>(null)
  const [music, setMusic] = useState<Music | null>(null)
  const [musicBusy, setMusicBusy] = useState(false)
  const [speeds, setSpeeds] = useState<Speed[]>([])
  const [freezes, setFreezes] = useState<Freeze[]>([])
  // (the whole finished video played this much faster: 1.2 = 20%)
  const [pace, setPace] = useState(1)
  // Tracks left out of the export (and the preview): 'captions', 'overlays' (text and stickers), 'refs', 'scenes', 'comments', 'sounds', 'music'
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set())
  // the cold open: a part (source seconds) played first as a hook
  const [intro, setIntro] = useState<Range | null>(null)
  // (the part picked: a speed, or a still)
  const [selTime, setSelTime] = useState<{ kind: 'speed' | 'freeze'; id: number } | null>(null)
  const audioRef = useRef<PreviewAudio | null>(null)
  const timelineRef = useRef<TimelineHandle>(null)
  // A draft of this clip saved earlier: put back once it's analysed.
  const draftRef = useRef<DraftEdits | null>(null)
  // (a tap on a sticker on the video isn't a tap to play)
  const layerTouched = useRef(false)

  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const timeMap = useMemo(() => new TimeMap({ start: trim.start, end: trim.end ?? duration }, cuts, speeds, freezes, intro), [trim, duration, cuts, speeds, freezes, intro])
  const [aspect, setAspect] = useState(9 / 16)
  const [showBefore, setShowBefore] = useState(false)
  const [tags, setTags] = useState<{ id: number; x0: number; y0: number; x1: number; y1: number }[]>([])
  const [lookThumbs, setLookThumbs] = useState<Record<string, string>>({})
  const [filterThumbs, setFilterThumbs] = useState<Map<string, string> | null>(null)
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null)

  const [exportSheet, setExportSheet] = useState(false)
  const [quality, setQuality] = useState<'high' | 'fast'>('high')
  const [outSize, setOutSize] = useState<number | null>(null)
  const [outFps, setOutFps] = useState<number | null>(null)
  const [outRate, setOutRate] = useState<BitrateTier>('recommended')
  const [space, setSpace] = useState<number | null>(null)
  const [exporting, setExporting] = useState<{ progress: number; started: number } | null>(null)
  // (closing or reloading the tab mid-export throws the work away: the
  // browser asks first)
  const isExporting = exporting !== null
  useEffect(() => {
    if (!isExporting) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [isExporting])
  const exportAbort = useRef<AbortController | null>(null)
  const [exported, setExported] = useState<ExportResult | null>(null)
  const dirty = useRef(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const displayRef = useRef<HTMLCanvasElement>(null)
  const workRef = useRef<HTMLCanvasElement | null>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const placed = useMemo<Placed[]>(() => layoutDanmaku(danmaku, aspect), [danmaku, aspect])
  // (the show's hosts, left to right, for the preview's transitions: see castNow)
  const hostsRef = useRef<Host[]>([])
  const state = useRef({ all, per, off, showBefore, overlays, trim, selOv, cuts, placed, sounds, volume, danmaku, scenes, music, timeMap, speeds, freezes, pace, refs, hidden })
  state.current = { all, per, off, showBefore, overlays, trim, selOv, cuts, placed, sounds, volume, danmaku, scenes, music, timeMap, speeds, freezes, pace, refs, hidden }
  // What's said and by whom, for the animal heads' faces to be checked
  // against (the captions as they now stand, shown or hidden).
  const dialogue = useMemo(() => {
    const lines = saidOf(overlays)
    return lines.length ? new Dialogue(lines, people.length) : undefined
  }, [overlays, people.length])
  const dialogueRef = useRef(dialogue)
  dialogueRef.current = dialogue
  // Where a person's face is at a time (text and stickers that follow one).
  const faceAt: FaceAt = useCallback((id, t) => analysisRef.current?.boxesAt(t).find((b) => b.id === id)?.box ?? null, [])

  const previewBox = useElementSize(previewRef)
  const bottomBox = useElementSize(bottomRef)
  const fit = fitContain(previewBox, aspect)
  const showToast = (text: string) => setToast({ key: Date.now(), text })

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 1800)
    return () => clearTimeout(t)
  }, [toast])

  // Tapping outside the open panel closes it (as in the camera).
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const t = e.target as Element
      if (panelRef.current?.contains(t)) return
      if (t.closest?.('[data-panel-toggle], [data-keep-panel]')) return
      setPanel(null)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  // ---- Load ----
  useEffect(() => {
    const ac = new AbortController()
    let objectUrl: string | null = null
    ;(async () => {
      try {
        preloadVideoModels().catch(() => {})
        void sweepTemp()
        // Edited before? Carry on from there (with the camera kind it was
        // analysed for, so it's the same people).
        const d = await loadDraft()
        if (ac.signal.aborted) return
        if (d && d.sig === sigOf(file)) {
          draftRef.current = d.edits
          if (d.edits.fixedCam !== loadFixedCamera()) {
            saveFixedCamera(d.edits.fixedCam)
            setFixedCam(d.edits.fixedCam)
          }
        }
        const src = await ensureSeekable(file)
        if (ac.signal.aborted) return
        objectUrl = URL.createObjectURL(src)
        setSource(src)
        setUrl(objectUrl)
        probeSource(src).then((i) => !ac.signal.aborted && setSrcInfo(i), () => {})
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
        setError((e as Error).message || "Couldn't open this video.")
        setPhase('error')
      }
    })()
    return () => {
      ac.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [file])

  // ---- Analyse ---- (again if the camera kind changes)
  useEffect(() => {
    if (!source) return
    const ac = new AbortController()
    // (an hour-long clip takes a while: the screen stays on meanwhile)
    const release = holdScreenOn()
    ;(async () => {
      try {
        analysisRef.current = null
        finderRef.current = null
        shownRef.current = null
        setPeople([])
        setTags([])
        setTarget('all')
        setMergeFrom(null)
        setPanel(null)
        setProgress(0)
        setFound(0)
        setPhase('analyzing')
        setAnalyzeStart(performance.now())
        // (a few updates a second: re-rendering the editor for every frame
        // analysed would slow the analysis down)
        let shown = 0
        const an = await analyzeVideo(
          source,
          (p) => {
            const now = performance.now()
            if (now - shown < 200) return
            shown = now
            setProgress(p.progress)
            setFound(p.people)
          },
          ac.signal,
          { fixed: fixedCam },
        )
        if (ac.signal.aborted) return
        finderRef.current = await FaceFinder.create(an)
        if (ac.signal.aborted) return
        analysisRef.current = an
        smoother.current = new LiveSmoother()
        smoother.current.calm = an.fixed
        setPeople(an.people)
        setPer(Object.fromEntries(an.people.map((p) => [p.id, { ...initial }])))
        setOff({})
        const d = draftRef.current
        draftRef.current = null
        if (d) {
          const ids = new Set(an.people.map((p) => p.id))
          setAll(d.all)
          setPer(Object.fromEntries(an.people.map((p) => [p.id, d.per[p.id] ?? { ...d.all }])))
          setOff(Object.fromEntries(Object.entries(d.off).filter(([id]) => ids.has(Number(id)))))
          setTrim(d.trim)
          setCuts(d.cuts ?? [])
          setDanmaku(d.danmaku ?? [])
          reserveDanmakuIds((d.danmaku ?? []).map((x) => x.id))
          setSounds(d.sounds ?? [])
          reserveSoundIds((d.sounds ?? []).map((x) => x.id))
          setVolume(d.volume ?? 1)
          setScenes(d.scenes ?? [])
          reserveSceneIds((d.scenes ?? []).map((x) => x.id))
          setRefs(d.refs ?? [])
          reserveRefIds((d.refs ?? []).map((x) => x.id))
          setMusic(d.music ?? null)
          setSpeeds(d.speeds ?? [])
          setFreezes(d.freezes ?? [])
          setIntro(d.intro ?? null)
          setPace(d.pace ?? 1)
          setHidden(new Set(d.hidden ?? []))
          reserveTimeIds([...(d.speeds ?? []), ...(d.freezes ?? [])].map((x) => x.id))
          const ov = await loadOverlays(d.overlays)
          if (ac.signal.aborted) return
          setOverlays(ov)
          dirty.current = true
          showToast('Picked up where you left off')
        }
        freshHistory.current = true
        setProgress(1)
        setPhase('ready')
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
        setError((e as Error).message || "Couldn't open this video.")
        setPhase('error')
      } finally {
        release()
      }
    })()
    return () => {
      ac.abort()
      release()
    }
  }, [source, fixedCam, initial])
  // The pictures along the timeline.
  useEffect(() => {
    if (!source) return
    const ac = new AbortController()
    const urls: string[] = []
    setFrames([])
    void stripFrames(
      source,
      STRIP_FRAMES,
      72,
      (i, u) => {
        urls.push(u)
        setFrames((f) => {
          const n = f.length ? [...f] : new Array<string | undefined>(STRIP_FRAMES)
          n[i] = u
          return n
        })
      },
      ac.signal,
    )
    return () => {
      ac.abort()
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [source])

  const chooseFixedCam = (on: boolean) => {
    saveFixedCamera(on)
    setFixedCam(on)
  }

  // 3D effects load in the background, one model per person wearing one;
  // the (paused) preview redraws as each comes in.
  const anyEffect = all.effectId !== 'none' || Object.values(per).some((p) => p.effectId !== 'none')

  // ---- Rendering ----
  const paramsFor = (id: number, s = state.current): EditParams | null => (s.off[id] ? null : (s.per[id] ?? s.all))

  // Tags on the paused frame: each face found in it, and anyone the
  // analysis has there whose face isn't showing (turned away, say).
  const updateTags = useCallback((t: number) => {
    const an = analysisRef.current
    if (!an) return setTags([])
    const shown = shownRef.current?.time === t ? shownRef.current.faces : []
    const tags = shown.map((f) => ({ id: f.id, ...boxOf(f.lm, 1, 1) }))
    // (a fixed camera looks for someone in their seat to the end of the shot:
    // only those still sitting there)
    const seated = finderRef.current?.seated
    for (const e of an.boxesAt(t)) if (!tags.some((x) => x.id === e.id) && (!an.fixed || !seated || seated.has(e.id))) tags.push({ id: e.id, ...e.box })
    setTags(tags)
  }, [])

  // Reference inserts in the preview: stills and title cards made once each,
  // a clip played by a <video> of its own kept in step with the clip being
  // edited (and its sound, the talk dipped under it).
  const refVideos = useRef(new Map<number, { el: HTMLVideoElement; blob: Blob; url: string }>())
  const refCards = useRef(new Map<string, HTMLCanvasElement | null>())
  const talkDip = useRef(1)
  const refPicture = (r: RefSlot, t: number, playing: boolean): RefPicture => {
    const m = r.media
    if (!m) {
      if (!r.card) return null
      const key = JSON.stringify([r.kind, r.title, r.subject])
      const got = refCards.current.get(key)
      if (got) return { img: got, w: got.width, h: got.height }
      if (got === undefined) {
        refCards.current.set(key, null)
        refCard(r).then(
          (c) => (refCards.current.set(key, c), videoRef.current?.paused && renderNowRef.current()),
          () => refCards.current.delete(key),
        )
      }
      return null
    }
    if (m.type === 'image') {
      const b = stillOf(m.blob, () => videoRef.current?.paused && renderNowRef.current())
      return b ? { img: b, w: b.width, h: b.height } : null
    }
    let v = refVideos.current.get(r.id)
    if (v && v.blob !== m.blob) {
      v.el.pause()
      URL.revokeObjectURL(v.url)
      refVideos.current.delete(r.id)
      v = undefined
    }
    if (!v) {
      const url = URL.createObjectURL(m.blob)
      const el = Object.assign(document.createElement('video'), { src: url, playsInline: true, preload: 'auto', muted: true })
      el.addEventListener('seeked', () => videoRef.current?.paused && renderNowRef.current())
      v = { el, blob: m.blob, url }
      refVideos.current.set(r.id, v)
    }
    const el = v.el
    const want = m.in + (t - r.start)
    el.muted = r.sound === 'voice'
    if (playing) {
      if (Math.abs(el.currentTime - want) > 0.3) el.currentTime = want
      if (el.paused) void el.play().catch(() => {})
    } else {
      if (!el.paused) el.pause()
      if (Math.abs(el.currentTime - want) > 0.04) el.currentTime = want
    }
    syncRefSound(r, t)
    return el.readyState >= 2 ? { img: el, w: el.videoWidth, h: el.videoHeight } : null
  }
  /** The talk dipped under a clip's sound at `t` (and clips not on now stopped). */
  const syncRefSound = (on: RefSlot | null, t: number) => {
    for (const [id, v] of refVideos.current) {
      if (id === on?.id || v.el.paused) continue
      const r = state.current.refs.find((x) => x.id === id)
      if (!r || t < r.start || t >= r.end) v.el.pause()
    }
    const dips = dipsOf(state.current.refs)
    const g = dips.length ? dipAt(dips, t) : 1
    if (Math.abs(g - talkDip.current) > 0.02) {
      talkDip.current = g
      audioRef.current?.setVolume(state.current.volume * (videoRef.current?.paused ? 1 : g))
    }
  }

  // (playing the cold open now: its title shows)
  const introNow = useRef(false)
  const renderNow = useCallback(
    (t?: number) => {
      const v = videoRef.current
      const out = displayRef.current
      if (!v || !out || v.readyState < 2 || !v.videoWidth) return
      const time = t ?? v.currentTime
      const k = Math.min(1, PREVIEW_MAX / Math.max(v.videoWidth, v.videoHeight))
      const w = Math.round(v.videoWidth * k)
      const h = Math.round(v.videoHeight * k)
      const work = (workRef.current ??= document.createElement('canvas'))
      if (work.width !== w || work.height !== h) {
        work.width = w
        work.height = h
      }
      work.getContext('2d')!.drawImage(v, 0, 0, w, h)
      const s = state.current
      // The faces in this frame (once per frame: a slider moved on a paused
      // frame reuses them).
      const finder = finderRef.current
      let shown = shownRef.current
      if (finder && (!shown || shown.time !== time || shown.w !== w)) {
        const playing = !v.paused
        const found = finder.find(work, time, playing)
        // (a cut to another shot: nothing carries over from the last one)
        if (!playing || finder.cut) smoother.current.reset()
        shown = shownRef.current = { time, w, faces: playing ? smoother.current.apply(found, time, w, h) : found }
      }
      let result: HTMLCanvasElement = work
      if (!s.showBefore) {
        const faces: FaceEdit[] = []
        for (const f of shown?.faces ?? []) {
          const params = paramsFor(f.id, s)
          if (params) faces.push({ landmarks: unpack(f.lm, dialogueRef.current?.at(time, hostOfEffect(params.effectId))), params, slot: `p${f.id}` })
        }
        result = processFaces(work, faces, s.all, false, time)
      }
      if (out.width !== w || out.height !== h) {
        out.width = w
        out.height = h
      }
      const oc = out.getContext('2d')!
      oc.drawImage(result, 0, 0)
      const kept = keptTracks(s)
      if (!s.showBefore && kept.refs.length) drawRefs(oc, kept.refs, time, w, h, (r) => refPicture(r, time, !v.paused), v.paused)
      else if (s.refs.length || refVideos.current.size) syncRefSound(null, time)
      if (!s.showBefore && kept.scenes.length) drawScenes(oc, kept.scenes, time, w, h, hostsRef.current)
      if (!s.showBefore && kept.placed.length) drawDanmaku(oc, kept.placed, time, w, h, analysisRef.current?.boxesAt(time).map((b) => b.box) ?? [])
      if (!s.showBefore && kept.overlays.length) drawOverlays(oc, kept.overlays, time, w, h, v.paused ? s.selOv : null, faceAt, introNow.current && !v.paused)
      if (v.paused) updateTags(time)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [updateTags],
  )

  const renderNowRef = useRef(renderNow)
  renderNowRef.current = renderNow
  // (a reference clip stops with the clip being edited)
  useEffect(() => {
    if (playing) return
    for (const v of refVideos.current.values()) v.el.pause()
    if (talkDip.current !== 1) {
      talkDip.current = 1
      audioRef.current?.setVolume(state.current.volume)
    }
  }, [playing])
  useEffect(() => () => {
    for (const v of refVideos.current.values()) {
      v.el.pause()
      URL.revokeObjectURL(v.url)
    }
  }, [])

  // (paused: redraw as each effect comes in)
  useEffect(() => onEffectReady(() => !videoRef.current?.paused || renderNow()), [renderNow])

  // A paused clip may not present another frame while a sculpt is being
  // built. Prepare the exact person/effect pairs and redraw when ready,
  // rather than relying on playback or a later control tap to show them.
  const previewEffects = JSON.stringify(people.flatMap(({ id }) => {
    const effectId = off[id] ? 'none' : (per[id] ?? all).effectId
    return effectId === 'none' ? [] : [{ effectId, slot: `p${id}` }]
  }))
  useEffect(() => {
    if (phase !== 'ready') return
    const wanted = JSON.parse(previewEffects) as { effectId: string; slot: string }[]
    if (!wanted.length) return
    let cancelled = false
    void Promise.all(wanted.map(({ effectId, slot }) => prepareEffect(effectId, slot)))
      .then(() => { if (!cancelled) renderNow() })
      .catch((err) => console.warn('Video effect failed to load', err))
    return () => { cancelled = true }
  }, [previewEffects, phase, renderNow])

  // Sound effects while it plays (from `t`, source seconds).
  const startSounds = (t: number) => {
    const v = videoRef.current
    if (!v) return
    audioRef.current ??= new PreviewAudio(v)
    const { music: m, sounds, overlays: ovs } = keptTracks(state.current)
    const map = state.current.timeMap
    const list = m ? [...sounds, musicClip(m, map, ovs, sounds)] : sounds
    void audioRef.current.start(list, t, (x) => map.out(x), state.current.pace)
  }
  useEffect(() => () => audioRef.current?.dispose(), [])

  // Pauses and plays made here (a still, a part played backwards) aren't
  // the viewer's: playback carries on.
  const quiet = useRef({ pause: 0, play: 0 })
  const simpleTime = timeMap.simple
  // Playback with parts faster, slower, backwards or still: the output's
  // clock leads. In a part at its own pace forwards, the video plays (at
  // that rate); in a still or a part backwards, it waits and is moved
  // frame by frame.
  useEffect(() => {
    const v = videoRef.current
    if (!v || !playing || simpleTime) return
    let stop = false
    let raf = 0
    let lastUi = 0
    let cur: Seg | null = null
    let clock = { o: 0, at: 0 }
    const still = (g: Seg) => g.hold || g.rev
    const step = () => {
      if (stop) return
      const map = state.current.timeMap
      const now = performance.now()
      let o: number
      if (cur && still(cur)) o = clock.o + ((now - clock.at) / 1000) * pace
      else if (cur && v.currentTime >= cur.s1 - 1e-3) o = cur.o1
      // (inside the part playing — the cold open's source plays again later, so not map.out)
      else if (cur && v.currentTime >= cur.s0 - 0.05) o = cur.o0 + Math.max(0, v.currentTime - cur.s0) / cur.rate
      else o = map.out(v.currentTime)
      if (o >= map.duration - 0.01) {
        quiet.current.pause = 0
        v.playbackRate = 1
        v.muted = false
        if (v.paused) setPlaying(false)
        else v.pause()
        v.currentTime = map.end
        return
      }
      const g = map.segs.find((x) => o >= x.o0 && o < x.o1) ?? map.segs[map.segs.length - 1]
      if (g !== cur) {
        if (still(g)) {
          clock = { o: Math.max(o, g.o0), at: now }
          if (!v.paused) {
            quiet.current.pause++
            v.pause()
          }
        } else {
          v.playbackRate = g.rate * pace
          v.muted = g.rate !== 1
          const s = map.src(o)
          if (Math.abs(v.currentTime - s) > 0.05) v.currentTime = s
          if (v.paused) {
            quiet.current.play++
            v.play().catch(() => {})
          }
        }
        cur = g
        introNow.current = !!g.intro
      }
      if (still(g)) {
        const s = map.src(o)
        if (!v.seeking && Math.abs(v.currentTime - s) > 0.02) v.currentTime = s
      }
      renderNow(v.currentTime)
      timelineRef.current?.follow(v.currentTime)
      if (now - lastUi > 120) {
        lastUi = now
        setTime(v.currentTime)
      }
      raf = requestAnimationFrame(step)
    }
    // (played from the start: the cold open first)
    const map0 = state.current.timeMap
    if (map0.intro && v.currentTime <= map0.start + 0.05) {
      cur = map0.segs[0]
      introNow.current = true
      v.currentTime = map0.intro.s0
    }
    raf = requestAnimationFrame(step)
    return () => {
      stop = true
      introNow.current = false
      cancelAnimationFrame(raf)
      v.playbackRate = 1
      v.muted = false
    }
  }, [playing, renderNow, simpleTime, pace])

  // Playback: retouch each frame as the video presents it.
  useEffect(() => {
    const v = videoRef.current
    if (!v || !playing || !simpleTime) return
    let stop = false
    let handle = 0
    let lastUi = 0
    const rvfc = typeof v.requestVideoFrameCallback === 'function'
    // (the whole video faster: the browser keeps the voices' pitch)
    v.playbackRate = pace
    const tick = (_now: number, meta?: VideoFrameCallbackMetadata) => {
      if (stop) return
      const t = meta?.mediaTime ?? v.currentTime
      // (the end of the cut: stop there)
      const end = state.current.trim.end ?? v.duration
      if (t >= end - 0.01) {
        v.pause()
        v.currentTime = end
        return
      }
      // (a part cut out: on past it)
      const c = cutAt(state.current.cuts, t)
      if (c) {
        v.currentTime = Math.min(c[1], end)
        startSounds(Math.min(c[1], end))
      } else {
        renderNow(t)
        timelineRef.current?.follow(t)
        const n = performance.now()
        if (n - lastUi > 120) {
          lastUi = n
          setTime(v.currentTime)
        }
      }
      handle = rvfc ? v.requestVideoFrameCallback(tick) : requestAnimationFrame((x) => tick(x))
    }
    handle = rvfc ? v.requestVideoFrameCallback(tick) : requestAnimationFrame((x) => tick(x))
    return () => {
      stop = true
      if (rvfc) v.cancelVideoFrameCallback(handle)
      else cancelAnimationFrame(handle)
      v.playbackRate = 1
    }
  }, [playing, renderNow, simpleTime, pace])

  // Paused: redraw on any change.
  useEffect(() => {
    if (playing) return
    const t = setTimeout(() => renderNow(), 16)
    return () => clearTimeout(t)
  }, [all, per, off, showBefore, overlays, selOv, placed, scenes, refs, playing, phase, renderNow])

  const togglePlay = () => {
    const v = videoRef.current
    if (!v || phase !== 'ready') return
    if (v.paused && !playing) {
      setTags([])
      const { start, end } = state.current.trim
      if (v.ended || v.currentTime < start - 0.01 || v.currentTime >= (end ?? v.duration) - 0.05) v.currentTime = start
      // (sound is set up within the tap: an iPhone only starts it then)
      audioRef.current ??= new PreviewAudio(v)
      audioRef.current.setVolume(state.current.volume)
      v.play().catch(() => {})
    } else if (playing && v.paused) {
      // (in a still, or a part played backwards: the video's already
      // waiting)
      quiet.current = { pause: 0, play: 0 }
      audioRef.current?.stop()
      setPlaying(false)
    } else {
      quiet.current = { pause: 0, play: 0 }
      v.pause()
    }
  }

  // Space plays and pauses on a keyboard; ← → go back or ahead 5 s (shift: 1 s).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const arrow = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
      if (arrow && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target as Element).closest?.('input, textarea, select, [role="slider"]')) {
        e.preventDefault()
        const v = videoRef.current
        if (v) seek(Math.max(trim.start, Math.min(end - 0.05, v.currentTime + arrow * (e.shiftKey ? 1 : 5))))
        return
      }
      if (e.code !== 'Space' || (e.target as Element).closest?.('input, textarea, button')) return
      e.preventDefault()
      togglePlay()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // ---- Editing the target ----
  const current: EditParams = target === 'all' ? all : (per[target] ?? all)
  const editTarget = (fn: (p: EditParams) => EditParams) => {
    dirty.current = true
    if (target === 'all') {
      setAll((p) => fn(p))
      setPer((m) => Object.fromEntries(Object.entries(m).map(([id, p]) => [id, { ...fn(p), filterId: p.filterId, filterStrength: p.filterStrength }])))
    } else setPer((m) => ({ ...m, [target]: fn(m[target] ?? all) }))
  }
  const setKey = (key: NumericParam, v: number) => editTarget((p) => ({ ...p, [key]: v }))
  const lookKey = String(target)
  const look = lookSel[lookKey] ?? { id: null, strength: 1 }
  const selectLook = (id: string | null, strength = look.strength) => {
    setLookSel((m) => ({ ...m, [lookKey]: { id, strength } }))
    const l = findLook(id)
    editTarget((p) => (l ? applyLook(l, strength, p) : { ...DEFAULT_PARAMS, effectId: p.effectId, filterId: p.filterId, filterStrength: p.filterStrength, protectBackground: p.protectBackground }))
  }

  const focusPerson = target === 'all' ? people[0] : people.find((p) => p.id === target)
  const anyFaces = people.length > 0

  // Previews of looks on the person being edited (effects have ready-made
  // tiles).
  useEffect(() => {
    if (panel !== 'looks' || !focusPerson) return
    let cancelled = false
    const { frame, landmarks } = focusPerson.best
    const t = setTimeout(() => {
      setLookThumbs({})
      const items = LOOKS.map((l) => ({ id: l.id, params: applyLook(l, 1, { ...DEFAULT_PARAMS, effectId: 'none' }) }))
      renderFaceThumbs(frame, landmarks, items, 1, (id, u) => setLookThumbs((m) => ({ ...m, [id]: u })), () => cancelled)
    }, 40)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, focusPerson?.id])

  useEffect(() => {
    if (panel !== 'filter') return
    const work = workRef.current
    if (!work) return
    const snap = document.createElement('canvas')
    snap.width = work.width
    snap.height = work.height
    snap.getContext('2d')!.drawImage(work, 0, 0)
    const f0 = shownRef.current?.faces[0]
    const lm = f0 ? unpack(f0.lm) : null
    let cancelled = false
    const t = setTimeout(() => {
      const made = new Map<string, string>()
      void renderFilterThumbnails(snap, faceFocus(lm, snap.width, snap.height), (id, url) => made.set(id, url), () => cancelled).then(() => !cancelled && setFilterThumbs(made))
    }, 30)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [panel])

  // ---- People ----
  const pickPerson = (id: Target) => {
    if (mergeFrom !== null && id !== 'all' && id !== mergeFrom) {
      const an = analysisRef.current!
      an.merge(mergeFrom, id)
      setPeople(an.people)
      setPer((m) => {
        const n = { ...m }
        delete n[mergeFrom]
        return n
      })
      setOff((m) => {
        const n = { ...m }
        delete n[mergeFrom]
        return n
      })
      setMergeFrom(null)
      setTarget(id)
      showToast(`Merged into Person ${id}`)
      shownRef.current = null
      renderNow()
      return
    }
    setMergeFrom(null)
    setTarget(id)
  }

  const customised = (id: number) => !!per[id] && !sameParams(per[id], all)

  // ---- Undo, and the draft kept on this device ----
  const histValue = useMemo(() => ({ all, per, off, overlays, trim, cuts, danmaku, sounds, volume, scenes, music, speeds, freezes, intro, pace, refs, hidden }), [all, per, off, overlays, trim, cuts, danmaku, sounds, volume, scenes, music, speeds, freezes, intro, pace, refs, hidden])
  const applyHist = useCallback((v: typeof histValue) => {
    dirty.current = true
    setAll(v.all)
    setPer(v.per)
    setOff(v.off)
    setOverlays(v.overlays)
    setTrim(v.trim)
    setCuts(v.cuts)
    setDanmaku(v.danmaku)
    setSounds(v.sounds)
    setVolume(v.volume)
    setScenes(v.scenes)
    setMusic(v.music)
    setSpeeds(v.speeds)
    setFreezes(v.freezes)
    setIntro(v.intro)
    setPace(v.pace)
    setRefs(v.refs)
    setHidden(v.hidden)
    setSelRef((id) => (id !== null && v.refs.some((r) => r.id === id) ? id : null))
    setSelTime(null)
    audioRef.current?.setVolume(v.volume)
    setSelOv((id) => (id !== null && v.overlays.some((o) => o.id === id) ? id : null))
    setSelCut(null)
  }, [])
  const history = useHistory(histValue, applyHist)
  // (once analysed: nothing before it to go back to)
  const freshHistory = useRef(false)
  useEffect(() => {
    if (phase !== 'ready' || !freshHistory.current) return
    freshHistory.current = false
    history.reset(histValue)
  }, [phase, histValue, history])
  // Undo / redo from a keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || (e.target as Element).closest?.('input, textarea')) return
      e.preventDefault()
      if (e.shiftKey) history.redo()
      else history.undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [history])

  const thumbRef = useRef<string | null>(null)
  useEffect(() => {
    if (phase !== 'ready' || !source || !dirty.current) return
    const t = setTimeout(() => {
      if (!thumbRef.current && displayRef.current?.width) {
        const c = document.createElement('canvas')
        const d = displayRef.current
        const k = 120 / Math.max(d.width, d.height)
        c.width = Math.round(d.width * k)
        c.height = Math.round(d.height * k)
        c.getContext('2d')!.drawImage(d, 0, 0, c.width, c.height)
        thumbRef.current = c.toDataURL('image/jpeg', 0.7)
      }
      void saveDraft(source, draftEdits(), thumbRef.current)
    }, 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [histValue, phase, source, fixedCam])
  const draftEdits = (): DraftEdits => ({ all, per, off, overlays: overlays.map(saveOverlay), trim, fixedCam, cuts, danmaku, sounds, volume, scenes, music, speeds, freezes, intro, pace, refs, hidden: [...hidden] })

  /** Leaves `keys` out of the export (and the preview), or puts them back
   *  when they're all out already. */
  const toggleTracks = (keys: string[]) => {
    dirty.current = true
    setHidden((h) => {
      const n = new Set(h)
      if (keys.every((k) => h.has(k))) keys.forEach((k) => n.delete(k))
      else keys.forEach((k) => n.add(k))
      return n
    })
  }
  useEffect(() => renderNowRef.current(), [hidden])

  // ---- Scrubbing and the cut ----
  const end = trim.end ?? duration
  const seekRaf = useRef(0)
  const seekTo = useRef(0)
  const seek = (t: number) => {
    setTime(t)
    seekTo.current = t
    if (seekRaf.current) return
    seekRaf.current = requestAnimationFrame(() => {
      seekRaf.current = 0
      const v = videoRef.current
      if (v && Math.abs(v.currentTime - seekTo.current) > 1e-3) v.currentTime = seekTo.current
    })
  }
  const setCut = (start: number, e: number, which: 'start' | 'end') => {
    dirty.current = true
    setTrim({ start: start < 0.01 ? 0 : start, end: e >= duration - 0.01 ? null : e })
    seek(which === 'start' ? start : Math.max(start, e - 0.03))
  }

  // ---- Text and stickers ----
  const sel = overlays.find((o) => o.id === selOv) ?? null
  const updateOverlay = (id: number, patch: Partial<Overlay>) => {
    dirty.current = true
    setOverlays((l) => l.map((o) => (o.id === id ? { ...o, ...patch } : o)))
  }
  // Moved on the video: one following a face keeps its new place relative
  // to the face.
  const moveOverlay = (id: number, patch: Partial<Overlay>) => {
    const o = overlays.find((x) => x.id === id)
    if (!o?.follow) return updateOverlay(id, patch)
    const b = faceAt(o.follow.id, time)
    const at = placeAt(o, time, faceAt)
    if (!b || !at) return updateOverlay(id, patch)
    const { x = at.x, y = at.y, w = at.w, ...rest } = patch
    updateOverlay(id, { ...rest, follow: followFrom(o.follow.id, x, y, w, b) })
  }
  // Moved on the video, with keyframes: the keyframe here is set (made, if
  // there isn't one), so it moves from the others to here.
  const moveKeyed = (id: number, patch: Partial<Overlay>) => {
    const o = overlays.find((x) => x.id === id)
    if (!o?.keys?.length || o.follow) return moveOverlay(id, patch)
    const at = placeAt(o, time)!
    updateOverlay(id, { keys: withKey(o, time, { x: patch.x ?? at.x, y: patch.y ?? at.y, w: patch.w ?? at.w, rot: patch.rot ?? at.rot }) })
  }
  const keyHere = (o: Overlay) => o.keys?.find((k) => Math.abs(k.t - time) <= KEY_SNAP) ?? null
  const toggleKey = (id: number) => {
    const o = overlays.find((x) => x.id === id)
    if (!o) return
    if (time < o.start || time >= o.end) return showToast('Move the playhead into it first')
    const k = keyHere(o)
    if (k) return updateOverlay(id, { keys: o.keys!.filter((x) => x !== k) })
    const at = placeAt(o, time)!
    updateOverlay(id, { keys: withKey(o, time, at) })
    if (!o.keys?.length) showToast('Keyframe added — move the playhead, then move it')
  }
  // Moved along the timeline: its keyframes go with it.
  const slideOverlay = (id: number, patch: Partial<Overlay>) => {
    const o = overlays.find((x) => x.id === id)
    if (o?.keys?.length && patch.start !== undefined && patch.end !== undefined && Math.abs(patch.end - patch.start - (o.end - o.start)) < 1e-6) {
      const d = patch.start - o.start
      return updateOverlay(id, { ...patch, keys: o.keys.map((k) => ({ ...k, t: k.t + d })) })
    }
    updateOverlay(id, patch)
  }
  const followFace = (id: number, person: number | null) => {
    const o = overlays.find((x) => x.id === id)
    if (!o) return
    if (person === null) {
      // (left where it is now)
      const at = placeAt(o, time, faceAt) ?? o
      return updateOverlay(id, { follow: null, x: at.x, y: at.y, w: at.w })
    }
    const b = faceAt(person, time)
    if (!b) return showToast(`Person ${person} isn't on screen here`)
    const at = placeAt(o, time, faceAt) ?? o
    updateOverlay(id, { follow: followFrom(person, at.x, at.y, at.w, b) })
  }
  const pickOverlay = (id: number | null) => {
    setSelOv(id)
    setPanel(id === null ? null : 'overlay')
    const o = overlays.find((x) => x.id === id)
    // (one not on at the playhead: go to it, so it can be moved on the video)
    if (o && (time < o.start || time >= o.end)) {
      videoRef.current?.pause()
      seek(o.start + Math.min(0.5, (o.end - o.start) / 2))
    }
  }
  const addOverlay = async (src: OverlaySource) => {
    let made
    try {
      made = await overlayImage(src)
    } catch {
      showToast("Couldn't add that")
      return
    }
    videoRef.current?.pause()
    const dur = duration || 1
    const start = Math.min(Math.max(time, trim.start), Math.max(trim.start, end - 0.5))
    const fw = src.type === 'text' ? 0.62 : src.type === 'emoji' ? 0.26 : src.type === 'art' ? 0.32 : 0.42
    const w = Math.min(fw, (0.6 * aspect) / made.ratio)
    const k = overlays.filter((o) => o.start < start + NEW_LEN && o.end > start).length % 4
    const o: Overlay = {
      id: newOverlayId(),
      src,
      ...made,
      x: 0.5,
      y: (src.type === 'text' ? 0.5 : 0.4) + k * 0.07,
      w,
      rot: 0,
      start,
      end: Math.min(dur, Math.max(start + 0.5, Math.min(end, start + NEW_LEN))),
      animIn: 'pop',
      animOut: 'fade',
      loop: src.type === 'art' ? (ART_LOOP[src.id] ?? 'none') : 'none',
    }
    dirty.current = true
    setOverlays((l) => [...l, o])
    setSelOv(o.id)
    setPanel('overlay')
  }
  const addFromPanel = (req: StickerRequest) => {
    if (req.kind === 'text') void addOverlay({ type: 'text', text: req.text, style: req.style })
    else if (req.kind === 'emoji') void addOverlay({ type: 'emoji', char: req.char })
    else if (req.kind === 'art') void addOverlay({ type: 'art', id: req.id })
    else void addOverlay({ type: 'photo', blob: req.file })
  }
  // ---- Auto captions (computer only) ----
  /** Captions for what's said, put on the caption track (replacing the
   *  last ones): the lines, in the clip's seconds, or null on failure. */
  /** Captions the clip (replacing earlier captions); `heard` gets the sound it decoded. */
  const runCaptions = async (heard?: (audio: Float32Array) => void, laughed?: (score: Float32Array) => void): Promise<CaptionLine[] | null> => {
    if (!source) return null
    setCapStatus({ kind: 'audio' })
    try {
      // (checked in the caption studio: taken as they are, nothing to listen
      // to, unless the auto edit wants the sound)
      const studio = handedCaptions(file)
      const audio = studio && !heard ? null : await speechAudio(source, trim.start, end)
      if (!audio && !studio) throw new Error('this clip has no sound')
      if (audio) heard?.(audio)
      // (a mock for trying the panel without the model: ?captions=mock; ?captions=show for a two-host talk)
      const mock = new URLSearchParams(location.search).get('captions')
      const chunks = studio
        ? studio.flatMap((c) => (c.timestamp[1]! > trim.start && c.timestamp[0] < end ? [{ ...c, timestamp: [Math.max(0, c.timestamp[0] - trim.start), c.timestamp[1]! - trim.start] as [number, number] }] : []))
        : mock === 'mock'
        ? [{ text: '大家好，欢迎来到我的频道，今天我们一起去海边看日落', timestamp: [0.2, 3.4] as [number, number] }, { text: 'Hello everyone and welcome back', timestamp: [3.6, 5.5] as [number, number] }]
        : mock === 'show'
          ? [
              { text: '你知道吗，', timestamp: [0.2, 0.9] as [number, number], voice: [1, 0, 0] },
              { text: '我昨天买彩票中了一百万！', timestamp: [0.95, 2.4] as [number, number], voice: [1, 0, 0], mood: 'HAPPY' },
              { text: '真的假的？！', timestamp: [2.6, 3.4] as [number, number], voice: [0, 1, 0] },
              { text: '哈哈哈哈笑死我了', timestamp: [3.6, 4.6] as [number, number], voice: [0, 1, 0.1] },
              { text: '行吧随便你', timestamp: [4.8, 5.8] as [number, number], voice: [1, 0.1, 0] },
            ]
          : await transcribe(audio!, capLang, (m) => {
              if (m.type === 'loading') setCapStatus({ kind: 'loading', progress: m.progress })
              else if (m.type === 'listening') setCapStatus({ kind: 'listening', progress: m.progress })
            }, laughed, capWho)
      const lines = captionLines(chunks, trim.start, end - trim.start)
      // who says each line: the head they wear, else an emoji per voice
      const an = analysisRef.current
      const ids = Object.fromEntries(cast.map((c) => [c.host, c.id])) as Record<Host, number>
      const face: HostFaceAt | null = an && cast.length ? (h, t) => (h in ids ? an.faceAt(ids[h], t) : null) : null
      const whos = capWho ? speakersOf(lines, face, castHosts) : []
      const made: Overlay[] = []
      for (const [line, l] of lines.entries()) {
        if (isFiller(l.text)) continue
        const mood = whos[line] ? moodOf(l) : null
        const who = whos[line] ? { who: whos[line], ...(mood ? { mood } : {}) } : {}
        const heard = l.mood || l.event ? { heard: { ...(l.mood ? { mood: l.mood } : {}), ...(l.event ? { event: l.event } : {}) } } : {}
        if (!capPop) {
          const src: OverlaySource = { type: 'text', text: l.text, style: 'subtitle', ...who }
          const im = await overlayImage(src)
          made.push({ id: newOverlayId(), src, ...im, x: 0.5, y: 0.86, w: Math.min(0.92, 0.045 / (im.ratio * aspect)), rot: 0, start: l.start, end: Math.min(end, l.end), animIn: 'none', animOut: 'none', loop: 'none', caption: true, line, ...heard })
          continue
        }
        // a few words at a time, popping in; key words (what the show's
        // emotions listen for) bigger and yellow
        for (const p of popPhrases(l)) {
          const hot = KEY_WORDS.some((w) => p.text.toLowerCase().includes(w))
          const src: OverlaySource = { type: 'text', text: p.text, style: hot ? 'punch-hot' : 'punch', ...who }
          const im = await overlayImage(src)
          const h = hot ? 0.095 : 0.08
          made.push({ id: newOverlayId(), src, ...im, x: 0.5, y: 0.8, w: Math.min(0.92, h / (im.ratio * aspect)), rot: 0, start: p.start, end: Math.min(end, p.end), animIn: 'pop', animOut: 'none', loop: 'none', caption: true, line, ...heard })
        }
      }
      dirty.current = true
      setOverlays((list) => [...list.filter((o) => !o.caption), ...made])
      setCapStatus({ kind: 'idle' })
      return lines
    } catch (e) {
      setCapStatus({ kind: 'error', message: (e as Error).message })
      return null
    }
  }
  const makeCaptions = async () => {
    const lines = await runCaptions()
    if (!lines) return
    showToast(lines.length ? `${lines.length} captions added — tap one to fix a word` : 'No speech found')
    renderSoon()
  }
  // (from the caption studio: its captions go on once the video is ready)
  const studioIn = useRef(false)
  useEffect(() => {
    if (phase !== 'ready' || studioIn.current || !handedCaptions(file)) return
    studioIn.current = true
    void makeCaptions()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])
  const setOverlayText = async (id: number, text: string, style: string) => {
    const o = overlays.find((x) => x.id === id)
    if (!o) return
    const src: OverlaySource = { type: 'text', text, style, ...(o.src.type === 'text' && o.src.who ? { who: o.src.who, ...(o.src.mood ? { mood: o.src.mood } : {}) } : {}) }
    const made = await overlayImage(src)
    // (the same height of letters, however long the words get)
    setOverlays((l) => l.map((x) => (x.id === id ? { ...x, src, ...made, w: Math.min(1.6, (x.w * x.ratio) / made.ratio) } : x)))
    dirty.current = true
  }  /** Gives the captions `which` picks a new speaker avatar (`to`; '' for
   *  none), keeping their letters the same height. */
  const setSpeaker = async (which: (o: Overlay) => boolean, to: string) => {
    const redo = new Map<number, Awaited<ReturnType<typeof overlayImage>> & { src: OverlaySource }>()
    for (const o of overlays) {
      if (!o.caption || o.src.type !== 'text' || !which(o)) continue
      const { who: _was, ...rest } = o.src
      const src: OverlaySource = to ? { ...rest, who: to } : rest
      redo.set(o.id, { src, ...(await overlayImage(src)) })
    }
    if (!redo.size) return
    dirty.current = true
    setOverlays((l) => l.map((x) => {
      const r = redo.get(x.id)
      return r ? { ...x, ...r, w: Math.min(1.6, (x.w * x.ratio) / r.ratio) } : x
    }))
    renderSoon()
  }
  const whoOf = (o: Overlay) => (o.src.type === 'text' ? o.src.who ?? '' : '')

  const duplicateOverlay = (id: number) => {
    const o = overlays.find((x) => x.id === id)
    if (!o) return
    const len = o.end - o.start
    const s0 = o.end + len <= (duration || 0) ? o.end : o.start
    const c: Overlay = { ...o, id: newOverlayId(), start: s0, end: s0 + len, y: s0 === o.start ? o.y + 0.06 : o.y, keys: o.keys?.map((k) => ({ ...k, t: k.t + s0 - o.start, y: s0 === o.start ? k.y + 0.06 : k.y })) }
    dirty.current = true
    setOverlays((l) => [...l, c])
    setSelOv(c.id)
    if (s0 !== o.start) seek(c.start + Math.min(0.5, len / 2))
  }
  const deleteOverlay = (id: number) => {
    dirty.current = true
    setOverlays((l) => l.filter((o) => o.id !== id))
    setSelOv(null)
    setPanel(null)
  }
  // (a panel closed: nothing picked any more)
  useEffect(() => {
    if (panel !== 'overlay') setSelOv(null)
  }, [panel])
  // (on the video now, where they are now)
  const onVideo = overlays.flatMap((o) => {
    const at = poseAt(o, time) && placeAt(o, time, faceAt)
    return at ? [{ ...o, ...at }] : []
  })
  useEffect(() => {
    if (panel !== 'sound') setSelSound(null)
    if (panel !== 'speed') setSelTime(null)
    if (panel !== 'comments') setSelDm(null)
    if (panel !== 'cut') setSelCut(null)
    if (panel !== 'scene') setSelScene(null)
  }, [panel])

  // ---- Scene effects ----
  /** A transition over the cut `[a, b]` (source seconds): its middle right
   *  on the jump, the part cut out skipped. */
  const transitionAt = (kind: SceneKind, [a, b]: Range, auto = false): SceneClip => {
    const len = SCENES.find((x) => x.id === kind)?.len ?? 0.7
    return { id: newSceneId(), kind, start: a - len / 2, end: b + len / 2, strength: 0.8, skip: [a, b], ...(auto ? { auto } : {}) }
  }
  const addScene = (kind: SceneKind) => {
    const len = SCENES.find((x) => x.id === kind)?.len ?? 2
    const start = Math.max(trim.start, Math.min(time, end - 0.2))
    // (a transition goes over the cut nearest the playhead, within a second)
    const near = SCENES.find((x) => x.id === kind)?.group === 'Transition' ? cuts.find(([a, b]) => time > a - 1 && time < b + 1) : undefined
    const c: SceneClip = near ? transitionAt(kind, near) : { id: newSceneId(), kind, start, end: Math.min(end, start + len), strength: 0.8 }
    dirty.current = true
    setScenes((l) => [...l, c])
    setSelScene(c.id)
    setPanel('scene')
    // (seen at once: a moment into it)
    seek(Math.min(c.end - 0.01, start + Math.min(0.3, len / 3)))
  }
  const updateScene = (id: number, patch: Partial<SceneClip>) => {
    dirty.current = true
    setScenes((l) => l.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }
  const selSceneClip = scenes.find((c) => c.id === selScene) ?? null
  // ---- Reference inserts ----
  const updateRef = (id: number, patch: Partial<RefSlot>) => {
    dirty.current = true
    setRefs((l) => l.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }
  /** A new empty place to insert a photo or a clip, at the playhead. */
  const addRef = () => {
    videoRef.current?.pause()
    const st = Math.min(Math.max(time, trim.start), Math.max(trim.start, end - 1))
    const r = newSlot('photo', st)
    r.end = Math.min(end, r.end)
    dirty.current = true
    setRefs((l) => [...l, r])
    setSelRef(r.id)
    setPanel('ref')
    renderSoon()
  }
  const selRefSlot = refs.find((r) => r.id === selRef) ?? null
  const REF_ROW: Record<RefSlot['kind'], [string, string]> = {
    photo: ['border border-dashed border-[#a3e635] bg-[#a3e635]/10 text-[#d9f99d]', 'bg-[#a3e635]/85 text-black'],
    film: ['border border-dashed border-[#f472b6] bg-[#f472b6]/10 text-[#fbcfe8]', 'bg-[#f472b6]/85 text-black'],
    mv: ['border border-dashed border-[#c084fc] bg-[#c084fc]/10 text-[#e9d5ff]', 'bg-[#c084fc]/85 text-black'],
  }

  // ---- Show kit: hosts, talk bubbles, insert cards ----
  const [editCard, setEditCard] = useState<{ id: number; card: CardSpec } | null>(null)
  /** Who's that host here: whoever wears that head, else (the show's usual
   *  pair) the leftmost face for the husky, the rightmost for the fox. */
  const hostPerson = (host: Host, at = time): number | null => {
    const boxes = analysisRef.current?.boxesAt(at) ?? []
    const worn = wornBy(host)
    if (worn !== null) return worn
    if (boxes.length < 2 || (host !== 'husky' && host !== 'fox')) return null
    const byX = [...boxes].sort((a, b) => a.box.x0 + a.box.x1 - (b.box.x0 + b.box.x1))
    return (host === 'husky' ? byX[0] : byX[byX.length - 1]).id
  }
  /** The person wearing that host's head effect, if anyone is. */
  const wornBy = (host: Host): number | null => analysisRef.current?.people.find((p) => paramsFor(p.id)?.effectId === HOST_EFFECT[host])?.id ?? null
  /** The show's hosts here: each animal head worn (one host per head, up
   *  to three), left to right by where its wearer sits. Their reactions,
   *  bubbles and the transitions' heads follow. */
  const castNow = (): { host: Host; id: number; x: number }[] => {
    const an = analysisRef.current
    if (!an) return []
    const seen = new Map<Host, { id: number; x: number }>()
    for (const p of an.people) {
      const host = hostOfEffect(paramsFor(p.id)?.effectId)
      if (!host || seen.has(host) || !p.spans.length) continue
      // (where they sit: their box a moment into each stretch they're in)
      const xs = p.spans.slice(0, 5).flatMap(([a, b]) => an.boxesAt((a + b) / 2).filter((x) => x.id === p.id).map((x) => (x.box.x0 + x.box.x1) / 2))
      seen.set(host, { id: p.id, x: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0.5 })
    }
    return [...seen].map(([host, v]) => ({ host, ...v })).sort((a, b) => a.x - b.x).slice(0, 3)
  }
  // (who wears what changes with the edit, and once the analysis is in)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cast = useMemo(castNow, [all, per, off, phase])
  const castHosts = cast.map((c) => c.host)
  hostsRef.current = castHosts
  /** Which side of the frame a host's things go: their corner, and the way
   *  their bubble's tail points (at them). By their seat when worn, else the
   *  usual pair's (husky left, fox right). */
  const sideOf = (host: Host): 'l' | 'm' | 'r' => {
    const c = cast.find((x) => x.host === host)
    if (!c) return host === 'husky' ? 'l' : 'r'
    if (cast.length === 1) return 'r'
    const i = cast.indexOf(c)
    return i === 0 ? 'l' : i === cast.length - 1 ? 'r' : 'm'
  }
  /** A talk bubble at `at`, over the host's head on the tail's side, following them. */
  const makeBubble = async (text: string, who: BubbleWho, tail: 'l' | 'r', at: number): Promise<Overlay | null> => {
    const src: OverlaySource = { type: 'text', text, style: who === 'bar' ? 'say-bar' : `say-${who}-${tail}` }
    let made
    try {
      made = await overlayImage(src)
    } catch {
      return null
    }
    const start = Math.min(Math.max(at, trim.start), Math.max(trim.start, end - 0.5))
    const len = who === 'bar' ? 2.5 : 1.6
    // its height, as a share of the frame's
    const hf = who === 'bar' ? 0.11 : 0.15
    const w = Math.min(0.5, hf / (made.ratio * aspect))
    const person = who === 'bar' ? null : hostPerson(who, start)
    const b = person !== null ? faceAt(person, start) : null
    let x = who === 'bar' ? 0.5 : { l: 0.3, m: 0.5, r: 0.7 }[sideOf(who)]
    let y = who === 'bar' ? 0.1 : 0.22
    if (b) {
      // above their head, to the side the tail comes from
      x = tail === 'l' ? b.x1 + w * 0.32 : b.x0 - w * 0.32
      y = b.y0 - (hf / 2) * 0.9
    }
    x = Math.min(1 - w / 2, Math.max(w / 2, x))
    y = Math.max(hf / 2 + 0.01, y)
    return {
      id: newOverlayId(),
      src,
      ...made,
      x,
      y,
      w,
      rot: 0,
      start,
      end: Math.min(end, start + len),
      animIn: who === 'bar' ? 'slide' : 'pop',
      animOut: who === 'bar' ? 'fade' : 'pop',
      loop: 'none',
      follow: b && person !== null ? followFrom(person, x, y, w, b) : null,
    }
  }
  const addBubble = async (text: string, who: BubbleWho, tail: 'l' | 'r') => {
    videoRef.current?.pause()
    const o = await makeBubble(text, who, tail, time)
    if (!o) return showToast("Couldn't add that")
    dirty.current = true
    setOverlays((l) => [...l, o])
    setSelOv(o.id)
    setPanel('overlay')
  }
  /** An emotion beat at `at` for a host: their reaction in their corner of
   *  the frame (the side they sit on; the middle one's at the bottom middle),
   *  a talk bubble over their head, the template's sounds and scene effect.
   *  `auto`: made by the auto edit. */
  const makeBeat = async (id: EmotionId, host: Host, at: number, say: string | null, auto: boolean) => {
    const side = sideOf(host)
    const e = emotion(id)
    const start = Math.min(Math.max(at, trim.start), Math.max(trim.start, end - 0.5))
    const ov: Overlay[] = []
    const art: OverlaySource = { type: 'art', id: `show-${host}-${id}` }
    try {
      const made = await overlayImage(art)
      const hf = 0.3
      const w = hf / (made.ratio * aspect)
      ov.push({ id: newOverlayId(), src: art, ...made, x: side === 'l' ? w / 2 + 0.02 : side === 'm' ? 0.5 : 1 - w / 2 - 0.02, y: 1 - hf / 2 - 0.03, w, rot: 0, start, end: Math.min(end, start + 2.2), animIn: 'pop', animOut: 'pop', loop: 'none', auto })
    } catch {
      // (no sticker: the rest still goes in)
    }
    const bubble = await makeBubble(say ?? e.say, host, side === 'r' ? 'r' : 'l', start + 0.15)
    if (bubble) ov.push({ ...bubble, auto })
    const snd: SoundClip[] = []
    for (const x of e.sounds) {
      const src: SoundSource = { type: 'lib', id: x.id }
      try {
        const buf = await soundBuffer(src)
        if (start + x.at < end) snd.push({ id: newSoundId(), src, start: start + x.at, length: buf.duration, volume: x.volume, auto })
      } catch {
        // (a sound that won't load is left out)
      }
    }
    const sc: SceneClip[] = [{ kind: e.scene.kind, at: 0, len: e.scene.len, strength: e.scene.strength }, ...(e.also ?? [])]
      .filter((x) => start + x.at < end)
      .map((x) => ({ id: newSceneId(), kind: x.kind, start: start + x.at, end: Math.min(end, start + x.at + x.len), strength: x.strength, auto }))
    return { ov, snd, sc }
  }
  const addBeat = async (id: EmotionId, host: Host) => {
    videoRef.current?.pause()
    const b = await makeBeat(id, host, time, null, false)
    dirty.current = true
    setOverlays((l) => [...l, ...b.ov])
    setSounds((l) => [...l, ...b.snd])
    setScenes((l) => [...l, ...b.sc])
    showToast(`${emotion(id).label}: sticker, bubble, ${b.snd.length} sound${b.snd.length === 1 ? '' : 's'} and ${b.sc.map((x) => sceneLabel(x.kind)).join(' + ')} added`)
    seek(Math.min(end - 0.01, time + 0.4))
  }
  // ---- Auto edit (the show: fixed camera, the two hosts in their heads) ----
  const [autoBusy, setAutoBusy] = useState<string | null>(null)
  // (what the auto edit is on, item by item, for the step guide)
  const [autoRun, setAutoRun] = useState<Omit<AutoRun, 'captions'> | null>(null)
  const autoAt = (at: number, note?: [number, string]) => setAutoRun((r) => r && { ...r, at, notes: note ? { ...r.notes, [note[0]]: note[1] } : r.notes })
  // the episode's best stretches, as 9:16 shorts to export (found by the auto edit)
  const [shorts, setShorts] = useState<Short[]>([])
  const [accountOpen, setAccountOpen] = useState(false)
  const signedInUser = useSyncExternalStore(subscribeAccount, currentUser)
  // who picks the moments: the on-device word lists, or Gemini reading the captions
  const [autoBrain, setAutoBrain] = useState<'rules' | 'gemini'>(() => (localStorage.getItem('glow_auto_brain') === 'gemini' ? 'gemini' : 'rules'))
  const chooseBrain = (b: 'rules' | 'gemini') => {
    setAutoBrain(b)
    localStorage.setItem('glow_auto_brain', b)
  }
  const autoBlocked = (): string | null => {
    if (!isDesktop) return 'Auto edit runs on a computer (it listens to the whole clip).'
    if (!fixedCam) return 'Turn on Fixed camera first (the show is shot from a fixed camera).'
    if (!cast.length) return 'Put an animal head on each host first (1–3 people, one head each).'
    return null
  }
  // the pauses the auto edit cut (cuts carry no mark of their own)
  const autoCuts = useRef<Range[]>([])
  const [autoCutPauses, setAutoCutPauses] = useState(() => localStorage.getItem('glow_auto_pauses') !== '0')
  const chooseCutPauses = (on: boolean) => {
    setAutoCutPauses(on)
    localStorage.setItem('glow_auto_pauses', on ? '1' : '0')
  }
  // the cold open the auto edit chose (null: none, or the person's own)
  const autoIntro = useRef(false)
  const [autoHook, setAutoHook] = useState(() => localStorage.getItem('glow_auto_hook') !== '0')
  const chooseHook = (on: boolean) => {
    setAutoHook(on)
    localStorage.setItem('glow_auto_hook', on ? '1' : '0')
  }
  const clearAuto = () => {
    setShorts([])
    dirty.current = true
    if (autoIntro.current) setIntro(null)
    autoIntro.current = false
    const made = autoCuts.current
    autoCuts.current = []
    if (made.length) setCuts((c) => c.filter(([a, b]) => !made.some(([x, y]) => Math.abs(a - x) < 1e-3 && Math.abs(b - y) < 1e-3)))
    setOverlays((l) => l.filter((o) => !o.auto))
    setSounds((l) => l.filter((c) => !c.auto))
    setScenes((l) => l.filter((c) => !c.auto))
    // (the places it marked and nobody filled yet)
    setRefs((l) => l.filter((r) => !r.auto || filled(r)))
  }
  /** Listens to the clip, captions it, finds the moments (what's said, who
   *  said it, gasps) and drops an emotion beat on each: all on their tracks,
   *  to change by hand. Running it again replaces what it made last time. */
  const runAutoEdit = async () => {
    const why = autoBlocked()
    const an = analysisRef.current
    if (why || !an) return showToast(why ?? 'Still analysing the clip')
    if (autoBrain === 'gemini' && !currentUser()) return setAccountOpen(true)
    videoRef.current?.pause()
    setAutoBusy('Listening and writing captions…')
    setAutoRun({ at: 0, notes: {}, gemini: autoBrain === 'gemini' })
    clearAuto()
    let sound: Sound | null = null
    let pcm: Float32Array | null = null
    const lines = await runCaptions(
      (audio) => {
        pcm = audio
        sound = soundOf(audio, trim.start)
      },
      // (laughs the model heard, where it could run)
      (score) => sound && (sound.laughs = laughsFrom(score, trim.start)),
    )
    if (!lines) {
      setAutoBusy(null)
      setAutoRun(null)
      return showToast("Couldn't caption the clip — see Captions")
    }
    setAutoBusy('Finding the moments…')
    autoAt(1, [0, zh ? `${lines.length} 句` : `${lines.length} lines`])
    const ids = Object.fromEntries(cast.map((c) => [c.host, c.id])) as Record<Host, number>
    const face: HostFaceAt = (h, t) => (h in ids ? an.faceAt(ids[h], t) : null)
    const moments = findMoments(lines, face, sound, { start: trim.start, end }, castHosts)
    let picks: Map<number, Pick> | null = null
    let plan: Plan | null = null
    let marks: Awaited<ReturnType<typeof askGemini>>['refs'] = []
    autoAt(autoBrain === 'gemini' && moments.length && source ? 2 : 3, [1, zh ? `${moments.length} 处` : `${moments.length} found`])
    if (autoBrain === 'gemini' && moments.length && source) {
      // the whole episode's sound, small, so Gemini listens to all of it (a few frames then: the request has a size limit)
      const heard = pcm ? await speechFile(pcm).catch(() => null) : null
      setAutoBusy(heard ? 'Gemini is listening to the whole episode…' : 'Gemini is watching the key moments…')
      try {
        const look = framed(moments, heard ? 8 : 24)
        const jpegs = await grabFrames(source, look.map((i) => moments[i].at))
        const res = await askGemini(moments, look.flatMap((i, k) => (jpegs[k] ? [{ moment: i, jpeg: jpegs[k]! }] : [])), heard ? { audio: heard.blob, t0: trim.start } : undefined, castHosts)
        picks = res.picks
        plan = res.plan
        marks = res.refs
      } catch (e) {
        showToast(`${(e as Error).message} — used the on-device picks instead`)
      }
    }
    const beats = beatsFrom(moments, picks)
    autoAt(3, picks ? [2, zh ? '已听完' : 'done'] : undefined)
    // (each joke from its setup to just after its punchline: never cut into)
    const kept: Range[] = plan ? [...plan.setups].map(([i, a]) => [a, moments[i].at + 2] as Range) : []
    // pauses nobody talks in, cut (keeping a breath each side)
    const said = (a: number, b: number) => lines.some((l) => l.start < b && l.end > a)
    // (from 0.6 s, as short videos cut them, keeping 0.15 s of breath each side), and um / uh lines
    const near = (a: number, b: number) => beats.some((x) => x.at > a - 0.5 && x.at < b + 0.5)
    // the stretches Gemini found dull, after listening (none on a joke)
    const dull = (plan?.dull ?? []).filter(([a, b]) => !near(a, b) && !kept.some(([x, y]) => a < y && b > x))
    const gaps: Range[] = !autoCutPauses ? [] : [
      ...(!sound ? [] : pauses(sound, 0.6).filter((p) => !said(p.start, p.end) && !near(p.start, p.end)).map((p) => [p.start + 0.15, p.end - 0.15] as Range)),
      ...lines.filter((l) => isFiller(l.text) && !near(l.start, l.end)).map((l) => [l.start, l.end] as Range),
      ...dull,
    ]
    // the strongest moment, played first as a hook (Gemini's pick, when it listened)
    const hook = autoHook ? (plan?.hook?.span ?? hookOf(moments, beats)) : null
    if (hook) {
      autoIntro.current = true
      setIntro([Math.max(trim.start, hook[0]), Math.min(end, hook[1])])
    }
    if (gaps.length) {
      autoCuts.current = gaps
      setCuts((c) => tidy([...c, ...gaps], trim.start, end))
    }
    autoAt(4, [3, zh ? `选了 ${beats.length} 个 · 剪 ${gaps.length} 处` : `${beats.length} picked · ${gaps.length} cuts`])
    const ov: Overlay[] = []
    const snd: SoundClip[] = []
    const sc: SceneClip[] = []
    // a sound cue at `at` (source seconds), marked as the auto edit's
    const sfx = async (id: string, at: number, volume: number) => {
      const src: SoundSource = { type: 'lib', id }
      try {
        const buf = await soundBuffer(src)
        if (at < end) snd.push({ id: newSoundId(), src, start: at, length: buf.duration, volume, auto: true })
      } catch {
        // (a sound that won't load is left out)
      }
    }
    if (hook) {
      // the cold open's title (shown only there), and the show's sting as the episode starts
      const say = plan?.hook?.title || hookText(lines, hook)
      const title = say ? await makeBubble(say, 'bar', 'l', hook[0]) : null
      if (title) ov.push({ ...title, x: 0.5, y: 0.14, start: Math.max(trim.start, hook[0]), end: Math.min(end, hook[1]), intro: true, auto: true })
      await sfx('disco-sting', trim.start, 0.6)
    }
    for (const b of beats) {
      const m = await makeBeat(b.emotion, b.host, b.at, b.say, true)
      ov.push(...m.ov)
      snd.push(...m.snd)
      // a reaction shot: push in on whoever reacts (the beat's own zooms
      // aim there too; no close-up over the beat's own camera move)
      const box = an.boxesAt(b.at).find((x) => x.id === ids[b.host])?.box
      const focus = box ? { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 } : undefined
      sc.push(...m.sc.map((x) => (x.kind === 'zoom3' && focus ? { ...x, focus } : x)))
      const t0 = m.sc[0]?.start ?? b.at
      if (focus && !m.sc.some((x) => SCENES.find((d) => d.id === x.kind)?.group === 'Camera')) {
        sc.push({ id: newSceneId(), kind: 'closeup', start: t0, end: Math.min(end, t0 + 1.6), strength: 0.8, auto: true, focus })
        // (with a soft whoosh as it moves in)
        await sfx('move-zoom-in', t0, 0.35)
      }
    }
    // a few seconds of mood music where the talk calls for it (fading in and out)
    const moods = moodMusic(lines, beats)
    for (const c of moods) {
      const n = snd.length
      await sfx(c.id, c.at, 0.4)
      if (snd[n]) snd[n] = { ...snd[n], fade: 0.6, length: Math.min(snd[n].length, end - c.at) }
    }
    // a transition (and a whoosh) where the talk breaks for longest: a
    // change of subject, at most one every 90 s; romantic or hype ones by
    // the music there
    const breaks = gaps.filter(([a, b]) => b - a >= 1).sort((x, y) => y[1] - y[0] - (x[1] - x[0]))
    const plain: SceneKind[] = ['tr-crash', 'tr-stripes', 'tr-burst', 'tr-pixel', 'tr-whip', 'tr-glitch']
    const done: Range[] = []
    // (where Gemini heard the subject change: the cut nearest each new topic, within 20 s)
    for (const t of plan?.topics ?? []) {
      const g = breaks.filter(([a]) => Math.abs(a - t.at) < 20).sort((x, y) => Math.abs(x[0] - t.at) - Math.abs(y[0] - t.at))[0]
      if (g && !done.some(([a]) => Math.abs(a - g[0]) < 60)) done.push(g)
    }
    if (!plan?.topics.length)
      for (const g of breaks) {
        if (done.some(([a]) => Math.abs(a - g[0]) < 90)) continue
        done.push(g)
      }
    done.sort((x, y) => x[0] - y[0])
    for (const [i, g] of done.entries()) {
      const cue = moods.find((c) => Math.abs(c.at - g[1]) < 15)?.id
      const kind: SceneKind = cue === 'bgm-romance' ? 'tr-heart' : cue === 'bgm-epic' ? 'tr-disco' : plain[i % plain.length]
      sc.push(transitionAt(kind, g, true))
      const len = SCENES.find((x) => x.id === kind)?.len ?? 0.7
      // (its whoosh in, and the hit at the cut for the loud ones)
      await sfx(kind === 'tr-glitch' ? 'digital-glitch-clear' : kind === 'tr-heart' ? 'wink-sparkle' : 'whoosh-medium-hard', g[0] - len / 2, 0.5)
      const hit = { 'tr-crash': 'boom-hit-strong', 'tr-burst': 'celebration-popper', 'tr-disco': 'disco-sting', 'tr-stripes': 'swish-hard' }[kind as string]
      if (hit) await sfx(hit, g[1], 0.6)
    }
    // a light pop under key words (not near a beat's own sounds, at most one per 6 s)
    let lastDing = -Infinity
    for (const l of lines) {
      if (isFiller(l.text)) continue
      for (const p of popPhrases(l)) {
        if (p.start - lastDing < 6 || beats.some((x) => Math.abs(x.at - p.start) < 1.5)) continue
        if (!KEY_WORDS.some((w) => p.text.toLowerCase().includes(w))) continue
        lastDing = p.start
        await sfx('pop-small-bubble', p.start, 0.4)
      }
    }
    // the places a photo, a film clip or a music video would help (Gemini's, else by words), on their own track to fill
    const refRules = { busy: beats.map((b) => b.at), cuts: gaps, end }
    const filledRefs = state.current.refs.filter(filled)
    const marked = (marks.length ? refsFromMarks(marks, moments, refRules) : refsByWords(lines, refRules)).filter((r) => !filledRefs.some((k) => r.start < k.end && r.end > k.start))
    dirty.current = true
    setOverlays((l) => [...l, ...ov])
    setSounds((l) => [...l, ...snd])
    setScenes((l) => [...l, ...sc])
    setRefs((l) => [...l, ...marked])
    setShorts(plan?.shorts.length ? plan.shorts : shortsOf(moments, beats, lines))
    setAutoBusy(null)
    setAutoRun(null)
    showToast(`Auto edit: ${lines.length} captions, ${beats.length} moments${gaps.length ? `, ${gaps.length - dull.length} pauses cut` : ''}${dull.length ? `, ${dull.length} dull stretches cut` : ''}${hook ? ', a cold open' : ''}${marked.length ? `, ${marked.length} place${marked.length === 1 ? '' : 's'} to insert a photo or clip (purple track)` : ''} — all on the tracks to change`)
    renderSoon()
  }
  const saveCard = async (card: CardSpec, editId?: number) => {
    let made
    try {
      made = await overlayImage({ type: 'card', card })
    } catch {
      return showToast("Couldn't make that card")
    }
    dirty.current = true
    if (editId !== undefined) {
      setOverlays((l) => l.map((o) => (o.id === editId ? { ...o, src: { type: 'card', card }, ...made } : o)))
      setEditCard(null)
      setSelOv(editId)
      setPanel('overlay')
      return
    }
    videoRef.current?.pause()
    const start = Math.min(Math.max(time, trim.start), Math.max(trim.start, end - 0.5))
    // the whole frame, cut to and back (no animation)
    const o: Overlay = { id: newOverlayId(), src: { type: 'card', card }, ...made, x: 0.5, y: 0.5, w: Math.max(1, 1 / (made.ratio * aspect)), rot: 0, start, end: Math.min(end, start + cardLen(card)), animIn: 'none', animOut: 'none', loop: 'none' }
    setOverlays((l) => [...l, o])
    setSelOv(o.id)
    setPanel('overlay')
    seek(start + Math.min(0.4, cardLen(card) / 2))
  }

  // ---- Moods: a matching text, sound and effect at once ----
  const applyMood = async (m: Mood) => {
    addScene(m.effects[0])
    await addSound({ type: 'lib', id: m.sounds[0] })
    await addOverlay({ type: 'text', text: moodSample(m), style: m.text[0] })
  }

  // ---- Parts cut out ----
  const addCut = () => {
    const a = Math.max(trim.start, Math.min(time, end - 0.3))
    const b = Math.min(end, a + Math.min(2, Math.max(0.3, (end - trim.start) * 0.15)))
    const next = tidy([...cuts, [a, b]], trim.start, end)
    dirty.current = true
    setCuts(next)
    setSelCut(next.findIndex(([x, y]) => a >= x && a < y))
    setPanel('cut')
    videoRef.current?.pause()
  }
  const changeCut = (i: number, a: number, b: number) => {
    dirty.current = true
    setCuts((l) => l.map((c, j) => (j === i ? ([a, b] as Range) : c)))
    seek(Math.abs(a - (cuts[i]?.[0] ?? a)) > 1e-4 ? a : b)
  }
  const restoreCut = (i: number) => {
    dirty.current = true
    setCuts((l) => l.filter((_, j) => j !== i))
    setSelCut(null)
    setPanel(null)
  }
  // (overlapping after a drag: merged once it's let go)
  const settleCuts = () => setCuts((l) => {
    const t = tidy(l, trim.start, end)
    return t.length === l.length && t.every((c, i) => c[0] === l[i][0] && c[1] === l[i][1]) ? l : t
  })

  // ---- Comments ----
  const addComments = (lines: string[]) => {
    const start = Math.max(trim.start, Math.min(time, end - 0.5))
    const times = spreadTimes(lines.length, start, 1)
    const list = lines.map((text, i) => ({ id: newDanmakuId(), text, start: Math.min(times[i], Math.max(start, end - 0.3)), ...dmStyle }))
    dirty.current = true
    setDanmaku((l) => [...l, ...list])
    renderSoon()
  }
  const updateComment = (id: number, patch: Partial<Danmaku>) => {
    dirty.current = true
    setDanmaku((l) => l.map((d) => (d.id === id ? { ...d, ...patch } : d)))
  }
  const selComment = danmaku.find((d) => d.id === selDm) ?? null

  // ---- Sounds ----
  const addSound = async (src: SoundSource) => {
    let buf: AudioBuffer
    try {
      buf = await soundBuffer(src)
    } catch {
      showToast("Couldn't read that sound")
      return
    }
    const c: SoundClip = { id: newSoundId(), src, start: Math.max(trim.start, Math.min(time, end - 0.1)), length: buf.duration, volume: 1 }
    dirty.current = true
    setSounds((l) => [...l, c])
    setSelSound(c.id)
    setPanel('sound')
  }
  const updateSound = (id: number, patch: Partial<SoundClip>) => {
    dirty.current = true
    setSounds((l) => l.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }
  const selSoundClip = sounds.find((c) => c.id === selSound) ?? null
  const changeVolume = (v: number) => {
    dirty.current = true
    setVolume(v)
    audioRef.current ??= videoRef.current ? new PreviewAudio(videoRef.current) : null
    audioRef.current?.setVolume(v)
  }
  // (sound effects changed while playing: heard as they are now)
  useEffect(() => {
    const v = videoRef.current
    if (v && !v.paused) startSounds(v.currentTime)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sounds, music, pace])

  // ---- Background music ----
  const pickMusic = async (f: File) => {
    setMusicBusy(true)
    try {
      const src: SoundSource = { type: 'file', blob: f, name: f.name }
      const buf = await soundBuffer(src)
      const { beats, bpm } = findBeats(buf)
      dirty.current = true
      setMusic({ id: newSoundId(), src, start: 0, length: buf.duration, volume: music?.volume ?? 0.8, offset: 0, fade: music?.fade ?? 1.5, beats, bpm })
    } catch {
      showToast("Couldn't read that music")
    } finally {
      setMusicBusy(false)
    }
  }
  // ---- Speed, stills, backwards ----
  const selSpeed = selTime?.kind === 'speed' ? (speeds.find((x) => x.id === selTime.id) ?? null) : null
  const selFreeze = selTime?.kind === 'freeze' ? (freezes.find((x) => x.id === selTime.id) ?? null) : null
  const addSpeed = (rate: number, reverse = false) => {
    const at = Math.max(trim.start, Math.min(time, end - MIN_SPEED_LEN))
    const inside = speeds.find((x) => at >= x.start && at < x.end)
    if (inside) {
      updateSpeed(inside.id, { rate, reverse: reverse || inside.reverse })
      setSelTime({ kind: 'speed', id: inside.id })
      return
    }
    const next = speeds.filter((x) => x.start > at).reduce((m, x) => Math.min(m, x.start), end)
    const len = reverse ? Math.min(1.5, REVERSE_MAX) : 2
    const sp: Speed = { id: newTimeId(), start: at, end: Math.min(next, at + len), rate, reverse }
    if (sp.end - sp.start < MIN_SPEED_LEN) return showToast('No room here — move the playhead')
    dirty.current = true
    setSpeeds((l) => tidySpeeds([...l, sp]))
    setSelTime({ kind: 'speed', id: sp.id })
  }
  const updateSpeed = (id: number, patch: Partial<Speed>) => {
    dirty.current = true
    setSpeeds((l) => {
      const others = l.filter((x) => x.id !== id)
      const me = l.find((x) => x.id === id)
      if (!me) return l
      const n = { ...me, ...patch }
      // (not over its neighbours; backwards: 3 s at most)
      const lo = others.filter((x) => x.end <= me.start + 1e-6).reduce((m, x) => Math.max(m, x.end), 0)
      const hi = others.filter((x) => x.start >= me.end - 1e-6).reduce((m, x) => Math.min(m, x.start), duration)
      const len = Math.min(n.end - n.start, n.reverse ? REVERSE_MAX : Infinity, hi - lo)
      n.start = Math.max(lo, Math.min(n.start, hi - len))
      n.end = n.start + Math.max(MIN_SPEED_LEN, len)
      return [...others, n].sort((a, b) => a.start - b.start)
    })
  }
  const addFreeze = () => {
    const f: Freeze = { id: newTimeId(), at: Math.max(trim.start, Math.min(time, end - 0.05)), hold: 1.5 }
    dirty.current = true
    setFreezes((l) => [...l, f])
    setSelTime({ kind: 'freeze', id: f.id })
  }
  const updateFreeze = (id: number, patch: Partial<Freeze>) => {
    dirty.current = true
    setFreezes((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  }
  const beats = useMemo(() => (music && duration ? beatTimes(music, timeMap) : []), [music, timeMap, duration])
  // An effect on every beat (or every 2nd, 4th) of the music.
  const sceneOnBeats = (kind: SceneKind, every: number) => {
    const len = kind === 'shake' ? 0.3 : kind === 'flash' ? 0.18 : 0.25
    const add: SceneClip[] = []
    for (let i = 0; i < beats.length; i += every) {
      const b = beats[i]
      if (b < trim.start || b + 0.05 > end) continue
      add.push({ id: newSceneId(), kind, start: b, end: Math.min(end, b + len), strength: kind === 'flash' ? 0.6 : 0.8 })
    }
    if (!add.length) return
    dirty.current = true
    setScenes((l) => [...l, ...add])
    showToast(`${sceneLabel(kind)} on ${add.length} beats`)
    renderSoon()
  }
  const renderSoon = () => setTimeout(() => videoRef.current?.paused && renderNow(), 30)

  // ---- The step guide (import → captions → AI edit → polish → export) ----
  const zh = useZh()
  const [guideOn, setGuideOn] = useState(() => localStorage.getItem('glow_step_guide') !== '0')
  const toggleGuide = () => {
    localStorage.setItem('glow_step_guide', guideOn ? '0' : '1')
    setGuideOn(!guideOn)
    // (turned back on: the tips again too)
    if (!guideOn) seeTips([])
  }
  // first-time tips, one per step, until "Got it"
  const [tipsSeen, setTipsSeen] = useState<number[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('glow_tips_seen') ?? '[]')
    } catch {
      return []
    }
  })
  const seeTips = (l: number[]) => {
    setTipsSeen(l)
    localStorage.setItem('glow_tips_seen', JSON.stringify(l))
  }
  const TIPS: [string, string][] = [
    ['Tap Set up: say what kind of video it is, how many hosts, and pick a head for each.', '点「设置」：选拍摄方式和几位主持人，再给每人选兽头。'],
    ['Captions come out in the language spoken, word by word. Skip it and the AI edit makes them anyway.', '字幕会按说的语言逐词弹出。跳过也行，AI 剪辑会顺便做。'],
    ['The AI edit reads the whole episode first, then cuts. You can change everything it adds afterwards.', 'AI 会先通读整集再动剪刀，加的东西之后都能改。'],
    ['Tap any block on the timeline to change or delete it. Undo is right above the timeline.', '点时间线上任意一块就能换掉或删掉，时间线上方有撤销。'],
    ['Export the whole video here. The 9:16 shorts the AI picked are in AI edit.', '在这里导出完整版。AI 挑的 9:16 竖屏短片在 AI 剪辑面板里。'],
  ]
  const [stepPick, setStepPick] = useState<number | null>(null)
  const [moreTools, setMoreTools] = useState(false)
  const [skipped, setSkipped] = useState<boolean[]>([])
  const [polished, setPolished] = useState(false)
  const autoMade = overlays.some((o) => o.auto) || sounds.some((c) => c.auto) || scenes.some((c) => c.auto) || autoCuts.current.length > 0 || autoIntro.current
  const needHead = fixedCam ? people.filter((p) => !off[p.id] && !hostOfEffect(paramsFor(p.id)?.effectId)) : []
  const stepDone = [
    phase === 'ready' && (!fixedCam || (cast.length > 0 && needHead.length === 0)),
    !!skipped[1] || overlays.some((o) => o.caption),
    !!skipped[2] || (autoMade && !autoRun),
    polished,
    !!exported,
  ]
  // (a step finished: on to the first one still open)
  const doneKey = stepDone.join()
  useEffect(() => setStepPick(null), [doneKey])
  const step = autoRun ? 2 : stepPick ?? Math.max(0, stepDone.indexOf(false) === -1 ? 4 : stepDone.indexOf(false))
  const skipStep = (i: number) => setSkipped((l) => Object.assign([...l], { [i]: true }))
  /** Step 1: the hosts are whoever is on screen most; the rest left as is. */
  const chooseHosts = (n: number) => {
    const time = (q: PersonInfo) => q.spans.reduce((t, [a, b]) => t + b - a, 0)
    const keep = new Set([...people].sort((a, b) => time(b) - time(a)).slice(0, n).map((q) => q.id))
    dirty.current = true
    setOff(Object.fromEntries(people.map((q) => [q.id, !keep.has(q.id)])))
  }
  const run: AutoRun | null = autoRun && {
    ...autoRun,
    captions: capStatus.kind === 'loading' ? (0.3 * capStatus.progress) / 100 : capStatus.kind === 'listening' ? 0.3 + (0.7 * (capStatus.progress ?? 0)) / 100 : 0,
  }
  const guide: { hint: string; action?: StepAction; skip?: () => void } = (() => {
    const t = (en: string, cn: string) => (zh ? cn : en)
    switch (step) {
      case 0:
        return {
          hint: !fixedCam
            ? t('Regular video: animal heads are optional.', '普通视频：兽头可戴可不戴。')
            : needHead.length
              ? t(`${needHead.length === 1 ? '1 host still needs' : `${needHead.length} hosts still need`} an animal head.`, `还有 ${needHead.length} 位主持人没戴兽头。`)
              : cast.length
                ? t('Every host has a head.', '主持人都戴好兽头了。')
                : t('A fixed-camera show: every host wears an animal head.', '固定机位节目：每位主持人都要戴兽头。'),
          action: { label: t('Set up', '设置'), onClick: () => setPanel('setup') },
        }
      case 1:
        if (!isDesktop) return { hint: t('Captions are made on a computer.', '字幕要在电脑上做。'), skip: () => skipStep(1) }
        return {
          hint:
            capStatus.kind === 'listening' || capStatus.kind === 'loading' || capStatus.kind === 'audio'
              ? t('Listening and writing captions…', '正在听整集、写字幕…')
              : t('Captions in whatever language is spoken, word by word.', '说什么语言就出什么字幕，逐词弹出。'),
          action: { label: t('Captions', '做字幕'), onClick: () => setPanel('captions') },
          skip: () => skipStep(1),
        }
      case 2: {
        const why = autoBlocked()
        return {
          hint: autoBusy ?? why ?? t('Reads the whole episode, finds the laughs, adds reactions, cuts and transitions.', '通读整集、找笑点，自动加反应、剪辑和转场。'),
          action: {
            label: t('Run AI edit', '开始 AI 剪辑'),
            disabled: !!why || !!autoBusy,
            onClick: () => {
              setPanel(null)
              void runAutoEdit()
            },
          },
          skip: () => skipStep(2),
        }
      }
      case 3:
        return {
          hint: t('Watch it through. Tap a block on the timeline to change or delete it.', '看一遍，不满意就点时间线上的块，换掉或删掉。'),
          action: {
            label: t('Looks good', '满意了'),
            onClick: () => {
              setPanel(null)
              setPolished(true)
            },
          },
        }
      default:
        return {
          hint: exported ? t('Exported. Change anything and export again.', '导出好了，改完可以再导一次。') : t('Pick the size; the sound is set to short-video loudness.', '选好尺寸就行，音量会自动调到短视频标准。'),
          action: { label: t('Export', '导出'), onClick: () => openExportSheet(), disabled: !!exporting },
        }
    }
  })()

  // ---- Export ----
  // The last export stays on disk (a long one is gigabytes) until the next
  // one starts, or the editor closes.
  const lastExport = useRef<Blob | null>(null)
  useEffect(() => () => void removeTemp(lastExport.current), [])
  const openExportSheet = () => {
    setExportSheet(true)
    freeSpace().then(setSpace, () => setSpace(null))
  }
  // (what the cut keeps)
  const cutInfo = srcInfo ? { ...srcInfo, duration: Math.max(0.05, timeMap.duration / pace) } : null
  const plan = cutInfo ? planExport(cutInfo, { size: outSize, fps: outFps, bitrate: outRate }) : null

  /** Exports the edit, or one short of it, 9:16 (`short`). */
  const startExport = async (short?: Short) => {
    const an = analysisRef.current
    if (!an || !source) return
    setExportSheet(false)
    videoRef.current?.pause()
    if (!canExportVideo()) {
      showToast('Exporting needs a newer browser')
      return
    }
    // Every effect anyone wears, ready before the first frame goes out.
    if (anyEffect) await Promise.all(an.people.map((p) => paramsFor(p.id)).flatMap((q, i) => (q && q.effectId !== 'none' ? [prepareEffect(q.effectId, `p${an.people[i].id}`)] : []))).catch(() => {})
    const ac = new AbortController()
    exportAbort.current = ac
    setExporting({ progress: 0, started: performance.now() })
    // (the tracks left out stay out)
    const snapshot = keptTracks({ ...state.current })
    // The sounds, ready to mix in.
    const soundBufs: { clip: SoundClip; buf: AudioBuffer }[] = []
    for (const clip of snapshot.sounds) {
      try {
        soundBufs.push({ clip, buf: await soundBuffer(clip.src) })
      } catch {
        // (a sound that can't be read is left out)
      }
    }
    if (snapshot.music) {
      try {
        soundBufs.push({ clip: musicClip(snapshot.music, snapshot.timeMap, snapshot.overlays, snapshot.sounds), buf: await soundBuffer(snapshot.music.src) })
      } catch {
        showToast("Couldn't read the music, so it's left out")
      }
    }
    // a film clip's or music video's own sound, over the talk (dipped under it)
    const refDips: { start: number; end: number; level: number }[] = []
    for (const r of snapshot.refs) {
      const m = r.media
      if (m?.type !== 'video' || r.sound === 'voice') continue
      try {
        const src: SoundSource = { type: 'file', blob: m.blob, name: m.name }
        soundBufs.push({ clip: { id: -r.id, src, start: r.start, length: r.end - r.start, volume: 1, offset: m.in, fade: 0.15 }, buf: await soundBuffer(src) })
        refDips.push({ start: r.start, end: r.end, level: r.sound === 'ref' ? 0 : DUCK_LEVEL })
      } catch {
        // (a clip without sound: the talk carries on)
      }
    }
    const release = holdScreenOn()
    await removeTemp(lastExport.current)
    lastExport.current = null
    try {
      let shown = 0
      const onProgress = (p: number) => {
        const now = performance.now()
        if (now - shown < 250) return
        shown = now
        setExporting((e) => (e ? { ...e, progress: p } : e))
      }
      // (a short: its span, the hosts stacked where they sit through it)
      const seen = (host: Host) => {
        const id = wornBy(host)
        const out: { x0: number; y0: number; x1: number; y1: number }[] = []
        if (short && id != null) for (let t = short.start; t < short.end; t += 1) {
          const b = an.boxesAt(t).find((x) => x.id === id)?.box
          if (b) out.push(b)
        }
        return out
      }
      // (and its own title for its first seconds, in place of the cold open's)
      const title = short?.title ? await makeBubble(short.title, 'bar', 'l', short.start) : null
      const overlays = !short ? snapshot.overlays : [...snapshot.overlays.filter((o) => !o.intro), ...(title ? [{ ...title, x: 0.5, y: 0.1, start: short.start, end: Math.min(short.end, short.start + 3.5), intro: true }] : [])]
      const res = await exportVideo(source, an, (id) => paramsFor(id, snapshot), snapshot.all, { size: outSize, fps: outFps, bitrate: outRate, quality }, onProgress, ac.signal, {
        ...(short ? { vertical: verticalOf((castHosts.length ? castHosts : (['husky', 'fox'] as Host[])).map(seen), aspect) } : {}),
        trim: short ? { start: short.start, end: short.end } : snapshot.trim,
        overlays,
        cuts: snapshot.cuts,
        danmaku: snapshot.placed,
        audio: { volume: snapshot.volume, sounds: soundBufs, cuts: snapshot.cuts, dips: refDips },
        refs: snapshot.refs,
        scenes: snapshot.scenes,
        hosts: castHosts,
        dialogue: dialogueRef.current,
        speeds: snapshot.speeds,
        freezes: snapshot.freezes,
        intro: !short && snapshot.timeMap.intro ? [snapshot.timeMap.intro.s0, snapshot.timeMap.intro.s1] : null,
        loudness: true,
        pace: snapshot.pace,
        faceAt,
      })
      lastExport.current = res.blob
      if (res.frames.written !== null && res.frames.written !== res.frames.expected) console.warn(`Export: ${res.frames.expected} frames sent, ${res.frames.written} in the file`)
      setExported(res)
      dirty.current = false
    } catch (e) {
      if (!ac.signal.aborted) showToast((e as Error).message || 'Export failed')
    } finally {
      release()
      setExporting(null)
      exportAbort.current = null
      renderNow()
    }
  }

  // (the edits are kept on this device: saved now, in case the last change
  // hasn't been yet)
  const leave = () => {
    if (dirty.current && source && phase === 'ready') void saveDraft(source, draftEdits(), thumbRef.current)
    onClose()
  }

  // ---- Layout ----
  const topInset = 'max(0.75rem, env(safe-area-inset-top))'
  const bottomH = useRef(0)
  if (!panel && bottomBox.height) bottomH.current = bottomBox.height
  const ready = phase === 'ready'
  const eta = exporting && exporting.progress > 0.01 ? ((performance.now() - exporting.started) / exporting.progress) * (1 - exporting.progress) : null
  const analyzeEta = phase === 'analyzing' && progress > 0.02 && analyzeStart ? ((performance.now() - analyzeStart) / progress) * (1 - progress) : null

  const beauty = beautyItems(current, setKey)
  const shape = shapeItems(current, setKey)
  const bgToggle = (
    <BgProtectToggle
      on={current.protectBackground}
      disabled={!anyFaces}
      onChange={(on) => {
        saveBgProtect(on)
        editTarget((p) => ({ ...p, protectBackground: on }))
      }}
    />
  )
  const targetName = target === 'all' ? 'Everyone' : `Person ${target}`

  return (
    <div className="fg-app-viewport z-30 select-none">
      {url && (
        <video
          ref={videoRef}
          src={url}
          playsInline
          preload="auto"
          className="hidden"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget
            setDuration(v.duration)
            if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight)
          }}
          onLoadedData={() => renderNow()}
          onDurationChange={(e) => setDuration(e.currentTarget.duration)}
          onSeeked={(e) => {
            setTime(e.currentTarget.currentTime)
            renderNow()
          }}
          onPlay={(e) => {
            if (quiet.current.play > 0) {
              quiet.current.play--
              return
            }
            setPlaying(true)
            startSounds(e.currentTarget.currentTime)
          }}
          onPause={(e) => {
            if (quiet.current.pause > 0) {
              quiet.current.pause--
              return
            }
            audioRef.current?.stop()
            setPlaying(false)
            setTime(e.currentTarget.currentTime)
            renderNow()
          }}
          onEnded={() => setPlaying(false)}
        />
      )}

      {/* Preview */}
      <div ref={previewRef} className="absolute inset-x-0 flex items-center justify-center" style={{ top: `calc(${topInset} + 3.25rem)`, bottom: bottomH.current || bottomBox.height }}>
        <div
          className="relative"
          style={{ width: fit.width, height: fit.height }}
          onClick={(e) => {
            if (layerTouched.current) {
              layerTouched.current = false
              return
            }
            if (!ready || panel) return
            // (a tap on text or a sticker picks it)
            const r = e.currentTarget.getBoundingClientRect()
            const hit = !playing && hitSticker(onVideo, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width, r.height)
            if (hit) pickOverlay(hit.id)
            else togglePlay()
          }}
        >
          <canvas ref={displayRef} className="block w-full h-full rounded-md" />
          {ready && !playing && !showBefore && (
            <div className="absolute inset-0">
              {tags.map((t) => {
                const sel = target === t.id
                const c = colorOf(t.id)
                const pad = 0.12
                const w = t.x1 - t.x0
                const h = t.y1 - t.y0
                return (
                  <button
                    key={t.id}
                    data-keep-panel
                    aria-label={`Edit Person ${t.id}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      pickPerson(t.id)
                    }}
                    className="absolute rounded-[28%] transition"
                    style={{
                      left: `${(t.x0 - w * pad) * 100}%`,
                      top: `${(t.y0 - h * pad) * 100}%`,
                      width: `${w * (1 + 2 * pad) * 100}%`,
                      height: `${h * (1 + 2 * pad) * 100}%`,
                      border: `${sel ? 2.5 : 1.5}px ${off[t.id] ? 'dashed' : 'solid'} ${c}`,
                      boxShadow: sel ? `0 0 0 3px ${c}33, 0 0 18px ${c}55` : undefined,
                      opacity: target === 'all' || sel ? 1 : 0.55,
                    }}
                  >
                    <span className="absolute left-1/2 -translate-x-1/2 -top-[22px] px-1.5 h-[18px] rounded-full text-[10.5px] font-bold text-black flex items-center whitespace-nowrap" style={{ background: c }}>
                      {t.id}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
          {ready && !playing && !showBefore && onVideo.length > 0 && (panel === 'overlay' || panel === 'text' || panel === 'stickers') && (
            <div data-keep-panel className="absolute inset-0">
              <StickerLayer
                stickers={onVideo}
                selectedId={selOv}
                width={fit.width}
                height={fit.height}
                onSelect={(id) => {
                  if (id === null && selOv === null) return
                  layerTouched.current = true
                  setSelOv(id)
                  setPanel(id === null ? null : 'overlay')
                }}
                onUpdate={(id, patch) => moveKeyed(id, patch)}
                onDelete={(id) => {
                  layerTouched.current = true
                  deleteOverlay(id)
                }}
              />
            </div>
          )}
          {ready && !playing && tags.length === 0 && !panel && (
            <span className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white pointer-events-none">
              <IconPlay className="w-7 h-7 ml-0.5" />
            </span>
          )}
        </div>
      </div>

      <div className="absolute top-0 inset-x-0 h-24 bg-gradient-to-b from-black/60 to-transparent pointer-events-none" />

      {/* Top bar */}
      <div className="absolute inset-x-0 flex items-center justify-between px-3 z-10" style={{ top: topInset }}>
        <button aria-label={tr('Close the video editor')} onClick={leave} className="h-10 w-10 rounded-full bg-black/40 backdrop-blur-md text-white flex items-center justify-center">
          <IconClose className="w-5 h-5" />
        </button>
        <span className="text-white text-[13px] font-semibold">{tr('Edit video')}</span>
        <div className="flex items-center gap-2">
          <button
            aria-label={zh ? '分步引导' : 'Step guide'}
            aria-pressed={guideOn}
            onClick={toggleGuide}
            className={`h-10 w-10 rounded-full backdrop-blur-md flex items-center justify-center text-[15px] font-semibold ${guideOn ? 'bg-primary/25 text-primary' : 'bg-black/40 text-white'}`}
          >
            ?
          </button>
          <button
            aria-label={tr('Hold to compare with the original')}
            disabled={!ready}
            onPointerDown={() => setShowBefore(true)}
            onPointerUp={() => setShowBefore(false)}
            onPointerLeave={() => setShowBefore(false)}
            onPointerCancel={() => setShowBefore(false)}
            onContextMenu={(e) => e.preventDefault()}
            style={{ touchAction: 'none' }}
            className={`h-10 w-10 rounded-full backdrop-blur-md flex items-center justify-center disabled:opacity-40 ${showBefore ? 'bg-primary text-black' : 'bg-black/40 text-white'}`}
          >
            <IconCompare className="w-5 h-5" />
          </button>
          <button onClick={openExportSheet} disabled={!ready || !!exporting} className="h-10 px-4 rounded-full bg-primary text-black text-[13px] font-semibold disabled:opacity-40">
            {tr('Export')}
          </button>
        </div>
      </div>
      {(ready || phase === 'analyzing') && !exporting && !panel && (
        <div className={`absolute inset-x-0 ${ready ? 'z-10' : 'z-30'}`} style={{ top: `calc(${topInset} + 3.25rem)` }}>
          {!guideOn ? (
            ready && <StepPill zh={zh} step={step} onOpen={toggleGuide} />
          ) : !ready ? (
            <StepGuide zh={zh} step={0} done={[]} onStep={() => {}} hint={zh ? '正在找画面里的人，找完就能选兽头。' : 'Finding the people; then you pick their heads.'} />
          ) : (
            <>
              <StepGuide zh={zh} step={step} done={stepDone} onStep={setStepPick} hint={guide.hint} action={run ? undefined : guide.action} skip={run ? undefined : guide.skip}>
                {run && <AutoProgress zh={zh} run={run} />}
              </StepGuide>
              {!run && !tipsSeen.includes(step) && <Tip zh={zh} text={zh ? TIPS[step][1] : TIPS[step][0]} onDone={() => seeTips([...tipsSeen, step])} />}
            </>
          )}
        </div>
      )}
      {showBefore && (
        <div className="absolute left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-[11px] font-semibold text-white" style={{ top: `calc(${topInset} + 3.25rem)` }}>
          {tr('Original')}
        </div>
      )}

      {accountOpen && <AccountSheet why={zh ? 'Gemini 自动剪辑运行要花一点钱（按实际用量扣 Flux Tokens），所以要先登录。' : 'The Gemini auto edit costs a little to run (charged by actual usage in Flux Tokens), so it needs an account.'} onClose={() => setAccountOpen(false)} />}
      {toast && (
        <div key={toast.key} className="fg-toast absolute left-1/2 z-30 flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/75 backdrop-blur-md text-xs font-medium text-white" style={{ top: '42%' }}>
          <IconCheck className="w-3.5 h-3.5 text-primary" />
          {tr(toast.text)}
        </div>
      )}

      {/* Analysis */}
      {(phase === 'preparing' || phase === 'analyzing') && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
          <div className="w-[min(320px,86vw)] rounded-2xl bg-black/70 border border-white/10 px-5 py-5 text-center">
            <IconPeople className="w-7 h-7 text-primary mx-auto mb-3" />
            <p className="text-white text-[14px] font-semibold">{tr(phase === 'preparing' ? 'Opening video…' : 'Finding the people in your video…')}</p>
            <p className="text-white/55 text-[11.5px] mt-1 mb-4">{tr('Each person gets their own retouch and effects, tracked through every frame. This runs on your device.')}</p>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <div className="flex justify-between text-[11px] text-white/60 mt-2 tabular-nums">
              <span>
                {Math.round(progress * 100)}%{analyzeEta !== null && analyzeEta > 20_000 ? tr(' · {0} left', [fmtLeft(analyzeEta / 1000)]) : ''}
              </span>
              <span>
                {tr(found === 1 ? '{0} person found' : '{0} people found', [found])}
              </span>
            </div>
            <div className="mt-4 pt-3.5 border-t border-white/10 text-left">
              <button role="switch" aria-checked={fixedCam} aria-label={tr('Fixed camera')} onClick={() => chooseFixedCam(!fixedCam)} className="w-full flex items-center justify-between gap-3 text-left">
                <span>
                  <span className="block text-white text-[12.5px] font-semibold">{tr('Fixed camera')}</span>
                  <span className="block text-white/50 text-[11px] leading-snug mt-0.5">{tr('Interviews, talk shows: people stay in their seats — one camera, or cut between several. Fewer mix-ups between people; effects stay on, steady, through a turned head or a hand in front of the face.')}</span>
                </span>
                <span className={`relative w-9 h-[22px] flex-shrink-0 rounded-full transition ${fixedCam ? 'bg-primary' : 'bg-white/20'}`}>
                  <span className={`absolute top-[3px] w-4 h-4 rounded-full bg-white shadow transition-all ${fixedCam ? 'left-[17px]' : 'left-[3px]'}`} />
                </span>
              </button>
            </div>
            <button onClick={onClose} className="mt-4 h-9 px-4 rounded-full bg-white/10 text-white text-[12px] font-semibold">
              {tr('Cancel')}
            </button>
          </div>
        </div>
      )}
      {phase === 'error' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70">
          <div className="w-[min(320px,86vw)] rounded-2xl bg-black/70 border border-white/10 px-5 py-5 text-center">
            <IconError className="w-7 h-7 text-danger mx-auto mb-3" />
            <p className="text-white text-[14px] font-semibold mb-1">{tr('Can\'t edit this video')}</p>
            <p className="text-white/60 text-[12px] mb-4">{error}</p>
            <button onClick={onClose} className="h-10 px-5 rounded-full bg-white/10 text-white text-sm font-semibold">
              {tr('Close')}
            </button>
          </div>
        </div>
      )}

      {/* Bottom: panel, timeline, people, tools */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-stretch">
        {panel && ready && (
          <div ref={panelRef} key={panel + lookKey} className="fg-panel max-h-[52dvh] overflow-y-auto overscroll-contain rounded-t-[22px] bg-black/55 backdrop-blur-xl border-t border-white/10 px-3.5 pt-3 pb-1">
            {panel === 'text' && <StickerPanel key="text" title={tr('Text')} initialTab="text" count={overlays.length} onAdd={addFromPanel} onClearAll={() => {
              dirty.current = true
              setOverlays([])
            }} />}
            {panel === 'stickers' && <StickerPanel key="stickers" count={overlays.length} onAdd={addFromPanel} onClearAll={() => {
              dirty.current = true
              setOverlays([])
            }} />}
            {panel === 'comments' && (
              <DanmakuPanel
                key={selDm ?? 'new'}
                count={danmaku.length}
                selected={selComment}
                style={dmStyle}
                onStyle={(st) => setDmStyle((x) => ({ ...x, ...st }))}
                onAdd={addComments}
                onChange={(patch) => selComment && updateComment(selComment.id, patch)}
                onDelete={() => {
                  dirty.current = true
                  setDanmaku((l) => l.filter((d) => d.id !== selDm))
                  setSelDm(null)
                }}
                onClearAll={() => {
                  dirty.current = true
                  setDanmaku([])
                }}
                onDone={() => setSelDm(null)}
              />
            )}
            {panel === 'show' && (
              <ShowPanel
                cast={castHosts}
                onHost={(id) => void addOverlay({ type: 'art', id })}
                onEmotion={(id, host) => void addBeat(id, host)}
                auto={{ blocked: autoBlocked(), busy: autoBusy, made: autoMade, brain: autoBrain, cutPauses: autoCutPauses, signedIn: !!signedInUser, hook: autoHook, intro: timeMap.intro }}
                onHook={chooseHook}
                onClearIntro={() => {
                  dirty.current = true
                  autoIntro.current = false
                  setIntro(null)
                }}
                onBrain={chooseBrain}
                onCutPauses={chooseCutPauses}
                onAuto={() => void runAutoEdit()}
                onClearAuto={clearAuto}
                shorts={shorts}
                onShort={(i) => void startExport(shorts[i])}
                onSeekShort={(i) => seek(shorts[i].start)}
                onBubble={(text, who, tail) => void addBubble(text, who, tail)}
                onCard={(card, id) => void saveCard(card, id)}
                editing={editCard}
                onDoneEditing={() => {
                  setEditCard(null)
                  setPanel(null)
                }}
              />
            )}
            {panel === 'setup' && (
              <SetupPanel
                zh={zh}
                fixedCam={fixedCam}
                onMode={() => setAskReanalyze(true)}
                people={people.map((q) => ({ id: q.id, thumb: q.thumb, color: colorOf(q.id), host: hostOfEffect(paramsFor(q.id)?.effectId), off: !!off[q.id] }))}
                hosts={people.filter((q) => !off[q.id]).length}
                onHosts={chooseHosts}
                onHead={(id) => {
                  pickPerson(id)
                  setPanel('effects')
                }}
              />
            )}
            {panel === 'moods' && (
              <MoodPanel
                onText={(text, style) => void addOverlay({ type: 'text', text, style })}
                onSticker={(id) => void addOverlay({ type: 'art', id })}
                onSound={(id) => void addSound({ type: 'lib', id })}
                onEffect={addScene}
                onApply={(m) => void applyMood(m)}
                onBeat={(id, host) => void addBeat(id, host)}
                hosts={castHosts}
              />
            )}
            {panel === 'sounds' && (
              <SoundLibraryPanel
                count={sounds.length}
                onAdd={(src) => void addSound(src)}
                onClearAll={() => {
                  dirty.current = true
                  setSounds([])
                }}
              />
            )}
            {panel === 'sound' && selSoundClip && (
              <SoundClipPanel
                clip={selSoundClip}
                onVolume={(v) => updateSound(selSoundClip.id, { volume: v })}
                onDuplicate={() => {
                  const c = { ...selSoundClip, id: newSoundId(), start: Math.min(selSoundClip.start + selSoundClip.length, Math.max(0, end - 0.1)) }
                  dirty.current = true
                  setSounds((l) => [...l, c])
                  setSelSound(c.id)
                }}
                onDelete={() => {
                  dirty.current = true
                  setSounds((l) => l.filter((c) => c.id !== selSoundClip.id))
                  setPanel(null)
                }}
                onDone={() => setPanel(null)}
              />
            )}
            {panel === 'ref' && selRefSlot && (
              <RefPanel
                key={selRefSlot.id}
                slot={selRefSlot}
                desktop={isDesktop}
                signedIn={!!signedInUser}
                onChange={(patch) => {
                  updateRef(selRefSlot.id, patch.end === undefined ? patch : { ...patch, end: Math.min(end, patch.end) })
                  renderSoon()
                }}
                onDelete={() => {
                  dirty.current = true
                  setRefs((l) => l.filter((r) => r.id !== selRefSlot.id))
                  setSelRef(null)
                  setPanel(null)
                  renderSoon()
                }}
                onDone={() => {
                  setSelRef(null)
                  setPanel(null)
                }}
                onSignIn={() => setAccountOpen(true)}
                toast={showToast}
              />
            )}
            {panel === 'scenes' && (
              <SceneLibraryPanel
                count={scenes.length}
                onAdd={addScene}
                onClearAll={() => {
                  dirty.current = true
                  setScenes([])
                }}
              />
            )}
            {panel === 'scene' && selSceneClip && (
              <SceneClipPanel
                clip={selSceneClip}
                onChange={(patch) => updateScene(selSceneClip.id, patch)}
                onDuplicate={() => {
                  const len = selSceneClip.end - selSceneClip.start
                  const st = Math.min(selSceneClip.end, Math.max(0, end - len))
                  const c = { ...selSceneClip, id: newSceneId(), start: st, end: st + len }
                  dirty.current = true
                  setScenes((l) => [...l, c])
                  setSelScene(c.id)
                }}
                onDelete={() => {
                  dirty.current = true
                  setScenes((l) => l.filter((c) => c.id !== selSceneClip.id))
                  setPanel(null)
                }}
                onDone={() => setPanel(null)}
              />
            )}
            {panel === 'captions' && (
              <CaptionPanel
                lang={capLang}
                onLang={setCapLang}
                status={capStatus}
                count={overlays.filter((o) => o.caption).length}
                pop={capPop}
                onPop={setCapPop}
                who={capWho}
                onWho={setCapWho}
                speakers={[...overlays.filter((o) => o.caption && whoOf(o)).reduce((m, o) => m.set(whoOf(o), (m.get(whoOf(o)) ?? 0) + 1), new Map<string, number>())].map(([who, n]) => ({ who, n }))}
                choices={[...castHosts, ...SPEAKER_EMOJI]}
                onSpeaker={(from, to) => void setSpeaker((o) => whoOf(o) === from, to)}
                onMake={() => void makeCaptions()}
                onClear={() => {
                  dirty.current = true
                  setOverlays((l) => l.filter((o) => !o.caption))
                  renderSoon()
                }}
              />
            )}
            {panel === 'speed' && (
              <SpeedPanel
                speed={selSpeed}
                freeze={selFreeze}
                desktop={isDesktop}
                onAddSpeed={(r) => addSpeed(r)}
                onAddReverse={() => addSpeed(1, true)}
                onAddFreeze={addFreeze}
                pace={pace}
                length={timeMap.duration}
                onPace={(p) => {
                  dirty.current = true
                  setPace(p)
                }}
                onSpeed={(patch) => selSpeed && updateSpeed(selSpeed.id, patch)}
                onFreeze={(patch) => selFreeze && updateFreeze(selFreeze.id, patch)}
                onDelete={() => {
                  dirty.current = true
                  if (selSpeed) setSpeeds((l) => l.filter((x) => x.id !== selSpeed.id))
                  if (selFreeze) setFreezes((l) => l.filter((x) => x.id !== selFreeze.id))
                  setSelTime(null)
                }}
                onDone={() => setSelTime(null)}
              />
            )}
            {panel === 'music' && (
              <MusicPanel
                music={music}
                name={music ? soundLabel(music.src) : ''}
                busy={musicBusy}
                onPick={(f) => void pickMusic(f)}
                onChange={(patch) => {
                  dirty.current = true
                  setMusic((m) => (m ? { ...m, ...patch } : m))
                }}
                onRemove={() => {
                  dirty.current = true
                  setMusic(null)
                }}
                onBeats={sceneOnBeats}
              />
            )}
            {panel === 'audio' && <OriginalSoundPanel volume={volume} onVolume={changeVolume} />}
            {panel === 'cut' && selCut !== null && cuts[selCut] && (
              <div>
                <div className="flex items-center justify-between h-7 mb-2">
                  <span className="text-[13px] font-semibold text-white">
                    Cut out <span className="text-white/45 font-medium">· {(cuts[selCut][1] - cuts[selCut][0]).toFixed(1)} s</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => restoreCut(selCut)} className="h-7 px-3 rounded-full bg-white/[0.08] text-[11px] font-semibold text-white/85">
                      {tr('Put back')}
                    </button>
                    <button onClick={() => setPanel(null)} aria-label={tr('Done')} className="h-7 w-7 rounded-full bg-white/[0.08] text-white/80 flex items-center justify-center">
                      <IconClose className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-white/55 pb-1">{tr('Drag the red handles on the timeline to choose the part to leave out. The video plays on without it.')}</p>
              </div>
            )}
            {panel === 'overlay' && sel && (
              <OverlayPanel
                key={sel.id}
                overlay={sel}
                onChange={(patch) => updateOverlay(sel.id, patch)}
                onText={(t, st) => void setOverlayText(sel.id, t, st)}
                speaker={sel.caption && sel.src.type === 'text' && overlays.some((o) => o.caption && whoOf(o)) ? { who: whoOf(sel), choices: [...new Set([...overlays.filter((o) => o.caption).map(whoOf).filter(Boolean), ...castHosts])], all: [...castHosts, ...SPEAKER_EMOJI] } : undefined}
                onSpeaker={(to) => void setSpeaker((o) => (sel.line !== undefined ? o.line === sel.line : o.id === sel.id), to)}
                onDuplicate={() => duplicateOverlay(sel.id)}
                onDelete={() => deleteOverlay(sel.id)}
                onDone={() => setPanel(null)}
                people={sel.src.type === 'card' ? [] : people.map((p) => ({ id: p.id, color: colorOf(p.id) }))}
                onFollow={(person) => followFace(sel.id, person)}
                keyed={!!keyHere(sel)}
                keyCount={sel.keys?.length ?? 0}
                onKey={() => toggleKey(sel.id)}
                onEditCard={
                  sel.src.type === 'card'
                    ? () => {
                        if (sel.src.type === 'card') setEditCard({ id: sel.id, card: sel.src.card })
                        setPanel('show')
                      }
                    : undefined
                }
              />
            )}
            {panel !== 'filter' && !CLIP_PANELS.has(panel) && (
              <div className="flex items-center gap-1.5 mb-1.5 text-[11px] text-white/60">
                {target === 'all' ? <IconPeople className="w-3.5 h-3.5" /> : <span className="w-2.5 h-2.5 rounded-full" style={{ background: colorOf(target) }} />}
                Editing <span className="text-white font-semibold">{targetName}</span>
                {target !== 'all' && off[target] && <span className="text-white/45">· left as is</span>}
              </div>
            )}
            {panel === 'looks' && (
              <div>
                <div className="flex items-center justify-between h-7 mb-2">
                  <span className="text-[13px] font-semibold text-white">{tr('Looks')}</span>
                  <div className="flex items-center gap-3">
                    {bgToggle}
                    <button onClick={() => selectLook(null)} disabled={!look.id} className="flex items-center gap-1 text-[11px] font-medium text-white/70 disabled:opacity-30">
                      <IconRefresh className="w-3.5 h-3.5" />
                      {tr('Reset')}
                    </button>
                  </div>
                </div>
                {!anyFaces ? (
                  <p className="text-xs text-white/60 py-4 text-center">{tr('Looks need a face in the video.')}</p>
                ) : (
                  <ThumbStrip items={LOOKS} thumbs={lookThumbs} selected={look.id} onSelect={(id) => selectLook(id)} />
                )}
                {findLook(look.id) && (
                  <div className="mt-3">
                    <Slider label={tr('Intensity')} value={look.strength} defaultValue={1} onChange={(v) => selectLook(look.id, v)} />
                  </div>
                )}
              </div>
            )}
            {panel === 'beauty' && <AdjustPanel title={tr('Beauty')} items={beauty} disabled={!anyFaces} />}
            {panel === 'shape' && <AdjustPanel title={tr('Shape')} items={shape} disabled={!anyFaces} tabs extra={bgToggle} />}
            {panel === 'effects' && (
              <div>
                <div className="flex items-center justify-between h-7 mb-2">
                  <span className="text-[13px] font-semibold text-white">{tr('Effects')}</span>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[10.5px] text-white/45">On {target === 'all' ? 'every face' : `Person ${target}`}</span>
                    {/* (the same switch as in Settings) */}
                    <button
                      role="switch"
                      aria-checked={blink}
                      aria-label={tr('Animal heads blink')}
                      title={tr('Both eyes blink briefly together')}
                      onClick={() => {
                        setBlink(!blink)
                        setEffectsBlink(!blink)
                        effectsChanged()
                      }}
                      className="flex items-center gap-1.5 h-7 pl-2.5 pr-1 rounded-full bg-white/[0.07] text-[11px] font-medium text-white/80 transition active:scale-95"
                    >
                      {tr('Blink')}
                      <span className={`relative w-7 h-[18px] rounded-full transition ${blink ? 'bg-primary' : 'bg-white/20'}`}>
                        <span className={`absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow transition-all ${blink ? 'left-[12px]' : 'left-[2px]'}`} />
                      </span>
                    </button>
                  </div>
                </div>
                {!anyFaces ? (
                  <p className="text-xs text-white/60 py-4 text-center">{tr('Effects need a face in the video.')}</p>
                ) : (
                  <ThumbStrip
                    holdable={ANIMAL_HEADS}
                    onLongPress={(id, el) => {
                      if (!ANIMAL_HEADS.has(id)) return false
                      editTarget((p) => ({ ...p, effectId: id }))
                      setAccFor({ id, from: el.getBoundingClientRect() })
                      return true
                    }}
                    items={SHOWN_EFFECTS.map((e) => ({ id: e.id, label: effectLabel(e), badge: ANIMAL_HEADS.has(e.id) ? <AccessoryMark /> : undefined }))}
                    thumbs={EFFECT_THUMBS}
                    selected={current.effectId}
                    onSelect={(id) => editTarget((p) => ({ ...p, effectId: id }))}
                    fallback={(id) => (id === 'none' ? <IconClose className="w-6 h-6 text-white/60" /> : null)}
                  />
                )}
                {anyFaces && <CharacterLine id={current.effectId} />}
                {accFor && <AccessoryRing effectId={accFor.id} label={effectLabel(findEffect(accFor.id))} thumb={EFFECT_THUMBS[accFor.id]} from={accFor.from} onClose={() => setAccFor(null)} />}
                {anyFaces && <AccessoryHint />}
                {findEffect(current.effectId).boost && <p className="text-[11px] text-white/55 mt-2.5">{tr('Comes with a baby-face touch-up on top of Beauty and Shape.')}</p>}
              </div>
            )}
            {panel === 'filter' && (
              <div>
                <p className="text-[11px] text-white/55 mb-1">{tr('The filter applies to the whole video.')}</p>
                <FilterPanel
                  thumbs={filterThumbs}
                  filterId={all.filterId}
                  strength={all.filterStrength}
                  defaultStrength={DEFAULT_PARAMS.filterStrength}
                  onSelect={(id) => {
                    dirty.current = true
                    setAll((p) => ({ ...p, filterId: id }))
                  }}
                  onStrength={(v) => {
                    dirty.current = true
                    setAll((p) => ({ ...p, filterStrength: v }))
                  }}
                />
              </div>
            )}
          </div>
        )}

        <div ref={bottomRef} className="bg-black/60 backdrop-blur-2xl border-t border-white/10 px-3 pt-2.5" style={{ paddingBottom: 'max(0.7rem, env(safe-area-inset-bottom))' }}>
          {/* Play, time, undo; the timeline */}
          <div className="relative flex items-center gap-2 mb-1.5 h-9">
            <span className="text-[10.5px] text-white/65 tabular-nums flex-1">
              {fmt(time)} <span className="text-white/35">/ {fmt(duration)}</span>
              {(trim.start > 0 || trim.end !== null) && <span className="text-primary/90"> · cut {fmt(end - trim.start)}</span>}
            </span>
            <button aria-label={playing ? 'Pause' : 'Play'} disabled={!ready} onClick={togglePlay} className="absolute left-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center disabled:opacity-40">
              {playing ? <IconPause className="w-[18px] h-[18px]" /> : <IconPlay className="w-[18px] h-[18px] ml-0.5" />}
            </button>
            <div className="flex justify-end gap-1.5">
              <button aria-label={tr('Cut out a part')} title={tr('Cut out a part')} disabled={!ready} onClick={addCut} data-panel-toggle="" className={`w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-30 ${panel === 'cut' ? 'bg-primary text-black' : 'bg-white/[0.07] text-white'}`}>
                <IconScissors className="w-4 h-4" />
              </button>
              <button aria-label={tr('Original sound')} disabled={!ready} onClick={() => setPanel((p) => (p === 'audio' ? null : 'audio'))} data-panel-toggle="" className={`w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-30 ${panel === 'audio' ? 'bg-primary text-black' : 'bg-white/[0.07] text-white'}`}>
                {volume === 0 ? <IconVolumeOff className="w-4 h-4" /> : <IconVolume className="w-4 h-4" />}
              </button>
              <button aria-label={tr('Undo')} disabled={!ready || !history.canUndo} onClick={history.undo} className="w-8 h-8 rounded-full bg-white/[0.07] text-white flex items-center justify-center disabled:opacity-30">
                <IconUndo className="w-4 h-4" />
              </button>
              <button aria-label={tr('Redo')} disabled={!ready || !history.canRedo} onClick={history.redo} className="w-8 h-8 rounded-full bg-white/[0.07] text-white flex items-center justify-center disabled:opacity-30">
                <IconRedo className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div data-keep-panel className="-mx-3">
            <Timeline
              ref={timelineRef}
              hidden={new Set([...hidden].filter((k) => k !== 'captions' && (k !== 'overlays' || hidden.has('captions'))))}
              onHide={(key) => toggleTracks(key === 'overlays' ? ['captions', 'overlays'] : [key])}
              labels={
                isDesktop
                  ? zh
                    ? { clip: '画面', overlays: '字幕贴纸', refs: '插入', scenes: '特效', comments: '弹幕', sounds: '音效', speed: '变速', freeze: '定格', music: '音乐' }
                    : { clip: 'Video', overlays: 'Text & captions', refs: 'Insert', scenes: 'Effects', comments: 'Comments', sounds: 'Sounds', speed: 'Speed', freeze: 'Freeze', music: 'Music' }
                  : undefined
              }
              duration={duration}
              time={time}
              frames={frames}
              trim={{ start: trim.start, end }}
              people={people.map((p) => ({ id: p.id, spans: p.spans, color: colorOf(p.id), dim: !(target === 'all' || target === p.id) }))}
              overlays={overlays}
              selected={selOv}
              disabled={!ready}
              onScrubStart={() => videoRef.current?.pause()}
              onScrub={seek}
              onTrim={setCut}
              onSelect={pickOverlay}
              onOverlay={slideOverlay}
              cuts={cuts}
              selectedCut={selCut}
              onSelectCut={(i) => {
                setSelCut(i)
                setPanel(i === null ? null : 'cut')
              }}
              onCut={changeCut}
              onDragEnd={settleCuts}
              rows={[
                {
                  key: 'refs',
                  items: refs.map((r) => ({ id: r.id, start: r.start, end: r.end, label: `${refKind(r.kind).icon} ${r.title || r.subject || refKind(r.kind).label}`, className: REF_ROW[r.kind][filled(r) ? 1 : 0] })),
                  selected: selRef,
                  onSelect: (id) => {
                    setSelRef(id)
                    setPanel(id === null ? null : 'ref')
                  },
                  onMove: (id, start) => {
                    const r = refs.find((x) => x.id === id)
                    if (r) updateRef(id, { start, end: start + (r.end - r.start) })
                  },
                  onResize: (id, start, e) => updateRef(id, { start, end: e }),
                },
                {
                  key: 'scenes',
                  items: scenes.map((c) => ({ id: c.id, start: c.start, end: c.end, label: `${SCENES.find((x) => x.id === c.kind)?.icon ?? ''} ${sceneLabel(c.kind)}`, className: 'bg-[#ff5fa2]/85 text-black' })),
                  selected: selScene,
                  onSelect: (id) => {
                    setSelScene(id)
                    setPanel(id === null ? null : 'scene')
                  },
                  onMove: (id, start) => {
                    const c = scenes.find((x) => x.id === id)
                    if (c) updateScene(id, { start, end: start + (c.end - c.start) })
                  },
                  onResize: (id, start, e) => updateScene(id, { start, end: e }),
                },
                {
                  key: 'comments',
                  items: placed.map((p) => ({ id: p.d.id, start: p.d.start, end: p.d.start + p.life, label: p.d.text, className: 'bg-white/20 text-white opacity-80' })),
                  selected: selDm,
                  onSelect: (id) => {
                    setSelDm(id)
                    setPanel(id === null ? null : 'comments')
                  },
                  onMove: (id, start) => updateComment(id, { start }),
                },
                {
                  key: 'sounds',
                  items: sounds.map((c) => ({ id: c.id, start: c.start, end: c.start + c.length, label: `♪ ${soundLabel(c.src)}`, className: 'bg-[#2fbf71]/85 text-black' })),
                  selected: selSound,
                  onSelect: (id) => {
                    setSelSound(id)
                    setPanel(id === null ? null : 'sound')
                  },
                  onMove: (id, start) => updateSound(id, { start }),
                },
                {
                  key: 'speed',
                  items: speeds.map((x) => ({ id: x.id, start: x.start, end: x.end, label: x.reverse ? `◀ ${x.rate !== 1 ? `${x.rate}× ` : ''}Backwards` : `${x.rate}× ${x.rate < 1 ? 'Slow' : 'Fast'}`, className: 'bg-[#ffb020]/90 text-black' })),
                  selected: selTime?.kind === 'speed' ? selTime.id : null,
                  onSelect: (id) => {
                    setSelTime(id === null ? null : { kind: 'speed', id })
                    setPanel(id === null ? null : 'speed')
                  },
                  onMove: (id, start) => {
                    const x = speeds.find((y) => y.id === id)
                    if (x) updateSpeed(id, { start, end: start + (x.end - x.start) })
                  },
                  onResize: (id, start, e) => updateSpeed(id, { start, end: e }),
                },
                {
                  key: 'freeze',
                  items: freezes.map((x) => ({ id: x.id, start: x.at, end: x.at + 0.35, label: `❄ ${x.hold.toFixed(1)}s`, className: 'bg-[#7fd8ff]/90 text-black' })),
                  selected: selTime?.kind === 'freeze' ? selTime.id : null,
                  onSelect: (id) => {
                    setSelTime(id === null ? null : { kind: 'freeze', id })
                    setPanel(id === null ? null : 'speed')
                  },
                  onMove: (id, at) => updateFreeze(id, { at: Math.max(trim.start, Math.min(at, end - 0.05)) }),
                },
                {
                  key: 'music',
                  items: music ? (() => { const c = musicClip(music, timeMap); return [{ id: music.id, start: c.start, end: timeMap.src(c.length - 1e-3), label: `♫ ${soundLabel(music.src)} · ${music.bpm} BPM`, className: 'bg-[#8a6cff]/85 text-white' }] })() : [],
                  selected: null,
                  onSelect: () => setPanel('music'),
                  onMove: () => {},
                },
              ]}
              beats={beats}
            />
          </div>

          {/* People */}
          <div className="mt-2">
            {mergeFrom !== null ? (
              <div className="flex items-center justify-between h-6 mb-1 text-[11px]">
                <span className="text-white/80">
                  Tap who <span className="font-semibold" style={{ color: colorOf(mergeFrom) }}>Person {mergeFrom}</span> really is
                </span>
                <button data-keep-panel onClick={() => setMergeFrom(null)} className="text-white/60 font-semibold">
                  {tr('Cancel')}
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 h-6 mb-1 whitespace-nowrap">
                {target === 'all' ? (
                  <>
                    <span className="text-[11px] text-white/60 truncate">
                      {ready ? (anyFaces ? `${people.length} ${people.length === 1 ? 'person' : 'people'} · tap a face to edit just them` : 'No faces found — the filter still applies') : ' '}
                    </span>
                    {ready && (
                      <button data-keep-panel onClick={() => setAskReanalyze(true)} className={`h-6 px-2 rounded-full text-[10.5px] font-semibold flex-shrink-0 ${fixedCam ? 'bg-primary/15 text-primary' : 'bg-white/10 text-white/70'}`}>
                        {fixedCam ? 'Fixed camera' : 'Moving camera'}
                      </button>
                    )}
                  </>
                ) : (
                  <span className="text-[11px] text-white/60 flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: colorOf(target) }} />
                    <span className="text-white font-semibold">Person {target}</span>
                  </span>
                )}
                {target !== 'all' && (
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      data-keep-panel
                      onClick={() => {
                        dirty.current = true
                        setOff((m) => ({ ...m, [target]: !m[target] }))
                      }}
                      className={`h-6 px-2 rounded-full text-[10.5px] font-semibold flex items-center gap-1 ${off[target] ? 'bg-primary text-black' : 'bg-white/10 text-white/80'}`}
                    >
                      <IconEyeOff className="w-3 h-3" />
                      {off[target] ? 'Untouched' : 'Leave as is'}
                    </button>
                    {people.length > 1 && (
                      <button data-keep-panel onClick={() => setMergeFrom(target)} className="h-6 px-2 rounded-full bg-white/10 text-white/80 text-[10.5px] font-semibold flex items-center gap-1">
                        <IconMerge className="w-3 h-3" />
                        {tr('Same as…')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            <div className="flex gap-2.5 overflow-x-auto no-scrollbar py-1 -mx-1 px-1">
              <button data-keep-panel onClick={() => pickPerson('all')} aria-pressed={target === 'all'} disabled={!ready} className="flex flex-col items-center gap-1 flex-shrink-0 disabled:opacity-40">
                <span className={`w-11 h-11 rounded-full flex items-center justify-center bg-white/[0.07] ${target === 'all' ? 'ring-2 ring-primary text-primary' : 'ring-1 ring-white/15 text-white/80'}`}>
                  <IconPeople className="w-5 h-5" />
                </span>
                <span className={`text-[10px] font-medium leading-none ${target === 'all' ? 'text-primary' : 'text-white/70'}`}>{tr('Everyone')}</span>
              </button>
              {people.map((p) => {
                const sel = target === p.id
                const c = colorOf(p.id)
                const merging = mergeFrom !== null && mergeFrom !== p.id
                return (
                  <button key={p.id} data-keep-panel onClick={() => pickPerson(p.id)} aria-pressed={sel} aria-label={`Person ${p.id}`} className="flex flex-col items-center gap-1 flex-shrink-0">
                    <span className={`relative w-11 h-11 rounded-full overflow-hidden ${merging ? 'animate-pulse' : ''}`} style={{ boxShadow: `0 0 0 ${sel ? 2.5 : 1.5}px ${c}` }}>
                      <img src={p.thumb} alt="" className={`w-full h-full object-cover ${off[p.id] ? 'opacity-40 grayscale' : ''}`} draggable={false} />
                      {customised(p.id) && <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-primary ring-2 ring-black/60" />}
                    </span>
                    <span className="text-[10px] font-medium leading-none" style={{ color: sel ? c : 'rgba(255,255,255,0.7)' }}>
                      Person {p.id}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Tools: the four main ones, the rest under More */}
          <div className="flex items-end justify-between mt-2 px-1 sm:max-w-md sm:mx-auto">
            <MainTool icon={IconSparkle} label={zh ? 'AI 剪辑' : 'AI edit'} lead active={panel === 'show'} onClick={() => setPanel((v) => (v === 'show' ? null : 'show'))} />
            <MainTool icon={IconMood} label={zh ? '情绪素材' : 'Moods'} active={panel === 'moods'} onClick={() => setPanel((v) => (v === 'moods' ? null : 'moods'))} />
            <MainTool icon={IconText} label={zh ? '字幕文字' : 'Text'} active={panel === 'text'} onClick={() => setPanel((v) => (v === 'text' ? null : 'text'))} />
            <MainTool icon={IconEars} label={zh ? '兽头' : 'Heads'} alert={needHead.length > 0} active={panel === 'effects'} onClick={() => setPanel((v) => (v === 'effects' ? null : 'effects'))} />
            <button onClick={() => setMoreTools((x) => !x)} aria-expanded={moreTools} className={`flex flex-col items-center gap-1 w-14 flex-shrink-0 text-[11px] leading-none font-medium ${moreTools ? 'text-primary' : 'text-white/60'}`}>
              <span className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${moreTools ? 'border-primary' : 'border-white/15'}`}>
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
              </span>
              {zh ? '更多' : 'More'}
            </button>
          </div>
          {moreTools && (
          <div className="flex items-center justify-between gap-0.5 mt-2.5 pt-2 border-t border-white/10 overflow-x-auto no-scrollbar -mx-1 px-1">
            <TrayButton icon={IconImage} label={tr('Insert')} active={panel === 'ref'} dot={refs.length > 0} onClick={() => (panel === 'ref' ? (setSelRef(null), setPanel(null)) : addRef())} />
            <TrayButton icon={IconSticker} label={tr('Stickers')} active={panel === 'stickers'} dot={overlays.some((o) => o.src.type !== 'text')} onClick={() => setPanel((v) => (v === 'stickers' ? null : 'stickers'))} />
            <TrayButton icon={IconFx} label={tr('Scene')} active={panel === 'scenes' || panel === 'scene'} dot={scenes.length > 0} onClick={() => setPanel((v) => (v === 'scenes' ? null : 'scenes'))} />
            <TrayButton icon={IconComment} label={tr('Comments')} active={panel === 'comments'} dot={danmaku.length > 0} onClick={() => setPanel((v) => (v === 'comments' ? null : 'comments'))} />
            <TrayButton icon={IconMusic} label={tr('Sounds')} active={panel === 'sounds' || panel === 'sound'} dot={sounds.length > 0} onClick={() => setPanel((v) => (v === 'sounds' ? null : 'sounds'))} />
            {isDesktop && <TrayButton icon={IconCaptions} label={tr('Captions')} active={panel === 'captions'} dot={overlays.some((o) => o.caption)} onClick={() => setPanel((v) => (v === 'captions' ? null : 'captions'))} />}
            {onReplace && <TrayButton icon={IconMerge} label={tr('Join')} onClick={() => setJoining(true)} />}
            <TrayButton icon={IconTimer} label={tr('Speed')} active={panel === 'speed'} dot={speeds.length + freezes.length > 0} onClick={() => setPanel((v) => (v === 'speed' ? null : 'speed'))} />
            <TrayButton icon={IconDisc} label={tr('Music')} active={panel === 'music'} dot={!!music} onClick={() => setPanel((v) => (v === 'music' ? null : 'music'))} />
            <TrayButton icon={IconWand} label={tr('Looks')} active={panel === 'looks'} dot={!!look.id} onClick={() => setPanel((v) => (v === 'looks' ? null : 'looks'))} />
            <TrayButton icon={IconSparkle} label={tr('Beauty')} active={panel === 'beauty'} dot={changedFrom(current, BEAUTY_KEYS)} onClick={() => setPanel((v) => (v === 'beauty' ? null : 'beauty'))} />
            <TrayButton icon={IconFaceOutline} label={tr('Shape')} active={panel === 'shape'} dot={changedFrom(current, SHAPE_KEYS)} onClick={() => setPanel((v) => (v === 'shape' ? null : 'shape'))} />
            <TrayButton icon={IconPalette} label={tr('Filter')} active={panel === 'filter'} dot={all.filterId !== 'none'} onClick={() => setPanel((v) => (v === 'filter' ? null : 'filter'))} />
          </div>
          )}
        </div>
      </div>

      {joining && source && onReplace && (
        <JoinSheet
          first={source}
          onClose={() => setJoining(false)}
          onJoined={(b) => {
            setJoining(false)
            videoRef.current?.pause()
            onReplace(b)
          }}
        />
      )}
      {exportSheet && (
        <Sheet onDismiss={() => setExportSheet(false)}>
          <p className="text-white text-[15px] font-semibold mb-1">{tr('Export video')}</p>
          <p className="text-white/55 text-[12px] mb-4">{tr('MP4 with the original sound, every frame retouched on your device — up to the original\'s own size and frame rate.')}</p>
          {srcInfo && (
            <>
              <Choice label={tr('Resolution')} options={sizeChoices(srcInfo)} value={outSize} onChange={setOutSize} />
              <Choice label={tr('Frame rate')} options={fpsChoices(srcInfo).map((o) => ({ ...o, detail: o.value === null ? 'original' : 'fps' }))} value={outFps} onChange={setOutFps} />
              <Choice
                label={tr('Bitrate')}
                options={(['lower', 'recommended', 'higher'] as const).map((b) => ({ value: b, label: b === 'lower' ? 'Lower' : b === 'recommended' ? 'Recommended' : 'Higher', detail: `${(planExport(srcInfo, { size: outSize, fps: outFps, bitrate: b }).bitrate / 1e6).toFixed(1)} Mbps` }))}
                value={outRate}
                onChange={setOutRate}
              />
            </>
          )}
          <Choice
            label={tr('Retouching')}
            options={[
              { value: 'high' as const, label: 'Best quality', detail: 'photo-grade, slower' },
              { value: 'fast' as const, label: 'Fast', detail: 'preview-grade, quicker' },
            ]}
            value={quality}
            onChange={setQuality}
          />
          {plan && srcInfo && (
            <div className="text-[11.5px] text-white/60 mb-1 space-y-1">
              <p>
                {plan.width}×{plan.height} · {outFps ? fpsChoices(srcInfo).find((o) => o.value === outFps)?.label : fpsChoices(srcInfo)[0].label} fps · about <span className="text-white font-semibold">{fmtBytes(plan.bytes)}</span> for {fmt(cutInfo?.duration ?? srcInfo.duration)}
              </p>
              {space !== null && space < plan.bytes * 1.1 && <p className="text-danger">This device has only {fmtBytes(space)} free for it — choose a smaller size or bitrate, or free up space.</p>}
              {refs.some((r) => r.media?.own && r.kind !== 'photo') && (
                <p className="text-[#fbbf24]">Has {refs.filter((r) => r.media?.own && r.kind !== 'photo').map((r) => `${refKind(r.kind).icon} ${r.title || r.subject || refKind(r.kind).label}`).join(', ')} from your own clips: make sure you may use them — platforms may mute or claim copyrighted clips.</p>
              )}
              {refs.some((r) => !r.media && !r.card) && <p className="text-white/55">{refs.filter((r) => !r.media && !r.card).length} insert place{refs.filter((r) => !r.media && !r.card).length === 1 ? ' is' : 's are'} still empty (left out).</p>}
              {(cutInfo?.duration ?? srcInfo.duration) > 15 * 60 && <p>{tr('A long video takes a long time — keep this page open and the screen on until it\'s done.')}</p>}
            </div>
          )}
          {(() => {
            // what goes into the video: tap one to leave it out (or put it back)
            const t = (en: string, cn: string) => (zh ? cn : en)
            const tracks = [
              { key: 'captions', label: t('Captions', '字幕'), has: overlays.some((o) => o.caption) },
              { key: 'overlays', label: t('Text & stickers', '文字贴纸'), has: overlays.some((o) => !o.caption) },
              { key: 'refs', label: t('Inserts', '插入'), has: refs.length > 0 },
              { key: 'scenes', label: t('Effects', '特效'), has: scenes.length > 0 },
              { key: 'comments', label: t('Comments', '弹幕'), has: danmaku.length > 0 },
              { key: 'sounds', label: t('Sound effects', '音效'), has: sounds.length > 0 },
              { key: 'music', label: t('Music', '音乐'), has: !!music },
            ].filter((x) => x.has)
            if (!tracks.length) return null
            const out = tracks.filter((x) => hidden.has(x.key))
            return (
              <div className="mb-3">
                <p className="text-white/70 text-[12px] mb-1.5">{t('Goes into the video (tap to leave one out):', '会包含（点一下就不导出）：')}</p>
                <div className="flex flex-wrap gap-1.5">
                  <span className="h-8 px-3 rounded-full bg-primary/15 text-white text-[12.5px] flex items-center">{t('Picture', '画面')}</span>
                  {tracks.map((x) => (
                    <button key={x.key} aria-pressed={!hidden.has(x.key)} onClick={() => toggleTracks([x.key])} className={`h-8 px-3 rounded-full text-[12.5px] flex items-center gap-1 ${hidden.has(x.key) ? 'bg-white/5 text-white/45 line-through' : 'bg-primary/15 text-white'}`}>
                      {hidden.has(x.key) ? <IconEyeOff className="w-3.5 h-3.5" /> : <IconEye className="w-3.5 h-3.5" />}
                      {tr(x.label)}
                    </button>
                  ))}
                </div>
                {out.length > 0 && <p className="text-white/50 text-[11.5px] mt-1.5">{t(`Left out: ${out.map((x) => x.label).join(', ')}. They stay in the edit.`, `已隐藏：${out.map((x) => x.label).join('、')}。剪辑里还在，随时能放回来。`)}</p>}
              </div>
            )
          })()}
          <button onClick={() => void startExport()} className="w-full h-11 mt-2 rounded-full bg-primary text-black text-sm font-semibold">
            {tr('Export')}
          </button>
        </Sheet>
      )}

      {exporting && (
        <div className="absolute inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center">
          <div className="w-[min(320px,86vw)] rounded-2xl bg-black/70 border border-white/10 px-5 py-5 text-center">
            <IconSpinner className="w-7 h-7 text-primary animate-spin mx-auto mb-3" />
            <p className="text-white text-[14px] font-semibold">{tr('Exporting your video…')}</p>
            <p className="text-white/55 text-[11.5px] mt-1 mb-4">{tr('Keep this page open until it finishes.')}</p>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${Math.round(exporting.progress * 100)}%` }} />
            </div>
            <div className="flex justify-between text-[11px] text-white/60 mt-2 tabular-nums">
              <span>{Math.round(exporting.progress * 100)}%</span>
              <span>{eta !== null && exporting.progress > 0.002 ? `${fmtLeft(eta / 1000)} left` : 'starting…'}</span>
            </div>
            <button onClick={() => exportAbort.current?.abort()} className="mt-4 h-9 px-4 rounded-full bg-white/10 text-white text-[12px] font-semibold">
              {tr('Cancel')}
            </button>
          </div>
        </div>
      )}

      {exported && (
        <VideoReview
          blob={exported.blob}
          onClose={() => setExported(null)}
          closeLabel="Back to editing"
          confirmClose={false}
          notice={exported.droppedAudio ? "This browser couldn't carry the sound across, so the export is silent." : undefined}
        />
      )}

      {askReanalyze && (
        <Sheet onDismiss={() => setAskReanalyze(false)}>
          <p className="text-white text-[15px] font-semibold mb-1">{fixedCam ? 'Analyse for a moving camera?' : 'Analyse for a fixed camera?'}</p>
          <p className="text-white/60 text-[12px] mb-1.5">
            {fixedCam
              ? 'For a camera that moves — pans, follows someone — or people who move around.'
              : 'For interviews and talk shows, where the cameras stay put and people stay in their seats — filmed on one camera, or cut between several: fewer mix-ups between people, and effects stay on, steady, through a turned head or a hand in front of the face.'}
          </p>
          <p className="text-white/45 text-[11.5px] mb-4">{tr('The video is analysed again; settings for individual people start over.')}</p>
          <div className="flex gap-3">
            <button onClick={() => setAskReanalyze(false)} className="flex-1 h-11 rounded-full bg-white/10 text-white text-sm font-semibold">
              {tr('Cancel')}
            </button>
            <button
              onClick={() => {
                setAskReanalyze(false)
                videoRef.current?.pause()
                chooseFixedCam(!fixedCam)
              }}
              className="flex-1 h-11 rounded-full bg-primary text-black text-sm font-semibold"
            >
              {tr('Analyse again')}
            </button>
          </div>
        </Sheet>
      )}

      {ready && !anyFaces && !panel && (
        <p className="absolute left-1/2 -translate-x-1/2 z-10 text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md text-white/85" style={{ bottom: (bottomH.current || bottomBox.height) + 12 }}>
          <IconInfo className="w-3.5 h-3.5" />
          {tr('No faces found in this video.')}
        </p>
      )}
    </div>
  )
}
