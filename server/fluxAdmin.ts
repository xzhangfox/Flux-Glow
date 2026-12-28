import {rpc} from '../flux-billing/ledger.js';
import { createHash } from 'node:crypto'
import { AuthError, getUserRow, requireAdmin, rest, serverSupabaseToken, setUserData, SUPABASE_ANON_KEY, SUPABASE_URL } from './fluxAuth.js'

// The admin console's server side, and each account's Flux Token ledger. Shared by every app on the Flux accounts
// database (one copy per repo, the same but for APP below — keep them in sync).
//
// Everything an admin does goes through here: the browser never reads other people's rows or writes any. Every
// request checks the signed session's admin flag (set at sign-in from FLUX_ADMIN_EMAILS, never from the account's own
// data), and the database is changed with the server's own credentials (service-role key or JWT secret).
//
// The ledger: each account has one row per app in `plans` (id `ledger-<app>-<hash>`), holding the tokens spent per
// day and per feature, and what admins gave or took. The id has no account id in it and the row no `userId`, so the
// owner policy of the lock-down never lets a browser read or change it: only the servers can.

/** This app, as the ledger names it. */
export const APP = 'glow'
export const APP_NAMES: Record<string, string> = { nutrition: 'Flux Nutrition', career: 'Flux Career', finance: 'Flux Finance', scribe: 'Flux Scribe', path: 'Flux Path', trends: 'Flux Trends', glow: 'Flux Glow' }

const GUEST_IDS = ['flux_guest_demo_v1']
const KEEP_DAYS = 400
const FEATURE = /^[a-z0-9][a-z0-9:_-]{0,47}$/

export interface LedgerDay {
  /** Tokens spent. */
  spent: number
  /** Times charged. */
  calls: number
  /** Tokens an admin gave (negative: took). */
  granted?: number
  /** Tokens spent, by feature. */
  f?: Record<string, number>
}
interface LedgerDoc {
  kind: 'flux-token-ledger'
  app: string
  account: string
  days: Record<string, LedgerDay>
}

const hashOf = (uid: string) => createHash('sha256').update(`flux-ledger:${uid}`).digest('hex').slice(0, 32)
const ledgerId = (app: string, uid: string) => `ledger-${app}-${hashOf(uid)}`
const today = () => new Date().toISOString().slice(0, 10)
export const featureOf = (v: unknown) => (typeof v === 'string' && FEATURE.test(v) ? v : 'other')

async function readLedger(app: string, uid: string): Promise<LedgerDoc> {
  const rows = (await (await rest(`plans?select=data&id=eq.${ledgerId(app, uid)}`)).json()) as { data?: LedgerDoc }[]
  const d = rows[0]?.data
  return d && d.kind === 'flux-token-ledger' && d.days ? d : { kind: 'flux-token-ledger', app, account: uid, days: {} }
}

async function writeLedger(doc: LedgerDoc) {
  const keep = Object.keys(doc.days).sort().slice(-KEEP_DAYS)
  const days = Object.fromEntries(keep.map((k) => [k, doc.days[k]]))
  await rest('plans', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ id: ledgerId(doc.app, doc.account), data: { ...doc, days } }]) })
}

/** Adds to today's line of this app's ledger for the account. Never throws: a charge stands even if its line is lost. */
export async function recordLedger(uid: string, change: { spent?: number; granted?: number; feature?: unknown }) {
  try {
    const doc = await readLedger(APP, uid)
    const d = (doc.days[today()] ||= { spent: 0, calls: 0 })
    if (change.spent) {
      d.spent += change.spent
      d.calls += 1
      const f = featureOf(change.feature)
      d.f = { ...(d.f || {}), [f]: (d.f?.[f] || 0) + change.spent }
    }
    if (change.granted) d.granted = (d.granted || 0) + change.granted
    await writeLedger(doc)
  } catch (err) {
    console.warn('[flux-admin] ledger not saved:', (err as Error)?.message || err)
  }
}

// ---- Admin endpoints ------------------------------------------------------

type Json = Record<string, unknown>
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } })

/** Admins' emails, to mark them in the list (the same list sign-in uses). */
const adminEmails = () => (process.env.FLUX_ADMIN_EMAILS || 'adminfox@gmail.com,xzhangfox@gmail.com').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
const isListed = (id: string) => !!id && id !== 'SYSTEM_STATS' && !GUEST_IDS.includes(id)

async function target(userId: unknown) {
  const id = String(userId || '')
  if (!isListed(id)) throw new AuthError(400, 'Not an account an admin can change.')
  const row = await getUserRow(id)
  if (!row) throw new AuthError(404, 'Account not found.')
  return row
}

