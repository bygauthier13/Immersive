/**
 * The visual field: a curtain of fine vertical threads, lit by a single
 * light. It is the composition made visible, not decoration:
 *  - the kick pushes the threads away from the light, like air off a speaker;
 *  - hats brighten them a touch;
 *  - every answer eases the light, colour, drape and texture somewhere new,
 *    and sends one ripple through the curtain.
 * With reduced motion it renders still frames only, on change.
 */
import { DEFAULT_VISUAL, type VisualParams } from './params';

export interface Pulse {
  /** 0–1, kick/sub energy right now. */
  kick: number;
  /** 0–1, high-frequency energy right now. */
  high: number;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export class Field {
  private ctx: CanvasRenderingContext2D;
  private target: VisualParams = { ...DEFAULT_VISUAL };
  private cur: VisualParams = { ...DEFAULT_VISUAL };
  private raf = 0;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private t = 0;
  private last = 0;
  private ripple = -10;
  private kick = 0;
  private reduced: boolean;
  private running = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private pulse: () => Pulse,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    this.ctx = ctx;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = mq.matches;
    mq.addEventListener('change', () => {
      this.reduced = mq.matches;
      this.reduced ? this.stop() : this.start();
      this.draw();
    });
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.start()));
    this.resize();
  }

  set(params: VisualParams): void {
    this.target = params;
    document.documentElement.style.setProperty('--grain', params.grain.toFixed(3));
    if (this.reduced) {
      this.cur = { ...params };
      this.draw();
    }
  }

  /** One ripple through the curtain (an answer landed). */
  rippleNow(): void {
    this.ripple = this.t;
  }

  start(): void {
    if (this.running || this.reduced || document.hidden) {
      if (this.reduced) this.draw();
      return;
    }
    this.running = true;
    this.last = performance.now();
    const loop = (now: number): void => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.t += dt;
      this.ease(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.draw();
  }

  private ease(dt: number): void {
    const k = 1 - Math.exp(-dt * 1.6);
    const c = this.cur;
    const g = this.target;
    c.lightX = lerp(c.lightX, g.lightX, k);
    c.lightY = lerp(c.lightY, g.lightY, k);
    c.tint = [lerp(c.tint[0], g.tint[0], k), lerp(c.tint[1], g.tint[1], k), lerp(c.tint[2], g.tint[2], k)];
    c.intensity = lerp(c.intensity, g.intensity, k);
    c.fold = lerp(c.fold, g.fold, k);
    c.sway = lerp(c.sway, g.sway, k);
    c.density = lerp(c.density, g.density, k);
    c.width = lerp(c.width, g.width, k);
    c.alpha = lerp(c.alpha, g.alpha, k);
    c.jitter = lerp(c.jitter, g.jitter, k);
    c.dashed = g.dashed;
  }

  private draw(): void {
    const { ctx, w, h, dpr } = this;
    const p = this.cur;
    const live = !this.reduced;
    const pulse = live ? this.pulse() : { kick: 0, high: 0 };
    // Fast attack, slower release, so the push reads as a breath, not a twitch.
    this.kick = pulse.kick > this.kick ? lerp(this.kick, pulse.kick, 0.6) : lerp(this.kick, pulse.kick, 0.12);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);

    const spacing = Math.max(5, (w < 700 ? 8 : 9.5) / p.density);
    const n = Math.min(260, Math.ceil(w / spacing) + 1);
    const segs = 30;
    const lx = p.lightX * w;
    const ly = p.lightY * h;
    const sigma = Math.max(w, h) * 0.38;
    const amp = 7 + p.sway * 4;
    const t = this.t * p.sway;
    const rippleAge = this.t - this.ripple;
    const flickerSeed = Math.floor(this.t * 12);

    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x0 = i * spacing;
      for (let j = 0; j <= segs; j++) {
        const y = (j / segs) * (h + 60) - 30;
        let x =
          x0 +
          Math.sin(y * p.fold + t + i * 0.21) * amp +
          Math.sin(y * p.fold * 2.3 - t * 0.7 + i * 0.05) * amp * 0.35;
        const dx = x0 - lx;
        const dy = y - ly;
        const d2 = dx * dx + dy * dy;
        if (this.kick > 0.01) x += Math.sign(dx) * this.kick * 22 * Math.exp(-d2 / (2 * sigma * sigma));
        if (rippleAge < 2.2 && live) {
          const d = Math.sqrt(d2);
          const front = rippleAge * 900;
          x += Math.sin((d - front) / 34) * 9 * Math.exp(-((d - front) ** 2) / 40000) * (1 - rippleAge / 2.2);
        }
        if (p.jitter > 0.05 && live) {
          const hsh = Math.sin((i * 31.7 + j * 7.3 + flickerSeed * 13.1) * 12.9898) * 43758.5453;
          x += (hsh - Math.floor(hsh) - 0.5) * p.jitter * 2.4;
        }
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.lineWidth = p.width;
    ctx.strokeStyle = '#fff';
    ctx.setLineDash(p.dashed ? [7, 5] : []);
    ctx.stroke();

    // Light the threads: keep only the strokes, coloured by the light.
    const [r, g, b] = p.tint.map((v) => Math.round(v));
    // On narrow screens text covers the whole field, so the light stays lower.
    const dim = w < 860 ? 0.62 : 0.85;
    const a = Math.min(0.75, p.alpha * p.intensity * dim * (1 + pulse.high * 0.35));
    const grad = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * 0.95);
    grad.addColorStop(0, `rgba(${r},${g},${b},${Math.min(1, a * 1.25)})`);
    grad.addColorStop(0.35, `rgba(${r},${g},${b},${a * 0.5})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},${a * 0.07})`);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // A soft bloom behind the curtain.
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * 0.6);
    glow.addColorStop(0, `rgba(${r},${g},${b},${0.13 * p.intensity + this.kick * 0.04})`);
    glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
}

/** Film grain and material textures, generated once as tiny tiles. */
export function installTextures(): void {
  const tile = (size: number, contrast: number, blur = 0): string => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    if (!x) return 'none';
    const img = x.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 128 + (Math.random() - 0.5) * 255 * contrast;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    if (blur) {
      x.filter = `blur(${blur}px)`;
      x.drawImage(c, 0, 0);
    }
    return `url(${c.toDataURL('image/png')})`;
  };
  const root = document.documentElement.style;
  root.setProperty('--grain-image', tile(192, 1));
  root.setProperty('--noise-fine', tile(96, 0.9));
  root.setProperty('--noise-coarse', tile(64, 1, 1.2));
}
