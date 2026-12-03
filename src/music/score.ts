/**
 * The score: decides what sounds on each sixteenth.
 *
 * Two modes share one function:
 *  - loop:  the questionnaire. A four-bar phrase that repeats; a layer is
 *           heard only once its question has been answered.
 *  - piece: the reveal. A 28-bar arrangement (lift → drop → break → lift →
 *           drop → outro) built from the same arrangement.
 */
import type { Arrangement } from './mapping';
import { BAR, STEP, type Chord } from './theory';
import type { Mixer } from './mixer';
import * as V from './voices';
import type { VoiceKit } from './voices';
import type { LineNote } from './text';

export const PIECE_BARS = 28;
export const PIECE_STEPS = PIECE_BARS * 16;
export const PIECE_SECONDS = PIECE_BARS * BAR;

export type SectionName = 'loop' | 'lift' | 'drop' | 'break' | 'outro' | 'end';

interface Section {
  name: SectionName;
  kick: boolean;
  bass: boolean;
  hats: boolean;
  clap: boolean;
  top: boolean;
  chords: boolean;
  motif: boolean;
  counter: boolean;
  hidden: boolean;
  /** Master tone openness at the start and end of the bar (0–1). */
  open: [number, number];
  level: number;
  riser?: boolean;
  roll?: boolean;
  crash?: boolean;
}

const LOOP: Section = {
  name: 'loop', kick: true, bass: true, hats: true, clap: true, top: true, chords: true,
  motif: true, counter: true, hidden: true, open: [0.88, 0.88], level: 0.8,
};

/** Labels for the reveal timeline. */
export const PIECE_MAP: Array<{ name: SectionName; label: string; from: number; to: number }> = [
  { name: 'lift', label: 'Lift', from: 0, to: 2 },
  { name: 'drop', label: 'Drop', from: 2, to: 10 },
  { name: 'break', label: 'Break', from: 10, to: 14 },
  { name: 'lift', label: 'Lift', from: 14, to: 16 },
  { name: 'drop', label: 'Drop', from: 16, to: 24 },
  { name: 'outro', label: 'Outro', from: 24, to: 28 },
];

function pieceSection(bar: number, a: Arrangement): Section {
  const full = a.direction === 'unfiltered';
  const dropOpen = a.direction === 'weightless' ? 0.84 : 1;
  if (bar < 2 || (bar >= 14 && bar < 16)) {
    const i = bar < 2 ? bar : bar - 14;
    const o0 = full ? 0.9 : 0.42 + i * 0.25;
    return {
      name: 'lift', kick: bar === 15 && a.direction === 'unstoppable', bass: false, hats: true,
      clap: false, top: true, chords: true, motif: true, counter: false, hidden: false,
      open: [o0, full ? 0.95 : o0 + 0.25], level: 0.9, riser: i === 0, roll: i === 1,
    };
  }
  if (bar < 10 || (bar >= 16 && bar < 24)) {
    const second = bar >= 16;
    return {
      name: 'drop', kick: true, bass: true, hats: true, clap: true, top: true, chords: true, motif: true,
      counter: second || bar >= 6, hidden: second, open: [dropOpen, dropOpen], level: 1,
      crash: bar === 2 || bar === 16,
    };
  }
  if (bar < 14) {
    return {
      name: 'break', kick: false, bass: false, hats: bar >= 12, clap: false, top: true, chords: false,
      motif: true, counter: true, hidden: true, open: [0.62, 0.66], level: 0.92,
    };
  }
  if (bar < 26) {
    return {
      name: 'outro', kick: true, bass: true, hats: true, clap: bar === 24, top: false, chords: false,
      motif: false, counter: false, hidden: true, open: [0.72, 0.6], level: 0.95,
    };
  }
  return {
    name: 'end', kick: false, bass: false, hats: false, clap: false, top: false, chords: false,
    motif: bar === 26, counter: false, hidden: false, open: [0.55, 0.42], level: 0.9,
  };
}

export interface StepContext {
  mode: 'loop' | 'piece';
  /** Steps since the piece began (piece mode only). */
  pieceStep?: number;
  /** A text field is focused: the word-lines step aside for live typing. */
  typing: boolean;
}

/** Cheap deterministic humanisation per step. */
const wobble = (n: number): number => ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1;

export class Score {
  private a!: Arrangement;
  private padVoices: GainNode[] = [];
  private padRetrigger = true;
  private lastProgression: Chord[] | null = null;

  constructor(
    private kit: VoiceKit,
    private mix: Mixer,
  ) {}

