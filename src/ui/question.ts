/**
 * Question renderers. Each returns its control plus the element that should
 * receive focus. All inputs are native (radio, range, textarea/input), so
 * keyboard, touch and screen readers work without custom widgetry.
 */
import type { ChoiceQuestion, Option, Question, RangeQuestion, TextQuestion, VisualQuestion } from '../data/questions';
import { rangeBand } from '../data/questions';
import type { AnswerValue } from '../state/store';
import { ladderIndex } from '../music/text';
import { EDITION } from '../edition';
import { h, svg, trusted } from './dom';

export interface QuestionContext {
  q: Question;
  value: AnswerValue | undefined;
  change(value: AnswerValue | undefined): void;
  keystroke(ch: string): void;
  /** Pointer resting on option `i` (mouse or pen; touch selects directly). */
  hover(i: number): void;
  /** The slider moved (0–100). */
  slide(value: number): void;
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
    return hoverable(ctx, i, h(
      'label',
      { class: 'opt', 'data-enter': true, style: `--i:${i + 3}` },
      input,
      h('span', { class: 'opt__key', 'aria-hidden': 'true' }, KEYS[i]),
      h('span', { class: 'opt__label' }, o.label),
      q.layout === 'scatter' ? null : h('span', { class: 'tick', 'aria-hidden': 'true' }),
    ));
  });
  // A stack of phrases rather than single words is set smaller, so all of it fits under the question.
  const long = q.layout === 'stack' && q.options.some((o) => o.label.length > 18);
  const cls = { list: 'list', scatter: 'scatter', stack: 'list stack' }[q.layout] + (long ? ' is-long' : '');
  return { el: group(cls, items), radios };
}

/** Resting the pointer on an option plays its note (not on touch: a tap selects). */
function hoverable(ctx: QuestionContext, i: number, el: HTMLElement): HTMLElement {
  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') ctx.hover(i);
  });
  return el;
}

// ── Visual choices ───────────────────────────────────────────────────────

