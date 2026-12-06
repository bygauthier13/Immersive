/**
 * Edition 1: StickySound, "A feeling, in your own frequency."
 * Fifteen questions about feeling and style over one original track.
 * Kept exactly as it shipped; run it with `npm run dev:v1`.
 */
import type { Question } from '../data/questions';
import type { Answers, AnswerValue } from '../state/store';
import { COLOR as SCENE_COLOR, DEFAULT_SCENE, HOUR, MATERIAL as SCENE_MATERIAL, MATERIAL_TINT, PLACE as SCENE_PLACE, hex, mix, type SceneParams } from '../visual/params';
import type { Brand, Edition } from './types';
import { EN } from './copy';

const brand: Brand = {
  name: 'StickySound',
  line: 'A feeling, in your own frequency.',
  campaign: 'Campaign Nº 01',
  season: 'One track, fifteen parts',
  catalogPrefix: 'SS',
  track: '01-f-minor',
  meta: {
    title: 'StickySound — A feeling, in your own frequency.',
    description:
      "Fifteen questions, one track. Each question plays over its own part of an original bass-house track — answer all fifteen and it's yours to keep.",
  },
  invitation: {
    lead: 'Tell us what moves you.',
    follow: 'Hear what comes back.',
    body:
      'Fifteen questions, one at a time, each over its own part of an original bass-house track. Answer all fifteen and the whole track is yours to keep.',
  },
  privacy: 'Nothing you write leaves this page.',
  handle: '@StickySound',
  usage: {
    listen: 'Listen as much as you like, every day. It’s yours to keep.',
    post: 'Use it on social media, as long as you tag {handle} in the post.',
    other: 'Anything else (streaming services, ads, resale) isn’t included.',
  },
  reveal: {
    kicker: 'Your track',
    subtitle: 'Unlocked by fifteen answers',
    line: 'Fifteen answers, fifteen parts. Here it is, whole — and it’s yours to keep.',
  },
  colors: {
    ink: '#0c0b0a',
    bone: '#f3ede3',
    signal: '#f0562e',
  },
};

