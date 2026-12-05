/**
 * Listens to what is actually playing (after the mute) and turns it into a
 * few numbers the picture can follow:
 *  - kick hits. A low-passed copy of the output shows each kick as a sharp
 *    rise of its peak. But a kick's body rises ~40 ms after its click, and
 *    the listener hears the output later still, so when the beat grid is
 *    known the pulse is fired on the grid, at the moment the beat is heard,
 *    and detection only says whether the kick is there (see BeatLock);
 *  - bass, mids and highs, each scaled against its own recent range so a
 *    quiet intro still moves and a full drop doesn't saturate;
 *  - overall loudness, slow, so the light can grow with the track;
 *  - a spectrum of log-spaced bands for visualisers: each band moves within
 *    its own recent range, weighted by how loud it is against the rest, so
 *    a mastered low end doesn't sit pinned at the top.
 *
 * Computed at most once per animation frame however many readers ask.
 */
export interface AudioFrame {
  /** Something audible is playing. */
  playing: boolean;
  /** Overall loudness, 0–1, slow. */
  level: number;
  /** Kick envelope: jumps on a hit, then decays (0–1). */
  kick: number;
  /** True on the frame a kick lands. */
  hit: boolean;
  /** Band energies, 0–1, each against its own recent range. */
  bass: number;
  mid: number;
  high: number;
  /** Log-spaced bands from 35 Hz to 14 kHz, 0–1, for visualisers. */
  bands: Float32Array;
}

export const BANDS = 48;

/** Where the music is on its beat grid (from the player). */
export interface BeatGrid {
  /** Position in beats of what is being rendered now (any integer offset). */
  pos: number;
  /** How far behind that the listener is, in beats. */
  lag: number;
}
const F_LO = 35;
const F_HI = 14000;
/** Spectral tilt added per octave, so the top end reads beside the bass. */
const TILT_DB = 4.5;

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * A forgetting range, so each band is read against its own last few
 * seconds: it widens at once and closes in over ~2 s. A steady band reads
 * low; what pumps with the kick swings through the whole range each beat.
 */
class Range {
  lo = 1;
  hi = 0;
  feed(v: number, dt: number): number {
    const k = 1 - Math.exp(-dt * 0.5);
    this.lo = v < this.lo ? v : this.lo + (v - this.lo) * k;
    this.hi = v > this.hi ? v : this.hi + (v - this.hi) * k;
    const span = Math.max(0.12, this.hi - this.lo);
    return clamp((v - this.lo) / span);
  }
}

export class Analysis {
  private spec: Float32Array<ArrayBuffer>;
  private wave: Float32Array<ArrayBuffer>;
  private low: Float32Array<ArrayBuffer>;
  private binHz: number;
  /** Per band: fractional bin range [x0, x1] and the tilt to add. */
  private edges: Array<[number, number]> = [];
  private tilt = new Float32Array(BANDS);
  private raw = new Float32Array(BANDS);
  private bandHi = new Float32Array(BANDS).fill(-200);
  private bandLo = new Float32Array(BANDS).fill(100);
  private top = -60;
  private bands = new Float32Array(BANDS);
  private out: AudioFrame;
  private at = 0;
  // Kick
  private env: number[] = [0, 0, 0];
  private hitRef = 0.1;
  private lastHit = -1e9;
  private kick = 0;
  private level = 0;
  private ranges = { bass: new Range(), mid: new Range(), high: new Range() };
  private smooth = { bass: 0, mid: 0, high: 0 };
  private lock = new BeatLock();
  // Where there is no kick (the intro), the plucks and stabs lead instead.
  private soft = new BeatLock();
  private softEnv: number[] = [0, 0, 0];
  private softRef = 0.05;
  private softLast = -1e9;

