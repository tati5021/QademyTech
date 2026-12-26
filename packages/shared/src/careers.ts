import type { CourseSummary } from './catalog';
import type { LearningPathSummary } from './learning-paths';
import { landingAddressProblem, type PickedCourse } from './site-content';

/**
 * Skill tests and placement tests (FR-ADV-006), and career tracks (FR-ADV-007). Admins and content moderators write them
 * at Admin › Skill tests and Admin › Career tracks. Questions, projects and interview questions are typed as plain text
 * in one box each; the functions here read and write that text.
 *
 * A test is marked on the server. Its levels say what a score means and which courses to start with. Anyone can take
 * one; a signed-in person's last result is kept. A career track is learning paths, projects and interview questions for
 * a job role; the learner ticks off projects and questions, and the paths follow their courses.
 */
export const CAREER_LIMITS = {
  tests: 100,
  tracks: 50,
  title: 100,
  summary: 200,
  body: 5000,
  questions: 60,
  questionText: 600,
  optionText: 300,
  options: 6,
  topic: 40,
  levels: 5,
  levelName: 40,
  advice: 400,
  levelCourses: 3,
  trackPaths: 8,
  projects: 12,
  interview: 60,
  itemTitle: 200,
  itemText: 4000,
  link: 300,
} as const;

export type SkillTestKind = 'SKILL' | 'PLACEMENT';
export const SKILL_TEST_KIND_LABEL: Record<SkillTestKind, string> = { SKILL: 'Skill test', PLACEMENT: 'Placement test' };

export interface TestQuestion {
  question: string;
  /** What it is about; the result is shown by topic. */
  topic: string | null;
  options: string[];
  /** The right options, by number. */
  answer: number[];
}
export interface TestLevel {
  /** The lowest score for it, in percent; the first level starts at 0. */
  from: number;
  name: string;
  advice: string;
  /** The courses to start with, by address, best first. */
  courses: string[];
}
export interface SkillTestInput {
  kind: SkillTestKind;
  title: string;
  summary: string;
  questions: TestQuestion[];
  levels: TestLevel[];
  published: boolean;
}

type Read<T> = { ok: true; items: T[] } | { ok: false; message: string };
const line = (s: string) => s.replace(/\s+/g, ' ').trim();
const big = (n: number) => n.toLocaleString('en-IN');

/**
 * Questions as text: "? the question", an optional "@ topic", then "* a right choice" and "- a wrong choice", one a line.
 * A blank line may come between questions.
 */
export function readTestQuestions(text: string): Read<TestQuestion> {
  const items: TestQuestion[] = [];
  const at: number[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (!s) continue;
    const value = line(s.slice(1));
    const now = items.at(-1);
    const wrong = (message: string) => ({ ok: false as const, message: `Line ${i + 1}: ${message}` });
    if (!'?@*-'.includes(s[0])) return wrong('start it with ? for a question, @ for its topic, * for a right choice or - for a wrong one.');
    if (!value) return wrong('there is nothing after the first character.');
    if (s[0] === '?') {
      items.push({ question: value, topic: null, options: [], answer: [] });
      at.push(i + 1);
      continue;
    }
    if (!now) return wrong('write the question first, on a line that starts with ?.');
    if (s[0] === '@') now.topic = value;
    else {
      if (s[0] === '*') now.answer.push(now.options.length);
      now.options.push(value);
    }
  }
  for (const [i, q] of items.entries()) {
    const problem = questionProblem(q);
    if (problem) return { ok: false, message: `The question on line ${at[i]}: ${problem}` };
  }
  return { ok: true, items };
}
function questionProblem(q: TestQuestion): string | null {
  if (q.question.length > CAREER_LIMITS.questionText) return `keep it under ${CAREER_LIMITS.questionText} characters.`;
  if ((q.topic?.length ?? 0) > CAREER_LIMITS.topic) return `keep its topic under ${CAREER_LIMITS.topic} characters.`;
  if (q.options.length < 2 || q.options.length > CAREER_LIMITS.options) return `give it 2 to ${CAREER_LIMITS.options} choices.`;
  if (new Set(q.options).size !== q.options.length) return 'two of its choices are the same.';
  if (q.options.some((o) => o.length > CAREER_LIMITS.optionText)) return `keep each choice under ${CAREER_LIMITS.optionText} characters.`;
  if (!q.answer.length) return 'mark a right choice with *.';
  if (q.answer.length === q.options.length) return 'mark at least one wrong choice with -.';
  return null;
}
export const writeTestQuestions = (questions: TestQuestion[]): string =>
  questions.map((q) => [`? ${q.question}`, ...(q.topic ? [`@ ${q.topic}`] : []), ...q.options.map((o, i) => `${q.answer.includes(i) ? '*' : '-'} ${o}`)].join('\n')).join('\n\n');

