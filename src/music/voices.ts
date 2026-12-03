/**
 * Synthesis voices. Every function schedules one sound at absolute time `t`
 * on any BaseAudioContext (live or offline), so the reveal render and the
 * download are produced by exactly the same code.
 *
 * Envelopes always start from silence and end at silence (no clicks), and
 * every source is registered with `kit.track` so it can be stopped on
 * pause / restart.
 */
import { mtof } from './theory';
import type { BassSpec, KickSpec } from './mapping';
import type { TypingNote } from './text';

export interface VoiceKit {
  ac: BaseAudioContext;
  noise: AudioBuffer;
  /** Register a source so the engine can stop it early. */
  track(src: AudioScheduledSourceNode, stopAt: number): void;
}

const SILENT = 0.0001;
let noiseCursor = 0;

export function makeNoise(ac: BaseAudioContext, seconds = 2): AudioBuffer {
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * seconds), ac.sampleRate);
  const d = buf.getChannelData(0);
  let s = 0x2545f491;
  for (let i = 0; i < d.length; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    d[i] = ((s >>> 0) / 4294967296) * 2 - 1;
  }
  return buf;
}

function osc(kit: VoiceKit, type: OscillatorType, freq: number, t: number, stop: number, detuneCents = 0): OscillatorNode {
  const o = kit.ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (detuneCents) o.detune.setValueAtTime(detuneCents, t);
  o.start(t);
  o.stop(stop);
  release(o);
  kit.track(o, stop);
  return o;
}

/**
 * Once a source finishes, disconnect it so its downstream chain (filters,
 * envelopes) leaves the audio graph instead of being processed as silence.
 */
function release(src: AudioScheduledSourceNode): void {
  src.onended = () => src.disconnect();
}

function noise(kit: VoiceKit, t: number, dur: number): AudioBufferSourceNode {
  const n = kit.ac.createBufferSource();
  n.buffer = kit.noise;
  n.loop = true;
  // Walk through the buffer so consecutive hits don't share a waveform.
  noiseCursor = (noiseCursor + 0.173) % (kit.noise.duration - 0.6);
  const stop = t + dur;
  n.start(t, noiseCursor);
  n.stop(stop);
  release(n);
  kit.track(n, stop);
  return n;
}

function gain(kit: VoiceKit, value = 0): GainNode {
  const g = kit.ac.createGain();
  g.gain.value = value;
  return g;
}

function filter(kit: VoiceKit, type: BiquadFilterType, freq: number, q = 0.707): BiquadFilterNode {
  const f = kit.ac.createBiquadFilter();
  f.type = type;
  // k-rate: coefficients are recomputed once per 128-sample block rather than
  // every sample. Inaudible for sweeps this slow, and several times cheaper.
  try {
    f.frequency.automationRate = 'k-rate';
    f.Q.automationRate = 'k-rate';
  } catch {
    /* older engines: stay a-rate */
  }
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

/** Percussive amplitude envelope: fast attack, exponential decay. */
function perc(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(SILENT, t + attack + decay);
}

/** Sustained envelope: attack, hold until `end`, then a short release. */
function hold(g: GainNode, t: number, peak: number, attack: number, end: number, release: number): void {
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, Math.max(t + attack, end));
  g.gain.setTargetAtTime(0, Math.max(t + attack, end), release / 3);
}

// ── Drums ────────────────────────────────────────────────────────────────

export function kick(kit: VoiceKit, out: AudioNode, t: number, spec: KickSpec, vel: number): void {
  const end = t + spec.decay + 0.05;
  const o = osc(kit, 'sine', spec.f0, t, end);
  o.frequency.exponentialRampToValueAtTime(spec.f1 * 1.18, t + spec.pitchTime);
  o.frequency.exponentialRampToValueAtTime(spec.f1, t + spec.pitchTime + 0.14);
  const g = gain(kit);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.0025);
  g.gain.setValueAtTime(vel * 0.92, t + 0.035);
  g.gain.exponentialRampToValueAtTime(SILENT, t + spec.decay);
  o.connect(g).connect(out);

  // Beater click: a few milliseconds of filtered noise.
  const n = noise(kit, t, 0.03);
  const hp = filter(kit, 'highpass', 2600);
  const ng = gain(kit);
  perc(ng, t, vel * spec.click * 0.55, 0.0008, 0.012);
  n.connect(hp).connect(ng).connect(out);
}