  /**
   * `main` hears the full output; `lowTap` hears it through a low-pass
   * (~110 Hz), for the kick.
   */
  constructor(
    private readonly main: AnalyserNode,
    private readonly lowTap: AnalyserNode,
    sampleRate: number,
  ) {
    main.fftSize = 4096;
    main.smoothingTimeConstant = 0.3;
    lowTap.fftSize = 1024; // ~21 ms: a full cycle of the lowest kick partials
    this.spec = new Float32Array(main.frequencyBinCount);
    this.wave = new Float32Array(main.fftSize);
    this.low = new Float32Array(lowTap.fftSize);
    this.binHz = sampleRate / main.fftSize;
    const lo = Math.log(F_LO);
    const hi = Math.log(F_HI);
    for (let i = 0; i < BANDS; i++) {
      const f0 = Math.exp(lo + ((hi - lo) * i) / BANDS);
      const f1 = Math.exp(lo + ((hi - lo) * (i + 1)) / BANDS);
      this.edges.push([f0 / this.binHz, f1 / this.binHz]);
      this.tilt[i] = TILT_DB * Math.log2(Math.sqrt(f0 * f1) / 120);
    }
    this.out = { playing: false, level: 0, kick: 0, hit: false, bass: 0, mid: 0, high: 0, bands: this.bands };
  }

  /**
   * Read the current frame (`playing` false: everything settles to rest).
   * With a `grid`, kick pulses land on the beat as heard.
   */
  read(playing: boolean, grid: BeatGrid | null = null): AudioFrame {
    const now = performance.now();
    if (now - this.at < 8) return this.out;
    const dt = Math.min(0.1, (now - this.at) / 1000 || 0.016);
    this.at = now;
    const o = this.out;
    o.hit = false;
    if (!playing) {
      this.kick *= Math.exp(-dt * 6);
      this.level *= Math.exp(-dt * 3);
      for (let i = 0; i < BANDS; i++) this.bands[i] *= Math.exp(-dt * 8);
      this.env = [0, 0, 0];
      this.softEnv = [0, 0, 0];
      this.lock.reset();
      this.soft.reset();
      o.playing = false;
      o.kick = this.kick;
      o.level = this.level;
      o.bass = o.mid = o.high = 0;
      return o;
    }

    const det = this.readKick(now, dt);
    this.main.getFloatFrequencyData(this.spec);
    this.main.getFloatTimeDomainData(this.wave);
    const onset = this.readOnset(now, dt);
    this.kick *= Math.exp(-dt * 6.5);
    if (grid) {
      const fire = this.lock.step(grid, det);
      const soft = this.soft.step(grid, onset);
      if (fire > 0) {
        this.kick = Math.max(this.kick, fire);
        o.hit = true;
      } else if (det > 0 && this.lock.offBeat) {
        // Between beats (a bass note, a fill): a smaller push, no ring.
        this.kick = Math.max(this.kick, det * 0.45);
      } else if (!this.lock.active) {
        // No kick here: a softer pulse on the beats the plucks land on,
        // and a small push from every other pluck.
        if (soft > 0) {
          this.kick = Math.max(this.kick, soft * 0.5);
          o.hit = true;
        } else if (onset > 0) this.kick = Math.max(this.kick, onset * 0.25);
      }
    } else if (det > 0) {
      this.kick = Math.max(this.kick, det);
      o.hit = true;
    }

    // Bands against their own recent range, lightly smoothed.
    const k = Math.min(1, dt * 14);
    const s = this.smooth;
    s.bass += (this.ranges.bass.feed(this.meanDb(60, 250), dt) - s.bass) * k;
    s.mid += (this.ranges.mid.feed(this.meanDb(400, 2500), dt) - s.mid) * k;
    s.high += (this.ranges.high.feed(this.meanDb(5000, 14000), dt) - s.high) * k;

    // Loudness: RMS in dBFS, −42…−8 → 0…1, over ~0.4 s.
    let sum = 0;
    for (let i = 0; i < this.wave.length; i++) sum += this.wave[i] * this.wave[i];
    const db = 10 * Math.log10(sum / this.wave.length + 1e-12);
    this.level += (clamp((db + 42) / 34) - this.level) * Math.min(1, dt * 2.5);

    this.readBands(dt);

    o.playing = true;
    o.kick = this.kick;
    o.level = this.level;
    o.bass = s.bass;
    o.mid = s.mid;
    o.high = s.high;
    return o;
  }

