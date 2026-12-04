/**
 * The fifteen prompts. Each question plays over its own section of the
 * track; answering moves the music on to the next one. Answers shape the
 * picture and the track's name, never the audio.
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
  /** Secondary label (e.g. a time). */
  sub?: string;
  /** Colour swatch for palette questions. */
  swatch?: string;
}

interface Base {
  id: QuestionId;
  /** The prompt. Wrap a phrase in *asterisks* to set it in italic. */
  prompt: string;
  required: boolean;
  /** Optional one-line instruction under the prompt. */
  hint?: string;
}

export interface ChoiceQuestion extends Base {
  kind: 'choice';
  layout: 'list' | 'scatter' | 'stack';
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
}
export interface TextQuestion extends Base {
  kind: 'text';
  multiline: boolean;
  maxLength: number;
  placeholder: string;
}

export type Question = ChoiceQuestion | VisualQuestion | RangeQuestion | TextQuestion;

export const QUESTIONS: Question[] = [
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

export const QUESTION_COUNT = QUESTIONS.length;

export function rangeBand(value: number): number {
  return Math.min(4, Math.floor(value / 20));
}
