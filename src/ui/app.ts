/**
 * The experience controller: one continuous journey
 *   invitation → fifteen questions → reveal
 *
 * The music leads. Each question plays over its own section of the track,
 * which loops while the question is on screen. Questions write themselves in
 * on the section's downbeat. Answering doesn't cut the music: the question
 * steps back, the loop plays to its end, and the next section (through a
 * build-up, where the producer placed one) brings the next question with it.
 *
 * Without sound (never started, muted or paused) nothing waits: the
 * interface moves at once and the music, if any, catches up on the next bar.
 */
import { BRAND } from '../brand';
import { QUESTIONS, QUESTION_COUNT, type Question } from '../data/questions';
import { AnswerStore, type AnswerValue } from '../state/store';
import { loadManifest, Player, type Manifest, type PlayerEvent } from '../music/player';
import { KEY_LABEL } from '../music/theory';
import { Scene, type Pulse } from '../visual/scene';
import { DEFAULT_SCENE } from '../visual/params';
import { EDITION } from '../edition';
import { emphasis, h, ICON, plain, trusted } from './dom';
import { answerText, trackName } from './portrait';
import { renderControl, type Rendered } from './question';
import { typewriter, type Typing } from './typewriter';
import { saveFile } from './save';
import { Visualizer } from './visualizer';
import { Orb, type OrbBox } from './orb';

type View = 'intro' | 'question' | 'reveal';
type SongState = 'idle' | 'loading' | 'playing' | 'paused' | 'ended';

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
/** One colour per part, echoing the session's colour code (brown for the build-ups). */
const PART_COLORS = [
  '#c8501c', '#c96a1e', '#c98a22', '#c4a526', '#6b3a26', '#b5c22a', '#84c22a', '#45b83a', '#6b3a26',
  '#3fbf7a', '#3fbfa6', '#3fb8c8', '#3d86d0', '#4a4fd6', '#6a45d6', '#8f45d6', '#c445c8',
];

interface Current extends Rendered {
  q: Question;
  view: HTMLElement;
  form: HTMLFormElement;
  cont: HTMLButtonElement;
  hint: HTMLElement;
  wait: HTMLElement;
  waitText: HTMLElement;
  waitLine: HTMLElement;
  viz: Visualizer;
}

interface Departure {
  token: number;
  /** Part that brings the next view (null: the end of the track). */
  target: number | null;
  transition: number;
  then: () => void;
  from: number;
  until: number;
  raf: number;
  fired: boolean;
}

export class App {
  private store = new AnswerStore();
  private manifest: Manifest | null = null;
  private player: Player | null = null;
  private scene: Scene | null = null;
  private view: View = 'intro';
  private index = 0;
  private sound: 'on' | 'off' = 'off';
  private paused = false;
  private song: SongState = 'idle';
  private current: Current | null = null;
  private typing: Typing | null = null;
  private departure: Departure | null = null;
  /** The large visualizer while the music plays out (editions with `orb`). */
  private orb: Orb | null = null;
  private token = 0;
  private revealUI: { play: HTMLButtonElement; head: HTMLElement; bar: HTMLElement; secs: HTMLElement[]; time: HTMLElement; now: HTMLElement; viz: Visualizer } | null = null;
  private raf = 0;
  private meterRaf = 0;
  private eq: HTMLElement[] = [];
  private confirmTimer = 0;
  /** The full track, fetched once at the reveal (playback and download share it). */
  private trackLoad: Promise<{ blob: Blob; url: string } | null> | null = null;
  private trackProgress = 0;
  private base = new URL(`tracks/${BRAND.track}/`, document.baseURI).href;

  private els = {
    stage: document.getElementById('stage') as HTMLElement,
    controls: document.getElementById('controls') as HTMLElement,
    progress: document.getElementById('progress') as HTMLElement,
    announcer: document.getElementById('announcer') as HTMLElement,
  };
  private ui = {
    sound: h('button', { class: 'control control--sound', type: 'button', 'aria-pressed': 'false' }),
    pause: h('button', { class: 'control control--pause', type: 'button' }),
    restart: h('button', { class: 'control control--quiet', type: 'button' }),
  };

