/**
 * The mix graph. Built once per AudioContext (live or offline).
 *
 *  voices → buses ─┬─────────────────────────────┐
 *                  ├→ reverb send → convolver ───┤
 *                  └→ delay send → ping-pong ────┤
 *                                                ↓
 *   music level → tone (light) → glue comp → limiter → soft clip
 *        → analyser (visuals) → mute → master volume → speakers
 *
 * Sidechain: every kick dips the sub, bass, chords and pad buses, which is
 * both the house "pump" and what keeps the low end from smearing.
 */
import type { Bed, RoomSpec } from './mapping';
import { STEP } from './theory';
import { makeNoise } from './voices';

function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = 1 + amount * 6;
  const n = 1024;
  const curve = new Float32Array(n);
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / norm;
  }
  return curve;
}

/** Stereo impulse response: exponentially decaying noise that darkens as it fades. */
function impulse(ac: BaseAudioContext, seconds: number, tone: number): AudioBuffer {
  const sr = ac.sampleRate;
  const len = Math.floor(sr * seconds);
  const pre = Math.floor(sr * 0.012);
  const buf = ac.createBuffer(2, len + pre, sr);
  let seed = 1337;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296 * 2 - 1;
  };
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const p = i / len;
      // One-pole low-pass whose cutoff falls over time (air absorbs highs).
      const cutoff = tone * (1 - p * 0.85);
      const a = Math.exp((-2 * Math.PI * cutoff) / sr);
      lp = (1 - a) * rand() + a * lp;
      d[pre + i] = lp * Math.exp(-6.9 * p) * 1.6;
    }
  }
  return buf;
}

export class Mixer {
  readonly ac: BaseAudioContext;
  readonly noise: AudioBuffer;

  // Buses voices write into.
  readonly kick: GainNode;
  readonly sub: GainNode;
  readonly bass: GainNode;
  readonly drums: GainNode;
  readonly chords: GainNode;
  readonly pad: GainNode;
  readonly lead: GainNode;
  readonly words: GainNode;
  readonly fx: GainNode;

  private kickShaper: WaveShaperNode;
  private bassShaper: WaveShaperNode;
  private ducks: Array<[GainNode, number, number]> = [];
  private music: GainNode;
  private tone: BiquadFilterNode;
  private reverbIn: GainNode;
  private reverbOut: GainNode;
  private convolver: ConvolverNode | null = null;
  private convolverGain: GainNode | null = null;
  private delayIn: GainNode;
  private delayFeedback: GainNode;
  private panLfoDepth: GainNode;
  private bedFilter: BiquadFilterNode;
  private bedGain: GainNode;
  private bedLfoDepth: GainNode;
  private bedLfo: OscillatorNode;
  private crackleGain: GainNode;
  private roomId = '';
  private bed: Bed = 'none';
  readonly analyser: AnalyserNode;
  private mute: GainNode;
  readonly master: GainNode;