const needs = (value: string, name: string, max: number) => (!value ? `Give the ${name}.` : value.length > max ? `The ${name} can have at most ${big(max)} characters.` : null);

export const cleanSkillTest = (t: SkillTestInput): SkillTestInput => ({
  kind: t.kind === 'PLACEMENT' ? 'PLACEMENT' : 'SKILL',
  title: line(t.title),
  summary: line(t.summary),
  questions: t.questions.map((q) => ({ question: line(q.question), topic: q.topic ? line(q.topic) || null : null, options: q.options.map(line), answer: [...new Set(q.answer)].sort((a, b) => a - b) })),
  levels: [...t.levels].sort((a, b) => a.from - b.from).map((l) => ({ from: l.from, name: line(l.name), advice: line(l.advice), courses: [...new Set(l.courses)] })),
  published: t.published,
});

/** Why a (cleaned) test can't be saved, or null. */
export function skillTestProblem(t: SkillTestInput): string | null {
  const basic = needs(t.title, 'title', CAREER_LIMITS.title) ?? needs(t.summary, 'summary', CAREER_LIMITS.summary);
  if (basic) return basic;
  if (t.questions.length > CAREER_LIMITS.questions) return `A test can have at most ${CAREER_LIMITS.questions} questions.`;
  for (const [i, q] of t.questions.entries()) {
    const problem = !q.question ? 'write it.' : q.answer.some((a) => !Number.isInteger(a) || a < 0 || a >= q.options.length) ? 'its right choice is not among its choices.' : questionProblem(q);
    if (problem) return `Question ${i + 1}: ${problem}`;
  }
  if (!t.levels.length || t.levels.length > CAREER_LIMITS.levels) return `Give 1 to ${CAREER_LIMITS.levels} levels.`;
  if (t.levels[0].from !== 0) return 'The lowest level must start at 0%.';
  for (const [i, l] of t.levels.entries()) {
    if (!Number.isInteger(l.from) || l.from < 0 || l.from > 100) return 'A level starts at a whole percentage from 0 to 100.';
    if (i && l.from === t.levels[i - 1].from) return `Two levels start at ${l.from}%.`;
    const problem = needs(l.name, `name of the level from ${l.from}%`, CAREER_LIMITS.levelName) ?? needs(l.advice, `advice for the level from ${l.from}%`, CAREER_LIMITS.advice);
    if (problem) return problem;
    if (l.courses.length > CAREER_LIMITS.levelCourses) return `Recommend at most ${CAREER_LIMITS.levelCourses} courses for each level.`;
  }
  if (t.published && t.questions.length < 5) return 'Write at least 5 questions before publishing the test.';
  if (t.published && !t.levels.some((l) => l.courses.length)) return 'Recommend a course for at least one level before publishing the test.';
  return null;
}

export const levelOf = (levels: TestLevel[], pct: number): TestLevel => levels.filter((l) => l.from <= pct).at(-1) ?? levels[0];

export interface TopicScore {
  topic: string;
  right: number;
  total: number;
}
/** Mark a test: a question is right when exactly its right choices are chosen. Null when the answers don't fit it. */
export function markSkillTest(questions: TestQuestion[], answers: unknown): { right: number; pct: number; topics: TopicScore[] } | null {
  if (!Array.isArray(answers) || answers.length !== questions.length) return null;
  if (answers.some((a, i) => !Array.isArray(a) || new Set(a).size !== a.length || a.some((x) => !Number.isInteger(x) || x < 0 || x >= questions[i].options.length))) return null;
  const topics = new Map<string, TopicScore>();
  let right = 0;
  questions.forEach((q, i) => {
    const a = answers[i] as number[];
    const ok = a.length === q.answer.length && a.every((x) => q.answer.includes(x));
    if (ok) right++;
    if (!q.topic) return;
    const t = topics.get(q.topic) ?? { topic: q.topic, right: 0, total: 0 };
    t.total++;
    if (ok) t.right++;
    topics.set(q.topic, t);
  });
  // The weakest first: what to work on.
  return { right, pct: questions.length ? Math.round((100 * right) / questions.length) : 0, topics: [...topics.values()].sort((a, b) => a.right / a.total - b.right / b.total || a.topic.localeCompare(b.topic)) };
}

