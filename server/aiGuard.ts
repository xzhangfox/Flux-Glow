import { createHash } from 'node:crypto'
import { AuthError, rest } from './fluxAuth.js'
import { allow } from './rateLimit.js'

// Limits on what one account can make the AI do, checked on the server
// before every model call. Shared by Flux, Flux Career, Flux Finance and Flux Glow (one
// copy in each repo — keep them in sync).
//
// Token balances are mostly charged by the browser (POST /api/tokens/spend
// before a feature runs), so a script that skips that step could call the AI
// for as long as its balance is above zero. These limits bound what such an
// account can cost, whatever the browser does:
//
//   * a burst limit per account (in memory, per server instance), and
//   * a daily call limit per account, kept in the database
//     (`plans` row `ai-quota-<date>-<hash of the account id>`, whose id
//     doesn't contain the account id, so the account's own token can't
//     reach it once the database is locked down).
//
// Admins (FLUX_ADMIN_EMAILS) are not limited.
//
// Environment (optional):
//   FLUX_AI_DAILY_CALLS   AI calls per account per UTC day (default 150).
//   FLUX_AI_BURST         AI calls per account per minute (default 20).

const DAILY = () => positive(process.env.FLUX_AI_DAILY_CALLS, 150)
const BURST = () => positive(process.env.FLUX_AI_BURST, 20)

function positive(v: string | undefined, fallback: number) {
  const n = Math.floor(Number(v))
  return Number.isFinite(n) && n > 0 ? n : fallback
}

// ---- Daily limit (kept in the database) -----------------------------------

const utcDate = () => new Date().toISOString().slice(0, 10)
const quotaId = (uid: string, date: string) => `ai-quota-${date}-${createHash('sha256').update(`flux-ai-quota:${uid}`).digest('hex').slice(0, 24)}`

/**
 * Before an AI call: refuses (429) an account that has made too many calls
 * this minute or today, else counts this one. `admin` skips both limits.
 */
export async function guardAi(uid: string, feature: string, admin = false) {
  if (admin) return
  if (!allow(`ai:${uid}`, BURST(), 60_000)) throw new AuthError(429, 'Too many AI requests — wait a minute and try again.')
  const date = utcDate()
  const id = quotaId(uid, date)
  let calls = 0
  try {
    const rows = (await (await rest(`plans?select=data&id=eq.${encodeURIComponent(id)}`)).json()) as { data?: { calls?: number } }[]
    calls = Number(rows[0]?.data?.calls) || 0
  } catch (err) {
    // (the account check just read the same database: a failure here is passing)
    console.warn('[ai-guard] quota not read:', (err as Error)?.message || err)
    return
  }
  if (calls >= DAILY()) {
    console.warn(`[ai-guard] daily limit reached ${JSON.stringify({ uid, feature, calls })}`)
    throw new AuthError(429, 'This account has reached today’s AI limit. It resets at midnight UTC.')
  }
  try {
    await rest('plans', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ id, data: { kind: 'ai-quota', date, calls: calls + 1, last: feature } }),
    })
  } catch (err) {
    console.warn('[ai-guard] quota not saved:', (err as Error)?.message || err)
  }
  console.log(`[ai-guard] ${JSON.stringify({ uid, feature, call: calls + 1 })}`)
}

// ---- What a browser may ask of the model ---------------------------------

const MAX_BODY_CHARS = 12_000_000 // images arrive as base64
const MAX_TEXT_CHARS = 200_000
const MAX_OUTPUT_TOKENS = 32_768
const THINKING_LEVELS = new Set(['MINIMAL', 'LOW', 'MEDIUM', 'HIGH', 'minimal', 'low', 'medium', 'high'])

function textChars(v: unknown): number {
  if (typeof v === 'string') return v.length
  if (Array.isArray(v)) return v.reduce((n, x) => n + textChars(x), 0)
  if (v && typeof v === 'object') {
    let n = 0
    for (const [k, x] of Object.entries(v)) if (k !== 'inlineData') n += textChars(x)
    return n
  }
  return 0
}

/**
 * The parts of a browser's generateContent request the server passes on:
 * the contents (size-checked) and an allow-listed config. No function
 * declarations, code execution, URL context or cached content; Google
 * Search only where `allowSearch`.
 */
export function cleanRequest(contents: unknown, config: unknown, opts: { allowSearch?: boolean } = {}) {
  if (contents == null) throw new AuthError(400, 'Nothing to ask.')
  const size = JSON.stringify(contents).length
  if (size > MAX_BODY_CHARS) throw new AuthError(413, 'That request is too large.')
  if (textChars(contents) > MAX_TEXT_CHARS) throw new AuthError(413, 'That text is too long.')
  const c = (config && typeof config === 'object' ? config : {}) as Record<string, any>
  const out: Record<string, unknown> = {}
  for (const k of ['responseMimeType', 'responseSchema', 'responseJsonSchema', 'temperature', 'topP', 'topK', 'seed', 'candidateCount'] as const) {
    if (c[k] !== undefined) out[k] = c[k]
  }
  if (out.candidateCount !== undefined) out.candidateCount = 1
  if (c.systemInstruction !== undefined) {
    if (textChars(c.systemInstruction) > MAX_TEXT_CHARS) throw new AuthError(413, 'That instruction is too long.')
    out.systemInstruction = c.systemInstruction
  }
  out.maxOutputTokens = Math.min(MAX_OUTPUT_TOKENS, positive(c.maxOutputTokens, MAX_OUTPUT_TOKENS))
  const t = c.thinkingConfig
  if (t && typeof t === 'object') {
    const thinking: Record<string, unknown> = {}
    if (THINKING_LEVELS.has(t.thinkingLevel)) thinking.thinkingLevel = t.thinkingLevel
    if (Number.isFinite(Number(t.thinkingBudget))) thinking.thinkingBudget = Math.max(-1, Math.min(8192, Math.floor(Number(t.thinkingBudget))))
    if (Object.keys(thinking).length) out.thinkingConfig = thinking
  }
  if (opts.allowSearch && Array.isArray(c.tools) && c.tools.some((x: any) => x && typeof x === 'object' && 'googleSearch' in x)) {
    out.tools = [{ googleSearch: {} }]
  }
  return { contents, config: out }
}
