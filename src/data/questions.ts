/**
 * The question types, and the fifteen prompts of this build's edition
 * (src/editions/). Each question plays over its own section of the track;
 * answering moves the music on to the next one. Answers shape the picture
 * and the track's name, never the audio.
 */
import { EDITION } from '../edition';

/** Question ids are the edition's own. */
export type QuestionId = string;

export interface Option {
  id: string;
  label: string;
  /** Secondary label (e.g. a time). */
  sub?: string;
  /** Colour swatch for palette questions. */
  swatch?: string;
  /** Several colours (a palette), shown as bands; overrides `swatch`. */
  swatches?: string[];
  /** Which picture, swatch or sky to show, when it isn't named by `id`. */
  art?: string;
}

interface Base {
  id: QuestionId;
  /** The prompt. Wrap a phrase in *asterisks* to set it in italic. */
  prompt: string;
  required: boolean;
  /** Optional one-line instruction under the prompt. */
  hint?: string;
}

export interface ChoiceQuestion extends Base {
  kind: 'choice';
  layout: 'list' | 'scatter' | 'stack';
  options: Option[];
}
export interface VisualQuestion extends Base {
  kind: 'visual' | 'material' | 'hour' | 'palette';
  options: Option[];
}
export interface RangeQuestion extends Base {
  kind: 'range';
  minLabel: string;
  maxLabel: string;
  /** Five words describing the range from low to high. */
  words: [string, string, string, string, string];
  /** How the word shows the value: it widens (stretch) or thickens (weight, the default). */
  feel?: 'stretch' | 'weight';
}
export interface TextQuestion extends Base {
  kind: 'text';
  multiline: boolean;
  maxLength: number;
  placeholder: string;
}

export type Question = ChoiceQuestion | VisualQuestion | RangeQuestion | TextQuestion;

export const QUESTIONS: Question[] = EDITION.questions;

export const QUESTION_COUNT = QUESTIONS.length;

export function rangeBand(value: number): number {
  return Math.min(4, Math.floor(value / 20));
}
