/**
 * Answers → Arrangement.
 *
 * A pure function: the whole arrangement is recomputed from scratch on every
 * change, so re-answering a question swaps a value rather than stacking a
 * layer. Each question owns one dimension of the track; `layers` records
 * which dimensions have been decided (and are therefore audible).
 */
import type { Answers } from '../state/store';
import type { QuestionId } from '../data/questions';
import { PROGRESSIONS, type Chord, hash, rng, clamp, mtof } from './theory';
import { accentMask, counterLine, hiddenLine, type LineNote } from './text';

export interface KickSpec {
  f0: number;
  f1: number;
  pitchTime: number;
  decay: number;
  click: number;
  drive: number;
  /** Adds a ghost kick before the bar line every other bar. */
  ghost: boolean;
}

export type Bed = 'none' | 'city' | 'coast' | 'room' | 'road';
export interface RoomSpec {
  id: string;
  seconds: number;
  tone: number;
  wet: number;
  delayFeedback: number;
  delayWet: number;
  bed: Bed;
}

export type TopPerc = 'shaker' | 'air' | 'ride' | 'rim' | 'vox';
export type BassKind = 'fm' | 'leather' | 'soft' | 'square' | 'reso';
export interface BassSpec {
  kind: BassKind;
  cutoff: number;
  peak: number;
  q: number;
  decay: number;
  drive: number;
  detune: number;
}
export interface BassNote {
  step: number;
  len: number;
  /** Semitones from the chord root. Only 0, ±12, 7 and -5 — always diatonic. */
  offset: number;
  vel: number;
}
export type MotifTimbre = 'felt' | 'vox' | 'bell' | 'saw' | 'fifths';
export type Detail = 'none' | 'restraint' | 'craft' | 'surprise' | 'motion' | 'memory';
export type Direction = 'none' | 'magnetic' | 'weightless' | 'unfiltered' | 'intimate' | 'unstoppable';

export interface Arrangement {
  seed: number;
  layers: Record<QuestionId, boolean>;
  kick: KickSpec;
  room: RoomSpec;
  top: TopPerc | null;
  /** 0–1, from question 4. */
  pace: number;
  /** Fraction of a sixteenth that odd steps are delayed. */
  swing: number;
  bass: BassSpec;
  bassPattern: BassNote[];
  motif: LineNote[];
  motifTimbre: MotifTimbre;
  counter: LineNote[];
  hidden: LineNote[];
  accents: boolean[] | null;
  /** Master tone ceiling, Hz (question 8). */
  brightness: number;
  subLevel: number;
  progression: Chord[];
  chordRhythm: Array<[number, number]>;
  /** 0–1, from question 10. */
  edge: number;
  detail: Detail;
  direction: Direction;
}

const KICKS: Record<string, KickSpec> = {
  quiet: { f0: 150, f1: mtof(29), pitchTime: 0.07, decay: 0.42, click: 0.12, drive: 1.3, ghost: false },
  impossible: { f0: 205, f1: mtof(29), pitchTime: 0.12, decay: 0.58, click: 0.18, drive: 1.6, ghost: false },
  clean: { f0: 170, f1: mtof(29), pitchTime: 0.045, decay: 0.27, click: 0.32, drive: 1.15, ghost: false },
  eyes: { f0: 235, f1: mtof(29), pitchTime: 0.06, decay: 0.38, click: 0.5, drive: 2.3, ghost: false },
  rules: { f0: 185, f1: mtof(29), pitchTime: 0.075, decay: 0.4, click: 0.28, drive: 1.6, ghost: true },
};

const ROOMS: Record<string, RoomSpec> = {
  none: { id: 'none', seconds: 1.8, tone: 5000, wet: 0.2, delayFeedback: 0.25, delayWet: 0.1, bed: 'none' },
  city: { id: 'city', seconds: 1.5, tone: 6500, wet: 0.2, delayFeedback: 0.28, delayWet: 0.11, bed: 'city' },
  coast: { id: 'coast', seconds: 3.4, tone: 8000, wet: 0.28, delayFeedback: 0.3, delayWet: 0.11, bed: 'coast' },
  room: { id: 'room', seconds: 0.8, tone: 2800, wet: 0.15, delayFeedback: 0.18, delayWet: 0.06, bed: 'room' },
  road: { id: 'road', seconds: 2.4, tone: 5000, wet: 0.22, delayFeedback: 0.45, delayWet: 0.2, bed: 'road' },
};