export function hat(kit: VoiceKit, out: AudioNode, t: number, vel: number, decay: number, tone = 7600): void {
  const n = noise(kit, t, decay + 0.05);
  const hp = filter(kit, 'highpass', tone, 0.9);
  const g = gain(kit);
  perc(g, t, vel, 0.001, decay);
  n.connect(hp).connect(g).connect(out);
}

/** 808-style metallic cymbal: six detuned squares, band-passed. */
export function metal(kit: VoiceKit, out: AudioNode, t: number, vel: number, decay: number, center = 8800): void {
  const end = t + decay + 0.05;
  const bp = filter(kit, 'bandpass', center, 0.9);
  const hp = filter(kit, 'highpass', 6200);
  const g = gain(kit);
  perc(g, t, vel, 0.001, decay);
  for (const ratio of [2, 3, 4.16, 5.43, 6.79, 8.21]) osc(kit, 'square', 41 * ratio, t, end).connect(bp);
  bp.connect(hp).connect(g).connect(out);
}

export function clap(kit: VoiceKit, out: AudioNode, t: number, vel: number, edge: number): void {
  const tail = 0.13 + (1 - edge) * 0.1;
  const n = noise(kit, t, tail + 0.1);
  const bp = filter(kit, 'bandpass', 1050 + edge * 700, 1.1);
  const hp = filter(kit, 'highpass', 420);
  const g = gain(kit);
  // Three quick bursts, then the tail: the "hands" of a clap.
  g.gain.setValueAtTime(0, t);
  for (const off of [0, 0.011, 0.022]) {
    g.gain.setValueAtTime(vel * 0.9, t + off);
    g.gain.exponentialRampToValueAtTime(vel * 0.12, t + off + 0.009);
  }
  g.gain.setValueAtTime(vel * 0.75, t + 0.031);
  g.gain.exponentialRampToValueAtTime(SILENT, t + 0.031 + tail);
  n.connect(bp).connect(hp).connect(g).connect(out);

  if (edge > 0.5) {
    // A snare body underneath for snap at higher "edge".
    const o = osc(kit, 'triangle', 190, t, t + 0.12);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.06);
    const bg = gain(kit);
    perc(bg, t, vel * 0.5 * (edge - 0.4), 0.001, 0.08);
    o.connect(bg).connect(out);
  }
}

export function rim(kit: VoiceKit, out: AudioNode, t: number, vel: number): void {
  const end = t + 0.08;
  const bp = filter(kit, 'bandpass', 1650, 3);
  const g = gain(kit);
  perc(g, t, vel, 0.0006, 0.035);
  osc(kit, 'sine', 1720, t, end).connect(bp);
  osc(kit, 'triangle', 830, t, end).connect(bp);
  bp.connect(g).connect(out);
}

export function shaker(kit: VoiceKit, out: AudioNode, t: number, vel: number): void {
  const n = noise(kit, t, 0.12);
  const bp = filter(kit, 'bandpass', 6200, 1.3);
  const g = gain(kit);
  perc(g, t, vel, 0.012, 0.06);
  n.connect(bp).connect(g).connect(out);
}

/** A breath-like swell that peaks just as the next beat lands. */
export function air(kit: VoiceKit, out: AudioNode, t: number, vel: number, dur: number): void {
  const n = noise(kit, t, dur + 0.08);
  const bp = filter(kit, 'bandpass', 8200, 0.6);
  const hp = filter(kit, 'highpass', 3500);
  const g = gain(kit);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + dur * 0.92);
  g.gain.exponentialRampToValueAtTime(SILENT, t + dur + 0.05);
  n.connect(bp).connect(hp).connect(g).connect(out);
}

export function tom(kit: VoiceKit, out: AudioNode, t: number, midi: number, vel: number): void {
  const f = mtof(midi);
  const o = osc(kit, 'sine', f * 1.6, t, t + 0.35);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
  const g = gain(kit);
  perc(g, t, vel, 0.002, 0.26);
  o.connect(g).connect(out);
}

