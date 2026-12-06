/**
 * The orb: a large visualizer that takes the middle of the free space while
 * the music plays out to the next question (and through the build-ups).
 *
 *  - The core is a closed contour drawn from the spectrum, mirrored three
 *    times around the circle (bass at the lobes, highs between them). It
 *    swells with the kick and carries the next question's number.
 *  - Every 50 ms the contour leaves an echo that travels out to the rim and
 *    fades, where the core was turned when it left, so the sound visibly
 *    ripples outward and trails into a slow spiral.
 *  - Each kick sends a thin signal ring out to the rim.
 *  - The rim is a progress ring: how far to the next question, the same as
 *    the line under the question.
 *
 * With reduced motion it is a still circle and the progress ring.
 */
import { BANDS, type AudioFrame } from '../music/analysis';
import { h } from './dom';

/** Where the orb goes, in viewport pixels (centre and diameter). */
export interface OrbBox {
  x: number;
  y: number;
  size: number;
}

/** Points around each contour. */
const N = 144;
/** How many times the spectrum is mirrored around the circle. */
const FOLD = 3;
/** Seconds between echoes, and how long one takes to reach the rim. */
const ECHO_EVERY = 0.05;
const ECHO_LIFE = 1.2;
/** How long a kick's ring takes to reach the rim. */
const RING_LIFE = 0.65;
/** Below this diameter (px) there's no room: the orb stays hidden. */
const MIN_SIZE = 150;

type RGB = readonly [number, number, number];
const rgb = (hex: string): RGB => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const css = (c: RGB, a: number): string =>
  `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(a < 0 ? 0 : a > 1 ? 1 : a).toFixed(3)})`;

interface Echo {
  t: number;
  v: Float32Array;
  energy: number;
  rot: number;
}

export class Orb {
  readonly el: HTMLDivElement;
  /** 0–1: how far to the next question (the rim). */
  progress = 0;
  /** 0–1 through a build-up: it spins faster and spreads wider. */
  build = 0;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly core: HTMLDivElement;
  private readonly kicker: HTMLSpanElement;
  private readonly main: HTMLSpanElement;
  private readonly sub: HTMLSpanElement;
  private readonly line: HTMLSpanElement;
  private readonly v = new Float32Array(N);
  private readonly s = new Float32Array(N);
  private readonly xs = new Float32Array(N);
  private readonly ys = new Float32Array(N);
  private echoes: Echo[] = [];
  private rings: Array<{ t: number; s: number }> = [];
  private kick = 0;
  private rot = 0;
  private last = 0;
  private lastEcho = 0;
  private raf = 0;
  private gone = false;
  private box = { x: 0, y: 0, size: 0 };
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly ink: RGB;
  private readonly bone: RGB;
  private readonly signal: RGB;

  constructor(
    private readonly source: () => AudioFrame | null,
    private readonly where: () => OrbBox | null,
    colors: { ink: string; bone: string; signal: string },
  ) {
    this.ink = rgb(colors.ink);
    this.bone = rgb(colors.bone);
    this.signal = rgb(colors.signal);
    this.canvas = h('canvas', { class: 'orb__canvas' });
    this.ctx = this.canvas.getContext('2d');
    this.kicker = h('span', { class: 'orb__k' });
    this.main = h('span', { class: 'orb__n' });
    this.core = h('div', { class: 'orb__core' }, this.kicker, this.main);
    this.sub = h('span', { class: 'orb__sub' });
    this.line = h('span', { class: 'orb__line' }, h('i'));
    this.el = h('div', { class: 'orb', 'aria-hidden': 'true' },
      this.canvas,
      this.core,
      h('div', { class: 'orb__foot' }, this.sub, this.line));
  }

  /** What the middle says: a small word over a large one. */
  label(kicker: string, main: string): this {
    this.kicker.textContent = kicker;
    this.main.textContent = main;
    this.main.classList.toggle('is-words', main.length > 3);
    return this;
  }

  /** The build-up: new words in the middle, and a line of text below. */
  toBuild(kicker: string, main: string, sub: string): void {
    this.label(kicker, main);
    this.sub.textContent = sub;
    this.el.classList.add('is-build');
    this.core.classList.remove('is-swap');
    void this.core.offsetWidth;
    this.core.classList.add('is-swap');
  }