const BASSES: Record<string, BassSpec> = {
  metal: { kind: 'fm', cutoff: 520, peak: 4200, q: 3, decay: 0.16, drive: 0.35, detune: 0 },
  leather: { kind: 'leather', cutoff: 340, peak: 2300, q: 4, decay: 0.18, drive: 0.55, detune: 9 },
  sheer: { kind: 'soft', cutoff: 380, peak: 1200, q: 0.8, decay: 0.22, drive: 0.1, detune: 4 },
  stone: { kind: 'square', cutoff: 300, peak: 900, q: 1.5, decay: 0.3, drive: 0.3, detune: 0 },
  lacquer: { kind: 'reso', cutoff: 260, peak: 2600, q: 11, decay: 0.2, drive: 0.3, detune: 6 },
};

/** Two-bar motifs (32 steps). Pitches are all in F minor. */
const MOTIFS: Record<string, Array<[number, number, number]>> = {
  // Rises, then lands on the 9th: unresolved.
  curiosity: [[2, 2, 72], [5, 1, 75], [7, 3, 77], [12, 3, 79], [18, 2, 75], [21, 1, 77], [23, 3, 79], [28, 4, 82]],
  // Steps down to the root.
  calm: [[2, 3, 75], [6, 2, 72], [10, 2, 70], [14, 4, 68], [18, 3, 72], [22, 2, 70], [26, 6, 65]],
  // Insists on F, then leaps.
  heat: [[2, 1, 77], [3, 1, 77], [6, 1, 77], [7, 2, 80], [10, 1, 77], [11, 1, 77], [14, 2, 84], [18, 1, 77], [19, 1, 77], [22, 1, 77], [23, 2, 80], [26, 1, 77], [28, 4, 72]],
  // Ends hanging on the open 9th.
  question: [[2, 2, 68], [5, 2, 72], [8, 3, 70], [14, 2, 72], [18, 2, 68], [21, 2, 72], [24, 6, 67]],
  // Two notes, lots of air.
  nothing: [[3, 8, 72], [19, 12, 65]],
};

const BASS_PATTERNS: Record<string, Array<[number, number, number, number]>> = {
  default: [[2, 2, 0, 1], [6, 2, 0, 0.9], [10, 2, 0, 1], [14, 2, 0, 0.9]],
  loose: [[2, 2, 0, 1], [5, 1, 12, 0.7], [7, 1, 0, 0.8], [10, 2, 0, 1], [13, 1, 7, 0.75], [14, 2, 0, 0.9]],
  precise: [[2, 2, 0, 1], [6, 2, 0, 1], [10, 2, 0, 1], [14, 1, 0, 1], [15, 1, 12, 0.7]],
  dark: [[2, 6, 0, 1], [10, 3, 0, 0.85], [13, 3, -5, 0.8]],
  bright: [[2, 1, 12, 0.9], [3, 1, 0, 1], [7, 1, 12, 0.8], [10, 1, 0, 1], [11, 1, 7, 0.8]],
};

const HOUR: Record<string, { brightness: number; sub: number }> = {
  dawn: { brightness: 5200, sub: 1 },
  morning: { brightness: 9000, sub: 1 },
  noon: { brightness: 14000, sub: 0.95 },
  golden: { brightness: 6800, sub: 1.05 },
  night: { brightness: 4300, sub: 1.12 },
  late: { brightness: 3100, sub: 1.25 },
};

const TOP: Record<string, TopPerc> = { texture: 'shaker', scent: 'air', light: 'ride', sound: 'rim', person: 'vox' };

const TIMBRE: Record<string, MotifTimbre> = {
  magnetic: 'vox',
  weightless: 'bell',
  unfiltered: 'saw',
  intimate: 'felt',
  unstoppable: 'fifths',
};

const str = (v: unknown): string | null => (typeof v === 'string' && v.length ? v : null);
const num = (v: unknown, fallback: number): number => (typeof v === 'number' ? v : fallback);

