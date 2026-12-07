/**
 * Edition 2: IMMERSIVE, in French. A demo for Elsewhere, a fashion brand
 * preparing its Summer 2027 collection: fifteen questions it would ask
 * its customers, over the same track as StickySound.
 *
 *   Part I    the piece: what's hard to find, where it's worn, what sets
 *             the tone, lightness against allure;
 *   Part II   the making: the fabric, what makes people give up on a
 *             summer piece, the piece worn most last summer;
 *   Part III  the collection: when an outfit has to work, palette, how
 *             much colour, what would make people choose Elsewhere, the
 *             piece to imagine, budget, the ideal summer day, and one
 *             direction for Summer 2027.
 *
 * The track's two build-ups (before questions 5 and 8) carry the two
 * interludes. Same question types as the first edition; options point at
 * their art with `art`.
 */
import type { Question } from '../data/questions';
import type { Answers, AnswerValue } from '../state/store';
import { DEFAULT_SCENE, HOUR, PLACE, hex, mix, type RGB, type SceneParams } from '../visual/params';
import { FR } from './copy';
import type { Brand, Edition } from './types';

/** French punctuation: a narrow no-break space before ? ! ; and a no-break space before €,
 *  and a word joiner after each hyphen so qu’est-ce or aimeriez-vous never splits across lines. */
/* @__NO_SIDE_EFFECTS__ */
function fr(s: string): string {
  return s.replace(/ ([?!;])/g, ' $1').replace(/ €/g, ' €').replace(/-/g, '-\u2060');
}

const brand: Brand = {
  name: 'IMMERSIVE',
  line: 'Une immersion sonore en quinze questions.',
  campaign: 'Démo Elsewhere',
  season: 'Été 2027',
  catalogPrefix: 'IM',
  track: '01-f-minor',
  meta: {
    title: 'IMMERSIVE — Démo Elsewhere · Été 2027',
    description:
      'Elsewhere prépare sa collection Été 2027 et aimerait imaginer la suite avec vous : quelques questions au fil d’une immersion sonore originale.',
  },
  invitation: {
    lead: 'L’Été 2027 d’Elsewhere',
    follow: 's’imagine avec vous.',
    body:
      'Elsewhere prépare sa collection Été 2027 et aimerait imaginer la suite avec vous. En partenariat avec un studio de musique, la marque vous propose de répondre à quelques questions au fil d’une immersion sonore. Mettez votre casque et laissez-vous guider.',
  },
  privacy: 'Rien de ce que vous écrivez ne quitte cette page.',
  handle: '@elsewhere',
  usage: {
    listen: 'Écoutez-le autant que vous voulez, tous les jours. Il est à vous.',
    post: 'Utilisez-le sur les réseaux sociaux, à condition d’identifier {handle} dans la publication.',
    other: 'Tout autre usage (plateformes de streaming, publicité, revente) n’est pas inclus.',
  },
  reveal: {
    kicker: 'Votre morceau est prêt',
    subtitle: 'Téléchargez en MP3 la musique qui a accompagné vos réponses.',
    line: 'Quinze réponses pour imaginer l’Été 2027, et la musique qui les a accompagnées. La voici en entier : elle est à vous.',
  },
  colors: {
    ink: '#0c0b0a',
    bone: '#f3ede3',
    signal: '#f0562e',
  },
};

const SLIDE = 'Faites glisser, ou utilisez les flèches. Le son suit le curseur.';