interface ListedUser { id: string; name: string | null; email: string | null; avatar: string | null; tokens: unknown; created: string | null }

async function listUsers() {
  const [users, ledgers] = await Promise.all([
    rest('users?select=id,name:data->>name,email:data->>email,avatar:data->>avatar,tokens:data->tokens,created:data->>created_at&order=id').then((r) => r.json() as Promise<ListedUser[]>),
    rest(`plans?select=data&id=like.ledger-${APP}-*`).then((r) => r.json() as Promise<{ data?: LedgerDoc }[]>),
  ])
  const since = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10)
  const spent = new Map<string, { d30: number; all: number; last: string | null }>()
  for (const { data } of ledgers) {
    if (!data?.account) continue
    const s = { d30: 0, all: 0, last: null as string | null }
    for (const [date, d] of Object.entries(data.days || {})) {
      s.all += d.spent || 0
      if (date >= since) s.d30 += d.spent || 0
      if (d.spent && (!s.last || date > s.last)) s.last = date
    }
    spent.set(data.account, s)
  }
  // New usage receipts are authoritative; legacy rows retain earlier spending/grants.
  const metered = await rpc('admin_usage',{p_uid:null,p_app:APP}) as {uid:string;day:string;spent:number}[]
  for(const row of metered){const old=spent.get(row.uid)||{d30:0,all:0,last:null};old.all+=Number(row.spent);if(row.day>=since)old.d30+=Number(row.spent);if(!old.last||row.day>old.last)old.last=row.day;spent.set(row.uid,old)}
  const admins = adminEmails()
  return users
    .filter((u) => isListed(u.id))
    .map((u) => ({
      id: u.id,
      name: u.name || '',
      email: u.email || '',
      // (an uploaded photo's address or an icon name; an old inline image is left out of the list: it can be huge)
      avatar: u.avatar && !u.avatar.startsWith('data:') ? u.avatar : u.avatar ? 'inline' : '',
      tokens: Number(u.tokens) || 0,
      created: u.created,
      admin: admins.includes(String(u.email || '').toLowerCase()),
      spent30: spent.get(u.id)?.d30 ?? 0,
      spentAll: spent.get(u.id)?.all ?? 0,
      lastUsed: spent.get(u.id)?.last ?? null,
    }))
}

async function usageOf(uid: string) {
  const rows = (await (await rest(`plans?select=data&id=like.ledger-*-${hashOf(uid)}`)).json()) as { data?: LedgerDoc }[]
  const byApp = Object.fromEntries(rows.map((r) => r.data).filter((d): d is LedgerDoc => !!d && d.account === uid).map((d) => [d.app, d.days || {}]))
  const metered=await rpc('admin_usage',{p_uid:uid,p_app:null}) as {app:string;day:string;spent:number;calls:number;f:Record<string,number>}[]
  for(const row of metered){const days=(byApp[row.app]||={});const d=(days[row.day]||={spent:0,calls:0});d.spent+=Number(row.spent);d.calls+=Number(row.calls);d.f||={};for(const [key,value] of Object.entries(row.f||{}))d.f[key]=(d.f[key]||0)+Number(value)}
  return { app: APP, days: byApp[APP] || {}, apps: byApp }
}

/** An avatar an admin sets: an icon name, an https address, or a photo (a data URL) put in storage. */
async function avatarFrom(uid: string, v: unknown): Promise<string> {
  const s = String(v ?? '').trim()
  if (!s) return ''
  if (/^[a-z0-9_]{1,48}$/.test(s)) return s
  if (/^https:\/\/\S{1,600}$/.test(s)) return s
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(s)
  if (!m) throw new AuthError(400, 'Use a photo (JPEG, PNG or WebP), an icon or a https link.')
  const bytes = Buffer.from(m[2], 'base64')
  if (bytes.length > 600_000) throw new AuthError(413, 'That photo is too big (600 KB at most).')
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
  const name = `${uid.replace(/[^\w-]/g, '_')}_${Date.now()}.${ext}`
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/avatars/${name}`, {
    method: 'POST',
    headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY, Authorization: `Bearer ${serverSupabaseToken()}`, 'Content-Type': `image/${m[1]}`, 'Cache-Control': '31536000' },
    body: bytes,
  })
  if (!res.ok) {
    console.error('[flux-admin] avatar upload', res.status, (await res.text()).slice(0, 200))
    throw new AuthError(502, 'The photo could not be saved — try again.')
  }
  return `${SUPABASE_URL}/storage/v1/object/public/avatars/${name}`
}

/** Every row of the account, in every Flux app's tables (missing tables are skipped), then the account itself. */
async function deleteAccount(uid: string) {
  const enc = encodeURIComponent(uid)
  const quiet = async (path: string) => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method: 'DELETE', headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY, Authorization: `Bearer ${serverSupabaseToken()}`, Prefer: 'return=minimal' } })
    // (404: the table isn't on this database)
    if (!res.ok && res.status !== 404) console.warn('[flux-admin] delete', path.split('?')[0], res.status, (await res.text()).slice(0, 200))
  }
  await quiet(`plans?data->>userId=eq.${enc}`)
  await quiet(`plans?id=like.*${enc}*`)
  await quiet(`plans?id=like.ledger-*-${hashOf(uid)}`)
  for (const t of ['shopping_lists', 'job_applications', 'job_projects', 'job_education', 'job_experiences', 'job_skills', 'job_profiles', 'fin_transactions', 'fin_budget_categories', 'fin_budgets']) {
    await quiet(`${t}?user_id=eq.${enc}`)
  }
  await rest(`users?id=eq.${enc}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
}

