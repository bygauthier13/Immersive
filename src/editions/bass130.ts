/**
 * Edition 3: BASS 130, in English. A fragrance-launch concept: a fashion or
 * sport house making a new fragrance asks fifteen questions before anyone
 * has smelled it, over the same track as the other editions. The name is
 * the track's tempo, 130 BPM.
 *
 * The track's three parts are the three layers of a scent:
 *
 *   Part I    top notes: what a fragrance is to you, where it's worn, the
 *             word it should leave, how far it should carry;
 *   Part II   heart notes: the texture it should feel like, what makes
 *             people stop wearing one, the scent that takes you back;
 *   Part III  base notes: when it's worn, the colours that smell like you,
 *             how new it should smell, what would make you buy it, its song,
 *             price, the moment it gets noticed, and one direction.
 *
 * The two build-ups (before questions 5 and 8) announce the heart and the
 * base. One edition serves every house: the default is a neutral
 * "Your Brand" demo, and each house below is its own build
 * (`--mode bass-puma` and so on), so a bundle names only its own house.
 */
import type { Question } from '../data/questions';
import type { Answers, AnswerValue } from '../state/store';
import { DEFAULT_SCENE, HOUR, MATERIAL, PLACE, hex, mix, type RGB, type SceneParams } from '../visual/params';
import { EN } from './copy';
import type { Brand, Edition } from './types';

/** Who the concept is for: the words that change from one house to the next. */
export interface House {
  /** The house as written in sentences: "PUMA", "Champion". */
  name: string;
  /** The masthead line beside BASS 130. */
  campaign: string;
  /** The headline, in two parts. */
  lead: string;
  follow: string;
  /** The body's first sentence. */
  opening: string;
  /** "PUMA’s", for "What would make you buy PUMA’s fragrance?" */
  possessive: string;
  /** "first scent" or "new scent", for the last question. */
  scent: string;
  /** The account listeners tag when they post their track. */
  handle: string;
}

/** The demo to show anyone: no real house named. */
export const HOUSE_NEUTRAL: House = {
  name: 'Your Brand',
  campaign: 'Fragrance launch concept',
  lead: 'Your Brand’s first fragrance',
  follow: 'starts with you.',
  opening: 'Your Brand is making its first fragrance, and wants to hear from you before anyone smells it.',
  possessive: 'Your Brand’s',
  scent: 'first scent',
  handle: '@yourbrand',
};

/** Pitch versions. Handles to check before sending. */
export const HOUSE_PUMA: House = {
  name: 'PUMA',
  campaign: 'Concept for PUMA',
  lead: 'PUMA’s first signature scent',
  follow: 'starts with you.',
  opening: 'PUMA is creating its first signature fragrance, and wants to hear from you before anyone smells it.',
  possessive: 'PUMA’s',
  scent: 'first scent',
  handle: '@puma',
};

export const HOUSE_CHAMPION: House = {
  name: 'Champion',
  campaign: 'Concept for Champion',
  lead: 'Champion’s first-ever fragrance',
  follow: 'starts with you.',
  opening: 'Champion is making its first-ever fragrance, and wants to hear from you before anyone smells it.',
  possessive: 'Champion’s',
  scent: 'first scent',
  handle: '@champion',
};

export const HOUSE_OFFWHITE: House = {
  name: 'Off-White',
  campaign: 'Concept for Off-White',
  lead: 'The next Off-White fragrance',
  follow: 'starts with you.',
  opening: 'Off-White is opening a new chapter in fragrance, and wants to hear from you before anyone smells it.',
  possessive: 'Off-White’s',
  scent: 'new scent',
  handle: '@off____white',
};

/** For vite.config.ts, which fills the page shell: the house a Vite mode names. */
export function houseFor(mode: string): House {
  return (
    { 'bass-puma': HOUSE_PUMA, 'bass-champion': HOUSE_CHAMPION, 'bass-offwhite': HOUSE_OFFWHITE } as Record<string, House>
  )[mode] ?? HOUSE_NEUTRAL;
}