export function crash(kit: VoiceKit, out: AudioNode, t: number, vel: number): void {
  const n = noise(kit, t, 2.2);
  const hp = filter(kit, 'highpass', 4800);
  const g = gain(kit);
  perc(g, t, vel, 0.002, 1.9);
  n.connect(hp).connect(g).connect(out);
  metal(kit, out, t, vel * 0.35, 1.2, 7000);
}

/** Filtered-noise rise into a drop. Cuts cleanly at `t + dur`. */
export function riser(kit: VoiceKit, out: AudioNode, t: number, dur: number, vel: number): void {
  const n = kit.ac.createBufferSource();
  n.buffer = kit.noise;
  n.loop = true;
  n.start(t);
  n.stop(t + dur + 0.05);
  release(n);
  kit.track(n, t + dur + 0.05);
  const bp = filter(kit, 'bandpass', 300, 2.2);
  bp.frequency.setValueAtTime(300, t);
  bp.frequency.exponentialRampToValueAtTime(7500, t + dur);
  const g = gain(kit);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + dur - 0.01);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
  n.connect(bp).connect(g).connect(out);
}

// ── Bass ─────────────────────────────────────────────────────────────────

export function sub(kit: VoiceKit, out: AudioNode, t: number, dur: number, midi: number, vel: number): void {
  const end = t + dur + 0.12;
  const o = osc(kit, 'sine', mtof(midi), t, end);
  const g = gain(kit);
  hold(g, t, vel, 0.008, t + dur, 0.035);
  o.connect(g).connect(out);
}

export function midBass(
  kit: VoiceKit,
  out: AudioNode,
  t: number,
  dur: number,
  midi: number,
  vel: number,
  spec: BassSpec,
  wobble: boolean,
): void {
  const f = mtof(midi);
  const end = t + dur + 0.12;
  const mix = gain(kit, 1);
  const lp = filter(kit, 'lowpass', spec.cutoff, spec.q);
  const attack = spec.kind === 'reso' ? 0.03 : 0.012;
  // Finite ramps only: open-ended automation keeps a biquad recomputing its
  // coefficients every sample, which is the costliest thing in this graph.
  lp.frequency.setValueAtTime(spec.cutoff, t);
  lp.frequency.linearRampToValueAtTime(spec.peak, t + attack);
  lp.frequency.exponentialRampToValueAtTime(spec.cutoff, t + attack + Math.min(dur, spec.decay * 1.6));
  const hp = filter(kit, 'highpass', 95, 0.6);
  const g = gain(kit);
  hold(g, t, vel, 0.005, t + dur, 0.03);

  const add = (type: OscillatorType, freq: number, level: number, detune = 0): void => {
    const lg = gain(kit, level);
    osc(kit, type, freq, t, end, detune).connect(lg).connect(mix);
  };

  switch (spec.kind) {
    case 'leather':
      add('sawtooth', f, 0.5, spec.detune);
      add('sawtooth', f, 0.5, -spec.detune);
      add('square', f, 0.25);
      break;
    case 'reso':
      add('sawtooth', f, 0.6, spec.detune);
      add('sawtooth', f, 0.6, -spec.detune);
      break;
    case 'soft':
      add('triangle', f, 0.9, spec.detune);
      add('sine', f * 2, 0.25);
      break;
    case 'square':
      add('square', f, 0.55);
      add('sine', f, 0.6);
      break;
    case 'fm': {
      // Two-operator FM: a harmonic modulator whose depth decays, for a
      // bright, metallic attack that settles into a solid tone.
      const mod = osc(kit, 'sine', f * 2, t, end);
      const depth = gain(kit);
      depth.gain.setValueAtTime(f * 3.2, t);
      depth.gain.exponentialRampToValueAtTime(f * 0.9, t + spec.decay * 1.5);
      const car = osc(kit, 'sine', f, t, end);
      mod.connect(depth).connect(car.frequency);
      const cg = gain(kit, 0.85);
      car.connect(cg).connect(mix);
      add('triangle', f, 0.35, 3);
      break;
    }
  }

  if (wobble && dur > 0.2) {
    // Eighth-note filter wobble ("how it moves").
    const lfo = osc(kit, 'sine', (124 / 60) * 2, t, end);
    const lg = gain(kit, spec.cutoff * 0.9);
    lfo.connect(lg).connect(lp.frequency);
  }

  mix.connect(lp).connect(hp).connect(g).connect(out);
}

