/**
 * Answers → how the scene looks. The scene is one continuous piece of
 * fabric under one light; every answer changes something physical about it
 * (the material, its colour, the light, the way it moves). Kept separate
 * from the audio mapping so the two can be tuned independently.
 */
import type { Answers } from '../state/store';

/** Colour as 0–1 floats. */
export type RGB = [number, number, number];

export interface SceneParams {
  /** Fabric colour. */
  tint: RGB;
  /** Light colour. */
  light: RGB;
  /** Light position inside the scene's open area (0–1 each way, y down). */
  lx: number;
  ly: number;
  /** Light height: low rakes across the folds, high washes softly. */
  lz: number;
  /** Specular strength and tightness (satin, metal, lacquer…). */
  sheen: number;
  gloss: number;
  /** Folds across the width of the screen. */
  fold: number;
  /** 0 soft drape … 1 crisp pleats. */
  sharp: number;
  /** Drift speed. */
  speed: number;
  /** Light passing through the cloth. */
  sheer: number;
  /** Grain over the scene (never over text). */
  grain: number;
}

const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16) / 255,
  parseInt(h.slice(3, 5), 16) / 255,
  parseInt(h.slice(5, 7), 16) / 255,
];

export const DEFAULT_SCENE: SceneParams = {
  tint: hex('#6b5446'),
  light: hex('#f3e6d2'),
  lx: 0.7,
  ly: 0.3,
  lz: 0.75,
  sheen: 0.55,
  gloss: 34,
  fold: 4.2,
  sharp: 0.15,
  speed: 0.16,
  sheer: 0.08,
  grain: 0.05,
};

/** Where the mind goes: the composition of the light. */
const PLACE: Record<string, Partial<SceneParams> & { warm?: RGB }> = {
  city: { lx: 0.78, ly: 0.2, lz: 0.6, fold: 5.2, warm: hex('#ffb877') },
  coast: { lx: 0.55, ly: 0.12, lz: 1.15, fold: 3.2, warm: hex('#dfe9f2') },
  room: { lx: 0.88, ly: 0.58, lz: 0.42, fold: 4.4, warm: hex('#ffc48a') },
  road: { lx: 0.72, ly: 0.74, lz: 0.32, fold: 3.6, warm: hex('#ff9e6b') },
};

/** What it's made of. */
const MATERIAL: Record<string, Partial<SceneParams>> = {
  metal: { sheen: 1.15, gloss: 90, sharp: 0.45, sheer: 0 },
  leather: { sheen: 0.3, gloss: 12, sharp: 0.25, sheer: 0 },
  sheer: { sheen: 0.4, gloss: 26, sharp: 0.05, sheer: 0.5, fold: 5.6 },
  stone: { sheen: 0.1, gloss: 6, sharp: 0.55, sheer: 0, fold: 3 },
  lacquer: { sheen: 1.35, gloss: 150, sharp: 0.2, sheer: 0 },
};

/** Material nudges the cloth's colour before the palette answer decides it. */
const MATERIAL_TINT: Record<string, RGB> = {
  metal: hex('#8c9096'),
  leather: hex('#7a4a33'),
  sheer: hex('#c9c0b4'),
  stone: hex('#7d7870'),
  lacquer: hex('#6e1418'),
};

const HOUR: Record<string, { light: RGB; dy: number; lz: number }> = {
  dawn: { light: hex('#ffc6b0'), dy: 0.18, lz: 0.5 },
  morning: { light: hex('#eef3f6'), dy: -0.08, lz: 0.95 },
  noon: { light: hex('#fffdf6'), dy: -0.16, lz: 1.3 },
  golden: { light: hex('#ffb066'), dy: 0.12, lz: 0.4 },
  night: { light: hex('#9fb1ea'), dy: -0.04, lz: 0.7 },
  late: { light: hex('#8b93c4'), dy: 0.22, lz: 0.5 },
};

const COLOR: Record<string, RGB> = {
  oxblood: hex('#6a1d22'),
  bone: hex('#cfc5b2'),
  ink: hex('#1f2a52'),
  moss: hex('#4d5e3a'),
  marigold: hex('#c9841f'),
  concrete: hex('#7b7e7b'),
};

const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function deriveScene(a: Answers): SceneParams {
  const v: SceneParams = { ...DEFAULT_SCENE };
  const s = (k: keyof Answers): string => (typeof a[k] === 'string' ? (a[k] as string) : '');

  const place = PLACE[s('place')];
  if (place) {
    const { warm, ...rest } = place;
    Object.assign(v, rest);
    if (warm) v.light = mix(v.light, warm, 0.45);
  }
  const material = MATERIAL[s('material')];
  if (material) Object.assign(v, material);
  const mt = MATERIAL_TINT[s('material')];
  if (mt) v.tint = mix(v.tint, mt, 0.7);

  if (typeof a.pace === 'number') v.speed = 0.07 + (a.pace / 100) * 0.32;

  const hour = HOUR[s('hour')];
  if (hour) {
    v.light = mix(v.light, hour.light, 0.75);
    v.ly = Math.min(0.95, Math.max(0.05, v.ly + hour.dy));
    v.lz = (v.lz + hour.lz) / 2;
  }
  const color = COLOR[s('color')];
  if (color) v.tint = mix(v.tint, color, 0.78);

  if (typeof a.edge === 'number') {
    const e = a.edge / 100;
    v.sharp = Math.min(1, v.sharp + e * 0.5);
    v.grain = 0.035 + e * 0.06;
  }

  switch (s('detail')) {
    case 'restraint':
      v.speed *= 0.7;
      v.sheen *= 0.85;
      break;
    case 'motion':
      v.speed *= 1.25;
      break;
    case 'craft':
      v.fold *= 1.12;
      break;
  }

  switch (s('direction')) {
    case 'magnetic':
      v.light = mix(v.light, hex('#ffcf9e'), 0.25);
      break;
    case 'weightless':
      v.sheer = Math.max(v.sheer, 0.35);
      v.lz *= 1.2;
      v.sharp *= 0.6;
      break;
    case 'unfiltered':
      v.sheen *= 1.2;
      v.sharp = Math.min(1, v.sharp + 0.15);
      break;
    case 'intimate':
      v.lz *= 0.75;
      v.speed *= 0.8;
      break;
    case 'unstoppable':
      v.speed *= 1.3;
      v.fold *= 0.9;
      break;
  }
  return v;
}
