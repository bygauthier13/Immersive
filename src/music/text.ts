/**
 * Words → notes. Deterministic: the same text always produces the same
 * pitches and rhythms, and every pitch comes from LADDER (theory.ts).
 */
import { LADDER } from './theory';

/**
 * English letters in rough frequency order. The most common letters land on
 * the most stable rungs (F, C, A♭), the rarest on colour tones, so ordinary
 * typing gravitates toward home rather than wandering.
 */
const FREQUENCY_ORDER = 'etaoinshrdlcumwfgypbvkjxqz';
/** Ladder indices in order of stability: F5 C5 A♭4 F4 E♭5 B♭4 G5 A♭5 G4 C6. */
const STABILITY = [6, 4, 2, 0, 5, 3, 7, 8, 1, 9];

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'y']);

/** Strip diacritics so "é" behaves like "e" (still reproducible). */
function base(ch: string): string {
  return ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Ladder index (0–9) for a character, or null if it isn't a note. */
export function ladderIndex(ch: string): number | null {
  const b = base(ch);
  const pos = FREQUENCY_ORDER.indexOf(b);
  if (b.length === 1 && pos >= 0) return STABILITY[pos % STABILITY.length];
  if (/^[0-9]$/.test(b)) return Number(b);
  // Any other script: letters still map, by code point, onto the same ladder.
  if (/\p{L}/u.test(ch)) return (ch.codePointAt(0) ?? 0) % LADDER.length;
  return null;
}

export type TypingTimbre = 'pluck' | 'bell' | 'tick' | 'low';

export interface TypingNote {
  midi: number;
  timbre: TypingTimbre;
  velocity: number;
}

/**
 * One keystroke → at most one quiet note.
 * Vowels ring (bell), consonants are muted plucks, digits tick, a full stop
 * settles on the low root, a question mark hangs on the open 9th.
 * Spaces, symbols and control keys are silent by design.
 */
export function typingNote(ch: string): TypingNote | null {
  if (ch === '.' || ch === '\n') return { midi: 53, timbre: 'low', velocity: 0.8 }; // F3
  if (ch === '?') return { midi: 67, timbre: 'bell', velocity: 0.7 }; // G4, unresolved
  if (ch === '!') return { midi: 84, timbre: 'bell', velocity: 0.85 }; // C6
  if (ch === ',') return { midi: 60, timbre: 'low', velocity: 0.45 }; // C4
  const idx = ladderIndex(ch);
  if (idx === null) return null;
  const b = base(ch);
  if (/^[0-9]$/.test(b)) return { midi: LADDER[idx], timbre: 'tick', velocity: 0.6 };
  const upper = ch !== ch.toLowerCase();
  const midi = LADDER[idx] + (upper && LADDER[idx] < 77 ? 12 : 0);
  return { midi, timbre: VOWELS.has(b) ? 'bell' : 'pluck', velocity: upper ? 0.95 : 0.75 };
}

export function words(text: string): string[] {
  return (text.match(/[\p{L}\p{N}'’]+/gu) ?? []).slice(0, 40);
}

export interface LineNote {
  /** Position on a 32-step (two-bar) grid. */
  step: number;
  /** Length in sixteenth steps. */
  len: number;
  midi: number;
  vel: number;
}

/**
 * Counter-melody (question 7): one note per word, on the word's first letter.
 * The *rhythm* is the shape of the sentence — each word occupies as many
 * steps as it has letters, plus one for the space after it.
 */
export function counterLine(text: string): LineNote[] {
  const ws = words(text);
  if (!ws.length) return [];
  const total = ws.reduce((n, w) => n + w.length + 1, 0);
  const scale = Math.min(1, 30 / total);
  const out: LineNote[] = [];
  let cursor = 0;
  for (const w of ws) {
    // Quantise to eighth notes so the line sits in the groove.
    const step = Math.round((cursor * scale) / 2) * 2;
    cursor += w.length + 1;
    const idx = ladderIndex(w[0]);
    if (idx === null || step > 30) continue;
    if (out.length && out[out.length - 1].step === step) continue;
    out.push({ step, len: 2, midi: LADDER[idx] - 12, vel: 0.9 });
    if (out.length >= 12) break;
  }
  for (let i = 0; i < out.length; i++) {
    const next = i + 1 < out.length ? out[i + 1].step : 32;
    out[i].len = Math.max(1, Math.min(6, next - out[i].step));
  }
  return out;
}

/**
 * Hidden line (question 14): one high, quiet note per word, spaced on a
 * dotted-quarter lattice so it drifts against the four-on-the-floor.
 * Pitch comes from the whole word, not just its first letter.
 */
export function hiddenLine(text: string): LineNote[] {
  const ws = words(text).slice(0, 8);
  return ws.map((w, i) => {
    let sum = 0;
    for (const ch of w) sum += ladderIndex(ch) ?? 0;
    return { step: (i * 6 + 2) % 32, len: 6, midi: LADDER[sum % LADDER.length] + 12, vel: 0.8 };
  });
}

/**
 * Hat accents (question 12): walk the sixteen-step bar by each word's length
 * and accent wherever a word lands.
 */
export function accentMask(text: string): boolean[] {
  const mask = new Array<boolean>(16).fill(false);
  let p = 0;
  for (const w of words(text).slice(0, 12)) {
    p = (p + w.length) % 16;
    mask[p] = true;
  }
  return mask;
}
