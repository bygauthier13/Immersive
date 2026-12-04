/**
 * The note palette for interface sounds. The track is in F minor, so every
 * note a gesture can play comes from the ladder below.
 */

export const KEY_LABEL = 'F minor';

export const mtof = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = (midi: number): string => NAMES[((midi % 12) + 12) % 12];

/**
 * Melodic ladder for typing and sliders: F minor pentatonic plus the 9th (G).
 * Every rung is diatonic to F minor.
 *        F4  G4  A♭4 B♭4 C5  E♭5 F5  G5  A♭5 C6
 */
export const LADDER = [65, 67, 68, 70, 72, 75, 77, 79, 80, 84] as const;

/** FNV-1a: small, stable string hash for reproducible track names. */
export function hash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
