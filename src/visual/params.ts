/**
 * Answers → how the visual field looks. Kept separate from the audio mapping
 * so the two can be tuned independently; both read the same answers.
 */
import type { Answers } from '../state/store';

export type RGB = [number, number, number];

export interface VisualParams {
  /** Light centre, as a fraction of the viewport (may sit just off-screen). */
  lightX: number;
  lightY: number;
  tint: RGB;
  intensity: number;
  /** Spatial frequency of the drape along each thread. */
  fold: number;
  /** Sway speed. */
  sway: number;
  /** Thread density multiplier. */
  density: number;
  width: number;
  alpha: number;
  dashed: boolean;
  /** 0–1: film flicker in the threads (from "edge"). */
  jitter: number;
  /** Grain overlay opacity. */
  grain: number;
}

export const DEFAULT_VISUAL: VisualParams = {
  lightX: 0.78,
  lightY: 0.2,
  tint: [236, 229, 216],
  intensity: 0.8,
  fold: 0.006,
  sway: 0.32,
  density: 1,
  width: 0.8,
  alpha: 0.55,
  dashed: false,
  jitter: 0,
  grain: 0.055,
};

const PLACE: Record<string, Partial<VisualParams>> = {
  city: { fold: 0.011, density: 0.85 },
  coast: { fold: 0.0035, density: 1.15 },
  room: { fold: 0.007, density: 0.62 },
  road: { fold: 0.0026, density: 1 },
};

const MATERIAL: Record<string, Partial<VisualParams>> = {
  metal: { width: 0.7, alpha: 0.78 },
  leather: { width: 1.5, alpha: 0.46 },
  sheer: { width: 0.5, alpha: 0.42 },
  stone: { width: 1.1, alpha: 0.52, dashed: true },
  lacquer: { width: 0.9, alpha: 0.7 },
};

const HOUR: Record<string, { x: number; y: number; tint: RGB; intensity: number }> = {
  dawn: { x: 0.16, y: 0.86, tint: [242, 190, 168], intensity: 0.85 },
  morning: { x: 0.3, y: 0.16, tint: [232, 238, 242], intensity: 0.9 },
  noon: { x: 0.52, y: -0.06, tint: [255, 252, 244], intensity: 1 },
  golden: { x: 0.86, y: 0.72, tint: [246, 178, 106], intensity: 0.95 },
  night: { x: 0.74, y: 0.14, tint: [150, 166, 222], intensity: 0.72 },
  late: { x: 0.5, y: 1.08, tint: [196, 202, 230], intensity: 0.55 },
};

/** Light versions of the palette, so even "Midnight ink" still glows. */
const COLOR: Record<string, RGB> = {
  oxblood: [214, 92, 96],
  bone: [236, 229, 216],
  ink: [122, 142, 232],
  moss: [154, 184, 122],
  marigold: [242, 172, 72],
  concrete: [172, 178, 180],
};

const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function deriveVisual(a: Answers): VisualParams {
  const v: VisualParams = { ...DEFAULT_VISUAL };
  const s = (k: keyof Answers): string => (typeof a[k] === 'string' ? (a[k] as string) : '');
  Object.assign(v, PLACE[s('place')] ?? {});
  if (s('material') === 'sheer') v.density *= 1.3;
  Object.assign(v, MATERIAL[s('material')] ?? {});
  if (typeof a.pace === 'number') v.sway = 0.18 + (a.pace / 100) * 1.1;
  const hour = HOUR[s('hour')];
  if (hour) {
    v.lightX = hour.x;
    v.lightY = hour.y;
    v.tint = hour.tint;
    v.intensity = hour.intensity;
  }
  const color = COLOR[s('color')];
  if (color) v.tint = mix(v.tint, color, 0.6);
  if (typeof a.edge === 'number') {
    v.jitter = a.edge / 100;
    v.grain = 0.04 + (a.edge / 100) * 0.11;
  }
  switch (s('direction')) {
    case 'unstoppable':
      v.sway *= 1.3;
      v.intensity = Math.min(1, v.intensity + 0.1);
      break;
    case 'weightless':
      v.alpha *= 0.8;
      v.fold *= 0.7;
      break;
    case 'intimate':
      v.intensity *= 0.85;
      break;
    case 'unfiltered':
      v.intensity = 1;
      break;
  }
  return v;
}
