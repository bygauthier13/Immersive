/**
 * The track player.
 *
 * The track is the producer's own: fifteen question sections and the
 * transitions between some of them, bounced from one session at one tempo.
 * During the questionnaire the current section loops; answering a question
 * queues the next section for the end of the current loop, so the music
 * always moves on a phrase boundary, never mid-bar. The reveal plays the
 * finished master itself (the same file the listener can download).
 *
 * All timing comes from the AudioContext clock: a Worker ticks every 25 ms
 * (it isn't throttled in background tabs) and each tick schedules anything
 * due within the lookahead. Sections are scheduled by bar count, never by
 * file length, so a loop cannot drift.
 */
import { EDITION } from '../edition';
import { Sfx } from './sfx';
import { Analysis, type AudioFrame, type BeatGrid } from './analysis';

export type { AudioFrame } from './analysis';

export interface PartInfo {
  id: string;
  file: string;
  kind: 'question' | 'transition';
  question?: number;
  after?: number;
  bars: number;
  /** Seconds from the start of the whole track. */
  start: number;
  rate: number;
  /** Encoder delay, in samples at `rate` (trimmed by some browsers, not others). */
  delay: number;
  /** True length in samples at `rate`, without encoder delay or padding. */
  length: number;
}

export interface Manifest {
  id: string;
  title: string | null;
  key: string | null;
  bpm: number;
  bar: number;
  parts: PartInfo[];
  full: { file: string; seconds: number; bytes: number } | null;
}

export type PlayerEvent =
  /** A new part (not a repeat) will start at `time` on the context clock. */
  | { type: 'part'; part: number; time: number }
  | { type: 'song'; state: 'playing' | 'paused' | 'ended' }
  | { type: 'interrupted' };

interface Voice {
  part: number;
  src: AudioBufferSourceNode;
  gain: GainNode;
  start: number;
  end: number;
}
interface Loaded {
  buffer: AudioBuffer;
  /** Where the music starts inside the decoded buffer (encoder delay). */
  offset: number;
}

const LOOKAHEAD = 0.2;
const LEVEL = 0.9;
const WORKER_SRC = `let id=null;onmessage=e=>{if(e.data==='start'){if(id)clearInterval(id);id=setInterval(()=>postMessage(0),25)}else{clearInterval(id);id=null}}`;

export async function loadManifest(url: string): Promise<Manifest | null> {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) return null;
    const m = (await r.json()) as Manifest;
    return m.parts?.length ? m : null;
  } catch {
    return null;
  }
}

export class Player {
  readonly bar: number;
  readonly sfx: Sfx;
  onEvent: (e: PlayerEvent) => void = () => {};

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private analysis: Analysis | null = null;
  private worker: Worker | null = null;
  private timer: number | null = null;

  private cache = new Map<number, Loaded>();
  private loading = new Map<number, Promise<Loaded | null>>();
  private chain: Promise<unknown> = Promise.resolve();
  private voices: Voice[] = [];

  private mode: 'idle' | 'loop' | 'song' = 'idle';
  private cur = -1;
  private iterStart = 0;
  private pending: Voice | null = null;
  private queue: number[] = [];
  private finishing = false;
  private finishedAt = 0;
  private muted = false;

  private audio: HTMLAudioElement | null = null;
  private audioNode: MediaElementAudioSourceNode | null = null;

  constructor(
    readonly manifest: Manifest,
    private readonly base: string,
  ) {
    this.bar = manifest.bar;
    this.sfx = new Sfx(() => this.grid(), EDITION.sfxSamples);
  }

