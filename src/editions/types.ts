/**
 * An edition is everything that changes between versions of the survey:
 * the brand, the fifteen questions, how the track is named from the
 * answers and how the answers dress the scene. The engine (music, scene,
 * interface) is shared.
 */
import type { Question } from '../data/questions';
import type { Answers } from '../state/store';
import type { SceneParams } from '../visual/params';
import type { Copy } from './copy';

export interface Brand {
  name: string;
  line: string;
  campaign: string;
  season: string;
  catalogPrefix: string;
  /** Folder under public/tracks/ holding the manifest and audio. */
  track: string;
  /** The page title and description (index.html). */
  meta: { title: string; description: string };
  invitation: { lead: string; follow: string; body: string };
  privacy: string;
  /**
   * Optional: headphones set apart above the start buttons (`label`), and the
   * line beside the button without its own mention of them (`note`).
   */
  headphones?: { label: string; note: string };
  /** The social handle listeners must tag when they post the track. */
  handle: string;
  /** What people who finish may do with the track ({handle} is replaced). */
  usage: { listen: string; post: string; other: string };
  /** The reveal's words around the track's name. */
  reveal: { kicker: string; subtitle: string; line: string };
  colors: { ink: string; bone: string; signal: string };
}

export interface Edition {
  id: 'stickysound' | 'immersive' | 'bass130';
  brand: Brand;
  questions: Question[];
  /** The track's name, drawn from the answers (`seed` is a stable hash of them). */
  title(a: Answers, seed: number): string;
  /** Answers → how the scene looks. */
  scene(a: Answers): SceneParams;
  /** The interface's own words, in the edition's language. */
  copy: Copy;
  /**
   * While the music plays out to the next question (and through the
   * build-ups), a large visualizer takes the middle of the screen.
   */
  orb?: boolean;
  /**
   * What the orb says during each build-up, in order (the track has two).
   * Without them it names the part (Part II, Part III).
   */
  interludes?: Array<{ title: string; text: string }>;
  /**
   * One-shot samples for the interface notes (hover, choice, slider, typing),
   * in place of the built-in synth. `root` is the note each was recorded at,
   * as a MIDI number (fractions allowed for a detuned sample): each plays at
   * the note the gesture asks for, so it stays in key. They take turns.
   */
  sfxSamples?: Array<{ url: string; root: number }>;
}
