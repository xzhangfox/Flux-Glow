// The emotion catalog. Moods: the feelings a short video plays for (horror,
// shock, romance, a fail…), each in one of 7 families, with the stickers,
// sounds, text styles and scene effects that fit it, so one tap shows a
// whole matching set. Everything listed here is in the libraries already
// (stickers.ts, sounds.ts, scene.ts); the show's templates (show/emotions.ts)
// each name the mood they're filed under.
//
// Adding an asset: put its id in the moods it fits (or, if it's a plain
// tool with no feeling, such as a transition whoosh or a LIVE badge, it's
// covered by GENERAL). `npm run test:catalog` fails for one in neither.

import { HOSTS } from './show/avatars'
import type { SceneKind } from './video/scene'
import { EMOTIONS } from './show/emotions'

/** The 7 families the moods are browsed by. A mood says its family in its
 *  own entry below; to split one off (say Angry out of Everyday), add a
 *  family here and point the moods at it. */
export const FAMILIES = [
  { id: 'happy', zh: '开心', label: 'Happy', icon: '😄' },
  { id: 'surprised', zh: '惊讶', label: 'Surprised', icon: '😮' },
  { id: 'awkward', zh: '无语尴尬', label: 'Awkward', icon: '😑' },
  { id: 'sad', zh: '难过', label: 'Sad', icon: '😢' },
  { id: 'scared', zh: '紧张害怕', label: 'Scared', icon: '😨' },
  { id: 'love', zh: '心动', label: 'Love', icon: '💘' },
  { id: 'everyday', zh: '日常', label: 'Everyday', icon: '☕' },
] as const
export type FamilyId = (typeof FAMILIES)[number]['id']

export interface Mood {
  id: string
  label: string
  icon: string
  /** its name in Chinese */
  zh: string
  family: FamilyId
  /** a ready line of text for it: Chinese, English */
  sample: [string, string]
  /** sticker ids (ART) */
  stickers: string[]
  /** sound ids (SOUNDS) */
  sounds: string[]
  /** text style ids (TEXT_STYLES) */
  text: string[]
  effects: SceneKind[]
}

const a = (...codes: string[]) => codes.map((c) => `a-${c}`)
const d = (...files: string[]) => files.map((f) => `3d-${f}`)

