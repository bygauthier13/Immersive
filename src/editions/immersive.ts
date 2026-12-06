/**
 * Edition 2: IMMERSIVE, "The survey of a fashion brand that doesn't exist
 * yet." Fifteen questions a new sneaker brand would ask before drawing its
 * first collection, over the same track as StickySound:
 *
 *   Part I    who wears them: what sneakers are to you, where they live,
 *             the shape you reach for, comfort against looks;
 *   Part II   the product: the upper, what fails a few months in, the pair
 *             you wore to death;
 *   Part III  the collection: when they work hardest, colourway, how loud,
 *             what earns a new brand trust, what's missing, price, the pair
 *             you can't find, and one direction for the first drop.
 *
 * Same question types as the first edition, so the same art (places, sky,
 * swatches) carries the new questions.
 */
import type { Question } from '../data/questions';
import type { Answers, AnswerValue } from '../state/store';
import { COLOR, DEFAULT_SCENE, HOUR, MATERIAL, MATERIAL_TINT, PLACE, hex, mix, type RGB, type SceneParams } from '../visual/params';
import type { Brand, Edition } from './types';

const brand: Brand = {
  name: 'IMMERSIVE',
  line: 'The survey of a fashion brand that doesn’t exist yet.',
  campaign: 'Collection Nº 00',
  season: 'Fifteen questions on sneakers',
  catalogPrefix: 'IM',
  track: '01-f-minor',
  meta: {
    title: 'IMMERSIVE — The survey of a fashion brand that doesn’t exist yet.',
    description:
      'A sneaker brand that doesn’t exist yet asks fifteen questions, each over its own part of an original bass-house track. Answer all fifteen and the track is yours to keep.',
  },
  invitation: {
    lead: 'We haven’t made a single pair yet.',
    follow: 'Start with what you wear.',
    body:
      'IMMERSIVE is a sneaker brand that doesn’t exist yet. These are the fifteen questions it would ask before drawing its first shoe: what you wear, what wears out, what you still can’t find. Each one plays over its own part of an original bass-house track. Answer all fifteen and the whole track is yours to keep.',
  },
  privacy: 'Nothing you write leaves this page.',
  handle: '@immersive',
  usage: {
    listen: 'Listen as much as you like, every day. It’s yours to keep.',
    post: 'Use it on social media, as long as you tag {handle} in the post.',
    other: 'Anything else (streaming services, ads, resale) isn’t included.',
  },
  reveal: {
    kicker: 'Your track',
    subtitle: 'Named after the pair you described',
    line: 'Fifteen answers about what you wear, and the track that played under them. Here it is, whole — and it’s yours to keep.',
  },
  colors: {
    ink: '#0c0b0a',
    bone: '#f3ede3',
    signal: '#f0562e',
  },
};

const SLIDE = 'Drag, or use the arrow keys. It plays as it moves.';

