/**
 * BASS 130's interface sounds: four one-shot samples that replace the synth
 * notes on hover, choice, slider and typing (see src/music/sfx.ts).
 *
 * Pitches were measured, not taken from the file names (the e-piano sits a
 * quarter-tone above E4). Each file was trimmed, faded and matched to the
 * same loudness offline (-22.7 LUFS momentary peak), mono, 44.1 kHz.
 */
import type { Edition } from './types';
import bleep from '../assets/sfx/bleep.wav?url';
import ePiano from '../assets/sfx/e-piano.wav?url';
import sinePluck from '../assets/sfx/sine-pluck.wav?url';
import tapeKeys from '../assets/sfx/tape-keys.wav?url';

export const BASS_SFX: NonNullable<Edition['sfxSamples']> = [
  { url: bleep, root: 72.05 }, // synth pluck bleep, C5
  { url: tapeKeys, root: 63.97 }, // tape keys piano, E4
  { url: sinePluck, root: 60 }, // sine pluck, C4
  { url: ePiano, root: 64.52 }, // electric piano, E4 a quarter-tone sharp
];