/**
 * /api/admin/* — `path` is the part after /api/ (e.g. "admin/users"). Null for other paths.
 *   GET    admin/users              every account, with this app's tokens spent (30 days, all time)
 *   GET    admin/usage?userId=      one account's ledger: this app's days, and every app's
 *   POST   admin/tokens             { userId, delta } adds (or takes, below 0) — or { userId, tokens } sets
 *   POST   admin/user               { userId, name?, avatar? }
 *   DELETE admin/user?userId=&confirm=<their email>   deletes the account everywhere
 */
export async function handleAdmin(req: Request, path: string): Promise<Response | null> {
  if (!path.startsWith('admin/')) return null
  const route = `${req.method} ${path}`
  const known = ['GET admin/users', 'GET admin/usage', 'POST admin/tokens', 'POST admin/user', 'DELETE admin/user']
  if (!known.includes(route)) return null
  try {
    const me = requireAdmin(req.headers.get('cookie'))
    const url = new URL(req.url)
    const body = async () => ((await req.json().catch(() => ({}))) as Json) || {}
    switch (route) {
      case 'GET admin/users':
        return reply({ app: APP, users: await listUsers() })
      case 'GET admin/usage': {
        const row = await target(url.searchParams.get('userId'))
        return reply(await usageOf(row.id))
      }
      case 'POST admin/tokens': {
        const b = await body()
        const row = await target(b.userId)
        const before = Number(row.data.tokens) || 0
        const n = b.delta !== undefined ? before + Math.trunc(Number(b.delta)) : Math.floor(Number(b.tokens))
        if (!Number.isFinite(n)) throw new AuthError(400, 'Invalid amount.')
        const after = Math.min(1_000_000, Math.max(0, n))
        const updated = await rpc(b.delta !== undefined ? 'adjust_balance' : 'set_balance', b.delta !== undefined ? {p_uid:row.id,p_delta:Math.trunc(Number(b.delta))} : {p_uid:row.id,p_tokens:after})
        const actualAfter = Number(updated.tokens)
        if (after !== before) await recordLedger(row.id, { granted: after - before })
        console.log(`[flux-admin] ${me.email} tokens ${row.id} ${before} -> ${after}`)
        return reply({ tokens: actualAfter })
      }
      case 'POST admin/user': {
        const b = await body()
        const row = await target(b.userId)
        const data = { ...row.data }
        if (b.name !== undefined) {
          const name = String(b.name).replace(/\s+/g, ' ').trim()
          if (!name || name.length > 60) throw new AuthError(400, 'Use a name of 1 to 60 characters.')
          data.name = name
        }
        if (b.avatar !== undefined) data.avatar = await avatarFrom(row.id, b.avatar)
        await setUserData(row.id, data)
        console.log(`[flux-admin] ${me.email} edited ${row.id}`)
        return reply({ ok: true, name: data.name ?? '', avatar: data.avatar ?? '' })
      }
      case 'DELETE admin/user': {
        const row = await target(url.searchParams.get('userId'))
        const email = String(row.data.email || '')
        if (row.id === me.uid) throw new AuthError(400, 'You can’t delete your own account here.')
        if (adminEmails().includes(email.toLowerCase())) throw new AuthError(400, 'Admin accounts can’t be deleted here.')
        if ((url.searchParams.get('confirm') || '').trim().toLowerCase() !== email.toLowerCase()) throw new AuthError(400, 'Type the account’s email to confirm.')
        await deleteAccount(row.id)
        console.log(`[flux-admin] ${me.email} deleted ${row.id} (${email})`)
        return reply({ ok: true })
      }
    }
    return null
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500
    if (status >= 500) console.error('[flux-admin]', err)
    return reply({ error: err instanceof Error ? err.message : String(err) }, status)
  }
}
