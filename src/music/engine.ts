/**
 * Real-time transport.
 *
 * Classic lookahead scheduling: a Worker ticks every 25 ms (it isn't throttled
 * like main-thread timers in background tabs), and each tick schedules every
 * sixteenth that falls within the next 150 ms on the AudioContext clock. All
 * timing therefore comes from one sample-accurate clock; the timer only has
 * to be roughly on time.
 */
import type { Arrangement } from './mapping';
import { Mixer } from './mixer';
import { PIECE_SECONDS, PIECE_STEPS, Score } from './score';
import { STEP } from './theory';
import { typingNote } from './text';
import * as V from './voices';
import type { VoiceKit } from './voices';

const LOOKAHEAD = 0.15;
const MASTER_LEVEL = 0.82;

export type EngineEvent =
  | { type: 'bar'; time: number; pieceBar: number | null }
  | { type: 'piece-start'; time: number }
  | { type: 'ended' }
  | { type: 'interrupted' };

export interface AudioFrame {
  /** 0–1 energy below ~150 Hz (kick + sub). */
  low: number;
  /** 0–1 energy above ~5 kHz (hats, air). */
  high: number;
  /** Position within the current beat, 0–1. */
  beat: number;
  playing: boolean;
}

type Tracked = { src: AudioScheduledSourceNode; stopAt: number };

const WORKER_SRC = `let id=null;onmessage=e=>{if(e.data==='start'){if(id)clearInterval(id);id=setInterval(()=>postMessage(0),25)}else{clearInterval(id);id=null}}`;

export class Engine {
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  private score: Score | null = null;
  private kit: VoiceKit | null = null;
  private worker: Worker | null = null;
  private fallbackTimer: number | null = null;
  private sources: Tracked[] = [];
  private arr: Arrangement | null = null;

  private running = false;
  private step = 0;
  /** Time of `baseStep` on the AudioContext clock. */
  private baseTime = 0;
  private baseStep = 0;
  private mode: 'loop' | 'piece' = 'loop';
  private pieceStartStep = 0;
  private pendingPiece = false;
  private typing = false;
  private muted = false;
  private lastTypeTime = 0;
  private typeVoices: number[] = [];
  private freq: Uint8Array<ArrayBuffer> | null = null;

  onEvent: (e: EngineEvent) => void = () => {};

