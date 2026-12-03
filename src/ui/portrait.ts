/**
 * The track's name and its "composition label": a concise portrait of how
 * each answer shaped the music. Describes the track, never the person.
 */
import { QUESTIONS, rangeBand, type Question } from '../data/questions';
import type { Answers, AnswerValue } from '../state/store';
import { deriveArrangement } from '../music/mapping';
import { accentMask, counterLine, hiddenLine } from '../music/text';
import { BRAND } from '../brand';
import { BPM, KEY_LABEL, noteName } from '../music/theory';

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
const MIX: Record<string, string> = {
  magnetic: 'Magnetic Mix', weightless: 'Weightless Mix', unfiltered: 'Unfiltered Mix',
  intimate: 'Intimate Dub', unstoppable: 'Unstoppable Mix',
};

export interface TrackName {
  title: string;
  mix: string;
  catalog: string;
}

const str = (v: AnswerValue | undefined, fallback: string): string => (typeof v === 'string' && v ? v : fallback);

export function trackName(a: Answers): TrackName {
  const seed = deriveArrangement(a).seed;
  const place = PLACE[str(a.place, 'city')] ?? PLACE.city;
  const p = place[seed % place.length];
  const color = COLOR[str(a.color, 'bone')];
  const material = MATERIAL[str(a.material, 'leather')];
  const hourAt = HOUR_AT[str(a.hour, 'night')];
  const hourAdj = HOUR_ADJ[str(a.hour, 'night')];
  const templates = [
    `${color} at ${hourAt}`,
    `${p} in ${material}`,
    `${hourAdj} ${material}`,
    `${p}, ${color}`,
  ];
  return {
    title: templates[(seed >>> 3) % templates.length],
    mix: MIX[str(a.direction, 'magnetic')],
    catalog: `${BRAND.catalogPrefix}–${String((seed % 9000) + 1000)}`,
  };
}

export interface PortraitRow {
  index: number;
  q: Question;
  layer: string;
  answer: string;
  empty: boolean;
  effect: string;
}

const list = (notes: number[]): string => notes.map(noteName).join(' · ');

/** What a text answer did, in a sentence. */
export function textEffect(q: Question, text: string): string {
  if (q.kind !== 'text') return '';
  if (!text.trim()) return q.effectEmpty;
  if (q.id === 'returning') {
    const line = counterLine(text);
    return line.length
      ? `${line.length} word${line.length > 1 ? 's' : ''} became a counter-melody: ${list(line.map((n) => n.midi))}.`
      : q.effectEmpty;
  }
  if (q.id === 'keep') {
    const line = hiddenLine(text);
    return line.length ? `A quiet bell line, high in the mix: ${list(line.map((n) => n.midi))}.` : q.effectEmpty;
  }
  const mask = accentMask(text);
  const steps = mask.map((on, i) => (on ? i + 1 : 0)).filter(Boolean);
  return steps.length
    ? `Hi-hat accents land on step${steps.length > 1 ? 's' : ''} ${steps.join(', ')} of every bar.`
    : q.effectEmpty;
}

export function describe(q: Question, value: AnswerValue | undefined): { answer: string; effect: string; empty: boolean } {
  if (q.kind === 'range') {
    const v = typeof value === 'number' ? value : 50;
    const b = rangeBand(v);
    return { answer: q.words[b], effect: q.effects[b], empty: false };
  }
  if (q.kind === 'text') {
    const t = typeof value === 'string' ? value.trim() : '';
    const short = t.length > 64 ? `${t.slice(0, 62).trimEnd()}…` : t;
    return { answer: t ? `“${short}”` : 'Left unsaid', effect: textEffect(q, t), empty: !t };
  }
  const opt = q.options.find((o) => o.id === value);
  return opt ? { answer: opt.label, effect: opt.effect, empty: false } : { answer: '—', effect: '', empty: true };
}

export function portrait(a: Answers): PortraitRow[] {
  return QUESTIONS.map((q, index) => {
    const d = describe(q, a[q.id]);
    return { index, q, layer: q.layer.replace('Your words · ', 'Words · '), ...d };
  });
}

export const TRACK_META = { key: KEY_LABEL, bpm: BPM };
