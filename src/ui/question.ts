/**
 * Question renderers. Each returns its control plus the element that should
 * receive focus. All inputs are native (radio, range, textarea/input), so
 * keyboard, touch and screen readers work without custom widgetry.
 */
import type { ChoiceQuestion, Option, Question, RangeQuestion, TextQuestion, VisualQuestion } from '../data/questions';
import { rangeBand } from '../data/questions';
import type { Answers, AnswerValue } from '../state/store';
import { deriveArrangement } from '../music/mapping';
import { accentMask, counterLine, hiddenLine, ladderIndex } from '../music/text';
import { noteName } from '../music/theory';
import { h, svg, trusted } from './dom';

export interface QuestionContext {
  q: Question;
  value: AnswerValue | undefined;
  answers: Answers;
  change(value: AnswerValue | undefined): void;
  keystroke(ch: string): void;
  typing(active: boolean): void;
  submit(): void;
}

export interface Rendered {
  el: HTMLElement;
  focus?: HTMLElement;
  /** Radios, in order, for letter shortcuts. */
  radios?: HTMLInputElement[];
}

const KEYS = 'ABCDEF';

export function renderControl(ctx: QuestionContext): Rendered {
  const q = ctx.q;
  switch (q.kind) {
    case 'choice':
      return choice(ctx, q);
    case 'visual':
    case 'material':
    case 'hour':
    case 'palette':
      return visual(ctx, q);
    case 'range':
      return range(ctx, q);
    case 'text':
      return text(ctx, q);
  }
}

function radio(ctx: QuestionContext, o: Option): HTMLInputElement {
  const input = h('input', { type: 'radio', name: `q-${ctx.q.id}`, value: o.id });
  input.checked = ctx.value === o.id;
  input.addEventListener('change', () => input.checked && ctx.change(o.id));
  return input;
}

function group(cls: string, items: HTMLElement[]): HTMLFieldSetElement {
  return h('fieldset', { class: cls, 'aria-labelledby': 'q-title', 'aria-describedby': 'q-hint' }, items);
}

// ── Choice ───────────────────────────────────────────────────────────────

function choice(ctx: QuestionContext, q: ChoiceQuestion): Rendered {
  const radios: HTMLInputElement[] = [];
  const items = q.options.map((o, i) => {
    const input = radio(ctx, o);
    radios.push(input);
    const extra = q.layout === 'pattern' ? steps(ctx.answers, o.id) : null;
    return h(
      'label',
      { class: 'opt', 'data-enter': true, style: `--i:${i + 3}` },
      input,
      h('span', { class: 'opt__key', 'aria-hidden': 'true' }, KEYS[i]),
      h('span', { class: 'opt__label' }, o.label),
      extra ?? (q.layout === 'scatter' ? null : h('span', { class: 'tick', 'aria-hidden': 'true' })),
    );
  });
  const cls = { list: 'list', scatter: 'scatter', pattern: 'list pattern', stack: 'list stack' }[q.layout];
  return { el: group(cls, items), radios };
}

/** The real bassline for a rhythm option, drawn as sixteen steps. */
function steps(answers: Answers, rhythm: string): HTMLElement {
  const pattern = deriveArrangement({ ...answers, rhythm }).bassPattern;
  const cells: HTMLElement[] = [];
  for (let i = 0; i < 16; i++) {
    const note = pattern.find((n) => i >= n.step && i < n.step + n.len);
    const cls = [i % 4 === 0 ? 'is-beat' : '', note ? 'on' : '', note && i !== note.step ? 'is-long' : '']
      .filter(Boolean)
      .join(' ');
    cells.push(h('i', { class: cls }));
  }
  return h('span', { class: 'steps', 'aria-hidden': 'true' }, cells);
}

// ── Visual choices ───────────────────────────────────────────────────────

