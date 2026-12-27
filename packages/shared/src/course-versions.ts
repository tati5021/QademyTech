/**
 * Course versions (FR-INS-009). Every approved draft of a course is kept as it was published: version 1 is the first
 * approval, and each approved change adds the next. Any two of them, or the newest and a change in progress, can be
 * compared: the course details and price, the outcomes and requirements, and the curriculum, matched by the stable ids
 * modules, lessons and pages keep from one version to the next.
 */
import { translationText, type CourseTranslations } from './course-translation';
import { SITE_LANGUAGES } from './site-language';
import { CODE_LANGUAGES, COURSE_LEVELS, type CodeLanguage, type CourseLevelValue, type DraftContent, type DraftPage, type DraftStatus } from './course-builder';
import { languageLabel } from './preferences';
import type { DraftCaption } from './video';

/** One version of a course, newest first in a list. `number` is null for a change not yet approved. */
export interface CourseVersionSummary {
  id: string;
  number: number | null;
  status: DraftStatus;
  /** The version learners have now. */
  live: boolean;
  title: string;
  priceMinor: number;
  currency: string;
  pageCount: number;
  author: string;
  /** Who approved it, and when; for a change in progress, when it was last saved. */
  reviewer: string | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface CourseVersions {
  course: { slug: string; title: string; status: string };
  versions: CourseVersionSummary[];
}

/** What a version holds, as compared. */
export interface VersionSnapshot {
  title: string;
  subtitle: string | null;
  description: string | null;
  level: CourseLevelValue;
  priceMinor: number;
  currency: string;
  language: string;
  codeLanguage: CodeLanguage;
  previewPages: number;
  category: string | null;
  thumbnailUrl: string | null;
  promoVideoUrl: string | null;
  promoCaptions?: DraftCaption[];
  outcomes: string[];
  requirements: string[];
  /** In the other languages of Qademy's pages (FR-ADV-008). */
  translations?: CourseTranslations;
  content: DraftContent;
}

/** A detail that changed, as shown: before and after. */
export interface FieldChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

/** A list (outcomes, requirements) that changed: the items added and removed. */
export interface ListChange {
  field: 'outcomes' | 'requirements';
  label: string;
  added: string[];
  removed: string[];
}

export type OutlineItemKind = 'module' | 'lesson' | 'page';
export type OutlineChangeKind = 'added' | 'removed' | 'renamed' | 'moved' | 'edited';

/** One line of a page's text in a comparison; `gap` stands for unchanged lines left out. */
export interface TextLine {
  type: 'same' | 'added' | 'removed' | 'gap';
  text: string;
}

/** A module, lesson or page that changed. `where` is its place (Module › Lesson) in the newer version, or the older one if removed. */
export interface OutlineChange {
  item: OutlineItemKind;
  change: OutlineChangeKind;
  title: string;
  /** Renamed: the old title. */
  before?: string;
  where: string;
  /** Moved to another module or lesson: where it was. Left out when it moved within the same one. */
  from?: string;
  /** Edited pages: what changed, such as "Text" or "Quiz". */
  parts?: string[];
  /** Edited page text: the changed lines with a little context, or null when the text is too long to compare. */
  text?: TextLine[] | null;
}

export interface VersionComparison {
  course: { slug: string; title: string };
  from: CourseVersionSummary;
  to: CourseVersionSummary;
  details: FieldChange[];
  lists: ListChange[];
  outline: OutlineChange[];
  counts: { before: OutlineCounts; after: OutlineCounts };
  /** Nothing differs. */
  same: boolean;
}

export interface OutlineCounts {
  modules: number;
  lessons: number;
  pages: number;
}

export const VERSION_LIMITS = {
  /** Page text longer than this many lines on either side is only said to have changed. */
  textLines: 2000,
  /** Unchanged lines kept around each change. */
  context: 2,
} as const;

export const VersionErrorCode = {
  NOT_FOUND: 'VERSIONS_COURSE_NOT_FOUND',
  UNKNOWN_VERSION: 'VERSIONS_UNKNOWN_VERSION',
  SAME_VERSION: 'VERSIONS_SAME_VERSION',
  NOTHING_TO_COMPARE: 'VERSIONS_NOTHING_TO_COMPARE',
} as const;

/** A version's name in lists and headings: "Version 3", or the change in progress. */
export function versionName(v: Pick<CourseVersionSummary, 'number' | 'status'>): string {
  if (v.number !== null) return `Version ${v.number}`;
  return v.status === 'IN_REVIEW' ? 'Change waiting for review' : v.status === 'REJECTED' ? 'Change sent back' : 'Change in progress';
}

export function priceLabel(minor: number, currency = 'INR'): string {
  if (!minor) return 'Free';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);
}

