# Flux shared appearance and settings

Canonical source: Flux Nutrition's `flux-ui/` directory. The other Flux apps
and the portfolio vendor the same source; keep application adapters outside
this directory. The workspace sync script is `.tools/sync-flux-ui.py`.

- `Settings.tsx`: consistent language, appearance, collapsed sky/weather,
  optional app features, sharing, other apps, verified administration and About.
- `ThemeContext.tsx` / `bootstrap.ts`: Depends first and by default, honoring
  valid saved choices without writing a replacement during startup.
- `ambient.ts`: persisted time/weather overrides and a shared current-weather
  client. The read-only Nutrition endpoint uses approximate Vercel network
  coordinates and Open-Meteo; no GPS permission or precise location is stored.
- `sky.ts` / `clouds.ts` / `winter.ts`: time- and weather-aware procedural clouds (white cumulus, storm decks, dusk fire clouds), stars, rain, fog, snow crystals, ice flowers on the misted glass and the occasional finger-written greeting (`?scribble` to preview).
- Open windows: `.sky-clear`, the launcher and up to four round icon buttons per screen (`data-sky-clear`, chosen by `frost.ts`) are clear glass.
- `frost.ts`: synchronous cutouts plus an independent permanent glass pane;
  no asynchronously loaded mask can briefly remove all the glass.

Administration must come from each app's server-verified account/session,
never a theme setting, browser preference or query string. Apps without a
verified administrative identity omit that section.

Trends bundles `browser-entry.tsx` with `npm run build:ui`. Commit the generated
`web/flux-ui.js`, CSS and license together with source changes.
