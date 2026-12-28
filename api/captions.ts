import { GoogleGenAI, ThinkingLevel, type Part } from '../flux-billing/google.js'
import { BillingError, withBillingRequest } from '../flux-billing/ledger.js'
import { guardAi } from '../server/aiGuard.js'
import { AuthError, requireBalance, requireUser, spendTokens } from '../server/fluxAuth.js'

// The caption studio's AI review. The app makes the captions on the device
// (speech model + voice prints) and sends them, numbered, with who it
// thinks says each line, the speakers' names, words the person listed
// (names, the show's name, foreign words), and the whole talk as small
// Opus/AAC. Gemini listens to all of it and proofreads: misheard words
// (homophones, names, listed words), lines given to the wrong speaker.
// It says which fixes it's sure of (the app makes those) and which a
// person should decide. Times come from the captions, not its ears.
//
// Only for a signed-in Flux account with tokens left, within the
// per-account limits of server/aiGuard.ts; metered on the shared Flux
// ledger (flux-billing/: the model's real usage).

const MODEL = 'gemini-3-flash-preview'
const MAX_AUDIO = 3_400_000 // bytes (the request itself must stay under Vercel's 4.5 MB)
const AUDIO_TYPES = ['audio/ogg', 'audio/aac', 'audio/mpeg', 'audio/wav']
const MAX_LINES = 2500
const MAX_CHARS = 80000

interface Line {
  text: string
  start: number
  end: number
  /** the speaker's number (0 = first name), -1 unknown */
  who: number
  /** the speech model wasn't sure of this word */
  weak?: string
}

const SYSTEM = (names: string[], vocab: string) => `You proofread the captions of a recorded conversation${names.length > 1 ? ` between ${names.length} people: ${names.map((n, i) => `${i} = ${n}`).join(', ')}` : ''}. A speech model wrote them; a voice model guessed who says each line.${vocab ? `\n\nWords that come up (names, titles, foreign words; spell them exactly so): ${vocab}` : ''}

You get the numbered lines ("n [start–end s] speaker: text", "?" when the speaker is unknown, {unsure: word} where the speech model doubted a word) and the sound. Listen to all of it, then return fixes:
- text: the line as actually said, when words are misheard (homophones, a name or listed word written wrong, a dropped or extra word). Keep the speaker's own words, wording, language and script; don't polish, translate or summarise; keep it about the same length. Leave punctuation alone unless a sentence is cut wrongly.
- who: the speaker's number, when the line is someone else's (listen to the voice; use the conversation: an answer follows a question).
- sure: true only when you clearly hear it (or it's the listed spelling of a word plainly said); false when it's a judgment call or the audio is unclear.
- why: a short reason for the person, at most 20 Chinese characters (or 10 English words), in the captions' language ("听起来是「Waymo」", "这是 Fox 的声音").

Only lines that need a fix; leave correct lines out. Never invent lines.`

const SCHEMA = {
  type: 'object',
  properties: {
    fixes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          line: { type: 'integer' },
          text: { type: 'string' },
          who: { type: 'integer' },
          sure: { type: 'boolean' },
          why: { type: 'string' },
        },
        required: ['line', 'sure', 'why'],
        additionalProperties: false,
      },
    },
  },
  required: ['fixes'],
  additionalProperties: false,
}

export function read(json: unknown): { lines: Line[]; names: string[]; vocab: string } {
  const b = (json ?? {}) as { lines?: unknown; names?: unknown; vocab?: unknown }
  const names = (Array.isArray(b.names) ? b.names : []).slice(0, 3).map((n) => String(n ?? '').trim().slice(0, 24))
  const vocab = String(b.vocab ?? '').replace(/\s+/g, ' ').trim().slice(0, 400)
  if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > MAX_LINES) throw new AuthError(400, `Send 1–${MAX_LINES} lines.`)
  let chars = 0
  const lines = b.lines.map((l: Record<string, unknown>) => {
    const text = typeof l?.text === 'string' ? l.text.slice(0, 300) : ''
    const start = Number(l?.start)
    const end = Number(l?.end)
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw new AuthError(400, 'Each line needs start and end.')
    const who = Number.isInteger(l?.who) && (l.who as number) >= 0 && (l.who as number) < Math.max(1, names.length) ? (l.who as number) : -1
    const weak = typeof l?.weak === 'string' ? l.weak.slice(0, 12) : undefined
    chars += text.length
    return { text, start, end, who, ...(weak ? { weak } : {}) }
  })
  if (chars > MAX_CHARS) throw new AuthError(413, 'Too much text for one call.')
  return { lines, names, vocab }
}

