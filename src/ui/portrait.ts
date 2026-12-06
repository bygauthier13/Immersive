/**
 * The track's name, drawn from the answers (each edition has its own
 * words), and a plain list of what was answered. The music is the same for
 * everyone; the name is yours.
 */
import { QUESTIONS, rangeBand, type Question } from '../data/questions';
import type { Answers, AnswerValue } from '../state/store';
import { BRAND } from '../brand';
import { EDITION } from '../edition';
import { hash } from '../music/theory';

export interface TrackName {
  title: string;
  catalog: string;
}

export function trackName(a: Answers): TrackName {
  const seed = hash(JSON.stringify(QUESTIONS.map((q) => a[q.id] ?? null)));
  return {
    title: EDITION.title(a, seed),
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
    return { text: t ? EDITION.copy.quote(short) : EDITION.copy.leftUnsaid, empty: !t };
  }
  const opt = q.options.find((o) => o.id === value);
  return opt ? { text: opt.label, empty: false } : { text: '—', empty: true };
}