const QUESTIONS: Question[] = [
  // ── Partie I : la pièce ───────────────────────────────────────────────
  {
    id: 'piece',
    kind: 'choice',
    layout: 'list',
    prompt: fr('Pour l’été prochain, quelle pièce aimeriez-vous *trouver plus facilement ?*'),
    required: true,
    options: [
      { id: 'robe', label: 'Une robe facile à porter' },
      { id: 'chemise', label: 'Une chemise légère' },
      { id: 'bas', label: 'Un pantalon ou un short bien coupé' },
      { id: 'superposer', label: 'Une pièce à superposer' },
      { id: 'ensemble', label: 'Un ensemble déjà composé' },
      { id: 'accessoire', label: 'Un accessoire qui change tout' },
    ],
  },
  {
    id: 'lieu',
    kind: 'visual',
    prompt: fr('Où porteriez-vous *le plus cette pièce ?*'),
    required: true,
    options: [
      { id: 'ville', label: 'En ville, au quotidien', art: 'day' },
      { id: 'travail', label: 'Au travail', art: 'office' },
      { id: 'vacances', label: 'En vacances', art: 'coast' },
      { id: 'soir', label: 'Pour sortir le soir', art: 'city' },
      { id: 'partout', label: 'Un peu partout, du matin au soir', art: 'anywhere' },
    ],
  },
  {
    id: 'ton',
    kind: 'choice',
    layout: 'scatter',
    prompt: fr('Dans une tenue d’été, *quelle pièce donne le ton ?*'),
    required: true,
    options: [
      { id: 'chemise', label: 'Une belle chemise' },
      { id: 'robe', label: 'Une robe ou une combinaison' },
      { id: 'ample', label: 'Un pantalon ample' },
      { id: 'forte', label: 'Une pièce forte' },
      { id: 'accessoire', label: 'Un accessoire bien choisi' },
    ],
  },
  {
    id: 'priorite',
    kind: 'range',
    feel: 'stretch',
    prompt: fr('Pour une pièce d’été, *qu’est-ce qui compte le plus ?*'),
    required: true,
    hint: SLIDE,
    minLabel: 'La légèreté',
    maxLabel: 'L’allure',
    words: ['La légèreté', 'Plutôt la légèreté', 'Autant l’une que l’autre', 'Plutôt l’allure', 'L’allure'],
  },

  // ── Partie II : la fabrication ────────────────────────────────────────
  {
    id: 'matiere',
    kind: 'material',
    prompt: fr('Quelle matière *vous attire pour l’été ?*'),
    required: true,
    options: [
      { id: 'lin', label: 'Lin', art: 'linen' },
      { id: 'coton', label: 'Coton léger', art: 'cotton' },
      { id: 'popeline', label: 'Popeline', art: 'poplin' },
      { id: 'ajouree', label: 'Maille ajourée', art: 'pointelle' },
      { id: 'satinee', label: 'Matière fluide et satinée', art: 'satin' },
      { id: 'technique', label: 'Une matière technique et respirante', art: 'technical' },
    ],
  },
  {
    id: 'renoncer',
    kind: 'choice',
    layout: 'list',
    prompt: fr('Qu’est-ce qui vous fait le plus *renoncer à une pièce d’été ?*'),
    required: true,
    options: [
      { id: 'chaud', label: 'La matière tient trop chaud' },
      { id: 'coupe', label: 'La coupe ne me va pas' },
      { id: 'froisse', label: 'Elle se froisse trop facilement' },
      { id: 'associer', label: 'Je ne sais pas avec quoi la porter' },
      { id: 'occasion', label: 'Elle ne convient qu’à une seule occasion' },
      { id: 'prix', label: 'Son prix ne me semble pas justifié' },
    ],
  },
  {
    id: 'portee',
    kind: 'text',
    prompt: fr('Quelle pièce avez-vous *le plus portée l’été dernier,* et pourquoi ?'),
    required: false,
    hint: 'Chaque lettre joue une note en fa mineur. Écrivez, et écoutez.',
    multiline: true,
    maxLength: 140,
    placeholder: 'La chemise en lin que je pouvais porter ouverte ou fermée…',
  },

  // ── Partie III : la collection ────────────────────────────────────────
  {
    id: 'moment',
    kind: 'hour',
    prompt: fr('À quel moment avez-vous le plus besoin *d’une tenue qui fonctionne ?*'),
    required: true,
    options: [
      { id: 'matin', label: 'Le matin, avant de partir', art: 'dawn' },
      { id: 'travail', label: 'Pendant une journée de travail', art: 'morning' },
      { id: 'dejeuner', label: 'Pour un déjeuner ou une sortie en journée', art: 'noon' },
      { id: 'voyage', label: 'En voyage', art: 'travel' },
      { id: 'soiree', label: 'Pour une soirée d’été', art: 'golden' },
      { id: 'journee', label: 'Du matin jusqu’au soir', art: 'allday' },
    ],
  },
  {
    id: 'palette',
    kind: 'palette',
    prompt: fr('Quelle palette *vous ressemble* pour l’Été 2027 ?'),
    required: true,
    options: [
      { id: 'ecru', label: 'Blanc, écru et sable', swatches: ['#f4f1ea', '#e4d9c4', '#cbb28c'] },
      { id: 'terre', label: 'Tons naturels et terreux', swatches: ['#b5825a', '#7b5a3e', '#a39a72'] },
      { id: 'pastel', label: 'Pastels doux', swatches: ['#efcfcd', '#cfe1d5', '#f2e4b9'] },
      { id: 'frais', label: 'Bleu et tons frais', swatches: ['#2f5b88', '#8fb2cf', '#d5e6e6'] },
      { id: 'franc', label: 'Couleurs franches', swatches: ['#d6402b', '#f0b52e', '#2a62b6'] },
      { id: 'accent', label: 'Une base neutre avec une couleur forte', swatches: ['#ebe4d6', '#cfc5b3', '#e2552f'] },
    ],
  },
  {
    id: 'couleur',
    kind: 'range',
    prompt: fr('Quelle place *la couleur* devrait-elle prendre dans la collection ?'),
    required: true,
    hint: SLIDE,
    minLabel: 'Des tons faciles à associer',
    maxLabel: 'Des couleurs qui attirent le regard',
    words: ['Des tons faciles à associer', 'Plutôt discrète', 'Équilibrée', 'Plutôt affirmée', 'Des couleurs qui attirent le regard'],
  },
  {
    id: 'choisir',
    kind: 'choice',
    layout: 'list',
    prompt: fr('Qu’est-ce qui vous ferait choisir *une pièce d’été Elsewhere ?*'),
    required: true,
    options: [
      { id: 'coupe', label: 'Une coupe qui tombe parfaitement' },
      { id: 'peau', label: 'Une matière agréable sur la peau' },
      { id: 'facons', label: 'La possibilité de la porter de plusieurs façons' },
      { id: 'detail', label: 'Un détail ou une finition singulière' },
      { id: 'origine', label: 'Une fabrication dont je connais l’origine' },
      { id: 'prix', label: 'Un prix cohérent avec sa qualité' },
    ],
  },
  {
    id: 'imaginer',
    kind: 'text',
    prompt: fr('Quelle pièce aimeriez-vous *qu’Elsewhere imagine* pour l’été prochain ?'),
    required: false,
    hint: 'Quelques mots suffisent. Chaque lettre joue une note.',
    multiline: false,
    maxLength: 80,
    placeholder: 'Un pantalon léger, élégant avec des sandales et confortable en voyage…',
  },
  {
    id: 'budget',
    kind: 'choice',
    layout: 'list',
    prompt: fr('Quel budget vous semblerait juste pour une pièce *que vous porterez tout l’été ?*'),
    required: true,
    options: [
      { id: 'moins75', label: fr('Moins de 75 €') },
      { id: 'a150', label: fr('De 75 à 150 €') },
      { id: 'a250', label: fr('De 150 à 250 €') },
      { id: 'a400', label: fr('De 250 à 400 €') },
      { id: 'plus400', label: fr('Plus de 400 €') },
    ],
  },
  {
    id: 'tenue',
    kind: 'text',
    prompt: fr('Imaginez *votre tenue idéale* pour une longue journée d’été. Quelles pièces la composent ?'),
    required: false,
    hint: 'Cela reste entre vous et cette page.',
    multiline: true,
    maxLength: 140,
    placeholder: 'Une robe légère, une veste facile à glisser dans un sac et des chaussures confortables…',
  },
  {
    id: 'direction',
    kind: 'choice',
    layout: 'stack',
    prompt: fr('Si Elsewhere devait retenir une seule direction pour l’Été 2027, *laquelle choisiriez-vous ?*'),
    required: true,
    options: [
      { id: 'essentiels', label: 'Des essentiels bien coupés, à porter souvent' },
      { id: 'elegance', label: 'Une élégance facile, du jour au soir' },
      { id: 'naturel', label: 'Des matières naturelles et légères' },
      { id: 'audace', label: 'Des couleurs et des imprimés plus audacieux' },
      { id: 'inattendu', label: 'Des pièces inattendues, qu’on ne voit pas partout' },
    ],
  },
];

