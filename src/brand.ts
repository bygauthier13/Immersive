/**
 * Brand layer. Everything a client would re-skin lives here:
 * name, line, campaign code and the core palette (mirrored as CSS custom
 * properties in styles/base.css — change both together).
 */
export const BRAND = {
  name: 'StickySound',
  line: 'A feeling, in your own frequency.',
  campaign: 'Campaign Nº 01',
  season: 'One track, fifteen parts',
  catalogPrefix: 'SS',
  /** Folder under public/tracks/ holding the manifest and audio. */
  track: '01-f-minor',
  invitation: {
    lead: 'Tell us what moves you.',
    follow: 'Hear what comes back.',
    body:
      'Fifteen questions, one at a time, each over its own part of an original bass-house track. Answer all fifteen and the whole track is yours to keep.',
  },
  privacy: 'Nothing you write leaves this page.',
  colors: {
    ink: '#0c0b0a',
    bone: '#f3ede3',
    signal: '#f0562e',
  },
} as const;
