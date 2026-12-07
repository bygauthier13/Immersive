/**
 * Interface notes: hovering, choosing, sliding and typing each play a quiet
 * note in F minor, snapped to the track's grid so they land in the groove.
 *
 * Every pitch comes from LADDER (F minor pentatonic plus the 9th), so no
 * gesture can play a wrong note. Notes are rate-limited and capped, and
 * nothing sounds while muted.
 *
 * An edition can bring its own one-shot samples: once they have loaded they
 * replace the synth, each retuned to the note the gesture asks for, taking
 * turns at random (never the same one twice running), all at one level.
 */
import { LADDER, mtof } from './theory';
import { typingNote } from './text';

/** Option notes, low to high: F4 A♭4 B♭4 C5 E♭5 F5. */
const OPTION = [65, 68, 70, 72, 75, 77];
const SILENT = 0.0001;
const MAX_VOICES = 8;
/** Level of every sample note: the samples are matched in loudness offline. */
const SAMPLE_LEVEL = 0.4;
/** A sample note is faded out by then, so fast typing doesn't pile up. */
const SAMPLE_TAIL = 0.9;

type Grid = { origin: number; bar: number } | null;
type Sample = { buf: AudioBuffer; root: number };

export class Sfx {
  muted = false;
  private ac: AudioContext | null = null;
  private dry: GainNode | null = null;
  private send: GainNode | null = null;
  private last = new Map<string, number>();
  private ends: number[] = [];
  private rung = -1;
  private samples: Sample[] = [];
  private lastSample = -1;

  constructor(
    private readonly grid: () => Grid,
    private readonly sources: ReadonlyArray<{ url: string; root: number }> = [],
  ) {}

  attach(ac: AudioContext, out: AudioNode): void {
    this.ac = ac;
    this.dry = ac.createGain();
    this.dry.gain.value = 1;
    this.dry.connect(out);
    // A soft dotted-eighth echo, so single notes feel part of the room.
    this.send = ac.createGain();
    this.send.gain.value = 0.22;
    const delay = ac.createDelay(1);
    delay.delayTime.value = 0.346;
    const fb = ac.createGain();
    fb.gain.value = 0.3;
    const tone = ac.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 3200;
    this.send.connect(delay).connect(tone).connect(fb).connect(delay);
    tone.connect(out);
    void this.load(ac);
  }

  /** Fetch and decode the edition's samples; until then (or if they fail) the synth plays. */
  private async load(ac: AudioContext): Promise<void> {
    const loaded = await Promise.all(
      this.sources.map(async ({ url, root }): Promise<Sample | null> => {
        try {
          const res = await fetch(url);
          if (!res.ok) return null;
          return { buf: await ac.decodeAudioData(await res.arrayBuffer()), root };
        } catch {
          return null;
        }
      }),
    );
    this.samples = loaded.filter((x): x is Sample => x !== null);
  }

  /** Pointer over an option (mouse only) or keyboard focus. */
  hover(i: number): void {
    const t = this.slot('hover', 0.07);
    if (t === null) return;
    if (this.samples.length) this.sample(t, OPTION[i % OPTION.length], 0.35);
    else this.felt(t, OPTION[i % OPTION.length], 0.11, 0.1);
  }

  /** An option chosen: the same note, fuller, with its octave. */
  select(i: number): void {
    const t = this.slot('select', 0.06);
    if (t === null) return;
    const m = OPTION[i % OPTION.length];
    if (this.samples.length) return this.sample(t, m, 0.8);
    this.bell(t, m + 12, 0.07, 0.5);
    this.felt(t, m, 0.2, 0.25);
  }

  /** The slider crosses a rung of the ladder. */
  slide(value: number): void {
    const rung = Math.round((Math.max(0, Math.min(100, value)) / 100) * (LADDER.length - 1));
    if (rung === this.rung) return;
    this.rung = rung;
    const t = this.slot('slide', 0.045);
    if (t === null) return;
    if (this.samples.length) this.sample(t, LADDER[rung], 0.35);
    else this.felt(t, LADDER[rung], 0.14, 0.12);
  }

  resetSlide(): void {
    this.rung = -1;
  }

  /** One typed character (letters, digits and a little punctuation). */
  key(ch: string): void {
    const note = typingNote(ch);
    if (!note) return;
    const t = this.slot('key', 0.055);
    if (t === null) return;
    if (this.samples.length) return this.sample(t, note.midi, 0.35);
    const v = note.velocity;
    if (note.timbre === 'bell') this.bell(t, note.midi, 0.1 * v, 0.6);
    else if (note.timbre === 'low') this.keys(t, note.midi, 0.2 * v);
    else if (note.timbre === 'tick') this.felt(t, note.midi, 0.08 * v, 0.05);
    else this.felt(t, note.midi, 0.16 * v, 0.06);
  }