const QUESTIONS: Question[] = [
  // ── Part I: who wears them ────────────────────────────────────────────
  {
    id: 'role',
    kind: 'choice',
    layout: 'list',
    prompt: 'What are sneakers *to you?*',
    required: true,
    options: [
      { id: 'tool', label: 'Shoes that just have to work' },
      { id: 'finish', label: 'The piece that finishes the fit' },
      { id: 'collect', label: 'Something I collect' },
      { id: 'sport', label: 'Kit for training and sport' },
      { id: 'voice', label: 'How I say who I am' },
    ],
  },
  {
    id: 'terrain',
    kind: 'visual',
    prompt: 'Where do your sneakers *spend their life?*',
    required: true,
    options: [
      { id: 'city', label: 'City streets, day and night' },
      { id: 'coast', label: 'Weekends, outdoors' },
      { id: 'room', label: 'Indoors: desk, studio, home' },
      { id: 'road', label: 'On the move, always' },
    ],
  },
  {
    id: 'silhouette',
    kind: 'choice',
    layout: 'scatter',
    prompt: 'Which shape do you *reach for first?*',
    required: true,
    options: [
      { id: 'court', label: 'Low-top' },
      { id: 'runner', label: 'Runner' },
      { id: 'high', label: 'High-top' },
      { id: 'trail', label: 'Chunky trail' },
      { id: 'slip', label: 'Slip-on' },
    ],
  },
  {
    id: 'comfort',
    kind: 'range',
    feel: 'stretch',
    prompt: 'Comfort or looks: *where do you land?*',
    required: true,
    hint: SLIDE,
    minLabel: 'Comfort first',
    maxLabel: 'Looks first',
    words: ['Comfort first', 'Mostly comfort', 'Both, equally', 'Mostly looks', 'Looks first'],
  },

  // ── Part II: the product ──────────────────────────────────────────────
  {
    id: 'upper',
    kind: 'material',
    prompt: 'Pick an upper *by touch.*',
    required: true,
    options: [
      { id: 'leather', label: 'Full-grain leather' },
      { id: 'suede', label: 'Suede' },
      { id: 'mesh', label: 'Knit or mesh' },
      { id: 'canvas', label: 'Canvas' },
      { id: 'metallic', label: 'Metallic' },
    ],
  },
  {
    id: 'letdown',
    kind: 'choice',
    layout: 'list',
    prompt: 'What lets you down *a few months in?*',
    required: true,
    options: [
      { id: 'comfort', label: 'They stop being comfortable' },
      { id: 'sole', label: 'The sole wears down or yellows' },
      { id: 'upper', label: 'The upper creases and scuffs' },
      { id: 'fit', label: 'The fit was never quite right' },
      { id: 'same', label: 'Everyone has the same pair' },
    ],
  },
  {
    id: 'worn',
    kind: 'text',
    prompt: 'Which pair did you wear *until it fell apart,* and why?',
    required: false,
    hint: 'Every letter plays a note in F minor. Type, and listen.',
    multiline: true,
    maxLength: 140,
    placeholder: 'The white low-tops I wore every day for two years, because…',
  },

  // ── Part III: the collection ──────────────────────────────────────────
  {
    id: 'occasion',
    kind: 'hour',
    prompt: 'When do your sneakers *work hardest?*',
    required: true,
    options: [
      { id: 'dawn', label: 'First-light run', sub: '5 a.m.' },
      { id: 'morning', label: 'The commute', sub: '9 a.m.' },
      { id: 'noon', label: 'Desk to lunch', sub: '12 p.m.' },
      { id: 'golden', label: 'After work', sub: '7 p.m.' },
      { id: 'night', label: 'Out tonight', sub: '11 p.m.' },
      { id: 'late', label: 'Last one standing', sub: '3 a.m.' },
    ],
  },
  {
    id: 'colorway',
    kind: 'palette',
    prompt: 'Which colourway would you *wear on repeat?*',
    required: true,
    options: [
      { id: 'white', label: 'Triple white', swatch: '#efece4' },
      { id: 'black', label: 'Triple black', swatch: '#17171a' },
      { id: 'bonegum', label: 'Bone and gum', swatch: '#d9ccb2' },
      { id: 'earth', label: 'Earth tones', swatch: '#6b5b3e' },
      { id: 'grey', label: 'Cool grey', swatch: '#8b8e92' },
      { id: 'pop', label: 'One loud colour', swatch: '#f0562e' },
    ],
  },
  {
    id: 'volume',
    kind: 'range',
    prompt: 'How *loud* should a sneaker be?',
    required: true,
    hint: SLIDE,
    minLabel: 'Stealth',
    maxLabel: 'Head-turner',
    words: ['Stealth', 'Subtle', 'Balanced', 'Statement', 'Head-turner'],
  },
  {
    id: 'trust',
    kind: 'choice',
    layout: 'list',
    prompt: 'What would make you trust *a brand you’ve never heard of?*',
    required: true,
    options: [
      { id: 'feel', label: 'Quality I can feel in my hands' },
      { id: 'seen', label: 'Seeing people I rate wear it' },
      { id: 'made', label: 'Knowing how and where it’s made' },
      { id: 'value', label: 'A price that matches the quality' },
      { id: 'design', label: 'A design nobody else is doing' },
    ],
  },
  {
    id: 'missing',
    kind: 'text',
    prompt: 'What’s *missing from your rotation* right now?',
    required: false,
    hint: 'A few words is plenty. Every letter plays a note in the key.',
    multiline: false,
    maxLength: 80,
    placeholder: 'A black runner I can wear to the office…',
  },
  {
    id: 'price',
    kind: 'choice',
    layout: 'list',
    prompt: 'What would you pay *for a pair you love?*',
    required: true,
    options: [
      { id: 'under100', label: 'Under €100' },
      { id: 'to150', label: '€100 to €150' },
      { id: 'to200', label: '€150 to €200' },
      { id: 'to300', label: '€200 to €300' },
      { id: 'over300', label: 'Over €300' },
    ],
  },
  {
    id: 'dream',
    kind: 'text',
    prompt: 'Describe the pair *you can’t find anywhere.*',
    required: false,
    hint: 'It stays between you and this page.',
    multiline: true,
    maxLength: 140,
    placeholder: 'A suede runner on a thin gum sole, in a green that…',
  },
  {
    id: 'direction',
    kind: 'choice',
    layout: 'stack',
    prompt: 'Give our first collection *one direction.*',
    required: true,
    options: [
      { id: 'archive', label: 'Back to the archive' },
      { id: 'quiet', label: 'Quiet and minimal' },
      { id: 'technical', label: 'Technical and chunky' },
      { id: 'craft', label: 'Craft first' },
      { id: 'unseen', label: 'Something nobody’s seen' },
    ],
  },
];

