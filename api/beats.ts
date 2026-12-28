import { GoogleGenAI, MediaResolution, ThinkingLevel, type Part } from '../flux-billing/google.js'
import { BillingError, withBillingRequest } from '../flux-billing/ledger.js'
import { guardAi } from '../server/aiGuard.js'
import { AuthError, requireBalance, requireUser, spendTokens } from '../server/fluxAuth.js'

// The show's auto edit, "Gemini" mode. The app finds the moments on the
// device (every caption line, laughs and gasps between them, with what it
// saw and heard: src/lib/show/emotions.ts findMoments) and sends them with a
// few small frames of the busiest ones. Gemini picks the moments that get a
// host reaction, which host reacts, the emotion and the bubble's words.
// Text is cheap; the frames are the cost, so only ~24 go, low resolution:
// a 30-minute episode is a cent or two. The app remembers the answer.
//
// With the episode's sound as well (multipart: `meta` = the JSON above,
// `audio` = the whole talk as small Opus/AAC), Gemini listens to all of it
// first — tone, timing, who laughs at whose joke — and also plans the edit:
// the dull stretches to cut, each joke's setup (kept with its punchline),
// the cold open, the topics, and the best stretches for 9:16 shorts. All of
// it in moment numbers, so times come from the captions, not its ears.
// ~32 tokens a second of sound: a 30-minute episode is a few cents.
//
// Only for a signed-in Flux account with tokens left, within the per-account
// limits of server/aiGuard.ts. What it costs is metered on the shared Flux
// ledger (flux-billing/: the model's real usage, 1 Flux Token = US$0.001).

// (same ids as EMOTIONS in src/lib/show/emotions.ts)
const EMOTIONS = {
  eyeroll: 'eye roll: unimpressed, sarcastic, "whatever"',
  speechless: 'speechless: lost for words at something absurd or cringe',
  shy: 'shy: flattered, embarrassed, being complimented or teased about love',
  shocked: 'shocked: surprising news, a twist, "no way?!"',
  scared: 'scared: something scary or a threat ("you are dead")',
  shrink: 'shrink: caught out, guilty, apologising, being scolded',
  lol: 'LOL: something genuinely funny, a punchline, laughing',
  extra: 'extra: showing off, diva, smug, self-praise',
  sob: 'sobbing: sad, moved, a loss, fake crying for comedy',
} as const
type EmotionId = keyof typeof EMOTIONS
const IDS = Object.keys(EMOTIONS) as EmotionId[]

const MODEL = 'gemini-3-flash-preview'
const MAX_AUDIO = 3_400_000 // bytes (the request itself must stay under Vercel's 4.5 MB)
const AUDIO_TYPES = ['audio/ogg', 'audio/aac', 'audio/mpeg', 'audio/wav']
const MAX_MOMENTS = 1500
const MAX_CHARS = 60000
const MAX_FRAMES = 24
const MAX_JPEG = 80_000 // base64 chars (a 320 px frame is ~20k)
const CUE = /^(laugh|gasp|smile|brows)(:(husky|fox|shiba|alien|bear))?$|^loud$/
// (same ids as Host in src/lib/show/avatars.ts: the animal head each host wears)
const HOSTS = ['husky', 'fox', 'shiba', 'alien', 'bear'] as const
type Host = (typeof HOSTS)[number]
const NAME: Record<Host, string> = { husky: 'Depay (husky)', fox: 'Phos (fox)', shiba: 'Mugi (shiba)', alien: 'Xeo (alien)', bear: 'Kuma (bear)' }
const DUO: Host[] = ['husky', 'fox']
const isHost = (x: unknown): x is Host => HOSTS.includes(x as Host)

/** The brief, for the hosts in this video (left to right). */
const systemFor = (cast: Host[]) => `You edit 加州迪斯科 (California Disco), a ${cast.length === 1 ? 'one-host' : cast.length === 2 ? 'two-host' : 'three-host'} Chinese talk show filmed from a fixed camera. ${seats(cast)}; ${cast.length === 1 ? 'the host wears a cartoon animal head' : cast.length === 2 ? 'both wear cartoon animal heads' : 'all wear cartoon animal heads'}. The editor adds a pop-up beat at the funniest moments: a pixel avatar of a host making a reaction, a short speech bubble and a sound effect.

You get the talk as numbered moments: each caption line with its time and who said it (${cast.map((h) => `"${h}"`).join(', ')}, or "?" when unknown), plus moments with no words (a laugh or a gasp between lines). Each may carry cues the editor measured: laugh (laughter heard, ":${cast[cast.length - 1]}" = who laughs), loud (an outburst), smile:<host> and brows:<host> (that host smiled or raised their brows), gasp:<host> (mouth suddenly wide open). Some moments come with a small video frame (the real hosts, before the animal heads are added; ${cast.map((h, i) => `${NAME[h]} ${cast.length === 1 ? 'in the middle' : i === 0 ? 'on the left' : i === cast.length - 1 ? 'on the right' : 'in the middle'}`).join(', ')}). Use the words first, the cues and frames to judge how it landed and who reacts.

Pick the moments that deserve a beat. For each, choose:
- emotion, one of:
${IDS.map((id) => `  - ${id}: ${EMOTIONS[id]}`).join('\n')}
- host: whose reaction it is. ${cast.length === 1 ? 'There is one host: always ' + cast[0] + '.' : `Often a listener reacting to another's line (${NAME[cast[cast.length - 1]]} announces news, ${NAME[cast[0]]} is shocked), sometimes the speaker (laughing at their own joke, fake crying).`}
- say: the bubble, at most 8 Chinese characters (or 3 short English words), in the show's playful roast tone. Reuse the line's own words when they are short and punchy.