  /** Apply continuous parameters; pattern changes take effect on the next step. */
  setArrangement(a: Arrangement, t: number, immediate = false): void {
    const prev = this.a;
    this.a = a;
    this.mix.setDrive(a.bass.drive, a.kick.drive);
    this.mix.setRoom(
      a.direction === 'intimate' ? { ...a.room, seconds: a.room.seconds * 0.7 } : a.room,
      t,
      immediate,
    );
    this.mix.setDelayWet(a.room.delayWet, t);
    this.mix.setMotion(a.detail === 'motion', t);
    // Layers joining the questionnaire loop swell in rather than switch on.
    if (prev && !immediate) {
      const joined = (id: keyof Arrangement['layers']): boolean => a.layers[id] && !prev.layers[id];
      const at = t + 0.02;
      if (joined('entrance')) this.mix.swell(this.mix.kick, at);
      if (joined('material')) {
        this.mix.swell(this.mix.bass, at);
        this.mix.swell(this.mix.sub, at);
      }
      if (joined('color')) this.mix.swell(this.mix.chords, at);
      if (joined('impression')) this.mix.swell(this.mix.lead, at);
    }
    if (!prev || prev.progression !== a.progression) {
      if (this.lastProgression && this.lastProgression !== a.progression) this.releasePad(t);
      this.lastProgression = a.progression;
    }
  }

  /** Fade any held pad (used when harmony changes, on pause and on restart). */
  releasePad(t: number): void {
    for (const g of this.padVoices) {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.setTargetAtTime(0, t, 0.12);
    }
    this.padVoices = [];
    this.padRetrigger = true;
  }

