import {bindBillingUser,configureBilling,legacyBalance,wallet,handleBilling,rpc,sameOrigin} from '../flux-billing/ledger.js';
import { createHash, createHmac, randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { allow, clientIp } from './rateLimit.js'
import { featureOf, handleAdmin, recordLedger } from './fluxAdmin.js'

// Flux accounts, checked on the server. Shared by Flux, Flux Career and
// Flux Finance (one copy in each repo — keep them in sync).
//
// Before this, each app signed people in inside the browser by reading the
// whole `users` table — passwords included — with the public key. Now:
//
//   * Sign-in and sign-up happen here. Passwords are stored as scrypt
//     hashes; an old plain-text password is upgraded on its next sign-in.
//   * A signed-in browser holds an HttpOnly session cookie (14 days with
//     "remember me") and a short-lived Supabase token for its own rows only,
//     which Row Level Security enforces (supabase/migrations/…lock_down.sql).
//   * AI endpoints require a real (non-guest) session; token balances are
//     changed only here.
//
// Environment:
//   SUPABASE_JWT_SECRET   Supabase → Project Settings → API → JWT secret.
//                         Signs the per-user and server tokens. Until it is
//                         set, the apps keep working the old way (anon key).
//   FLUX_INVITE_CODES     Comma-separated sign-up codes. Unset: sign-up is
//                         closed (the old built-in codes were public).
//   FLUX_SIGNUPS_PER_HOUR New accounts allowed per hour across every Flux
//                         app (default 20); more are refused until it passes.
//   FLUX_ADMIN_EMAILS     Comma-separated admin emails.
//   FLUX_SESSION_SECRET   Optional; otherwise derived from the JWT secret or
//                         the app's Gemini key (server-only either way).
//   RESEND_API_KEY        Sends the password-reset emails through Resend…
//   SMTP_URL              …or through any SMTP server, e.g. Gmail with an app
//                         password: smtps://you%40gmail.com:app-password@smtp.gmail.com:465
//   MAIL_FROM             The sender (default: the SMTP account, or Resend's
//                         onboarding@resend.dev).

export const SUPABASE_URL = process.env.SUPABASE_URL || 'https://epcfxdvietzwyzccusyt.supabase.co'
export const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVwY2Z4ZHZpZXR6d3l6Y2N1c3l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjkxMzE3NTAsImV4cCI6MjA4NDcwNzc1MH0.dDGOuoDL7BKzzNxWFTfOwzMEwC_P8yt-lu9Meuwd-go'

const COOKIE = 'flux_session'
const DAY = 24 * 3600
const TOKEN_TTL = 3600
const GUEST_ID = 'flux_guest_demo_v1'
const PROTECTED = ['password', 'tokens', 'isAdmin', 'is_admin', 'role', 'passwordReset', 'termsAcceptedAt', 'termsVersion']
/** The Terms of Service and Privacy Policy a new account agrees to (their
 *  "last updated" date, as shown in each app). */
const TERMS_VERSION = '2026-12-21'

export class AuthError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const now = () => Math.floor(Date.now() / 1000)
const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64url')
const list = (v: string | undefined, fallback: string) => (v || fallback).split(',').map((s) => s.trim()).filter(Boolean)

// The public anon key is itself an HS256 token signed with this project's
// legacy JWT secret — so re-signing it with the configured secret proves
// (offline) whether the secret is the right one. A wrong value is ignored
// (with a loud log) rather than minting tokens Supabase would reject, which
// would break every sign-in.
let secretCheck: { value: string; ok: boolean } | null = null
export function secretStatus(): 'ok' | 'mismatch' | 'missing' {
  const value = (process.env.SUPABASE_JWT_SECRET || '').trim().replace(/^["']|["']$/g, '')
  if (!value) return 'missing'
  if (secretCheck?.value !== value) {
    const [head, body, sig] = SUPABASE_ANON_KEY.split('.')
    const ok = createHmac('sha256', value).update(`${head}.${body}`).digest('base64url') === sig
    if (!ok) console.error('[flux-auth] SUPABASE_JWT_SECRET does not match this Supabase project — ignoring it. Use Supabase → Project Settings → API → JWT secret (legacy).')
    secretCheck = { value, ok }
  }
  return secretCheck.ok ? 'ok' : 'mismatch'
}
const jwtSecret = () => (secretStatus() === 'ok' ? secretCheck!.value : '')
export const isLockedDown = () => Boolean(jwtSecret())

function signJwt(payload: Record<string, unknown>) {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = b64url(JSON.stringify(payload))
  const sig = createHmac('sha256', jwtSecret()).update(`${head}.${body}`).digest('base64url')
  return `${head}.${body}.${sig}`
}

function sessionSecret() {
  const base =
    process.env.FLUX_SESSION_SECRET ||
    jwtSecret() ||
    process.env.Flux_Nutrition_API ||
    process.env.GEMINI_API_KEY ||
    process.env.MY_API_KEY ||
    process.env.API_KEY ||
    ''
  if (!base) throw new AuthError(500, 'Sign-in is not configured on the server.')
  return createHash('sha256').update(`flux-session:${base}`).digest()
}

function safeEqual(a: string, b: string) {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())
}

// ---- Database access as the server --------------------------------------

/** Server credentials: the service-role key if given, else a short-lived
 *  service token signed with the JWT secret; before lock-down, the anon key. */
function serverBearer() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY
  if (jwtSecret()) return signJwt({ role: 'service_role', iss: 'supabase', iat: now(), exp: now() + 300 })
  return SUPABASE_ANON_KEY
}

/** The bearer token for server-side Supabase clients (e.g. supabase-js). */
export const serverSupabaseToken = serverBearer

/** Which credential the server reads the database with. */
const serverCredential = () => (process.env.SUPABASE_SERVICE_ROLE_KEY ? 'service-role key' : jwtSecret() ? 'JWT secret' : 'none (public key only)')

function dbHeaders(init?: HeadersInit) {
  const headers = new Headers(init)
  headers.set('apikey', process.env.SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY)
  headers.set('Authorization', `Bearer ${serverBearer()}`)
  return headers
}

export async function rest(path: string, init: RequestInit = {}) {
  const headers = dbHeaders(init.headers)
  if (init.body) headers.set('Content-Type', 'application/json')
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers })
  if (!res.ok && !path.startsWith('rpc/flux_billing_')) {
    console.error('[flux-auth] supabase', res.status, (await res.text()).slice(0, 300))
    throw new AuthError(502, 'The account service is unavailable — please try again.')
  }
  return res
}