const SLIDE = 'Drag, or use the arrow keys. It plays as it moves.';

function brandFor(house: House): Brand {
  return {
    name: 'BASS 130',
    line: 'Fifteen questions. One original track.',
    campaign: house.campaign,
    season: '2027',
    catalogPrefix: 'BS',
    track: '01-f-minor',
    meta: {
      title: `BASS 130 — ${house.campaign}`,
      description: `${house.opening} Fifteen questions over an original track that builds like a scent.`,
    },
    invitation: {
      lead: house.lead,
      follow: house.follow,
      body: `${house.opening} Answer fifteen quick questions while an original track builds around your answers, layer by layer, like a scent: top notes, heart, base. Put your headphones on and turn it up. When you’re done, the track is yours to keep.`,
    },
    privacy: 'Your answers stay on this page.',
    handle: house.handle,
    usage: {
      listen: 'Listen as much as you like, every day. It’s yours to keep.',
      post: 'Use it on social media, as long as you tag {handle} in the post.',
      other: 'Anything else (streaming services, ads, resale) isn’t included.',
    },
    reveal: {
      kicker: 'Your BASS 130 is ready',
      subtitle: 'The scent you described, as a track. Download the MP3, it’s yours.',
      line: 'Top notes, heart, base: fifteen answers, one track. Wear it loud.',
    },
    colors: {
      ink: '#0c0b0a',
      bone: '#f3ede3',
      signal: '#f0562e',
    },
  };
}

