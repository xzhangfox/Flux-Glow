import { ALL_FORMATS, BlobSource, Conversion, Input, VideoSampleSink, Mp4OutputFormat, Output, Quality, VideoSample, canEncodeAudio, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec } from 'mediabunny'
import { hostOfEffect, type Host } from '../show/avatars'
import type { Dialogue } from '../show/dialogue'
import { processFaces, type EditParams, type FaceEdit } from '../pipeline'
import type { VideoAnalysis } from './analyze'
import { outputSink } from './disk'
import { effectWaiter } from './effectsReady'
import { unpack } from './faces'
import { FaceScout } from './follow'
import { RemoteScout } from './videoWorkerClient'
import { markShareable, withFrameDurations } from './source'
import { drawOverlays, poseAt, type FaceAt, type Overlay } from './overlays'
import { drawScenes, sceneAt, type SceneClip } from './scene'
import { tidy, type Range } from './cuts'
import { TimeMap, type Freeze, type Seg, type Speed } from './timemap'
import { drawDanmaku, type Placed } from './danmaku'
import { audioProcessor, introAudio, loudnessGain, plainAudio, type AudioEdit } from './mix'
import { drawVertical, type Vertical } from './vertical'
import { drawRefs, filled, type RefPicture, type RefSlot } from './refs'
import { RefFrames, refCard } from './refMedia'

// Renders the edited video: every frame decoded, the people in it found
// again (FaceScout: exact for that frame, steadied with the frames either
// side), each retouched with their own settings, the frame-wide filter on
// top, then encoded (WebCodecs) into an MP4 with the original sound.
// Frame-accurate and independent of playback speed — a slow phone just
// takes longer; it never drops a frame. A long clip's output is streamed
// to storage as it's made (video/disk.ts), so even hours of video never
// sit in memory.
//
// The output can be smaller than the clip, and at a lower frame rate —
// never bigger or faster: there is nothing to add that isn't there.

export type BitrateTier = 'lower' | 'recommended' | 'higher'

export interface ExportOptions {
  /** The output's short side, px; null: the clip's own size. */
  size: number | null
  /** Frames a second; null: the clip's own — every frame, timed as it is. */
  fps: number | null
  bitrate: BitrateTier
  /** Full-quality retouching (edge-aware, as for photos) or the faster
   *  preview-grade pass. */
  quality: 'high' | 'fast'
}

/** The cut and what's laid over it: the part of the clip to keep (source
 *  seconds; end null: to the end), and text and stickers. */
export interface ExportEdit {
  trim?: { start: number; end: number | null }
  overlays?: Overlay[]
  /** Parts cut out of the middle (source seconds). */
  cuts?: Range[]
  /** Bullet comments, laid out for the frame's shape. */
  danmaku?: Placed[]
  /** The sound: the clip's own volume, and sound effects. */
  audio?: AudioEdit
  /** Scene effects. */
  scenes?: SceneClip[]
  /** The show's hosts, left to right (scene.ts drawScenes). */
  hosts?: Host[]
  /** What's said, which the animal heads' faces are checked against. */
  dialogue?: Dialogue
  /** Where each person's face is (text and stickers that follow one). */
  faceAt?: FaceAt
  /** Parts sped up, slowed down or reversed; frames held still. */
  speeds?: Speed[]
  freezes?: Freeze[]
  /** The cold open: this part (source seconds) played first. */
  intro?: Range | null
  /** Bring the sound to the loudness short-video apps play at (-14 LUFS). */
  loudness?: boolean
  /** The whole finished edit played this much faster (1.2: 20% faster) —
   *  picture, text, effects, sounds and music alike, voices at their own
   *  pitch; 1 if unset. */
  pace?: number
  /** Out as a 9:16 short, laid out so (the captions and the cold open's
   *  title drawn on the short itself, everything else on the landscape
   *  frame before it's cropped). */
  vertical?: Vertical
  /** Photos, film clips and music videos laid over the talk (refs.ts). */
  refs?: RefSlot[]
}

export interface ExportResult {
  blob: Blob
  /** Audio couldn't be carried over (an unsupported codec): the video is
   *  silent. */
  droppedAudio: boolean
  /** Frames meant to go out, and what the finished file holds. */
  frames: { expected: number; written: number | null }
  width: number
  height: number
}

