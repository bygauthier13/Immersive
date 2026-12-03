/**
 * Brand layer. Everything a client would re-skin lives here:
 * name, line, campaign code and the core palette (mirrored as CSS custom
 * properties in styles/base.css — change both together).
 */
export const BRAND = {
  name: 'StickySound',
  line: 'A feeling, in your own frequency.',
  campaign: 'Campaign 01',
  catalogPrefix: 'SS',
  invitation: {
    lead: 'Tell us what moves you.',
    follow: 'Hear what comes back.',
    body:
      'Fifteen questions, one at a time. Every answer writes part of a bass-house track, composed live in your browser as you go.',
  },
  privacy: 'Nothing you write leaves this page.',
  colors: {
    ink: '#0d0c0b',
    bone: '#ece5d8',
    signal: '#f0562e',
  },
} as const;