export interface SkillTestSummary {
  slug: string;
  kind: SkillTestKind;
  title: string;
  summary: string;
  questions: number;
  /** The signed-in person's last result. */
  last: { scorePct: number; level: string; at: string } | null;
}
/** GET /api/skill-tests/:slug: the questions without their answers. */
export interface SkillTestView extends SkillTestSummary {
  published: boolean;
  items: { question: string; options: string[]; choose: number }[];
}
/** POST /api/skill-tests/:slug/submit */
export interface SkillTestResultView {
  scorePct: number;
  right: number;
  total: number;
  level: string;
  advice: string;
  topics: TopicScore[];
  courses: CourseSummary[];
  /** Kept with the account; a visitor's isn't. */
  saved: boolean;
}
export interface AdminSkillTest extends Omit<SkillTestInput, 'levels'> {
  id: string;
  slug: string;
  levels: (Omit<TestLevel, 'courses'> & { courses: PickedCourse[] })[];
  /** People with a result. */
  taken: number;
}
export interface SkillTestBoard {
  tests: AdminSkillTest[];
}

// ------------------------------------------------------------------------------------------------ career tracks

/** A project, or an interview question with its answer. Its id comes from its title, so what learners ticked stays when others change. */
export interface TrackItem {
  id: string;
  title: string;
  text: string;
}
/** A short, stable id from a text (FNV-1a, 53 bits). Not a secret. */
export function itemId(title: string): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (const ch of title.toLowerCase()) {
    a = Math.imul(a ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
    b = Math.imul(b ^ ch.codePointAt(0)!, 0x85ebca6b) >>> 0;
  }
  return a.toString(36).padStart(7, '0') + b.toString(36).padStart(7, '0');
}

/** Items as text: a line that starts with `mark` ("#" a project, "?" an interview question), then its text, over any number of lines. */
export function readTrackItems(text: string, mark: '#' | '?', what: string): Read<TrackItem> {
  const items: TrackItem[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i];
    if (s.startsWith(mark)) {
      const title = line(s.slice(1));
      if (!title) return { ok: false, message: `Line ${i + 1}: there is nothing after ${mark}.` };
      items.push({ id: itemId(title), title, text: '' });
    } else if (items.length) items.at(-1)!.text += `${s.trimEnd()}\n`;
    else if (s.trim()) return { ok: false, message: `Line ${i + 1}: start the first ${what} with ${mark}.` };
  }
  for (const item of items) item.text = item.text.trim();
  const problem = itemsProblem(items, what);
  return problem ? { ok: false, message: problem } : { ok: true, items };
}
function itemsProblem(items: TrackItem[], what: string): string | null {
  const seen = new Set<string>();
  for (const { id, title, text } of items) {
    if (title.length > CAREER_LIMITS.itemTitle) return `Keep each ${what}’s first line under ${CAREER_LIMITS.itemTitle} characters.`;
    if (!text) return `Write something under “${title}”.`;
    if (text.length > CAREER_LIMITS.itemText) return `Keep the text under “${title}” below ${big(CAREER_LIMITS.itemText)} characters.`;
    if (seen.has(id)) return `“${title}” is there twice.`;
    seen.add(id);
  }
  return null;
}
export const writeTrackItems = (items: TrackItem[], mark: '#' | '?'): string => items.map((i) => `${mark} ${i.title}\n${i.text}`).join('\n\n');

