// Moods: the scenes a short video plays for (horror, shock, romance, a
// fail…), each with the stickers, sounds, text styles and scene effects that
// fit it, so one tap shows a whole matching set. Everything listed here is in
// the libraries already (stickers.ts, sounds.ts, scene.ts).

import type { SceneKind } from './video/scene'

export interface Mood {
  id: string
  label: string
  icon: string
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
  { id: 'horror', label: 'Horror', icon: '👻', sample: ['背后有人…', "Don't look back"],
    stickers: [...a('1f631', '1f47b', '1f480', '1f628', '1f577_fe0f', '1f987', '1fa78', '1f383'), ...d('ghost', 'skull', 'kitchen_knife', 'drop_of_blood', 'coffin', 'spider', 'bat', 'candle')],
    sounds: ['stinger', 'cinematic-metal-massive', 'drone', 'creak', 'creepybox', 'props-drip', 'heart', 'cinematic-thunder-massive'],
    text: ['horror', 'trailer', 'glitch'], effects: ['horror', 'thunder', 'glitch', 'heartbeat'] },
  { id: 'shock', label: 'Shock', icon: '😱', sample: ['震惊！', 'WHAT?!'],
    stickers: [...a('1f92f', '1f631', '1f632', '1fae2', '1f633', '1f62e', '2757', '1f440'), ...d('exploding_head', 'astonished_face', 'face_with_open_eyes_and_hand_over_mouth', 'red_exclamation_mark', 'collision', 'high_voltage'), 'focus', 'excl'],
    sounds: ['cinematic-slam-big', 'dundun', 'gasp', 'deepboom', 'scratch', 'impact-deep-hard'],
    text: ['shock', 'news', 'comic'], effects: ['speedlines', 'punch', 'flash', 'shake'] },
  { id: 'scheme', label: 'Scheming', icon: '😏', sample: ['计划通', 'All according to plan'],
    stickers: [...a('1f60f', '1f608', '1f47f', '1f92b', '1f978', '1f52e', '1f440', '1fae3'), ...d('smirking_face', 'smiling_face_with_horns', 'disguised_face', 'detective', 'crystal_ball', 'bomb', 'shushing_face', 'face_with_peeking_eye')],
    sounds: ['sneaky', 'evil', 'time-clock', 'tension', 'bass-rumble-long'],
    text: ['stamp', 'trailer', 'cyber'], effects: ['sinister', 'dolly', 'vignette'] },
  { id: 'surprise', label: 'Surprise', icon: '🎁', sample: ['惊喜来了！', 'Surprise!'],
    stickers: [...a('1f381', '1f929', '1f62e', '1f389', '2728', '1f31f', '1f386', '1f973'), ...d('wrapped_gift', 'star_struck', 'party_popper', 'sparkles', 'balloon', 'glowing_star')],
    sounds: ['sting-bright-long', 'celebration-confetti', 'magic', 'shimmer-medium-bright', 'sparkle'],
    text: ['bubbly', 'candy', 'gold'], effects: ['stars', 'flash', 'confetti', 'leak'] },
  { id: 'touched', label: 'Touched', icon: '🥹', sample: ['破防了…', 'This got me'],
    stickers: [...a('1f979', '1f972', '1f917', '1f64f', '1faf6', '2764_fe0f', '1f622', '1f60c'), ...d('face_holding_back_tears', 'smiling_face_with_tear', 'hugging_face', 'heart_hands', 'folded_hands', 'red_heart'), 'pofang'],
    sounds: ['sting-warm-long', 'choir', 'sadpiano', 'shimmer-long-soft', 'musicbox'],
    text: ['elegant', 'blue', 'cozy'], effects: ['bokeh', 'leak', 'dolly', 'blur'] },
  { id: 'romance', label: 'Romance', icon: '💘', sample: ['心动了', 'Falling for you'],
    stickers: [...a('1f970', '1f60d', '1f498', '1f495', '1f49e', '1f48b', '1f339', '1f48d', '1f48c'), ...d('smiling_face_with_hearts', 'heart_with_arrow', 'two_hearts', 'rose', 'ring', 'love_letter', 'kiss_mark', 'revolving_hearts')],
    sounds: ['harp', 'sting-airy-long', 'musicbox', 'heart', 'kiss'],
    text: ['love', 'elegant', 'neonscript'], effects: ['pink', 'hearts', 'petals', 'bokeh'] },
  { id: 'flirty', label: 'Flirty', icon: '😘', sample: ['有点暧昧', 'Hey there 😉'],
    stickers: [...a('1f618', '1f609', '1f61a', '1f60f', '1f48b', '1f377', '1f525', '1f440'), ...d('face_blowing_a_kiss', 'winking_face', 'kissing_face_with_closed_eyes', 'wine_glass', 'lipstick', 'heart_on_fire')],
    sounds: ['wolf', 'kiss', 'sting-airy-long', 'bass-808-long'],
    text: ['love', 'tube', 'blush'], effects: ['pink', 'leak', 'hearts'] },
  { id: 'shy', label: 'Shy', icon: '😳', sample: ['好害羞', 'So shy'],
    stickers: [...a('1f633', '1f60a', '1f92d', '1f648', '1fae3', '1f495'), ...d('flushed_face', 'face_with_hand_over_mouth', 'see_no_evil_monkey', 'face_with_peeking_eye', 'smiling_face_with_halo'), 'blush'],
    sounds: ['squeak', 'pop-small-bubble', 'heart', 'shimmer-short-sparkle'],
    text: ['blush', 'cute', 'bubbly'], effects: ['pink', 'hearts'] },
  { id: 'lol', label: 'LOL', icon: '🤣', sample: ['笑死我了', 'I can\'t 😂'],
    stickers: [...a('1f602', '1f923', '1f92a', '1f61c', '1f921', '1f4a9'), ...d('face_with_tears_of_joy', 'rolling_on_the_floor_laughing', 'zany_face', 'clown_face'), 'haha', 'xiaosi', 'lol'],
    sounds: ['rimshot', 'boing', 'honk', 'sting-playful-long', 'slide', 'bonk'],
    text: ['comic', 'variety', 'block3d'], effects: ['laugh', 'shake', 'punch'] },
  { id: 'cheer', label: 'Cheer', icon: '👏', sample: ['太强了！', 'Let\'s gooo!'],
    stickers: [...a('1f44f', '1f64c', '1f3c6', '1f389', '1f525', '1f4af', '1f4aa', '1f386'), ...d('clapping_hands', 'raising_hands', 'trophy', 'crown', 'flexed_biceps', 'hundred_points', 'fireworks'), '666', 'yyds', 'jue'],
    sounds: ['celebration-applause-big', 'airhorn', 'sting-bold-long', 'levelup', 'kaching'],
    text: ['gold', 'title', 'gamer'], effects: ['confetti', 'flash', 'stars'] },
  { id: 'hype', label: 'Hype', icon: '🔥', sample: ['燃起来了', 'Hype!'],
    stickers: [...a('1f525', '1f680', '26a1', '1f4a5', '1f60e', '1f918'), ...d('fire', 'rocket', 'high_voltage', 'collision', 'smiling_face_with_sunglasses')],
    sounds: ['riser-4s-soft', 'bass-sub-drop-long', 'airhorn', 'bass-808-long', 'impact-heavy-hard'],
    text: ['reels', 'gamer', 'cyber'], effects: ['punch', 'rgb', 'flash', 'speedlines'] },
  { id: 'speechless', label: 'Speechless', icon: '😑', sample: ['我无语了', '…'],
    stickers: [...a('1f611', '1f610', '1f636', '1fae5', '1f62e_200d_1f4a8', '1fae4'), ...d('expressionless_face', 'neutral_face', 'dotted_line_face', 'face_exhaling'), 'sweat', 'huh'],
    sounds: ['crickets', 'gulp', 'huh', 'sting-minimal-long'],
    text: ['deadpan', 'subtitle', 'boxdark'], effects: ['mono', 'vignette', 'dolly'] },
  { id: 'awkward', label: 'Awkward', icon: '😅', sample: ['尴尬了', 'Awkward…'],
    stickers: [...a('1f605', '1f62c', '1f613', '1fae0', '1f972'), ...d('grinning_face_with_sweat', 'grimacing_face', 'downcast_face_with_sweat', 'melting_face', 'sweat_droplets'), 'sweat'],
    sounds: ['crickets', 'gulp', 'squeak', 'notification-failure-wobble'],
    text: ['deadpan', 'cute', 'subtitle'], effects: ['mono', 'punch'] },
  { id: 'disdain', label: 'Disdain', icon: '🙄', sample: ['就这？', 'Is that it?'],
    stickers: [...a('1f644', '1f612', '1f928', '1f9d0', '1f624'), ...d('face_with_rolling_eyes', 'unamused_face', 'face_with_raised_eyebrow', 'face_with_monocle', 'person_shrugging'), 'huh'],
    sounds: ['pfft', 'wrong', 'huh', 'scratch'],
    text: ['deadpan', 'tag', 'stamp'], effects: ['dolly', 'mono', 'vignette'] },
  { id: 'confused', label: 'Confused', icon: '🤔', sample: ['啊？', 'Wait, what?'],
    stickers: [...a('1f914', '1f615', '1f635_200d_1f4ab', '2753', '1f928', '1f974'), ...d('thinking_face', 'confused_face', 'face_with_spiral_eyes', 'red_question_mark', 'woozy_face'), 'huh'],
    sounds: ['huh', 'boing', 'scratch', 'tapestop'],
    text: ['comic', 'cute', 'deadpan'], effects: ['shake', 'blur', 'spin'] },
  { id: 'fail', label: 'Fail', icon: '💥', sample: ['翻车了', 'Epic fail'],
    stickers: [...a('1f480', '1f4a5', '1f4c9', '1f198', '1f921', '1f62b'), ...d('skull', 'collision', 'chart_decreasing', 'cross_mark', 'clown_face', 'police_car_light'), 'pofang'],
    sounds: ['fail', 'faller-4s-strong', 'gameover', 'glass', 'notification-failure-fall', 'wrong'],
    text: ['news', 'glitch', 'shock'], effects: ['glitch', 'shake', 'mono', 'film'] },
  { id: 'regret', label: 'Regret', icon: '🤦', sample: ['早知道就…', 'Why did I…'],
    stickers: [...a('1f629', '1f616', '1f623', '1f61e', '1f62b', '1f925'), ...d('person_facepalming', 'weary_face', 'confounded_face', 'persevering_face', 'disappointed_face')],
    sounds: ['tapestop', 'sadpiano', 'fail', 'bass-sub-drop-long', 'rewind'],
    text: ['blue', 'deadpan', 'brush'], effects: ['film', 'dolly', 'mono'] },
  { id: 'sad', label: 'Sad', icon: '😢', sample: ['有点难过', 'Feeling blue'],
    stickers: [...a('1f622', '1f614', '1f61e', '1f494', '1f940', '1f327_fe0f', '1f625'), ...d('crying_face', 'pensive_face', 'broken_heart', 'wilted_flower', 'cloud_with_rain', 'umbrella_with_rain_drops')],
    sounds: ['violin', 'sadpiano', 'rain', 'sting-minimal-long'],
    text: ['blue', 'elegant', 'hand'], effects: ['rain', 'mono', 'blur', 'vignette'] },
  { id: 'sobbing', label: 'Sobbing', icon: '😭', sample: ['哭死我了', 'Ugly crying'],
    stickers: [...a('1f62d', '1f97a', '1f62a', '1f622', '1f494'), ...d('loudly_crying_face', 'pleading_face', 'crying_face', 'broken_heart'), 'pofang'],
    sounds: ['violin', 'rain', 'sadpiano', 'fail'],
    text: ['tears', 'blue', 'brush'], effects: ['rain', 'blur', 'dolly'] },
  { id: 'angry', label: 'Angry', icon: '😡', sample: ['气死我了', 'I\'m SO mad'],
    stickers: [...a('1f621', '1f92c', '1f624', '1f4a3', '1f525', '1f47f'), ...d('pouting_face', 'face_with_symbols_on_mouth', 'face_with_steam_from_nose', 'angry_face_with_horns', 'anger_symbol', 'bomb'), 'anger'],
    sounds: ['steam', 'impact-heavy-hard', 'alarm', 'deepboom', 'cinematic-slam-big'],
    text: ['rage', 'brush', 'shock'], effects: ['fire', 'shake', 'punch'] },
  { id: 'suspense', label: 'Suspense', icon: '🫣', sample: ['接下来…', 'Wait for it…'],
    stickers: [...a('1fae3', '1f440', '1f630', '1f62c', '1f37f', '1fae8'), ...d('face_with_peeking_eye', 'eyes', 'anxious_face_with_sweat', 'popcorn', 'shaking_face')],
    sounds: ['tension', 'time-clock', 'heart', 'drumroll', 'riser-4s-soft', 'bass-rumble-long'],
    text: ['trailer', 'horror', 'boxdark'], effects: ['dolly', 'heartbeat', 'vignette'] },
  { id: 'twist', label: 'Plot twist', icon: '🔄', sample: ['没想到吧', 'Plot twist!'],
    stickers: [...a('1f92f', '1f62f', '1f635_200d_1f4ab', '1f925', '2757', '2753'), ...d('exploding_head', 'face_with_spiral_eyes', 'lying_face', 'red_exclamation_mark')],
    sounds: ['scratch', 'tapestop', 'rewind', 'dundun', 'bass-sub-drop-long'],
    text: ['glitch', 'shock', 'trailer'], effects: ['spin', 'glitch', 'rgb', 'flash'] },
  { id: 'smug', label: 'Smug', icon: '😎', sample: ['稳了', 'Too easy'],
    stickers: [...a('1f60e', '1f60f', '1f911', '1f451', '1f4b8', '1f44c'), ...d('smiling_face_with_sunglasses', 'smirking_face', 'money_mouth_face', 'crown', 'gem_stone', 'money_bag')],
    sounds: ['bass-808-long', 'kaching', 'sting-bold-long', 'shimmer-medium-bright'],
    text: ['gold', 'reels', 'tube'], effects: ['stars', 'leak', 'punch'] },
  { id: 'cozy', label: 'Cozy', icon: '☕', sample: ['慢慢来', 'Slow day'],
    stickers: [...a('2615', '1f375', '1f36a', '1f60c', '1f43c', '1f308'), ...d('hot_beverage', 'cookie', 'relieved_face', 'teddy_bear', 'candle', 'cherry_blossom')],
    sounds: ['fireplace', 'musicbox', 'rain', 'shimmer-long-soft'],
    text: ['cozy', 'hand', 'elegant'], effects: ['bokeh', 'leak', 'snow', 'film'] },
  { id: 'yummy', label: 'Yummy', icon: '🤤', sample: ['好香啊', 'So good'],
    stickers: [...a('1f924', '1f60b', '1f355', '1f354', '1f35c', '1f36a'), ...d('drooling_face', 'pizza', 'steaming_bowl', 'bubble_tea', 'cookie')],
    sounds: ['chomp', 'gulp', 'kaching', 'sparkle'],
    text: ['bubbly', 'cute', 'variety'], effects: ['stars', 'punch', 'leak'] },
  { id: 'sleepy', label: 'Sleepy', icon: '😴', sample: ['困死了', 'Need sleep'],
    stickers: [...a('1f634', '1f971', '1f62a', '1f31a'), ...d('sleeping_face', 'yawning_face', 'sleepy_face', 'zzz', 'bed', 'crescent_moon'), 'zzz'],
    sounds: ['snore', 'musicbox', 'drop'],
    text: ['cozy', 'cute', 'hand'], effects: ['blur', 'vignette', 'stars'] },
  { id: 'party', label: 'Party', icon: '🥳', sample: ['生日快乐！', 'Party time!'],
    stickers: [...a('1f973', '1f389', '1f38a', '1f382', '1f37e', '1f381'), ...d('partying_face', 'party_popper', 'birthday_cake', 'balloon', 'wrapped_gift', 'confetti_ball')],
    sounds: ['partyhorn', 'celebration-confetti', 'celebration-applause-small', 'airhorn', 'sting-playful-long'],
    text: ['bubbly', 'candy', 'gold'], effects: ['confetti', 'bubbles', 'flash'] },
]