  /** An answer sent: a short rising fourth, C to F. */
  sent(): void {
    const t = this.slot('sent', 0.2);
    if (t === null) return;
    const step = this.grid() ? this.grid()!.bar / 16 : 0.115;
    if (this.samples.length) {
      this.sample(t, 72, 0.6);
      this.sample(t + step, 77, 0.8);
      return;
    }
    this.felt(t, 72, 0.16, 0.08);
    this.felt(t + step, 77, 0.18, 0.2);
    this.bell(t + step, 89, 0.04, 0.4);
  }

  // ── Internals ──

  /**
   * One of the samples (any but the last one played) at `midi`. It keeps the
   * note's name but takes the octave nearest its recording, so none is
   * stretched by more than half an octave. Same level every time.
   */
  private sample(t: number, midi: number, wet: number): void {
    const ac = this.ac!;
    const n = this.samples.length;
    let i = n > 1 ? Math.floor(Math.random() * (n - 1)) : 0;
    if (n > 1 && i >= this.lastSample && this.lastSample >= 0) i++;
    this.lastSample = i;
    const s = this.samples[i];
    let shift = midi - s.root;
    shift -= 12 * Math.round(shift / 12);
    const rate = 2 ** (shift / 12);
    const end = t + Math.min(s.buf.duration / rate, SAMPLE_TAIL);
    this.ends.push(end);
    const src = ac.createBufferSource();
    src.buffer = s.buf;
    src.playbackRate.value = rate;
    const g = ac.createGain();
    g.gain.setValueAtTime(SAMPLE_LEVEL, t);
    g.gain.setValueAtTime(SAMPLE_LEVEL, end - 0.12);
    g.gain.linearRampToValueAtTime(0, end);
    src.connect(g);
    this.out(g, wet);
    src.start(t);
    src.stop(end + 0.01);
    src.onended = () => {
      src.disconnect();
      g.disconnect();
    };
  }

  /** Next slot on the 32nd-note grid, or null if rate-limited / capped / muted. */
  private slot(kind: string, gap: number): number | null {
    const ac = this.ac;
    if (!ac || this.muted || ac.state !== 'running') return null;
    const now = ac.currentTime;
    this.ends = this.ends.filter((e) => e > now);
    if (this.ends.length >= MAX_VOICES) return null;
    const g = this.grid();
    let t = now + 0.005;
    if (g) {
      const step = g.bar / 32;
      t = g.origin + Math.ceil((now + 0.008 - g.origin) / step) * step;
    }
    if (t - (this.last.get(kind) ?? -1) < gap) return null;
    this.last.set(kind, t);
    return t;
  }

  private out(g: GainNode, wet: number): void {
    g.connect(this.dry!);
    if (wet > 0) {
      const s = this.ac!.createGain();
      s.gain.value = wet;
      g.connect(s).connect(this.send!);
    }
  }

  private osc(type: OscillatorType, freq: number, t: number, stop: number): OscillatorNode {
    const o = this.ac!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.start(t);
    o.stop(stop);
    o.onended = () => o.disconnect();
    return o;
  }

  private env(t: number, peak: number, decay: number): GainNode {
    const g = this.ac!.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(SILENT, t + 0.004 + decay);
    return g;
  }

  /** Soft felt-piano pluck. */
  private felt(t: number, midi: number, vel: number, dur: number): void {
    const f = mtof(midi);
    const ring = 0.4 + dur * 0.5;
    const end = t + ring + 0.05;
    this.ends.push(end);
    const lp = this.ac!.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + 0.3);
    const g = this.env(t, vel, ring);
    this.osc('triangle', f, t, end).connect(lp);
    const h = this.ac!.createGain();
    h.gain.value = 0.22;
    this.osc('sine', f * 2, t, end).connect(h).connect(lp);
    lp.connect(g);
    this.out(g, 0.6);
  }

  /** Glassy FM bell. */
  private bell(t: number, midi: number, vel: number, ring: number): void {
    const f = mtof(midi);
    const end = t + ring + 0.05;
    this.ends.push(end);
    const mod = this.osc('sine', f * 3.5, t, end);
    const depth = this.ac!.createGain();
    depth.gain.setValueAtTime(f * 1.4, t);
    depth.gain.exponentialRampToValueAtTime(f * 0.05, t + ring * 0.7);
    const car = this.osc('sine', f, t, end);
    mod.connect(depth).connect(car.frequency);
    const g = this.env(t, vel, ring);
    car.connect(g);
    this.out(g, 1);
  }

  /** Soft electric-piano tone (full stops and commas). */
  private keys(t: number, midi: number, vel: number): void {
    const f = mtof(midi);
    const ring = 0.9;
    const end = t + ring + 0.05;
    this.ends.push(end);
    const mod = this.osc('sine', f, t, end);
    const depth = this.ac!.createGain();
    depth.gain.setValueAtTime(f * 1.2, t);
    depth.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.4);
    const car = this.osc('sine', f, t, end);
    mod.connect(depth).connect(car.frequency);
    const g = this.env(t, vel, ring);
    car.connect(g);
    this.out(g, 0.5);
  }
}