const SCENES: Record<string, string> = {
  day: `<svg class="place__art" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sc-day" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9bfcc"/><stop offset="1" stop-color="#efe8da"/></linearGradient></defs>
    <rect width="200" height="300" fill="url(#sc-day)"/><circle cx="150" cy="52" r="17" fill="#fff6e0" opacity=".95"/>
    <g fill="#b9ab96"><rect x="-4" y="90" width="50" height="220"/><rect x="50" y="40" width="40" height="270"/><rect x="94" y="120" width="38" height="190"/><rect x="136" y="80" width="34" height="230"/><rect x="174" y="140" width="40" height="170"/></g>
    <g fill="#8e816e" opacity=".55"><rect x="30" y="90" width="16" height="220"/><rect x="78" y="40" width="12" height="270"/><rect x="120" y="120" width="12" height="190"/><rect x="160" y="80" width="10" height="230"/></g>
    <g fill="#e3ecf0" opacity=".75"><rect x="6" y="106" width="6" height="9"/><rect x="18" y="106" width="6" height="9"/><rect x="6" y="140" width="6" height="9"/><rect x="18" y="174" width="6" height="9"/><rect x="56" y="58" width="6" height="9"/><rect x="68" y="58" width="6" height="9"/><rect x="56" y="96" width="6" height="9"/><rect x="68" y="134" width="6" height="9"/><rect x="100" y="138" width="6" height="9"/><rect x="112" y="172" width="6" height="9"/><rect x="142" y="98" width="6" height="9"/><rect x="142" y="136" width="6" height="9"/><rect x="180" y="158" width="6" height="9"/><rect x="190" y="196" width="6" height="9"/></g>
    <rect y="262" width="200" height="38" fill="#9a8f80"/><line x1="0" y1="262" x2="200" y2="262" stroke="#f6efe2" stroke-opacity=".5"/></svg>`,
  office: `<svg class="place__art" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sc-pane" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7e3e8"/><stop offset="1" stop-color="#f4efe4"/></linearGradient><linearGradient id="sc-spill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4efe4" stop-opacity=".28"/><stop offset="1" stop-color="#f4efe4" stop-opacity="0"/></linearGradient></defs>
    <rect width="200" height="300" fill="#3a3631"/><rect x="34" y="34" width="132" height="168" fill="url(#sc-pane)"/>
    <g fill="#3a3631"><rect x="97" y="34" width="6" height="168"/><rect x="34" y="116" width="132" height="5"/></g>
    <polygon points="34,202 166,202 200,300 0,300" fill="url(#sc-spill)"/>
    <rect y="232" width="200" height="7" fill="#26231f"/><rect x="18" y="239" width="5" height="61" fill="#26231f"/><rect x="177" y="239" width="5" height="61" fill="#26231f"/>
    <rect x="112" y="219" width="50" height="13" rx="1.5" fill="#1b1916"/><rect x="40" y="214" width="12" height="18" rx="2" fill="#e8e0d0" opacity=".8"/></svg>`,
  court: `<svg class="place__art" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><radialGradient id="sc-gym" cx="50%" cy="0%" r="95%"><stop offset="0" stop-color="#5d5952"/><stop offset="1" stop-color="#1b1a1d"/></radialGradient><linearGradient id="sc-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f6037"/><stop offset="1" stop-color="#d39a5d"/></linearGradient></defs>
    <rect width="200" height="300" fill="url(#sc-gym)"/>
    <g fill="#fff6e0" opacity=".85"><rect x="28" y="14" width="26" height="3" rx="1.5"/><rect x="87" y="10" width="26" height="3" rx="1.5"/><rect x="146" y="14" width="26" height="3" rx="1.5"/></g>
    <rect x="98.5" y="0" width="3" height="92" fill="#2a2826"/>
    <rect y="168" width="200" height="132" fill="url(#sc-wood)"/>
    <g stroke="#f6efe2" stroke-opacity=".2" stroke-width=".6"><line x1="40" y1="168" x2="-20" y2="300"/><line x1="80" y1="168" x2="60" y2="300"/><line x1="120" y1="168" x2="140" y2="300"/><line x1="160" y1="168" x2="220" y2="300"/></g>
    <g stroke="#f6efe2" stroke-opacity=".85" stroke-width="1.6" fill="none"><line x1="0" y1="170" x2="200" y2="170"/><polygon points="76,170 124,170 140,236 60,236"/><path d="M60 236 Q100 256 140 236"/><path d="M12 170 Q100 340 188 170"/></g>
    <rect x="76" y="92" width="48" height="32" fill="#f4f1ea" fill-opacity=".14" stroke="#f4f1ea" stroke-width="1.4"/><rect x="91" y="108" width="18" height="12" fill="none" stroke="#f4f1ea" stroke-width="1"/>
    <path d="M90.5 126 L94 140 M100 128.6 L100 141 M109.5 126 L106 140 M94 140 L106 140" stroke="#f4f1ea" stroke-opacity=".6" stroke-width=".7" fill="none"/>
    <ellipse cx="100" cy="126" rx="10" ry="2.6" fill="none" stroke="#e0662f" stroke-width="1.8"/></svg>`,
  anywhere: `<svg class="place__art" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sc-span" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f1b98e"/><stop offset=".42" stop-color="#c3d4dc"/><stop offset=".72" stop-color="#6c5c78"/><stop offset="1" stop-color="#141a33"/></linearGradient><linearGradient id="sc-land" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a3a2e"/><stop offset="1" stop-color="#0c0e17"/></linearGradient></defs>
    <rect width="200" height="300" fill="url(#sc-span)"/><circle cx="36" cy="128" r="13" fill="#fff1d6" opacity=".92"/>
    <path d="M168 60 A10 10 0 1 0 168 80 A6 10 0 1 1 168 60 Z" fill="#ece8dc"/>
    <g fill="#ece8dc"><circle cx="186" cy="40" r=".9"/><circle cx="150" cy="34" r=".7"/><circle cx="192" cy="96" r=".8"/><circle cx="140" cy="88" r=".6"/></g>
    <path d="M0 206 Q50 188 100 200 T200 194 V300 H0 Z" fill="url(#sc-land)"/>
    <path d="M104 300 C98 268 116 244 106 206" stroke="#ece5d8" stroke-opacity=".4" stroke-width="2" fill="none"/></svg>`,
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

/** A palette chip's colour: one swatch, or several as equal bands. */
function chipFill(o: Option): string {
  const c = o.swatches;
  if (!c?.length) return o.swatch ?? 'transparent';
  const w = 100 / c.length;
  return `linear-gradient(90deg, ${c.map((x, i) => `${x} ${(i * w).toFixed(2)}% ${((i + 1) * w).toFixed(2)}%`).join(', ')})`;
}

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
    return hoverable(ctx, i, card());
    function card(): HTMLElement {
    switch (q.kind) {
      case 'visual':
        return h('label', attrs, input, h('span', { class: 'place__img', 'aria-hidden': 'true' }, trusted(SCENES[o.art ?? o.id] ?? ''), badge()), caption(label));
      case 'material':
        return h('label', attrs, input, h('span', { class: `swatch swatch--${o.art ?? o.id}`, 'aria-hidden': 'true' }, badge()), caption(label));
      case 'hour':
        return h(
          'label',
          attrs,
          input,
          h('span', { class: `sky sky--${o.art ?? o.id}`, 'aria-hidden': 'true' }, badge()),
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
            h('span', { class: 'chip__color', style: `background:${chipFill(o)}` }),
            h('span', { class: 'opt__code' }, o.swatches ? EDITION.copy.tones(o.swatches.length) : (o.swatch ?? '').toUpperCase()),
            badge(),
          ),
          caption(label),
        );
    }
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
    const art = q.options[i].art ?? q.options[i].id;
    sun.classList.toggle('is-moon', art === 'night' || art === 'late');
  };
  place(ctx.value);
  radios.forEach((r) => r.addEventListener('change', () => place(r.value)));
  return { el: h('div', { class: 'hours' }, arc, sun, fs), radios };
}

