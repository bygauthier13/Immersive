/**
 * Answer state. In memory only — nothing is persisted or transmitted.
 * Reloading the page starts a fresh session.
 */
import type { QuestionId } from '../data/questions';

export type AnswerValue = string | number;
export type Answers = Partial<Record<QuestionId, AnswerValue>>;

type Listener = (answers: Answers, changed: QuestionId | null) => void;

export class AnswerStore {
  private answers: Answers = {};
  private listeners = new Set<Listener>();

  get(): Answers {
    return this.answers;
  }

  value(id: QuestionId): AnswerValue | undefined {
    return this.answers[id];
  }

  set(id: QuestionId, value: AnswerValue | undefined): void {
    const next = { ...this.answers };
    if (value === undefined || value === '') delete next[id];
    else next[id] = value;
    this.answers = next;
    this.emit(id);
  }

  reset(): void {
    this.answers = {};
    this.emit(null);
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(changed: QuestionId | null): void {
    for (const fn of this.listeners) fn(this.answers, changed);
  }
}