/** JSON with sorted keys, so the same value saved in a different key order compares equal. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

const blank = (s: string | null | undefined) => (s ?? '').trim();
const levelLabel = (l: string) => COURSE_LEVELS.find((x) => x.value === l)?.label ?? l;
const codeLabel = (c: string) => CODE_LANGUAGES.find((x) => x.value === c)?.label ?? c;
const shown = (s: string) => s || '(none)';

/** The course details that differ, in the builder's order. */
function detailChanges(a: VersionSnapshot, b: VersionSnapshot): FieldChange[] {
  const fields: [string, string, (s: VersionSnapshot) => string][] = [
    ['title', 'Title', (s) => blank(s.title)],
    ['subtitle', 'Subtitle', (s) => blank(s.subtitle)],
    ['description', 'Description', (s) => blank(s.description)],
    ['category', 'Category', (s) => s.category ?? ''],
    ['level', 'Level', (s) => levelLabel(s.level)],
    ['language', 'Taught in', (s) => languageLabel(s.language)],
    ['codeLanguage', 'Code pages', (s) => codeLabel(s.codeLanguage)],
    ['price', 'Price', (s) => priceLabel(s.priceMinor, s.currency)],
    ['previewPages', 'Free preview pages', (s) => String(s.previewPages)],
    ['thumbnailUrl', 'Thumbnail', (s) => s.thumbnailUrl ?? ''],
    ['promoVideoUrl', 'Promo video', (s) => blank(s.promoVideoUrl)],
    ['promoCaptions', 'Promo video subtitles', (s) => (s.promoCaptions ?? []).map((c) => `${c.label} (${c.lang}): ${c.url}`).join('\n')],
    ...SITE_LANGUAGES.map(({ code, name }): (typeof fields)[number] => [`translation-${code}`, `Details in ${name}`, (s) => translationText(s.translations?.[code])]),
  ];
  const out: FieldChange[] = [];
  for (const [field, label, get] of fields) {
    const before = get(a);
    const after = get(b);
    if (before !== after) out.push({ field, label, before: shown(before), after: shown(after) });
  }
  return out;
}

function listChanges(a: VersionSnapshot, b: VersionSnapshot): ListChange[] {
  const out: ListChange[] = [];
  for (const [field, label] of [['outcomes', 'What learners will learn'], ['requirements', 'Requirements']] as const) {
    const before = a[field].map(blank).filter(Boolean);
    const after = b[field].map(blank).filter(Boolean);
    const added = after.filter((x) => !before.includes(x));
    const removed = before.filter((x) => !after.includes(x));
    if (added.length || removed.length) out.push({ field, label, added, removed });
  }
  return out;
}

/** A page's parts that are compared, with their names. The title is compared on its own (renamed). */
const PAGE_PARTS: [string, (p: DraftPage) => unknown][] = [
  ['Kind', (p) => p.kind],
  ['Text', (p) => p.markdown ?? ''],
  ['Video', (p) => p.videoUrl ?? ''],
  ['Captions', (p) => p.captions ?? []],
  ['Starting code', (p) => [p.file ?? '', p.code ?? '']],
  ['Sample solution', (p) => p.solution ?? ''],
  ['Checks', (p) => p.checks ?? []],
  ['Project', (p) => p.project ?? null],
  ['Quiz', (p) => p.quiz ?? null],
  ['Assignment', (p) => p.assignment ?? null],
  ['Downloads', (p) => p.resources ?? []],
  ['Free preview', (p) => p.preview ?? null],
  ['Code settings', (p) => p.extra ?? null],
];

interface Placed<T> {
  item: T;
  parent: string;
  where: string;
}

function index(content: DraftContent) {
  const modules = new Map<string, Placed<DraftContent['modules'][number]>>();
  const lessons = new Map<string, Placed<DraftContent['modules'][number]['lessons'][number]>>();
  const pages = new Map<string, Placed<DraftPage>>();
  for (const m of content?.modules ?? []) {
    modules.set(m.id, { item: m, parent: '', where: '' });
    for (const l of m.lessons ?? []) {
      lessons.set(l.id, { item: l, parent: m.id, where: m.title });
      for (const p of l.pages ?? []) pages.set(p.id, { item: p, parent: l.id, where: `${m.title} › ${l.title}` });
    }
  }
  return { modules, lessons, pages };
}

export function outlineCounts(content: DraftContent): OutlineCounts {
  const i = index(content);
  return { modules: i.modules.size, lessons: i.lessons.size, pages: i.pages.size };
}

/**
 * Items whose order among the siblings they share with the other version changed. Inserting or deleting a sibling
 * moves nothing; a sibling that moves elsewhere is the only one marked, through the longest run kept in order.
 */