// ── Range ────────────────────────────────────────────────────────────────

function range(ctx: QuestionContext, q: RangeQuestion): Rendered {
  const initial = typeof ctx.value === 'number' ? ctx.value : 50;
  const word = h('p', { class: 'range__word', 'aria-hidden': 'true' });
  // An unseen copy at full size, without the transition, measures the word as it will end up;
  // a long phrase is then scaled down to its line instead of being cut off.
  const probe = h('span', { class: 'range__probe', 'aria-hidden': 'true' });
  const fit = (): void => {
    const room = word.clientWidth;
    const need = probe.getBoundingClientRect().width;
    word.style.setProperty('--fit', room > 0 && need > room ? ((room / need) * 0.98).toFixed(3) : '1');
  };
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
    input.setAttribute('aria-valuetext', EDITION.copy.rangeValue(q.words[b], v));
    input.style.setProperty('--fill', `${v}%`);
    // The word itself carries the value: it widens, or it thickens.
    for (const el of [word, probe]) {
      if (q.feel === 'stretch') {
        el.style.fontStretch = `${62 + (v / 100) * 63}%`;
        el.style.fontWeight = '560';
      } else {
        el.style.fontWeight = String(Math.round(120 + (v / 100) * 780));
        el.style.fontStretch = '100%';
      }
    }
    probe.textContent = q.words[b];
    fit();
  };
  paint(initial);
  new ResizeObserver(fit).observe(word);
  input.addEventListener('input', () => {
    const v = Number(input.value);
    paint(v);
    ctx.slide(v);
    ctx.change(v);
  });
  const ticks = h('div', { class: 'range__ticks', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map(() => h('i')));
  const el = h(
    'div',
    { class: 'range', 'data-enter': true, style: '--i:3' },
    word,
    h('span', { class: 'range__measure', 'aria-hidden': 'true' }, probe),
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
  field.setAttribute('aria-describedby', 'q-hint');
  field.setAttribute('autocomplete', 'off');

  const count = h('span', { class: 'write__count', 'aria-hidden': 'true' });
  const trace = svg('svg', { class: 'trace', viewBox: `0 0 ${q.maxLength * 6} 52`, preserveAspectRatio: 'xMinYMid meet', 'aria-hidden': 'true' });

  // Every letter is a note on the F minor ladder: the trace draws them.
  let lastLen = value.length;
  const draw = (): void => {
    const t = field.value;
    count.textContent = `${t.length} / ${q.maxLength}`;
    trace.replaceChildren();
    const span = Math.max(48, t.length + 4) * 6;
    trace.setAttribute('viewBox', `0 0 ${span} 52`);
    trace.append(svg('line', { x1: 0, y1: 50, x2: span, y2: 50 }));
    for (let i = 0; i < t.length; i++) {
      const idx = ladderIndex(t[i]);
      if (idx === null) continue;
      trace.append(svg('rect', { x: i * 6, y: 40 - idx * 4, width: 5, height: 5, rx: 1, class: i >= lastLen ? 'is-fresh' : '' }));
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

  const el = h(
    'div',
    { class: 'write', 'data-enter': true, style: '--i:3' },
    field,
    h('div', { class: 'write__meta' },
      h('span', null, q.multiline ? EDITION.copy.enterNewLine : EDITION.copy.enterToContinue),
      count),
    trace,
  );
  return { el, focus: field };
}