  constructor(ac: BaseAudioContext) {
    this.ac = ac;
    this.noise = makeNoise(ac, 3);
    const g = (v = 1): GainNode => {
      const n = ac.createGain();
      n.gain.value = v;
      return n;
    };

    // ── Master chain ──
    this.music = g(0.8);
    this.tone = ac.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 6000;
    this.tone.Q.value = 0.5;
    const highpass = ac.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 26;
    const glue = ac.createDynamicsCompressor();
    glue.threshold.value = -18;
    glue.knee.value = 8;
    glue.ratio.value = 2.5;
    glue.attack.value = 0.012;
    glue.release.value = 0.16;
    // Headroom: the whole mix is trimmed before the master chain so the
    // limiter only ever catches stray peaks.
    const makeup = g(0.36);
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.09;
    const clip = ac.createWaveShaper();
    clip.curve = driveCurve(0.05);
    this.analyser = ac.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.55;
    this.mute = g(1);
    this.master = g(0);
    this.music.connect(highpass).connect(this.tone).connect(glue).connect(makeup).connect(limiter).connect(clip);
    clip.connect(this.analyser);
    clip.connect(this.mute).connect(this.master).connect(ac.destination);

    // ── Reverb & delay returns ──
    this.reverbIn = g(1);
    this.reverbOut = g(0.9);
    this.reverbOut.connect(this.music);

    this.delayIn = g(1);
    const dl = ac.createDelay(2);
    const dr = ac.createDelay(2);
    dl.delayTime.value = STEP * 3; // dotted eighth
    dr.delayTime.value = STEP * 3;
    this.delayFeedback = g(0.3);
    const fbLow = ac.createBiquadFilter();
    fbLow.type = 'lowpass';
    fbLow.frequency.value = 3200;
    const fbHigh = ac.createBiquadFilter();
    fbHigh.type = 'highpass';
    fbHigh.frequency.value = 320;
    const pl = ac.createStereoPanner();
    const pr = ac.createStereoPanner();
    pl.pan.value = -0.55;
    pr.pan.value = 0.55;
    const delayOut = g(0.8);
    this.delayIn.connect(fbHigh).connect(fbLow).connect(dl);
    dl.connect(dr);
    dr.connect(this.delayFeedback).connect(dl);
    dl.connect(pl).connect(delayOut);
    dr.connect(pr).connect(delayOut);
    delayOut.connect(this.music);
    delayOut.connect(this.reverbIn);

    // ── Auto-pan LFO, used by "How it moves" ──
    const panLfo = ac.createOscillator();
    panLfo.frequency.value = 124 / 60 / 8; // one sweep per two bars
    this.panLfoDepth = g(0);
    panLfo.connect(this.panLfoDepth);
    panLfo.start();

    // ── Buses ──
    const bus = (level: number, rev: number, dly: number, duck: number, release: number, pan: -1 | 0 | 1 = 0): GainNode => {
      const input = g(1);
      let node: AudioNode = input;
      if (duck > 0) {
        const d = g(1);
        node.connect(d);
        node = d;
        this.ducks.push([d, duck, release]);
      }
      if (pan !== 0) {
        const p = ac.createStereoPanner();
        const inv = g(pan);
        this.panLfoDepth.connect(inv).connect(p.pan);
        node.connect(p);
        node = p;
      }
      const out = g(level);
      node.connect(out).connect(this.music);
      const rv = g(rev);
      const dy = g(dly);
      out.connect(rv).connect(this.reverbIn);
      out.connect(dy).connect(this.delayIn);
      return input;
    };

    this.kickShaper = ac.createWaveShaper();
    this.kick = g(1);
    const kickOut = g(0.82);
    this.kick.connect(this.kickShaper).connect(kickOut).connect(this.music);

    this.sub = bus(0.42, 0, 0, 0.82, 0.045);
    this.bassShaper = ac.createWaveShaper();
    this.bassShaper.oversample = '2x';
    const bassIn = g(1);
    const bassTame = ac.createBiquadFilter();
    bassTame.type = 'lowpass';
    bassTame.frequency.value = 4800;
    this.bass = bassIn;
    const bassBus = bus(0.36, 0.04, 0, 0.7, 0.05);
    bassIn.connect(this.bassShaper).connect(bassTame).connect(bassBus);

    this.drums = bus(1.5, 0.12, 0.02, 0, 0, 1);
    this.chords = bus(0.85, 0.32, 0.12, 0.55, 0.07, -1);
    this.pad = bus(0.2, 0.45, 0, 0.45, 0.09);
    this.lead = bus(0.42, 0.3, 0.26, 0.25, 0.06);
    this.words = bus(0.36, 0.4, 0.3, 0.15, 0.06);
    this.fx = bus(0.55, 0.25, 0, 0, 0);

    // ── Atmosphere bed: looping noise, shaped per "place" ──
    const bedSrc = ac.createBufferSource();
    bedSrc.buffer = this.noise;
    bedSrc.loop = true;
    this.bedFilter = ac.createBiquadFilter();
    this.bedFilter.type = 'bandpass';
    this.bedFilter.frequency.value = 600;
    this.bedFilter.Q.value = 0.7;
    this.bedGain = g(0);
    this.bedLfo = ac.createOscillator();
    this.bedLfo.frequency.value = 0.08;
    this.bedLfoDepth = g(0);
    this.bedLfo.connect(this.bedLfoDepth).connect(this.bedFilter.frequency);
    bedSrc.connect(this.bedFilter).connect(this.bedGain).connect(this.fx);
    bedSrc.start();
    this.bedLfo.start();

    // Sparse crackle (for "a private room, low light").
    const crackle = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const cd = crackle.getChannelData(0);
    let s = 99;
    for (let i = 0; i < cd.length; i++) {
      s = (s * 1103515245 + 12345) >>> 0;
      if (s % 2600 === 0) cd[i] = ((s >>> 16) / 65536) * 0.9 + 0.1;
    }
    const crackleSrc = ac.createBufferSource();
    crackleSrc.buffer = crackle;
    crackleSrc.loop = true;
    const crackleHp = ac.createBiquadFilter();
    crackleHp.type = 'highpass';
    crackleHp.frequency.value = 1200;
    this.crackleGain = g(0);
    crackleSrc.connect(crackleHp).connect(this.crackleGain).connect(this.fx);
    crackleSrc.start();

    this.setDrive(0.3, 1.3);
    this.setRoom({ id: 'none', seconds: 1.8, tone: 5000, wet: 0.2, delayFeedback: 0.25, delayWet: 0.1, bed: 'none' }, 0, true);
  }

  /** Kick-triggered dip on the low and harmonic buses. */
  duck(t: number, amount = 1): void {
    for (const [node, depth, release] of this.ducks) {
      const p = node.gain;
      p.setValueAtTime(1, t);
      p.linearRampToValueAtTime(1 - depth * amount, t + 0.008);
      p.setTargetAtTime(1, t + 0.03, release);
    }
  }

  setDrive(bassDrive: number, kickDrive: number): void {
    this.bassShaper.curve = driveCurve(bassDrive);
    this.kickShaper.curve = driveCurve((kickDrive - 1) * 0.35);
  }

