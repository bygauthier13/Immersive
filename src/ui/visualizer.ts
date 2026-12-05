/**
 * A spectrum of thin bars that stands on a progress line and plays with the
 * music: low frequencies on the left, highs on the right. Bars behind the
 * progress point are lit, the rest are dim, so the line and the music read
 * as one thing ("how long until the next part", "where we are in the track").
 *
 * Runs only while it is on the page; with reduced motion it is not shown
 * (the plain line stays).
 */
import { BANDS, type AudioFrame } from '../music/analysis';

interface Options {
  /** Default CSS height in px (stylesheets may override it). */
  height: number;
  /** Bar pitch in CSS px (bar + gap). */
  pitch?: number;
  lit?: string;
  dim?: string;
}

export class Visualizer {
  readonly el: HTMLCanvasElement;
  /** 0–1: bars left of this are lit. */
  progress = 0;
  private raf = 0;
  private ctx: CanvasRenderingContext2D | null;
  private kick = 0;

  constructor(
    private readonly source: () => AudioFrame | null,
    private readonly opts: Options,
  ) {
    this.el = document.createElement('canvas');
    this.el.className = 'viz';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.style.setProperty('--viz-h', `${opts.height}px`);
    this.ctx = this.el.getContext('2d');
  }

  start(): this {
    cancelAnimationFrame(this.raf);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return this;
    const loop = (): void => {
      if (!this.el.isConnected) {
        // Not on the page yet (first frame) or gone: wait briefly, then stop.
        if (++this.waits > 30) return;
      } else {
        this.waits = 0;
        this.draw();
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    return this;
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
  }

  private waits = 0;

  private draw(): void {
    const c = this.ctx;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.el.clientWidth;
    const H = this.el.clientHeight || this.opts.height;
    if (!w) return;
    const bw = Math.round(w * dpr);
    const bh = Math.round(H * dpr);
    if (this.el.width !== bw || this.el.height !== bh) {
      this.el.width = bw;
      this.el.height = bh;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, H);

    const f = this.source();
    const bands = f?.bands;
    const kick = f?.kick ?? 0;
    this.kick += (kick - this.kick) * 0.5;
    const pitch = this.opts.pitch ?? 6;
    const n = Math.max(16, Math.min(120, Math.floor(w / pitch)));
    const gap = Math.max(1.5, pitch * 0.42);
    const bar = (w - gap * (n - 1)) / n;
    const cut = this.progress * w;
    const lit = this.opts.lit ?? 'rgba(243, 237, 227, 0.95)';
    const dim = this.opts.dim ?? 'rgba(243, 237, 227, 0.26)';

    for (let i = 0; i < n; i++) {
      // Sample the bands smoothly, so any bar count looks continuous.
      let v = 0;
      if (bands) {
        const x = (i / Math.max(1, n - 1)) * (BANDS - 1);
        const i0 = Math.floor(x);
        const t = x - i0;
        v = bands[i0] * (1 - t) + bands[Math.min(BANDS - 1, i0 + 1)] * t;
      }
      // The kick lifts the low end a touch more, so the beat reads.
      v = Math.min(1, v + this.kick * 0.18 * Math.max(0, 1 - i / (n * 0.35)));
      const h = Math.max(2, Math.pow(v, 1.35) * (H - 1));
      const x = i * (bar + gap);
      c.fillStyle = x + bar / 2 <= cut ? lit : dim;
      const r = Math.min(bar / 2, 1.5);
      c.beginPath();
      if (c.roundRect) c.roundRect(x, H - h, bar, h, [r, r, 0, 0]);
      else c.rect(x, H - h, bar, h);
      c.fill();
    }
  }
}