const QUESTIONS: Question[] = [
  {
    id: 'entrance',
    kind: 'choice',
    layout: 'list',
    prompt: 'What would you wear into a room *that doesn’t know you yet?*',
    required: true,
    options: [
      { id: 'quiet', label: 'Quiet confidence' },
      { id: 'impossible', label: 'Something a little impossible' },
      { id: 'clean', label: 'Clean lines' },
      { id: 'eyes', label: 'All eyes on me' },
      { id: 'rules', label: 'My own rules' },
    ],
  },
  {
    id: 'place',
    kind: 'visual',
    prompt: 'Where does your mind go when you *need to feel something?*',
    required: true,
    options: [
      { id: 'city', label: 'After-hours city' },
      { id: 'coast', label: 'Salt-air coast' },
      { id: 'room', label: 'A private room, low light' },
      { id: 'road', label: 'Open road at dusk' },
    ],
  },
  {
    id: 'notice',
    kind: 'choice',
    layout: 'scatter',
    prompt: 'What do you *notice first?*',
    required: true,
    options: [
      { id: 'texture', label: 'Texture' },
      { id: 'scent', label: 'Scent' },
      { id: 'light', label: 'Light' },
      { id: 'sound', label: 'Sound' },
      { id: 'person', label: 'The person wearing it' },
    ],
  },
  {
    id: 'pace',
    kind: 'range',
    feel: 'stretch',
    prompt: 'What is your *natural pace?*',
    required: true,
    hint: 'Drag, or use the arrow keys. It plays as it moves.',
    minLabel: 'Slow burn',
    maxLabel: 'No brakes',
    words: ['Slow burn', 'Unhurried', 'Even', 'Quickening', 'No brakes'],
  },
  {
    id: 'material',
    kind: 'material',
    prompt: 'Pick a material *by instinct.*',
    required: true,
    options: [
      { id: 'metal', label: 'Polished metal' },
      { id: 'leather', label: 'Worn leather' },
      { id: 'sheer', label: 'Sheer fabric' },
      { id: 'stone', label: 'Stone' },
      { id: 'lacquer', label: 'Lacquer' },
    ],
  },
  {
    id: 'impression',
    kind: 'choice',
    layout: 'list',
    prompt: 'What should a great first impression *leave behind?*',
    required: true,
    options: [
      { id: 'curiosity', label: 'Curiosity' },
      { id: 'calm', label: 'Calm' },
      { id: 'heat', label: 'Heat' },
      { id: 'question', label: 'A question' },
      { id: 'nothing', label: 'Nothing to prove' },
    ],
  },
  {
    id: 'returning',
    kind: 'text',
    prompt: 'Describe a place *you keep returning to.*',
    required: false,
    hint: 'Every letter plays a note in F minor. Type, and listen.',
    multiline: true,
    maxLength: 140,
    placeholder: 'A street corner, a kitchen at midnight, a stretch of water…',
  },
  {
    id: 'hour',
    kind: 'hour',
    prompt: 'At what hour do you feel *most like yourself?*',
    required: true,
    options: [
      { id: 'dawn', label: 'Dawn', sub: '5 a.m.' },
      { id: 'morning', label: 'Morning', sub: '9 a.m.' },
      { id: 'noon', label: 'High noon', sub: '12 p.m.' },
      { id: 'golden', label: 'Golden hour', sub: '7 p.m.' },
      { id: 'night', label: 'After dark', sub: '11 p.m.' },
      { id: 'late', label: 'Three a.m.', sub: '3 a.m.' },
    ],
  },
  {
    id: 'color',
    kind: 'palette',
    prompt: 'Choose the colour you would *never get tired of.*',
    required: true,
    options: [
      { id: 'oxblood', label: 'Oxblood', swatch: '#5e1b1f' },
      { id: 'bone', label: 'Bone', swatch: '#e4dccb' },
      { id: 'ink', label: 'Midnight ink', swatch: '#1c2444' },
      { id: 'moss', label: 'Moss', swatch: '#4b5a3b' },
      { id: 'marigold', label: 'Marigold', swatch: '#e7a03a' },
      { id: 'concrete', label: 'Wet concrete', swatch: '#7b7e7b' },
    ],
  },
  {
    id: 'edge',
    kind: 'range',
    prompt: 'How much edge belongs *in your everyday?*',
    required: true,
    hint: 'Drag, or use the arrow keys. It plays as it moves.',
    minLabel: 'Soft focus',
    maxLabel: 'Full voltage',
    words: ['Soft focus', 'A little grain', 'Sharpened', 'Charged', 'Full voltage'],
  },
  {
    id: 'detail',
    kind: 'choice',
    layout: 'list',
    prompt: 'Which detail makes something *feel expensive?*',
    required: true,
    options: [
      { id: 'restraint', label: 'Restraint' },
      { id: 'craft', label: 'Craft' },
      { id: 'surprise', label: 'Surprise' },
      { id: 'motion', label: 'How it moves' },
      { id: 'memory', label: 'The memory it leaves' },
    ],
  },
  {
    id: 'dressed',
    kind: 'text',
    prompt: 'What is your version of *getting dressed up?*',
    required: false,
    hint: 'A few words is plenty. Every letter plays a note in the key.',
    multiline: false,
    maxLength: 80,
    placeholder: 'Black tee, good shoes…',
  },
  {
    id: 'rhythm',
    kind: 'choice',
    layout: 'list',
    prompt: 'Choose a rhythm for *the night ahead.*',
    required: true,
    options: [
      { id: 'loose', label: 'Loose and warm' },
      { id: 'precise', label: 'Precise and driving' },
      { id: 'dark', label: 'Dark and slow' },
      { id: 'bright', label: 'Bright, then gone' },
      { id: 'find', label: 'Let it find me' },
    ],
  },
  {
    id: 'keep',
    kind: 'text',
    prompt: 'What would you keep, *even if nobody noticed?*',
    required: false,
    hint: 'It stays between you and this page.',
    multiline: true,
    maxLength: 140,
    placeholder: 'A habit, a ritual, a thing in a drawer…',
  },
  {
    id: 'direction',
    kind: 'choice',
    layout: 'stack',
    prompt: 'Give this feeling *a final direction.*',
    required: true,
    options: [
      { id: 'magnetic', label: 'Magnetic' },
      { id: 'weightless', label: 'Weightless' },
      { id: 'unfiltered', label: 'Unfiltered' },
      { id: 'intimate', label: 'Intimate' },
      { id: 'unstoppable', label: 'Unstoppable' },
    ],
  },
];

// ── The track's name ────────────────────────────────────────────────────

