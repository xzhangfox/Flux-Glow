/** Flux family preferences. All copies share this protocol and event name. */
export type Language = 'en' | 'zh';
export type Weather = 'auto' | 'clear' | 'mist' | 'drizzle' | 'storm' | 'snow' | 'frost';
export type Preferences = { hour: number | null; weather: Weather; language: Language };
export type Observation = { available: boolean; weather: Exclude<Weather, 'auto'>; temperature?: number; city?: string; observedAt?: string; source?: string; stale?: boolean };
const KEY = 'flux_ambient_v2';
const EVENT = 'flux:ambient';
const DEFAULT: Preferences = { hour: null, weather: 'auto', language: 'en' };
const VALID = ['auto', 'clear', 'mist', 'drizzle', 'storm', 'snow', 'frost'];
export const WEATHER_ENDPOINT = 'https://flux-fox-1121.vercel.app/api/ambient-weather';
let preferences: Preferences | null = null;
let observation: Observation = { available: false, weather: 'clear' };
const listeners = new Set<() => void>();
let clients = 0, timer: ReturnType<typeof setInterval> | null = null, pending: AbortController | null = null;
let fetched = 0;
const emit = () => { for (const listener of listeners) listener(); if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT)); };
export function getPreferences(): Preferences {
  if (preferences) return preferences;
  if (typeof window === 'undefined') return DEFAULT;
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    preferences = { hour: typeof p?.hour === 'number' && p.hour >= 0 && p.hour < 24 ? p.hour : null, weather: VALID.includes(p?.weather) ? p.weather : 'auto', language: p?.language === 'zh' ? 'zh' : 'en' };
  } catch { preferences = { ...DEFAULT }; }
  return preferences!;
}
export function savePreferences(patch: Partial<Preferences>) {
  preferences = { ...getPreferences(), ...patch };
  if (patch.language && typeof document !== 'undefined') document.documentElement.lang = patch.language === 'zh' ? 'zh-CN' : 'en';
  try { localStorage.setItem(KEY, JSON.stringify(preferences)); } catch { /* Session-only in private storage. */ }
  emit();
}
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const getObservation = () => observation;
export const getServerPreferences = () => DEFAULT;
export const getServerObservation = (): Observation => SERVER_OBSERVATION;
const SERVER_OBSERVATION: Observation = { available: false, weather: 'clear' };
export async function refreshWeather(force = false) {
  if (pending || (!force && Date.now() - fetched < 15 * 60_000)) return;
  const controller = new AbortController(); pending = controller;
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(WEATHER_ENDPOINT, { credentials: 'omit', signal: controller.signal, referrerPolicy: 'origin' });
    if (!response.ok) throw new Error('Weather unavailable');
    const value = await response.json();
    if (pending !== controller) return;
    if (value.available !== true || !VALID.includes(value.weather) || value.weather === 'auto') throw new Error('No current local observation');
    observation = { available: true, weather: value.weather, temperature: Number.isFinite(value.temperature) ? value.temperature : undefined, city: typeof value.city === 'string' ? value.city.slice(0, 80) : undefined, observedAt: value.observedAt, source: 'Open-Meteo' };
    fetched = Date.now(); emit();
  } catch {
    if (pending !== controller) return;
    // Never invent rain when the network or location is unavailable.
    const fresh = observation.observedAt && Date.now() - Date.parse(observation.observedAt) < 2 * 3600_000;
    observation = fresh ? { ...observation, stale: true } : { available: false, weather: 'clear' };
    fetched = Date.now() - 13 * 60_000; emit();
  } finally { clearTimeout(timeout); if (pending === controller) pending = null; }
}
const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) { preferences = null; emit(); } };
const onVisible = () => { if (!document.hidden) void refreshWeather(); };
export function startWeatherService() {
  if (++clients === 1) {
    void refreshWeather(); timer = setInterval(onVisible, 60_000);
    window.addEventListener('storage', onStorage); document.addEventListener('visibilitychange', onVisible);
  }
  return () => {
    if (--clients !== 0) return;
    if (timer) clearInterval(timer); timer = null;
    const previous = pending; pending = null; previous?.abort();
    window.removeEventListener('storage', onStorage); document.removeEventListener('visibilitychange', onVisible);
  };
}
export function currentEnvironment(now = new Date()) {
  const p = getPreferences();
  const query = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
  const requested = query.get('weather'), hourValue = query.get('hour');
  const queryHour = hourValue === null ? NaN : Number(hourValue);
  const hour = Number.isFinite(queryHour) ? ((queryHour % 24) + 24) % 24 : p.hour ?? now.getHours() + now.getMinutes() / 60;
  const override = VALID.includes(requested || '') ? requested as Weather : p.weather;
  const weather = override === 'auto' ? observation.weather : override;
  return { hour, weather, rain: weather === 'storm' ? .92 : weather === 'drizzle' ? .28 : 0,
    fog: weather === 'mist' ? .8 : weather === 'frost' ? .18 : 0, snow: weather === 'snow' ? .8 : 0, frost: weather === 'frost' ? .85 : weather === 'snow' ? .45 : 0 };
}
