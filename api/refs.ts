import { GoogleGenAI, MediaResolution, ThinkingLevel, type Part } from '../flux-billing/google.js'
import { BillingError, withBillingRequest } from '../flux-billing/ledger.js'
import { guardAi } from '../server/aiGuard.js'
import { allow } from '../server/rateLimit.js'
import { AuthError, requireBalance, requireUser, spendTokens } from '../server/fluxAuth.js'

// Filling the video editor's reference slots (src/lib/video/refs.ts):
//
//   photos  — photos for a few words, from libraries whose pictures may be
//             used in a video for free: Pexels (any use, no credit needed;
//             needs PEXELS_API_KEY) and Wikimedia Commons (only public
//             domain, CC0 and CC BY — the credit goes on the picture).
//             No CC BY-SA or NC: share-alike would reach the whole video,
//             and the videos may be monetised.
//   image   — one of those photos, fetched for the page (their servers
//             don't all allow it to read them directly). Those two hosts only.
//   locate  — where in the user's own film clip a scene is: Gemini looks at
//             a small frame every few seconds (metered on the shared
//             Flux ledger, flux-billing/).
//
// Films and music videos are never fetched from anywhere: there's no source
// that may be used freely. The user brings the clip; this only finds the part.

const MODEL = 'gemini-3-flash-preview'
const MAX_FRAMES = 64
const MAX_JPEG = 60_000 // base64 chars (a 256 px frame is ~12k)
const MAX_IMAGE = 4_000_000 // bytes (a response must stay under Vercel's 4.5 MB)
const IMAGE_HOSTS = new Set(['images.pexels.com', 'upload.wikimedia.org'])
const UA = 'FluxGlow/1.0 (https://flux-glow.vercel.app)'
// (Commons licences allowed: no share-alike, no non-commercial)
const FREE = /^(cc0|cc[- ]?zero|public domain|pd|pdm|cc[- ]by[- ]\d(\.\d)?)$/i

export interface Photo {
  id: string
  thumb: string
  full: string
  w: number
  h: number
  credit: string
  link: string
  source: 'Pexels' | 'Wikimedia Commons'
  license: string
}

const clean = (s: unknown, n = 120) => String(s ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, n)

async function pexels(q: string): Promise<Photo[]> {
  const key = process.env.PEXELS_API_KEY
  if (!key || !q) return []
  const r = await fetch(`https://api.pexels.com/v1/search?per_page=9&query=${encodeURIComponent(q)}`, { headers: { Authorization: key }, signal: AbortSignal.timeout(8000) })
  if (!r.ok) {
    console.warn('[glow] refs pexels', r.status)
    return []
  }
  const d = (await r.json()) as { photos?: { id: number; width: number; height: number; url: string; photographer: string; src: { large2x: string; medium: string } }[] }
  return (d.photos ?? []).map((p) => ({
    id: `pexels-${p.id}`,
    thumb: p.src.medium,
    full: p.src.large2x,
    w: p.width,
    h: p.height,
    credit: `Photo: ${clean(p.photographer, 40)} / Pexels`,
    link: p.url,
    source: 'Pexels' as const,
    license: 'Pexels License',
  }))
}

async function commons(q: string): Promise<Photo[]> {
  if (!q) return []
  const u = new URL('https://commons.wikimedia.org/w/api.php')
  for (const [k, v] of Object.entries({ action: 'query', format: 'json', generator: 'search', gsrsearch: `filetype:bitmap ${q}`, gsrnamespace: '6', gsrlimit: '20', prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '1600', origin: '*' })) u.searchParams.set(k, v)
  const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) })
  if (!r.ok) {
    console.warn('[glow] refs commons', r.status)
    return []
  }
  type Info = { thumburl?: string; thumbwidth?: number; thumbheight?: number; descriptionurl: string; extmetadata?: Record<string, { value?: string }> }
  const d = (await r.json()) as { query?: { pages?: Record<string, { pageid: number; title: string; index?: number; imageinfo?: Info[] }> } }
  const pages = Object.values(d.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
  const out: Photo[] = []
  for (const p of pages) {
    const ii = p.imageinfo?.[0]
    const meta = ii?.extmetadata ?? {}
    const lic = clean(meta.LicenseShortName?.value, 40)
    if (!ii?.thumburl || !FREE.test(lic)) continue
    const artist = clean(meta.Artist?.value, 40) || 'Unknown'
    const pd = /^(public domain|pd|pdm|cc0|cc[- ]?zero)$/i.test(lic)
    out.push({
      id: `commons-${p.pageid}`,
      thumb: ii.thumburl.replace(/\/\d+px-/, '/480px-'),
      full: ii.thumburl,
      w: ii.thumbwidth ?? 1600,
      h: ii.thumbheight ?? 900,
      credit: pd ? `Photo: ${artist} / Wikimedia Commons` : `Photo: ${artist}, ${lic} / Wikimedia Commons`,
      link: ii.descriptionurl,
      source: 'Wikimedia Commons',
      license: lic,
    })
  }
  return out
}

