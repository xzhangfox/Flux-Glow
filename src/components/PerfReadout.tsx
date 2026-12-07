import { useEffect, useState } from 'react'
import { trackStats } from '../lib/faceLandmarker'
import { perfWanted, type LivePerf, type LivePerfSnapshot } from '../lib/livePerf'

// The live camera's numbers over the preview (?perf=1): what a phone's
// preview is held up by.
export default function PerfReadout({ live }: { live: boolean }) {
  const [wanted] = useState(perfWanted)
  const [s, setS] = useState<LivePerfSnapshot | null>(null)
  useEffect(() => {
    if (!wanted || !live) return
    const id = setInterval(() => setS((window as unknown as { __livePerf?: LivePerf }).__livePerf?.snapshot() ?? null), 500)
    return () => clearInterval(id)
  }, [wanted, live])
  if (!wanted || !live || !s) return null
  const r = (x: number) => Math.round(x)
  return (
    <div className="pointer-events-none absolute left-2 top-2 z-20 rounded-md bg-black/60 px-2 py-1 font-mono text-[10px] leading-snug text-white">
      <div>camera {r(s.cameraFps)} fps · {s.camera}</div>
      <div>shown {r(s.shownFps)} fps · delay {r(s.delayMs)} ms</div>
      <div>tracker {r(s.trackFps)} fps · {r(s.trackMs)} ms · {s.tracker}</div>
      <div>
        {' '}picture {r(trackStats.snapMs)} · read {r(trackStats.readMs)}
        {trackStats.trial ? ` · trial ${trackStats.trial}` : ''}
      </div>
      <div>retouch {r(s.retouchMs)} ms @ {s.working}px</div>
      <div>
        {' '}wait {r(s.waitMs)} · skin {r(s.stageMs[0] ?? 0)} · shape {r(s.stageMs[1] ?? 0)} · fx {r(s.stageMs[2] ?? 0)}
        {s.stageMs.length > 3 ? ` · filter ${r(s.stageMs[3])}` : ''}
      </div>
      <div>face read {r(s.faceLagMs)} ms before frame</div>
    </div>
  )
}