  /**
   * A hit is a sharp rise of the low end: its peak over the last ~20 ms
   * clearly above the quietest of the last three frames, at least ~60 % of
   * recent hits, and not within 200 ms of the previous one (a 16th at
   * 130 BPM is 115 ms, so a kick and its own tail never count twice).
   * Returns the hit's strength (0.5–1), or 0.
   */
  private readKick(now: number, dt: number): number {
    this.lowTap.getFloatTimeDomainData(this.low);
    let p = 0;
    for (let i = 0; i < this.low.length; i++) {
      const a = Math.abs(this.low[i]);
      if (a > p) p = a;
    }
    const base = Math.min(this.env[0], this.env[1], this.env[2]);
    this.env.pop();
    this.env.unshift(p);
    // The floor keeps a quiet intro's low murmur from counting as kicks.
    this.hitRef = Math.max(0.1, this.hitRef * Math.exp(-dt * 0.12));
    if (p > base * 1.3 + 0.015 && p > this.hitRef * 0.6 && now - this.lastHit > 200) {
      this.lastHit = now;
      this.hitRef += (p - this.hitRef) * (p > this.hitRef ? 0.6 : 0.2);
      return Math.min(1, Math.max(0.5, p / this.hitRef));
    }
    return 0;
  }

  /**
   * Any sharp attack, full band: the peak of the newest ~20 ms against the
   * quietest of the last three frames. Returns its strength (0.5–1), or 0.
   */
  private readOnset(now: number, dt: number): number {
    const w = this.wave;
    let p = 0;
    for (let i = w.length - 1024; i < w.length; i++) {
      const a = Math.abs(w[i]);
      if (a > p) p = a;
    }
    const base = Math.min(this.softEnv[0], this.softEnv[1], this.softEnv[2]);
    this.softEnv.pop();
    this.softEnv.unshift(p);
    this.softRef = Math.max(0.05, this.softRef * Math.exp(-dt * 0.12));
    if (p > base * 1.4 + 0.01 && p > this.softRef * 0.5 && now - this.softLast > 150) {
      this.softLast = now;
      this.softRef += (p - this.softRef) * (p > this.softRef ? 0.6 : 0.2);
      return Math.min(1, Math.max(0.5, p / this.softRef));
    }
    return 0;
  }

  /** Mean level (dB) between two frequencies, mapped so ~80 dB spans 0–1. */
  private meanDb(hz0: number, hz1: number): number {
    const a = Math.max(1, Math.floor(hz0 / this.binHz));
    const b = Math.min(this.spec.length - 1, Math.ceil(hz1 / this.binHz));
    let s = 0;
    for (let i = a; i <= b; i++) s += Math.max(-120, this.spec[i]);
    return (s / (b - a + 1) + 100) / 80;
  }