// ---- Is sign-in set up? (no secrets in any of this) ----------------------

const projectRef = (url: string) => {
  try {
    return new URL(url).hostname.split('.')[0]
  } catch {
    return ''
  }
}

function claimsOf(token: string): Record<string, unknown> | null {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1] || '', 'base64url').toString())
  } catch {
    return null
  }
}

/** Is SUPABASE_SERVICE_ROLE_KEY (if set) a service-role key of this project? */
function serviceKeyStatus() {
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!key) return 'missing'
  if (key.startsWith('sb_secret_')) return 'new-format secret key'
  const c = claimsOf(key)
  if (!c) return 'not a Supabase key'
  if (c.role !== 'service_role') return `wrong key (role "${String(c.role)}")`
  if (c.ref !== projectRef(SUPABASE_URL)) return `key of another project (${String(c.ref)})`
  return 'ok'
}

/** Can this server see accounts at all? */
async function accountsCheck() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/users?select=id&limit=1`, { headers: dbHeaders() })
    if (!res.ok) return `rejected (${res.status})`
    return ((await res.json()) as unknown[]).length ? 'visible' : 'hidden'
  } catch {
    return 'unreachable'
  }
}

/** Is the database locked (the public key sees no accounts)? */
async function lockedDown() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/users?select=id&limit=1`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } })
    return !res.ok || ((await res.json()) as unknown[]).length === 0
  } catch {
    return null
  }
}