  scheduleStep(abs: number, t: number, ctx: StepContext): void {
    const a = this.a;
    const k = this.kit;
    const m = this.mix;
    const piece = ctx.mode === 'piece';
    const ps = ctx.pieceStep ?? 0;
    const s = (piece ? ps : abs) % 16;
    const bar = Math.floor((piece ? ps : abs) / 16);
    const sec = piece ? pieceSection(bar, a) : LOOP;
    const phraseBar = bar % 4;
    const chord = a.progression[phraseBar];
    const has = (id: keyof Arrangement['layers']): boolean => piece || a.layers[id];
    const swingT = s % 2 === 1 ? a.swing * STEP : 0;
    const ts = t + swingT;
    const r = wobble(abs + a.seed % 997);

    // ── Bar-level automation ──
    if (s === 0) {
      // The hour colours the instruments; the master filter only darkens for
      // build-ups and breaks, and fully open it never sits below 9 kHz.
      const top = Math.min(18000, Math.max(9000, a.brightness * 2.2) * (a.direction === 'unfiltered' ? 1.25 : 1));
      const toFreq = (o: number): number => 260 * Math.pow(top / 260, o);
      if (sec.open[0] === sec.open[1]) m.setTone(toFreq(sec.open[0]), t, piece ? 0.08 : 0.4);
      else m.rampTone(toFreq(sec.open[0]), toFreq(sec.open[1]), t, t + BAR);
      m.setLevel(sec.level * (a.direction === 'intimate' && piece ? 0.92 : 1), t, piece ? 0.05 : 0.4);
      m.setBedLevel(sec.name === 'break' || sec.name === 'end' ? 1.6 : sec.name === 'drop' ? 0.7 : 1, t);
    }

    // "Surprise": cut everything for the back half of a bar, then slam back in.
    const surpriseBar = piece ? bar === 5 || bar === 21 : bar % 8 === 7;
    const stopped = has('detail') && a.detail === 'surprise' && surpriseBar && s >= 8;
    // "Restraint": the last beat of each phrase is left empty.
    const restrained = has('detail') && a.detail === 'restraint' && phraseBar === 3 && s >= 12 && sec.name !== 'end';
    if (stopped && s === 8) V.riser(k, m.fx, t, STEP * 8, 0.12);

    // ── Pad (the room's harmony; present from the very first moment) ──
    if (s === 0 && sec.name !== 'drop') {
      const run = this.chordRun(phraseBar);
      if (this.padRetrigger || phraseBar === 0 || a.progression[phraseBar - 1] !== chord) {
        const bars = piece ? Math.min(run, PIECE_BARS - bar) : run;
        const vel = sec.name === 'break' || sec.name === 'end' ? 0.95 : sec.name === 'loop' ? 0.7 : 0.6;
        this.padVoices = [];
        this.padVoices.push(V.pad(k, m.pad, t, bars * BAR - 0.05, chord.voicing, vel));
        this.padRetrigger = false;
      }
    } else if (s === 0 && sec.name === 'drop' && (bar === 2 || bar === 16)) {
      // Drops get a fresh, quieter pad so it doesn't swamp the stabs.
      this.releasePad(t);
      this.padVoices.push(V.pad(k, m.pad, t, this.chordRun(phraseBar) * BAR - 0.05, chord.voicing, 0.45));
      this.padRetrigger = false;
    } else if (s === 0 && sec.name === 'drop' && (phraseBar === 0 || a.progression[phraseBar - 1] !== chord)) {
      this.padVoices.push(V.pad(k, m.pad, t, this.chordRun(phraseBar) * BAR - 0.05, chord.voicing, 0.45));
    }

    if (stopped) return;

    // ── Kick (question 1) ──
    const kickVel = a.direction === 'weightless' && piece ? 0.8 : 0.92;
    if (has('entrance') && sec.kick && !restrained) {
      if (s % 4 === 0) {
        V.kick(k, m.kick, t, a.kick, kickVel);
        m.duck(t);
      } else if (a.kick.ghost && bar % 2 === 1 && s === 14) {
        V.kick(k, m.kick, t, a.kick, kickVel * 0.45);
        m.duck(t, 0.5);
      }
    }

    // ── Build-ups ──
    if (sec.riser && s === 0) V.riser(k, m.fx, t, BAR * 2, a.direction === 'unstoppable' ? 0.32 : 0.22);
    if (sec.roll) {
      const every = s < 8 ? 2 : 1;
      if (s % every === 0) V.clap(k, m.drums, t, 0.12 + (s / 16) * 0.3, 0.6);
    }
    if (sec.crash && s === 0) V.crash(k, m.fx, t, 0.16);

    // ── Hats (question 4 sets density + swing; question 12 sets accents) ──
    if (has('pace') && sec.hats && !restrained) {
      const p = a.pace;
      const accent = a.accents && has('dressed') ? a.accents[s] : false;
      const tone = 5600 + Math.min(a.brightness, 12000) * 0.12;
      const hatScale = a.direction === 'intimate' && piece ? 0.8 : 1;
      if (s % 4 === 2) {
        V.hat(k, m.drums, ts, (accent ? 0.2 : 0.13) * hatScale, accent ? 0.22 : 0.16, tone);
      } else {
        const sixteenth = s % 2 === 1;
        const play = (p > 0.62) || (p > 0.3 && sixteenth) || accent;
        if (play) {
          const base = sixteenth ? 0.05 + p * 0.03 : 0.07;
          V.hat(k, m.drums, ts, (base + (accent ? 0.06 : 0) + r * 0.015) * hatScale, accent ? 0.07 : 0.04, tone + 600);
        }
      }
      if (p > 0.85 && s === 15 && phraseBar === 3) V.hat(k, m.drums, ts + STEP / 2, 0.05, 0.03, tone + 800);
    }

    // ── Top line (question 3) ──
    const topSound = a.top ?? (piece && a.direction === 'unstoppable' ? 'shaker' : null);
    if ((has('notice') || topSound === 'shaker') && sec.top && topSound && !restrained) {
      switch (topSound) {
        case 'shaker':
          V.shaker(k, m.drums, ts, [0.035, 0.07, 0.05, 0.085][s % 4] * (0.85 + r * 0.3));
          break;
        case 'air':
          if (s % 4 === 1) V.air(k, m.drums, ts, 0.09, STEP * 3);
          break;
        case 'ride':
          if (s % 4 === 0) V.metal(k, m.drums, t, 0.05, 0.42, 9000);
          if (s === 14) V.metal(k, m.drums, ts, 0.035, 0.3, 11000);
          break;
        case 'rim':
          if (s === 3 || s === 6 || s === 11 || s === 14) V.rim(k, m.drums, ts, s === 14 ? 0.09 : 0.13);
          break;
        case 'vox':
          if (bar % 2 === 1 && s === 10) V.vox(k, m.drums, ts, STEP * 1.5, chord.voicing[3] - 12, 0.08, 'a', 'o');
          if (phraseBar === 3 && s === 15) V.vox(k, m.drums, ts, STEP * 0.8, chord.voicing[2], 0.06, 'e', 'a');
          break;
      }
    }

    // ── Clap (question 10) ──
    if (has('edge') && sec.clap && !restrained) {
      const v = 0.17 + a.edge * 0.1;
      if (s === 4 || s === 12) V.clap(k, m.drums, t, v, a.edge);
      if (a.detail === 'craft' && phraseBar === 3 && s === 15) V.clap(k, m.drums, ts, v * 0.35, a.edge);
    }

    // ── Fills ("craft") ──
    if (has('detail') && a.detail === 'craft' && phraseBar === 3 && s >= 12 && sec.kick) {
      V.tom(k, m.drums, ts, [55, 53, 51, 48][s - 12], 0.16);
    }

    // ── Bass (questions 5, 13; root follows question 9's harmony) ──
    if (has('material') && sec.bass && !restrained) {
      for (const n of a.bassPattern) {
        if (n.step !== s) continue;
        const dur = n.len * STEP * 0.92;
        let subMidi = chord.root + (((n.offset % 12) + 12) % 12);
        if (subMidi > 40) subMidi -= 12;
        let midMidi = chord.root + 12 + n.offset;
        if (midMidi > 55) midMidi -= 12;
        V.sub(k, m.sub, ts, dur, subMidi, 0.62 * n.vel * a.subLevel);
        V.midBass(k, m.bass, ts, dur, midMidi, 0.42 * n.vel, a.bass, a.detail === 'motion');
      }
    }
    // Breaks and the ending hold a long sub root under the pad.
    if (piece && s === 0 && (bar === 10 || bar === 26)) {
      V.sub(k, m.sub, t, BAR * 2 - 0.1, chord.root, 0.4 * a.subLevel);
    }

    // ── Chord stabs (question 9) ──
    if (has('color') && sec.chords && !restrained) {
      for (const [step, len] of a.chordRhythm) {
        if (step !== s) continue;
        const bright = Math.min(a.brightness, 1200 + a.edge * 2200) * (sec.name === 'lift' ? 0.7 : 1);
        V.chordStab(k, m.chords, ts, len * STEP * 0.85, chord.voicing, 0.2, bright);
      }
    }

    // ── Motif (question 6 shape, question 15 timbre) ──
    if (has('impression') && sec.motif) {
      // Loop: motif answers the counter-melody in bars 3–4 of each phrase.
      const active = piece ? true : phraseBar >= 2;
      const phraseStep = piece ? (bar % 2) * 16 + s : (phraseBar - 2) * 16 + s;
      const level = piece ? (sec.name === 'lift' ? 0.6 : 1) : 0.55;
      if (active) this.playLine(a.motif, phraseStep, ts, level, 'motif');
    }

    // ── Your words (questions 7 and 14) ──
    if (!ctx.typing) {
      if (a.counter.length && sec.counter) {
        const active = piece ? true : phraseBar < 2;
        const phraseStep = piece ? (bar % 2) * 16 + s : phraseBar * 16 + s;
        if (active) this.playLine(a.counter, phraseStep, ts, piece ? 0.85 : 0.7, 'counter');
      }
      if (a.hidden.length && sec.hidden) {
        const active = piece ? true : phraseBar >= 2;
        const phraseStep = piece ? (bar % 2) * 16 + s : (phraseBar - 2) * 16 + s;
        if (active) this.playLine(a.hidden, phraseStep, ts, 1, 'hidden');
      }
    }
  }

