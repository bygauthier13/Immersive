/**
 * The single musical system everything is written inside.
 * Fixed tempo, fixed key (F minor), fixed note palette. Answers choose
 * *within* this system; nothing a visitor does can pick an arbitrary pitch.
 */

export const BPM = 124;
export const STEPS_PER_BAR = 16;
/** One sixteenth note, in seconds. */
export const STEP = 60 / BPM / 4;
export const BAR = STEP * STEPS_PER_BAR;
export const KEY_LABEL = 'F minor';

export const mtof = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (midi: number): string => NAMES[((midi % 12) + 12) % 12];

/**
 * Melodic ladder used by typing, the text-derived lines and anything else
 * that turns non-musical input into pitch: F minor pentatonic plus the 9th (G).
 * Every rung is diatonic, and sits as a chord tone or a soft extension
 * (9th/11th/13th) over every chord in PROGRESSIONS below.
 *        F4  G4  A♭4 B♭4 C5  E♭5 F5  G5  A♭5 C6
 */
export const LADDER = [65, 67, 68, 70, 72, 75, 77, 79, 80, 84] as const;

export interface Chord {
  name: string;
  /** Bass root, kept inside F1–E2 so the sub never drops below ~43 Hz. */
  root: number;
  /** Rootless voicing (the bass supplies the root), around A♭3–C5. */
  voicing: number[];
}

/** All chords are diatonic to F natural minor (F G A♭ B♭ C D♭ E♭). */
export const CHORDS: Record<string, Chord> = {
  Fm9: { name: 'Fm9', root: 29, voicing: [56, 60, 63, 67] },
  Fm11: { name: 'Fm11', root: 29, voicing: [58, 63, 68, 72] },
  Dbmaj9: { name: 'D♭maj9', root: 37, voicing: [56, 60, 63, 65] },
  Ebadd9: { name: 'E♭add9', root: 39, voicing: [58, 63, 65, 67] },
  Cm11: { name: 'Cm11', root: 36, voicing: [55, 58, 63, 65] },
  Bbm9: { name: 'B♭m9', root: 34, voicing: [56, 61, 65, 72] },
  Abmaj9: { name: 'A♭maj9', root: 32, voicing: [60, 63, 67, 70] },
};

/** Four-bar progressions, one per palette colour (question 9). */
export const PROGRESSIONS: Record<string, Chord[]> = {
  neutral: [CHORDS.Fm9, CHORDS.Fm9, CHORDS.Fm9, CHORDS.Fm9],
  oxblood: [CHORDS.Fm9, CHORDS.Dbmaj9, CHORDS.Bbm9, CHORDS.Cm11],
  bone: [CHORDS.Fm9, CHORDS.Fm9, CHORDS.Ebadd9, CHORDS.Ebadd9],
  ink: [CHORDS.Fm11, CHORDS.Fm11, CHORDS.Fm11, CHORDS.Fm11],
  moss: [CHORDS.Fm9, CHORDS.Fm9, CHORDS.Bbm9, CHORDS.Bbm9],
  marigold: [CHORDS.Abmaj9, CHORDS.Ebadd9, CHORDS.Fm9, CHORDS.Dbmaj9],
  concrete: [CHORDS.Fm9, CHORDS.Fm9, CHORDS.Cm11, CHORDS.Cm11],
};

/** FNV-1a: small, stable string hash for reproducible "fingerprints". */
export function hash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic PRNG (mulberry32). Same seed → same track. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