export interface SourceInfo {
  /** Upright size, px. */
  width: number
  height: number
  /** Frames a second (average). */
  fps: number
  duration: number
  /** Video bitrate, bits a second (estimated). */
  bitrate: number | null
}

export const canExportVideo = () => typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined'

/** What the export sheet needs to know about a clip. */
export async function probeSource(file: Blob): Promise<SourceInfo> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const vt = await input.getPrimaryVideoTrack()
    if (!vt) throw new Error('This file has no video.')
    const duration = await input.computeDuration()
    const stats = await vt.computePacketStats(240).catch(() => null)
    const at = await input.getPrimaryAudioTrack()
    // (the file's size, less a typical soundtrack, over its length)
    const bitrate = duration > 0 ? Math.max(0, (file.size * 8) / duration - (at ? 160_000 : 0)) : null
    return { width: vt.displayWidth, height: vt.displayHeight, fps: stats?.averagePacketRate || 30, duration, bitrate: bitrate || null }
  } finally {
    input.dispose()
  }
}

// ---- Choices ----------------------------------------------------------------------

const SIZES = [2160, 1440, 1080, 720, 480]
const sizeName = (s: number) => (s >= 2100 ? '4K' : s >= 1400 ? '2K' : `${s}p`)

/** Output sizes: the clip's own, and the standard ones below it. */
export function sizeChoices(src: SourceInfo): { value: number | null; label: string; detail: string }[] {
  const s0 = Math.min(src.width, src.height)
  const out: { value: number | null; label: string; detail: string }[] = [{ value: null, label: sizeName(s0), detail: `${src.width}×${src.height}` }]
  for (const s of SIZES) {
    if (s >= s0 - 8) continue
    const { width, height } = outSize(src, s)
    out.push({ value: s, label: sizeName(s), detail: `${width}×${height}` })
  }
  return out
}

const fpsName = (f: number) => (Math.abs(f - Math.round(f)) < 0.02 ? String(Math.round(f)) : f.toFixed(2))

/** Frame rates: the clip's own, and the usual ones below it (halves first:
 *  every other frame, so motion stays even). */
export function fpsChoices(src: SourceInfo): { value: number | null; label: string }[] {
  const f0 = src.fps
  const vals: number[] = []
  for (let f = f0 / 2; f > 45 / 2 && vals.length < 2; f /= 2) if (f >= 23.5) vals.push(f)
  if (f0 > 31 && !vals.some((v) => Math.abs(v - 30) < 1)) vals.push(30)
  if (f0 > 26 && !vals.some((v) => Math.abs(v - 24) < 0.6)) vals.push(24)
  vals.sort((a, b) => b - a)
  // (an NTSC clip's half is 29.97, kept exactly: a frame every other frame)
  return [{ value: null, label: fpsName(f0) }, ...vals.slice(0, 3).map((v) => ({ value: v, label: fpsName(v) }))]
}

function outSize(src: SourceInfo, size: number | null) {
  const k = size ? Math.min(1, size / Math.min(src.width, src.height)) : 1
  // Even sizes: H.264 wants them.
  return { width: Math.max(2, Math.round((src.width * k) / 2) * 2), height: Math.max(2, Math.round((src.height * k) / 2) * 2) }
}

const TIER: Record<BitrateTier, number> = { lower: 1.1, recommended: 2, higher: 3.4 }
const AUDIO_BPS = 160_000

/** Bits a second of H.264 for this size, rate and tier. The top tier is
 *  never far above what the clip itself was made with (re-encoding can't
 *  add detail that wasn't there; it only makes the file bigger), and the
 *  others keep their proportion to it. */
function videoBitrate(src: SourceInfo, width: number, height: number, fps: number, tier: BitrateTier) {
  const px = Math.pow((width * height) / (1920 * 1080), 0.95)
  const rate = Math.pow(Math.max(12, fps) / 30, 0.6)
  const base = 3e6 * px * rate
  let top = base * TIER.higher
  if (src.bitrate) {
    // The clip's own bitrate at this size and rate. (Phones record H.265
    // as often as H.264; give the original the benefit of the doubt.)
    const own = src.bitrate * Math.pow((width * height) / (src.width * src.height), 0.95) * Math.pow(fps / src.fps, 0.6) * 1.4
    top = Math.min(top, Math.max(own * 1.2, base * TIER.lower))
  }
  return Math.round((top * TIER[tier]) / TIER.higher)
}