// ── Harmony ──────────────────────────────────────────────────────────────

export function chordStab(
  kit: VoiceKit,
  out: AudioNode,
  t: number,
  dur: number,
  voicing: number[],
  vel: number,
  brightness: number,
): void {
  const end = t + dur + 0.16;
  const lp = filter(kit, 'lowpass', brightness, 1.1);
  lp.frequency.setValueAtTime(brightness, t);
  lp.frequency.exponentialRampToValueAtTime(brightness * 0.45, t + Math.max(0.08, dur));
  const hp = filter(kit, 'highpass', 210);
  const g = gain(kit);
  hold(g, t, vel, 0.004, t + dur, 0.07);
  const mix = gain(kit, 0.8 / voicing.length);
  // One saw per note, detuned alternately: wide without doubling the cost.
  voicing.forEach((m, i) => osc(kit, 'sawtooth', mtof(m), t, end, i % 2 ? 8 : -8).connect(mix));
  mix.connect(lp).connect(hp).connect(g).connect(out);
}

/** A held pad. Returns its output gain so the score can fade it early. */
export function pad(kit: VoiceKit, out: AudioNode, t: number, dur: number, voicing: number[], vel: number): GainNode {
  const end = t + dur + 1.6;
  const lp = filter(kit, 'lowpass', 900, 0.5);
  const g = gain(kit);
  hold(g, t, vel, 0.9, t + dur, 1.1);
  const mix = gain(kit, 0.7 / voicing.length);
  voicing.forEach((m, i) => osc(kit, 'sawtooth', mtof(m), t, end, i % 2 ? 10 : -10).connect(mix));
  osc(kit, 'triangle', mtof(voicing[0] - 12), t, end).connect(mix);
  mix.connect(lp).connect(g).connect(out);
  return g;
}

// ── Lead / motif timbres ────────────────────────────────────────────────

const VOWEL: Record<'a' | 'o' | 'e', [number, number, number]> = {
  a: [850, 1220, 2810],
  o: [590, 920, 2710],
  e: [500, 1850, 2650],
};

/** A synthetic vocal chop: sawtooth through three formant filters. */
export function vox(
  kit: VoiceKit,
  out: AudioNode,
  t: number,
  dur: number,
  midi: number,
  vel: number,
  from: 'a' | 'o' | 'e' = 'a',
  to: 'a' | 'o' | 'e' = 'o',
): void {
  const f = mtof(midi);
  const end = t + dur + 0.2;
  const src = gain(kit, 1);
  osc(kit, 'sawtooth', f, t, end, 4).connect(src);
  osc(kit, 'sawtooth', f, t, end, -4).connect(src);
  const g = gain(kit);
  hold(g, t, vel * 2.6, 0.012, t + dur, 0.06);
  [0, 1, 2].forEach((i) => {
    const bp = filter(kit, 'bandpass', VOWEL[from][i], 7 + i * 3);
    bp.frequency.setValueAtTime(VOWEL[from][i], t);
    bp.frequency.linearRampToValueAtTime(VOWEL[to][i], t + Math.max(0.06, dur * 0.8));
    const fg = gain(kit, [1, 0.55, 0.22][i]);
    src.connect(bp).connect(fg).connect(g);
  });
  g.connect(out);
}

export function bell(kit: VoiceKit, out: AudioNode, t: number, dur: number, midi: number, vel: number): void {
  const f = mtof(midi);
  const ring = Math.max(0.9, dur + 0.6);
  const end = t + ring + 0.1;
  const mod = osc(kit, 'sine', f * 3.5, t, end);
  const depth = gain(kit);
  depth.gain.setValueAtTime(f * 1.6, t);
  depth.gain.exponentialRampToValueAtTime(f * 0.05, t + ring * 0.7);
  const car = osc(kit, 'sine', f, t, end);
  mod.connect(depth).connect(car.frequency);
  const g = gain(kit);
  perc(g, t, vel, 0.003, ring);
  car.connect(g);
  const og = gain(kit);
  perc(og, t, vel * 0.3, 0.003, ring * 0.5);
  osc(kit, 'sine', f * 2, t, end).connect(og).connect(out);
  g.connect(out);
}

