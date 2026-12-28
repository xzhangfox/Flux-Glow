'use client';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { getPreferences, getServerPreferences, savePreferences, subscribe, getObservation, getServerObservation, refreshWeather, type Language, type Weather } from './ambient';
import { LOGOS } from './logos';
import './settings.css';

export type Theme = 'sky' | 'dark' | 'nature' | 'attention';
export const THEMES = [{ id: 'sky', name: 'Depends', color: '#8bc7ef' }, { id: 'dark', name: 'Dark Luxury', color: '#cba35c' }, { id: 'nature', name: 'Zen Nature', color: '#59c0ab' }, { id: 'attention', name: 'Attention', color: '#9be04a' }] as const;
export const APPS = [
  ['portfolio', 'Portfolio Website', 'https://xzhangfox.github.io/'], ['nutrition', 'Flux Nutrition', 'https://flux-fox-1121.vercel.app/'],
  ['career', 'Flux Career', 'https://flux-career-cyan.vercel.app/'], ['finance', 'Flux Finance', 'https://flux-finance-ivory.vercel.app/'],
  ['bubble', 'AI Bubble Monitor', 'https://ai-bubble-monitor-delta.vercel.app/'], ['glow', 'Flux Glow', 'https://flux-glow.vercel.app/'],
  ['scribe', 'Flux Scribe', 'https://flux-scribe-otzr.vercel.app/'], ['path', 'Flux Path', 'https://flux-path-fox-1121.vercel.app/'],
  ['trends', 'Flux Trends', 'https://trend-board-flax.vercel.app/'],
] as const;
export function SkySettings({ language = 'en', active = true, onActivate }: { language?: Language; active?: boolean; onActivate?: () => void }) {
  const prefs = useSyncExternalStore(subscribe, getPreferences, getServerPreferences);
  const local = useSyncExternalStore(subscribe, getObservation, getServerObservation);
  const zh = language === 'zh', [refreshing, setRefreshing] = useState(false);
  const phases = [[null, 'Local time', '当地时间'], [7, 'Morning', '清晨'], [12, 'Day', '白天'], [18.5, 'Dusk', '傍晚'], [21, 'Night', '夜晚'], [1.5, 'Deep night', '深夜']] as const;
  const weathers = [['auto', 'Local weather', '当地天气'], ['clear', 'Clear', '晴朗'], ['drizzle', 'Rain', '下雨'], ['mist', 'Fog', '下雾'], ['snow', 'Snow', '下雪'], ['frost', 'Frost', '霜冻']] as const;
  return <details className="fx-sky-settings"><summary><span>{zh ? '天空与天气' : 'Sky & weather'}</span><span className="fx-meta">{prefs.hour === null && prefs.weather === 'auto' ? (zh ? '跟随当地' : 'Following local') : (zh ? '手动预览' : 'Preview')}</span></summary>
    <div className="fx-sky-body">
      {!active && <div className="fx-inline"><p className="fx-note">{zh?'天空与天气预览适用于 Depends 外观。':'Sky and weather previews use the Depends appearance.'}</p><button type="button" onClick={onActivate}>{zh?'在 Depends 中预览':'Preview in Depends'}</button></div>}
      <fieldset><legend>{zh ? '时间' : 'Time'}</legend><div className="fx-choice-row">{phases.map(([hour, en, cn]) => <button type="button" key={String(hour)} aria-pressed={prefs.hour === hour} onClick={() => savePreferences({ hour })}>{zh ? cn : en}</button>)}</div></fieldset>
      <fieldset><legend>{zh ? '天气' : 'Weather'}</legend><div className="fx-choice-row">{weathers.map(([id, en, cn]) => <button type="button" key={id} aria-pressed={prefs.weather === id || (id === 'drizzle' && prefs.weather === 'storm')} onClick={() => savePreferences({ weather: id as Weather })}>{zh ? cn : en}</button>)}</div></fieldset>
      {(prefs.weather === 'drizzle' || prefs.weather === 'storm') && <div className="fx-choice-row" aria-label={zh ? '雨量' : 'Rain intensity'}>{([['drizzle','Light rain','小雨'],['storm','Heavy rain','大雨']] as const).map(([id,en,cn]) => <button type="button" key={id} aria-pressed={prefs.weather === id} onClick={() => savePreferences({weather:id})}>{zh ? cn : en}</button>)}</div>}
      <p className="fx-note" role="status">{local.available ? `${local.city || (zh ? '当地' : 'Local area')} · ${local.temperature == null ? '' : Math.round(local.temperature) + '°C · '}Open-Meteo${local.stale ? (zh ? ' · 上次有效数据' : ' · last available reading') : ''}` : (zh ? '正在获取当地天气；暂不可用时保持晴朗，不会随机下雨。' : 'Fetching local weather. If unavailable, the sky stays clear; rain is never random.')}</p>
      <p className="fx-note">{zh ? '根据网络的大致位置匹配天气，不请求精确定位。手动预览持续到你恢复当地模式。' : 'Weather uses your approximate network location, without precise GPS. Previews stay until you return to local mode.'}</p>
      <div className="fx-inline"><button type="button" onClick={() => savePreferences({hour:null,weather:'auto'})}>{zh ? '恢复当地时间与天气' : 'Use local time & weather'}</button><button type="button" disabled={refreshing} onClick={async () => { setRefreshing(true); try { await refreshWeather(true); } finally { setRefreshing(false); } }}>{zh ? '刷新天气' : 'Refresh weather'}</button></div>
    </div>
  </details>;
}
type Props = { app: string; onClose: () => void; language?: Language; onLanguage?: (language: Language) => void;
  theme: string; onTheme: (theme: Theme) => void; children?: ReactNode; primary?: ReactNode; admin?: ReactNode; about?: ReactNode; description?: string };