async function setupStatus() {
  const jwt = secretStatus()
  const key = serviceKeyStatus()
  const credential = serverCredential()
  const accounts = await accountsCheck()
  const ref = projectRef(SUPABASE_URL)
  // Signed-in browsers reach their own rows with a token signed with the JWT
  // secret; without one they use the public key, which a locked database
  // shuts out.
  const locked = jwt === 'ok' ? null : await lockedDown()
  const browserData = jwt === 'ok' ? 'per-user tokens' : locked ? 'BROKEN (public key only, database locked)' : locked === false ? 'public key (database not locked yet)' : 'unknown'
  let diagnosis: string
  if (accounts === 'visible' && locked)
    diagnosis =
      'Sign-in works, but signed-in users cannot load or save their own data: the database is locked and ' +
      (jwt === 'mismatch' ? 'SUPABASE_JWT_SECRET is set but is not the JWT secret of this project' : 'SUPABASE_JWT_SECRET is not set') +
      `, so browsers get no token for their rows. Fix: in this Vercel project, set SUPABASE_JWT_SECRET to Supabase project ${ref} → Project Settings → API → legacy JWT secret (exactly, no quotes), then redeploy.`
  else if (accounts === 'visible') diagnosis = 'Sign-in is set up: this server can see accounts' + (jwt === 'ok' ? ', and signed-in browsers get their own tokens.' : '.')
  else if (accounts === 'hidden' && credential.startsWith('none'))
    diagnosis =
      'Every sign-in fails: the database is locked and this server has no working key for it, so it sees no accounts. ' +
      (jwt === 'mismatch' ? 'SUPABASE_JWT_SECRET is set but is not the JWT secret of this project. ' : '') +
      `Fix: in this Vercel project, set SUPABASE_JWT_SECRET (Supabase project ${ref} → Project Settings → API → legacy JWT secret) or SUPABASE_SERVICE_ROLE_KEY, then redeploy.`
  else if (accounts === 'hidden') diagnosis = `The database hides accounts even from this server's ${credential}: check it belongs to Supabase project ${ref}.`
  else if (accounts.startsWith('rejected')) diagnosis = `The database refuses this server's ${credential} — ${key !== 'ok' && key !== 'missing' ? `SUPABASE_SERVICE_ROLE_KEY: ${key}` : 'check it'}. Fix it in this Vercel project, then redeploy.`
  else diagnosis = 'This server cannot reach the database.'
  return { diagnosis, accounts, browserData, credential, jwtSecret: jwt, serviceRoleKey: key, supabaseProject: ref, passwordResetEmail: mailStatus() }
}

export interface UserRow {
  id: string
  data: Record<string, unknown>
}

export async function getUserRow(id: string): Promise<UserRow | null> {
  const rows = (await (await rest(`users?select=id,data&id=eq.${encodeURIComponent(id)}`)).json()) as UserRow[]
  return rows[0] ?? null
}

async function findByEmail(email: string): Promise<UserRow | null> {
  const rows = (await (await rest(`users?select=id,data&data->>email=eq.${encodeURIComponent(email)}`)).json()) as UserRow[]
  return rows.find((r) => r.data?.email === email) ?? null
}

