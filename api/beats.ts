import Anthropic from '@anthropic-ai/sdk'

// The show's auto edit, "Claude" mode: Claude reads the captions (with who
// said each line) and picks the lines that get a host reaction, which host
// reacts, the emotion and the bubble's words. The app then places them like
// its own on-device picks (src/lib/show/emotions.ts pickBeats).
//
// ponytail: no sign-in on Glow, so anyone who scripts this endpoint spends
// the key's credit; the caps below bound one call (~a cent). Upgrade path:
// the Flux sign-in + token balance Finance's api/gemini.ts uses.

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

const MAX_LINES = 400
const MAX_CHARS = 30000

const SYSTEM = `You edit 加州迪斯科 (California Disco), a two-host Chinese talk show filmed from a fixed camera. Husky sits left, Fox sits right; both wear cartoon animal heads. The editor adds a pop-up beat at the funniest moments: a pixel avatar of a host making a reaction, a short speech bubble and a sound effect.

You get the captions, one per line, each with its index and who said it ("husky", "fox", or "?" when unknown). Pick the lines that deserve a beat. For each, choose:
- emotion, one of:
${IDS.map((id) => `  - ${id}: ${EMOTIONS[id]}`).join('\n')}
- host: whose reaction it is. Often the listener reacting to the other's line (Fox announces news, Husky is shocked), sometimes the speaker (laughing at their own joke, fake crying).
- say: the bubble, at most 8 Chinese characters (or 3 short English words), in the show's playful roast tone. Reuse the line's own words when they are short and punchy.

Pick at most one beat per 3 seconds of talk, and only moments that land; leave flat lines out. Answer in the language of the captions.`

const SCHEMA = {
  type: 'object',
  properties: {
    picks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          line: { type: 'integer' },
          emotion: { type: 'string', enum: IDS },
          host: { type: 'string', enum: ['husky', 'fox'] },
          say: { type: 'string' },
        },
        required: ['line', 'emotion', 'host', 'say'],
        additionalProperties: false,
      },
    },
  },
  required: ['picks'],
  additionalProperties: false,
}

interface Line {
  text: string
  start: number
  end: number
  who: 'husky' | 'fox' | null
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function readLines(body: unknown): Line[] {
  const raw = (body as { lines?: unknown })?.lines
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LINES) throw new HttpError(400, `Send 1–${MAX_LINES} lines.`)
  let chars = 0
  const lines = raw.map((l: Record<string, unknown>) => {
    const text = typeof l?.text === 'string' ? l.text.slice(0, 300) : ''
    const start = Number(l?.start)
    const end = Number(l?.end)
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw new HttpError(400, 'Each line needs start and end.')
    chars += text.length
    return { text, start, end, who: l?.who === 'husky' || l?.who === 'fox' ? l.who : null } as Line
  })
  if (chars > MAX_CHARS) throw new HttpError(413, 'Too much text for one call.')
  return lines
}

export async function POST(req: Request): Promise<Response> {
  try {
    // (only Glow's own pages: a browser elsewhere sends its own Origin)
    const origin = req.headers.get('origin')
    if (origin && new URL(origin).host !== new URL(req.url).host) throw new HttpError(403, 'Not allowed from this site.')
    const lines = readLines(await req.json().catch(() => null))
    if (!process.env.ANTHROPIC_API_KEY) throw new HttpError(503, 'Claude isn’t set up on the server yet (ANTHROPIC_API_KEY).')

    const transcript = lines.map((l, i) => `${i} [${l.start.toFixed(1)}–${l.end.toFixed(1)}s] ${l.who ?? '?'}: ${l.text}`).join('\n')
    const client = new Anthropic()
    const res = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: transcript }],
    })
    if (res.stop_reason === 'refusal') throw new HttpError(422, 'Claude declined these captions.')
    const text = res.content.find((b) => b.type === 'text')
    const parsed = JSON.parse(text && text.type === 'text' ? text.text : '{}') as { picks?: { line: number; emotion: string; host: string; say: string }[] }
    // (checked again: the app only trusts what it can place)
    const picks = (parsed.picks ?? [])
      .filter((p) => Number.isInteger(p.line) && p.line >= 0 && p.line < lines.length && IDS.includes(p.emotion as EmotionId) && (p.host === 'husky' || p.host === 'fox'))
      .map((p) => ({ line: p.line, emotion: p.emotion, host: p.host, say: String(p.say ?? '').trim().slice(0, 16) }))
    return Response.json({ picks })
  } catch (err) {
    const status = err instanceof HttpError ? err.status : err instanceof Anthropic.APIError ? 502 : 500
    if (status >= 500) console.error('[glow] beats', err)
    const message = err instanceof HttpError ? err.message : err instanceof Anthropic.RateLimitError ? 'Claude is busy, try again in a minute.' : 'Claude couldn’t read the captions.'
    return Response.json({ error: message }, { status })
  }
}