const SCENES: Record<string, string> = {
  city: `<svg class="place__art" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><radialGradient id="sc-glow" cx="50%" cy="100%" r="70%"><stop offset="0" stop-color="#e58a3a" stop-opacity=".55"/><stop offset="1" stop-color="#e58a3a" stop-opacity="0"/></radialGradient></defs>
    <rect width="200" height="300" fill="#0e1015"/><rect width="200" height="300" fill="url(#sc-glow)"/>
    <g fill="#161922"><rect x="-4" y="70" width="46" height="240"/><rect x="46" y="20" width="38" height="290"/><rect x="88" y="110" width="40" height="200"/><rect x="132" y="50" width="34" height="260"/><rect x="170" y="130" width="40" height="180"/></g>
    <g fill="#f3c57a"><rect x="6" y="90" width="4" height="6" opacity=".7"/><rect x="22" y="130" width="4" height="6" opacity=".4"/><rect x="54" y="40" width="4" height="6" opacity=".8"/><rect x="66" y="88" width="4" height="6" opacity=".5"/><rect x="58" y="160" width="4" height="6" opacity=".9"/><rect x="96" y="130" width="4" height="6" opacity=".6"/><rect x="112" y="190" width="4" height="6" opacity=".35"/><rect x="140" y="70" width="4" height="6" opacity=".55"/><rect x="152" y="120" width="4" height="6" opacity=".8"/><rect x="178" y="150" width="4" height="6" opacity=".5"/><rect x="190" y="210" width="4" height="6" opacity=".7"/><rect x="30" y="230" width="4" height="6" opacity=".6"/></g></svg>`,
  coast: `<svg class="place__art" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7f8d97"/><stop offset="1" stop-color="#cfd3cf"/></linearGradient><linearGradient id="sc-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b6a70"/><stop offset="1" stop-color="#182024"/></linearGradient></defs>
    <rect width="200" height="170" fill="url(#sc-sky)"/><rect y="170" width="200" height="130" fill="url(#sc-sea)"/>
    <g stroke="#dfe3df" stroke-opacity=".28" stroke-width=".8"><line x1="0" y1="182" x2="200" y2="182"/><line x1="20" y1="198" x2="180" y2="198"/><line x1="0" y1="221" x2="160" y2="221"/><line x1="40" y1="252" x2="200" y2="252"/></g>
    <rect y="150" width="200" height="30" fill="#e8ebe6" opacity=".25"/></svg>`,
  room: `<svg class="place__art" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sc-lamp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2c487" stop-opacity=".55"/><stop offset="1" stop-color="#f2c487" stop-opacity="0"/></linearGradient></defs>
    <rect width="200" height="300" fill="#0d0a08"/><polygon points="128,92 168,92 220,300 80,300" fill="url(#sc-lamp)"/>
    <path d="M132 70 L164 70 L172 94 L124 94 Z" fill="#2a1d14"/><rect x="146" y="20" width="1" height="50" fill="#3b2b1f"/>
    <line x1="0" y1="250" x2="200" y2="250" stroke="#f2c487" stroke-opacity=".12"/></svg>`,
  road: `<svg class="place__art" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sc-dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#231b38"/><stop offset=".75" stop-color="#9a4f3e"/><stop offset="1" stop-color="#e0915a"/></linearGradient></defs>
    <rect width="200" height="150" fill="url(#sc-dusk)"/><circle cx="100" cy="150" r="16" fill="#f4b874" opacity=".85"/>
    <rect y="150" width="200" height="150" fill="#100d10"/><polygon points="96,150 104,150 190,300 10,300" fill="#1e1a1e"/>
    <g fill="#ece5d8" opacity=".7"><polygon points="99.5,160 100.5,160 101,170 99,170"/><polygon points="99,184 101,184 102,202 98,202"/><polygon points="98,226 102,226 104,258 96,258"/><polygon points="97,282 103,282 105,300 95,300"/></g></svg>`,
};

