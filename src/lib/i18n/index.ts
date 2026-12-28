import { useSyncExternalStore } from 'react'
import { getPreferences, getServerPreferences, subscribe } from '../../../flux-ui/ambient'
import { ZH } from './zh'

// Glow's words in the language chosen in Settings, the way Nutrition does
// it (utils/i18n.ts there): the English is written in place and is the key;
// src/lib/i18n/zh.ts has the Chinese. A sentence with values in it is
// written with {0}, {1}… and the values passed: tr('Take photo in {0} seconds', [3]).
// Anything not in the table shows as written (names, words already Chinese).

export const isZh = () => getPreferences().language === 'zh'

export function tr(en: string, values: (string | number)[] = []): string {
  const text = isZh() ? (ZH[en] ?? en) : en
  return values.length ? text.replace(/\{(\d+)\}/g, (m, i) => (values[Number(i)] !== undefined ? String(values[Number(i)]) : m)) : text
}

/** In a component: re-renders when the language changes, and gives `tr`. */
export function useTr() {
  useSyncExternalStore(subscribe, getPreferences, getServerPreferences)
  return tr
}
