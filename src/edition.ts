/**
 * Which edition this build is, from Vite's mode, fixed at build time so a
 * bundle holds only its own edition (and, for BASS 130, only its own house):
 *
 *   npm run dev / build                  IMMERSIVE (French, Elsewhere demo)
 *   npm run dev:v1 / build:v1            StickySound   (--mode stickysound)
 *   npm run dev:bass / build:bass        BASS 130, neutral demo (--mode bass)
 *   npm run build:bass:puma              BASS 130 for PUMA      (--mode bass-puma)
 *   npm run build:bass:champion          BASS 130 for Champion  (--mode bass-champion)
 *   npm run build:bass:offwhite          BASS 130 for Off-White (--mode bass-offwhite)
 *
 * Keep the comparisons on import.meta.env.MODE written out: Vite turns MODE
 * into a constant, and the branches not taken are dropped from the bundle.
 */
import { BASS_SFX } from './editions/bass130-sfx';
import { HOUSE_CHAMPION, HOUSE_NEUTRAL, HOUSE_OFFWHITE, HOUSE_PUMA, bass130 } from './editions/bass130';
import { IMMERSIVE } from './editions/immersive';
import { STICKYSOUND } from './editions/stickysound';
import type { Edition } from './editions/types';

export const EDITION: Edition =
  import.meta.env.MODE === 'stickysound'
    ? STICKYSOUND
    : import.meta.env.MODE === 'bass'
      ? bass130(HOUSE_NEUTRAL, BASS_SFX)
      : import.meta.env.MODE === 'bass-puma'
        ? bass130(HOUSE_PUMA, BASS_SFX)
        : import.meta.env.MODE === 'bass-champion'
          ? bass130(HOUSE_CHAMPION, BASS_SFX)
          : import.meta.env.MODE === 'bass-offwhite'
            ? bass130(HOUSE_OFFWHITE, BASS_SFX)
            : IMMERSIVE;