Pick at most one beat per 3 seconds, and only moments that land; leave flat lines out. A real laugh after a line is the strongest sign a line landed. Answer in the language of the captions.

Also mark refs: the moments where a host mentions something the audience would want to see — a photo or a place they describe (kind "photo"), a scene from a film or a TV show (kind "film"), a song (kind "mv": a few seconds of its music video). Only concrete things one could actually show, and only where a picture adds to the joke or story; not every passing mention. At most 8, at least 20 s apart, never on a punchline or the reaction to it. For each:
- moment: the line that mentions it;
- kind: photo, film or mv;
- subject: what the picture should show, at most 12 Chinese characters (or 6 words), concrete ("泰坦尼克号船头张开双臂", "海边紫色日落");
- title: the film's, show's or song's title as it is known (with the singer for a song, "晴天 - 周杰伦"), or "" when none;
- query: 2–5 English words to search a free stock-photo library for it ("" for a film or a song);
- seconds: how long to show it, 2–6.`

const seats = (cast: Host[]) =>
  cast.length === 1 ? `${NAME[cast[0]]} sits alone` : cast.length === 2 ? `${NAME[cast[0]]} sits left, ${NAME[cast[1]]} sits right` : `${NAME[cast[0]]} sits left, ${NAME[cast[1]]} in the middle, ${NAME[cast[2]]} right`

const LISTEN = `

You also get the episode's sound: listen to all of it before you answer. Hear how each line is said (deadpan, sarcastic, teasing, fake-serious), the timing of the comeback, and who laughs at whose joke. Trust what you hear over the measured cues. The hosts are close friends who roast each other — never a couple.