// ── The track's name: the pair you described ────────────────────────────

const SHAPE: Record<string, string> = {
  court: 'Court', runner: 'Runner', high: 'High-Top', trail: 'Trail', slip: 'Slip-On',
};
const COLORWAY: Record<string, string> = {
  white: 'Triple White', black: 'Triple Black', bonegum: 'Bone & Gum', earth: 'Earth', grey: 'Cool Grey', pop: 'Signal',
};
const UPPER: Record<string, string> = {
  leather: 'Leather', suede: 'Suede', mesh: 'Knit', canvas: 'Canvas', metallic: 'Chrome',
};
const HOUR_NAME: Record<string, string> = {
  dawn: 'First Light', morning: 'Commute', noon: 'Midday', golden: 'After Work', night: 'After Dark', late: '3 A.M.',
};
const PLACE_NAME: Record<string, string[]> = {
  city: ['Crosswalk', 'Overpass', 'Sodium'],
  coast: ['Tideline', 'Salt', 'Boardwalk'],
  room: ['Studio', 'Low Light', 'Back Room'],
  road: ['Transit', 'Mile Marker', 'Departures'],
};

const str = (v: AnswerValue | undefined, fallback: string): string => (typeof v === 'string' && v ? v : fallback);

function title(a: Answers, seed: number): string {
  const shape = SHAPE[str(a.silhouette, 'runner')] ?? SHAPE.runner;
  const color = COLORWAY[str(a.colorway, 'bonegum')] ?? COLORWAY.bonegum;
  const upper = UPPER[str(a.upper, 'suede')] ?? UPPER.suede;
  const hour = HOUR_NAME[str(a.occasion, 'golden')] ?? HOUR_NAME.golden;
  const places = PLACE_NAME[str(a.terrain, 'city')] ?? PLACE_NAME.city;
  const place = places[seed % places.length];
  const templates = [`${color} ${shape}`, `${hour} ${shape}`, `${upper} ${shape}, ${color}`, `${place} ${shape}`];
  return templates[(seed >>> 3) % templates.length];
}

