// Phone or computer. Heavier things (playing backwards, captions made on the
// device) are offered on a computer only: a phone's memory and speed don't
// stretch to them. `?desktop=1` / `?desktop=0` overrides, for trying out.

const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('desktop') : null
const phone =
  typeof navigator !== 'undefined' &&
  (/Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

export const isDesktop = forced === '1' ? true : forced === '0' ? false : !phone