const PLACE: Record<string, string[]> = {
  city: ['Sodium', 'Afterhours', 'Overpass'],
  coast: ['Salt', 'Tideline', 'Low Tide'],
  room: ['Lamplight', 'Low Light', 'Closed Door'],
  road: ['Tail Lights', 'Dusk Road', 'Mile Marker'],
};
const HOUR_AT: Record<string, string> = {
  dawn: 'Daybreak', morning: 'Nine', noon: 'Noon', golden: 'Golden Hour', night: 'Midnight', late: '3 A.M.',
};
const HOUR_ADJ: Record<string, string> = {
  dawn: 'Daybreak', morning: 'Morning', noon: 'High Noon', golden: 'Golden Hour', night: 'After Dark', late: '3 A.M.',
};
const COLOR: Record<string, string> = {
  oxblood: 'Oxblood', bone: 'Bone', ink: 'Ink', moss: 'Moss', marigold: 'Marigold', concrete: 'Concrete',
};
const MATERIAL: Record<string, string> = {
  metal: 'Chrome', leather: 'Leather', sheer: 'Sheer', stone: 'Stone', lacquer: 'Lacquer',
};

const str = (v: AnswerValue | undefined, fallback: string): string => (typeof v === 'string' && v ? v : fallback);

function title(a: Answers, seed: number): string {
  const place = PLACE[str(a.place, 'city')] ?? PLACE.city;
  const p = place[seed % place.length];
  const color = COLOR[str(a.color, 'bone')];
  const material = MATERIAL[str(a.material, 'leather')];
  const hourAt = HOUR_AT[str(a.hour, 'night')];
  const hourAdj = HOUR_ADJ[str(a.hour, 'night')];
  const templates = [`${color} at ${hourAt}`, `${p} in ${material}`, `${hourAdj} ${material}`, `${p}, ${color}`];
  return templates[(seed >>> 3) % templates.length];
}

// ── The scene ───────────────────────────────────────────────────────────

function scene(a: Answers): SceneParams {
  const v: SceneParams = { ...DEFAULT_SCENE };
  const s = (k: keyof Answers): string => (typeof a[k] === 'string' ? (a[k] as string) : '');

  const place = SCENE_PLACE[s('place')];
  if (place) {
    const { warm, ...rest } = place;
    Object.assign(v, rest);
    if (warm) v.light = mix(v.light, warm, 0.45);
  }
  const material = SCENE_MATERIAL[s('material')];
  if (material) Object.assign(v, material);
  const mt = MATERIAL_TINT[s('material')];
  if (mt) v.tint = mix(v.tint, mt, 0.7);

  if (typeof a.pace === 'number') v.speed = 0.07 + (a.pace / 100) * 0.32;

  const hour = HOUR[s('hour')];
  if (hour) {
    v.light = mix(v.light, hour.light, 0.75);
    v.ly = Math.min(0.95, Math.max(0.05, v.ly + hour.dy));
    v.lz = (v.lz + hour.lz) / 2;
  }
  const color = SCENE_COLOR[s('color')];
  if (color) v.tint = mix(v.tint, color, 0.78);

  if (typeof a.edge === 'number') {
    const e = a.edge / 100;
    v.sharp = Math.min(1, v.sharp + e * 0.5);
    v.grain = 0.035 + e * 0.06;
  }

  switch (s('detail')) {
    case 'restraint':
      v.speed *= 0.7;
      v.sheen *= 0.85;
      break;
    case 'motion':
      v.speed *= 1.25;
      break;
    case 'craft':
      v.fold *= 1.12;
      break;
  }

  switch (s('direction')) {
    case 'magnetic':
      v.light = mix(v.light, hex('#ffcf9e'), 0.25);
      break;
    case 'weightless':
      v.sheer = Math.max(v.sheer, 0.35);
      v.lz *= 1.2;
      v.sharp *= 0.6;
      break;
    case 'unfiltered':
      v.sheen *= 1.2;
      v.sharp = Math.min(1, v.sharp + 0.15);
      break;
    case 'intimate':
      v.lz *= 0.75;
      v.speed *= 0.8;
      break;
    case 'unstoppable':
      v.speed *= 1.3;
      v.fold *= 0.9;
      break;
  }
  return v;
}

export const STICKYSOUND: Edition = { id: 'stickysound', brand, questions: QUESTIONS, title, scene, copy: EN };