  static supported(): boolean {
    return typeof window !== 'undefined' && ('AudioContext' in window || 'webkitAudioContext' in window);
  }

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }
  get isRunning(): boolean {
    return this.running;
  }
  get inPiece(): boolean {
    return this.mode === 'piece' || this.pendingPiece;
  }
  /** The AudioContext clock (0 before unlock). */
  get currentTime(): number {
    return this.ctx?.currentTime ?? 0;
  }

  /**
   * Must be called from a user gesture (Start / Sound on). Creates or resumes
   * the AudioContext; resolves false if the browser keeps it suspended.
   */
  async unlock(): Promise<boolean> {
    if (!this.ctx) {
      const Ctor: typeof AudioContext =
        window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      // iOS: let Web Audio play even with the ring/silent switch on.
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.ctx.addEventListener('statechange', () => {
        const state = this.ctx?.state as string;
        if (this.running && (state === 'suspended' || state === 'interrupted')) this.onEvent({ type: 'interrupted' });
      });
      this.mixer = new Mixer(this.ctx);
      this.kit = {
        ac: this.ctx,
        noise: this.mixer.noise,
        track: (src, stopAt) => this.sources.push({ src, stopAt }),
      };
      this.score = new Score(this.kit, this.mixer);
      if (this.arr) this.score.setArrangement(this.arr, this.ctx.currentTime, true);
      this.freq = new Uint8Array(this.mixer.analyser.frequencyBinCount);
    }
    try {
      await this.ctx.resume();
    } catch {
      /* handled below */
    }
    return this.ctx.state === 'running';
  }

  setArrangement(arr: Arrangement): void {
    this.arr = arr;
    if (this.score && this.ctx) this.score.setArrangement(arr, this.ctx.currentTime);
  }

  /** Begin (or continue) the questionnaire loop. */
  startLoop(): void {
    if (!this.ctx || !this.score || this.running) return;
    this.mode = 'loop';
    this.beginTransport(this.step - (this.step % 16), 0.08);
    this.mixer!.fadeMaster(MASTER_LEVEL, this.ctx.currentTime, 2.2);
  }

  /** Queue the reveal to begin on the next bar line (or now, if stopped). */
  playPiece(): void {
    if (!this.ctx || !this.score) return;
    if (this.running && this.mode === 'loop') {
      this.pendingPiece = true;
      return;
    }
    this.restartPiece();
  }

  /** Replay from bar one. */
  restartPiece(): void {
    if (!this.ctx || !this.score) return;
    const now = this.ctx.currentTime;
    const wasRunning = this.running;
    if (wasRunning) this.halt(now, 0.03);
    this.score.releasePad(now);
    this.mode = 'piece';
    this.pendingPiece = false;
    this.pieceStartStep = 0;
    this.beginTransport(0, 0.12);
    // After a natural ending the tails are still ringing: don't cut them.
    if (wasRunning) this.mixer!.fadeMaster(MASTER_LEVEL, now + 0.06, 0.05, 0);
    else this.mixer!.fadeMaster(MASTER_LEVEL, now, 0.05);
    this.onEvent({ type: 'piece-start', time: this.baseTime });
  }

  /** Back to the looping questionnaire (e.g. editing an answer from the reveal). */
  backToLoop(): void {
    if (!this.ctx || !this.score) return;
    const now = this.ctx.currentTime;
    const wasRunning = this.running;
    if (wasRunning) this.halt(now, 0.05);
    this.score.releasePad(now);
    this.mode = 'loop';
    this.pendingPiece = false;
    this.beginTransport(0, 0.1);
    if (wasRunning) this.mixer!.fadeMaster(MASTER_LEVEL, now + 0.06, 0.6, 0);
    else this.mixer!.fadeMaster(MASTER_LEVEL, now, 0.6);
  }

  /**
   * While stopped, point the transport at the start of the loop or the piece
   * without making a sound; resume() then starts from there.
   */
  cue(mode: 'loop' | 'piece'): void {
    if (this.running) {
      if (mode === 'loop') this.backToLoop();
      else this.restartPiece();
      return;
    }
    this.mode = mode;
    this.pendingPiece = false;
    this.pieceStartStep = 0;
    this.step = 0;
  }

  async pause(): Promise<void> {
    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;
    // Next step that hasn't sounded yet; resume continues from here.
    const resumeStep = this.baseStep + Math.ceil((now - this.baseTime) / STEP);
    this.halt(now, 0.06);
    this.step = resumeStep;
    this.score?.releasePad(now);
    await new Promise((r) => setTimeout(r, 120));
    if (!this.running) await this.ctx.suspend().catch(() => {});
  }

  async resume(): Promise<boolean> {
    if (!this.ctx || this.running) return this.running;
    const ok = await this.unlock();
    if (!ok) return false;
    this.beginTransport(this.step, 0.08);
    this.mixer!.fadeMaster(MASTER_LEVEL, this.ctx.currentTime, 0.15);
    return true;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.mixer) this.mixer.setMuted(muted, this.ctx.currentTime);
  }

  setTyping(active: boolean): void {
    this.typing = active;
  }

  /**
   * One keystroke → one quiet note, quantised to the next 32nd so it sits in
   * the groove (≤ 60 ms away), at most one per 32nd slot and six at once.
   */
  typeKey(ch: string): void {
    if (!this.ctx || !this.kit || !this.mixer || this.muted || this.ctx.state !== 'running') return;
    const note = typingNote(ch);
    if (!note) return;
    const now = this.ctx.currentTime;
    let t = now + 0.006;
    if (this.running) {
      const grid = STEP / 2;
      t = this.baseTime + Math.ceil((now + 0.01 - this.baseTime) / grid) * grid;
    }
    if (t - this.lastTypeTime < STEP / 2 - 0.002) return;
    this.typeVoices = this.typeVoices.filter((end) => end > now);
    if (this.typeVoices.length >= 6) return;
    this.lastTypeTime = t;
    this.typeVoices.push(t + 0.9);
    V.typing(this.kit, this.mixer.words, t, note);
  }

  /** Seconds into the reveal piece (null outside the piece). */
  piecePosition(): number | null {
    if (!this.ctx || this.mode !== 'piece') return null;
    const start = this.baseTime - (this.baseStep - this.pieceStartStep) * STEP;
    const pos = this.running ? this.ctx.currentTime - start : (this.step - this.pieceStartStep) * STEP;
    return Math.max(0, Math.min(PIECE_SECONDS, pos));
  }

  frame(): AudioFrame {
    if (!this.ctx || !this.mixer || !this.freq || !this.running) return { low: 0, high: 0, beat: 0, playing: false };
    const a = this.mixer.analyser;
    a.getByteFrequencyData(this.freq);
    const binHz = this.ctx.sampleRate / a.fftSize;
    const band = (lo: number, hi: number): number => {
      const i0 = Math.max(1, Math.floor(lo / binHz));
      const i1 = Math.min(this.freq!.length - 1, Math.ceil(hi / binHz));
      let sum = 0;
      for (let i = i0; i <= i1; i++) sum += this.freq![i];
      return sum / ((i1 - i0 + 1) * 255);
    };
    const beatPos = (this.ctx.currentTime - this.baseTime) / (STEP * 4);
    return { low: band(30, 150), high: band(5000, 14000), beat: ((beatPos % 1) + 1) % 1, playing: true };
  }

  /** Stop everything and return to a clean state (Restart). */
  reset(): void {
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.running) this.halt(now, 0.08);
      this.score?.releasePad(now);
    }
    this.step = 0;
    this.mode = 'loop';
    this.pendingPiece = false;
    this.typeVoices = [];
  }

  /** Full teardown: closes the AudioContext. */
  async dispose(): Promise<void> {
    this.reset();
    this.stopClock();
    this.worker?.terminate();
    this.worker = null;
    await this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.mixer = null;
    this.score = null;
    this.kit = null;
  }

  // ── internals ──

  private beginTransport(fromStep: number, delay: number): void {
    const ctx = this.ctx!;
    this.step = fromStep;
    this.baseStep = fromStep;
    this.baseTime = ctx.currentTime + delay;
    this.running = true;
    this.startClock();
    this.tick();
  }

  /** Fade out quickly and stop every source that hasn't finished. */
  private halt(now: number, fade: number): void {
    this.running = false;
    this.stopClock();
    this.mixer!.fadeMaster(0, now, fade);
    const cut = now + fade + 0.01;
    for (const { src, stopAt } of this.sources) {
      if (stopAt > cut) {
        try {
          src.stop(cut);
        } catch {
          /* not started or already stopped */
        }
      }
    }
    this.sources = [];
  }

  private tick = (): void => {
    if (!this.running || !this.ctx || !this.score) return;
    const horizon = this.ctx.currentTime + LOOKAHEAD;
    for (;;) {
      const t = this.baseTime + (this.step - this.baseStep) * STEP;
      if (t >= horizon) break;
      this.scheduleStep(this.step, t);
      if (!this.running) return;
      this.step++;
    }
    const now = this.ctx.currentTime;
    if (this.sources.length > 600) this.sources = this.sources.filter((s) => s.stopAt > now);
  };

  private scheduleStep(abs: number, t: number): void {
    const score = this.score!;
    if (abs % 16 === 0 && this.pendingPiece) {
      this.pendingPiece = false;
      this.mode = 'piece';
      this.pieceStartStep = abs;
      score.releasePad(t);
      this.onEvent({ type: 'piece-start', time: t });
    }
    if (this.mode === 'piece') {
      const ps = abs - this.pieceStartStep;
      if (ps >= PIECE_STEPS) {
        this.running = false;
        this.stopClock();
        this.step = abs;
        const wait = Math.max(0, (t - this.ctx!.currentTime) * 1000);
        setTimeout(() => this.onEvent({ type: 'ended' }), wait);
        return;
      }
      if (ps % 16 === 0) this.emitBar(t, ps / 16);
      score.scheduleStep(abs, t, { mode: 'piece', pieceStep: ps, typing: false });
    } else {
      if (abs % 16 === 0) this.emitBar(t, null);
      score.scheduleStep(abs, t, { mode: 'loop', typing: this.typing });
    }
  }

  private emitBar(time: number, pieceBar: number | null): void {
    this.onEvent({ type: 'bar', time, pieceBar });
  }

  private startClock(): void {
    try {
      if (!this.worker) {
        const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
        this.worker = new Worker(url);
        this.worker.onmessage = this.tick;
      }
      this.worker.postMessage('start');
    } catch {
      // Workers unavailable: fall back to a main-thread timer.
      if (this.fallbackTimer === null) this.fallbackTimer = window.setInterval(this.tick, 25);
    }
  }

  private stopClock(): void {
    this.worker?.postMessage('stop');
    if (this.fallbackTimer !== null) {
      clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
  }
}
