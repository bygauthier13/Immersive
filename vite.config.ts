import { defineConfig } from 'vite';
import { IMMERSIVE } from './src/editions/immersive';
import { STICKYSOUND } from './src/editions/stickysound';

/**
 * Two editions share one engine (see src/edition.ts). The mode picks one:
 * the default modes build IMMERSIVE, `--mode stickysound` builds
 * StickySound. The static shell (title, description, masthead) is filled
 * in here so it is right before any script runs.
 */
export default defineConfig(({ mode }) => {
  const brand = (mode === 'stickysound' ? STICKYSOUND : IMMERSIVE).brand;
  const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const fill: Record<string, string> = {
    TITLE: brand.meta.title,
    DESCRIPTION: brand.meta.description,
    NAME: brand.name,
    CAMPAIGN: brand.campaign,
    SEASON: brand.season,
  };
  return {
    plugins: [
      {
        name: 'edition-shell',
        transformIndexHtml: {
          order: 'pre',
          handler: (html: string) => html.replace(/%EDITION_([A-Z]+)%/g, (m, k: string) => (k in fill ? esc(fill[k]) : m)),
        },
      },
    ],
  };
});
