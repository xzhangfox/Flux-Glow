// In-memory rate limits for the API (per server instance: on Vercel, a warm
// instance serves many requests in a row, so this stops bursts, not a slow
// trickle — the database-backed limits in aiGuard.ts cover that).
// Shared by Flux, Flux Career, Flux Finance and Flux Glow (one copy in each repo).

const hitsByKey = new Map<string, number[]>()

/** true if `key` may act again: at most `max` times in `windowMs`. */
export function allow(key: string, max: number, windowMs: number, at = Date.now()): boolean {
  const kept = (hitsByKey.get(key) || []).filter((t) => at - t < windowMs)
  if (kept.length >= max) {
    hitsByKey.set(key, kept)
    return false
  }
  kept.push(at)
  hitsByKey.set(key, kept)
  if (hitsByKey.size > 5000) {
    for (const [k, ts] of hitsByKey) if (!ts.some((t) => at - t < 3600_000)) hitsByKey.delete(k)
  }
  return true
}

/** The caller's IP address, as Vercel reports it. */
export function clientIp(headers: Headers | Record<string, unknown>): string {
  const get = (name: string) =>
    headers instanceof Headers ? headers.get(name) : (headers[name] as string | string[] | undefined)?.toString()
  return (get('x-real-ip') || get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
}