function reordered(before: string[], after: string[]): Set<string> {
  const common = new Set(before.filter((id) => after.includes(id)));
  const a = before.filter((id) => common.has(id));
  const b = after.filter((id) => common.has(id));
  // Longest common subsequence of a and b (same items, different order): what is not in it moved.
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const kept = new Set<string>();
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (a[i] === b[j]) {
      kept.add(a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return new Set(b.filter((id) => !kept.has(id)));
}

/** The lines of two texts that differ, with VERSION_LIMITS.context lines around each change; null if too long. */
export function textDiff(before: string, after: string, context: number = VERSION_LIMITS.context): TextLine[] | null {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  if (a.length > VERSION_LIMITS.textLines || b.length > VERSION_LIMITS.textLines) return null;
  const n = a.length;
  const m = b.length;
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const all: TextLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      all.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (i < n && (j >= m || dp[i + 1][j] >= dp[i][j + 1])) {
      all.push({ type: 'removed', text: a[i++] });
    } else {
      all.push({ type: 'added', text: b[j++] });
    }
  }
  // Keep the changes and `context` lines either side; runs of other unchanged lines become one gap.
  const keep = all.map(() => false);
  all.forEach((l, k) => {
    if (l.type !== 'same') for (let d = -context; d <= context; d++) if (all[k + d]) keep[k + d] = true;
  });
  const out: TextLine[] = [];
  all.forEach((l, k) => {
    if (keep[k]) out.push(l);
    else if (out.at(-1)?.type !== 'gap') out.push({ type: 'gap', text: '' });
  });
  return out;
}

function outlineChanges(a: DraftContent, b: DraftContent): OutlineChange[] {
  const A = index(a);
  const B = index(b);
  const out: OutlineChange[] = [];

  const siblings = (content: DraftContent, kind: OutlineItemKind, parent: string): string[] => {
    if (kind === 'module') return (content?.modules ?? []).map((m) => m.id);
    for (const m of content?.modules ?? []) {
      if (kind === 'lesson' && m.id === parent) return m.lessons.map((l) => l.id);
      for (const l of m.lessons ?? []) if (kind === 'page' && l.id === parent) return l.pages.map((p) => p.id);
    }
    return [];
  };

  const kinds: [OutlineItemKind, Map<string, Placed<{ id: string; title: string }>>, Map<string, Placed<{ id: string; title: string }>>][] = [
    ['module', A.modules, B.modules],
    ['lesson', A.lessons, B.lessons],
    ['page', A.pages, B.pages],
  ];
  for (const [kind, before, after] of kinds) {
    // In the newer version's order, then what was removed in the older one's.
    const moved = new Set<string>();
    const parents = new Set([...after.values()].map((p) => p.parent));
    for (const parent of parents) {
      for (const id of reordered(siblings(a, kind, parent), siblings(b, kind, parent))) moved.add(id);
    }
    for (const [id, now] of after) {
      const was = before.get(id);
      if (!was) {
        // A whole new module or lesson counts once; the lessons and pages in it aren't listed again.
        const inNew = kind !== 'module' && !(kind === 'lesson' ? A.modules.has(now.parent) : A.lessons.has(now.parent));
        if (!inNew) out.push({ item: kind, change: 'added', title: now.item.title, where: now.where });
        continue;
      }
      if (blank(was.item.title) !== blank(now.item.title)) out.push({ item: kind, change: 'renamed', title: now.item.title, before: was.item.title, where: now.where });
      if (was.parent !== now.parent) out.push({ item: kind, change: 'moved', title: now.item.title, where: now.where, from: was.where });
      else if (moved.has(id)) out.push({ item: kind, change: 'moved', title: now.item.title, where: now.where });
      if (kind === 'page') {
        const p = was.item as DraftPage;
        const q = now.item as DraftPage;
        const parts = PAGE_PARTS.filter(([, get]) => stable(get(p)) !== stable(get(q))).map(([name]) => name);
        if (parts.length) {
          const change: OutlineChange = { item: 'page', change: 'edited', title: q.title, where: now.where, parts };
          if (parts.includes('Text')) change.text = textDiff(p.markdown ?? '', q.markdown ?? '');
          out.push(change);
        }
      }
    }
    for (const [id, was] of before) {
      if (after.has(id)) continue;
      const inGone = kind !== 'module' && !(kind === 'lesson' ? B.modules.has(was.parent) : B.lessons.has(was.parent));
      if (!inGone) out.push({ item: kind, change: 'removed', title: was.item.title, where: was.where });
    }
  }
  return out;
}

/** What changed from version `a` to version `b`. */
export function compareVersions(a: VersionSnapshot, b: VersionSnapshot) {
  const details = detailChanges(a, b);
  const lists = listChanges(a, b);
  const outline = outlineChanges(a.content, b.content);
  return {
    details,
    lists,
    outline,
    counts: { before: outlineCounts(a.content), after: outlineCounts(b.content) },
    same: !details.length && !lists.length && !outline.length,
  };
}
