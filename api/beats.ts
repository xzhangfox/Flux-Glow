import { GoogleGenAI, MediaResolution, ThinkingLevel, type Part } from '@google/genai'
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
// Only for a signed-in Flux account with tokens left, within the per-account
// limits of server/aiGuard.ts; each answer costs COST Flux Tokens.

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
const COST = 1
const MAX_MOMENTS = 1500
const MAX_CHARS = 60000
const MAX_FRAMES = 24
const MAX_JPEG = 80_000 // base64 chars (a 320 px frame is ~20k)
const CUE = /^(laugh|gasp|smile|brows)(:(husky|fox))?$|^loud$/

const SYSTEM = `You edit 加州迪斯科 (California Disco), a two-host Chinese talk show filmed from a fixed camera. Husky sits left, Fox sits right; both wear cartoon animal heads. The editor adds a pop-up beat at the funniest moments: a pixel avatar of a host making a reaction, a short speech bubble and a sound effect.

You get the talk as numbered moments: each caption line with its time and who said it ("husky", "fox", or "?" when unknown), plus moments with no words (a laugh or a gasp between lines). Each may carry cues the editor measured: laugh (laughter heard, ":fox" = who laughs), loud (an outburst), smile:<host> and brows:<host> (that host smiled or raised their brows), gasp:<host> (mouth suddenly wide open). Some moments come with a small video frame (the real hosts, before the animal heads are added; Husky on the left, Fox on the right). Use the words first, the cues and frames to judge how it landed and who reacts.

Pick the moments that deserve a beat. For each, choose:
- emotion, one of:
${IDS.map((id) => `  - ${id}: ${EMOTIONS[id]}`).join('\n')}
- host: whose reaction it is. Often the listener reacting to the other's line (Fox announces news, Husky is shocked), sometimes the speaker (laughing at their own joke, fake crying).
- say: the bubble, at most 8 Chinese characters (or 3 short English words), in the show's playful roast tone. Reuse the line's own words when they are short and punchy.

Pick at most one beat per 3 seconds, and only moments that land; leave flat lines out. A real laugh after a line is the strongest sign a line landed. Answer in the language of the captions.`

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
          host: { type: 'string', enum: ['husky', 'fox'] },
          say: { type: 'string' },
        },
        required: ['moment', 'emotion', 'host', 'say'],
        additionalProperties: false,
      },
    },
  },
  required: ['picks'],
  additionalProperties: false,
}

interface Moment {
  text: string
  start: number
  end: number
  who: 'husky' | 'fox' | null
  cues: string[]
}

function read(body: unknown): { moments: Moment[]; frames: { moment: number; jpeg: string }[] } {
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
    return { text, start, end, cues, who: m?.who === 'husky' || m?.who === 'fox' ? m.who : null } as Moment
  })
  if (chars > MAX_CHARS) throw new AuthError(413, 'Too much text for one call.')
  const rawFrames = (body as { frames?: unknown }).frames
  const frames = (Array.isArray(rawFrames) ? rawFrames : []).slice(0, MAX_FRAMES).flatMap((f: Record<string, unknown>) =>
    Number.isInteger(f?.moment) && (f.moment as number) >= 0 && (f.moment as number) < moments.length && typeof f?.jpeg === 'string' && f.jpeg.length <= MAX_JPEG && /^[A-Za-z0-9+/=]+$/.test(f.jpeg)
      ? [{ moment: f.moment as number, jpeg: f.jpeg }]
      : [],
  )
  return { moments, frames }
}

export async function POST(req: Request): Promise<Response> {
  try {
    // (only Glow's own pages: a browser elsewhere sends its own Origin)
    const origin = req.headers.get('origin')
    if (origin && new URL(origin).host !== new URL(req.url).host) throw new AuthError(403, 'Not allowed from this site.')
    const session = requireUser(req.headers.get('cookie'))
    await requireBalance(session.uid)
    const { moments, frames } = read(await req.json().catch(() => null))
    await guardAi(session.uid, 'auto-edit', session.admin)
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) throw new AuthError(503, 'Gemini isn’t set up on the server yet (GEMINI_API_KEY).')

    const transcript = moments
      .map((m, i) => `${i} [${m.start.toFixed(1)}–${m.end.toFixed(1)}s] ${m.text ? `${m.who ?? '?'}: ${m.text}` : '(no words)'}${m.cues.length ? `  {${m.cues.join(', ')}}` : ''}`)
      .join('\n')
    const parts: Part[] = [{ text: transcript }]
    for (const f of frames) parts.push({ text: `Frame of moment ${f.moment}:` }, { inlineData: { mimeType: 'image/jpeg', data: f.jpeg } })
    const res = await new GoogleGenAI({ apiKey }).models.generateContent({
      model: MODEL,
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: SYSTEM,
        responseMimeType: 'application/json',
        responseJsonSchema: SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
      },
    })
    let parsed: { picks?: { moment: number; emotion: string; host: string; say: string }[] }
    try {
      parsed = JSON.parse(res.text ?? '')
    } catch {
      throw new AuthError(502, 'Gemini’s answer couldn’t be read.')
    }
    // (checked again: the app only trusts what it can place)
    const picks = (parsed.picks ?? [])
      .filter((p) => Number.isInteger(p.moment) && p.moment >= 0 && p.moment < moments.length && IDS.includes(p.emotion as EmotionId) && (p.host === 'husky' || p.host === 'fox'))
      .map((p) => ({ moment: p.moment, emotion: p.emotion, host: p.host, say: String(p.say ?? '').trim().slice(0, 16) }))
    const tokens = await spendTokens(session.uid, COST, 'auto-edit')
    return Response.json({ picks, tokens })
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 502
    if (status >= 500) console.error('[glow] beats', err)
    const message = err instanceof AuthError ? err.message : 'Gemini couldn’t read the talk.'
    return Response.json({ error: message }, { status })
  }
}
