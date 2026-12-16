import { useState, useSyncExternalStore } from 'react'
import { currentUser, signIn, signOut, subscribeAccount } from '../lib/account'

/** Sign in with a Flux account (or, signed in: who, tokens left, sign out). */
export default function AccountSheet({ onClose, why }: { onClose: () => void; why?: string }) {
  const user = useSyncExternalStore(subscribeAccount, currentUser)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(email.trim(), password, remember)
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const field = 'w-full h-11 px-3 rounded-xl bg-white/[0.06] border border-white/10 text-white text-[14px] placeholder:text-white/35 outline-none focus:border-primary/60'
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Flux account" className="w-full max-w-[360px] rounded-2xl bg-[#15183a] border border-white/10 p-5" onClick={(e) => e.stopPropagation()}>
        {user ? (
          <>
            <p className="text-white text-[15px] font-semibold">Signed in</p>
            <p className="text-white/70 text-[13px] mt-1 break-all">{user.email}</p>
            {user.tokens !== undefined && <p className="text-white/70 text-[13px] mt-0.5">{user.tokens} Flux Tokens left</p>}
            <div className="flex gap-2 mt-5">
              <button onClick={() => void signOut()} className="flex-1 h-10 rounded-xl bg-white/10 text-white/85 text-[13px] font-semibold">Sign out</button>
              <button onClick={onClose} className="flex-1 h-10 rounded-xl bg-primary text-black text-[13px] font-semibold">Done</button>
            </div>
          </>
        ) : (
          <form onSubmit={submit}>
            <p className="text-white text-[15px] font-semibold">Sign in with your Flux account</p>
            <p className="text-white/60 text-[12px] mt-1 leading-snug">
              {why ?? 'AI features that cost money to run need an account.'} The same account as Flux, Flux Career and Flux Finance; everything else in Glow works without one.
            </p>
            <input className={`${field} mt-4`} type="email" autoComplete="email" placeholder="Email" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <input className={`${field} mt-2`} type="password" autoComplete="current-password" placeholder="Password" aria-label="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <label className="flex items-center gap-2 mt-3 text-[12.5px] text-white/75">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-primary" />
              Keep me signed in
            </label>
            {error && <p role="alert" className="text-[12.5px] text-rose-300 mt-3">{error}</p>}
            <div className="flex gap-2 mt-4">
              <button type="button" onClick={onClose} className="flex-1 h-10 rounded-xl bg-white/10 text-white/85 text-[13px] font-semibold">Not now</button>
              <button type="submit" disabled={busy} className="flex-1 h-10 rounded-xl bg-primary text-black text-[13px] font-semibold disabled:opacity-60">{busy ? 'Signing in…' : 'Sign in'}</button>
            </div>
            <p className="text-white/45 text-[11px] mt-3 leading-snug">No account yet, or forgot the password? Do that in any other Flux app, then sign in here.</p>
          </form>
        )}
      </div>
    </div>
  )
}
