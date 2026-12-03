/**
 * The experience controller: one continuous journey
 *   invitation → fifteen questions → reveal
 * wiring answers (store) to sound (engine) and image (scene).
 *
 * The scene fills the screen behind everything; each view decides where
 * its text sits (on a calm veil or an opaque sheet) and tells the scene
 * which stage it is, how far along the journey is, and which action is the
 * main one (nearing it calms the scene).
 */
import { BRAND } from '../brand';
import { QUESTIONS, QUESTION_COUNT, type Question } from '../data/questions';
import { AnswerStore, type AnswerValue } from '../state/store';
import { Engine, type EngineEvent } from '../music/engine';
import { deriveArrangement } from '../music/mapping';
import { PIECE_MAP, PIECE_SECONDS } from '../music/score';
import { encodeWav, renderPiece } from '../music/render';
import { BPM, KEY_LABEL } from '../music/theory';
import { Scene, type Pulse } from '../visual/scene';
import { DEFAULT_SCENE, deriveScene } from '../visual/params';
import { emphasis, h, ICON, plain, trusted } from './dom';
import { describe, portrait, trackName } from './portrait';
import { renderControl, type Rendered } from './question';

type View = 'intro' | 'question' | 'reveal';
type PieceState = 'idle' | 'queued' | 'playing' | 'paused' | 'ended';

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** How lively the scene is in each section of the piece. */
const SECTION_ENERGY: Record<string, number> = { Lift: 0.7, Drop: 1, Break: 0.45, Outro: 0.5 };
const fmt = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class App {
  private store = new AnswerStore();
  private engine = new Engine();
  private scene: Scene | null = null;
  private view: View = 'intro';
  private index = 0;
  private editing = false;
  private sound: 'on' | 'off' = 'off';
  private paused = false;
  private piece: PieceState = 'idle';
  private readonly audioOK = Engine.supported();
  private readonly offlineOK = typeof OfflineAudioContext !== 'undefined';
  private current: (Rendered & { q: Question; now: HTMLElement; nowText: HTMLElement; cont: HTMLButtonElement; hint: HTMLElement }) | null = null;
  private section = -1;
  private revealUI: { play: HTMLButtonElement; head: HTMLElement; bar: HTMLElement; secs: HTMLElement[]; time: HTMLElement; now: HTMLElement } | null = null;
  private raf = 0;
  private confirmTimer = 0;
  private downloadUrl: string | null = null;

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
      const arr = deriveArrangement(answers);
      this.engine.setArrangement(arr);
      this.scene?.set(deriveScene(answers));
      if (changed) this.updateProgress();
    });
    this.engine.setArrangement(deriveArrangement({}));
    this.engine.onEvent = (e) => this.onEngine(e);

    this.ui.sound.addEventListener('click', () => this.toggleSound());
    this.ui.pause.addEventListener('click', () => this.togglePause());
    this.ui.restart.addEventListener('click', () => this.confirmRestart());
    this.resetRestartButton();
    this.els.controls.append(this.ui.sound, this.ui.pause, this.ui.restart);
    this.els.progress.append(...QUESTIONS.map(() => h('span')));
    document.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('pagehide', () => void this.engine.dispose());
    // The masthead takes solid ground once content scrolls beneath it.
    const onScroll = (): void => void document.body.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });

    this.renderIntro(false);
    if (import.meta.env.DEV) (window as unknown as { __ss: unknown }).__ss = { app: this, engine: this.engine, store: this.store, scene: this.scene };
  }

  // ── Audio state ─────────────────────────────────────────────────────

  private async begin(withSound: boolean): Promise<void> {
    if (withSound) {
      if (!this.audioOK) {
        this.toast('Sound isn’t available in this browser. Everything else works — your portrait will describe the track.');
      } else if (await this.engine.unlock()) {
        this.sound = 'on';
        this.engine.setMuted(false);
        this.engine.startLoop();
      } else {
        this.toast('Your browser kept the sound off. Press “Sound off” at the top to try again.');
      }
    }
    this.index = 0;
    this.go('question');
  }

  private async toggleSound(): Promise<void> {
    if (!this.audioOK) {
      this.toast('Sound isn’t available in this browser.');
      return;
    }
    if (this.sound === 'on') {
      this.sound = 'off';
      this.engine.setMuted(true);
      this.renderControls();
      this.announce('Sound off');
      return;
    }
    if (!(await this.engine.unlock())) {
      this.toast('Your browser kept the sound off. Try once more, or check the tab isn’t muted.');
      return;
    }
    this.sound = 'on';
    this.engine.setMuted(false);
    if (!this.engine.isRunning && !this.paused) {
      if (this.view === 'reveal') this.startPiece();
      else if (this.view === 'question') this.engine.startLoop();
    }
    this.renderControls();
    this.announce('Sound on');
  }

  private async togglePause(): Promise<void> {
    if (!this.engine.ready && !this.paused) return;
    if (this.paused) {
      this.paused = false;
      const ok = await this.engine.resume();
      if (!ok) {
        this.paused = true;
        this.toast('Couldn’t resume the sound. Tap again.');
      } else if (this.view === 'reveal' && this.piece === 'paused') {
        this.piece = 'playing';
        this.startTimeline();
      }
      this.announce(ok ? 'Playing' : 'Paused');
    } else {
      this.paused = true;
      await this.engine.pause();
      if (this.view === 'reveal' && (this.piece === 'playing' || this.piece === 'queued')) this.piece = 'paused';
      this.announce('Paused');
    }
    this.renderControls();
    this.renderPlayer();
  }

  private onEngine(e: EngineEvent): void {
    switch (e.type) {
      case 'piece-start':
        this.piece = 'playing';
        this.renderPlayer();
        this.startTimeline();
        break;
      case 'bar':
        if (e.pieceBar === 2 || e.pieceBar === 16) this.rippleAt(e.time);
        break;
      case 'ended':
        this.piece = 'ended';
        this.renderPlayer();
        this.renderControls();
        this.announce('Your track has finished. Press play to hear it again.');
        break;
      case 'interrupted':
        this.paused = true;
        if (this.piece === 'playing') this.piece = 'paused';
        this.renderControls();
        this.renderPlayer();
        this.toast('Your device paused the sound. Press play to carry on.');
        break;
    }
  }

  /** Visual pulse source: the real analyser, or a silent stand-in beat. */
  private pulse(): Pulse {
    const f = this.engine.frame();
    if (f.playing) return { kick: Math.min(1, f.low * 1.5), high: f.high * 2 };
    if (this.view === 'intro' || this.store.value('entrance') === undefined || this.paused) return { kick: 0, high: 0 };
    const beat = ((performance.now() / 1000) * (BPM / 60)) % 1;
    return { kick: Math.exp(-beat * 7) * 0.45, high: 0 };
  }

  private rippleAt(time: number): void {
    const delay = Math.max(0, (time - this.engine.currentTime) * 1000);
    setTimeout(() => this.scene?.ripple(), delay);
  }

  // ── Navigation ──────────────────────────────────────────────────────

  private go(view: View, focusIndex?: number): void {
    if (focusIndex !== undefined) this.index = focusIndex;
    const old = this.els.stage.firstElementChild as HTMLElement | null;
    const swap = (): void => {
      cancelAnimationFrame(this.raf);
      this.view = view;
      document.body.classList.remove('is-scrolled');
      if (view === 'intro') this.renderIntro(true);
      if (view === 'question') this.renderQuestion();
      if (view === 'reveal') this.renderReveal();
      window.scrollTo({ top: 0 });
    };
    if (old && !reducedMotion()) {
      old.classList.add('is-leaving');
      setTimeout(swap, 260);
    } else swap();
  }

  private next(): void {
    const c = this.current;
    if (!c) return;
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
    this.scene?.ripple();
    if (this.editing) return this.backToTrack();
    if (this.index >= QUESTION_COUNT - 1) {
      this.go('reveal');
      this.startPiece();
      return;
    }
    this.index++;
    this.go('question');
  }

  private back(): void {
    if (this.index === 0) return;
    this.index--;
    this.go('question');
  }

  private edit(i: number): void {
    this.editing = true;
    this.piece = 'idle';
    // Editing goes back to the loop, so the change can be heard in place.
    // If the listener had paused, it stays paused, cued to the loop.
    if (this.paused) this.engine.cue('loop');
    else if (this.engine.ready) this.engine.backToLoop();
    this.go('question', i);
  }

  private backToTrack(): void {
    this.editing = false;
    if (this.paused) {
      this.engine.cue('piece');
      this.piece = 'paused';
    } else if (this.engine.ready) {
      this.piece = 'queued';
      this.engine.restartPiece();
    } else this.piece = 'idle';
    this.go('reveal');
  }

  private startPiece(): void {
    if (!this.engine.ready || this.sound !== 'on') {
      this.piece = 'idle';
      return;
    }
    this.paused = false;
    this.piece = 'queued';
    this.engine.playPiece();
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
    this.engine.reset();
    this.store.reset();
    this.editing = false;
    this.paused = false;
    this.piece = 'idle';
    this.index = 0;
    if (this.downloadUrl) URL.revokeObjectURL(this.downloadUrl);
    this.downloadUrl = null;
    this.scene?.set(DEFAULT_SCENE);
    this.go('intro');
  }

  private onKey(e: KeyboardEvent): void {
    if (this.view !== 'question' || !this.current || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement;
    const typing = t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && t.type === 'text');
    if (typing) return;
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

  /** Tell the page and the scene which view is on screen. */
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

    // The round action: the main way in. Its ring answers the pointer.
    const begin = h(
      'button',
      { class: 'round', type: 'button', 'data-cta': true },
      this.audioOK ? h('span', { class: 'round__icon', 'aria-hidden': 'true' }, trusted(ICON.soundOn)) : null,
      h('span', { class: 'round__main' }, 'Begin'),
      this.audioOK ? h('span', { class: 'round__sub' }, 'with sound') : null,
    );
    begin.addEventListener('click', () => void this.begin(this.audioOK));
    const silent = this.audioOK ? h('button', { class: 'btn btn--ghost', type: 'button' }, 'Begin without sound') : null;
    silent?.addEventListener('click', () => void this.begin(false));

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
                : 'Sound isn’t available in this browser, but the questions and your track’s portrait still work.'),
            silent)),
        h('p', { class: 'intro__privacy', 'data-enter': true, style: '--i:5' }, BRAND.privacy)),
      h('dl', { class: 'intro__credits', 'data-enter': true, style: '--i:6' },
        credit('Key', KEY_LABEL),
        credit('Tempo', `${BPM} BPM`),
        credit('Genre', 'Bass house'),
        credit('Time', 'About five minutes'),
        credit('Made', 'Live, in your browser')),
    );
    this.els.stage.replaceChildren(view);
    this.scene?.setFocus(begin);
    if (focus) (view.querySelector('#intro-title') as HTMLElement).focus({ preventScroll: true });
  }

  private renderQuestion(): void {
    const q = QUESTIONS[this.index];
    this.stageFor('question');
    this.scene?.setProgress(this.index / (QUESTION_COUNT - 1));
    this.engine.setTyping(false);
    this.els.controls.hidden = false;
    this.els.progress.classList.add('is-visible');
    this.renderControls();
    this.updateProgress();

    const value = this.store.value(q.id);
    const control = renderControl({
      q,
      value,
      answers: this.store.get(),
      change: (v) => this.answer(q, v),
      keystroke: (ch) => this.engine.typeKey(ch),
      typing: (active) => this.engine.setTyping(active),
      submit: () => this.next(),
    });

    const isLast = this.index === QUESTION_COUNT - 1;
    const cont = h('button', { class: 'btn btn--primary', type: 'submit' });
    const backBtn = h('button', { class: 'btn btn--text btn--plain', type: 'button' },
      h('span', { class: 'btn__arrow btn__arrow--back', 'aria-hidden': 'true' }, '←'), ' Back');
    backBtn.addEventListener('click', () => this.back());
    const backToTrack = h('button', { class: 'btn btn--text btn--plain', type: 'button' }, 'Cancel');
    backToTrack.addEventListener('click', () => this.backToTrack());

    const hintText =
      q.hint ??
      (q.kind === 'choice' || q.kind === 'visual' || q.kind === 'material' || q.kind === 'hour' || q.kind === 'palette'
        ? 'Choose one. Change your mind as often as you like.'
        : '');
    const hint = h('p', { class: 'q__hint', id: 'q-hint', 'data-enter': true, style: '--i:2' },
      h('span', { class: 'tag' }, q.required ? 'Required' : 'Optional'),
      hintText);

    const layer = q.layer.replace('Your words · ', 'Your words: ');
    const nowText = h('span', { class: 'q__now-text' });
    const now = h('p', { class: 'q__now', 'aria-live': 'polite', 'data-enter': true, style: '--i:8' },
      h('span', { class: 'q__now-k' }, `${q.layer.startsWith('Your words') ? 'Your words' : q.layer}:`), nowText);
    const keys = keysHint(q, control.radios?.length ?? 0);

    const form = h(
      'form',
      { class: 'q__sheet', novalidate: true },
      h('header', { class: 'q__head', 'data-enter': true, style: '--i:0' },
        h('p', { class: 'q__count' },
          h('span', { class: 'q__num', 'aria-hidden': 'true' }, String(this.index + 1).padStart(2, '0')),
          h('span', { class: 'q__of', 'aria-hidden': 'true' }, `of ${QUESTION_COUNT}`),
          h('span', { class: 'sr-only' }, `Question ${this.index + 1} of ${QUESTION_COUNT}`)),
        h('p', { class: 'q__layer' }, h('span', { class: 'q__layer-k' }, 'Writes '), h('b', null, layer))),
      h('h2', { class: 'q__prompt', id: 'q-title', tabindex: '-1', 'data-enter': true, style: '--i:1' }, emphasis(q.prompt)),
      hint,
      h('div', { class: 'q__control' }, control.el),
      now,
      h('div', { class: 'q__nav' },
        this.editing ? backToTrack : this.index > 0 ? backBtn : keys ? h('span', { class: 'q__keys' }, keys) : h('span'),
        h('div', { class: 'q__nav-end' },
          this.index > 0 && !this.editing && keys ? h('span', { class: 'q__keys' }, keysHint(q, control.radios?.length ?? 0)) : null,
          cont)),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.next();
    });

    const view = h('section', { class: `view q q--${q.kind}`, 'aria-labelledby': 'q-title' }, form);
    this.current = { ...control, q, now, nowText, cont, hint };
    this.updateQuestionState(value);
    cont.dataset.last = String(isLast);
    this.els.stage.replaceChildren(view);
    this.scene?.setFocus(cont);
    this.announce(`Question ${this.index + 1} of ${QUESTION_COUNT}`);
    const target = control.focus ?? (view.querySelector('#q-title') as HTMLElement);
    target.focus({ preventScroll: true });
  }

  private answer(q: Question, v: AnswerValue | undefined): void {
    const before = this.store.value(q.id);
    this.store.set(q.id, v);
    if (q.kind !== 'text' && q.kind !== 'range' && before !== v) this.scene?.ripple();
    if (this.current?.q.id === q.id) this.updateQuestionState(v);
  }

  /** The "now in the track" line and the continue button's wording. */
  private updateQuestionState(value: AnswerValue | undefined): void {
    const c = this.current;
    if (!c) return;
    const q = c.q;
    const answered = value !== undefined;
    let line: string;
    if (q.kind === 'range' && !answered) line = 'Move it, and the track follows.';
    else if (q.kind === 'text' && !answered) line = q.effectEmpty.replace('Left unsaid — ', 'Leave it blank, and ');
    else if (!answered) line = 'Choose one, and it joins the track.';
    else line = describe(q, value).effect;
    if (q.kind === 'text' && !answered) line = 'Every letter you type finds a note in F minor.';
    c.nowText.textContent = line;
    c.now.classList.toggle('is-idle', !answered);

    const isLast = this.index === QUESTION_COUNT - 1;
    const label = this.editing ? 'Back to my track' : !q.required && !answered ? 'Skip' : isLast ? 'Hear it back' : 'Continue';
    c.cont.replaceChildren(label, ' ', h('span', { class: 'btn__arrow', 'aria-hidden': 'true' }, '→'));
    c.cont.setAttribute('aria-disabled', String(q.required && !answered && q.kind !== 'range'));
  }

  private renderControls(): void {
    const s = this.ui.sound;
    const on = this.sound === 'on';
    s.setAttribute('aria-pressed', String(on));
    s.classList.add('control--icon-narrow');
    // Accessible name stays "Sound"; aria-pressed carries on/off.
    s.replaceChildren(
      h('span', { class: 'control__dot', 'aria-hidden': 'true' }),
      h('span', { class: 'control__icon', 'aria-hidden': 'true' }, trusted(on ? ICON.soundOn : ICON.soundOff)),
      h('span', { class: 'control__sr-narrow' }, 'Sound'),
      h('span', { class: 'control__state', 'aria-hidden': 'true' }, on ? 'on' : 'off'),
    );
    s.hidden = !this.audioOK;

    const p = this.ui.pause;
    const active = this.engine.ready || this.paused;
    p.hidden = !active || this.sound === 'off' || (this.view === 'reveal' && this.piece === 'ended');
    p.setAttribute('aria-label', this.paused ? 'Play music' : 'Pause music');
    p.replaceChildren(trusted(this.paused ? ICON.play : ICON.pause), h('span', { class: 'control__label--wide' }, this.paused ? 'Play' : 'Pause'));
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
    this.stageFor('reveal');
    // The camera steps back to show the whole piece.
    this.scene?.setProgress(0);
    this.engine.setTyping(false);
    this.els.controls.hidden = false;
    this.els.progress.classList.remove('is-visible');
    const answers = this.store.get();
    const name = trackName(answers);

    const play = h('button', { class: 'round player__play', type: 'button', 'data-cta': true });
    play.addEventListener('click', () => void this.playButton());
    const replay = h('button', { class: 'btn btn--ghost', type: 'button' }, trusted(ICON.replay), 'Replay');
    replay.addEventListener('click', () => void this.replay());

    const secs = PIECE_MAP.map((s) => h('div', { class: 'timeline__sec', style: `flex:${s.to - s.from}` }, s.label));
    const head = h('div', { class: 'timeline__head', 'aria-hidden': 'true' });
    const bar = h('div', { class: 'timeline__bar', 'aria-hidden': 'true' }, secs, head);
    const clock = h('span', null, `0:00 / ${fmt(PIECE_SECONDS)}`);
    const nowLabel = h('span', { class: 'timeline__now' });
    const time = h('p', { class: 'timeline__time' }, clock, nowLabel);

    const actions = h('div', { class: 'player__actions' }, replay);
    if (this.offlineOK) actions.append(this.downloadButton(name.title));

    const rows = portrait(answers).map((r) => {
      const edit = h('button', { class: 'label__edit', type: 'button', 'aria-label': `Change answer ${r.index + 1}: ${plain(r.q.prompt)}` }, 'Change');
      edit.addEventListener('click', () => this.edit(r.index));
      return h('li', { class: 'label__row' },
        h('span', { class: 'label__n', 'aria-hidden': 'true' }, String(r.index + 1).padStart(2, '0')),
        h('span', { class: 'label__layer' }, r.layer),
        h('span', { class: `label__answer${r.empty ? ' is-empty' : ''}` }, r.answer),
        h('span', { class: 'label__effect' }, r.effect),
        edit);
    });

    const restart = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Begin again');
    restart.addEventListener('click', () => this.restart());

    const view = h(
      'section',
      { class: 'view reveal', 'aria-labelledby': 'track-title' },
      h('div', { class: 'reveal__hero' },
        h('p', { class: 'eyebrow', 'data-enter': true, style: '--i:0' }, `Your track · ${name.catalog}`),
        h('h1', { class: 'reveal__title display', id: 'track-title', tabindex: '-1', 'data-enter': true, style: '--i:1' }, name.title),
        h('p', { class: 'reveal__mix', 'data-enter': true, style: '--i:2' }, name.mix),
        h('p', { class: 'reveal__meta', 'data-enter': true, style: '--i:3' },
          h('span', null, KEY_LABEL), h('span', null, `${BPM} BPM`), h('span', null, fmt(PIECE_SECONDS)), h('span', null, 'Composed from your answers')),
        h('div', { class: 'player', 'data-enter': true, style: '--i:4' },
          play,
          h('div', { class: 'timeline' }, bar, time),
          actions)),
      h('div', { class: 'reveal__body' },
        h('p', { class: 'reveal__line' }, 'Every sound in it came from something you chose.'),
        h('section', { class: 'label', 'aria-labelledby': 'label-title' },
          h('div', { class: 'label__head' },
            h('h2', { class: 'label__title', id: 'label-title' }, 'Composition'),
            h('p', { class: 'label__care' }, `${name.title} (${name.mix}) · ${name.catalog}`)),
          h('ol', { class: 'label__rows' }, rows),
          h('div', { class: 'label__foot' },
            h('span', null, `Made in ${KEY_LABEL} at ${BPM} BPM. Care: play loud, wear often.`),
            h('span', null, BRAND.name))),
        h('footer', { class: 'reveal__foot' },
          h('p', { class: 'reveal__privacy' },
            `${BRAND.line} Composed entirely in this browser tab. Your answers were never sent anywhere, and they’re gone when you close the page.`),
          restart)),
    );

    this.revealUI = { play, head, bar, secs, time: clock, now: nowLabel };
    this.section = -1;
    this.els.stage.replaceChildren(view);
    this.scene?.setFocus(play);
    this.renderControls();
    this.renderPlayer();
    this.startTimeline();
    (view.querySelector('#track-title') as HTMLElement).focus({ preventScroll: true });
    this.announce(`Your track: ${name.title}, ${name.mix}.`);
  }

  private async playButton(): Promise<void> {
    const playing = (this.piece === 'playing' || this.piece === 'queued') && !this.paused;
    if (playing) return this.togglePause();
    // Pressing play is a clear request for sound.
    if (!(await this.wantSound())) return;
    if (this.paused && this.piece === 'paused') {
      this.paused = false;
      if (await this.engine.resume()) {
        this.piece = 'playing';
        this.startTimeline();
      } else this.paused = true;
    } else {
      this.paused = false;
      this.piece = 'queued';
      this.engine.restartPiece();
    }
    this.renderControls();
    this.renderPlayer();
  }

  private async replay(): Promise<void> {
    if (!(await this.wantSound())) return;
    this.paused = false;
    this.piece = 'queued';
    this.engine.restartPiece();
    this.renderControls();
    this.renderPlayer();
  }

  /** Unlock audio and switch sound on (from a play/replay gesture). */
  private async wantSound(): Promise<boolean> {
    if (!this.audioOK || !(await this.engine.unlock())) {
      this.toast('Sound isn’t available right now. The composition label below still describes your track.');
      return false;
    }
    if (this.sound === 'off') {
      this.sound = 'on';
      this.engine.setMuted(false);
    }
    return true;
  }

  private renderPlayer(): void {
    const ui = this.revealUI;
    if (!ui) return;
    const playing = this.piece === 'playing' || this.piece === 'queued';
    ui.play.replaceChildren(trusted(playing ? ICON.pause : ICON.play));
    ui.play.setAttribute('aria-label', playing ? 'Pause your track' : this.piece === 'ended' ? 'Play your track again' : 'Play your track');
    if (!playing) this.scene?.setEnergy(0.6);
  }

  private startTimeline(): void {
    cancelAnimationFrame(this.raf);
    const tick = (): void => {
      const ui = this.revealUI;
      if (!ui || this.view !== 'reveal') return;
      const pos = this.piece === 'ended' ? PIECE_SECONDS : this.engine.piecePosition() ?? 0;
      const w = ui.bar.clientWidth;
      ui.head.style.setProperty('--x', `${(pos / PIECE_SECONDS) * w}px`);
      ui.time.textContent = `${fmt(pos)} / ${fmt(PIECE_SECONDS)}`;
      const bar = (pos / PIECE_SECONDS) * 28;
      const live = this.piece !== 'ended' && pos > 0;
      let label = '';
      let section = -1;
      PIECE_MAP.forEach((s, i) => {
        const now = live && bar >= s.from && bar < s.to;
        ui.secs[i].classList.toggle('is-now', now);
        if (now) {
          label = s.label;
          section = i;
        }
      });
      ui.now.textContent = label;
      // The scene follows the arrangement: calmer in the break, fuller in the drops.
      if (section !== this.section) {
        this.section = section;
        if (section >= 0) this.scene?.setEnergy(SECTION_ENERGY[PIECE_MAP[section].label] ?? 0.7);
      }
      if (this.piece === 'playing' || this.piece === 'queued') this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  private downloadButton(title: string): HTMLButtonElement {
    const btn = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Download .wav');
    btn.addEventListener('click', async () => {
      if (btn.getAttribute('aria-busy') === 'true') return;
      btn.setAttribute('aria-busy', 'true');
      btn.textContent = 'Rendering… 0%';
      try {
        const buffer = await renderPiece(deriveArrangement(this.store.get()), (f) => {
          btn.textContent = `Rendering… ${Math.round(f * 100)}%`;
        });
        const blob = encodeWav(buffer);
        if (this.downloadUrl) URL.revokeObjectURL(this.downloadUrl);
        this.downloadUrl = URL.createObjectURL(blob);
        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const a = h('a', { href: this.downloadUrl, download: `stickysound-${slug}.wav` });
        document.body.append(a);
        a.click();
        a.remove();
        btn.textContent = 'Saved — download again';
        this.announce('Your track has been downloaded as a WAV file.');
      } catch (err) {
        console.error(err);
        btn.textContent = 'Couldn’t render — try again';
      } finally {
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

function keysHint(q: Question, count: number): HTMLElement | string {
  if (q.kind === 'text') return '';
  if (q.kind === 'range') return h('span', null, h('kbd', null, '←'), ' ', h('kbd', null, '→'), ' then ', h('kbd', null, 'Enter'));
  if (!count) return '';
  return h('span', null, 'Keys ', h('kbd', null, 'A'), '–', h('kbd', null, 'ABCDEF'[count - 1]), ' then ', h('kbd', null, 'Enter'));
}