function questionsFor(house: House): Question[] {
  return [
    // ── Part I: top notes ────────────────────────────────────────────────
    {
      id: 'role',
      kind: 'choice',
      layout: 'list',
      prompt: 'What is a fragrance *to you?*',
      required: true,
      options: [
        { id: 'finish', label: 'The finishing touch, like the right sneakers' },
        { id: 'confidence', label: 'A confidence boost' },
        { id: 'signature', label: 'My signature: people know it’s me' },
        { id: 'mood', label: 'A mood I change with the day' },
        { id: 'me', label: 'Something I wear just for me' },
        { id: 'notyet', label: 'Not my thing, yet' },
      ],
    },
    {
      id: 'where',
      kind: 'visual',
      prompt: 'Where would it *spend most of its time?*',
      required: true,
      options: [
        { id: 'street', label: 'On the street', art: 'day' },
        { id: 'court', label: 'On the court or at the gym', art: 'court' },
        { id: 'studio', label: 'At work or in the studio', art: 'office' },
        { id: 'night', label: 'Out at night', art: 'city' },
        { id: 'move', label: 'On the move', art: 'road' },
      ],
    },
    {
      id: 'word',
      kind: 'choice',
      layout: 'scatter',
      prompt: 'Pick the word *it should leave behind.*',
      required: true,
      options: [
        { id: 'clean', label: 'Clean' },
        { id: 'bold', label: 'Bold' },
        { id: 'warm', label: 'Warm' },
        { id: 'raw', label: 'Raw' },
        { id: 'smooth', label: 'Smooth' },
      ],
    },
    {
      id: 'loud',
      kind: 'range',
      feel: 'stretch',
      prompt: 'Up close or across the room: *how loud should it be?*',
      required: true,
      hint: SLIDE,
      minLabel: 'Only up close',
      maxLabel: 'Across the room',
      words: ['Skin close', 'Up close', 'Just enough', 'Noticed', 'Fills the room'],
    },

    // ── Part II: heart notes ─────────────────────────────────────────────
    {
      id: 'texture',
      kind: 'material',
      prompt: 'Which texture should it *feel like on skin?*',
      required: true,
      options: [
        { id: 'cotton', label: 'Fresh cotton', art: 'cotton' },
        { id: 'fleece', label: 'Brushed fleece', art: 'fleece' },
        { id: 'leather', label: 'Worn leather', art: 'leather' },
        { id: 'metal', label: 'Cold metal', art: 'metal' },
        { id: 'mesh', label: 'Technical mesh', art: 'mesh' },
        { id: 'silk', label: 'Sheer silk', art: 'sheer' },
      ],
    },
    {
      id: 'stop',
      kind: 'choice',
      layout: 'list',
      prompt: 'What makes you *stop wearing* a fragrance?',
      required: true,
      options: [
        { id: 'fades', label: 'It fades within an hour' },
        { id: 'strong', label: 'It’s too strong, or gives me a headache' },
        { id: 'same', label: 'Everyone else smells the same' },
        { id: 'price', label: 'Too expensive for what it is' },
        { id: 'style', label: 'It doesn’t fit my style anymore' },
        { id: 'forget', label: 'I just forget to put it on' },
      ],
    },
    {
      id: 'memory',
      kind: 'text',
      prompt: 'Which scent takes you *straight back somewhere,* and where?',
      required: false,
      hint: 'Every letter plays a note in F minor. Type, and listen.',
      multiline: true,
      maxLength: 140,
      placeholder: 'Chlorine and sunscreen: the public pool, the summer I turned 12…',
    },

    // ── Part III: base notes ─────────────────────────────────────────────
    {
      id: 'when',
      kind: 'hour',
      prompt: 'When do you *reach for the bottle?*',
      required: true,
      options: [
        { id: 'first', label: 'First thing, before anything', art: 'dawn' },
        { id: 'work', label: 'Before work or class', art: 'morning' },
        { id: 'training', label: 'After training', art: 'noon' },
        { id: 'golden', label: 'Golden hour, heading out', art: 'golden' },
        { id: 'late', label: 'Late, for the night', art: 'night' },
        { id: 'allday', label: 'All day, again and again', art: 'allday' },
      ],
    },
    {
      id: 'palette',
      kind: 'palette',
      prompt: 'Which colours *smell like you?*',
      required: true,
      options: [
        { id: 'citrus', label: 'Citrus and white', swatches: ['#f7f4ec', '#f1d34a', '#e48f2a'] },
        { id: 'green', label: 'Greens and grey', swatches: ['#7d9170', '#3f5a45', '#a7aaa3'] },
        { id: 'ice', label: 'Ice blues', swatches: ['#e4eef3', '#9cc3d8', '#3e6f96'] },
        { id: 'amber', label: 'Amber and tan', swatches: ['#e8cfa6', '#d9a35f', '#a4672f'] },
        { id: 'smoke', label: 'Black and smoke', swatches: ['#151515', '#4a4a4c', '#8d8a86'] },
        { id: 'blush', label: 'Blush and cream', swatches: ['#f6ede1', '#f2d5cf', '#d8a7a0'] },
      ],
    },
    {
      id: 'new',
      kind: 'range',
      prompt: 'Familiar or unexpected: *how new should it smell?*',
      required: true,
      hint: SLIDE,
      minLabel: 'Familiar',
      maxLabel: 'Unlike anything',
      words: ['Familiar', 'Familiar, with a twist', 'Somewhere between', 'Surprising', 'Unlike anything'],
    },
    {
      id: 'buy',
      kind: 'choice',
      layout: 'list',
      prompt: `What would make you buy *${house.possessive} fragrance?*`,
      required: true,
      options: [
        { id: 'brand', label: 'It smells like the brand feels' },
        { id: 'lasts', label: 'It lasts all day' },
        { id: 'price', label: 'A price that makes sense' },
        { id: 'wears', label: 'Someone I rate wears it' },
        { id: 'bottle', label: 'A bottle I’d keep on show' },
        { id: 'drop', label: 'A limited drop I can’t miss' },
      ],
    },
    {
      id: 'song',
      kind: 'text',
      prompt: 'Name the song *it should sound like.*',
      required: false,
      hint: 'Artist and title, anything goes. Every letter plays a note.',
      multiline: false,
      maxLength: 80,
      placeholder: 'Artist – Title',
    },
    {
      id: 'pay',
      kind: 'choice',
      layout: 'list',
      prompt: 'What would you pay for *a bottle you’d wear every day?*',
      required: true,
      options: [
        { id: 'u40', label: 'Under $40' },
        { id: 'u70', label: '$40 to $70' },
        { id: 'u100', label: '$70 to $100' },
        { id: 'u150', label: '$100 to $150' },
        { id: 'o150', label: 'Over $150' },
      ],
    },
    {
      id: 'noticed',
      kind: 'text',
      prompt: 'Describe the moment you’d want *someone to notice it on you.*',
      required: false,
      hint: 'It stays between you and this page.',
      multiline: true,
      maxLength: 140,
      placeholder: 'Squeezing past someone on a packed train, and they turn around…',
    },
    {
      id: 'direction',
      kind: 'choice',
      layout: 'stack',
      prompt: `Give the ${house.scent} *one direction.*`,
      required: true,
      options: [
        { id: 'street', label: 'Street' },
        { id: 'stadium', label: 'Stadium' },
        { id: 'studio', label: 'Studio' },
        { id: 'afterdark', label: 'After dark' },
        { id: 'offgrid', label: 'Off-grid' },
      ],
    },
  ];
}

