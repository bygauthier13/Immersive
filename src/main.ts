import '@fontsource-variable/bodoni-moda/opsz.css';
import '@fontsource-variable/bodoni-moda/opsz-italic.css';
import '@fontsource-variable/archivo/wdth.css';
import './styles/base.css';
import './styles/intro.css';
import './styles/question.css';

import { BRAND } from './brand';
import { App } from './ui/app';
import { installTextures } from './visual/field';

// Brand strings in the static shell come from one place.
document.querySelectorAll<HTMLElement>('[data-brand]').forEach((el) => {
  const key = el.dataset.brand as 'name' | 'campaign';
  if (typeof BRAND[key] === 'string') el.textContent = BRAND[key];
});

installTextures();
new App();