  private chordRun(from: number): number {
    const p = this.a.progression;
    let n = 1;
    while (from + n < 4 && p[from + n] === p[from]) n++;
    return n;
  }

  private playLine(line: LineNote[], phraseStep: number, t: number, level: number, kind: 'motif' | 'counter' | 'hidden'): void {
    const k = this.kit;
    const m = this.mix;
    for (const n of line) {
      if (n.step !== phraseStep) continue;
      const dur = n.len * STEP;
      const v = n.vel * level;
      if (kind === 'counter') {
        V.keys(k, m.words, t, dur, n.midi, 0.15 * v);
      } else if (kind === 'hidden') {
        V.bell(k, m.words, t, dur, n.midi, 0.035 * v);
      } else {
        switch (this.a.motifTimbre) {
          case 'vox':
            V.vox(k, m.lead, t, dur * 0.9, n.midi - 12, 0.13 * v, 'a', 'o');
            break;
          case 'bell':
            V.bell(k, m.lead, t, dur, n.midi, 0.12 * v);
            break;
          case 'saw':
            V.sawLead(k, m.lead, t, dur * 0.8, n.midi, 0.16 * v);
            break;
          case 'fifths':
            V.fifths(k, m.lead, t, dur * 0.85, n.midi, 0.16 * v);
            break;
          default:
            V.felt(k, m.lead, t, dur, n.midi, 0.22 * v);
        }
      }
    }
  }
}