  setTone(freq: number, t: number, glide = 0.25): void {
    this.tone.frequency.setTargetAtTime(Math.min(18000, freq), t, glide);
  }

  rampTone(from: number, to: number, t0: number, t1: number): void {
    this.tone.frequency.setValueAtTime(Math.min(18000, from), t0);
    this.tone.frequency.exponentialRampToValueAtTime(Math.min(18000, to), t1);
  }

  setLevel(level: number, t: number, glide = 0.3): void {
    this.music.gain.setTargetAtTime(level, t, glide);
  }

  setMotion(on: boolean, t: number): void {
    this.panLfoDepth.gain.setTargetAtTime(on ? 0.65 : 0, t, 0.5);
  }

  /** Reverb size/colour, delay and the atmosphere bed. Crossfades IRs live. */
  setRoom(room: RoomSpec, t: number, immediate = false): void {
    const now = immediate ? t : Math.max(t, this.ac.currentTime);
    this.delayFeedback.gain.setTargetAtTime(room.delayFeedback, now, 0.2);
    this.reverbOut.gain.setTargetAtTime(room.wet * 4.2, now, 0.3);
    if (room.id + room.seconds !== this.roomId) {
      this.roomId = room.id + room.seconds;
      const conv = this.ac.createConvolver();
      conv.buffer = impulse(this.ac, room.seconds, room.tone);
      const cg = this.ac.createGain();
      cg.gain.value = immediate ? 1 : 0;
      this.reverbIn.connect(conv).connect(cg).connect(this.reverbOut);
      if (!immediate) cg.gain.setTargetAtTime(1, now, 0.25);
      const old = this.convolver;
      const oldGain = this.convolverGain;
      if (old && oldGain) {
        oldGain.gain.setTargetAtTime(0, now, 0.25);
        setTimeout(() => {
          try {
            this.reverbIn.disconnect(old);
            old.disconnect();
            oldGain.disconnect();
          } catch {
            /* already gone */
          }
        }, 2500);
      }
      this.convolver = conv;
      this.convolverGain = cg;
    }
    this.setBed(room.bed, now);
  }

  setDelayWet(wet: number, t: number): void {
    this.delayIn.gain.setTargetAtTime(wet * 4, t, 0.3);
  }

  private setBed(bed: Bed, t: number): void {
    if (bed === this.bed && t > 0) return;
    this.bed = bed;
    const f = this.bedFilter;
    const set = (p: AudioParam, v: number): void => {
      p.setTargetAtTime(v, t, 0.6);
    };
    switch (bed) {
      case 'city': // low, distant hum
        f.type = 'lowpass';
        set(f.frequency, 320);
        set(this.bedLfoDepth.gain, 60);
        this.bedLfo.frequency.setValueAtTime(0.05, t);
        set(this.bedGain.gain, 0.09);
        set(this.crackleGain.gain, 0);
        break;
      case 'coast': // surf: a slow swell sweeping the band
        f.type = 'bandpass';
        set(f.frequency, 900);
        set(this.bedLfoDepth.gain, 650);
        this.bedLfo.frequency.setValueAtTime(0.075, t);
        set(this.bedGain.gain, 0.07);
        set(this.crackleGain.gain, 0);
        break;
      case 'room': // room tone and a needle's crackle
        f.type = 'lowpass';
        set(f.frequency, 900);
        set(this.bedLfoDepth.gain, 0);
        set(this.bedGain.gain, 0.018);
        set(this.crackleGain.gain, 0.16);
        break;
      case 'road': // wind
        f.type = 'bandpass';
        set(f.frequency, 650);
        set(this.bedLfoDepth.gain, 380);
        this.bedLfo.frequency.setValueAtTime(0.11, t);
        set(this.bedGain.gain, 0.055);
        set(this.crackleGain.gain, 0);
        break;
      default: // before question 2: a faint wash of air
        f.type = 'bandpass';
        set(f.frequency, 2400);
        set(this.bedLfoDepth.gain, 400);
        this.bedLfo.frequency.setValueAtTime(0.06, t);
        set(this.bedGain.gain, 0.02);
        set(this.crackleGain.gain, 0);
    }
  }

  /**
   * A layer has just joined the loop: bring its bus in over a couple of
   * seconds instead of at full level, so no answer makes the track jump.
   */
  swell(bus: GainNode, t: number, seconds = 2.2): void {
    const p = bus.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(0.15, t);
    p.linearRampToValueAtTime(1, t + seconds);
  }

  setBedLevel(scale: number, t: number): void {
    this.fx.gain.setTargetAtTime(scale, t, 0.5);
  }

  setMuted(muted: boolean, t: number): void {
    this.mute.gain.cancelScheduledValues(t);
    this.mute.gain.setTargetAtTime(muted ? 0 : 1, t, 0.008);
  }

  /**
   * Ramp the master volume. Pass `from` when the ramp starts in the future,
   * since the param's current value is not its value at that time.
   */
  fadeMaster(to: number, t: number, seconds: number, from?: number): void {
    const p = this.master.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(from ?? p.value, t);
    p.linearRampToValueAtTime(to, t + seconds);
  }
}