/** What the orb says in the track's two build-ups. */
const INTERLUDES = [
  { title: 'Interlude musical', text: 'La première partie du morceau est en place. La suite se construit avec vos réponses.' },
  { title: 'Interlude musical', text: 'Une nouvelle ligne rejoint le morceau. Vous approchez de la dernière partie.' },
];

// ── The track's name: the summer you described ──────────────────────────

const PIECE: Record<string, string> = {
  robe: 'Robe', chemise: 'Chemise', bas: 'Pantalon', superposer: 'Surchemise', ensemble: 'Ensemble', accessoire: 'Foulard',
};
const FABRIC: Record<string, string> = {
  lin: 'lin', coton: 'coton léger', popeline: 'popeline', ajouree: 'maille ajourée', satinee: 'satin', technique: 'toile technique',
};
const PALETTE: Record<string, string> = {
  ecru: 'sable', terre: 'terre cuite', pastel: 'pastel', frais: 'bleu', franc: 'couleur vive', accent: 'contraste',
};
const MOMENT: Record<string, string> = {
  matin: 'Matin', travail: 'Journée', dejeuner: 'Midi', voyage: 'Voyage', soiree: 'Soir d’été', journee: 'Du matin au soir',
};
const PLACE_NAME: Record<string, string[]> = {
  ville: ['Boulevard', 'Terrasse', 'Rue claire'],
  travail: ['Atelier', 'Bureau', 'Fenêtre ouverte'],
  vacances: ['Bord de mer', 'Sel', 'Riviera'],
  soir: ['Dernier verre', 'Nuit tiède', 'Toit-terrasse'],
  partout: ['Aller-retour', 'Itinéraire', 'Longue journée'],
};