  start(): this {
    document.body.append(this.el);
    this.layout();
    // Two frames, so the entrance runs from the hidden state.
    requestAnimationFrame(() => requestAnimationFrame(() => !this.gone && this.el.classList.add('is-on')));
    this.raf = requestAnimationFrame(this.tick);
    return this;
  }

  /** Fade out, then leave the page. */
  hide(): void {
    if (this.gone) return;
    this.gone = true;
    this.el.classList.remove('is-on');
    window.setTimeout(() => {
      cancelAnimationFrame(this.raf);
      this.el.remove();
    }, this.still ? 320 : 650);
  }

  private readonly tick = (ms: number): void => {
    const t = ms / 1000;
    const dt = this.last ? Math.min(0.05, Math.max(0, t - this.last)) : 1 / 60;
    this.last = t;
    this.layout();
    this.draw(t, dt);
    this.raf = requestAnimationFrame(this.tick);
  };

  private layout(): void {
    const b = this.where();
    const size = b && b.size >= MIN_SIZE ? Math.round(b.size) : 0;
    this.el.style.display = size ? '' : 'none';
    if (!b || !size) return;
    const x = Math.round(b.x - size / 2);
    const y = Math.round(b.y - size / 2);
    if (x === this.box.x && y === this.box.y && size === this.box.size) return;
    this.box = { x, y, size };
    const st = this.el.style;
    st.left = `${x}px`;
    st.top = `${y}px`;
    st.width = `${size}px`;
    st.height = `${size}px`;
  }