// ── The scene: the cloth takes the pair's materials and colour ──────────

const FINISH: Record<string, Partial<SceneParams>> = {
  leather: MATERIAL.leather,
  suede: { sheen: 0.14, gloss: 8, sharp: 0.18, sheer: 0 },
  mesh: { ...MATERIAL.sheer, sheer: 0.35 },
  canvas: { sheen: 0.12, gloss: 8, sharp: 0.35, sheer: 0.04, fold: 3.6 },
  metallic: MATERIAL.metal,
};
const FINISH_TINT: Record<string, RGB> = {
  leather: MATERIAL_TINT.leather,
  suede: hex('#8a6748'),
  mesh: hex('#9a9ea4'),
  canvas: hex('#b8ad98'),
  metallic: MATERIAL_TINT.metal,
};
const COLORWAY_TINT: Record<string, RGB> = {
  white: hex('#d8d3c8'),
  black: hex('#1d1d20'),
  bonegum: COLOR.bone,
  earth: hex('#5d5137'),
  grey: COLOR.concrete,
  pop: hex('#b8401f'),
};

function scene(a: Answers): SceneParams {
  const v: SceneParams = { ...DEFAULT_SCENE };
  const s = (k: string): string => (typeof a[k] === 'string' ? (a[k] as string) : '');
  const n = (k: string): number | null => (typeof a[k] === 'number' ? (a[k] as number) / 100 : null);

  // Where they live sets the light, as the places did in the first edition.
  const place = PLACE[s('terrain')];
  if (place) {
    const { warm, ...rest } = place;
    Object.assign(v, rest);
    if (warm) v.light = mix(v.light, warm, 0.45);
  }
  // The shape: how the cloth falls.
  switch (s('silhouette')) {
    case 'runner':
      v.fold *= 1.1;
      v.speed *= 1.1;
      break;
    case 'high':
      v.fold *= 0.88;
      break;
    case 'trail':
      v.fold *= 0.85;
      v.sharp += 0.15;
      break;
    case 'slip':
      v.sharp *= 0.7;
      v.speed *= 0.85;
      break;
  }
  const comfort = n('comfort');
  if (comfort !== null) v.speed = 0.08 + comfort * 0.26;

  const finish = FINISH[s('upper')];
  if (finish) Object.assign(v, finish);
  const ft = FINISH_TINT[s('upper')];
  if (ft) v.tint = mix(v.tint, ft, 0.7);

  const hour = HOUR[s('occasion')];
  if (hour) {
    v.light = mix(v.light, hour.light, 0.75);
    v.ly = Math.min(0.95, Math.max(0.05, v.ly + hour.dy));
    v.lz = (v.lz + hour.lz) / 2;
  }
  const color = COLORWAY_TINT[s('colorway')];
  if (color) v.tint = mix(v.tint, color, 0.78);

  const volume = n('volume');
  if (volume !== null) {
    v.sharp = Math.min(1, v.sharp + volume * 0.5);
    v.sheen *= 1 + volume * 0.3;
    v.grain = 0.035 + volume * 0.06;
  }

  switch (s('direction')) {
    case 'archive':
      v.light = mix(v.light, hex('#ffcf9e'), 0.25);
      break;
    case 'quiet':
      v.speed *= 0.75;
      v.sheen *= 0.85;
      break;
    case 'technical':
      v.sheen *= 1.2;
      v.sharp = Math.min(1, v.sharp + 0.15);
      break;
    case 'craft':
      v.fold *= 1.12;
      v.lz *= 0.85;
      break;
    case 'unseen':
      v.sheer = Math.max(v.sheer, 0.35);
      v.lz *= 1.2;
      v.sharp *= 0.6;
      break;
  }
  return v;
}

export const IMMERSIVE: Edition = { id: 'immersive', brand, questions: QUESTIONS, title, scene, orb: true };