export interface CareerTrackInput {
  /** The job role, such as "Test automation engineer". */
  title: string;
  summary: string;
  body: string;
  /** Learning paths, by address, in order. */
  paths: string[];
  projects: TrackItem[];
  interview: TrackItem[];
  /** The address of a skill or placement test to begin with. */
  test: string | null;
  published: boolean;
}
export const cleanCareerTrack = (t: CareerTrackInput): CareerTrackInput => {
  const items = (list: TrackItem[]) => list.map((i) => ({ id: itemId(line(i.title)), title: line(i.title), text: i.text.replace(/\r\n?/g, '\n').trim() }));
  return { title: line(t.title), summary: line(t.summary), body: t.body.replace(/\r\n?/g, '\n').trim(), paths: [...new Set(t.paths)], projects: items(t.projects), interview: items(t.interview), test: t.test?.trim() || null, published: t.published };
};
export function careerTrackProblem(t: CareerTrackInput): string | null {
  return (
    needs(t.title, 'job role', CAREER_LIMITS.title) ??
    needs(t.summary, 'summary', CAREER_LIMITS.summary) ??
    (t.body.length > CAREER_LIMITS.body ? `The text can have at most ${big(CAREER_LIMITS.body)} characters.` : null) ??
    (t.paths.length > CAREER_LIMITS.trackPaths ? `Choose at most ${CAREER_LIMITS.trackPaths} learning paths.` : null) ??
    (t.projects.length > CAREER_LIMITS.projects ? `A track can have at most ${CAREER_LIMITS.projects} projects.` : null) ??
    (t.interview.length > CAREER_LIMITS.interview ? `A track can have at most ${CAREER_LIMITS.interview} interview questions.` : null) ??
    (t.projects.concat(t.interview).some((i) => !i.title) ? 'Give each project and interview question a first line.' : null) ??
    itemsProblem(t.projects, 'project') ??
    itemsProblem(t.interview, 'interview question') ??
    (t.published && !(t.paths.length && t.projects.length && t.interview.length) ? 'Before publishing, give the track at least one learning path, one project and one interview question.' : null)
  );
}

/** What a learner ticked off in a track. */
export interface TrackProgress {
  projects: Record<string, { link: string | null; at: string }>;
  /** Interview questions they can answer. */
  ready: string[];
}
/** The share of a track that is done: each path (by its courses), project and question group counts as one part of three. */
export function trackPct(t: { paths: { courses: number; completed: number }[]; projects: { id: string }[]; interview: { id: string }[] }, p: TrackProgress): number {
  const courses = t.paths.reduce((n, x) => n + x.courses, 0);
  const parts = [
    [t.paths.reduce((n, x) => n + x.completed, 0), courses],
    [t.projects.filter((x) => p.projects[x.id]).length, t.projects.length],
    [t.interview.filter((x) => p.ready.includes(x.id)).length, t.interview.length],
  ].filter(([, total]) => total > 0);
  return parts.length ? Math.floor((100 * parts.reduce((n, [done, total]) => n + done / total, 0)) / parts.length + 1e-9) : 0;
}
/** A project's link: a web address over https, or null when it is empty; undefined when it isn't one. */
export function projectLink(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > CAREER_LIMITS.link) return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && url.hostname.includes('.') && !url.username ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export interface CareerTrackSummary {
  slug: string;
  title: string;
  summary: string;
  paths: number;
  courses: number;
  projects: number;
  interview: number;
  /** Null for a visitor, and until something is done. */
  pct: number | null;
}
export interface CareerTrackView extends CareerTrackSummary {
  body: string;
  published: boolean;
  pathCards: LearningPathSummary[];
  projectItems: TrackItem[];
  interviewItems: TrackItem[];
  test: SkillTestSummary | null;
  progress: TrackProgress;
}
export interface AdminCareerTrack extends CareerTrackInput {
  id: string;
  slug: string;
  learners: number;
}
export interface CareerTrackBoard {
  tracks: AdminCareerTrack[];
  /** What a track can be made of. */
  paths: { slug: string; title: string; published: boolean }[];
  tests: { slug: string; title: string; published: boolean }[];
}

/** An address for a test or a track. */
export const careerAddressProblem = (slug: string): string | null => (slug === 'mine' ? 'Choose another address.' : (landingAddressProblem(slug)?.replace('the page’s address', 'the address').replace('learn-python', 'python-basics') ?? null));
