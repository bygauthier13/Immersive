/**
 * The fifteen prompts. Copy and musical "effect" lines live here so writing
 * can be tuned without touching audio code. The audio meaning of each option
 * id is defined in music/mapping.ts.
 */

export type QuestionId =
  | 'entrance'
  | 'place'
  | 'notice'
  | 'pace'
  | 'material'
  | 'impression'
  | 'returning'
  | 'hour'
  | 'color'
  | 'edge'
  | 'detail'
  | 'dressed'
  | 'rhythm'
  | 'keep'
  | 'direction';

export interface Option {
  id: string;
  label: string;
  /** What this choice does to the track, in plain words. */
  effect: string;
  /** Secondary label (e.g. a time). */
  sub?: string;
  /** Colour swatch for palette questions. */
  swatch?: string;
}

interface Base {
  id: QuestionId;
  /** The prompt. Wrap a phrase in *asterisks* to set it in italic. */
  prompt: string;
  /** The part of the track this question writes. */
  layer: string;
  required: boolean;
  /** Optional one-line instruction under the prompt. */
  hint?: string;
}

export interface ChoiceQuestion extends Base {
  kind: 'choice';
  layout: 'list' | 'scatter' | 'pattern' | 'stack';
  options: Option[];
}
export interface VisualQuestion extends Base {
  kind: 'visual' | 'material' | 'hour' | 'palette';
  options: Option[];
}
export interface RangeQuestion extends Base {
  kind: 'range';
  minLabel: string;
  maxLabel: string;
  /** Five words describing the range from low to high. */
  words: [string, string, string, string, string];
  effects: [string, string, string, string, string];
}
export interface TextQuestion extends Base {
  kind: 'text';
  multiline: boolean;
  maxLength: number;
  placeholder: string;
  effectEmpty: string;
}

export type Question = ChoiceQuestion | VisualQuestion | RangeQuestion | TextQuestion;

