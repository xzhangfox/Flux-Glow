// Dev-only: times the video editor's analysis and export on a clip
// (bench.html?src=/bench-test.mp4&effect=foxhead&fixed=0&cpu=1), and hands
// the export back for comparison. Results land on window.__bench.
import { analyzeVideo, runModelsOnCpu } from '../lib/video/analyze'
import { exportVideo } from '../lib/video/export'
import { DEFAULT_PARAMS } from '../lib/pipeline'
import { prepareEffect } from '../lib/effects'

const q = new URLSearchParams(location.search)
if (q.get('cpu') === '1') runModelsOnCpu()
const w = window as unknown as { __bench: Record<string, unknown>; __exported?: Blob }
w.__bench = { state: 'running' }
try {
  const file = await (await fetch(q.get('src') ?? '/bench-test.mp4')).blob()
  const t0 = performance.now()
  const an = await analyzeVideo(file, () => {}, undefined, { fixed: q.get('fixed') === '1' })
  const t1 = performance.now()
  const effect = q.get('effect') ?? 'foxhead'
  const params = { ...DEFAULT_PARAMS, effectId: effect }
  if (effect !== 'none') await Promise.all(an.people.map((p) => prepareEffect(effect, `p${p.id}`)))
  const t2 = performance.now()
  const res = await exportVideo(file, an, () => params, { filterId: 'none', filterStrength: 0 }, { size: null, fps: null, bitrate: 'recommended', quality: q.get('hq') === '0' ? 'fast' : 'high' }, () => {})
  const t3 = performance.now()
  w.__exported = res.blob
  w.__bench = { state: 'done', analyzeS: (t1 - t0) / 1000, exportS: (t3 - t2) / 1000, people: an.people.map((p) => ({ id: p.id, spans: p.spans })), frames: res.frames, size: res.blob.size }
} catch (e) {
  w.__bench = { state: 'error', error: String((e as Error)?.stack ?? e) }
}
