import type { Flashcard, LectureSummary, PracticeQuestion, TutorTurn } from '@qademy/shared';
import { ClaudeModel } from './claude';
import type { PageSource } from './sources';
import { StandInModel } from './stand-in';

export interface AnswerRequest {
  courseTitle: string;
  question: string;
  turns: TutorTurn[];
  /** The passages to answer from. */
  pages: PageSource[];
  currentPage: string | null;
  signal?: AbortSignal;
}
/** A piece of an answer: words, or the passage that the words before it come from. */
export type AnswerPart = { text: string } | { page: number; passage: number };
export interface LectureRequest {
  courseTitle: string;
  page: PageSource;
}
export interface Practice {
  questions: PracticeQuestion[];
  cards: Flashcard[];
}

export interface AiModel {
  /** Kept with what it wrote. */
  name: string;
  /** Not AI: a simple program for development and tests. */
  standIn: boolean;
  answer(request: AnswerRequest): AsyncIterable<AnswerPart>;
  /** Words to look for in the course, for a question whose own words aren't in it, such as one in another language. */
  searchWords(courseTitle: string, question: string): Promise<string>;
  summarize(request: LectureRequest): Promise<LectureSummary>;
  practice(request: LectureRequest): Promise<Practice>;
}

/** The model did not give something usable; `message` is for the log. */
export class AiProblem extends Error {}

export const STAND_IN = 'stand-in';

/**
 * Claude when the server has a key (ANTHROPIC_API_KEY); the stand-in when AI_STAND_IN=on, never on a live site; otherwise
 * null, and the features that need it aren't shown.
 */
export function aiModel(env: NodeJS.ProcessEnv = process.env): AiModel | null {
  if (env.ANTHROPIC_API_KEY?.trim()) return new ClaudeModel({ apiKey: env.ANTHROPIC_API_KEY.trim(), baseURL: env.ANTHROPIC_BASE_URL?.trim() || undefined, model: env.AI_MODEL?.trim() || undefined });
  return env.AI_STAND_IN?.trim() === 'on' && env.NODE_ENV !== 'production' ? new StandInModel() : null;
}