export async function setUserData(id: string, data: Record<string, unknown>) {
  await rest(`users?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ data }) })
}

/** The user as the browser sees it. The (hashed) password stays in: the
 *  apps save whole user records back, and before the database lock-down
 *  nothing else would stop such a save from wiping it. After lock-down a
 *  user can only ever read their own row anyway. */
export function publicUser(row: UserRow) {
  const { passwordReset: _reset, ...data } = row.data
  return { ...data, id: row.id }
}

// ---- Passwords ------------------------------------------------------------

export function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `scrypt$${salt.toString('base64')}$${scryptSync(password, salt, 32).toString('base64')}`
}

function checkPassword(stored: unknown, password: string): { ok: boolean; upgrade: boolean } {
  if (typeof stored !== 'string' || !stored) return { ok: false, upgrade: false }
  if (stored.startsWith('scrypt$')) {
    const [, salt, hash] = stored.split('$')
    const got = scryptSync(password, Buffer.from(salt, 'base64'), 32)
    const want = Buffer.from(hash, 'base64')
    return { ok: got.length === want.length && timingSafeEqual(got, want), upgrade: false }
  }
  // Legacy plain text.
  return { ok: safeEqual(stored, password), upgrade: true }
}

// ---- Password reset by email ----------------------------------------------
//
// "Forgot password": a 6-digit code goes to the account's email; entering it
// with a new password sets the password and signs in. The code is kept in
// the account's row only as an HMAC with a server secret (useless to anyone
// who reads the row), for 15 minutes and 5 tries; another can be sent after
// a minute. The reply never says whether an email has an account.

const RESET_TTL = 15 * 60
const RESET_TRIES = 5
const RESET_RESEND = 60

interface PendingReset {
  mac: string
  exp: number
  tries: number
  sent: number
}

const resetMac = (uid: string, code: string, exp: number) => createHmac('sha256', sessionSecret()).update(`flux-reset:${uid}:${code}:${exp}`).digest('base64url')

export const mailStatus = () => (process.env.RESEND_API_KEY ? 'resend' : process.env.SMTP_URL ? 'smtp' : 'not configured')

/** The sender: MAIL_FROM, else the SMTP account, else Resend's test address. */
function mailFrom(appName: string) {
  let from = (process.env.MAIL_FROM || '').trim()
  if (!from && process.env.SMTP_URL) {
    try {
      from = decodeURIComponent(new URL(process.env.SMTP_URL).username)
    } catch {
      /* not a URL: leave it to the default */
    }
  }
  from ||= 'onboarding@resend.dev'
  return from.includes('<') ? from : `${appName} <${from}>`
}

async function sendMail(appName: string, to: string, subject: string, text: string, html: string) {
  const from = mailFrom(appName)
  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    })
    if (!res.ok) {
      console.error('[flux-auth] resend', res.status, (await res.text()).slice(0, 300))
      throw new AuthError(502, 'The email could not be sent — please try again in a few minutes.')
    }
    return
  }
  if (process.env.SMTP_URL) {
    try {
      const { createTransport } = await import('nodemailer')
      await createTransport(process.env.SMTP_URL).sendMail({ from, to, subject, text, html })
    } catch (err) {
      console.error('[flux-auth] smtp', err)
      throw new AuthError(502, 'The email could not be sent — please try again in a few minutes.')
    }
    return
  }
  throw new AuthError(503, 'Password reset by email isn’t set up for this app yet. Please contact support.')
}

function resetEmail(appName: string, name: string, code: string) {
  const mins = RESET_TTL / 60
  const text = [
    `Hi ${name},`,
    '',
    `Use this code to reset your ${appName} password:`,
    '',
    `    ${code}`,
    '',
    `It expires in ${mins} minutes. If you didn’t ask to reset your password, ignore this email — your password stays the same.`,
    '',
    `— ${appName}`,
  ].join('\n')
  const esc = (v: string) => v.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!)
  const html = `<!doctype html><html><body style="margin:0;background:#0b0b0d;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#e8e2d4">
<div style="max-width:440px;margin:0 auto;background:#151518;border:1px solid #2b2620;border-radius:20px;padding:32px">
<p style="margin:0 0 4px;font-size:11px;letter-spacing:.3em;text-transform:uppercase;color:#cba35c">${esc(appName)}</p>
<h1 style="margin:0 0 20px;font-size:22px;font-weight:400;color:#fff">Reset your password</h1>
<p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#b9b2a3">Hi ${esc(name)}, use this code to reset your ${esc(appName)} password:</p>
<p style="margin:0 0 20px;font-size:34px;letter-spacing:.35em;font-weight:600;color:#fff;text-align:center;background:#0b0b0d;border-radius:14px;padding:16px 0">${code}</p>
<p style="margin:0;font-size:12px;line-height:1.6;color:#8a8478">It expires in ${mins} minutes. If you didn’t ask to reset your password, ignore this email — your password stays the same.</p>
</div></body></html>`
  return { subject: `${code} is your ${appName} password reset code`, text, html }
}

// ---- Sessions -------------------------------------------------------------

export interface Session {
  uid: string
  email: string
  admin: boolean
  guest: boolean
  exp: number
}

const isAdminEmail = (email: string) => list(process.env.FLUX_ADMIN_EMAILS, 'adminfox@gmail.com,xzhangfox@gmail.com').map((e) => e.toLowerCase()).includes(email.toLowerCase())

function sessionCookie(s: Omit<Session, 'exp'>, remember: boolean) {
  const ttl = remember ? 14 * DAY : DAY / 2
  const body = b64url(JSON.stringify({ ...s, exp: now() + ttl }))
  const mac = createHmac('sha256', sessionSecret()).update(body).digest('base64url')
  return `${COOKIE}=${body}.${mac}; Path=/; HttpOnly; Secure; SameSite=Lax${remember ? `; Max-Age=${ttl}` : ''}`
}

const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`

export function readSession(cookieHeader: string | null | undefined): Session | null {
  const raw = (cookieHeader || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
  if (!raw) return null
  const [body, mac] = raw.split('.')
  if (!body || !mac) return null
  const want = createHmac('sha256', sessionSecret()).update(body).digest('base64url')
  if (!safeEqual(mac, want)) return null
  try {
    const s = JSON.parse(Buffer.from(body, 'base64url').toString()) as Session
    return s.exp > now() ? s : null
  } catch {
    return null
  }
}

/** For AI endpoints: a signed-in, non-guest user (or 401/403). */
export function requireUser(cookieHeader: string | null | undefined): Session {
  const s = readSession(cookieHeader)
  if (!s) throw new AuthError(401, 'Please sign in.')
  if (s.guest) throw new AuthError(403, 'AI features need an account — the guest demo is read-only.')
  bindBillingUser(s.uid)
  return s
}

export function requireAdmin(cookieHeader: string | null | undefined): Session {
  const s = requireUser(cookieHeader)
  if (!s.admin) throw new AuthError(403, 'Admins only.')
  return s
}

/** The browser's Supabase token: its own rows only (null before lock-down —
 *  the browser then keeps using the anon key). */
function userToken(s: Pick<Session, 'uid' | 'email' | 'admin'>) {
  if (!jwtSecret()) return { token: null, tokenExp: 0 }
  const exp = now() + TOKEN_TTL
  const token = signJwt({ sub: s.uid, role: 'authenticated', aud: 'authenticated', iss: 'supabase', email: s.email, app_admin: s.admin, iat: now(), exp })
  return { token, tokenExp: exp }
}

// ---- Token balance --------------------------------------------------------

/** Atomically-enough deducts `cost` tokens; returns the new balance. */
export async function spendTokens(uid: string, _cost: number, _feature?: string) { return legacyBalance(uid); }

/** For AI endpoints that don't charge per call themselves: refuse when the
 *  account has run out. */
export async function requireBalance(uid: string): Promise<UserRow> {
  // (the balance, the AI levels and the fine-tracking switches only — not the whole account, shared by every Flux
  //  app, for every AI request; the switches decide whether a scan or entry also gets its USDA nutrients)
  const rows = (await (await rest(`users?select=id,tokens:data->tokens,aiLevels:data->profile->aiLevels,fineNutrition:data->profile->fineNutrition,waterTracking:data->profile->waterTracking,lifeStage:data->profile->lifeStage&id=eq.${encodeURIComponent(uid)}`)).json()) as { id: string; tokens?: unknown; aiLevels?: unknown; fineNutrition?: unknown; waterTracking?: unknown; lifeStage?: unknown }[]
  const r = rows[0]
  const balance = await wallet(uid)
  if (r) r.tokens = balance.availableTokens
  if (!r || (Number(r.tokens) || 0) <= 0) throw new AuthError(402, 'Out of Flux Tokens.')
  return { id: r.id, data: { tokens: r.tokens, profile: { aiLevels: r.aiLevels, fineNutrition: r.fineNutrition, waterTracking: r.waterTracking, lifeStage: r.lifeStage } } }
}

// ---- Abuse limits ----------------------------------------------------------

/** Per-IP limits on the endpoints a script would hammer (in memory). */
const LIMITS: Record<string, [number, number]> = {
  'POST auth/login': [30, 15 * 60_000],
  'POST auth/register': [5, 3600_000],
  'POST auth/forgot': [5, 15 * 60_000],
  'POST auth/reset': [10, 15 * 60_000],
  'POST auth/guest': [30, 15 * 60_000],
  'POST tokens/spend': [120, 60_000],
}
function throttle(route: string, ip: string) {
  const l = LIMITS[route]
  if (l && !allow(`${route}:${ip}`, l[0], l[1])) throw new AuthError(429, 'Too many requests — please wait a few minutes and try again.')
}

/** Refuses sign-ups once FLUX_SIGNUPS_PER_HOUR accounts were made in the
 *  last hour (counted in the database, so it holds across every app). */
async function signupsOpen() {
  const max = Math.max(1, Math.floor(Number(process.env.FLUX_SIGNUPS_PER_HOUR)) || 20)
  const since = new Date(Date.now() - 3600_000).toISOString()
  const res = await rest(`users?select=id&data->>created_at=gte.${encodeURIComponent(since)}`, { headers: { Prefer: 'count=exact', Range: '0-0' } })
  const made = Number((res.headers.get('content-range') || '').split('/').pop()) || 0
  if (made >= max) {
    console.warn(`[flux-auth] sign-ups paused: ${made} accounts in the last hour`)
    throw new AuthError(429, 'Sign-up is busy right now — please try again in an hour.')
  }
}

// ---- HTTP endpoints (Web Request → Response) ----------------------------

type Json = Record<string, unknown>

function reply(body: Json, status = 200, cookie?: string) {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  if (cookie) headers.set('Set-Cookie', cookie)
  return new Response(JSON.stringify(body), { status, headers })
}

async function signedIn(row: UserRow, remember: boolean, guest = false) {
  const email = String(row.data.email || '')
  const s = { uid: row.id, email, admin: !guest && isAdminEmail(email), guest }
  return reply({ user: publicUser(row), isAdmin: s.admin, ...userToken(s) }, 200, sessionCookie(s, remember))
}

export interface AuthOptions {
  /** The app's name, as emails sign it (e.g. "Flux Career"). */
  appName?: string
  /** Fields a brand-new account starts with (app-specific). */
  newUserDefaults?: (base: { id: string; email: string; name: string }) => Json
  /** A shared demo account, if the app has one. */
  guestId?: string
  /** Builds the guest's demo data if it doesn't exist yet. */
  guestDefaults?: () => Json
}

/**
 * Handles /api/auth/* and /api/tokens/*, and hands /api/admin/* to fluxAdmin.ts. `path` is the
 * part after /api/, e.g. "auth/login". Returns null for other paths.
 */
export async function handleAuth(req: Request, path: string, opts: AuthOptions = {}): Promise<Response | null> {
  if (!['GET','HEAD','OPTIONS'].includes(req.method) && !sameOrigin(req.headers)) return reply({error:'Request origin is not allowed.'},403)
  // (the admin console: server/fluxAdmin.ts)
  if (path.startsWith('billing/')) { try { return await handleBilling(req,requireUser(req.headers.get('cookie')).uid) } catch(e:any) { return reply({error:e.message},e.status||503) } }
  if (path.startsWith('admin/')) return handleAdmin(req, path)
  try {
    const cookie = req.headers.get('cookie')
    const body = async () => ((await req.json().catch(() => ({}))) as Json) || {}
    throttle(`${req.method} ${path}`, clientIp(req.headers))
    switch (`${req.method} ${path}`) {
      case 'POST auth/login': {
        const { email, password, remember } = await body()
        const e = String(email || '').trim()
        if (!e || !password) throw new AuthError(400, 'Enter your email and password.')
        if (!allow(`login:${e.toLowerCase()}`, 10, 15 * 60_000)) throw new AuthError(429, 'Too many sign-in attempts — wait 15 minutes and try again.')
        const row = await findByEmail(e)
        // (no account found, and no key for the locked database: it's the
        // server's setup, not the password — say so)
        if (!row && serverCredential().startsWith('none') && (await accountsCheck()) === 'hidden') {
          throw new AuthError(503, 'Sign-in isn’t set up on this app’s server yet (its database key is missing). Please tell the admin.')
        }
        const check = checkPassword(row?.data.password, String(password))
        if (!row || !check.ok || row.id === (opts.guestId ?? GUEST_ID)) throw new AuthError(401, 'Invalid credentials')
        if (check.upgrade) {
          row.data = { ...row.data, password: hashPassword(String(password)) }
          await setUserData(row.id, row.data)
        }
        return signedIn(row, remember !== false)
      }
      case 'POST auth/register': {
        const { email, password, name, inviteCode, acceptTerms } = await body()
        const e = String(email || '').trim()
        if (!e || !password || String(password).length < 6) throw new AuthError(400, 'Use a valid email and a password of at least 6 characters.')
        if (acceptTerms !== true) throw new AuthError(400, 'Please agree to the Terms of Service and Privacy Policy.')
        const codes = list(process.env.FLUX_INVITE_CODES, '')
        if (!codes.length) throw new AuthError(403, 'Sign-up is closed right now.')
        if (!codes.includes(String(inviteCode || '').trim())) throw new AuthError(403, 'Invalid Invite Code.')
        await signupsOpen()
        if (await findByEmail(e)) throw new AuthError(409, 'Email already registered.')
        const id = randomUUID()
        const base = { id, email: e, name: String(name || e.split('@')[0]) }
        const extra = opts.newUserDefaults?.(base) ?? {}
        for (const k of PROTECTED) delete extra[k]
        const data = { created_at: new Date().toISOString(), ...extra, ...base, password: hashPassword(String(password)), tokens: 50, termsAcceptedAt: new Date().toISOString(), termsVersion: TERMS_VERSION }
        await rest('users', { method: 'POST', body: JSON.stringify({ id, data }) })
        return signedIn({ id, data }, true)
      }
      case 'POST auth/forgot': {
        const { email } = await body()
        const e = String(email || '').trim()
        if (!e) throw new AuthError(400, 'Enter your email.')
        if (mailStatus() === 'not configured') throw new AuthError(503, 'Password reset by email isn’t set up for this app yet. Please contact support.')
        const row = await findByEmail(e)
        const prev = row?.data.passwordReset as PendingReset | undefined
        // (no account, the guest, or a code sent under a minute ago: the
        // same answer, and nothing sent)
        if (row && row.id !== (opts.guestId ?? GUEST_ID) && !(prev && now() - prev.sent < RESET_RESEND)) {
          const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
          const exp = now() + RESET_TTL
          await setUserData(row.id, { ...row.data, passwordReset: { mac: resetMac(row.id, code, exp), exp, tries: 0, sent: now() } satisfies PendingReset })
          const appName = opts.appName || 'Flux'
          const mail = resetEmail(appName, String(row.data.name || e.split('@')[0]), code)
          await sendMail(appName, e, mail.subject, mail.text, mail.html)
        }
        return reply({ ok: true, expiresInMinutes: RESET_TTL / 60, resendAfterSeconds: RESET_RESEND })
      }
      case 'POST auth/reset': {
        const { email, code, password, remember } = await body()
        const e = String(email || '').trim()
        const c = String(code || '').replace(/\s/g, '')
        if (!e || !/^\d{6}$/.test(c)) throw new AuthError(400, 'Enter the 6-digit code from the email.')
        if (String(password || '').length < 6) throw new AuthError(400, 'Use a new password of at least 6 characters.')
        const row = await findByEmail(e)
        const r = row?.data.passwordReset as PendingReset | undefined
        const wrong = new AuthError(400, 'That code is wrong or has expired. Check the email, or ask for a new code.')
        if (!row || !r || r.exp < now() || r.tries >= RESET_TRIES) throw wrong
        if (!safeEqual(r.mac, resetMac(row.id, c, r.exp))) {
          await setUserData(row.id, { ...row.data, passwordReset: { ...r, tries: r.tries + 1 } })
          throw wrong
        }
        const { passwordReset: _used, ...rest } = row.data
        row.data = { ...rest, password: hashPassword(String(password)) }
        await setUserData(row.id, row.data)
        return signedIn(row, remember !== false)
      }
      case 'POST auth/guest': {
        if (!opts.guestId) throw new AuthError(404, 'No guest mode.')
        let row = await getUserRow(opts.guestId)
        if (!row) {
          row = { id: opts.guestId, data: { ...(opts.guestDefaults?.() ?? {}), id: opts.guestId, email: 'guest@flux.ai', name: 'Guest User', tokens: 0 } }
          await rest('users', { method: 'POST', body: JSON.stringify(row) })
        }
        return signedIn(row, false, true)
      }
      case 'GET auth/status':
        // Configuration check (no secrets): can this server see accounts,
        // and if not, which setting is wrong?
        return reply(await setupStatus())
      case 'GET auth/session': {
        const s = readSession(cookie)
        if (!s) return reply({ user: null })
        const row = await getUserRow(s.uid)
        if (!row) return reply({ user: null }, 200, clearCookie())
        return reply({ user: publicUser(row), isAdmin: s.admin, ...userToken(s) })
      }
      case 'DELETE auth/session':
        return reply({ ok: true }, 200, clearCookie())
      case 'POST tokens/spend': {
        const s = requireUser(cookie)
        const { cost, feature } = await body()
        return reply({ tokens: await spendTokens(s.uid, Number(cost), featureOf(feature)) })
      }
      default:
        return null
    }
  } catch (err) {
    const status = typeof (err as any)?.status === 'number' ? (err as any).status : 500
    if (status >= 500) console.error('[flux-auth]', err)
    return reply({ error: err instanceof Error ? err.message : String(err) }, status)
  }
}

/** Express adapter: mounts handleAuth on an app (express.json() first). */
export function mountAuth(app: { use: (fn: (req: any, res: any, next: () => void) => void) => void }, opts: AuthOptions = {}) {
  app.use(async (req, res, next) => {
    const m = /^\/api\/((?:auth|tokens|admin|billing)\/[\w/-]+)/.exec(req.originalUrl || req.url || '')
    if (!m) return next()
    const init: RequestInit = { method: req.method, headers: req.headers as Record<string, string> }
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'DELETE') init.body = JSON.stringify(req.body ?? {})
    const r = await handleAuth(new Request(`http://local${req.originalUrl}`, init), m[1].split('?')[0], opts)
    if (!r) return next()
    res.status(r.status)
    r.headers.forEach((v: string, k: string) => res.setHeader(k, v))
    res.send(await r.text())
  })
}

/** Express helper for AI routes: the session, or a sent error response. */
export function expressUser(req: any, res: any): Session | null {
  try {
    return requireUser(req.headers.cookie)
  } catch (err) {
    const e = err as AuthError
    res.status(e.status || 401).json({ error: { message: e.message } })
    return null
  }
}

configureBilling(rest);
