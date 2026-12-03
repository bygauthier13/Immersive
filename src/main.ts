import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/fraunces/opsz-italic.css';
import '@fontsource-variable/archivo/wdth.css';
import './styles/base.css';
import './styles/intro.css';
import './styles/question.css';

import { BRAND } from './brand';
import { App } from './ui/app';
import { installTextures } from './visual/scene';

// Brand strings in the static shell come from one place.
document.querySelectorAll<HTMLElement>('[data-brand]').forEach((el) => {
  const key = el.dataset.brand as keyof typeof BRAND;
  const value = BRAND[key];
  if (typeof value === 'string') el.textContent = value;
});

installTextures();
new App();
