import type { PageSource, Passage } from './sources';

const COMMON = new Set('a an and are as at be but by can could did do does for from had has have how i in is it its me my not of on or our should so that the their them then there these they this to was we were what when where which who why will with would you your please explain tell about'.split(' '));

/** Words to compare by: letters and digits of any script, without common English words and a plural's s. */
export function wordsOf(text: string): string[] {
  return (text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}_+#]+/gu) ?? []).filter((w) => !COMMON.has(w)).map((w) => (/^[a-z]{4,}s$/.test(w) && !w.endsWith('ss') ? w.slice(0, -1) : w));
}

interface Entry {
  page: number;
  passage: number;
  counts: Map<string, number>;
  length: number;
}
/** A course ready to be searched. */
export interface CourseIndex {
  pages: PageSource[];
  entries: Entry[];
  seenIn: Map<string, number>;
  averageLength: number;
}

export function indexPages(pages: PageSource[]): CourseIndex {
  const entries: Entry[] = [];
  const seenIn = new Map<string, number>();
  pages.forEach((p, page) =>
    p.passages.forEach((s, passage) => {
      const words = [...wordsOf(s.text), ...wordsOf(p.title)];
      const counts = new Map<string, number>();
      for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
      for (const w of counts.keys()) seenIn.set(w, (seenIn.get(w) ?? 0) + 1);
      entries.push({ page, passage, counts, length: words.length });
    }),
  );
  return { pages, entries, seenIn, averageLength: entries.reduce((n, e) => n + e.length, 0) / (entries.length || 1) };
}

export interface Found {
  /** Pages with only the passages found, in the course's order. */
  pages: PageSource[];
  /** Whether any word asked about is in the course at all. */
  matched: boolean;
}

/** The passages that answer best (BM25), with some of the page being read, which "this" in a question means. */
export function findPassages(index: CourseIndex, question: string, currentPageId: string | null, most = 14): Found {
  const words = [...new Set(wordsOf(question))].filter((w) => index.seenIn.has(w));
  const scored = index.entries.map((e, i) => {
    let score = 0;
    for (const w of words) {
      const tf = e.counts.get(w) ?? 0;
      if (!tf) continue;
      const df = index.seenIn.get(w)!;
      score += Math.log(1 + (index.entries.length - df + 0.5) / (df + 0.5)) * ((tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * e.length) / index.averageLength)));
    }
    return { i, score: index.pages[e.page].pageId === currentPageId ? score * 1.25 : score };
  });
  const best = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, most);
  const chosen = new Set(best.map((s) => s.i));
  let near = 0;
  for (const s of scored) if (index.pages[index.entries[s.i].page].pageId === currentPageId && near < 5) near += chosen.has(s.i) ? 0 : (chosen.add(s.i), 1);
  const byPage = new Map<number, Passage[]>();
  for (const i of [...chosen].sort((a, b) => a - b)) {
    const e = index.entries[i];
    byPage.set(e.page, [...(byPage.get(e.page) ?? []), index.pages[e.page].passages[e.passage]]);
  }
  return { pages: [...byPage].map(([p, passages]) => ({ ...index.pages[p], passages })), matched: words.length > 0 };
}