export function felt(kit: VoiceKit, out: AudioNode, t: number, dur: number, midi: number, vel: number): void {
  const f = mtof(midi);
  const ring = 0.45 + dur * 0.4;
  const end = t + ring + 0.1;
  const lp = filter(kit, 'lowpass', 2400, 0.8);
  lp.frequency.setValueAtTime(2400, t);
  lp.frequency.exponentialRampToValueAtTime(900, t + 0.35);
  const g = gain(kit);
  perc(g, t, vel, 0.005, ring);
  osc(kit, 'triangle', f, t, end).connect(lp);
  const hg = gain(kit, 0.22);
  osc(kit, 'sine', f * 2, t, end).connect(hg).connect(lp);
  lp.connect(g).connect(out);
}

export function sawLead(kit: VoiceKit, out: AudioNode, t: number, dur: number, midi: number, vel: number): void {
  const f = mtof(midi);
  const end = t + dur + 0.4;
  const lp = filter(kit, 'lowpass', 4200, 2);
  lp.frequency.setValueAtTime(4200, t);
  lp.frequency.exponentialRampToValueAtTime(1100, t + 0.4);
  const g = gain(kit);
  hold(g, t, vel * 0.6, 0.004, t + dur, 0.12);
  osc(kit, 'sawtooth', f, t, end, 8).connect(lp);
  osc(kit, 'sawtooth', f, t, end, -8).connect(lp);
  lp.connect(g).connect(out);
}

export function fifths(kit: VoiceKit, out: AudioNode, t: number, dur: number, midi: number, vel: number): void {
  const end = t + dur + 0.4;
  const lp = filter(kit, 'lowpass', 2800, 1);
  lp.frequency.setValueAtTime(3200, t);
  lp.frequency.exponentialRampToValueAtTime(1500, t + 0.5);
  const g = gain(kit);
  hold(g, t, vel * 0.42, 0.005, t + dur, 0.12);
  for (const [m, d] of [[midi, 7], [midi + 7, -5], [midi - 12, 0]] as const) {
    osc(kit, 'sawtooth', mtof(m), t, end, d).connect(lp);
  }
  lp.connect(g).connect(out);
}

/** Soft electric-piano tone for the counter-melody (your words). */
export function keys(kit: VoiceKit, out: AudioNode, t: number, dur: number, midi: number, vel: number): void {
  const f = mtof(midi);
  const ring = 0.7 + dur * 0.5;
  const end = t + ring + 0.1;
  const mod = osc(kit, 'sine', f, t, end);
  const depth = gain(kit);
  depth.gain.setValueAtTime(f * 1.3, t);
  depth.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.4);
  const car = osc(kit, 'sine', f, t, end);
  mod.connect(depth).connect(car.frequency);
  const g = gain(kit);
  perc(g, t, vel, 0.004, ring);
  car.connect(g).connect(out);
  // Tine: a brief high partial on the attack.
  const tg = gain(kit);
  perc(tg, t, vel * 0.12, 0.001, 0.12);
  osc(kit, 'sine', f * 4, t, t + 0.2).connect(tg).connect(out);
}

/** One keystroke. Kept short and quiet; the engine adds voice limiting. */
export function typing(kit: VoiceKit, out: AudioNode, t: number, note: TypingNote): void {
  const v = note.velocity;
  switch (note.timbre) {
    case 'bell':
      bell(kit, out, t, 0.1, note.midi, 0.5 * v);
      break;
    case 'pluck':
      felt(kit, out, t, 0.05, note.midi, 0.75 * v);
      break;
    case 'low':
      keys(kit, out, t, 0.4, note.midi, 0.8 * v);
      break;
    case 'tick': {
      const g = gain(kit);
      perc(g, t, 0.35 * v, 0.001, 0.035);
      osc(kit, 'sine', mtof(note.midi), t, t + 0.08).connect(g).connect(out);
      break;
    }
  }
}
