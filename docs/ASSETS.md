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
celebration, fail, everyday, glitch, plus cinematic hits, thunder, rumbles,
sub drops and musical stings used by the moods.

**Show template recordings** (`public/sfx/`, trimmed, peak-normalised, AAC),
all **CC0 1.0**: from [soundkit](https://github.com/soundza/soundkit)
(audio CC0, via [free-sfx-library](https://github.com/Robj1925/free-sfx-library)):
ba-dum-tss, sad trombone, record scratch, wink, harp run, braam, crowd
clapping; from [alvana-audio](https://github.com/seyedpouramir/alvana-audio)
`sfx/` (CC0): crickets, heartbeat; sad violin played here from the solo
violin and cello section samples of
[VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE) (CC0).

**Mood music** (`bgm-romance`, `bgm-suspense`, `bgm-comedy`, `bgm-epic`,
`public/sfx/`): 3–5 s original cues in a short-video style, on the beat
from the first frame (sweet pop: piano chords 4-5-3-6, glockenspiel hook,
kick/clap; suspense: snare roll and riser into a slam; bouncy comedy:
xylophone and pizzicato; hype: four-on-the-floor build into a drop with a
horn stab), arranged here and played from the
[VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE) instrument recordings
plus the CC0 808, clap, riser and impact clips listed above
(**CC0 1.0**). No existing song is quoted.

**Drama / Feels / Meme / 8-bit** (horror stab, creepy drone, door creak,
music boxes, tension strings, sneaky pizzicato, angel choir, harp, sad
violin and piano, rain, fireplace, kiss, wolf whistle, gasp, snore…) —
synthesised on the device with Web Audio (oscillators, filtered noise, a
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
| Creepster | Horror | SIL OFL 1.1 |
| Special Elite | Top secret | Apache 2.0 |
| Great Vibes | Love | SIL OFL 1.1 |
| Caveat | Cozy | SIL OFL 1.1 |
| Noto Serif SC (思源宋体) | Trailer, Blue, Top secret (Chinese) | SIL OFL 1.1 |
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

## Moods (`src/lib/moods.ts`)

Not assets of their own: 27 lists (horror, shock, scheming, romance, fail,
sad…) picking the stickers, sounds, text styles and scene effects above that
suit each scene.

## Show kit (`src/lib/show/`, 加州迪斯科 holiday edit)

- Husky and fox avatars (`avatars.ts`): original vector drawings traced from Glow's own 3D head effects (`huskyhead`, `foxhead`), recoloured with the show palette and turned into pixel art in code. No third-party art.
- Talk bubbles and title bar (`stickers.ts`, `say-*` text styles) and the insert card (`card.ts`): drawn in code, pixel art. Font: Fusion Pixel 12px Proportional (简体), SIL OFL 1.1, by TakWolf, https://github.com/TakWolf/fusion-pixel-font (release 2026.08.11), self-hosted in `public/fonts/fusion-pixel/` as WOFF2 subsets taken from the npm package `@vp-tw/cjk-web-fonts-fusion-pixel-font` 0.0.1; licence text in `OFL.txt` there. Smiley Sans is the fallback.

## Laughter model (`public/models/ced-mini.int8.onnx`)

CED mini ([RicherMans/CED](https://github.com/RicherMans/CED), **Apache-2.0**),
the int8 ONNX export published by
[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx/releases/tag/audio-tagging-models)
(Apache-2.0). Trained on AudioSet; the app reads only its laughter classes
(`src/lib/show/cues.ts` `LAUGH_CLASSES`). Runs in the browser, in the captions
worker.

## Speech model (captions, fetched from Hugging Face, not bundled)

SenseVoice Small by FunAudioLLM / Tongyi Lab
([FunAudioLLM/SenseVoiceSmall](https://huggingface.co/FunAudioLLM/SenseVoiceSmall)),
the int8 ONNX export by
[sherpa-onnx](https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17)
(k2-fsa). Licence: **FunASR Model License 1.1** — commercial use allowed;
the model's source and name must be credited (done in the Captions panel and
here). `public/models/sensevoice-cmvn.json` is the model's own feature
normalisation, copied from its metadata.

## Speaker model (`public/models/campplus.onnx`)

CAM++ speaker embedding, `iic/speech_campplus_sv_zh_en_16k-common_advanced`
from [3D-Speaker](https://github.com/modelscope/3D-Speaker) (Alibaba Tongyi
Lab, **Apache-2.0**), the ONNX export published by
[sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx/releases/tag/speaker-recongition-models)
(Apache-2.0). Runs in the captions worker: a voice print per caption, to tell
who's talking.

## Reference inserts (photos, film clips, music videos: `src/lib/video/refs.ts`, `api/refs.ts`)

Nothing is bundled. When a slot on the "insert" track is filled:

- **Photos found by the AI** come from [Pexels](https://www.pexels.com/license/) (free for any use, credit not required; needs `PEXELS_API_KEY` on the server — without it only Commons is searched) and [Wikimedia Commons](https://commons.wikimedia.org/) — only public domain, CC0 and CC BY files. CC BY-SA and NC files are left out (share-alike would reach the whole video; NC rules out monetised channels). The credit ("Photo: author / Pexels", "Photo: author, CC BY 4.0 / Wikimedia Commons") is drawn on the picture in the export.
- **Films and music videos are never fetched.** No source licenses them for this. The user imports a clip; Glow only finds the part (a music video's chorus from its sound, on the device; a film's scene by Gemini from small frames, 1 Flux Token) and keeps that part plus 2 s either side. The panel and the export sheet say the rights are the user's to check, and that platforms may flag copyrighted clips.
- **Title cards** (the show's insert card naming the film or song) need no picture of anyone else's.
