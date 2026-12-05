/**
 * The scene: one length of fabric under one light, filling the screen
 * behind the interface. It is the composition made visible:
 *  - every answer changes the cloth (material, colour), the light (hour,
 *    place) or the way it moves (pace, edge);
 *  - the music moves it: each kick swells the light and sends a ring out
 *    through the cloth, the bass deepens the folds and quickens the sway,
 *    the highs catch in the sheen, and the light grows with the track;
 *  - each answer and each new section sends one slow ripple;
 *  - build-ups push the camera in, and the drop lets it go;
 *  - the pointer leans the light a little; nearing the main action calms
 *    and slows everything, as if the room were holding its breath;
 *  - progress through the questions moves the camera closer.
 *
 * It is drawn as a smooth shaded surface: no lines, no fine pattern, so it
 * can never cross letters or shimmer on a phone. Text never sits on it
 * directly anyway: the interface has its own calm ground (see styles).
 *
 * Rendered at reduced resolution (the surface is soft, so upscaling is
 * invisible) for battery and low-end GPUs. Falls back to a CSS gradient
 * without WebGL. With reduced motion it renders still frames on change.
 */
import { DEFAULT_SCENE, type RGB, type SceneParams } from './params';

export interface Pulse {
  /** 0–1, kick envelope right now. */
  kick: number;
  /** A kick landed this frame. */
  hit: boolean;
  /** 0–1, bass, highs and overall loudness. */
  bass: number;
  high: number;
  level: number;
}

export type Stage = 'intro' | 'question' | 'listen' | 'reveal';

/** Where the light may travel in each stage (fractions of the viewport). */
const REGIONS: Record<Stage, { wide: number[]; tall: number[]; zoom: number }> = {
  //               x0    x1    y0    y1
  intro: { wide: [0.56, 0.95, 0.16, 0.62], tall: [0.35, 0.95, 0.05, 0.3], zoom: 1 },
  question: { wide: [0.7, 0.96, 0.14, 0.8], tall: [0.2, 0.9, 0.0, 0.08], zoom: 1.06 },
  // Waiting for the next part: on phones the light comes down into the open.
  listen: { wide: [0.62, 0.92, 0.2, 0.7], tall: [0.3, 0.75, 0.28, 0.48], zoom: 1.02 },
  reveal: { wide: [0.55, 0.95, 0.12, 0.5], tall: [0.3, 0.9, 0.02, 0.22], zoom: 0.92 },
};

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime, uZoom, uKick, uRipple, uScroll, uCalm, uLean;
uniform float uBeat, uBeatAmp, uBass, uHigh, uLevel;
uniform vec2 uLight, uRipplePos;
uniform float uLz, uSheen, uGloss, uFold, uSharp, uSheer, uExposure;
uniform vec3 uTint, uLightCol;

float th(float x, float k) { float e = exp(2.0 * k * x); return (e - 1.0) / (e + 1.0); }

float cloth(vec2 p) {
  float t = uTime;
  vec2 q = p * uFold * 3.0;
  // Uneven fold spacing, long vertical falls, a slow sway.
  q.x += 1.4 * sin(p.x * 1.7 + 0.6) + 0.8 * sin(p.x * 3.1 - 1.3);
  q.x += 0.55 * sin(q.y * 0.32 + t * 0.9) + 0.18 * sin(q.y * 0.9 - t * 0.6 + q.x * 0.25);
  q.y += 0.12 * sin(q.x * 0.5 - t * 0.5);
  float a = sin(q.x + 0.35 * sin(q.y * 0.4 + t * 0.7));
  // Pleating steepens each fold without ever making a hard crease.
  a = mix(a, th(a, 2.2) / th(1.0, 2.2), uSharp);
  float b = sin(q.x * 2.07 + q.y * 0.4 - t * 0.8);
  float c = sin(q.x * 0.43 - q.y * 0.27 + t * 0.35);
  return (a * 0.62 + b * 0.16 + c * 0.55) * (1.0 + 0.5 * uBass);
}