  static supported(): boolean {
    return typeof window !== 'undefined' && ('AudioContext' in window || 'webkitAudioContext' in window);
  }

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }
  get looping(): boolean {
    return this.mode === 'loop';
  }
  get now(): number {
    return this.ctx?.currentTime ?? 0;
  }
  /** Output latency: how long after its scheduled time a sound is heard. */
  get latency(): number {
    const c = this.ctx as (AudioContext & { outputLatency?: number }) | null;
    return c ? (c.outputLatency || c.baseLatency || 0) : 0;
  }
  /** The part that plays under question `q`. */
  partFor(q: number): number {
    return this.manifest.parts.findIndex((p) => p.kind === 'question' && p.question === q);
  }
  /** The transition between question `q` and the next, if there is one. */
  transitionAfter(q: number): number {
    return this.manifest.parts.findIndex((p) => p.kind === 'transition' && p.after === q);
  }
  partOf(i: number): PartInfo | undefined {
    return this.manifest.parts[i];
  }
  get currentPart(): number {
    return this.cur;
  }

  /** From a user gesture: create or resume the AudioContext. */
  async unlock(): Promise<boolean> {
    if (!this.ctx) {
      const Ctor: typeof AudioContext =
        window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';
      const ctx = new Ctor({ latencyHint: 'interactive' });
      this.ctx = ctx;
      ctx.addEventListener('statechange', () => {
        const s = ctx.state as string;
        if ((s === 'suspended' || s === 'interrupted') && this.mode !== 'idle' && !this.pausing) this.onEvent({ type: 'interrupted' });
      });
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : LEVEL;
      // A gentle safety limiter: overlapping sections and interface notes
      // must never clip, but the producer's master is left alone otherwise.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;
      this.music = ctx.createGain();
      // Two taps for the picture: the full output, and its low end alone
      // (for the kick). Neither reaches the speakers.
      const analyser = ctx.createAnalyser();
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 110;
      lowpass.Q.value = 0.7;
      const lowTap = ctx.createAnalyser();
      this.analysis = new Analysis(analyser, lowTap, ctx.sampleRate);
      this.music.connect(this.master);
      this.master.connect(limiter).connect(ctx.destination);
      this.master.connect(analyser);
      this.master.connect(lowpass).connect(lowTap);
      this.sfx.attach(ctx, this.master);
    }
    try {
      await this.ctx.resume();
    } catch {
      /* reported below */
    }
    return this.ctx.state === 'running';
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.sfx.muted = muted;
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(muted ? 0 : LEVEL, now, 0.012);
  }

  // ── Loading ───────────────────────────────────────────────────────────

  /** Fetch and decode a part (one at a time, so phones don't spike). */
  load(i: number): Promise<Loaded | null> {
    const hit = this.cache.get(i);
    if (hit) return Promise.resolve(hit);
    const busy = this.loading.get(i);
    if (busy) return busy;
    const p = this.manifest.parts[i];
    if (!p || !this.ctx) return Promise.resolve(null);
    const ctx = this.ctx;
    const job = this.chain.then(async (): Promise<Loaded | null> => {
      try {
        const r = await fetch(this.base + p.file);
        if (!r.ok) throw new Error(`${r.status}`);
        const buffer = await ctx.decodeAudioData(await r.arrayBuffer());
        // Some browsers trim the encoder delay, some don't. Compare the
        // decoded length with the true length to know which happened.
        const expected = (p.length / p.rate) * buffer.sampleRate;
        const untrimmed = buffer.length - expected > (p.delay / p.rate) * buffer.sampleRate * 0.5;
        const loaded = { buffer, offset: untrimmed ? p.delay / p.rate : 0 };
        this.cache.set(i, loaded);
        return loaded;
      } catch (err) {
        console.warn(`Couldn’t load ${p.file}`, err);
        return null;
      } finally {
        this.loading.delete(i);
      }
    });
    this.chain = job;
    this.loading.set(i, job);
    return job;
  }

  /** Keep what's playing and what's next; let the rest go. */
  private prune(keep: number[]): void {
    const live = new Set([...keep, this.cur, ...this.queue, ...this.voices.map((v) => v.part)]);
    for (const k of [...this.cache.keys()]) if (!live.has(k) && this.cache.size > 5) this.cache.delete(k);
  }

  private preloadAround(part: number): void {
    const next = [part, part + 1, part + 2].filter((i) => i < this.manifest.parts.length);
    this.prune(next);
    for (const i of next) void this.load(i);
  }

  // ── Questionnaire ─────────────────────────────────────────────────────

  /** Start looping question `q`'s section. Resolves with its start time. */
  async startAt(q: number): Promise<number | null> {
    if (!this.ctx) return null;
    this.stopSong();
    const part = this.partFor(q);
    const loaded = await this.load(part);
    if (!loaded || !this.ctx) return null;
    this.killAll(this.ctx.currentTime, 0.03);
    const t = this.ctx.currentTime + 0.08;
    this.mode = 'loop';
    this.cur = part;
    this.iterStart = t;
    this.queue = [];
    this.finishing = false;
    this.pending = null;
    this.play(part, t, 0);
    this.onEvent({ type: 'part', part, time: t });
    this.preloadAround(part);
    this.startClock();
    return t;
  }

  /**
   * Move on to question `q` at the end of the current loop (through the
   * transition, if one sits in between). Returns when the question's own
   * section is expected to start.
   */
  advance(q: number): number | null {
    if (!this.ctx || this.mode !== 'loop') return null;
    const target = this.partFor(q);
    if (target === this.cur && !this.queue.length) return this.iterStart;
    const prevQ = this.partOf(this.cur)?.question;
    const t = prevQ !== undefined && q === prevQ + 1 ? this.transitionAfter(prevQ) : -1;
    this.queue = t >= 0 ? [t, target] : [target];
    this.finishing = false;
    for (const i of this.queue) void this.load(i);
    void this.load(target + 1);
    this.cancelPendingRepeat();
    let at = this.boundary();
    if (t >= 0) at += this.manifest.parts[t].bars * this.bar;
    return at;
  }

  /** After the last question: play out the current loop, then stop. */
  finish(): number | null {
    if (!this.ctx || this.mode !== 'loop') return null;
    this.queue = [];
    this.finishing = true;
    this.cancelPendingRepeat();
    this.finishedAt = this.boundary();
    return this.finishedAt;
  }

  /**
   * Switch to question `q` at the next bar line, keeping the place in the
   * phrase (going back, or catching up after the sound was off).
   */
  async jump(q: number): Promise<void> {
    if (!this.ctx) return;
    const target = this.partFor(q);
    if (this.mode !== 'loop') {
      await this.startAt(q);
      return;
    }
    if (target === this.cur && !this.queue.length && !this.finishing) return;
    const loaded = await this.load(target);
    if (!loaded || !this.ctx) return;
    this.queue = [];
    this.finishing = false;
    this.killVoice(this.pending, 0);
    this.pending = null;
    const now = this.ctx.currentTime;
    const n = Math.max(1, Math.ceil((now + 0.06 - this.iterStart) / this.bar));
    const at = this.iterStart + n * this.bar;
    const into = n % this.manifest.parts[target].bars;
    this.killAll(at, 0.02);
    this.cur = target;
    this.iterStart = at - into * this.bar;
    this.play(target, at, into * this.bar);
    this.onEvent({ type: 'part', part: target, time: at });
    this.preloadAround(target);
  }

  /** When the current loop iteration (or the scheduled repeat) ends. */
  private boundary(): number {
    if (this.pending) return this.pending.start + this.manifest.parts[this.pending.part].bars * this.bar;
    return this.iterStart + this.manifest.parts[this.cur].bars * this.bar;
  }

  /** A repeat already scheduled for the boundary can still be called off. */
  private cancelPendingRepeat(): void {
    const p = this.pending;
    if (!p || !this.ctx || p.part !== this.cur) return;
    if (p.start - this.ctx.currentTime > 0.03) {
      this.killVoice(p, 0);
      this.pending = null;
    }
  }

  // ── Reveal: the finished master ───────────────────────────────────────

  get songDuration(): number {
    return this.audio?.duration && Number.isFinite(this.audio.duration) ? this.audio.duration : this.manifest.full?.seconds ?? 0;
  }
  get songPosition(): number {
    return this.audio?.currentTime ?? 0;
  }
  get songPlaying(): boolean {
    return !!this.audio && !this.audio.paused && !this.audio.ended;
  }
  get fullUrl(): string | null {
    return this.manifest.full ? this.base + this.manifest.full.file : null;
  }

  /**
   * Play the whole track from the start (or resume it). `src` is where to
   * play it from: the app passes a local copy (a blob: URL) once it has
   * fetched the file, so playback and the download share one fetch.
   */
  async playSong(fromStart: boolean, src = this.fullUrl): Promise<boolean> {
    if (!this.ctx || !this.master || !src) return false;
    if (this.mode === 'loop') this.killAll(this.ctx.currentTime, 0.4);
    this.mode = 'song';
    this.pending = null;
    this.queue = [];
    if (!this.audio) {
      const a = new Audio();
      a.preload = 'auto';
      a.addEventListener('ended', () => this.onEvent({ type: 'song', state: 'ended' }));
      a.addEventListener('pause', () => !a.ended && this.onEvent({ type: 'song', state: 'paused' }));
      a.addEventListener('playing', () => this.onEvent({ type: 'song', state: 'playing' }));
      this.audio = a;
      try {
        this.audioNode = this.ctx.createMediaElementSource(a);
        this.audioNode.connect(this.music!);
      } catch {
        /* falls back to the element's own output */
      }
    }
    if (this.audio.src !== src) {
      this.audio.src = src;
      fromStart = true;
    }
    if (fromStart) this.audio.currentTime = 0;
    try {
      await this.audio.play();
      return true;
    } catch {
      return false;
    }
  }

  pauseSong(): void {
    this.audio?.pause();
  }

  private stopSong(): void {
    if (this.audio && !this.audio.paused) this.audio.pause();
  }

  // ── Pause (whole context) ─────────────────────────────────────────────

  private pausing = false;

  async pause(): Promise<void> {
    if (!this.ctx) return;
    if (this.mode === 'song') return this.pauseSong();
    this.pausing = true;
    await this.ctx.suspend().catch(() => {});
    this.pausing = false;
  }

  async resume(): Promise<boolean> {
    if (!this.ctx) return false;
    const ok = await this.unlock();
    if (ok && this.mode === 'song' && this.audio?.paused && !this.audio.ended) await this.audio.play().catch(() => {});
    return ok;
  }

  // ── Visuals ───────────────────────────────────────────────────────────

  /** What is playing right now, as numbers for the picture (see analysis.ts). */
  frame(): AudioFrame | null {
    if (!this.analysis) return null;
    const playing = this.ready && !this.muted && (this.mode === 'loop' || this.songPlaying);
    return this.analysis.read(playing, playing ? this.beatGrid() : null);
  }

  /**
   * Where the music is on its beat grid. Every section starts on a bar of
   * one continuous grid, and the full track is bounced from bar 1, so the
   * position is exact; the listener is `latency` behind it (less ~25 ms for
   * the frame to reach the screen).
   */
  private beatGrid(): BeatGrid | null {
    const beat = this.bar / 4;
    const lag = Math.max(0, this.latency - 0.025) / beat;
    if (this.mode === 'loop' && this.cur >= 0) return { pos: (this.ctx!.currentTime - this.iterStart) / beat, lag };
    if (this.mode === 'song' && this.audio) return { pos: this.audio.currentTime / beat, lag };
    return null;
  }

  /** Position in the current loop, 0–1 (for the waiting line). */
  loopPhase(): number {
    if (!this.ctx || this.mode !== 'loop' || this.cur < 0) return 0;
    const len = this.manifest.parts[this.cur].bars * this.bar;
    return Math.min(1, Math.max(0, (this.ctx.currentTime - this.iterStart) / len));
  }

  // ── Reset ─────────────────────────────────────────────────────────────

  reset(): void {
    if (this.ctx) this.killAll(this.ctx.currentTime, 0.08);
    this.pending = null;
    this.queue = [];
    this.finishing = false;
    this.mode = 'idle';
    this.cur = -1;
    this.stopSong();
    if (this.audio) this.audio.currentTime = 0;
    this.stopClock();
  }

  async dispose(): Promise<void> {
    this.reset();
    this.worker?.terminate();
    this.worker = null;
    await this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  // ── Internals ─────────────────────────────────────────────────────────

  /** The bar grid interface notes snap to (null when nothing loops). */
  private grid(): { origin: number; bar: number } | null {
    return this.mode === 'loop' ? { origin: this.iterStart, bar: this.bar } : null;
  }

  private play(part: number, at: number, into: number): Voice | null {
    const ctx = this.ctx!;
    const loaded = this.cache.get(part);
    if (!loaded) return null;
    const src = ctx.createBufferSource();
    src.buffer = loaded.buffer;
    const gain = ctx.createGain();
    src.connect(gain).connect(this.music!);
    const offset = loaded.offset + into;
    src.start(at, offset);
    const v: Voice = { part, src, gain, start: at, end: at + loaded.buffer.duration - offset };
    src.onended = () => {
      try {
        gain.disconnect();
      } catch {
        /* already gone */
      }
      this.voices = this.voices.filter((x) => x !== v);
    };
    this.voices.push(v);
    return v;
  }

  private killVoice(v: Voice | null, fade: number, at?: number): void {
    if (!v || !this.ctx) return;
    const t = Math.max(at ?? this.ctx.currentTime, this.ctx.currentTime);
    try {
      if (fade > 0 && t >= v.start) {
        v.gain.gain.setValueAtTime(v.gain.gain.value, t);
        v.gain.gain.linearRampToValueAtTime(0, t + fade);
        v.src.stop(t + fade + 0.01);
      } else if (t < v.start) {
        v.src.stop(); // never started: never will
      } else v.src.stop(t);
    } catch {
      /* already stopped */
    }
  }

  private killAll(at: number, fade: number): void {
    for (const v of this.voices) if (v.end > at) this.killVoice(v, fade, at);
  }

  private tick = (): void => {
    const ctx = this.ctx;
    if (!ctx || this.mode !== 'loop' || this.cur < 0) return;
    const now = ctx.currentTime;
    const end = this.iterStart + this.manifest.parts[this.cur].bars * this.bar;

    if (!this.pending && now + LOOKAHEAD >= end) {
      if (this.finishing && !this.queue.length) {
        // The last loop plays out; nothing follows it.
        if (now >= end) {
          this.mode = 'idle';
          this.stopClock();
        }
        return;
      }
      let next: number | null = null;
      if (this.queue.length && this.cache.has(this.queue[0])) next = this.queue[0];
      else if (this.cache.has(this.cur)) next = this.cur; // next part not loaded yet: loop once more
      if (next !== null) {
        this.pending = this.play(next, end, 0);
        if (next !== this.cur) this.onEvent({ type: 'part', part: next, time: end });
      }
    }
    if (this.pending && now >= this.pending.start) {
      if (this.pending.part !== this.cur) {
        this.queue.shift();
        this.preloadAround(this.pending.part);
      }
      this.cur = this.pending.part;
      this.iterStart = this.pending.start;
      this.pending = null;
    }
  };

  private startClock(): void {
    if (this.worker || this.timer !== null) {
      this.worker?.postMessage('start');
      return;
    }
    try {
      const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
      this.worker = new Worker(url);
      URL.revokeObjectURL(url);
      this.worker.onmessage = this.tick;
      this.worker.postMessage('start');
    } catch {
      this.timer = window.setInterval(this.tick, 25);
    }
  }

  private stopClock(): void {
    this.worker?.postMessage('stop');
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }
}