/** "Let it find me": a bassline seeded by every other answer. */
function foundPattern(seed: number): BassNote[] {
  const r = rng(seed);
  const candidates = [2, 3, 6, 7, 10, 11, 13, 14, 15];
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const steps = candidates.slice(0, 5).sort((a, b) => a - b);
  if (!steps.includes(2) && !steps.includes(10)) steps[0] = 2;
  steps.sort((a, b) => a - b);
  const offsets = [0, 0, 0, 12, 7, -5];
  return steps.map((step, i) => {
    const room = (steps[i + 1] ?? 16) - step;
    return {
      step,
      len: Math.max(1, Math.min(room, r() > 0.5 ? 2 : 1)),
      offset: i === 0 ? 0 : offsets[Math.floor(r() * offsets.length)],
      vel: 0.75 + r() * 0.25,
    };
  });
}

export function deriveArrangement(a: Answers): Arrangement {
  const has = (id: QuestionId): boolean => a[id] !== undefined && a[id] !== '';
  const layers = {} as Record<QuestionId, boolean>;
  for (const id of [
    'entrance', 'place', 'notice', 'pace', 'material', 'impression', 'returning', 'hour',
    'color', 'edge', 'detail', 'dressed', 'rhythm', 'keep', 'direction',
  ] as QuestionId[]) {
    layers[id] = has(id);
  }

  // Seed: the whole answer set, so "let it find me" reflects everything else.
  const seedSource = JSON.stringify({ ...a, rhythm: undefined });
  const seed = hash(seedSource);

  const pace = clamp(num(a.pace, 50) / 100);
  const edge = clamp(num(a.edge, 35) / 100);
  const detail = (str(a.detail) ?? 'none') as Detail;
  const direction = (str(a.direction) ?? 'none') as Direction;

  const room = { ...ROOMS[str(a.place) ?? 'none'] };
  if (detail === 'memory') {
    room.delayFeedback = Math.min(0.6, room.delayFeedback + 0.18);
    room.delayWet += 0.08;
  }

  const bass = { ...BASSES[str(a.material) ?? 'leather'] };
  bass.drive = clamp(bass.drive + edge * 0.45);

  const rhythmId = str(a.rhythm);
  let bassPattern: BassNote[] =
    rhythmId === 'find'
      ? foundPattern(seed)
      : (BASS_PATTERNS[rhythmId ?? 'default'] ?? BASS_PATTERNS.default).map(([step, len, offset, vel]) => ({ step, len, offset, vel }));
  // Pace thins or fills the bassline without changing its identity.
  if (pace < 0.3) bassPattern = bassPattern.filter((n) => n.vel >= 0.85 || n.len > 1);
  if (pace > 0.72 && !bassPattern.some((n) => n.step === 15) && rhythmId !== 'dark') {
    bassPattern = [...bassPattern.filter((n) => n.step + n.len <= 15), { step: 15, len: 1, offset: 12, vel: 0.65 }];
  }

  const motif = (MOTIFS[str(a.impression) ?? 'calm'] ?? MOTIFS.calm).map(([step, len, midi]) => ({ step, len, midi, vel: 0.9 }));

  const hour = HOUR[str(a.hour) ?? ''] ?? { brightness: 6000, sub: 1 };

  let chordRhythm: Array<[number, number]>;
  if (detail === 'restraint' || pace < 0.35) chordRhythm = [[3, 2], [10, 2]];
  else if (detail === 'craft' || pace < 0.7) chordRhythm = [[2, 1], [5, 1], [10, 1], [13, 2]];
  else chordRhythm = [[2, 2], [6, 2], [10, 2], [14, 2]];

  return {
    seed,
    layers,
    kick: KICKS[str(a.entrance) ?? 'quiet'] ?? KICKS.quiet,
    room,
    top: TOP[str(a.notice) ?? ''] ?? null,
    pace,
    swing: 0.17 * (1 - pace) + (rhythmId === 'loose' ? 0.05 : 0),
    bass,
    bassPattern,
    motif,
    motifTimbre: TIMBRE[direction] ?? 'felt',
    counter: counterLine(str(a.returning) ?? ''),
    hidden: hiddenLine(str(a.keep) ?? ''),
    accents: str(a.dressed) ? accentMask(a.dressed as string) : null,
    brightness: hour.brightness,
    subLevel: hour.sub * (direction === 'magnetic' ? 1.15 : 1),
    progression: PROGRESSIONS[str(a.color) ?? 'neutral'] ?? PROGRESSIONS.neutral,
    chordRhythm,
    edge,
    detail,
    direction,
  };
}
