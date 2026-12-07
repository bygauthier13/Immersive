import { defineConfig } from 'vite';
import { bass130, houseFor } from './src/editions/bass130';
import { IMMERSIVE } from './src/editions/immersive';
import { STICKYSOUND } from './src/editions/stickysound';

/**
 * Three editions share one engine (see src/edition.ts). The mode picks one:
 * the default modes build IMMERSIVE, `--mode stickysound` builds
 * StickySound, `--mode bass` (or bass-puma, bass-champion, bass-offwhite)
 * builds BASS 130. The static shell (language, title, description, masthead)
 * is filled in here so it is right before any script runs.
 */
export default defineConfig(({ mode }) => {
  const edition = mode === 'stickysound' ? STICKYSOUND : mode.startsWith('bass') ? bass130(houseFor(mode)) : IMMERSIVE;
  const brand = edition.brand;
  const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const fill: Record<string, string> = {
    TITLE: brand.meta.title,
    DESCRIPTION: brand.meta.description,
    NAME: brand.name,
    CAMPAIGN: brand.campaign,
    SEASON: brand.season,
    LANG: edition.copy.lang,
    NOSCRIPT: edition.copy.noscript.replace('{name}', brand.name),
  };
  const bass = mode.startsWith('bass');
  return {
    plugins: [
      {
        // Only BASS 130 builds carry its interface samples: elsewhere the list
        // is empty, so no .wav file is emitted.
        name: 'edition-sfx',
        enforce: 'pre',
        resolveId: (source: string) => (!bass && /\/bass130-sfx(\.ts)?$/.test(source) ? '\0no-sfx' : null),
        load: (id: string) => (id === '\0no-sfx' ? 'export const BASS_SFX = [];' : null),
      },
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
