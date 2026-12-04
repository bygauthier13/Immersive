/**
 * Keystrokes → notes. Deterministic: the same character always plays the
 * same pitch, and every pitch comes from LADDER (theory.ts).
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