float field(vec2 p, vec2 L) {
  float v = cloth(p);
  float d = distance(p, L);
  v += uKick * 0.85 * exp(-d * d * 2.2);
  // Each kick: a ring running out from the light.
  // Rings leave the light's centre smoothly (no point where they start).
  float fromCentre = smoothstep(0.0, 0.18, d);
  if (uBeat < 1.1) {
    float rb = d - uBeat * 1.05;
    v += uBeatAmp * 0.3 * sin(rb * 16.0) * exp(-rb * rb * 40.0) * (1.0 - uBeat / 1.1) * fromCentre;
  }
  if (uRipple < 2.8) {
    float r = d - uRipple * 0.5;
    v += 0.35 * sin(r * 14.0) * exp(-r * r * 30.0) * (1.0 - uRipple / 2.8) * fromCentre;
  }
  return v;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  uv.y = 1.0 - uv.y;
  float aspect = uRes.x / uRes.y;
  vec2 c = vec2(aspect * 0.5, 0.5);
  vec2 p = vec2(uv.x * aspect, uv.y + uScroll * 0.12);
  p = (p - c) / uZoom + c;
  p.x += uLean * 0.05 * (1.0 - uv.y);
  vec2 L = vec2(uLight.x * aspect, uLight.y + uScroll * 0.12);
  L = (L - c) / uZoom + c;

  float e = 1.5 / uRes.y;
  float h0 = field(p, L);
  float hx = field(p + vec2(e, 0.0), L);
  float hy = field(p + vec2(0.0, e), L);
  vec3 N = normalize(vec3(-(hx - h0) / e * 0.085, -(hy - h0) / e * 0.085, 1.0));

  vec3 P = vec3(p, h0 * 0.03);
  // The light sits lower than its spread suggests, so it rakes across the
  // folds even right under it (a high light would flatten them).
  vec3 Lp = vec3(L, uLz * 0.45);
  vec3 Ld = normalize(Lp - P);
  float dist = length(L - p);
  float atten = (1.0 + 0.6 * uKick) / (1.0 + dist * dist * 4.5 / (uLz * (1.0 + 0.35 * uKick)));
  float diff = max(dot(N, Ld), 0.0);
  vec3 H = normalize(Ld + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(N, H), 0.0), uGloss) * uSheen * (1.0 + 1.6 * uHigh);
  float occ = 0.25 + 0.75 * smoothstep(-1.4, 1.0, h0);
  // Satin: a soft sheen that runs along each fold, facing the light.
  float satin = pow(max(dot(normalize(N.xz), normalize(Ld.xz)), 0.0), 6.0) * 0.35 * uSheen * (1.0 + 0.9 * uHigh);

  vec3 col = uTint * uLightCol * (0.015 + pow(diff, 2.6) * atten * 1.6) * occ;
  col += uLightCol * (spec + satin) * atten * occ;
  col += uTint * uLightCol * uSheer * pow(1.0 - N.z, 1.2) * atten * 1.4;
  col *= uExposure * (0.88 + 0.4 * uLevel) * (1.0 - 0.18 * uCalm);
  vec2 vg = (uv - 0.5) * vec2(1.1, 1.0);
  col *= 0.3 + 0.7 * smoothstep(1.05, 0.1, length(vg));
  col = 1.0 - exp(-col * 1.15);
  col = pow(col, vec3(1.0 / 2.2));
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerp3 = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const luma = (c: RGB): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));

type Uniforms = Record<string, WebGLUniformLocation | null>;

export class Scene {
  private gl: WebGLRenderingContext | null = null;
  private u: Uniforms = {};
  private target: SceneParams = { ...DEFAULT_SCENE };
  private cur: SceneParams = { ...DEFAULT_SCENE, tint: [...DEFAULT_SCENE.tint], light: [...DEFAULT_SCENE.light] };
  private stage: Stage = 'intro';
  private light = { x: 0.75, y: 0.35 };
  private zoom = 1;
  private progress = 0;
  private energy = 1;
  private energyTarget = 1;
  private time = 7;
  private last = 0;
  private raf = 0;
  private running = false;
  private kick = 0;
  private beatAge = 10;
  private beatAmp = 0;
  private bass = 0;
  private high = 0;
  private level = 0;
  private build = 0;
  private rippleAge = 10;
  private pointer = { x: 0.5, y: 0.5, sx: 0.5, sy: 0.5, px: -1e4, py: -1e4 };
  private calm = 0;
  private focus: HTMLElement | null = null;
  private reduced: boolean;
  private readonly finePointer = window.matchMedia('(pointer: fine)').matches;
  private resolveReady!: () => void;
  /** Resolves after the first frame is on screen (or immediately without WebGL). */
  readonly ready = new Promise<void>((r) => (this.resolveReady = r));

