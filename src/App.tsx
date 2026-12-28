import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { BillingConsent } from '../flux-billing/client'
import { currentUser, subscribeAccount } from './lib/account'
import { useTr } from './lib/i18n'
import Editor, { type EditorStart, type Source } from './components/Editor'
import Welcome from './components/Welcome'
import type { EditParams } from './lib/pipeline'
import { isVideoFile } from './lib/save'
import { loadDraft } from './lib/video/draft'
import { handCaptions } from './lib/video/captions'

// The video editor (and the video toolkit under it) loads only when a
// video is opened.
const VideoEditor = lazy(() => import('./components/VideoEditor'))
const CaptionStudio = lazy(() => import('./components/CaptionStudio'))

// `backHome`: ✕ on this photo goes back to the welcome screen (it was opened
// from there), not to the camera. `key`: a fresh editor each time one is
// opened from the welcome screen, so its `start` applies.
type Editing = { source: Source; start?: EditorStart; backHome: boolean; key: number }

// Opens on the welcome screen — what Glow does, and the two ways in: Camera
// (live retouch) and Edit (a photo or video you already have). Leaving it
// is a step in the browser's history, so the phone's back gesture returns
// to it. (/?mode=camera, the home-screen shortcut, skips it.)
export default function App() {
  // (signed in: asks once to accept the shared AI usage policy, and again
  // whenever an AI call is refused for it)
  const signedIn = !!useSyncExternalStore(subscribeAccount, currentUser)
  return (
    <>
      <Screens />
      <BillingConsent active={signedIn} />
    </>
  )
}

function Screens() {
  // (the language chosen in Settings: every screen below re-renders in it)
  useTr()
  const [editing, setEditing] = useState<Editing | null>(() =>
    new URLSearchParams(location.search).get('mode') === 'camera' ? { source: { kind: 'live' }, backHome: false, key: 0 } : null,
  )
  const [video, setVideo] = useState<{ file: Blob; params?: EditParams; backHome: boolean; key?: number } | null>(null)
  // The video edited last, kept on this device: offered on the welcome
  // screen to carry on with.
  const [resume, setResume] = useState<{ file: File; thumb: string | null } | null>(null)
  // The caption studio (captions only), from Edit on the welcome screen.
  const [studio, setStudio] = useState(false)
  const onWelcome = !video && !editing && !studio
  useEffect(() => {
    if (!onWelcome) return
    let gone = false
    void loadDraft().then((d) => {
      if (!gone && d?.source) setResume({ file: new File([d.source], d.name, { type: d.source.type }), thumb: d.thumb })
    })
    return () => {
      gone = true
    }
  }, [onWelcome])

  useEffect(() => {
    const onPop = () => {
      setVideo(null)
      setEditing(null)
      setStudio(false)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const leaveHome = () => {
    if (!history.state?.glow) history.pushState({ glow: true }, '')
  }
  const home = () => {
    if (history.state?.glow) history.back()
    else {
      setVideo(null)
      setEditing(null)
      setStudio(false)
    }
  }

  const openCamera = (start?: EditorStart) => {
    leaveHome()
    setEditing({ source: { kind: 'live' }, start, backHome: true, key: Date.now() })
  }
  const openFile = (file: File, start?: EditorStart) => {
    leaveHome()
    if (isVideoFile(file)) setVideo({ file, backHome: true })
    else setEditing({ source: { kind: 'image', file }, start, backHome: true, key: Date.now() })
  }

  // A ready portrait for anyone without a usable camera (or a photo to hand).
  const sampleFile = async () => {
    const blob = await (await fetch('/samples/portrait.jpg')).blob()
    return new File([blob], 'sample-portrait.jpg', { type: blob.type || 'image/jpeg' })
  }

  if (video)
    return (
      <Suspense fallback={<div className="fixed inset-0 bg-black" />}>
        <VideoEditor
          key={video.key ?? 0}
          file={video.file}
          startParams={video.params}
          onClose={() => (video.backHome ? home() : setVideo(null))}
          onReplace={(joined) => setVideo((v) => v && { ...v, file: new File([joined], 'joined.mp4', { type: 'video/mp4' }), key: Date.now() })}
        />
      </Suspense>
    )
  if (studio)
    return (
      <Suspense fallback={<div className="fixed inset-0 bg-[#0d1219]" />}>
        <CaptionStudio
          file={null}
          onClose={home}
          onEdit={(file, chunks) => {
            // (the checked captions go with the video into the editor)
            handCaptions(file, chunks)
            setStudio(false)
            setVideo({ file, backHome: true, key: Date.now() })
          }}
        />
      </Suspense>
    )
  if (!editing)
    return (
      <Welcome
        onCamera={openCamera}
        onEdit={openFile}
        onStudio={() => {
          leaveHome()
          setStudio(true)
        }}
        onSample={() => void sampleFile().then((f) => openFile(f))}
        resume={resume ? { thumb: resume.thumb, open: () => openFile(resume.file) } : null}
      />
    )
  return (
    <Editor
      key={editing.key}
      source={editing.source}
      start={editing.start}
      onHome={home}
      onReset={() => (editing.backHome && editing.source.kind === 'image' ? home() : setEditing((e) => e && { ...e, source: { kind: 'live' } }))}
      onPickImage={(file) => setEditing((e) => e && { ...e, source: { kind: 'image', file }, backHome: false })}
      onEditVideo={(file, params) => {
        // (back from the video, the camera opens as it was left, not as the
        // welcome screen first set it)
        setEditing((e) => e && { ...e, start: undefined })
        setVideo({ file, params, backHome: false })
      }}
      // No camera: ✕ on the sample goes home, where Edit is, not back to a
      // camera that doesn't work.
      onTrySample={() => void sampleFile().then((file) => setEditing((e) => e && { ...e, source: { kind: 'image', file }, backHome: true }))}
    />
  )
}