async function handle(req: Request): Promise<Response> {
  try {
    const origin = req.headers.get('origin')
    if (origin && new URL(origin).host !== new URL(req.url).host) throw new AuthError(403, 'Not allowed from this site.')
    const session = requireUser(req.headers.get('cookie'))
    await requireBalance(session.uid)
    if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) throw new AuthError(400, 'Send the captions and the sound.')
    const form = await req.formData().catch(() => null)
    const meta = form?.get('meta')
    const file = form?.get('audio')
    if (typeof meta !== 'string') throw new AuthError(400, 'Send the captions as meta.')
    if (!(file instanceof Blob) || !file.size) throw new AuthError(400, 'Send the sound as audio.')
    const type = file.type.split(';')[0]
    if (!AUDIO_TYPES.includes(type)) throw new AuthError(415, 'Send the sound as Ogg, AAC, MP3 or WAV.')
    if (file.size > MAX_AUDIO) throw new AuthError(413, 'The sound is too big for one call.')
    let json: unknown
    try {
      json = JSON.parse(meta)
    } catch {
      throw new AuthError(400, 'The request couldn’t be read.')
    }
    const { lines, names, vocab } = read(json)
    await guardAi(session.uid, 'caption-review', session.admin)
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) throw new AuthError(503, 'Gemini isn’t set up on the server yet (GEMINI_API_KEY).')

    const transcript = lines
      .map((l, i) => `${i} [${l.start.toFixed(1)}–${l.end.toFixed(1)}s] ${l.who >= 0 ? names[l.who] || l.who : '?'}: ${l.text}${l.weak ? `  {unsure: ${l.weak}}` : ''}`)
      .join('\n')
    const parts: Part[] = [{ text: transcript }, { text: 'The sound (times above are from its start):' }, { inlineData: { mimeType: type, data: Buffer.from(await file.arrayBuffer()).toString('base64') } }]
    const res = await new GoogleGenAI({ apiKey }).models.generateContent({
      model: MODEL,
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: SYSTEM(names.filter(Boolean).length ? names : [], vocab),
        responseMimeType: 'application/json',
        responseJsonSchema: SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        maxOutputTokens: 32768,
      },
    })
    let parsed: { fixes?: { line: number; text?: string; who?: number; sure?: boolean; why?: string }[] }
    try {
      parsed = JSON.parse(res.text ?? '')
    } catch {
      throw new AuthError(502, 'Gemini’s answer couldn’t be read.')
    }
    // (checked again: only lines that exist, speakers that exist)
    const n = lines.length
    const k = Math.max(1, names.length)
    const fixes = (parsed.fixes ?? [])
      .filter((f) => Number.isInteger(f?.line) && f.line >= 0 && f.line < n)
      .map((f) => ({
        line: f.line,
        ...(typeof f.text === 'string' && f.text.trim() ? { text: f.text.trim().slice(0, 300) } : {}),
        ...(Number.isInteger(f.who) && f.who! >= 0 && f.who! < k ? { who: f.who } : {}),
        sure: f.sure === true,
        why: String(f.why ?? '').trim().slice(0, 40),
      }))
    const tokens = await spendTokens(session.uid, 0, 'caption-review')
    return Response.json({ fixes, tokens })
  } catch (err) {
    // (a known refusal — signed out, out of tokens, the policy not accepted yet — keeps its status and words)
    const known = err instanceof AuthError || err instanceof BillingError
    const status = known ? err.status : 502
    if (status >= 500) console.error('[glow] captions', err)
    const message = known ? err.message : 'Gemini couldn’t review the captions.'
    return Response.json({ error: message }, { status })
  }
}

// (every Gemini call is metered on the shared Flux ledger: flux-billing/)
export const POST = (req: Request) => withBillingRequest('glow', 'caption-review', req, () => handle(req))
