/// <reference lib="webworker" />
// The video editor's heavy lifting, off the page (see videoWorkerClient.ts):
//  • the analysis pass (analyze.ts), handing back its data;
//  • the export's face finding (FaceScout, follow.ts), reading the clip on
//    its own ahead of the frames the page renders and encodes, and handing
//    over each frame's people as it goes — so finding faces and drawing
//    effects run side by side instead of taking turns.
// The page draws nothing here and needs nothing back but data. A worker's
// work also isn't held up by the page's own (a long effect render, the UI),
// and carries on in a tab in the background.

import { analysePass, analysisFrom, loadStrictLandmarker, loadVideoModels, runModelsOnCpu, type AnalysisData } from './analyze'
import { stamp } from './faces'
import { FaceScout } from './follow'

type In =
  | { type: 'analyse'; file: Blob; fixed: boolean; cpu: boolean }
  | { type: 'scout'; file: Blob; data: AnalysisData; workMax: number; wanted: number[]; cpu: boolean; from?: number }
  | { type: 'credit'; n: number }

const post = (m: unknown, transfer: Transferable[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, transfer)

/** Found faces the page hasn't taken yet: at most this many frames ahead. */
let credit = 0
let wake: (() => void) | null = null

/** Everything below must work here (an OffscreenCanvas, and the models
 *  made and working in a worker): otherwise the page does it itself. The
 *  models are tried on a picture with a face in it — every one the job
 *  uses has to find it. (In a test browser without a GPU, a landmarker
 *  made here among the others found no faces at all, while the same on the
 *  page did: a job that silently found no one would be far worse than a
 *  slower one.) */
async function setUp(cpu: boolean, fixed: boolean) {
  if (typeof OffscreenCanvas === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) throw new Error('no OffscreenCanvas')
  if (cpu) runModelsOnCpu()
  const m = await loadVideoModels()
  const strict = fixed ? await loadStrictLandmarker() : null
  const pic = await createImageBitmap(await (await fetch('/samples/portrait.jpg')).blob(), { resizeWidth: 540, resizeHeight: 720 })
  const c = new OffscreenCanvas(540, 720)
  c.getContext('2d')!.drawImage(pic, 0, 0)
  pic.close()
  const found = [m.video.detectForVideo(c, stamp(m.video, 0)), m.seated.detectForVideo(c, stamp(m.seated, 0)), m.image.detect(c), m.lenient.detect(c), ...(strict ? [strict.detect(c)] : [])].map((r) => r.faceLandmarks.length)
  if (found.some((n) => !n)) throw new Error(`the models here miss a face (${found.join(' ')})`)
  // (the trackers start afresh: nothing of the test face carried into the clip)
  await Promise.all([m.video.setOptions({ runningMode: 'VIDEO' }), m.seated.setOptions({ runningMode: 'VIDEO' })])
}

self.onmessage = async (e: MessageEvent<In>) => {
  const m = e.data
  if (m.type === 'credit') {
    credit += m.n
    wake?.()
    return
  }
  try {
    await setUp(m.cpu, m.type === 'analyse' ? m.fixed : m.data.fixed)
  } catch (err) {
    post({ type: 'unavailable', message: String(err) })
    return
  }
  post({ type: 'ready' })
  try {
    if (m.type === 'analyse') {
      const data = await analysePass(m.file, (p) => post({ type: 'progress', p }), undefined, { fixed: m.fixed })
      const transfer: Transferable[] = [data.times.buffer, data.shots.cuts.buffer, data.shots.first.buffer, data.shots.angle.buffer]
      for (const p of data.people) transfer.push(p.tl.idx.buffer, p.tl.box.buffer, p.tl.pose.buffer)
      post({ type: 'done', data }, transfer)
    } else {
      const an = await analysisFrom(m.data, false)
      const scout = await FaceScout.open(m.file, an, m.workMax, m.wanted, m.from ?? 0)
      for (;;) {
        while (credit <= 0) await new Promise<void>((r) => (wake = r))
        wake = null
        const r = await scout.next()
        if (!r) break
        credit--
        const found = r.found.map((f) => ({ id: f.id, lm: f.lm.slice() }))
        post({ type: 'found', ts: r.ts, found }, found.map((f) => f.lm.buffer))
      }
      scout.dispose()
      post({ type: 'end' })
    }
  } catch (err) {
    post({ type: 'error', message: (err as Error)?.message ?? String(err) })
  }
}