const str = (v: AnswerValue | undefined, fallback: string): string => (typeof v === 'string' && v ? v : fallback);

function title(a: Answers, seed: number): string {
  const piece = PIECE[str(a.piece, 'chemise')] ?? PIECE.chemise;
  const fabric = FABRIC[str(a.matiere, 'lin')] ?? FABRIC.lin;
  const palette = PALETTE[str(a.palette, 'ecru')] ?? PALETTE.ecru;
  const moment = MOMENT[str(a.moment, 'soiree')] ?? MOMENT.soiree;
  const places = PLACE_NAME[str(a.lieu, 'ville')] ?? PLACE_NAME.ville;
  const place = places[seed % places.length];
  const templates = [`${piece} en ${fabric}`, `${moment} en ${fabric}`, `${place}, ${palette}`, `${moment}, ${palette}`];
  return templates[(seed >>> 3) % templates.length];
}

// ── The scene: the cloth takes the summer's fabric, light and colours ───

const LIEU: Record<string, Partial<SceneParams> & { warm?: RGB }> = {
  ville: { lx: 0.74, ly: 0.18, lz: 0.9, fold: 4.8, warm: hex('#fbe7c8') },
  travail: { lx: 0.86, ly: 0.32, lz: 0.85, fold: 4.4, warm: hex('#eef2f2') },
  vacances: PLACE.coast,
  soir: PLACE.city,
  partout: PLACE.road,
};
const FINISH: Record<string, Partial<SceneParams>> = {
  lin: { sheen: 0.12, gloss: 8, sharp: 0.45, sheer: 0.06, fold: 3.8 },
  coton: { sheen: 0.1, gloss: 6, sharp: 0.2, sheer: 0.12 },
  popeline: { sheen: 0.32, gloss: 18, sharp: 0.4, sheer: 0.08 },
  ajouree: { sheen: 0.15, gloss: 10, sharp: 0.15, sheer: 0.4 },
  satinee: { sheen: 1.0, gloss: 70, sharp: 0.08, sheer: 0.05, fold: 5 },
  technique: { sheen: 0.45, gloss: 30, sharp: 0.35, sheer: 0.02 },
};
const FINISH_TINT: Record<string, RGB> = {
  lin: hex('#cdbb98'),
  coton: hex('#e6e0d4'),
  popeline: hex('#d3dde6'),
  ajouree: hex('#e8dfcf'),
  satinee: hex('#d8c3a0'),
  technique: hex('#7f8a86'),
};
const MOMENT_LIGHT: Record<string, { light: RGB; dy: number; lz: number }> = {
  matin: HOUR.dawn,
  travail: HOUR.morning,
  dejeuner: HOUR.noon,
  voyage: { light: hex('#f6dcb8'), dy: 0, lz: 0.8 },
  soiree: HOUR.golden,
  journee: { light: hex('#fff0d8'), dy: -0.04, lz: 1 },
};
const PALETTE_TINT: Record<string, RGB> = {
  ecru: hex('#d9cfbd'),
  terre: hex('#8a6243'),
  pastel: hex('#d9b9bd'),
  frais: hex('#4f7395'),
  franc: hex('#b8402c'),
  accent: hex('#cfc5b3'),
};

