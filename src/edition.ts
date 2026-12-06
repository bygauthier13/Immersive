/**
 * Which edition this build is. `npm run dev` / `npm run build` make
 * IMMERSIVE; `npm run dev:v1` / `npm run build:v1` make StickySound
 * (Vite mode "stickysound"). The mode is fixed at build time, so the other
 * edition's content is left out of the bundle.
 */
import { IMMERSIVE } from './editions/immersive';
import { STICKYSOUND } from './editions/stickysound';
import type { Edition } from './editions/types';

export const EDITION: Edition = import.meta.env.MODE === 'stickysound' ? STICKYSOUND : IMMERSIVE;