/** The two build-ups move from the top notes to the heart, then to the base. */
const INTERLUDES = [
  { title: 'Heart notes', text: 'Top notes: done. The heart of your track builds from here.' },
  { title: 'Base notes', text: 'The heart is in. Now the base: the part that stays.' },
];

// ── The track's name: the colours, the hour, the place, the texture ─────

const PALETTE_NAME: Record<string, string> = {
  citrus: 'Citrus', green: 'Green', ice: 'Ice Blue', amber: 'Amber', smoke: 'Black Smoke', blush: 'Blush',
};
const WHEN_NAME: Record<string, string> = {
  first: '6 AM', work: '9 AM', training: 'Post-Game', golden: 'Golden Hour', late: 'After Dark', allday: 'All Day',
};
const WHERE_NAME: Record<string, string> = {
  street: 'Street', court: 'Court Side', studio: 'Studio', night: 'Night Out', move: 'In Transit',
};
const TEXTURE_NAME: Record<string, string> = {
  cotton: 'Cotton', fleece: 'Fleece', leather: 'Leather', metal: 'Chrome', mesh: 'Mesh', silk: 'Silk',
};

const str = (v: AnswerValue | undefined, fallback: string): string => (typeof v === 'string' && v ? v : fallback);

function title(a: Answers, seed: number): string {
  const palette = PALETTE_NAME[str(a.palette, 'amber')] ?? PALETTE_NAME.amber;
  const when = WHEN_NAME[str(a.when, 'late')] ?? WHEN_NAME.late;
  const where = WHERE_NAME[str(a.where, 'street')] ?? WHERE_NAME.street;
  const texture = TEXTURE_NAME[str(a.texture, 'leather')] ?? TEXTURE_NAME.leather;
  const templates = [`${palette}, ${when}`, `${palette} ${where}`, `${texture} & ${palette}`, `${where}, ${when}`];
  return templates[(seed >>> 3) % templates.length];
}

// ── The scene: the cloth takes the texture, the hour and the colours ─────

const WHERE_LIGHT: Record<string, Partial<SceneParams> & { warm?: RGB }> = {
  street: { lx: 0.74, ly: 0.18, lz: 0.9, fold: 4.8, warm: hex('#fbe7c8') },
  court: { lx: 0.5, ly: 0.1, lz: 1.2, fold: 4, warm: hex('#f4f1e8') },
  studio: PLACE.room,
  night: PLACE.city,
  move: PLACE.road,
};
const TEXTURE: Record<string, Partial<SceneParams>> = {
  cotton: { sheen: 0.1, gloss: 6, sharp: 0.2, sheer: 0.12 },
  fleece: { sheen: 0.05, gloss: 4, sharp: 0.1, sheer: 0, fold: 3.4 },
  leather: MATERIAL.leather,
  metal: MATERIAL.metal,
  mesh: { sheen: 0.35, gloss: 22, sharp: 0.3, sheer: 0.3 },
  silk: MATERIAL.sheer,
};
const TEXTURE_TINT: Record<string, RGB> = {
  cotton: hex('#e6e0d4'),
  fleece: hex('#9a9a98'),
  leather: hex('#6b4a33'),
  metal: hex('#b9bcc0'),
  mesh: hex('#6c7076'),
  silk: hex('#e8d9cf'),
};
const WHEN_LIGHT: Record<string, { light: RGB; dy: number; lz: number }> = {
  first: HOUR.dawn,
  work: HOUR.morning,
  training: HOUR.noon,
  golden: HOUR.golden,
  late: HOUR.night,
  allday: { light: hex('#fff0d8'), dy: -0.04, lz: 1 },
};
const PALETTE_TINT: Record<string, RGB> = {
  citrus: hex('#e9c24a'),
  green: hex('#56705a'),
  ice: hex('#7fa9c6'),
  amber: hex('#b57a3e'),
  smoke: hex('#2c2b2b'),
  blush: hex('#e2b8b0'),
};