export function Settings({ app, onClose, language, onLanguage, theme, onTheme, children, primary, admin, about, description }: Props) {
  const prefs = useSyncExternalStore(subscribe, getPreferences, getServerPreferences), lang = language ?? prefs.language, zh = lang === 'zh';
  const entry = APPS.find(a => a[0] === app) || APPS[0];
  const dialog = useRef<HTMLDialogElement>(null), [mounted,setMounted] = useState(false), [shareStatus,setShareStatus] = useState('');
  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!mounted || !dialog.current) return;
    const d = dialog.current, opener = document.activeElement instanceof HTMLElement ? document.activeElement : null, overflow = document.body.style.overflow;
    d.showModal(); document.body.style.overflow = 'hidden';
    return () => { d.close(); document.body.style.overflow = overflow; opener?.focus({preventScroll:true}); };
  }, [mounted]);
  const share = async () => {
    try { if (navigator.share) { await navigator.share({title:entry[1],url:entry[2]}); return; } }
    catch(error) { if ((error as DOMException).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(entry[2]); setShareStatus(zh ? '链接已复制' : 'Link copied'); }
    catch { setShareStatus(zh ? '请复制下方链接' : 'Copy the link below'); }
  };
  if (!mounted) return null;
  return createPortal(<dialog ref={dialog} className="fx-dialog" lang={lang} aria-labelledby="fx-settings-title" onCancel={onClose} onClick={e => {if(e.target === e.currentTarget) onClose();}} onKeyDown={e => {
    if(e.key !== 'Tab') return;
    const controls = [...e.currentTarget.querySelectorAll('button,a[href],summary,input,select') as NodeListOf<HTMLElement>].filter(el => el.getClientRects().length && !el.matches(':disabled') && (!el.closest('details:not([open])') || el.tagName === 'SUMMARY'));
    const first = controls[0], last = controls[controls.length-1];
    if(e.shiftKey && document.activeElement === first){e.preventDefault();last?.focus();}
    else if(!e.shiftKey && document.activeElement === last){e.preventDefault();first?.focus();}
  }}>
    <header className="fx-settings-header"><div><p className="fx-kicker">{entry[1]}</p><h2 id="fx-settings-title">{zh ? '设置' : 'Settings'}</h2></div><button type="button" className="fx-close" aria-label={zh ? '关闭设置' : 'Close settings'} onClick={onClose}>×</button></header>
    <div className="fx-settings-body">
      <section><h3>{zh ? '语言' : 'Language'}</h3><div className="fx-language">{([['en','English'],['zh','简体中文']] as const).map(([id,label]) => <button key={id} type="button" lang={id} aria-pressed={lang === id} onClick={() => {savePreferences({language:id});onLanguage?.(id);}}>{label}</button>)}</div></section>
      <section><h3>{zh ? '外观' : 'Appearance'}</h3><div className="fx-themes">{THEMES.map(t => <button key={t.id} type="button" data-theme-option={t.id} aria-pressed={theme === t.id} onClick={() => onTheme(t.id)}><span className={`fx-theme-preview fx-preview-${t.id}`} aria-hidden="true"/><span>{t.name}</span>{t.id === 'sky' && <small>{zh ? '默认 · 随时间与天气变化' : 'Default · time & weather'}</small>}</button>)}</div><SkySettings language={lang} active={theme==='sky'} onActivate={()=>onTheme('sky')}/></section>
      {primary}
      {children && <details className="fx-app-options"><summary>{zh ? '应用选项' : 'App options'}</summary><div className="fx-extra">{children}</div></details>}
      <section><h3>{zh ? '分享 Flux' : 'Share Flux'}</h3><button type="button" className="fx-share" onClick={() => void share()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="6" cy="12" r="2.3"/><circle cx="17.5" cy="6" r="2.3"/><circle cx="17.5" cy="18" r="2.3"/><path d="m8 11 7.5-4M8 13l7.5 4"/></svg><span><b>{zh ? '分享 ' : 'Share '}{entry[1]}</b><small>{entry[2].replace('https://','').replace(/\/$/,'')}</small></span></button><p className="fx-note" role="status">{shareStatus}</p></section>
      <section className="fx-other-apps"><h3>{zh ? '其他应用' : 'Other apps'}</h3><div className="fx-marquee"><div className="fx-marquee-track">{[0, 1].map(copy => APPS.filter(a => a[0] !== app).map(a => <a key={copy + a[0]} href={a[2]} target="_blank" rel="noopener noreferrer" aria-hidden={copy ? true : undefined} tabIndex={copy ? -1 : undefined}><img src={LOGOS[a[0]]} alt="" width={36} height={36} draggable={false}/><span>{a[1].replace('Flux ', '').replace(' Monitor', '').replace(' Website', '')}</span></a>))}</div></div></section>
      {admin && <section className="fx-administration"><h3>{zh ? '管理' : 'Administration'}</h3>{admin}</section>}
      <details className="fx-about"><summary>{zh ? '关于' : 'About'}</summary><div className="fx-extra"><p>{entry[1]} · Flux</p>{description && <p className="fx-note">{description}</p>}<p className="fx-note">{zh ? '天空跟随设备时间；天气基于大致网络位置。偏好仅保存在当前设备。' : 'The sky follows device time; weather uses an approximate network location. Preferences stay on this device.'}</p><a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">{zh ? '天气数据：Open-Meteo' : 'Weather data: Open-Meteo'} ↗</a>{about}</div></details>
    </div>
  </dialog>, document.body);
}