export const MOODS: Mood[] = [
  { id: 'horror', label: 'Horror', icon: '👻', zh: '恐怖', family: 'scared', sample: ['背后有人…', "Don't look back"],
    stickers: [...a('1f631', '1f47b', '1f480', '1f628', '1f577_fe0f', '1f987', '1fa78', '1f383'), ...d('ghost', 'skull', 'kitchen_knife', 'drop_of_blood', 'coffin', 'spider', 'bat', 'candle'), '3d-face_screaming_in_fear', '3d-fearful_face', '3d-jack_o_lantern'],
    sounds: ['bgm-suspense', 'heartbeat-real', 'braam', 'stinger', 'cinematic-metal-massive', 'drone', 'creak', 'creepybox', 'props-drip', 'heart', 'cinematic-thunder-massive', 'cinematic-thunder-big', 'digital-glitch-clear', 'digital-corrupt'],
    text: ['horror', 'trailer', 'glitch'], effects: ['tremble', 'horror', 'thunder', 'glitch', 'heartbeat'] },
  { id: 'shock', label: 'Shock', icon: '😱', zh: '震惊', family: 'surprised', sample: ['震惊！', 'WHAT?!'],
    stickers: [...a('1f92f', '1f631', '1f632', '1fae2', '1f633', '1f62e', '2757', '1f440'), ...d('exploding_head', 'astonished_face', 'face_with_open_eyes_and_hand_over_mouth', 'red_exclamation_mark', 'collision', 'high_voltage'), 'focus', 'excl', 'a-1f627', 'a-1f626', '3d-anguished_face', '3d-frowning_face_with_open_mouth', 'wow', 'omg'],
    sounds: ['braam', 'cinematic-slam-big', 'dundun', 'gasp', 'deepboom', 'scratch', 'impact-deep-hard'],
    text: ['shock', 'news', 'comic'], effects: ['zoom3', 'speedlines', 'punch', 'flash', 'shake', 'closeup'] },
  { id: 'scheme', label: 'Scheming', icon: '😏', zh: '阴谋', family: 'scared', sample: ['计划通', 'All according to plan'],
    stickers: [...a('1f60f', '1f608', '1f47f', '1f92b', '1f978', '1f52e', '1f440', '1fae3'), ...d('smirking_face', 'smiling_face_with_horns', 'disguised_face', 'detective', 'crystal_ball', 'bomb', 'shushing_face', 'face_with_peeking_eye'), 'a-1f4a1', '3d-light_bulb', '3d-new_moon_face'],
    sounds: ['bgm-comedy', 'bgm-suspense', 'sneaky', 'evil', 'time-clock', 'tension', 'bass-rumble-long', 'tone-ding-high', 'digital-hacker', 'digital-scan-clear'],
    text: ['stamp', 'trailer', 'cyber'], effects: ['sinister', 'dolly', 'vignette'] },
  { id: 'surprise', label: 'Surprise', icon: '🎁', zh: '惊喜', family: 'surprised', sample: ['惊喜来了！', 'Surprise!'],
    stickers: [...a('1f381', '1f929', '1f62e', '1f389', '2728', '1f31f', '1f386', '1f973'), ...d('wrapped_gift', 'star_struck', 'party_popper', 'sparkles', 'balloon', 'glowing_star'), '3d-unicorn', 'sparkle'],
    sounds: ['sting-bright-long', 'celebration-confetti', 'magic', 'shimmer-medium-bright', 'sparkle', 'appear-burst', 'appear-materialise', 'notification-success-sparkle', 'sting-bright-short'],
    text: ['bubbly', 'candy', 'gold'], effects: ['stars', 'flash', 'confetti', 'leak'] },
  { id: 'touched', label: 'Touched', icon: '🥹', zh: '感动', family: 'sad', sample: ['破防了…', 'This got me'],
    stickers: [...a('1f979', '1f972', '1f917', '1f64f', '1faf6', '2764_fe0f', '1f622', '1f60c'), ...d('face_holding_back_tears', 'smiling_face_with_tear', 'hugging_face', 'heart_hands', 'folded_hands', 'red_heart'), 'pofang', '3d-butterfly', 'butterfly'],
    sounds: ['harp-run', 'violin-sad', 'sting-warm-long', 'choir', 'sadpiano', 'shimmer-long-soft', 'musicbox', 'shimmer-long-sparkle'],
    text: ['elegant', 'blue', 'cozy', 'cursive'], effects: ['bokeh', 'leak', 'dolly', 'blur'] },
  { id: 'romance', label: 'Romance', icon: '💘', zh: '浪漫', family: 'love', sample: ['心动了', 'Falling for you'],
    stickers: [...a('1f970', '1f60d', '1f498', '1f495', '1f49e', '1f48b', '1f339', '1f48d', '1f48c'), ...d('smiling_face_with_hearts', 'heart_with_arrow', 'two_hearts', 'rose', 'ring', 'love_letter', 'kiss_mark', 'revolving_hearts'), 'a-1f63b', 'a-1f496', 'a-1f337', '3d-smiling_face_with_heart_eyes', '3d-sparkling_heart', 'heart', 'love'],
    sounds: ['bgm-romance', 'harp', 'sting-airy-long', 'musicbox', 'heart', 'kiss'],
    text: ['love', 'elegant', 'neonscript', 'script'], effects: ['tr-heart', 'pink', 'hearts', 'petals', 'bokeh'] },
  { id: 'flirty', label: 'Flirty', icon: '😘', zh: '暧昧', family: 'love', sample: ['有点暧昧', 'Hey there 😉'],
    stickers: [...a('1f618', '1f609', '1f61a', '1f60f', '1f48b', '1f377', '1f525', '1f440'), ...d('face_blowing_a_kiss', 'winking_face', 'kissing_face_with_closed_eyes', 'wine_glass', 'lipstick', 'heart_on_fire'), 'a-1f975', '3d-hot_face', 'lips'],
    sounds: ['bgm-romance', 'wink-sparkle', 'wolf', 'kiss', 'sting-airy-long', 'bass-808-long'],
    text: ['love', 'tube', 'blush'], effects: ['pink', 'leak', 'hearts'] },
  { id: 'shy', label: 'Shy', icon: '😳', zh: '害羞', family: 'love', sample: ['好害羞', 'So shy'],
    stickers: [...a('1f633', '1f60a', '1f92d', '1f648', '1fae3', '1f495'), ...d('flushed_face', 'face_with_hand_over_mouth', 'see_no_evil_monkey', 'face_with_peeking_eye', 'smiling_face_with_halo'), 'blush', 'bow', 'cute'],
    sounds: ['bgm-romance', 'wink-sparkle', 'squeak', 'pop-small-bubble', 'heart', 'shimmer-short-sparkle', 'pop-large-bubble', 'sting-playful-short'],
    text: ['blush', 'cute', 'bubbly', 'bubble'], effects: ['pink', 'hearts'] },
  { id: 'lol', label: 'LOL', icon: '🤣', zh: '爆笑', family: 'happy', sample: ['笑死我了', 'I can\'t 😂'],
    stickers: [...a('1f602', '1f923', '1f92a', '1f61c', '1f921', '1f4a9'), ...d('face_with_tears_of_joy', 'rolling_on_the_floor_laughing', 'zany_face', 'clown_face'), 'haha', 'xiaosi', 'lol', '3d-winking_face_with_tongue', 'pow'],
    sounds: ['bgm-comedy', 'badumtss', 'rimshot', 'boing', 'honk', 'sting-playful-long', 'slide', 'bonk', 'transform-stretch', 'jump'],
    text: ['comic', 'variety', 'block3d'], effects: ['laugh', 'shake', 'punch', 'closeup'] },
  { id: 'cheer', label: 'Cheer', icon: '👏', zh: '喝彩', family: 'happy', sample: ['太强了！', 'Let\'s gooo!'],
    stickers: [...a('1f44f', '1f64c', '1f3c6', '1f389', '1f525', '1f4af', '1f4aa', '1f386'), ...d('clapping_hands', 'raising_hands', 'trophy', 'crown', 'flexed_biceps', 'hundred_points', 'fireworks'), '666', 'yyds', 'jue', 'a-2b50', 'a-1f44d', 'a-1fae1', '3d-saluting_face', '3d-thumbs_up', 'star'],
    sounds: ['bgm-epic', 'crowd-clap', 'celebration-applause-big', 'airhorn', 'sting-bold-long', 'levelup', 'kaching', 'click-clap-firm', 'notification-success-fanfare', 'applause', 'powerup'],
    text: ['gold', 'title', 'gamer'], effects: ['confetti', 'flash', 'stars'] },
  { id: 'hype', label: 'Hype', icon: '🔥', zh: '燃', family: 'happy', sample: ['燃起来了', 'Hype!'],
    stickers: [...a('1f525', '1f680', '26a1', '1f4a5', '1f60e', '1f918'), ...d('fire', 'rocket', 'high_voltage', 'collision', 'smiling_face_with_sunglasses'), 'bolt', 'fire'],
    sounds: ['bgm-epic', 'disco-sting', 'riser-4s-soft', 'bass-sub-drop-long', 'airhorn', 'bass-808-long', 'impact-heavy-hard', 'cinematic-drum-big', 'bass-sub-drop-medium', 'sting-bold-short', 'digital-power-up'],
    text: ['reels', 'gamer', 'cyber'], effects: ['punch', 'rgb', 'flash', 'speedlines'] },
  { id: 'speechless', label: 'Speechless', icon: '😑', zh: '无语', family: 'awkward', sample: ['我无语了', '…'],
    stickers: [...a('1f611', '1f610', '1f636', '1fae5', '1f62e_200d_1f4a8', '1fae4'), ...d('expressionless_face', 'neutral_face', 'dotted_line_face', 'face_exhaling'), 'sweat', 'huh', '3d-robot'],
    sounds: ['crickets-night', 'crickets', 'gulp', 'huh', 'sting-minimal-long', 'digital-signal-drop'],
    text: ['deadpan', 'subtitle', 'boxdark', 'classic'], effects: ['mono', 'vignette', 'dolly'] },
  { id: 'awkward', label: 'Awkward', icon: '😅', zh: '尴尬', family: 'awkward', sample: ['尴尬了', 'Awkward…'],
    stickers: [...a('1f605', '1f62c', '1f613', '1fae0', '1f972'), ...d('grinning_face_with_sweat', 'grimacing_face', 'downcast_face_with_sweat', 'melting_face', 'sweat_droplets'), 'sweat', 'a-1f976', '3d-cold_face'],
    sounds: ['crickets-night', 'crickets', 'gulp', 'squeak', 'notification-failure-wobble', 'notification-failure-knock'],
    text: ['deadpan', 'cute', 'subtitle'], effects: ['mono', 'punch'] },
  { id: 'disdain', label: 'Disdain', icon: '🙄', zh: '鄙视', family: 'awkward', sample: ['就这？', 'Is that it?'],
    stickers: [...a('1f644', '1f612', '1f928', '1f9d0', '1f624'), ...d('face_with_rolling_eyes', 'unamused_face', 'face_with_raised_eyebrow', 'face_with_monocle', 'person_shrugging'), 'huh', 'a-1f92e', '3d-nauseated_face'],
    sounds: ['vinyl-scratch', 'pfft', 'wrong', 'huh', 'scratch', 'digital-denied'],
    text: ['deadpan', 'tag', 'stamp'], effects: ['dolly', 'mono', 'vignette'] },
  { id: 'confused', label: 'Confused', icon: '🤔', zh: '疑惑', family: 'surprised', sample: ['啊？', 'Wait, what?'],
    stickers: [...a('1f914', '1f615', '1f635_200d_1f4ab', '2753', '1f928', '1f974'), ...d('thinking_face', 'confused_face', 'face_with_spiral_eyes', 'red_question_mark', 'woozy_face'), 'huh', 'a-1f4ab', '3d-alien', '3d-speech_balloon', '3d-dizzy'],
    sounds: ['huh', 'boing', 'scratch', 'tapestop', 'notification-error-clear', 'digital-scramble'],
    text: ['comic', 'cute', 'deadpan', 'marker'], effects: ['shake', 'blur', 'spin'] },
  { id: 'fail', label: 'Fail', icon: '💥', zh: '翻车', family: 'awkward', sample: ['翻车了', 'Epic fail'],
    stickers: [...a('1f480', '1f4a5', '1f4c9', '1f198', '1f921', '1f62b'), ...d('skull', 'collision', 'chart_decreasing', 'cross_mark', 'clown_face', 'police_car_light'), 'pofang', 'a-1f6a8', '3d-pile_of_poo', 'boomword'],
    sounds: ['bgm-comedy', 'sad-trombone', 'fail', 'faller-4s-strong', 'gameover', 'glass', 'notification-failure-fall', 'wrong', 'boom-hit-strong', 'appear-poof', 'notification-failure-deflate', 'notification-failure-thud', 'bitboom'],
    text: ['news', 'glitch', 'shock'], effects: ['glitch', 'shake', 'mono', 'film'] },
  { id: 'regret', label: 'Regret', icon: '🤦', zh: '后悔', family: 'awkward', sample: ['早知道就…', 'Why did I…'],
    stickers: [...a('1f629', '1f616', '1f623', '1f61e', '1f62b', '1f925'), ...d('person_facepalming', 'weary_face', 'confounded_face', 'persevering_face', 'disappointed_face')],
    sounds: ['sad-trombone', 'tapestop', 'sadpiano', 'fail', 'bass-sub-drop-long', 'rewind', 'transform-deflate', 'faller-1s-strong'],
    text: ['blue', 'deadpan', 'brush'], effects: ['film', 'dolly', 'mono'] },
  { id: 'sad', label: 'Sad', icon: '😢', zh: '伤心', family: 'sad', sample: ['有点难过', 'Feeling blue'],
    stickers: [...a('1f622', '1f614', '1f61e', '1f494', '1f940', '1f327_fe0f', '1f625'), ...d('crying_face', 'pensive_face', 'broken_heart', 'wilted_flower', 'cloud_with_rain', 'umbrella_with_rain_drops'), '3d-sad_but_relieved_face'],
    sounds: ['violin-sad', 'violin', 'sadpiano', 'rain', 'sting-minimal-long'],
    text: ['blue', 'elegant', 'hand'], effects: ['rain', 'mono', 'blur', 'vignette'] },
  { id: 'sobbing', label: 'Sobbing', icon: '😭', zh: '痛哭', family: 'sad', sample: ['哭死我了', 'Ugly crying'],
    stickers: [...a('1f62d', '1f97a', '1f62a', '1f622', '1f494'), ...d('loudly_crying_face', 'pleading_face', 'crying_face', 'broken_heart'), 'pofang'],
    sounds: ['violin-sad', 'violin', 'rain', 'sadpiano', 'fail'],
    text: ['tears', 'blue', 'brush'], effects: ['rain', 'blur', 'dolly'] },
  { id: 'angry', label: 'Angry', icon: '😡', zh: '生气', family: 'everyday', sample: ['气死我了', 'I\'m SO mad'],
    stickers: [...a('1f621', '1f92c', '1f624', '1f4a3', '1f525', '1f47f'), ...d('pouting_face', 'face_with_symbols_on_mouth', 'face_with_steam_from_nose', 'angry_face_with_horns', 'anger_symbol', 'bomb'), 'anger'],
    sounds: ['steam', 'impact-heavy-hard', 'alarm', 'deepboom', 'cinematic-slam-big', 'impact-medium-hard'],
    text: ['rage', 'brush', 'shock'], effects: ['fire', 'shake', 'punch'] },
  { id: 'suspense', label: 'Suspense', icon: '🫣', zh: '悬疑', family: 'scared', sample: ['接下来…', 'Wait for it…'],
    stickers: [...a('1fae3', '1f440', '1f630', '1f62c', '1f37f', '1fae8'), ...d('face_with_peeking_eye', 'eyes', 'anxious_face_with_sweat', 'popcorn', 'shaking_face'), 'a-1f91e', 'a-1f61f', '3d-worried_face'],
    sounds: ['bgm-suspense', 'heartbeat-real', 'braam', 'tension', 'time-clock', 'heart', 'drumroll', 'riser-4s-soft', 'bass-rumble-long', 'cinematic-metal-big', 'digital-static', 'data-countup-medium', 'tick'],
    text: ['trailer', 'horror', 'boxdark'], effects: ['tremble', 'dolly', 'heartbeat', 'vignette'] },
  { id: 'twist', label: 'Plot twist', icon: '🔄', zh: '反转', family: 'surprised', sample: ['没想到吧', 'Plot twist!'],
    stickers: [...a('1f92f', '1f62f', '1f635_200d_1f4ab', '1f925', '2757', '2753'), ...d('exploding_head', 'face_with_spiral_eyes', 'lying_face', 'red_exclamation_mark')],
    sounds: ['scratch', 'tapestop', 'rewind', 'dundun', 'bass-sub-drop-long', 'cinematic-drum-massive', 'cinematic-slam-massive', 'appear-flip-quick', 'transform-morph', 'reverse-whoosh-long-soft'],
    text: ['glitch', 'shock', 'trailer'], effects: ['tr-glitch', 'zoom3', 'spin', 'glitch', 'rgb', 'flash'] },
  { id: 'smug', label: 'Smug', icon: '😎', zh: '得意', family: 'happy', sample: ['稳了', 'Too easy'],
    stickers: [...a('1f60e', '1f60f', '1f911', '1f451', '1f4b8', '1f44c'), ...d('smiling_face_with_sunglasses', 'smirking_face', 'money_mouth_face', 'crown', 'gem_stone', 'money_bag'), 'a-1f913', '3d-nerd_face', '3d-ok_hand', '3d-check_mark_button', 'crown', 'shades', 'shine'],
    sounds: ['harp-run', 'bass-808-long', 'kaching', 'sting-bold-long', 'shimmer-medium-bright', 'bass-808-medium', 'transform-inflate', 'click-snap-firm', 'money-register', 'money-coin-drop', 'money-notes', 'correct'],
    text: ['gold', 'reels', 'tube'], effects: ['stars', 'leak', 'punch'] },
  { id: 'cozy', label: 'Cozy', icon: '☕', zh: '治愈', family: 'everyday', sample: ['慢慢来', 'Slow day'],
    stickers: [...a('2615', '1f375', '1f36a', '1f60c', '1f43c', '1f308'), ...d('hot_beverage', 'cookie', 'relieved_face', 'teddy_bear', 'candle', 'cherry_blossom'), 'a-1f607', 'a-1f98a', 'a-1f44b', '3d-fox', '3d-cat_face', '3d-dog_face', '3d-rainbow', 'flower', 'rainbow', 'paw'],
    sounds: ['fireplace', 'musicbox', 'rain', 'shimmer-long-soft', 'pop-medium-in', 'notification-success-chime', 'select'],
    text: ['cozy', 'hand', 'elegant', 'vlog'], effects: ['bokeh', 'leak', 'snow', 'film'] },
  { id: 'yummy', label: 'Yummy', icon: '🤤', zh: '美食', family: 'everyday', sample: ['好香啊', 'So good'],
    stickers: [...a('1f924', '1f60b', '1f355', '1f354', '1f35c', '1f36a'), ...d('drooling_face', 'pizza', 'steaming_bowl', 'bubble_tea', 'cookie'), 'cherry'],
    sounds: ['chomp', 'gulp', 'kaching', 'sparkle', 'notification-success-ding-ding'],
    text: ['bubbly', 'cute', 'variety'], effects: ['stars', 'punch', 'leak'] },
  { id: 'sleepy', label: 'Sleepy', icon: '😴', zh: '困', family: 'everyday', sample: ['困死了', 'Need sleep'],
    stickers: [...a('1f634', '1f971', '1f62a', '1f31a'), ...d('sleeping_face', 'yawning_face', 'sleepy_face', 'zzz', 'bed', 'crescent_moon'), 'zzz', '3d-tired_face', 'cloud'],
    sounds: ['snore', 'musicbox', 'drop', 'digital-power-down'],
    text: ['cozy', 'cute', 'hand'], effects: ['blur', 'vignette', 'stars'] },
  { id: 'party', label: 'Party', icon: '🥳', zh: '派对', family: 'happy', sample: ['生日快乐！', 'Party time!'],
    stickers: [...a('1f973', '1f389', '1f38a', '1f382', '1f37e', '1f381'), ...d('partying_face', 'party_popper', 'birthday_cake', 'balloon', 'wrapped_gift', 'confetti_ball'), 'a-270c_fe0f', '3d-camera_with_flash', '3d-musical_notes', '3d-victory_hand', 'note'],
    sounds: ['disco-sting', 'partyhorn', 'celebration-confetti', 'celebration-applause-small', 'airhorn', 'sting-playful-long', 'boom-drop-strong', 'celebration-fireworks', 'celebration-popper', 'money-coins-pour'],
    text: ['bubbly', 'candy', 'gold', 'pop', 'retro', 'neon'], effects: ['tr-disco', 'confetti', 'bubbles', 'flash'] },
]

export const moodsOf = (family: FamilyId) => MOODS.filter((m) => m.family === family)
export const findMood = (id: string) => MOODS.find((m) => m.id === id)

/** The show templates filed under a mood (show/emotions.ts). */
export const showEmotionsOf = (mood: string) => EMOTIONS.filter((e) => e.mood === mood)

/** Assets that are tools rather than feelings, so they belong to no mood:
 *  sticker and sound groups, and single ids. */
export const GENERAL = {
  stickerGroups: ['Live'],
  // (each host's plain head; their reactions go by the show templates' moods)
  stickers: ['arrow', 'circle', 'underline', ...HOSTS.map((h) => `show-${h}`)],
  soundGroups: ['Whoosh', 'Life'],
  // transitions go anywhere there's a cut
  sceneGroups: ['Transition'],
  // the hosts' talk bubbles go with whichever template uses them
  text: [...HOSTS.flatMap((h) => [`say-${h}-l`, `say-${h}-r`]), 'say-bar', 'punch', 'punch-hot'],
}
