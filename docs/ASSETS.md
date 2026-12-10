# Stickers, sounds and text styles: where they come from

Everything in the sticker, sound and text-style libraries is either drawn or
synthesised in this repository, or an open-licensed font. Nothing is copied
from TikTok, Douyin, CapCut/剪映, Instagram, YouTube, Twitch or any other
platform: they were only looked at for the *kinds* of assets creators expect
(live badges, reaction words, variety-show titles, meme sound cues), and every
asset here is our own version of that genre.

## Stickers (`src/lib/stickers.ts`, `ART`)

Hand-written SVG, original to this app. Sets: Cute, React (speech bubbles and
comic bursts, incl. 666 / 哈哈哈 / 笑死 / 绝了 / 破防了 / YYDS), Live (LIVE / REC
badges, like, follow, bell, subscribe, comment, gift, viewers, HOT, NEW, swipe
up, location, sound on) and Doodle (arrow, circle, underline, shock lines,
sweat, anger mark, blush, shine, Zzz). No platform logos or trademarks.
Words in stickers use the device's own system fonts.

## Sounds (`src/lib/video/sounds.ts`, `SOUNDS`)

Synthesised on the device with Web Audio (oscillators, filtered noise, a
soft-clip shaper) — no recordings, so there is nothing to license. They are
generic cues (air horn, record scratch, crickets, applause, ka-ching,
drumroll, quiz right/wrong, 8-bit game sounds, punch, whip, impact, trailer
hit, reverse swell, glitch, typing, flash…), not imitations of any specific
copyrighted clip.

## Fonts (`src/lib/textFonts.ts`)

Loaded from Google Fonts when text is styled. All allow commercial use and
embedding in rendered images/video.

| Font | Used by | License |
| --- | --- | --- |
| Noto Sans SC | Chinese in Pop, Box, Caption, Breaking… | SIL OFL 1.1 |
| ZCOOL QingKe HuangYou (站酷庆科黄油体) | Variety, Comic, Gamer (Chinese) | SIL OFL 1.1 |
| ZCOOL KuaiLe (站酷快乐体) | Cute, 3D, Retro (Chinese) | SIL OFL 1.1 |
| Ma Shan Zheng (马善政毛笔楷书) | Brush | SIL OFL 1.1 |
| Long Cang (龙藏体) | Marker, Script (Chinese) | SIL OFL 1.1 |
| Bangers | Comic | SIL OFL 1.1 |
| Bungee | Gamer | SIL OFL 1.1 |
| Pacifico | Retro, Neon sign | SIL OFL 1.1 |
| Luckiest Guy | 3D | Apache 2.0 |
| Permanent Marker | Marker | Apache 2.0 |
| Manrope | default Latin | SIL OFL 1.1 |

Offline, a style falls back to system fonts after a few seconds.