Then plan the edit, the way a professional short-video editor would after watching the whole thing. Refer to moments only by their numbers.
- For each pick, setup: the number of the moment where that joke's setup begins (the line that makes the punchline land; the pick's own number when it needs none). The setup is kept, and the beat lands on the punchline.
- dull: stretches to cut — rambling, repeating, off-topic asides, dead air, false starts, logistics ("let's move on", "where was I"). Only whole stretches the episode is better without; never a setup, punchline, or the reaction after it. [from, to] inclusive.
- topics: where each new subject starts, with a 2–6 word title.
- hook: the cold open, 3–6 s that make someone stop scrolling: the strongest joke or reveal, ending on the reaction. [from, to], and a title of at most 14 Chinese characters (or 6 words) that teases it without giving it away.
- shorts: up to 5 stretches of 20–55 s that each stand alone (they start where the bit starts, not mid-thought, and end on a laugh or a sting), best first, each with a title of at most 14 Chinese characters (or 6 words).`

const SCHEMA = {
  type: 'object',
  properties: {
    picks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          moment: { type: 'integer' },
          emotion: { type: 'string', enum: IDS },
          host: { type: 'string', enum: DUO as string[] },
          say: { type: 'string' },
        },
        required: ['moment', 'emotion', 'host', 'say'],
        additionalProperties: false,
      },
    },
    refs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          moment: { type: 'integer' },
          kind: { type: 'string', enum: ['photo', 'film', 'mv'] },
          subject: { type: 'string' },
          title: { type: 'string' },
          query: { type: 'string' },
          seconds: { type: 'number' },
        },
        required: ['moment', 'kind', 'subject', 'title', 'query', 'seconds'],
        additionalProperties: false,
      },
    },
  },
  required: ['picks', 'refs'],
  additionalProperties: false,
}

// (when it listens: the plan as well)
const span = { type: 'object', properties: { from: { type: 'integer' }, to: { type: 'integer' } }, required: ['from', 'to'], additionalProperties: false }
const titled = { ...span, properties: { ...span.properties, title: { type: 'string' } }, required: ['from', 'to', 'title'] }
const LISTEN_SCHEMA = {
  ...SCHEMA,
  properties: {
    picks: { ...SCHEMA.properties.picks, items: { ...SCHEMA.properties.picks.items, properties: { ...SCHEMA.properties.picks.items.properties, setup: { type: 'integer' } }, required: [...SCHEMA.properties.picks.items.required, 'setup'] } },
    dull: { type: 'array', items: span },
    topics: { type: 'array', items: { type: 'object', properties: { from: { type: 'integer' }, title: { type: 'string' } }, required: ['from', 'title'], additionalProperties: false } },
    hook: titled,
    shorts: { type: 'array', items: titled },
    refs: SCHEMA.properties.refs,
  },
  required: ['picks', 'refs', 'dull', 'topics', 'hook', 'shorts'],
}
type Span = { from: number; to: number }
type Titled = Span & { title: string }

interface Moment {
  text: string
  start: number
  end: number
  who: Host | null
  cues: string[]
}

/** A schema with the hosts allowed narrowed to `cast`. */
const forCast = <T extends typeof SCHEMA>(schema: T, cast: Host[]): T => ({
  ...schema,
  properties: { ...schema.properties, picks: { ...schema.properties.picks, items: { ...schema.properties.picks.items, properties: { ...schema.properties.picks.items.properties, host: { type: 'string', enum: cast } } } } },
})

function read(body: unknown): { moments: Moment[]; frames: { moment: number; jpeg: string }[]; cast: Host[] } {
  // who's in it, left to right (1–3 different heads; else the usual pair)
  const rawCast = (body as { cast?: unknown })?.cast
  const cast = Array.isArray(rawCast) && rawCast.length >= 1 && rawCast.length <= 3 && rawCast.every(isHost) && new Set(rawCast).size === rawCast.length ? (rawCast as Host[]) : DUO
  const raw = (body as { moments?: unknown })?.moments
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MOMENTS) throw new AuthError(400, `Send 1–${MAX_MOMENTS} moments.`)
  let chars = 0
  const moments = raw.map((m: Record<string, unknown>) => {
    const text = typeof m?.text === 'string' ? m.text.slice(0, 300) : ''
    const start = Number(m?.start)
    const end = Number(m?.end)
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw new AuthError(400, 'Each moment needs start and end.')
    const cues = Array.isArray(m?.cues) ? m.cues.filter((c): c is string => typeof c === 'string' && CUE.test(c)).slice(0, 8) : []
    chars += text.length
    return { text, start, end, cues, who: isHost(m?.who) && cast.includes(m.who) ? m.who : null } as Moment
  })
  if (chars > MAX_CHARS) throw new AuthError(413, 'Too much text for one call.')
  const rawFrames = (body as { frames?: unknown }).frames
  const frames = (Array.isArray(rawFrames) ? rawFrames : []).slice(0, MAX_FRAMES).flatMap((f: Record<string, unknown>) =>
    Number.isInteger(f?.moment) && (f.moment as number) >= 0 && (f.moment as number) < moments.length && typeof f?.jpeg === 'string' && f.jpeg.length <= MAX_JPEG && /^[A-Za-z0-9+/=]+$/.test(f.jpeg)
      ? [{ moment: f.moment as number, jpeg: f.jpeg }]
      : [],
  )
  return { moments, frames, cast }
}

const isIdx = (x: unknown, n: number): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < n

/** The request: JSON, or multipart with the JSON in `meta` and the sound in `audio`. */
async function body(req: Request): Promise<{ json: unknown; audio: { data: string; type: string } | null }> {
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return { json: await req.json().catch(() => null), audio: null }
  const form = await req.formData().catch(() => null)
  const meta = form?.get('meta')
  const file = form?.get('audio')
  if (typeof meta !== 'string') throw new AuthError(400, 'Send the moments as meta.')
  if (!(file instanceof Blob) || !file.size) return { json: JSON.parse(meta), audio: null }
  const type = file.type.split(';')[0]
  if (!AUDIO_TYPES.includes(type)) throw new AuthError(415, 'Send the sound as Ogg, AAC, MP3 or WAV.')
  if (file.size > MAX_AUDIO) throw new AuthError(413, 'The sound is too big for one call.')
  return { json: JSON.parse(meta), audio: { data: Buffer.from(await file.arrayBuffer()).toString('base64'), type } }
}

async function handle(req: Request): Promise<Response> {
  try {
    // (only Glow's own pages: a browser elsewhere sends its own Origin)
    const origin = req.headers.get('origin')
    if (origin && new URL(origin).host !== new URL(req.url).host) throw new AuthError(403, 'Not allowed from this site.')
    const session = requireUser(req.headers.get('cookie'))
    await requireBalance(session.uid)
    const got = await body(req).catch((e) => {
      throw e instanceof AuthError ? e : new AuthError(400, 'The request couldn’t be read.')
    })
    const { moments, frames, cast } = read(got.json)
    const audio = got.audio
    // (the sound's start on the captions' clock: times are given from it)
    const t0 = audio ? Math.max(0, Number((got.json as { t0?: unknown })?.t0) || 0) : 0
    await guardAi(session.uid, 'auto-edit', session.admin)
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) throw new AuthError(503, 'Gemini isn’t set up on the server yet (GEMINI_API_KEY).')

    const transcript = moments
      .map((m, i) => `${i} [${(m.start - t0).toFixed(1)}–${(m.end - t0).toFixed(1)}s] ${m.text ? `${m.who ?? '?'}: ${m.text}` : '(no words)'}${m.cues.length ? `  {${m.cues.join(', ')}}` : ''}`)
      .join('\n')
    const parts: Part[] = [{ text: transcript }]
    if (audio) parts.push({ text: 'The episode’s sound (times above are from its start):' }, { inlineData: { mimeType: audio.type, data: audio.data } })
    for (const f of frames) parts.push({ text: `Frame of moment ${f.moment}:` }, { inlineData: { mimeType: 'image/jpeg', data: f.jpeg } })
    const res = await new GoogleGenAI({ apiKey }).models.generateContent({
      model: MODEL,
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: audio ? systemFor(cast) + LISTEN : systemFor(cast),
        responseMimeType: 'application/json',
        responseJsonSchema: forCast(audio ? LISTEN_SCHEMA : SCHEMA, cast),
        // (planning a whole episode wants more thought than picking beats)
        thinkingConfig: { thinkingLevel: audio ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW },
        mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
        // (thinking counts toward it; a whole episode's plan is long)
        maxOutputTokens: 32768,
      },
    })
    let parsed: { picks?: { moment: number; emotion: string; host: string; say: string; setup?: number }[]; dull?: Span[]; topics?: { from: number; title: string }[]; hook?: Titled; shorts?: Titled[]; refs?: { moment: number; kind: string; subject: string; title: string; query: string; seconds: number }[] }
    try {
      parsed = JSON.parse(res.text ?? '')
    } catch {
      throw new AuthError(502, 'Gemini’s answer couldn’t be read.')
    }
    // (checked again: the app only trusts what it can place)
    const picks = (parsed.picks ?? [])
      .filter((p) => Number.isInteger(p.moment) && p.moment >= 0 && p.moment < moments.length && IDS.includes(p.emotion as EmotionId) && isHost(p.host) && cast.includes(p.host))
      .map((p) => ({ moment: p.moment, emotion: p.emotion, host: p.host, say: String(p.say ?? '').trim().slice(0, 16), ...(audio && isIdx(p.setup, moments.length) && p.setup! <= p.moment ? { setup: p.setup } : {}) }))
    const n = moments.length
    const ok = (x: Span | undefined): x is Span => !!x && isIdx(x.from, n) && isIdx(x.to, n) && x.from <= x.to
    const title = (t: unknown) => String(t ?? '').trim().slice(0, 30)
    const plan = audio
      ? {
          dull: (parsed.dull ?? []).filter(ok).map(({ from, to }) => ({ from, to })),
          topics: (parsed.topics ?? []).filter((x) => isIdx(x?.from, n)).map((x) => ({ from: x.from, title: title(x.title) })),
          hook: ok(parsed.hook) ? { from: parsed.hook.from, to: parsed.hook.to, title: title(parsed.hook.title) } : null,
          shorts: (parsed.shorts ?? []).filter(ok).slice(0, 5).map((x) => ({ from: x.from, to: x.to, title: title(x.title) })),
        }
      : undefined
    // (the mentions worth a picture: concrete, apart, few)
    const refs = (parsed.refs ?? [])
      .filter((r) => isIdx(r?.moment, n) && ['photo', 'film', 'mv'].includes(r.kind))
      .sort((a, b) => a.moment - b.moment)
      .slice(0, 8)
      .map((r) => ({ moment: r.moment, kind: r.kind, subject: title(r.subject), title: title(r.title), query: title(r.query).replace(/[^\w\s'-]/g, ''), seconds: Math.max(2, Math.min(6, Number(r.seconds) || 4)) }))
    const tokens = await spendTokens(session.uid, 0, 'auto-edit')
    return Response.json({ picks, plan, refs, tokens })
  } catch (err) {
    // (a known refusal — signed out, out of tokens, the policy not accepted yet — keeps its status and words)
    const known = err instanceof AuthError || err instanceof BillingError
    const status = known ? err.status : 502
    if (status >= 500) console.error('[glow] beats', err)
    const message = known ? err.message : 'Gemini couldn’t read the talk.'
    return Response.json({ error: message }, { status })
  }
}

// (every Gemini call is metered on the shared Flux ledger: flux-billing/)
export const POST = (req: Request) => withBillingRequest('glow', 'auto-edit', req, () => handle(req))