function scene(a: Answers): SceneParams {
  const v: SceneParams = { ...DEFAULT_SCENE };
  const s = (k: string): string => (typeof a[k] === 'string' ? (a[k] as string) : '');
  const n = (k: string): number | null => (typeof a[k] === 'number' ? (a[k] as number) / 100 : null);

  // Where it's worn sets the light.
  const place = WHERE_LIGHT[s('where')];
  if (place) {
    const { warm, ...rest } = place;
    Object.assign(v, rest);
    if (warm) v.light = mix(v.light, warm, 0.45);
  }
  if (s('role') === 'signature') v.sheen *= 1.1;
  switch (s('word')) {
    case 'clean':
      v.sheen *= 0.9;
      v.light = mix(v.light, hex('#ffffff'), 0.2);
      break;
    case 'bold':
      v.sharp = Math.min(1, v.sharp + 0.15);
      break;
    case 'warm':
      v.light = mix(v.light, hex('#ffc48a'), 0.25);
      break;
    case 'raw':
      v.grain += 0.02;
      v.sharp *= 0.8;
      break;
    case 'smooth':
      v.speed *= 0.85;
      v.sharp *= 0.7;
      break;
  }
  // How far it carries: the louder, the crisper and brighter the cloth.
  const loud = n('loud');
  if (loud !== null) {
    v.sharp = Math.min(1, v.sharp + loud * 0.3);
    v.sheen *= 1 + loud * 0.4;
  }

  const texture = TEXTURE[s('texture')];
  if (texture) Object.assign(v, texture);
  const tt = TEXTURE_TINT[s('texture')];
  if (tt) v.tint = mix(v.tint, tt, 0.7);

  const hour = WHEN_LIGHT[s('when')];
  if (hour) {
    v.light = mix(v.light, hour.light, 0.75);
    v.ly = Math.min(0.95, Math.max(0.05, v.ly + hour.dy));
    v.lz = (v.lz + hour.lz) / 2;
  }
  const color = PALETTE_TINT[s('palette')];
  if (color) v.tint = mix(v.tint, color, 0.78);

  // The newer it should smell, the quicker and more open the cloth.
  const fresh = n('new');
  if (fresh !== null) {
    v.speed *= 1 + fresh * 0.3;
    v.sheer = Math.max(v.sheer, fresh * 0.2);
  }

  switch (s('direction')) {
    case 'street':
      v.fold *= 1.05;
      break;
    case 'stadium':
      v.lz *= 1.15;
      v.light = mix(v.light, hex('#ffffff'), 0.2);
      break;
    case 'studio':
      v.speed *= 0.85;
      break;
    case 'afterdark':
      v.light = mix(v.light, hex('#9fb1ea'), 0.3);
      break;
    case 'offgrid':
      v.sheer = Math.max(v.sheer, 0.35);
      v.sharp *= 0.6;
      break;
  }
  return v;
}

export function bass130(house: House): Edition {
  return {
    id: 'bass130',
    brand: brandFor(house),
    questions: questionsFor(house),
    title,
    scene,
    copy: EN,
    orb: true,
    interludes: INTERLUDES,
  };
}
