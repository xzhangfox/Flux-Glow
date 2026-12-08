import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny'

// The pictures along the timeline: `n` frames spread over the clip, small,
// each handed over as it's made (the first ones show while the rest are
// still being read).

export async function stripFrames(file: Blob, n: number, height: number, onFrame: (i: number, url: string) => void, signal?: AbortSignal): Promise<void> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) return
    const duration = await input.computeDuration()
    const width = Math.max(2, Math.round((height * track.displayWidth) / track.displayHeight))
    const sink = new CanvasSink(track, { width, height, fit: 'fill', poolSize: 1 })
    const times = Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * duration)
    let i = 0
    for await (const c of sink.canvasesAtTimestamps(times)) {
      if (signal?.aborted) return
      const k = i++
      if (!c) continue
      const cv = c.canvas
      const blob = 'convertToBlob' in cv ? await cv.convertToBlob({ type: 'image/jpeg', quality: 0.7 }) : await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/jpeg', 0.7))
      if (blob && !signal?.aborted) onFrame(k, URL.createObjectURL(blob))
    }
  } catch (e) {
    console.warn("Couldn't make the timeline pictures", e)
  } finally {
    input.dispose()
  }
}
