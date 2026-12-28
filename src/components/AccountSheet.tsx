import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { getPreferences, getServerPreferences, subscribe } from '../../flux-ui/ambient'
import { currentUser, signIn, signOut, subscribeAccount } from '../lib/account'

/** Sign in with a Flux account (or, signed in: who, tokens left, sign out).
 *  The same sheet as the family's Settings (flux-ui .fx-dialog): a native
 *  modal dialog, Esc or a tap outside closes it, focus returns after. */
export default function AccountSheet({ onClose, why }: { onClose: () => void; why?: string }) {
  const user = useSyncExternalStore(subscribeAccount, currentUser)
  const zh = useSyncExternalStore(subscribe, getPreferences, getServerPreferences).language === 'zh'
  const t = (en: string, cn: string) => (zh ? cn : en)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (!d.open) d.showModal()
    return () => {
      d.close()
      opener?.focus({ preventScroll: true })
    }
  }, [])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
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
  const field =
    'w-full h-12 px-4 rounded-[15px] bg-white/[0.04] border border-[var(--fx-border)] text-[var(--fx-text)] text-[15px] placeholder:text-[var(--fx-muted)] outline-none transition-colors focus:border-[var(--fx-accent)]'
  const quiet = 'flex-1 min-h-[46px] rounded-[15px] border border-[var(--fx-border)] bg-white/[0.02] text-[var(--fx-muted)] text-[13px] font-semibold'
  const main = 'flex-1 min-h-[46px] rounded-[15px] bg-[var(--fx-accent)] text-black text-[13px] font-semibold'
  return createPortal(
    <dialog
      ref={dialog}
      className="fx-dialog"
      lang={zh ? 'zh' : 'en'}
      aria-labelledby="glow-account-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <header className="fx-settings-header">
        <div>
          <p className="fx-kicker">Flux Glow</p>
          <h2 id="glow-account-title">{user ? t('Flux account', 'Flux 账号') : t('Sign in', '登录')}</h2>
        </div>
        <button type="button" className="fx-close" aria-label={t('Close', '关闭')} onClick={onClose}>
          ×
        </button>
      </header>
      <div className="fx-settings-body">
        {user ? (
          <section>
            <h3>{t('Signed in', '已登录')}</h3>
            <p className="text-[15px] font-semibold break-all">{user.email}</p>
            {user.tokens !== undefined && (
              <p className="fx-note">
                {t('Flux Tokens available', '可用 Flux Tokens')}: <b>{Math.round(user.tokens * 10) / 10}</b>
              </p>
            )}
            <div className="flex gap-2.5 mt-5">
              <button type="button" onClick={() => void signOut()} className={quiet}>
                {t('Sign out', '退出登录')}
              </button>
              <button type="button" onClick={onClose} className={main}>
                {t('Done', '完成')}
              </button>
            </div>
          </section>
        ) : (
          <form onSubmit={submit} className="py-[22px]">
            <p className="fx-note !mt-0">
              {why ?? t('AI features that cost money to run need an account.', '需要付费运行的 AI 功能要先登录。')}{' '}
              {t('The same account as the other Flux apps; everything else in Glow works without one.', '和其他 Flux 应用是同一个账号；Glow 其他功能不用登录。')}
            </p>
            <input className={`${field} mt-4`} type="email" autoComplete="email" placeholder={t('Email', '邮箱')} aria-label={t('Email', '邮箱')} value={email} onChange={(e) => setEmail(e.target.value)} required />
            <input className={`${field} mt-2.5`} type="password" autoComplete="current-password" placeholder={t('Password', '密码')} aria-label={t('Password', '密码')} value={password} onChange={(e) => setPassword(e.target.value)} required />
            <label className="flex items-center gap-2.5 mt-3.5 min-h-[32px] text-[13px] text-[var(--fx-muted)]">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="w-4 h-4 accent-[var(--fx-accent)]" />
              {t('Keep me signed in', '保持登录')}
            </label>
            {error && (
              <p role="alert" className="text-[13px] text-rose-300 mt-3">
                {error}
              </p>
            )}
            <div className="flex gap-2.5 mt-4">
              <button type="button" onClick={onClose} className={quiet}>
                {t('Not now', '先不用')}
              </button>
              <button type="submit" disabled={busy} className={main}>
                {busy ? t('Signing in…', '正在登录…') : t('Sign in', '登录')}
              </button>
            </div>
            <p className="fx-note">{t('No account yet, or forgot the password? Do that in any other Flux app, then sign in here.', '还没有账号或忘了密码？先在任意一个 Flux 应用里注册或找回，再回来登录。')}</p>
          </form>
        )}
      </div>
    </dialog>,
    document.body,
  )
}
