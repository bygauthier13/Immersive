/**
 * The track's name, drawn from the answers, and a plain list of what was
 * answered. The music is the same for everyone; the name is yours.
 */
import { QUESTIONS, rangeBand, type Question } from '../data/questions';
import type { Answers, AnswerValue } from '../state/store';
import { BRAND } from '../brand';
import { hash } from '../music/theory';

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

export interface TrackName {
  title: string;
  catalog: string;
}

const str = (v: AnswerValue | undefined, fallback: string): string => (typeof v === 'string' && v ? v : fallback);

export function trackName(a: Answers): TrackName {
  const seed = hash(JSON.stringify(QUESTIONS.map((q) => a[q.id] ?? null)));
  const place = PLACE[str(a.place, 'city')] ?? PLACE.city;
  const p = place[seed % place.length];
  const color = COLOR[str(a.color, 'bone')];
  const material = MATERIAL[str(a.material, 'leather')];
  const hourAt = HOUR_AT[str(a.hour, 'night')];
  const hourAdj = HOUR_ADJ[str(a.hour, 'night')];
  const templates = [`${color} at ${hourAt}`, `${p} in ${material}`, `${hourAdj} ${material}`, `${p}, ${color}`];
  return {
    title: templates[(seed >>> 3) % templates.length],
    catalog: `${BRAND.catalogPrefix}–${String((seed % 9000) + 1000)}`,
  };
}

/** An answer in words, as it would be read back. */
export function answerText(q: Question, value: AnswerValue | undefined): { text: string; empty: boolean } {
  if (q.kind === 'range') {
    const v = typeof value === 'number' ? value : 50;
    return { text: q.words[rangeBand(v)], empty: false };
  }
  if (q.kind === 'text') {
    const t = typeof value === 'string' ? value.trim() : '';
    const short = t.length > 64 ? `${t.slice(0, 62).trimEnd()}…` : t;
    return { text: t ? `“${short}”` : 'Left unsaid', empty: !t };
  }
  const opt = q.options.find((o) => o.id === value);
  return opt ? { text: opt.label, empty: false } : { text: '—', empty: true };
}