function scene(a: Answers): SceneParams {
  const v: SceneParams = { ...DEFAULT_SCENE };
  const s = (k: string): string => (typeof a[k] === 'string' ? (a[k] as string) : '');
  const n = (k: string): number | null => (typeof a[k] === 'number' ? (a[k] as number) / 100 : null);

  // Where it's worn sets the light.
  const place = LIEU[s('lieu')];
  if (place) {
    const { warm, ...rest } = place;
    Object.assign(v, rest);
    if (warm) v.light = mix(v.light, warm, 0.45);
  }
  // The piece: how the cloth falls.
  switch (s('piece')) {
    case 'robe':
      v.fold *= 1.12;
      v.sharp *= 0.7;
      break;
    case 'chemise':
      v.sharp += 0.12;
      break;
    case 'bas':
      v.fold *= 0.9;
      break;
    case 'superposer':
      v.fold *= 1.18;
      break;
    case 'accessoire':
      v.sheen *= 1.15;
      break;
  }
  switch (s('ton')) {
    case 'ample':
      v.fold *= 0.88;
      v.speed *= 0.85;
      break;
    case 'forte':
      v.sheen *= 1.2;
      break;
  }
  // Lightness drifts quicker and lets light through; allure is crisper.
  const allure = n('priorite');
  if (allure !== null) {
    v.speed = 0.24 - allure * 0.14;
    v.sheer = Math.max(v.sheer, (1 - allure) * 0.25);
    v.sharp = Math.min(1, v.sharp + allure * 0.2);
  }

  const finish = FINISH[s('matiere')];
  if (finish) Object.assign(v, finish);
  const ft = FINISH_TINT[s('matiere')];
  if (ft) v.tint = mix(v.tint, ft, 0.7);

  const hour = MOMENT_LIGHT[s('moment')];
  if (hour) {
    v.light = mix(v.light, hour.light, 0.75);
    v.ly = Math.min(0.95, Math.max(0.05, v.ly + hour.dy));
    v.lz = (v.lz + hour.lz) / 2;
  }
  const color = PALETTE_TINT[s('palette')];
  if (color) v.tint = mix(v.tint, color, 0.78);
  if (s('palette') === 'accent') v.light = mix(v.light, hex('#ff9b6e'), 0.3);

  const loud = n('couleur');
  if (loud !== null) {
    v.sharp = Math.min(1, v.sharp + loud * 0.3);
    v.sheen *= 1 + loud * 0.4;
    v.grain = 0.035 + loud * 0.05;
  }

  switch (s('direction')) {
    case 'essentiels':
      v.speed *= 0.85;
      v.sheen *= 0.9;
      break;
    case 'elegance':
      v.sheen *= 1.2;
      v.light = mix(v.light, hex('#ffd9b0'), 0.2);
      break;
    case 'naturel':
      v.tint = mix(v.tint, hex('#cdbb98'), 0.25);
      v.sheen *= 0.8;
      break;
    case 'audace':
      v.sharp = Math.min(1, v.sharp + 0.15);
      v.sheen *= 1.25;
      break;
    case 'inattendu':
      v.sheer = Math.max(v.sheer, 0.35);
      v.lz *= 1.2;
      v.sharp *= 0.6;
      break;
  }
  return v;
}

export const IMMERSIVE: Edition = {
  id: 'immersive',
  brand,
  questions: QUESTIONS,
  title,
  scene,
  copy: FR,
  orb: true,
  interludes: INTERLUDES,
};