export const QUESTIONS: Question[] = [
  {
    id: 'entrance',
    kind: 'choice',
    layout: 'list',
    prompt: 'What would you wear into a room *that doesn’t know you yet?*',
    layer: 'The kick',
    required: true,
    options: [
      { id: 'quiet', label: 'Quiet confidence', effect: 'A rounded kick that doesn’t need to shout.' },
      { id: 'impossible', label: 'Something a little impossible', effect: 'A deep kick with a long, bending tail.' },
      { id: 'clean', label: 'Clean lines', effect: 'A short, tight kick. Nothing extra.' },
      { id: 'eyes', label: 'All eyes on me', effect: 'A punchy kick with a bright front edge.' },
      { id: 'rules', label: 'My own rules', effect: 'A kick that skips where you least expect it.' },
    ],
  },
  {
    id: 'place',
    kind: 'visual',
    prompt: 'Where does your mind go when you *need to feel something?*',
    layer: 'The room',
    required: true,
    options: [
      { id: 'city', label: 'After-hours city', effect: 'A tight, bright room with the city humming under it.' },
      { id: 'coast', label: 'Salt-air coast', effect: 'A long, airy space with surf somewhere out of sight.' },
      { id: 'room', label: 'A private room, low light', effect: 'A small, dark room. Close enough to hear the needle.' },
      { id: 'road', label: 'Open road at dusk', effect: 'Wide echoes that trail off like tail lights.' },
    ],
  },
  {
    id: 'notice',
    kind: 'choice',
    layout: 'scatter',
    prompt: 'What do you *notice first?*',
    layer: 'The top line',
    required: true,
    options: [
      { id: 'texture', label: 'Texture', effect: 'A gritty shaker running underneath everything.' },
      { id: 'scent', label: 'Scent', effect: 'Breath-like swells that lean into every beat.' },
      { id: 'light', label: 'Light', effect: 'A bright, shimmering ride.' },
      { id: 'sound', label: 'Sound', effect: 'A dry rim click in a three-three-two pattern.' },
      { id: 'person', label: 'The person wearing it', effect: 'A human voice, cut into a short chop.' },
    ],
  },
  {
    id: 'pace',
    kind: 'range',
    prompt: 'What is your *natural pace?*',
    layer: 'The groove',
    required: true,
    hint: 'Drag, or use the arrow keys.',
    minLabel: 'Slow burn',
    maxLabel: 'No brakes',
    words: ['Slow burn', 'Unhurried', 'Even', 'Quickening', 'No brakes'],
    effects: [
      'Sparse hats and a deep, lazy swing.',
      'Open hats, a little swing, room to breathe.',
      'A steady shuffle of hats between the kicks.',
      'Sixteenths filling in, the swing straightening.',
      'Dense, dead-straight sixteenths. No let-up.',
    ],
  },
  {
    id: 'material',
    kind: 'material',
    prompt: 'Pick a material *by instinct.*',
    layer: 'The bass',
    required: true,
    options: [
      { id: 'metal', label: 'Polished metal', effect: 'A bright, metallic bass with a hard sheen.' },
      { id: 'leather', label: 'Worn leather', effect: 'A warm, saturated bass. Already broken in.' },
      { id: 'sheer', label: 'Sheer fabric', effect: 'A soft, rounded bass you can almost see through.' },
      { id: 'stone', label: 'Stone', effect: 'A heavy, solid bass that barely moves.' },
      { id: 'lacquer', label: 'Lacquer', effect: 'A glossy bass with a resonant “wow”.' },
    ],
  },
  {
    id: 'impression',
    kind: 'choice',
    layout: 'list',
    prompt: 'What should a great first impression *leave behind?*',
    layer: 'The motif',
    required: true,
    options: [
      { id: 'curiosity', label: 'Curiosity', effect: 'A motif that rises and doesn’t quite land.' },
      { id: 'calm', label: 'Calm', effect: 'A motif that steps gently down to home.' },
      { id: 'heat', label: 'Heat', effect: 'A motif that insists, then leaps.' },
      { id: 'question', label: 'A question', effect: 'A motif that ends on an open note.' },
      { id: 'nothing', label: 'Nothing to prove', effect: 'Two notes, and a lot of space.' },
    ],
  },
  {
    id: 'returning',
    kind: 'text',
    prompt: 'Describe a place *you keep returning to.*',
    layer: 'Your words · counter-melody',
    required: false,
    hint: 'Your words are finding notes in the same key. Type, and listen.',
    multiline: true,
    maxLength: 140,
    placeholder: 'A street corner, a kitchen at midnight, a stretch of water…',
    effectEmpty: 'Left unsaid — the space stays open.',
  },
  {
    id: 'hour',
    kind: 'hour',
    prompt: 'At what hour do you feel *most like yourself?*',
    layer: 'The light',
    required: true,
    options: [
      { id: 'dawn', label: 'Dawn', sub: '5 a.m.', effect: 'Soft highs, slowly opening.' },
      { id: 'morning', label: 'Morning', sub: '9 a.m.', effect: 'Clear and open.' },
      { id: 'noon', label: 'High noon', sub: '12 p.m.', effect: 'Everything in full light.' },
      { id: 'golden', label: 'Golden hour', sub: '7 p.m.', effect: 'Warm, rounded highs.' },
      { id: 'night', label: 'After dark', sub: '11 p.m.', effect: 'Dimmed highs, more weight below.' },
      { id: 'late', label: 'Three a.m.', sub: '3 a.m.', effect: 'Almost dark. The sub does the talking.' },
    ],
  },
  {
    id: 'color',
    kind: 'palette',
    prompt: 'Choose the colour you would *never get tired of.*',
    layer: 'The harmony',
    required: true,
    options: [
      { id: 'oxblood', label: 'Oxblood', swatch: '#5e1b1f', effect: 'A rich minor progression, falling and rising.' },
      { id: 'bone', label: 'Bone', swatch: '#e4dccb', effect: 'Two open chords, swaying.' },
      { id: 'ink', label: 'Midnight ink', swatch: '#1c2444', effect: 'One deep chord, held like a spell.' },
      { id: 'moss', label: 'Moss', swatch: '#4b5a3b', effect: 'A soulful move between two minor chords.' },
      { id: 'marigold', label: 'Marigold', swatch: '#e7a03a', effect: 'Leans toward major. Warmer, brighter.' },
      { id: 'concrete', label: 'Wet concrete', swatch: '#7b7e7b', effect: 'Cool and minimal. Home, and away.' },
    ],
  },
  {
    id: 'edge',
    kind: 'range',
    prompt: 'How much edge belongs *in your everyday?*',
    layer: 'The drive',
    required: true,
    hint: 'Drag, or use the arrow keys.',
    minLabel: 'Soft focus',
    maxLabel: 'Full voltage',
    words: ['Soft focus', 'A little grain', 'Sharpened', 'Charged', 'Full voltage'],
    effects: [
      'A soft clap and a clean, polite bass.',
      'A touch of grit on the bass.',
      'A sharper clap, a bass with some bite.',
      'Saturated bass, a snapping clap.',
      'Everything driven hard, within reason.',
    ],
  },
  {
    id: 'detail',
    kind: 'choice',
    layout: 'list',
    prompt: 'Which detail makes something *feel expensive?*',
    layer: 'The finish',
    required: true,
    options: [
      { id: 'restraint', label: 'Restraint', effect: 'Fewer parts. Silence where it counts.' },
      { id: 'craft', label: 'Craft', effect: 'Ghost notes and hand-placed fills.' },
      { id: 'surprise', label: 'Surprise', effect: 'A sudden stop before the bar comes back.' },
      { id: 'motion', label: 'How it moves', effect: 'Parts that sway across the stereo field.' },
      { id: 'memory', label: 'The memory it leaves', effect: 'Echoes that linger after every phrase.' },
    ],
  },
  {
    id: 'dressed',
    kind: 'text',
    prompt: 'What is your version of *getting dressed up?*',
    layer: 'Your words · the accents',
    required: false,
    hint: 'The length of each word sets where the hi-hats lean.',
    multiline: false,
    maxLength: 80,
    placeholder: 'Black tee, good shoes…',
    effectEmpty: 'Left unsaid — the hats keep their own accents.',
  },
  {
    id: 'rhythm',
    kind: 'choice',
    layout: 'pattern',
    prompt: 'Choose a rhythm for *the night ahead.*',
    layer: 'The bassline',
    required: true,
    options: [
      { id: 'loose', label: 'Loose and warm', effect: 'A rolling, swung bassline.' },
      { id: 'precise', label: 'Precise and driving', effect: 'Straight offbeat pumps, locked to the kick.' },
      { id: 'dark', label: 'Dark and slow', effect: 'Long, low notes in half-time.' },
      { id: 'bright', label: 'Bright, then gone', effect: 'Short stabs, then nothing.' },
      { id: 'find', label: 'Let it find me', effect: 'A bassline written from all your other answers.' },
    ],
  },
  {
    id: 'keep',
    kind: 'text',
    prompt: 'What would you keep, *even if nobody noticed?*',
    layer: 'Your words · the hidden line',
    required: false,
    hint: 'This becomes a quiet line deep in the mix. It’s there if you listen for it.',
    multiline: true,
    maxLength: 140,
    placeholder: 'A habit, a ritual, a thing in a drawer…',
    effectEmpty: 'Left unsaid — kept to yourself.',
  },
  {
    id: 'direction',
    kind: 'choice',
    layout: 'stack',
    prompt: 'Give this feeling *a final direction.*',
    layer: 'The drop',
    required: true,
    options: [
      { id: 'magnetic', label: 'Magnetic', effect: 'A vocal hook and a heavier sub.' },
      { id: 'weightless', label: 'Weightless', effect: 'A bell-like hook. The drop floats.' },
      { id: 'unfiltered', label: 'Unfiltered', effect: 'Filters wide open. Nothing held back.' },
      { id: 'intimate', label: 'Intimate', effect: 'A muted hook, close and dry.' },
      { id: 'unstoppable', label: 'Unstoppable', effect: 'An anthem hook in fifths, and a longer rise.' },
    ],
  },
];

export const QUESTION_COUNT = QUESTIONS.length;

export function rangeBand(value: number): number {
  return Math.min(4, Math.floor(value / 20));
}
