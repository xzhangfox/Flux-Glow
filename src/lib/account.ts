// The Flux account in Glow (server side: server/fluxAuth.ts, the same
// accounts as Flux, Flux Career and Flux Finance). Everything free works
// signed out; only what costs money to run (the Gemini auto edit) needs an
// account with Flux Tokens. Sign-up isn't here: accounts are made (with an
// invite code) in the other Flux apps.

export interface FluxUser {
  id: string
  email: string
  name?: string
  tokens?: number
}

let user: FluxUser | null = null
let checked = false
const subs = new Set<() => void>()
const set = (u: FluxUser | null) => {
  user = u
  checked = true
  subs.forEach((f) => f())
}

export const subscribeAccount = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export const currentUser = () => user
export const accountChecked = () => checked

async function call(path: string, method: string, body?: unknown) {
  const res = await fetch(`/api/${path}`, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error?.message || data.error || `Request failed (${res.status}).`)
  return data as { user?: FluxUser | null }
}

/** Who is signed in (from the session cookie). */
export async function restoreAccount() {
  try {
    set((await call('auth/session', 'GET')).user ?? null)
  } catch {
    set(null)
  }
}

export async function signIn(email: string, password: string, remember = true) {
  set((await call('auth/login', 'POST', { email, password, remember })).user ?? null)
}

export async function signOut() {
  set(null)
  await call('auth/session', 'DELETE').catch(() => {})
}

/** After the server charged tokens: the balance it reported. */
export const setTokens = (tokens: number) => user && set({ ...user, tokens })

// (every /api/ answer that carries the balance — the shared ledger adds it,
// flux-billing/policy.tsx — keeps the shown balance current)
if (typeof window !== 'undefined')
  window.addEventListener('flux:tokens', (e) => {
    const n = (e as CustomEvent<number>).detail
    if (typeof n === 'number' && Number.isFinite(n)) setTokens(n)
  })