  constructor(
    private canvas: HTMLCanvasElement,
    private pulse: () => Pulse,
  ) {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = mq.matches;
    mq.addEventListener('change', () => {
      this.reduced = mq.matches;
      this.wake();
    });
    try {
      this.initGL();
    } catch {
      this.gl = null;
    }
    if (!this.gl) this.useFallback();
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.gl = null;
      this.useFallback();
    });
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('scroll', () => this.wake(), { passive: true });
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.wake()));
    window.addEventListener(
      'pointermove',
      (e) => {
        this.pointer.x = e.clientX / window.innerWidth;
        this.pointer.y = e.clientY / window.innerHeight;
        this.pointer.px = e.clientX;
        this.pointer.py = e.clientY;
      },
      { passive: true },
    );
    this.resize();
    this.snapLight();
  }

  // ── Public API ──

  set(params: SceneParams): void {
    this.target = params;
    document.documentElement.style.setProperty('--grain', params.grain.toFixed(3));
    this.wake();
  }

  setStage(stage: Stage): void {
    this.stage = stage;
    this.wake();
  }

  /** 0–1 through the questionnaire. */
  setProgress(p: number): void {
    this.progress = clamp(p);
    this.wake();
  }

  /** Reveal sections: break ≈ 0.45, drop = 1. */
  setEnergy(e: number): void {
    this.energyTarget = e;
  }

  /** The main action on screen; nearing it calms the scene. */
  setFocus(el: HTMLElement | null): void {
    this.focus?.style.removeProperty('--near');
    this.focus = el;
  }

  ripple(): void {
    if (!this.reduced) this.rippleAge = 0;
  }

  /** 0–1 through a build-up: the camera leans in; back to 0 on the drop. */
  setBuild(b: number): void {
    this.build = clamp(b);
  }

  start(): void {
    this.wake();
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  // ── Internals ──

  private initGL(): void {
    const gl = this.canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    if (!gl) return;
    const compile = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const name of ['uRes', 'uTime', 'uZoom', 'uKick', 'uBeat', 'uBeatAmp', 'uBass', 'uHigh', 'uLevel', 'uRipple', 'uScroll', 'uCalm', 'uLean', 'uLight', 'uLz', 'uSheen', 'uGloss', 'uFold', 'uSharp', 'uSheer', 'uExposure', 'uTint', 'uLightCol']) {
      this.u[name] = gl.getUniformLocation(prog, name);
    }
    this.gl = gl;
  }

  private useFallback(): void {
    document.documentElement.classList.add('no-webgl');
    this.canvas.style.display = 'none';
    this.paintFallback();
    this.resolveReady();
  }

  private paintFallback(): void {
    const t = this.target;
    const css = (c: RGB, k = 1): string => `rgb(${c.map((v) => Math.round(clamp(v * k) * 255)).join(',')})`;
    const r = this.region();
    const root = document.documentElement.style;
    root.setProperty('--scene-tint', css(t.tint, 0.9));
    root.setProperty('--scene-light', css(lerp3(t.tint, t.light, 0.6), 1.1));
    root.setProperty('--scene-x', `${Math.round(lerp(r[0], r[1], t.lx) * 100)}%`);
    root.setProperty('--scene-y', `${Math.round(lerp(r[2], r[3], t.ly) * 100)}%`);
  }

  private region(): number[] {
    const tall = window.innerHeight > window.innerWidth * 1.1;
    const r = REGIONS[this.stage];
    return tall ? r.tall : r.wide;
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Soft surface: half resolution looks identical and costs a quarter.
    const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.5;
    const bw = Math.max(2, Math.min(1100, Math.round(w * scale)));
    const bh = Math.max(2, Math.round((bw * h) / w));
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }
    this.gl?.viewport(0, 0, bw, bh);
    this.wake();
  }

  private snapLight(): void {
    const r = this.region();
    this.light.x = lerp(r[0], r[1], this.target.lx);
    this.light.y = lerp(r[2], r[3], this.target.ly);
    this.zoom = REGIONS[this.stage].zoom;
  }

  /** Make sure frames are coming (animating, or converging after a change). */
  private wake(): void {
    if (!this.gl) {
      this.paintFallback();
      return;
    }
    if (this.running || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number): void => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      const settling = this.step(dt);
      this.draw();
      // With reduced motion, frames stop once colours and light have settled.
      if (this.reduced && !settling) {
        this.running = false;
        return;
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Advance easing and motion; returns true while anything is still settling. */
  private step(dt: number): boolean {
    const c = this.cur;
    const g = this.target;
    const live = !this.reduced;
    // ~2 s to settle: answers never cause a jump in brightness or colour.
    const k = 1 - Math.exp(-dt * 1.6);
    c.tint = lerp3(c.tint, g.tint, k);
    c.light = lerp3(c.light, g.light, k);
    for (const key of ['lz', 'sheen', 'gloss', 'fold', 'sharp', 'speed', 'sheer'] as const) c[key] = lerp(c[key], g[key], k);

    const r = this.region();
    let tx = lerp(r[0], r[1], g.lx);
    let ty = lerp(r[2], r[3], g.ly);

    // Pointer: a small lean of the light; nearing the main action calms all.
    let near = 0;
    if (live && this.finePointer) {
      const p = this.pointer;
      p.sx = lerp(p.sx, p.x, 1 - Math.exp(-dt * 3));
      p.sy = lerp(p.sy, p.y, 1 - Math.exp(-dt * 3));
      tx += (p.sx - 0.5) * 0.08;
      ty += (p.sy - 0.5) * 0.06;
      if (this.focus && this.focus.isConnected) {
        const b = this.focus.getBoundingClientRect();
        const dx = Math.max(b.left - p.px, 0, p.px - b.right);
        const dy = Math.max(b.top - p.py, 0, p.py - b.bottom);
        near = clamp(1 - Math.hypot(dx, dy) / 240);
      }
    }
    this.calm = lerp(this.calm, near, 1 - Math.exp(-dt * 4));
    if (this.focus) this.focus.style.setProperty('--near', this.calm.toFixed(3));

    const kl = 1 - Math.exp(-dt * 0.9);
    this.light.x = lerp(this.light.x, tx, kl);
    this.light.y = lerp(this.light.y, ty, kl);
    const zoomTarget = REGIONS[this.stage].zoom * (1 + this.progress * 0.12) * (1 + (live ? this.build * this.build * 0.14 : 0));
    // Leaning in follows the build-up closely; everything else eases.
    this.zoom = lerp(this.zoom, zoomTarget, 1 - Math.exp(-dt * (this.build > 0 ? 3 : 0.8)));
    this.energy = lerp(this.energy, this.energyTarget, 1 - Math.exp(-dt * 1.2));

    if (live) {
      const pulse = this.pulse();
      // Nearing the main action holds the music's effect back a little too.
      const hold = 1 - 0.55 * this.calm;
      this.bass = lerp(this.bass, pulse.bass * hold, 1 - Math.exp(-dt * 7));
      this.high = lerp(this.high, pulse.high * hold, 1 - Math.exp(-dt * 9));
      this.level = lerp(this.level, pulse.level, 1 - Math.exp(-dt * 1.5));
      this.time += dt * c.speed * (1 - 0.72 * this.calm) * (0.55 + 0.45 * this.energy) * (0.75 + 0.7 * this.bass);
      this.rippleAge += dt;
      this.beatAge += dt;
      const target = pulse.kick * hold;
      // Fast attack, quick release: it lands with the kick and lets go.
      this.kick = lerp(this.kick, target, 1 - Math.exp(-dt * (target > this.kick ? 60 : 12)));
      if (pulse.hit) {
        this.beatAge = 0;
        this.beatAmp = Math.max(0.35, pulse.kick) * hold;
      }
    } else {
      this.kick = this.bass = this.high = 0;
      this.level = 0.3;
      this.rippleAge = this.beatAge = 10;
    }

    const diff =
      Math.abs(c.tint[0] - g.tint[0]) + Math.abs(c.tint[1] - g.tint[1]) + Math.abs(c.tint[2] - g.tint[2]) +
      Math.abs(this.light.x - tx) + Math.abs(this.light.y - ty) + Math.abs(this.zoom - zoomTarget) + Math.abs(c.lz - g.lz);
    return diff > 0.002;
  }

  private draw(): void {
    const gl = this.gl;
    if (!gl) return;
    const c = this.cur;
    const u = this.u;
    // Keep overall brightness steady whatever the colours: dark cloth gets
    // more exposure, pale cloth less, so no answer flashes the screen.
    const body = luma([c.tint[0] * c.light[0], c.tint[1] * c.light[1], c.tint[2] * c.light[2]]);
    const exposure = clamp(0.15 / Math.max(0.03, body), 0.5, 4.5);
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform1f(u.uZoom, this.zoom);
    gl.uniform1f(u.uKick, this.kick);
    gl.uniform1f(u.uBeat, this.beatAge);
    gl.uniform1f(u.uBeatAmp, this.beatAmp);
    gl.uniform1f(u.uBass, this.bass);
    gl.uniform1f(u.uHigh, this.high);
    gl.uniform1f(u.uLevel, this.level);
    gl.uniform1f(u.uRipple, this.rippleAge);
    gl.uniform1f(u.uScroll, this.reduced ? 0 : Math.min(2, window.scrollY / Math.max(1, window.innerHeight)));
    gl.uniform1f(u.uCalm, this.calm);
    gl.uniform1f(u.uLean, this.reduced || !this.finePointer ? 0 : this.pointer.sx - 0.5);
    gl.uniform2f(u.uLight, this.light.x, this.light.y);
    gl.uniform1f(u.uLz, c.lz);
    gl.uniform1f(u.uSheen, c.sheen);
    gl.uniform1f(u.uGloss, c.gloss);
    gl.uniform1f(u.uFold, c.fold);
    gl.uniform1f(u.uSharp, c.sharp);
    gl.uniform1f(u.uSheer, c.sheer);
    gl.uniform1f(u.uExposure, exposure);
    gl.uniform3f(u.uTint, c.tint[0], c.tint[1], c.tint[2]);
    gl.uniform3f(u.uLightCol, c.light[0], c.light[1], c.light[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.resolveReady();
  }
}

/** Film grain (scene only) and material textures, generated once as tiny tiles. */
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
