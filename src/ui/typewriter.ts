/**
 * Writes a prompt out letter by letter, as if someone were typing it in
 * front of you: uneven keystrokes, a breath after commas, a pause before
 * the italic phrase. The final layout is reserved from the first frame (every
 * letter is laid out, just transparent), so nothing reflows while it types.
 *
 * The element should be aria-hidden; screen readers get the full sentence
 * from a separate copy.
 */
export interface Typing {
  /** Resolves when every letter is on screen. */
  done: Promise<void>;
  /** Show everything now. */
  finish(): void;
  /** Stop without resolving (the view went away). */
  cancel(): void;
}

export function typewriter(root: HTMLElement, seed = 1): Typing {
  const chars: HTMLElement[] = [];
  const walk = (node: Node): void => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent ?? '';
        const frag = document.createDocumentFragment();
        for (const ch of Array.from(text)) {
          const s = document.createElement('span');
          s.className = 'ch';
          s.textContent = ch;
          frag.append(s);
          chars.push(s);
        }
        child.replaceWith(frag);
      } else walk(child);
    }
  };
  walk(root);

  const caret = document.createElement('span');
  caret.className = 'caret';
  caret.setAttribute('aria-hidden', 'true');
  root.prepend(caret);
  root.classList.add('is-typing');

  let s = seed >>> 0 || 1;
  const rand = (): number => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };

  let i = 0;
  let timer = 0;
  let settle: () => void = () => {};
  const done = new Promise<void>((r) => (settle = r));

  const end = (): void => {
    root.classList.remove('is-typing');
    root.classList.add('is-typed');
    settle();
  };

  const step = (): void => {
    if (i >= chars.length) return end();
    const c = chars[i];
    c.classList.add('is-in');
    c.after(caret);
    i++;
    const ch = c.textContent ?? '';
    const next = chars[i];
    let wait = 30 + rand() * 46;
    if (ch === '\u2060') wait = 0; // an invisible word joiner takes no keystroke
    if (ch === ' ') wait += 14;
    if (ch === ',' || ch === '—' || ch === ';') wait += 190;
    if (ch === '.' || ch === '?' || ch === '!') wait += 120;
    // A beat of hesitation before the italic phrase.
    if (next && next.parentElement?.tagName === 'EM' && c.parentElement?.tagName !== 'EM') wait += 150;
    timer = window.setTimeout(step, wait);
  };
  timer = window.setTimeout(step, 180);

  return {
    done,
    finish(): void {
      clearTimeout(timer);
      for (const c of chars) c.classList.add('is-in');
      if (chars.length) chars[chars.length - 1].after(caret);
      i = chars.length;
      end();
    },
    cancel(): void {
      clearTimeout(timer);
    },
  };
}