  constructor() {
    const canvas = document.getElementById('scene') as HTMLCanvasElement;
    try {
      this.scene = new Scene(canvas, () => this.pulse());
      this.scene.start();
    } catch {
      this.scene = null; // no scene: the experience still works on plain ink.
    }

    // The interface arrives once the scene is on screen (never waits long).
    const boot = (): void => document.body.classList.remove('is-booting');
    if (this.scene) void this.scene.ready.then(() => requestAnimationFrame(() => setTimeout(boot, reducedMotion() ? 0 : 280)));
    else boot();
    setTimeout(boot, 1800);

    this.store.subscribe((answers, changed) => {
      this.scene?.set(EDITION.scene(answers));
      if (changed) this.updateProgress();
    });

    this.ui.sound.addEventListener('click', () => void this.toggleSound());
    this.ui.pause.addEventListener('click', () => void this.togglePause());
    this.ui.restart.addEventListener('click', () => this.confirmRestart());
    this.resetRestartButton();
    this.els.controls.append(this.ui.sound, this.ui.pause, this.ui.restart);
    this.els.progress.append(...QUESTIONS.map(() => h('span')));
    document.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('pagehide', () => void this.player?.dispose());
    const onScroll = (): void => void document.body.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });

    this.renderIntro(false);
    void loadManifest(this.base + 'manifest.json').then((m) => {
      this.manifest = m;
      if (m) {
        document.documentElement.style.setProperty('--beat', `${60 / m.bpm}s`);
        if (Player.supported()) {
          this.player = new Player(m, this.base);
          this.player.onEvent = (e) => this.onPlayer(e);
        }
      }
      if (this.view === 'intro') this.renderIntro(false);
    });
    if (import.meta.env.DEV) (window as unknown as { __ss: unknown }).__ss = { app: this, store: this.store, scene: this.scene, player: () => this.player };
  }

  private get audioOK(): boolean {
    return !!this.player;
  }
  private get bpm(): number {
    return this.manifest?.bpm ?? 130;
  }
  /** The music is playing and audible: the interface follows its phrases. */
  private get live(): boolean {
    return !!this.player && this.sound === 'on' && !this.paused && this.player.ready && this.player.looping;
  }

  // ── Audio state ─────────────────────────────────────────────────────

  private async begin(withSound: boolean, button?: HTMLButtonElement): Promise<void> {
    const token = ++this.token;
    if (withSound && this.player) {
      button?.setAttribute('aria-busy', 'true');
      button?.classList.add('is-busy');
      const sub = button?.querySelector('.round__sub');
      if (sub) sub.textContent = 'tuning in…';
      if (await this.player.unlock()) {
        this.sound = 'on';
        this.player.setMuted(false);
        const at = await this.player.startAt(0);
        if (token !== this.token) return;
        if (at !== null) {
          this.index = 0;
          // The first question writes itself in on the track's first downbeat.
          this.atTime(at, token, () => this.go('question', true));
          return;
        }
        this.sound = 'off';
        this.toast('The track couldn’t load. Carrying on without sound — press “Sound” to try again.');
      } else {
        this.toast('Your browser kept the sound off. Press “Sound” at the top to try again.');
      }
    } else if (withSound) {
      this.toast('Sound isn’t available here. Everything else works.');
    }
    this.index = 0;
    this.go('question', true);
  }

  private async toggleSound(): Promise<void> {
    const p = this.player;
    if (!p) return this.toast('Sound isn’t available here.');
    if (this.sound === 'on') {
      this.sound = 'off';
      p.setMuted(true);
      this.flushDeparture();
      this.renderControls();
      this.announce('Sound off');
      return;
    }
    if (!(await p.unlock())) {
      this.toast('Your browser kept the sound off. Try once more, or check the tab isn’t muted.');
      return;
    }
    this.sound = 'on';
    p.setMuted(false);
    if (this.view === 'question' && !this.paused) await p.jump(this.index);
    this.renderControls();
    this.announce('Sound on');
  }

  private async togglePause(): Promise<void> {
    const p = this.player;
    if (!p) return;
    if (this.view === 'reveal') return this.playButton();
    if (this.paused) {
      this.paused = false;
      if (!(await p.resume())) {
        this.paused = true;
        this.toast('Couldn’t resume the sound. Tap again.');
      } else if (this.view === 'question') await p.jump(this.index);
      this.announce(this.paused ? 'Paused' : 'Playing');
    } else {
      this.paused = true;
      this.flushDeparture();
      await p.pause();
      this.announce('Paused');
    }
    this.renderControls();
  }

  private onPlayer(e: PlayerEvent): void {
    switch (e.type) {
      case 'part': {
        const d = this.departure;
        const info = this.player?.partOf(e.part);
        if (d && e.part === d.transition) this.atTime(e.time, d.token, () => this.showBuild(e.part));
        if (d && e.part === d.target) {
          d.until = e.time;
          // The old view starts to leave now (this arrives just ahead of the
          // downbeat), so the next question lands on the downbeat itself.
          if (!reducedMotion()) this.current?.view.classList.add('is-leaving');
          this.dropOrb();
          this.atTime(e.time, d.token, () => this.land());
        }
        // The picture follows the music: fuller as the track builds, and each
        // new part lands with a wave through the cloth.
        this.atTime(e.time, this.token, () => {
          if (this.view === 'reveal') return;
          if (info?.kind === 'transition') this.scene?.setEnergy(1);
          else {
            this.scene?.setEnergy(0.4 + 0.6 * ((info?.question ?? 0) / (QUESTION_COUNT - 1)));
            this.scene?.setBuild(0);
          }
          this.scene?.ripple();
        });
        break;
      }
      case 'song':
        this.song = e.state;
        if (e.state !== 'playing') this.scene?.setBuild(0);
        this.renderPlayer();
        this.renderControls();
        if (e.state === 'playing') this.startTimeline();
        if (e.state === 'ended') this.announce('Your track has finished. Press play to hear it again.');
        break;
      case 'interrupted':
        this.paused = true;
        this.flushDeparture();
        this.renderControls();
        this.toast('Your device paused the sound. Press play to carry on.');
        break;
    }
  }

  /** What the picture follows: the music as heard, or a quiet stand-in beat without sound. */
  private pulse(): Pulse {
    const f = this.player?.frame();
    if (f && (f.playing || f.kick > 0.01)) return { kick: f.kick, hit: f.hit, bass: f.bass, high: f.high, level: f.level };
    if (this.view !== 'question' || this.paused) return { kick: 0, hit: false, bass: 0, high: 0, level: 0.3 };
    const beat = ((performance.now() / 1000) * (this.bpm / 60)) % 1;
    return { kick: Math.exp(-beat * 7) * 0.25, hit: false, bass: 0.15, high: 0, level: 0.3 };
  }

  /** The little meters: the sound button's equaliser and the current step's glow. */
  private startMeter(): void {
    if (this.meterRaf) return;
    const loop = (): void => {
      if (this.view === 'intro') {
        this.meterRaf = 0;
        return;
      }
      const f = this.player?.frame();
      const still = reducedMotion();
      const b = f?.playing && !still ? f.bands : null;
      this.eq.forEach((el, i) => {
        let v = 0.35;
        if (b) {
          const n = b.length / 4;
          let sum = 0;
          for (let j = i * n; j < (i + 1) * n; j++) sum += b[j];
          v = 0.12 + 0.88 * Math.min(1, (sum / n) * 1.25);
        }
        el.style.setProperty('--v', v.toFixed(3));
      });
      const cur = this.els.progress.querySelector<HTMLElement>('.is-current');
      cur?.style.setProperty('--kick', (still ? 0 : (f?.kick ?? 0)).toFixed(3));
      this.meterRaf = requestAnimationFrame(loop);
    };
    this.meterRaf = requestAnimationFrame(loop);
  }

  /** Run `fn` when `time` (context clock) is heard, unless the journey moved on. */
  private atTime(time: number, token: number, fn: () => void): void {
    const p = this.player;
    if (!p) return fn();
    const check = (): void => {
      if (token !== this.token) return;
      if (p.now + p.latency >= time - 0.012 || !p.ready) fn();
      else requestAnimationFrame(check);
    };
    check();
  }

  // ── Navigation ──────────────────────────────────────────────────────

  private go(view: View, typed = false): void {
    const old = this.els.stage.firstElementChild as HTMLElement | null;
    const swap = (): void => {
      cancelAnimationFrame(this.raf);
      this.dropOrb();
      this.view = view;
      document.body.classList.remove('is-scrolled');
      if (view === 'intro') this.renderIntro(true);
      if (view === 'question') this.renderQuestion(typed);
      if (view === 'reveal') this.renderReveal();
      window.scrollTo({ top: 0 });
    };
    const leaving = old?.classList.contains('is-leaving') || old?.classList.contains('is-gone');
    if (old && !reducedMotion() && !leaving) {
      old.classList.add('is-leaving');
      setTimeout(swap, 260);
    } else swap();
  }

  private next(): void {
    const c = this.current;
    if (!c || this.departure) return;
    const q = c.q;
    const value = this.store.value(q.id);
    if (q.kind === 'range' && value === undefined) {
      const input = c.focus as HTMLInputElement | undefined;
      this.store.set(q.id, Number(input?.value ?? 50));
    } else if (q.required && value === undefined) {
      c.hint.classList.remove('is-nudged');
      void c.hint.offsetWidth;
      c.hint.classList.add('is-nudged');
      this.announce('Choose one to continue.');
      (c.radios?.[0] ?? c.focus)?.focus();
      return;
    }
    this.typing?.finish();
    this.player?.sfx.sent();
    this.scene?.ripple();

    const p = this.player;
    const last = this.index >= QUESTION_COUNT - 1;
    const to = this.index + 1;
    if (this.live && p) {
      const at = last ? p.finish() : p.advance(to);
      if (at !== null) {
        const transition = last ? -1 : p.transitionAfter(this.index);
        this.depart({
          target: last ? null : p.partFor(to),
          transition,
          until: at,
          then: last ? () => this.go('reveal') : () => {
            this.index = to;
            this.go('question', true);
          },
        });
        if (last) this.atTime(at, this.departure!.token, () => this.land());
        return;
      }
    }
    // No audible music: move on at once; the music (if any) catches up.
    if (!last && p?.looping) void p.jump(to);
    this.depart({ target: null, transition: -1, until: 0, then: last ? () => this.go('reveal') : () => {
      this.index = to;
      this.go('question', true);
    } });
    window.setTimeout(() => this.land(), reducedMotion() ? 120 : 420);
  }

  /** The answer is in: the question steps back while the phrase finishes. */
  private depart(d: Omit<Departure, 'token' | 'from' | 'raf' | 'fired'>): void {
    const c = this.current!;
    const p = this.player;
    const token = ++this.token;
    this.departure = { ...d, token, from: p?.now ?? 0, raf: 0, fired: false };
    c.form.classList.add('is-sent');
    c.form.setAttribute('inert', '');
    c.view.querySelectorAll('.opt').forEach((o) => o.classList.toggle('is-chosen', !!o.querySelector('input:checked')));

    const waiting = d.until > 0 && p;
    if (!waiting) return;
    const nextN = this.index + 2;
    const last = this.index >= QUESTION_COUNT - 1;
    c.waitText.textContent = last
      ? 'Your track is ready at the end of this phrase.'
      : d.transition >= 0
        ? `Question ${nextN} comes after the build-up.`
        : `Question ${nextN} starts with the next phrase.`;
    c.wait.hidden = false;
    c.viz.start();
    // A wait long enough to look at gets the orb (a short one would flicker).
    if (EDITION.orb && d.until - p.now > 1) this.showOrb(c, last ? null : nextN);
    this.scene?.setStage('listen');
    this.announce(c.waitText.textContent);
    const tick = (): void => {
      const dep = this.departure;
      if (!dep || dep.token !== token) return;
      const span = Math.max(0.001, dep.until - dep.from);
      const f = Math.min(1, Math.max(0, (p.now - dep.from) / span));
      c.waitLine.style.setProperty('--p', f.toFixed(4));
      c.viz.progress = f;
      if (this.orb) this.orb.progress = f;
      dep.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  /** The transition's downbeat: the question clears for the build-up. */
  private showBuild(part: number): void {
    const c = this.current;
    const d = this.departure;
    const p = this.player;
    if (!c || !d || !p) return;
    const info = p.partOf(part)!;
    const chapter = this.manifest!.parts.filter((x, i) => x.kind === 'transition' && i <= part).length;
    const orb = this.orb;
    if (orb) {
      // The orb names the part in its middle; the question steps aside.
      orb.toBuild(ROMAN[chapter] ?? String(chapter + 1), `Question ${String(this.index + 2).padStart(2, '0')} is coming`);
      c.view.classList.add('is-gone');
      this.announce(`Part ${chapter + 1}. Building up to question ${this.index + 2}.`);
      const start = p.now;
      const len = info.bars * p.bar;
      const lean = (): void => {
        if (this.departure?.token !== d.token) return;
        const f = Math.min(1, Math.max(0, (p.now - start) / len));
        orb.build = f;
        this.scene?.setBuild(f);
        requestAnimationFrame(lean);
      };
      lean();
      return;
    }
    const viz = new Visualizer(() => this.player?.frame() ?? null, { height: 56, pitch: 7, lit: 'rgba(240, 86, 46, 0.95)' });
    const card = h('div', { class: 'chapter', 'aria-hidden': 'true' },
      h('div', { class: 'chapter__inner' },
        h('span', { class: 'chapter__k' }, 'Part'),
        h('span', { class: 'chapter__n' }, ROMAN[chapter] ?? String(chapter + 1)),
        h('span', { class: 'chapter__next' }, `Question ${String(this.index + 2).padStart(2, '0')} is coming`),
        h('span', { class: 'chapter__meter' }, viz.el, h('span', { class: 'chapter__line' }, h('i')))));
    viz.start();
    c.view.classList.add('is-gone');
    c.view.append(card);
    this.announce(`Part ${chapter + 1}. Building up to question ${this.index + 2}.`);
    const start = p.now;
    const len = info.bars * p.bar;
    const tick = (): void => {
      if (this.departure?.token !== d.token) return;
      const f = Math.min(1, Math.max(0, (p.now - start) / len));
      card.style.setProperty('--p', f.toFixed(4));
      viz.progress = f;
      // The camera leans in with the build-up.
      this.scene?.setBuild(f);
      requestAnimationFrame(tick);
    };
    tick();
  }

  /** The orb, in the middle of the space the question leaves free. */
  private showOrb(c: Current, next: number | null): void {
    this.dropOrb();
    c.form.classList.add('has-orb');
    const masthead = document.querySelector('.masthead');
    const nav = c.form.querySelector('.q__nav');
    const where = (): OrbBox | null => {
      if (!masthead || !nav) return null;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const form = c.form.getBoundingClientRect();
      const top = Math.max(0, masthead.getBoundingClientRect().bottom, this.els.progress.getBoundingClientRect().bottom);
      const bottom = Math.min(vh, nav.getBoundingClientRect().top);
      const left = Math.max(0, form.left);
      const right = Math.min(vw, form.right);
      const room = bottom - top;
      return { x: (left + right) / 2, y: top + room / 2, size: Math.min((right - left) * 0.9, room * 0.9, 600) };
    };
    this.orb = new Orb(() => this.player?.frame() ?? null, where, BRAND.colors)
      .label('Next', next === null ? 'Your track' : String(next).padStart(2, '0'))
      .start();
  }

  private dropOrb(): void {
    this.orb?.hide();
    this.orb = null;
  }

  /** The next part has arrived (or there is no music to wait for). */
  private land(): void {
    const d = this.departure;
    if (!d || d.fired) return;
    d.fired = true;
    cancelAnimationFrame(d.raf);
    this.departure = null;
    this.dropOrb();
    this.scene?.setBuild(0);
    d.then();
  }

  /** Stop waiting for the music (it was muted, paused or interrupted). */
  private flushDeparture(): void {
    const d = this.departure;
    if (!d || d.fired) return;
    const p = this.player;
    const last = this.index >= QUESTION_COUNT - 1;
    if (p?.looping && !last) void p.jump(this.index + 1);
    this.token++;
    d.token = this.token;
    this.land();
  }

  private back(): void {
    if (this.index === 0 || this.departure) return;
    this.index--;
    if (this.player?.looping) void this.player.jump(this.index);
    this.go('question', false);
  }

  private confirmRestart(): void {
    const b = this.ui.restart;
    if (!b.classList.contains('control--confirm')) {
      b.classList.add('control--confirm');
      b.replaceChildren(
        h('span', { class: 'control__label--wide' }, 'Sure? Start over'),
        h('span', { class: 'control__label--short' }, 'Sure?'),
      );
      this.announce('Press again to start over. Your answers will be cleared.');
      clearTimeout(this.confirmTimer);
      this.confirmTimer = window.setTimeout(() => this.resetRestartButton(), 3500);
      return;
    }
    this.restart();
  }

  private resetRestartButton(): void {
    this.ui.restart.classList.remove('control--confirm');
    this.ui.restart.replaceChildren(
      h('span', { class: 'control__label--wide' }, 'Start over'),
      h('span', { class: 'control__label--short' }, 'Restart'),
    );
  }

  private restart(): void {
    this.resetRestartButton();
    this.token++;
    this.typing?.cancel();
    this.departure = null;
    this.player?.reset();
    this.store.reset();
    this.paused = false;
    this.song = 'idle';
    this.index = 0;
    this.scene?.set(DEFAULT_SCENE);
    this.scene?.setEnergy(0.6);
    this.scene?.setBuild(0);
    this.go('intro');
  }

  private onKey(e: KeyboardEvent): void {
    if (this.view !== 'question' || !this.current || e.metaKey || e.ctrlKey || e.altKey) return;
    // Any key while a question writes itself in shows it whole.
    if (this.typing && !this.departure) {
      if (e.key !== 'Tab' && e.key !== 'Shift') {
        this.typing.finish();
        if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
      }
      return;
    }
    const t = e.target as HTMLElement;
    const typing = t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && t.type === 'text');
    if (typing || this.departure) return;
    const radios = this.current.radios;
    const i = 'abcdef'.indexOf(e.key.toLowerCase());
    if (radios && i >= 0 && i < radios.length) {
      e.preventDefault();
      radios[i].click();
      radios[i].focus();
      return;
    }
    if (e.key === 'Enter' && t instanceof HTMLInputElement && (t.type === 'radio' || t.type === 'range')) {
      e.preventDefault();
      this.next();
    }
  }

  // ── Views ───────────────────────────────────────────────────────────

  private stageFor(view: View): void {
    document.body.dataset.view = view;
    this.scene?.setStage(view);
  }

  private renderIntro(focus: boolean): void {
    this.view = 'intro';
    this.current = null;
    this.revealUI = null;
    this.stageFor('intro');
    this.scene?.setProgress(0);
    this.els.controls.hidden = true;
    this.els.progress.classList.remove('is-visible');

    const begin = h(
      'button',
      { class: 'round', type: 'button', 'data-cta': true },
      this.audioOK ? h('span', { class: 'round__icon', 'aria-hidden': 'true' }, trusted(ICON.soundOn)) : null,
      h('span', { class: 'round__main' }, 'Begin'),
      this.audioOK ? h('span', { class: 'round__sub' }, 'with sound') : null,
    );
    begin.addEventListener('click', () => {
      if (begin.getAttribute('aria-busy') !== 'true') void this.begin(this.audioOK, begin);
    });
    const silent = this.audioOK ? h('button', { class: 'btn btn--ghost', type: 'button' }, 'Begin without sound') : null;
    silent?.addEventListener('click', () => void this.begin(false));

    const m = this.manifest;
    const credit = (k: string, v: string): HTMLElement => h('div', null, h('dt', null, k), h('dd', null, v));
    const view = h(
      'section',
      { class: 'view intro', 'aria-labelledby': 'intro-title' },
      h('div', { class: 'intro__main' },
        h('p', { class: 'intro__kicker', 'data-enter': true, style: '--i:0' }, BRAND.line),
        h('h1', { class: 'intro__title display', id: 'intro-title', tabindex: '-1' },
          h('span', { class: 'intro__lead', 'data-enter': true, style: '--i:1' }, BRAND.invitation.lead),
          h('span', { class: 'intro__follow', 'data-enter': true, style: '--i:2' }, BRAND.invitation.follow)),
        h('p', { class: 'intro__body', 'data-enter': true, style: '--i:3' }, BRAND.invitation.body),
        h('div', { class: 'intro__actions', 'data-enter': true, style: '--i:4' },
          begin,
          h('div', { class: 'intro__alt' },
            h('p', { class: 'intro__note' },
              this.audioOK
                ? 'Headphones recommended. Start with your volume low — it builds. You can mute or pause at any time.'
                : 'Sound isn’t available here, but the questions still work.'),
            silent)),
        h('p', { class: 'intro__privacy', 'data-enter': true, style: '--i:5' }, BRAND.privacy)),
      h('dl', { class: 'intro__credits', 'data-enter': true, style: '--i:6' },
        credit('Key', m?.key ?? KEY_LABEL),
        credit('Tempo', `${this.bpm} BPM`),
        credit('Genre', 'Bass house'),
        credit('Track', m?.full ? fmt(m.full.seconds) : '—'),
        credit('Yours', 'After question 15')),
    );
    this.els.stage.replaceChildren(view);
    this.scene?.setFocus(begin);
    if (focus) (view.querySelector('#intro-title') as HTMLElement).focus({ preventScroll: true });
  }

  private renderQuestion(typed: boolean): void {
    const q = QUESTIONS[this.index];
    this.typing?.cancel();
    this.typing = null;
    this.stageFor('question');
    this.scene?.setProgress(this.index / (QUESTION_COUNT - 1));
    this.els.controls.hidden = false;
    this.els.progress.classList.add('is-visible');
    this.renderControls();
    this.updateProgress();
    this.startMeter();
    this.player?.sfx.resetSlide();

    const value = this.store.value(q.id);
    const control = renderControl({
      q,
      value,
      change: (v) => this.answer(q, v),
      keystroke: (ch) => this.player?.sfx.key(ch),
      hover: (i) => !this.departure && this.player?.sfx.hover(i),
      slide: (v) => this.player?.sfx.slide(v),
      submit: () => this.next(),
    });

    const cont = h('button', { class: 'btn btn--primary', type: 'submit' });
    const backBtn = h('button', { class: 'btn btn--text btn--plain', type: 'button' },
      h('span', { class: 'btn__arrow btn__arrow--back', 'aria-hidden': 'true' }, '←'), ' Back');
    backBtn.addEventListener('click', () => this.back());

    const hintText =
      q.hint ??
      (q.kind === 'choice' || q.kind === 'visual' || q.kind === 'material' || q.kind === 'hour' || q.kind === 'palette'
        ? 'Choose one. Change your mind as often as you like.'
        : '');
    const hint = h('p', { class: 'q__hint', id: 'q-hint', 'data-enter': true, style: '--i:2' },
      h('span', { class: 'tag' }, q.required ? 'Required' : 'Optional'),
      hintText);
    const keys = keysHint(q, control.radios?.length ?? 0);

    const waitText = h('span', { class: 'q__wait-text' });
    const waitLine = h('span', { class: 'q__wait-line', 'aria-hidden': 'true' }, h('i'));
    // While the phrase plays out, the music shows itself on the line.
    const viz = new Visualizer(() => this.player?.frame() ?? null, { height: 40 });
    const wait = h('div', { class: 'q__wait', role: 'status' }, waitText, h('span', { class: 'q__meter' }, viz.el, waitLine));
    wait.hidden = true;

    const animate = typed && !reducedMotion();
    const words = h('span', { class: 'q__type', 'aria-hidden': 'true' }, emphasis(q.prompt));
    const prompt = h('h2', { class: 'q__prompt', id: 'q-title', tabindex: '-1', ...(animate ? {} : { 'data-enter': true, style: '--i:1' }) },
      h('span', { class: 'sr-only' }, plain(q.prompt)),
      words);

    const nav = h('div', { class: 'q__nav', 'data-enter': true, style: '--i:8' },
      this.index > 0 ? backBtn : keys ? h('span', { class: 'q__keys' }, keys) : h('span'),
      h('div', { class: 'q__nav-end' },
        this.index > 0 && keys ? h('span', { class: 'q__keys' }, keysHint(q, control.radios?.length ?? 0)) : null,
        cont),
      wait);
    const body = h('div', { class: 'q__body' }, hint, h('div', { class: 'q__control' }, control.el));

    const form = h(
      'form',
      { class: 'q__sheet', novalidate: true },
      h('header', { class: 'q__head', 'data-enter': true, style: '--i:0' },
        h('p', { class: 'q__count' },
          h('span', { class: 'q__num', 'aria-hidden': 'true' }, String(this.index + 1).padStart(2, '0')),
          h('span', { class: 'q__of', 'aria-hidden': 'true' }, `of ${QUESTION_COUNT}`),
          h('span', { class: 'sr-only' }, `Question ${this.index + 1} of ${QUESTION_COUNT}`))),
      prompt,
      body,
      nav,
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.next();
    });

    const view = h('section', { class: `view q q--${q.kind}`, 'aria-labelledby': 'q-title' }, form);
    this.current = { ...control, q, view, form, cont, hint, wait, waitText, waitLine, viz };
    this.updateQuestionState(value);
    this.els.stage.replaceChildren(view);
    this.scene?.setFocus(cont);
    this.announce(`Question ${this.index + 1} of ${QUESTION_COUNT}`);

    const ready = (): void => {
      view.classList.remove('is-typing');
      body.removeAttribute('inert');
      nav.removeAttribute('inert');
      const target = control.focus ?? prompt;
      target.focus({ preventScroll: true });
    };
    if (!animate) return ready();

    // The question writes itself in; the answers follow once it's said.
    view.classList.add('is-typing');
    body.setAttribute('inert', '');
    nav.setAttribute('inert', '');
    prompt.focus({ preventScroll: true });
    const typing = typewriter(words, this.index * 7919 + 13);
    this.typing = typing;
    const skip = (): void => typing.finish();
    view.addEventListener('pointerdown', skip, { once: true });
    void typing.done.then(() => {
      view.removeEventListener('pointerdown', skip);
      if (this.typing !== typing) return;
      this.typing = null;
      ready();
    });
  }

  private answer(q: Question, v: AnswerValue | undefined): void {
    const before = this.store.value(q.id);
    this.store.set(q.id, v);
    if (q.kind !== 'text' && q.kind !== 'range' && before !== v) {
      this.scene?.ripple();
      const i = q.options.findIndex((o) => o.id === v);
      if (i >= 0) this.player?.sfx.select(i);
    }
    if (this.current?.q.id === q.id) this.updateQuestionState(v);
  }

  /** The continue button's wording. */
  private updateQuestionState(value: AnswerValue | undefined): void {
    const c = this.current;
    if (!c) return;
    const q = c.q;
    const answered = value !== undefined;
    const isLast = this.index === QUESTION_COUNT - 1;
    const label = !q.required && !answered ? 'Skip' : isLast ? 'Finish my track' : 'Continue';
    c.cont.replaceChildren(label, ' ', h('span', { class: 'btn__arrow', 'aria-hidden': 'true' }, '→'));
    c.cont.setAttribute('aria-disabled', String(q.required && !answered && q.kind !== 'range'));
  }

  private renderControls(): void {
    const s = this.ui.sound;
    const on = this.sound === 'on';
    s.setAttribute('aria-pressed', String(on));
    s.classList.add('control--icon-narrow');
    this.eq = [h('i'), h('i'), h('i'), h('i')];
    s.replaceChildren(
      h('span', { class: 'control__dot', 'aria-hidden': 'true' }),
      h('span', { class: 'control__eq', 'aria-hidden': 'true' }, this.eq),
      h('span', { class: 'control__icon', 'aria-hidden': 'true' }, trusted(on ? ICON.soundOn : ICON.soundOff)),
      h('span', { class: 'control__sr-narrow' }, 'Sound'),
      h('span', { class: 'control__state', 'aria-hidden': 'true' }, on ? 'on' : 'off'),
    );
    s.hidden = !this.audioOK;

    const p = this.ui.pause;
    const songLive = this.view === 'reveal' && (this.song === 'playing' || this.song === 'paused');
    const showPaused = this.view === 'reveal' ? this.song !== 'playing' : this.paused;
    p.hidden = !this.player || this.sound === 'off' || (this.view === 'reveal' ? !songLive : !this.player.ready && !this.paused);
    p.setAttribute('aria-label', showPaused ? 'Play music' : 'Pause music');
    p.replaceChildren(trusted(showPaused ? ICON.play : ICON.pause), h('span', { class: 'control__label--wide' }, showPaused ? 'Play' : 'Pause'));
    p.classList.add('control--icon-narrow');
  }

  private updateProgress(): void {
    const spans = Array.from(this.els.progress.children) as HTMLElement[];
    const a = this.store.get();
    spans.forEach((s, i) => {
      s.classList.toggle('is-done', a[QUESTIONS[i].id] !== undefined);
      s.classList.toggle('is-current', this.view === 'question' && i === this.index);
    });
  }

  // ── Reveal ──────────────────────────────────────────────────────────

  private renderReveal(): void {
    this.current = null;
    this.typing = null;
    this.stageFor('reveal');
    this.scene?.setProgress(0);
    this.scene?.setEnergy(0.6);
    this.els.controls.hidden = false;
    this.els.progress.classList.remove('is-visible');
    const answers = this.store.get();
    const name = trackName(answers);
    const m = this.manifest;
    const total = m?.full?.seconds ?? 0;

    const play = h('button', { class: 'round player__play', type: 'button', 'data-cta': true });
    play.addEventListener('click', () => void this.playButton());
    const replay = h('button', { class: 'btn btn--ghost', type: 'button' }, trusted(ICON.replay), 'From the top');
    replay.addEventListener('click', () => void this.replay());

    const parts = m?.parts ?? [];
    const secs = parts.map((p, i) =>
      h('div', { class: `timeline__sec${p.kind === 'transition' ? ' is-build' : ''}`, style: `flex:${p.bars};--c:${PART_COLORS[i] ?? '#888'}` },
        p.kind === 'question' ? String((p.question ?? 0) + 1) : ''));
    const head = h('div', { class: 'timeline__head', 'aria-hidden': 'true' });
    const bar = h('div', { class: 'timeline__bar', 'aria-hidden': 'true' }, secs, head);
    const viz = new Visualizer(() => this.player?.frame() ?? null, { height: 44, pitch: 6 });
    const clock = h('span', null, `0:00 / ${fmt(total)}`);
    const nowLabel = h('span', { class: 'timeline__now' });
    const time = h('p', { class: 'timeline__time' }, clock, nowLabel);

    const actions = h('div', { class: 'player__actions' }, replay);
    if (m?.full) actions.append(this.downloadButton(name.title));
    const handle = (text: string): Array<string | HTMLElement> =>
      text.split('{handle}').flatMap((part, i) => (i ? [h('strong', null, BRAND.handle), part] : [part]));
    const terms = h('p', { class: 'player__terms' },
      'Yours to play every day. On social media, tag ', h('strong', null, BRAND.handle), '.');

    const rows = QUESTIONS.map((q, i) => {
      const a = answerText(q, answers[q.id]);
      return h('li', { class: 'label__row' },
        h('span', { class: 'label__n', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')),
        h('span', { class: 'label__layer' }, plain(q.prompt)),
        h('span', { class: `label__answer${a.empty ? ' is-empty' : ''}` }, a.text));
    });

    const restart = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Begin again');
    restart.addEventListener('click', () => this.restart());

    const view = h(
      'section',
      { class: 'view reveal', 'aria-labelledby': 'track-title' },
      h('div', { class: 'reveal__hero' },
        h('p', { class: 'eyebrow', 'data-enter': true, style: '--i:0' }, `${BRAND.reveal.kicker} · ${name.catalog}`),
        h('h1', { class: 'reveal__title display', id: 'track-title', tabindex: '-1', 'data-enter': true, style: '--i:1' }, name.title),
        h('p', { class: 'reveal__mix', 'data-enter': true, style: '--i:2' }, BRAND.reveal.subtitle),
        h('p', { class: 'reveal__meta', 'data-enter': true, style: '--i:3' },
          h('span', null, m?.key ?? KEY_LABEL), h('span', null, `${this.bpm} BPM`), h('span', null, fmt(total)), h('span', null, 'Bass house')),
        h('div', { class: 'player', 'data-enter': true, style: '--i:4' },
          play,
          h('div', { class: 'timeline' }, viz.el, bar, time),
          actions,
          m?.full ? terms : null)),
      h('div', { class: 'reveal__body' },
        h('p', { class: 'reveal__line' }, BRAND.reveal.line),
        h('section', { class: 'terms', 'aria-labelledby': 'terms-title' },
          h('h2', { class: 'terms__title', id: 'terms-title' }, 'How you can use it'),
          h('ul', { class: 'terms__list' },
            h('li', { class: 'terms__item is-yes' }, h('span', { class: 'terms__k' }, 'Listen'), h('span', null, handle(BRAND.usage.listen))),
            h('li', { class: 'terms__item is-yes' }, h('span', { class: 'terms__k' }, 'Post'), h('span', null, handle(BRAND.usage.post))),
            h('li', { class: 'terms__item is-no' }, h('span', { class: 'terms__k' }, 'Not included'), h('span', null, handle(BRAND.usage.other))))),
        h('section', { class: 'label', 'aria-labelledby': 'label-title' },
          h('div', { class: 'label__head' },
            h('h2', { class: 'label__title', id: 'label-title' }, 'Your answers'),
            h('p', { class: 'label__care' }, `${name.title} · ${name.catalog}`)),
          h('ol', { class: 'label__rows' }, rows),
          h('div', { class: 'label__foot' },
            h('span', null, `${m?.key ?? KEY_LABEL} at ${this.bpm} BPM. Care: play loud, wear often.`),
            h('span', null, BRAND.name))),
        h('footer', { class: 'reveal__foot' },
          h('p', { class: 'reveal__privacy' },
            `${BRAND.line} Your answers were never sent anywhere, and they’re gone when you close the page.`),
          restart)),
    );

    this.revealUI = { play, head, bar, secs, time: clock, now: nowLabel, viz };
    this.song = 'idle';
    this.els.stage.replaceChildren(view);
    viz.start();
    this.startMeter();
    this.scene?.setFocus(play);
    this.renderControls();
    this.renderPlayer();
    (view.querySelector('#track-title') as HTMLElement).focus({ preventScroll: true });
    // The whole track loads now; with the sound on, it starts as soon as it's here.
    void this.loadTrack();
    const p = this.player;
    if (p && this.sound === 'on' && !this.paused && p.ready) {
      this.announce(`Your track is ready: ${name.title}. It starts in a moment.`);
      this.song = 'loading';
      this.renderPlayer();
      void this.loadTrack().then(async (t) => {
        const ok = !!t && this.view === 'reveal' && this.song === 'loading' && (await p.playSong(true, t.url));
        if (ok || this.view !== 'reveal' || this.song === 'playing') return;
        // Some browsers only start media from a click: the Play button is there.
        this.song = 'idle';
        this.renderPlayer();
      });
    } else this.announce(`Your track is ready: ${name.title}. Press play to hear it from the top.`);
  }

  /** Fetch the finished track once, with progress, into a local copy. */
  private loadTrack(): Promise<{ blob: Blob; url: string } | null> {
    if (this.trackLoad) return this.trackLoad;
    const m = this.manifest;
    if (!m?.full) return Promise.resolve(null);
    const full = m.full;
    const job = (async () => {
      try {
        const r = await fetch(this.base + full.file);
        if (!r.ok || !r.body) throw new Error(`${r.status}`);
        const total = Number(r.headers.get('content-length')) || full.bytes;
        const reader = r.body.getReader();
        const chunks: BlobPart[] = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          got += value.length;
          this.trackProgress = Math.min(0.99, got / total);
          this.showTrackProgress();
        }
        const blob = new Blob(chunks, { type: 'audio/mpeg' });
        this.trackProgress = 1;
        this.showTrackProgress();
        return { blob, url: URL.createObjectURL(blob) };
      } catch (err) {
        console.warn('Couldn’t load the full track', err);
        this.trackLoad = null; // let the next press try again
        this.trackProgress = 0;
        this.showTrackProgress();
        return null;
      }
    })();
    this.trackLoad = job;
    return job;
  }

  private showTrackProgress(): void {
    const ui = this.revealUI;
    if (!ui) return;
    const f = this.trackProgress;
    ui.now.textContent = f > 0 && f < 1 ? `Loading ${Math.round(f * 100)}%` : '';
  }

  private async playButton(): Promise<void> {
    const p = this.player;
    if (!p) return this.toast('Sound isn’t available here. You can still download the track.');
    if (this.song === 'playing') {
      p.pauseSong();
      return;
    }
    if (!(await this.wantSound())) return;
    const fromStart = this.song === 'ended' || p.songPosition === 0 || p.songPosition >= p.songDuration - 0.2;
    this.song = 'loading';
    this.renderPlayer();
    const t = await this.loadTrack();
    const ok = !!t && (await p.playSong(fromStart, t.url));
    if (!ok) {
      this.song = 'idle';
      this.renderPlayer();
      this.toast('The track couldn’t play. Try again, or download it.');
    }
  }

  private async replay(): Promise<void> {
    const p = this.player;
    if (!p || !(await this.wantSound())) return;
    this.song = 'loading';
    this.renderPlayer();
    const t = await this.loadTrack();
    if (!t || !(await p.playSong(true, t.url))) {
      this.song = 'idle';
      this.renderPlayer();
    }
  }

  private async wantSound(): Promise<boolean> {
    const p = this.player;
    if (!p || !(await p.unlock())) {
      this.toast('Sound isn’t available right now. You can still download the track.');
      return false;
    }
    if (this.sound === 'off') {
      this.sound = 'on';
      p.setMuted(false);
    }
    this.paused = false;
    return true;
  }

  private renderPlayer(): void {
    const ui = this.revealUI;
    if (!ui) return;
    const playing = this.song === 'playing' || this.song === 'loading';
    ui.play.replaceChildren(trusted(playing ? ICON.pause : ICON.play));
    ui.play.setAttribute('aria-label', playing ? 'Pause your track' : this.song === 'ended' ? 'Play your track again' : 'Play your track');
    ui.play.classList.toggle('is-busy', this.song === 'loading');
    if (!playing) this.scene?.setEnergy(0.6);
  }

  private startTimeline(): void {
    cancelAnimationFrame(this.raf);
    const parts = this.manifest?.parts ?? [];
    let shown = -2;
    const tick = (): void => {
      const ui = this.revealUI;
      const p = this.player;
      if (!ui || !p || this.view !== 'reveal') return;
      const total = p.songDuration || 1;
      const pos = this.song === 'ended' ? total : p.songPosition;
      ui.head.style.setProperty('--x', `${(pos / total) * ui.bar.clientWidth}px`);
      ui.time.textContent = `${fmt(pos)} / ${fmt(total)}`;
      ui.viz.progress = pos / total;
      let now = -1;
      parts.forEach((s, i) => {
        if (pos >= s.start && pos < s.start + s.bars * p.bar && this.song === 'playing') now = i;
      });
      const s = parts[now];
      // The camera leans into the build-ups here too.
      this.scene?.setBuild(s?.kind === 'transition' ? (pos - s.start) / (s.bars * p.bar) : 0);
      if (now !== shown) {
        if (now >= 0 && shown >= -1) this.scene?.ripple();
        shown = now;
        ui.secs.forEach((el, i) => el.classList.toggle('is-now', i === now));
        ui.now.textContent = s ? (s.kind === 'transition' ? 'Build-up' : `Part ${(s.question ?? 0) + 1}`) : '';
        if (s) this.scene?.setEnergy(s.kind === 'transition' ? 1 : 0.4 + 0.6 * ((s.question ?? 0) / (QUESTION_COUNT - 1)));
      }
      if (this.song === 'playing' || this.song === 'loading') this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  /** The finished track, only on this page, only after the fifteenth answer. */
  private downloadButton(title: string): HTMLButtonElement {
    const btn = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Download .mp3');
    btn.addEventListener('click', async () => {
      if (btn.getAttribute('aria-busy') === 'true') return;
      btn.setAttribute('aria-busy', 'true');
      const show = (): void => void (btn.textContent = `Preparing… ${Math.round(this.trackProgress * 100)}%`);
      const timer = window.setInterval(show, 120);
      show();
      try {
        const t = await this.loadTrack();
        window.clearInterval(timer);
        if (!t) throw new Error('track unavailable');
        btn.textContent = 'Saving…';
        const outcome = await saveFile(t.blob, fileName(`${BRAND.name} - ${title}`));
        if (outcome === 'failed') throw new Error('save failed');
        btn.textContent = outcome === 'saved' ? 'Saved — download again' : 'Download .mp3';
        if (outcome === 'saved') this.announce('Your track has been downloaded as an MP3 file.');
      } catch (err) {
        console.error(err);
        btn.textContent = 'Couldn’t download — try again';
      } finally {
        window.clearInterval(timer);
        btn.removeAttribute('aria-busy');
      }
    });
    return btn;
  }

  // ── Small things ────────────────────────────────────────────────────

  private announce(text: string): void {
    this.els.announcer.textContent = '';
    window.setTimeout(() => (this.els.announcer.textContent = text), 40);
  }

  private toast(text: string): void {
    document.querySelector('.toast')?.remove();
    const t = h('div', { class: 'toast', role: 'status' }, text);
    document.body.append(t);
    window.setTimeout(() => t.remove(), 6000);
  }
}

/** A file name every browser keeps: plain ASCII (some drop names with accents or curly quotes). */
function fileName(name: string): string {
  const ascii = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[^A-Za-z0-9 ,.'()-]+/g, '')
    .replace(/[\s.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `${ascii || 'Your track'}.mp3`;
}

function keysHint(q: Question, count: number): HTMLElement | string {
  if (q.kind === 'text') return '';
  if (q.kind === 'range') return h('span', null, h('kbd', null, '←'), ' ', h('kbd', null, '→'), ' then ', h('kbd', null, 'Enter'));
  if (!count) return '';
  return h('span', null, 'Keys ', h('kbd', null, 'A'), '–', h('kbd', null, 'ABCDEF'[count - 1]), ' then ', h('kbd', null, 'Enter'));
}