  private readBands(dt: number): void {
    const sp = this.spec;
    let top = -200;
    for (let i = 0; i < BANDS; i++) {
      const [x0, x1] = this.edges[i];
      const a = Math.ceil(x0);
      const b = Math.min(sp.length - 1, Math.floor(x1));
      let m = -200;
      if (a <= b) {
        // Wide enough to hold whole bins: the loudest of them.
        for (let j = a; j <= b; j++) if (sp[j] > m) m = sp[j];
      } else {
        // Narrower than a bin (the low end): read between the two nearest.
        const x = (x0 + x1) / 2;
        const j = Math.floor(x);
        m = sp[j] + (sp[Math.min(sp.length - 1, j + 1)] - sp[j]) * (x - j);
      }
      const t = Math.max(-140, Number.isFinite(m) ? m : -140) + this.tilt[i];
      this.raw[i] = t;
      if (t > top) top = t;
      // Each band's own recent range: widens at once, narrows ~6 dB/s.
      this.bandHi[i] = t > this.bandHi[i] ? t : this.bandHi[i] - dt * 6;
      this.bandLo[i] = t < this.bandLo[i] ? t : this.bandLo[i] + dt * 6;
    }
    // The loudest band, held and released ~3 dB/s: the reference for all.
    this.top = top > this.top ? top : this.top - dt * 3;
    for (let i = 0; i < BANDS; i++) {
      const t = this.raw[i];
      // How loud this band is against the loudest (0 at 54 dB under).
      const shape = clamp((t - (this.top - 54)) / 54);
      // How far up its own recent range it is right now.
      const span = Math.max(12, this.bandHi[i] - this.bandLo[i]);
      const dance = clamp((t - this.bandLo[i]) / span);
      const v = shape * (0.3 + 0.7 * dance);
      const cur = this.bands[i];
      this.bands[i] = cur + (v - cur) * Math.min(1, dt * (v > cur ? 30 : 8));
    }
  }
}

/**
 * Puts kick pulses on the beat grid. Detection is late (a kick's low end
 * builds over ~40 ms) and early (the listener hears the output after the
 * analyser does), so it is only used to learn whether this stretch of the
 * track has a kick on the beat. While it does, each beat fires a pulse the
 * moment it is heard; the bar's downbeat a little harder. When the kick
 * drops out, the pulses fade within two beats; when it comes in, the first
 * one fires as soon as it is detected.
 */
class BeatLock {
  /** The last detection fell between beats. */
  offBeat = false;
  /** Detections are landing on the beat. */
  get active(): boolean {
    return this.presence > 0.35;
  }
  private n = 0; // beats heard so far (counter, survives grid re-anchoring)
  private prevPh = -1;
  private presence = 0;
  private strength = 0.8;
  private confirmed = -1e9;
  private fired = -1e9;

  reset(): void {
    this.prevPh = -1;
    this.presence = 0;
  }

  /** Returns a pulse strength when one should fire this frame, else 0. */
  step(g: BeatGrid, det: number): number {
    const heard = g.pos - g.lag;
    const hIdx = Math.floor(heard);
    const hPh = heard - hIdx;
    let out = 0;
    let crossed = false;
    if (this.prevPh >= 0 && hPh < this.prevPh - 0.5) {
      this.n++;
      crossed = true;
    }
    this.prevPh = hPh;
    this.offBeat = false;

    if (det > 0) {
      // Which heard beat does this detection belong to? Judged on the
      // rendered position (where the analyser is), as heard beats count.
      const rIdx = Math.floor(g.pos);
      const rPh = g.pos - rIdx;
      const ahead = rIdx - hIdx;
      const beat = rPh < 0.35 ? this.n + ahead : rPh > 0.85 ? this.n + ahead + 1 : null;
      if (beat === null) this.offBeat = true;
      else {
        this.strength += (det - this.strength) * 0.5;
        this.presence = Math.min(1, this.presence + 0.5);
        this.confirmed = Math.max(this.confirmed, beat);
        // Already heard and not pulsed (the kick just came in): pulse now.
        if (beat <= this.n && this.fired < beat) out = this.fire(beat, hIdx);
      }
    }
    if (crossed) {
      if (this.confirmed < this.n - 1) this.presence *= 0.5; // last beat had no kick
      if (this.active && this.fired < this.n) out = this.fire(this.n, hIdx);
    }
    return out;
  }

  private fire(beat: number, hIdx: number): number {
    this.fired = beat;
    const downbeat = ((hIdx % 4) + 4) % 4 === 0;
    return this.strength * Math.min(1, this.presence * 1.25) * (downbeat ? 1 : 0.86);
  }
}
