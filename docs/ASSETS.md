# Stickers, sounds and text styles: where they come from

Everything in the sticker, sound and text-style libraries is drawn or
synthesised in this repository, or comes from an open-licensed pack that
allows commercial use (listed below with its license). Nothing is copied
from TikTok, Douyin, CapCut/剪映, Instagram, YouTube, Twitch or any other
platform: they were only looked at for the *kinds* of assets creators expect
(live badges, reaction words, variety-show titles, meme sound cues), and every
asset here is our own version of that genre.

## Stickers (`src/lib/stickers.ts`, `ART`)

**Animated** (`public/stickers/anim/`, 70 Lottie files, stills in
`public/stickers/anim-thumb/`): [Noto Emoji animations](https://googlefonts.github.io/noto-emoji-animation/)
by Google, **CC BY 4.0** — attribution "Animated emoji: Google Noto Emoji
animations, CC BY 4.0" is shown in the sticker panel. Played with
[lottie-web](https://github.com/airbnb/lottie-web) (MIT).

**3D** (`public/stickers/3d/`, 78 images, resized to 256 px WebP):
[Fluent Emoji](https://github.com/microsoft/fluentui-emoji) 3D set,
© Microsoft Corporation, **MIT License**.

**Cute / React / Live / Doodle** — hand-written SVG, original to this app. Sets: Cute, React (speech bubbles and
comic bursts, incl. 666 / 哈哈哈 / 笑死 / 绝了 / 破防了 / YYDS), Live (LIVE / REC
badges, like, follow, bell, subscribe, comment, gift, viewers, HOT, NEW, swipe
up, location, sound on) and Doodle (arrow, circle, underline, shock lines,
sweat, anger mark, blush, shine, Zzz). No platform logos or trademarks.
Words in stickers use the device's own system fonts.

## Sounds (`src/lib/video/sounds.ts`, `SOUNDS`)

**Recorded** (`public/sfx/`, 94 clips re-encoded to AAC .m4a): the
[SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit) (npm `@fastmotion/sfx`
0.6.0), **CC0 1.0** public domain — whooshes, hits, pops, sparkles,
celebration, fail, everyday, glitch.

**Meme / 8-bit** — synthesised on the device with Web Audio (oscillators, filtered noise, a
soft-clip shaper) — no recordings, so there is nothing to license. They are
generic cues (air horn, record scratch, crickets, applause, ka-ching,
drumroll, quiz right/wrong, 8-bit game sounds, punch, whip, impact, trailer
hit, reverse swell, glitch, typing, flash…), not imitations of any specific
copyrighted clip.

## Fonts (`src/lib/textFonts.ts`)

Loaded from Google Fonts when text is styled, except Smiley Sans, which is
self-hosted in `public/fonts/` (from npm `@fontsource/smiley-sans`, license
copy in `public/fonts/smiley-sans-OFL.txt`). All allow commercial use and
embedding in rendered images/video.

| Font | Used by | License |
| --- | --- | --- |
| Smiley Sans (得意黑, atelierAnchor) | Title | SIL OFL 1.1 |
| Anton | Reels | SIL OFL 1.1 |
| Bebas Neue | Vlog | SIL OFL 1.1 |
| Titan One | Bubbly | SIL OFL 1.1 |
| Zhi Mang Xing (志莽行书) | Hand | SIL OFL 1.1 |
| Playfair Display | Elegant | SIL OFL 1.1 |
| ZCOOL XiaoWei (站酷小薇) | Elegant (Chinese) | SIL OFL 1.1 |
| Monoton | Tube | SIL OFL 1.1 |
| Rubik Glitch | Cyber | SIL OFL 1.1 |
| Liu Jian Mao Cao (刘建毛草) | Cursive | SIL OFL 1.1 |
| Noto Sans SC | Chinese in Pop, Box, Caption, Breaking… | SIL OFL 1.1 |
| ZCOOL QingKe HuangYou (站酷庆科黄油体) | Variety, Comic, Gamer (Chinese) | SIL OFL 1.1 |
| ZCOOL KuaiLe (站酷快乐体) | Cute, 3D, Retro, Bubbly (Chinese) | SIL OFL 1.1 |
| Ma Shan Zheng (马善政毛笔楷书) | Brush | SIL OFL 1.1 |
| Long Cang (龙藏体) | Marker, Script (Chinese) | SIL OFL 1.1 |
| Bangers | Comic | SIL OFL 1.1 |
| Bungee | Gamer | SIL OFL 1.1 |
| Pacifico | Retro, Neon sign | SIL OFL 1.1 |
| Luckiest Guy | 3D | Apache 2.0 |
| Permanent Marker | Marker | Apache 2.0 |
| Manrope | default Latin | SIL OFL 1.1 |

Offline, a style falls back to system fonts after a few seconds.