async function photos(body: Record<string, unknown>): Promise<Response> {
  const q = clean(body.query, 80)
  const alt = clean(body.alt, 40)
  if (!q && !alt) throw new AuthError(400, 'Say what to look for.')
  const [a, b] = await Promise.all([pexels(q || alt).catch(() => []), commons(q || alt).catch(() => [])])
  // (Pexels first: no credit needed, and its photos are made to be used)
  const list = [...a.slice(0, 6), ...b.slice(0, 6)].slice(0, 9)
  return Response.json({ photos: list, pexels: !!process.env.PEXELS_API_KEY })
}

async function image(body: Record<string, unknown>): Promise<Response> {
  let url: URL
  try {
    url = new URL(String(body.url ?? ''))
  } catch {
    throw new AuthError(400, 'Not a photo address.')
  }
  if (url.protocol !== 'https:' || !IMAGE_HOSTS.has(url.hostname)) throw new AuthError(400, 'Only photos from the free libraries.')
  const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'error', signal: AbortSignal.timeout(15000) })
  const type = r.headers.get('content-type') ?? ''
  if (!r.ok || !/^image\/(jpeg|png|webp)/.test(type)) throw new AuthError(502, 'That photo couldn’t be fetched.')
  // (said too big up front: not downloaded at all)
  if (Number(r.headers.get('content-length')) > MAX_IMAGE) throw new AuthError(413, 'That photo is too big.')
  const buf = await r.arrayBuffer()
  if (buf.byteLength > MAX_IMAGE) throw new AuthError(413, 'That photo is too big.')
  return new Response(buf, { headers: { 'content-type': type, 'cache-control': 'private, max-age=86400' } })
}

const LOCATE = `You get frames from a video clip the user owns (a film or a show), each with its time in seconds, and a scene they want from it: what it shows, the work's title, and the line from a talk show that mentions it. Find where that scene is. Answer the times of up to 3 frames, best first, where the scene is clearest (the moment itself, not the build-up). If nothing matches, answer the frames that best fit what's described.`

async function locate(req: Request, body: Record<string, unknown>): Promise<Response> {
  const session = requireUser(req.headers.get('cookie'))
  await requireBalance(session.uid)
  const raw = Array.isArray(body.frames) ? body.frames : []
  const frames = raw.slice(0, MAX_FRAMES).flatMap((f: Record<string, unknown>) =>
    Number.isFinite(Number(f?.t)) && typeof f?.jpeg === 'string' && f.jpeg.length <= MAX_JPEG && /^[A-Za-z0-9+/=]+$/.test(f.jpeg) ? [{ t: Number(f.t), jpeg: f.jpeg }] : [],
  )
  if (frames.length < 2) throw new AuthError(400, 'Send frames of the clip.')
  await guardAi(session.uid, 'ref-locate', session.admin)
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new AuthError(503, 'Gemini isn’t set up on the server yet (GEMINI_API_KEY).')
  const parts: Part[] = [{ text: `Scene: ${clean(body.subject, 80) || '(not said)'}\nTitle: ${clean(body.title, 60) || '(not said)'}\nMentioned as: ${clean(body.quote, 200) || '(not said)'}` }]
  for (const f of frames) parts.push({ text: `t=${f.t.toFixed(1)}` }, { inlineData: { mimeType: 'image/jpeg', data: f.jpeg } })
  const res = await new GoogleGenAI({ apiKey }).models.generateContent({
    model: MODEL,
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction: LOCATE,
      responseMimeType: 'application/json',
      responseJsonSchema: { type: 'object', properties: { at: { type: 'array', items: { type: 'number' } } }, required: ['at'], additionalProperties: false },
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
      maxOutputTokens: 4096,
    },
  })
  let at: number[] = []
  try {
    at = (JSON.parse(res.text ?? '{}') as { at?: unknown[] }).at?.map(Number).filter(Number.isFinite) ?? []
  } catch {
    throw new AuthError(502, 'Gemini’s answer couldn’t be read.')
  }
  // (only times it was shown)
  at = at.filter((t) => frames.some((f) => Math.abs(f.t - t) < 0.06)).slice(0, 3)
  if (!at.length) throw new AuthError(502, 'Gemini didn’t find the scene.')
  const tokens = await spendTokens(session.uid, 0, 'ref-locate')
  return Response.json({ at, tokens })
}

async function handle(req: Request): Promise<Response> {
  try {
    const origin = req.headers.get('origin')
    if (origin && new URL(origin).host !== new URL(req.url).host) throw new AuthError(403, 'Not allowed from this site.')
    const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>
    if (body.action === 'locate') return await locate(req, body)
    // (searching and fetching photos: signed in, and not too often)
    const session = requireUser(req.headers.get('cookie'))
    if (!allow(`refs:${session.uid}`, body.action === 'image' ? 60 : 20, 60_000)) throw new AuthError(429, 'Too many requests — wait a minute and try again.')
    if (body.action === 'photos') return await photos(body)
    if (body.action === 'image') return await image(body)
    throw new AuthError(400, 'Unknown action.')
  } catch (err) {
    // (a known refusal — signed out, out of tokens, the policy not accepted yet — keeps its status and words)
    const known = err instanceof AuthError || err instanceof BillingError
    const status = known ? err.status : 502
    if (status >= 500) console.error('[glow] refs', err)
    return Response.json({ error: known ? err.message : 'That didn’t work — try again.' }, { status })
  }
}

// (every Gemini call is metered on the shared Flux ledger: flux-billing/)
export const POST = (req: Request) => withBillingRequest('glow', 'refs', req, () => handle(req))
