import { STUDY_AID_LIMITS, type LectureSummary } from '@qademy/shared';
import type { AiModel, AnswerPart, AnswerRequest, LectureRequest, Practice } from './model';
import { wordsOf } from './search';
import type { PageSource } from './sources';

/** The lecture's sentences, long enough to say something. */
const sentences = (page: PageSource) =>
  page.passages.flatMap((p, passage) =>
    (p.text.replace(/\s+/g, ' ').match(/[^.!?।]+[.!?।]*/g) ?? []).map((s) => ({ text: s.trim(), passage })).filter((s) => s.text.length >= 25 && s.text.length <= STUDY_AID_LIMITS.point),
  );

/**
 * No AI: it repeats the course's own sentences, so that everything around the model can be built, tried and tested
 * without a key or a cost. Pages that show its work say so.
 */
export class StandInModel implements AiModel {
  readonly name = 'stand-in';
  readonly standIn = true;

  async *answer({ question, pages }: AnswerRequest): AsyncIterable<AnswerPart> {
    const asked = new Set(wordsOf(question));
    const best = pages
      .flatMap((p, page) => sentences(p).map((s) => ({ ...s, page, score: new Set(wordsOf(s.text).filter((w) => asked.has(w))).size })))
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);
    if (!best.length) {
      yield { text: 'The course doesn’t seem to cover that.' };
      return;
    }
    yield { text: 'The course says: ' };
    for (const s of best) {
      for (const word of s.text.split(/(?<= )/)) yield { text: word };
      yield { page: s.page, passage: s.passage };
      yield { text: ' ' };
    }
  }

  async searchWords(): Promise<string> {
    return '';
  }

  async summarize({ page }: LectureRequest): Promise<LectureSummary> {
    const all = sentences(page).map((s) => s.text);
    const list = all.length ? all : [page.passages[0].text.slice(0, STUDY_AID_LIMITS.point)];
    return { overview: list[0], points: list.slice(1, 5).length ? list.slice(1, 5) : [list[0]] };
  }

  async practice({ page }: LectureRequest): Promise<Practice> {
    const all = sentences(page);
    const longest = (s: string) => (s.match(/\p{L}{5,}/gu) ?? []).sort((a, b) => b.length - a.length)[0];
    const made = all.flatMap((s) => {
      const word = longest(s.text);
      return word ? [{ word, sentence: s.text }] : [];
    });
    const words = [...new Set(made.map((m) => m.word))];
    const gap = (m: { word: string; sentence: string }) => m.sentence.replace(m.word, '_____');
    return {
      questions: made.slice(0, 3).map((m, i) => {
        const others = [...words, 'nothing', 'everything', 'something'].filter((w) => w.toLowerCase() !== m.word.toLowerCase()).slice(0, 3);
        const answer = i % 4 > others.length ? others.length : i % 4;
        return { q: gap(m), options: [...others.slice(0, answer), m.word, ...others.slice(answer)], answer, explain: m.sentence };
      }),
      cards: made.slice(0, 3).map((m) => ({ front: gap(m).slice(0, STUDY_AID_LIMITS.front), back: m.word })),
    };
  }
}