/** What these options make: size, rate, bitrate and about how big a file. */
export function planExport(src: SourceInfo, opts: Pick<ExportOptions, 'size' | 'fps' | 'bitrate'>) {
  const { width, height } = outSize(src, opts.size)
  const fps = opts.fps ?? src.fps
  const bitrate = videoBitrate(src, width, height, fps, opts.bitrate)
  return { width, height, fps, bitrate, bytes: Math.round(((bitrate + AUDIO_BPS) * src.duration) / 8) * 1.02 }
}

// ---- The export -------------------------------------------------------------------

/** `paramsFor(id)`: the edit for person `id` (null: leave them as they are). */
export async function exportVideo(
  file: Blob,
  analysis: VideoAnalysis,
  paramsFor: (id: number) => EditParams | null,
  frame: Pick<EditParams, 'filterId' | 'filterStrength'>,
  opts: ExportOptions,
  onProgress: (p: number) => void,
  signal?: AbortSignal,
  edit: ExportEdit = {},
): Promise<ExportResult> {
  if (!canExportVideo()) throw new Error('Exporting video needs a newer browser (WebCodecs).')
  // (a recording's WebM has frames without durations, which re-encoding
  // would drop)
  const src = await withFrameDurations(file)
  const full = await probeSource(src)
  const cut = trimOf(edit.trim, full.duration)
  const span = cut ?? { start: 0, end: full.duration }
  // (only what's inside the trim counts)
  const cuts = tidy(edit.cuts ?? [], span.start, span.end)
  const pace = edit.pace ?? 1
  const info = { ...full, duration: new TimeMap(span, cuts, edit.speeds, edit.freezes, edit.intro).duration / pace }
  const plan = planExport(info, opts)
  const overlays = edit.overlays ?? []
  const danmaku = edit.danmaku ?? []
  const scenes = edit.scenes ?? []
  const { width: W, height: H } = plan
  // (what goes out: the frame, or a 9:16 short as tall as the frame is wide's short side allows)
  const vert = edit.vertical
  const OW = vert ? Math.min(W, H) & ~1 : W
  const OH = vert ? Math.round((OW * 16) / 9) & ~1 : H
  const F = opts.fps && opts.fps < info.fps - 0.01 ? opts.fps : null
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: OW, height: OH, bitrate: plan.bitrate })
  if (!codec) throw new Error(`This browser can't encode video at ${OW}×${OH}. Try a smaller size.`)

  const input = new Input({ source: new BlobSource(src), formats: ALL_FORMATS })
  const sink = await outputSink(plan.bytes)
  let scout: FaceScout | RemoteScout | null = null
  const refFrames = new RefFrames()
  try {
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: sink.onDisk ? false : 'in-memory' }), target: sink.target })
    // Faces are found at up to 1280 px — sharper than the analysis's
    // working size, so meshes sit right on a 4K frame too: in a worker of
    // their own where the browser allows, reading ahead while this page
    // renders and encodes; here otherwise. Only for the people with an edit
    // (none: no faces to find at all).
    const wanted = analysis.people.filter((p) => paramsFor(p.id)).map((p) => p.id)
    const workMax = Math.min(1280, Math.max(W, H))
    if (wanted.length) scout = (await RemoteScout.open(src, analysis, workMax, wanted, cut?.start)) ?? (await FaceScout.open(src, analysis, workMax, wanted, cut?.start))
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    const hq = opts.quality === 'high'
    // (each face's effect ready before its frame is rendered: video/effectsReady.ts)
    const effectsReady = effectWaiter()
    // The converter starts its output at the first frame (or sound): source
    // times are this much later.
    // (with a cut, they start at its start)
    const startTs = cut ? cut.start : Math.max(0, await input.getFirstTimestamp())
    let compose: HTMLCanvasElement | null = null
    let expected = 0
    // Output time of each moment (from the first frame out).
    const map = new TimeMap({ start: startTs, end: span.end }, cuts, edit.speeds, edit.freezes, edit.intro)
    // Frames ticking at a steady rate out (a lower rate chosen, parts
    // faster or slower, or the whole of it): each output frame shows the
    // source frame on screen then. (`a`, `b`: times in the edit, before
    // the whole is sped up.)
    const G = F ?? (map.simple && pace === 1 ? null : info.fps)
    const ticksIn = (a: number, b: number) => {
      const ks: number[] = []
      for (let k = Math.ceil((a / pace) * G! - 1e-6); k / G! < b / pace - 1e-6; k++) ks.push(k)
      return ks
    }
    // A part played backwards: its frames (kept small, as JPEGs) wait for
    // its end, then go out last first.
    let back: { seg: Seg; frames: { img: Blob; ticks: number[] }[] } | null = null
    const keep = document.createElement('canvas')
    keep.width = OW
    keep.height = OH
    const flushBack = async () => {
      const list = back?.frames ?? []
      back = null
      const outs: VideoSample[] = []
      const kc = keep.getContext('2d')!
      for (const f of list) {
        const bmp = await createImageBitmap(f.img)
        kc.drawImage(bmp, 0, 0, OW, OH)
        bmp.close()
        for (const k of f.ticks) outs.push(new VideoSample(keep, { timestamp: k / G!, duration: 1 / G! }))
      }
      expected += outs.length
      return outs
    }
    // A short's own frame, and what's drawn on it rather than on the landscape frame.
    let short: HTMLCanvasElement | null = null
    const onShort = (o: Overlay) => !!o.caption || !!o.intro
    const shortOverlays = vert
      ? overlays.filter(onShort).map((o) => ({ ...o, intro: false, w: Math.min(0.92, (o.w * W) / OW), ...(o.caption ? { y: 0.5 } : {}) }))
      : []
    const landOverlays = vert ? overlays.filter((o) => !onShort(o)) : overlays
    // Reference inserts: stills and title cards ready ahead, a clip's frames read as it plays.
    const refs = (edit.refs ?? []).filter(filled)
    const stills = new Map<number, RefPicture>()
    for (const r of refs) {
      try {
        if (r.media?.type === 'image') {
          const b = await createImageBitmap(r.media.blob)
          stills.set(r.id, { img: b, w: b.width, h: b.height })
        } else if (!r.media && r.card) {
          const c = await refCard(r)
          stills.set(r.id, { img: c, w: c.width, h: c.height })
        }
      } catch {
        // (one that can't be read is left out)
      }
    }
    // One frame, finished: faces, scene effects, comments, text and stickers
    // at its time in the clip, `st` (faces found by `finder`).
    const render = async (draw: (c: CanvasRenderingContext2D) => void, st: number, finder: FaceScout | RemoteScout | null, inIntro = false) => {
      draw(ctx)
      const faces: FaceEdit[] = []
      for (const f of finder ? await finder.at(st) : []) {
        const params = paramsFor(f.id)
        if (params) faces.push({ landmarks: unpack(f.lm, edit.dialogue?.at(st, hostOfEffect(params.effectId))), params, slot: `p${f.id}` })
      }
      await effectsReady(faces)
      let out = processFaces(canvas, faces, frame, hq, st)
      // Text, stickers and comments on top, at this frame's time in the
      // clip (comments kept off the faces there).
      const ov = landOverlays.some((o) => (inIntro || !o.intro) && poseAt(o, st))
      const dm = danmaku.some((p) => st >= p.d.start && st < p.d.start + p.life)
      const sc = sceneAt(scenes, st)
      const rf = refs.filter((r) => st >= r.start && st < r.end)
      if (ov || dm || sc || rf.length) {
        compose ??= Object.assign(document.createElement('canvas'), { width: W, height: H })
        const cc = compose.getContext('2d')!
        cc.imageSmoothingQuality = 'high'
        cc.drawImage(out, 0, 0, W, H)
        if (rf.length) {
          const pics = new Map<number, RefPicture>()
          for (const r of rf) pics.set(r.id, r.media?.type === 'video' ? await refFrames.at(r, st, Math.min(1280, W)) : (stills.get(r.id) ?? null))
          drawRefs(cc, rf, st, W, H, (r) => pics.get(r.id) ?? null)
        }
        if (sc) drawScenes(cc, scenes, st, W, H, edit.hosts)
        if (dm) drawDanmaku(cc, danmaku, st, W, H, analysis.boxesAt(st).map((b) => b.box))
        if (ov) drawOverlays(cc, landOverlays, st, W, H, null, edit.faceAt, inIntro)
        out = compose
      }
      if (vert) {
        short ??= Object.assign(document.createElement('canvas'), { width: OW, height: OH })
        const sc2 = short.getContext('2d')!
        sc2.imageSmoothingQuality = 'high'
        drawVertical(sc2, out, vert, OW, OH)
        drawOverlays(sc2, shortOverlays, st, OW, OH, null, undefined, inIntro)
        out = short
      }
      return out
    }

    // The cold open: its frames rendered first (kept small, as JPEGs) and
    // sent out ahead of everything, at output 0; the converter then carries
    // on from the trim's start (output after the cold open).
    let intro: { img: Blob; ticks: number[] }[] | null = null
    if (map.intro) {
      const { s0, s1 } = map.intro
      const vt = await input.getPrimaryVideoTrack()
      const iscout = wanted.length ? await FaceScout.open(src, analysis, workMax, wanted, s0) : null
      const kc = keep.getContext('2d')!
      intro = []
      try {
        for await (const sample of new VideoSampleSink(vt!).samples(s0, s1)) {
          try {
            const st = sample.timestamp
            const d = sample.duration > 0 ? sample.duration : 1 / info.fps
            const ks = ticksIn(Math.max(0, st - s0), Math.min(s1, st + d) - s0)
            if (!ks.length) continue
            kc.drawImage(await render((c) => sample.draw(c, 0, 0, W, H), st, iscout, true), 0, 0, OW, OH)
            intro.push({ img: await new Promise<Blob>((ok, no) => keep.toBlob((b) => (b ? ok(b) : no(new Error('JPEG'))), 'image/jpeg', 0.92)), ticks: ks })
          } finally {
            sample.close()
          }
          if (signal?.aborted) throw new DOMException('Canceled', 'AbortError')
        }
      } finally {
        iscout?.dispose()
      }
    }

    // AAC sound where this browser can encode it (a recording's Opus is
    // carried over otherwise): chat apps only play MP4s with AAC inline.
    const at = await input.getPrimaryAudioTrack()
    // (and its sound, decoded ahead the same way)
    const introSound = map.intro && at ? await introAudio(at, map.intro.s0, map.intro.s1) : null
    // (turned to the loudness short-video apps play at)
    // ponytail: measured over the whole trim, cuts included (upgrade: measure the kept parts only)
    const gain = at && edit.loudness ? await loudnessGain(at, startTs, span.end, edit.audio?.volume ?? 1) : 1
    const mixEdit: AudioEdit = { volume: 1, sounds: [], ...edit.audio, cuts, gain, pace }
    const mixing = !!at && (!!edit.audio || !!map.intro || gain !== 1 || pace !== 1) && !plainAudio(mixEdit, map)
    const aac = !!at && (at.codec !== 'aac' || mixing) && (await canEncodeAudio('aac'))
    // (sound mixed here has to be encoded here: AAC, or Opus where only
    // that can be)
    const mixCodec = mixing ? (aac ? 'aac' : await getFirstEncodableAudioCodec(['opus'])) : null
    const audio = mixing
      ? mixCodec
        ? { codec: mixCodec, forceTranscode: true, process: audioProcessor(mixEdit, startTs, map, introSound) }
        : { discard: true as const }
      : aac
        ? { codec: 'aac' as const }
        : null
    const processMain = async (sample: VideoSample) => {
      const d = sample.duration > 0 ? sample.duration : 1 / info.fps
      // (the time in the clip, and where it goes out: nowhere, in a
      // part cut out)
      const st = sample.timestamp + startTs
      const spans = map.spans(st, st + d)
      // (a part played backwards just ended: out it goes)
      const before = back && !spans.some((x) => x.seg === back!.seg) ? await flushBack() : []
      let ticks: number[] | null = null
      let rev = null as { seg: Seg; ticks: number[] } | null
      let t = 0
      if (G) {
        ticks = []
        for (const x of spans) {
          const ks = ticksIn(x.o0, x.o1)
          if (x.seg.rev) rev = { seg: x.seg, ticks: [...(rev?.ticks ?? []), ...ks] }
          else ticks.push(...ks)
        }
        if (!ticks.length && !rev?.ticks.length) return before.length ? before : null
      } else {
        // (a frame mostly in a part cut out: dropped)
        if (!map.segAt(st + d / 2)) return null
        t = Math.max(0, map.out(st + d / 2) - d / 2)
      }
      const out = await render((c) => sample.draw(c, 0, 0, W, H), st, scout)
      if (!ticks) {
        expected++
        return map.segs.length > 1 || t !== sample.timestamp ? new VideoSample(out, { timestamp: t, duration: d }) : out
      }
      expected += ticks.length
      const outs = [...before, ...ticks.map((k) => new VideoSample(out, { timestamp: k / G!, duration: 1 / G! }))]
      if (rev) {
        const kc = keep.getContext('2d')!
        kc.drawImage(out, 0, 0, OW, OH)
        const img = await new Promise<Blob>((ok, no) => keep.toBlob((b) => (b ? ok(b) : no(new Error('JPEG'))), 'image/jpeg', 0.92))
        back ??= { seg: rev.seg, frames: [] }
        back.frames.push({ img, ticks: rev.ticks })
        // (its last frame: out they go)
        if (st + d * 1.5 >= rev.seg.s1) outs.push(...(await flushBack()))
      }
      outs.sort((x, y) => x.timestamp - y.timestamp)
      return outs.length ? outs : null
    }
    const flushIntro = async () => {
      const list = intro ?? []
      intro = null
      const outs: VideoSample[] = []
      const kc = keep.getContext('2d')!
      for (const f of list) {
        const bmp = await createImageBitmap(f.img)
        kc.drawImage(bmp, 0, 0, OW, OH)
        bmp.close()
        for (const k of f.ticks) outs.push(new VideoSample(keep, { timestamp: k / G!, duration: 1 / G! }))
      }
      expected += outs.length
      return outs
    }
    const conversion = await Conversion.init({
      input,
      output,
      ...(audio ? { audio } : {}),
      ...(cut ? { trim: cut } : {}),
      video: {
        // Phone videos are often stored sideways with a "rotate" flag; bake
        // the rotation into the frames so each one comes to `process`
        // upright, the way the analysis saw it.
        allowTransformationMetadata: false,
        codec,
        quality: new Quality({ bitrate: plan.bitrate }),
        forceTranscode: true,
        processedWidth: OW,
        processedHeight: OH,
        process: async (sample) => {
          // (the cold open goes out before the first frame)
          const pre = intro ? await flushIntro() : []
          const r = await processMain(sample)
          if (!pre.length) return r
          return [...pre, ...(r == null ? [] : Array.isArray(r) ? r : [r as VideoSample])]
        },
      },
    })
    if (!conversion.isValid) throw new Error("This video can't be converted in this browser.")
    const droppedAudio = conversion.discardedTracks.some((d) => d.track.type === 'audio') || (mixing && !mixCodec)
    conversion.onProgress = (p) => onProgress(p)
    const abort = () => void conversion.cancel()
    if (signal?.aborted) throw new DOMException('Canceled', 'AbortError')
    signal?.addEventListener('abort', abort)
    try {
      await conversion.execute()
    } finally {
      signal?.removeEventListener('abort', abort)
    }
    const blob = await sink.finish('video/mp4')
    // H.264 + AAC already: no need to rewrite it before it's shared.
    if (codec === 'avc' && (!at || (at.codec === 'aac' && !mixing) || aac)) markShareable(blob)
    return { blob, droppedAudio, frames: { expected, written: await countFrames(blob) }, width: OW, height: OH }
  } catch (e) {
    await sink.discard()
    if (signal?.aborted) throw new DOMException('Canceled', 'AbortError')
    throw e
  } finally {
    scout?.dispose()
    refFrames.dispose()
    input.dispose()
  }
}

/** A cut worth making (null: the whole clip). */
function trimOf(trim: ExportEdit['trim'], duration: number): { start: number; end: number } | null {
  if (!trim) return null
  const start = Math.max(0, trim.start)
  const end = Math.min(duration, trim.end ?? duration)
  if (start < 0.01 && end > duration - 0.01) return null
  return end - start > 0.05 ? { start, end } : null
}

/** Video frames in a finished file (from its index), or null if it can't
 *  be read back. */
export async function countFrames(blob: Blob): Promise<number | null> {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS })
  try {
    const vt = await input.getPrimaryVideoTrack()
    return vt ? (await vt.computePacketStats()).packetCount : null
  } catch {
    return null
  } finally {
    input.dispose()
  }
}