function visual(ctx: QuestionContext, q: VisualQuestion): Rendered {
  const radios: HTMLInputElement[] = [];
  let sun: HTMLElement | null = null;

  const items = q.options.map((o, i) => {
    const input = radio(ctx, o);
    radios.push(input);
    const key = h('span', { class: 'opt__key', 'aria-hidden': 'true' }, KEYS[i]);
    const badge = (): HTMLElement => h('span', { class: 'tick tick--badge', 'aria-hidden': 'true' });
    // Labels always sit under the picture, on calm ground — never on it.
    const caption = (...text: Array<HTMLElement | string>): HTMLElement =>
      h('span', { class: 'opt__caption' }, key, ...text);
    const label = h('span', { class: 'opt__label' }, o.label);
    const attrs = { class: 'opt', 'data-enter': true, style: `--i:${i + 3}` };
    switch (q.kind) {
      case 'visual':
        return h('label', attrs, input, h('span', { class: 'place__img', 'aria-hidden': 'true' }, trusted(SCENES[o.id] ?? ''), badge()), caption(label));
      case 'material':
        return h('label', attrs, input, h('span', { class: `swatch swatch--${o.id}`, 'aria-hidden': 'true' }, badge()), caption(label));
      case 'hour':
        return h(
          'label',
          attrs,
          input,
          h('span', { class: `sky sky--${o.id}`, 'aria-hidden': 'true' }, badge()),
          caption(h('span', { class: 'opt__text' }, label, h('span', { class: 'opt__sub' }, o.sub ?? ''))),
        );
      case 'palette':
        return h(
          'label',
          attrs,
          input,
          h(
            'span',
            { class: 'chip', 'aria-hidden': 'true' },
            h('span', { class: 'chip__color', style: `background:${o.swatch}` }),
            h('span', { class: 'opt__code' }, (o.swatch ?? '').toUpperCase()),
            badge(),
          ),
          caption(label),
        );
    }
  });

  const cls = { visual: 'places', material: 'rail', hour: 'hours__row', palette: 'chips' }[q.kind];
  const fs = group(cls, items);

  if (q.kind !== 'hour') return { el: fs, radios };

  // Hour: a sun (or moon) travels an arc above the sky strip.
  sun = h('span', { class: 'hours__sun', 'aria-hidden': 'true' });
  const arc = svg('svg', { class: 'hours__arc', viewBox: '0 0 600 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svg('path', { d: 'M0,100 Q300,-90 600,100', 'vector-effect': 'non-scaling-stroke' }));
  const place = (id: AnswerValue | undefined): void => {
    const i = q.options.findIndex((o) => o.id === id);
    if (!sun || i < 0) return;
    const u = (i + 0.5) / q.options.length;
    const y = (1 - u) * (1 - u) * 100 + 2 * (1 - u) * u * -90 + u * u * 100;
    sun.style.left = `${u * 100}%`;
    sun.style.top = `${Math.max(8, y)}%`;
    sun.classList.add('is-set');
    sun.classList.toggle('is-moon', id === 'night' || id === 'late');
  };
  place(ctx.value);
  radios.forEach((r) => r.addEventListener('change', () => place(r.value)));
  return { el: h('div', { class: 'hours' }, arc, sun, fs), radios };
}

// ── Range ────────────────────────────────────────────────────────────────

function range(ctx: QuestionContext, q: RangeQuestion): Rendered {
  const initial = typeof ctx.value === 'number' ? ctx.value : 50;
  const word = h('p', { class: 'range__word', 'aria-hidden': 'true' });
  const input = h('input', {
    type: 'range',
    min: 0,
    max: 100,
    step: 5,
    value: initial,
    'aria-labelledby': 'q-title',
    'aria-describedby': 'q-hint',
  });
  const paint = (v: number): void => {
    const b = rangeBand(v);
    word.textContent = q.words[b];
    input.setAttribute('aria-valuetext', `${q.words[b]} (${v} of 100)`);
    input.style.setProperty('--fill', `${v}%`);
    // The word itself carries the value: pace stretches it, edge thickens it.
    if (q.id === 'pace') {
      word.style.fontStretch = `${62 + (v / 100) * 63}%`;
      word.style.fontWeight = '560';
    } else {
      word.style.fontWeight = String(Math.round(120 + (v / 100) * 780));
      word.style.fontStretch = '100%';
    }
  };
  paint(initial);
  input.addEventListener('input', () => {
    const v = Number(input.value);
    paint(v);
    ctx.change(v);
  });
  const ticks = h('div', { class: 'range__ticks', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map(() => h('i')));
  const el = h(
    'div',
    { class: 'range', 'data-enter': true, style: '--i:3' },
    word,
    h('div', { class: 'range__track' }, ticks, input),
    h('div', { class: 'range__ends', 'aria-hidden': 'true' }, h('span', null, q.minLabel), h('span', null, q.maxLabel)),
  );
  return { el, focus: input };
}

// ── Text ─────────────────────────────────────────────────────────────────

function text(ctx: QuestionContext, q: TextQuestion): Rendered {
  const value = typeof ctx.value === 'string' ? ctx.value : '';
  const field = q.multiline
    ? h('textarea', { rows: 2, maxlength: q.maxLength })
    : h('input', { type: 'text', maxlength: q.maxLength, enterkeyhint: 'next' });
  Object.assign(field, { value, placeholder: q.placeholder, className: 'write__field', spellcheck: true });
  field.setAttribute('aria-labelledby', 'q-title');
  field.setAttribute('aria-describedby', 'q-hint q-trace-notes');
  field.setAttribute('autocomplete', 'off');

  const count = h('span', { class: 'write__count', 'aria-hidden': 'true' });
  const trace = svg('svg', { class: 'trace', viewBox: `0 0 ${q.maxLength * 6} 52`, preserveAspectRatio: 'xMinYMid meet', 'aria-hidden': 'true' });
  const notes = h('p', { class: 'trace__notes', id: 'q-trace-notes' });

  let lastLen = value.length;
  const draw = (): void => {
    const t = field.value;
    count.textContent = `${t.length} / ${q.maxLength}`;
    trace.replaceChildren();
    // Readable at any width: the trace only zooms out once the words are long.
    const span = q.id === 'dressed' ? q.maxLength * 6 : Math.max(48, t.length + 4) * 6;
    trace.setAttribute('viewBox', `0 0 ${span} 52`);
    if (q.id === 'dressed') {
      // Accents: sixteen steps, lit where your words land.
      const mask = accentMask(t);
      const cell = (q.maxLength * 6) / 16;
      mask.forEach((on, i) => {
        trace.append(svg('rect', { x: i * cell + 2, y: on ? 14 : 34, width: cell - 6, height: on ? 24 : 4, class: on ? 'is-note' : '' }));
      });
      const steps = mask.map((on, i) => (on ? i + 1 : 0)).filter(Boolean);
      notes.textContent = t.trim() ? `Accents on step${steps.length > 1 ? 's' : ''} ${steps.join(' · ')}` : '';
    } else {
      trace.append(svg('line', { x1: 0, y1: 50, x2: span, y2: 50 }));
      const starts = new Set<number>();
      let prevLetter = false;
      for (let i = 0; i < t.length; i++) {
        const isLetter = /[\p{L}\p{N}'’]/u.test(t[i]);
        if (isLetter && !prevLetter) starts.add(i);
        prevLetter = isLetter;
      }
      for (let i = 0; i < t.length; i++) {
        const idx = ladderIndex(t[i]);
        if (idx === null) continue;
        const cls = [starts.has(i) && q.id === 'returning' ? 'is-note' : '', i >= lastLen ? 'is-fresh' : ''].join(' ').trim();
        trace.append(svg('rect', { x: i * 6, y: 40 - idx * 4, width: 5, height: 5, rx: 1, class: cls }));
      }
      const line = q.id === 'returning' ? counterLine(t) : hiddenLine(t);
      const names = line.map((n) => noteName(n.midi)).join(' · ');
      notes.textContent = names ? `${q.id === 'returning' ? 'Counter-melody' : 'Hidden line'}: ${names}` : '';
    }
    lastLen = t.length;
  };
  draw();

  let composing = false;
  field.addEventListener('compositionstart', () => (composing = true));
  field.addEventListener('compositionend', (e) => {
    composing = false;
    const data = (e as CompositionEvent).data;
    if (data) ctx.keystroke(data[0]);
  });
  field.addEventListener('input', (e) => {
    const ev = e as InputEvent;
    // Only fresh characters make sound: not deletes, pastes, or IME drafts.
    if (!composing && !ev.isComposing && ev.inputType === 'insertText' && ev.data && ev.data.length <= 2) {
      ctx.keystroke(ev.data[ev.data.length - 1]);
    }
    draw();
    ctx.change(field.value.trim() ? field.value : undefined);
  });
  field.addEventListener('keydown', (e) => {
    const k = e as KeyboardEvent;
    if (k.key === 'Enter' && !k.shiftKey && !k.isComposing) {
      e.preventDefault();
      ctx.submit();
    }
  });
  field.addEventListener('focus', () => ctx.typing(true));
  field.addEventListener('blur', () => ctx.typing(false));

  const el = h(
    'div',
    { class: 'write', 'data-enter': true, style: '--i:3' },
    field,
    h('div', { class: 'write__meta' },
      h('span', null, q.multiline ? 'Enter to continue · Shift + Enter for a new line' : 'Enter to continue'),
      count),
    trace,
    notes,
  );
  return { el, focus: field };
}