  private draw(t: number, dt: number): void {
    const c = this.ctx;
    const S = this.box.size;
    if (!c || !S) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(S * dpr);
    if (this.canvas.width !== px) {
      this.canvas.width = px;
      this.canvas.height = px;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, S, S);

    const mid = S / 2;
    const R0 = S * 0.2;
    const amp = S * 0.09;
    const rim = S * 0.465;
    const ease = (k: number): number => 1 - Math.exp(-dt * k);

    const f = this.source();
    const live = !this.still && !!f?.playing;
    const kick = live && f ? f.kick : 0;
    this.kick += (kick - this.kick) * ease(kick > this.kick ? 60 : 14);
    if (live && f?.hit) {
      this.rings.push({ t, s: Math.max(0.4, f.kick) });
      if (this.rings.length > 6) this.rings.shift();
    }
    if (!this.still) this.rot += dt * (0.05 + 0.25 * (f?.level ?? 0) + 0.6 * this.build);

    // The contour: the spectrum mirrored around the circle, plus a slow
    // breath underneath so it never sits still, even in a quiet bar.
    const bands = live && f ? f.bands : null;
    for (let j = 0; j < N; j++) {
      let target = 0;
      if (bands) {
        const ph = ((j / N) * FOLD) % 1;
        const x = (1 - Math.abs(2 * ph - 1)) * (BANDS - 1);
        const i0 = Math.floor(x);
        const fr = x - i0;
        target = Math.pow(bands[i0] * (1 - fr) + bands[Math.min(BANDS - 1, i0 + 1)] * fr, 1.2);
      }
      if (!this.still) target = target * 0.9 + 0.07 * (0.5 + 0.5 * Math.sin(t * 1.3 + (j / N) * Math.PI * 2 * (FOLD + 1)));
      const cur = this.v[j];
      this.v[j] = cur + (target - cur) * ease(target > cur ? 30 : 9);
    }
    for (let j = 0; j < N; j++) this.s[j] = (this.v[(j + N - 1) % N] + 2 * this.v[j] + this.v[(j + 1) % N]) / 4;

    if (live && t - this.lastEcho >= ECHO_EVERY) {
      this.lastEcho = t;
      let e = 0;
      for (let j = 0; j < N; j++) e += this.s[j];
      this.echoes.push({ t, v: this.s.slice(), energy: e / N, rot: this.rot });
    }
    const life = ECHO_LIFE * (1 + this.build * 0.35);
    while (this.echoes.length && t - this.echoes[0].t > life) this.echoes.shift();

    // A warm light behind it all, brighter on the kick.
    const glow = c.createRadialGradient(mid, mid, R0 * 0.8, mid, mid, S * 0.5);
    glow.addColorStop(0, css(this.signal, 0.07 + 0.2 * this.kick + 0.08 * this.build));
    glow.addColorStop(1, css(this.signal, 0));
    c.fillStyle = glow;
    c.fillRect(0, 0, S, S);

    // Echoes, oldest first: they travel out and fade.
    c.lineWidth = 1;
    for (const e of this.echoes) {
      const a = (t - e.t) / life;
      const out = 1 - (1 - a) * (1 - a);
      const alpha = Math.pow(1 - a, 1.6) * (0.1 + 0.9 * e.energy) * 0.75;
      if (alpha < 0.01) continue;
      this.contour(mid, R0 + (S * 0.43 - R0) * out, amp * (1 - 0.45 * a), e.v, e.rot);
      c.strokeStyle = css(this.bone, alpha);
      c.stroke();
    }

    // Each kick: a ring out to the rim.
    this.rings = this.rings.filter((r) => t - r.t < RING_LIFE);
    for (const r of this.rings) {
      const p = (t - r.t) / RING_LIFE;
      c.beginPath();
      c.arc(mid, mid, R0 + (rim - R0) * (1 - Math.pow(1 - p, 3)), 0, Math.PI * 2);
      c.lineWidth = 0.75 + 2.25 * (1 - p);
      c.strokeStyle = css(this.signal, r.s * Math.pow(1 - p, 2) * 0.9);
      c.stroke();
    }

    // The core: a calm dark ground for the number, lit from inside on the kick.
    const base = R0 * (1 + 0.07 * this.kick + 0.04 * this.build);
    this.contour(mid, base, amp, this.s, this.rot);
    c.fillStyle = css(this.ink, 0.9);
    c.fill();
    const inner = c.createRadialGradient(mid, mid, 0, mid, mid, base * 1.2);
    inner.addColorStop(0, css(this.signal, 0.08 + 0.3 * this.kick));
    inner.addColorStop(1, css(this.signal, 0));
    c.fillStyle = inner;
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = css(this.bone, 0.92);
    c.stroke();

    // The rim: how far to the next question.
    c.beginPath();
    c.arc(mid, mid, rim, 0, Math.PI * 2);
    c.lineWidth = 1;
    c.strokeStyle = css(this.bone, 0.16);
    c.stroke();
    const p = Math.min(1, Math.max(0, this.progress));
    if (p > 0.001) {
      const a0 = -Math.PI / 2;
      const a1 = a0 + p * Math.PI * 2;
      c.beginPath();
      c.arc(mid, mid, rim, a0, a1);
      c.lineWidth = 2.5;
      c.lineCap = 'round';
      c.strokeStyle = css(this.signal, 0.95);
      c.stroke();
      c.beginPath();
      c.arc(mid + rim * Math.cos(a1), mid + rim * Math.sin(a1), 3.5, 0, Math.PI * 2);
      c.fillStyle = css(this.bone, 1);
      c.fill();
    }

    if (!this.still) this.core.style.setProperty('--pulse', (1 + 0.05 * this.kick).toFixed(3));
    this.line.style.setProperty('--p', p.toFixed(4));
  }

  /** A smooth closed curve through the contour's points. */
  private contour(mid: number, base: number, amp: number, v: Float32Array, rot: number): void {
    const c = this.ctx!;
    const { xs, ys } = this;
    for (let j = 0; j < N; j++) {
      const th = (j / N) * Math.PI * 2 + rot;
      const r = base + v[j] * amp;
      xs[j] = mid + r * Math.sin(th);
      ys[j] = mid - r * Math.cos(th);
    }
    c.beginPath();
    c.moveTo((xs[N - 1] + xs[0]) / 2, (ys[N - 1] + ys[0]) / 2);
    for (let j = 0; j < N; j++) {
      const k = (j + 1) % N;
      c.quadraticCurveTo(xs[j], ys[j], (xs[j] + xs[k]) / 2, (ys[j] + ys[k]) / 2);
    }
    c.closePath();
  }
}
