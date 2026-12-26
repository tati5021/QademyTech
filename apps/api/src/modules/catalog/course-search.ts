import { createHash } from 'node:crypto';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { prisma, type Prisma } from '@qademy/db';
import { SITE_LANGUAGES, type CourseTranslations } from '@qademy/shared';

/**
 * Course search (FR-DSC-002): typed searches go to Meilisearch, which forgives typos ("pyhton" finds Python) and looks
 * through each course's title, subtitle, category, outcomes, syllabus (module and page titles), description and
 * instructor, best matches first.
 *
 * The index is brought up to date from the database whenever the published catalog changes (a course published, changed,
 * unpublished or imported, or a category renamed): every search first compares the catalog's fingerprint with the one
 * last indexed. After the first time only the courses that changed are read again, and only those whose text changed are
 * sent, so an enrolment or a rating costs a search almost nothing (NFR-008). Without Meilisearch (MEILI_HOST unset, or the service down) search falls back to the database, over the
 * same fields but without typo tolerance.
 */

/** What Meilisearch keeps for a course: its id, and the text searched, in order of importance. */
export interface CourseSearchDocument {
  id: string;
  title: string;
  subtitle: string;
  /** The title, subtitle and outcomes in the other languages of Qademy's pages (FR-ADV-008). */
  translations: string[];
  category: string[];
  outcomes: string[];
  syllabus: string[];
  description: string;
  instructor: string;
}

/** The fields searched, most important first: a match in a title ranks above one in a description. */
export const SEARCHABLE_ATTRIBUTES: (keyof CourseSearchDocument)[] = [
  'title',
  'subtitle',
  'translations',
  'category',
  'outcomes',
  'syllabus',
  'description',
  'instructor',
];

export const searchSelect = {
  id: true,
  updatedAt: true,
  title: true,
  subtitle: true,
  description: true,
  outcomes: true,
  translations: true,
  instructor: { select: { name: true } },
  category: { select: { name: true, parent: { select: { name: true } } } },
  sections: {
    orderBy: { position: 'asc' },
    select: {
      title: true,
      lectures: { orderBy: { position: 'asc' }, select: { title: true, topic: true } },
    },
  },
} satisfies Prisma.CourseSelect;
export type SearchRow = Prisma.CourseGetPayload<{ select: typeof searchSelect }>;

/** A course as Meilisearch indexes it. Repeated syllabus lines (a topic on many pages) are kept once. */
export function courseSearchDocument(row: SearchRow): CourseSearchDocument {
  const syllabus = new Set<string>();
  for (const s of row.sections) {
    syllabus.add(s.title);
    for (const l of s.lectures) {
      syllabus.add(l.title);
      if (l.topic) syllabus.add(l.topic);
    }
  }
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle ?? '',
    translations: Object.values((row.translations ?? {}) as CourseTranslations).flatMap((t) => [t.title, t.subtitle, ...t.outcomes]).filter(Boolean),
    category: [row.category?.parent?.name, row.category?.name].filter((n): n is string => !!n),
    outcomes: row.outcomes,
    syllabus: [...syllabus].filter((t) => t.trim()),
    description: row.description ?? '',
    instructor: row.instructor.name,
  };
}

/**
 * The database search used without Meilisearch: the words (all of them, in any order) in the title, subtitle,
 * description, a module or page title, or the category, ignoring case. No typo tolerance. Prisma compares with
 * ILIKE, so \ % and _ in a word are escaped and match only themselves.
 */
export function databaseSearchWhere(q: string): Prisma.CourseWhereInput {
  const words = q
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 10)
    .map((w) => w.replace(/[\\%_]/g, '\\$&'));
  return {
    AND: words.map((w) => ({
      OR: [
        { title: { contains: w, mode: 'insensitive' } },
        { subtitle: { contains: w, mode: 'insensitive' } },
        ...SITE_LANGUAGES.map((l): Prisma.CourseWhereInput => ({ translations: { path: [l.code, 'title'], string_contains: w, mode: 'insensitive' } })),
        { description: { contains: w, mode: 'insensitive' } },
        { category: { name: { contains: w, mode: 'insensitive' } } },
        {
          sections: {
            some: {
              OR: [
                { title: { contains: w, mode: 'insensitive' } },
                { lectures: { some: { title: { contains: w, mode: 'insensitive' } } } },
              ],
            },
          },
        },
      ],
    })),
  };
}

/**
 * The query as sent to Meilisearch. A hyphenated word ("object-oriented", "zzzz-no-match") is quoted, so it is looked
 * for whole: otherwise its parts are separate words, and "zzzz-no-match" would find courses that mention "match".
 * Words the person quoted are left as they are.
 */
export function searchQuery(q: string): string {
  if (q.includes('"')) return q;
  return q
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (/[\p{L}\p{N}]-[\p{L}\p{N}]/u.test(w) ? `"${w}"` : w))
    .join(' ');
}

const textHash = (doc: CourseSearchDocument) => createHash('sha1').update(JSON.stringify(doc)).digest('base64');

const INDEX = () => process.env.MEILI_INDEX || 'courses';
const TASK_TIMEOUT_MS = 15_000;

@Injectable()
export class CourseSearch implements OnApplicationBootstrap {
  private readonly logger = new Logger(CourseSearch.name);
  private indexed: string | null = null;
  /** The courses in the index: when each last changed, and its text's hash. */
  private seen = new Map<string, { at: number; text: string }>();
  private rebuilding: Promise<void> | null = null;
  private warned = false;

  /** Build the index when the API starts, so the first search doesn't wait for it. */
  onApplicationBootstrap() {
    if (this.host) void this.search('').catch(() => undefined);
  }

  private get host(): string | null {
    const h = process.env.MEILI_HOST?.trim();
    return h ? h.replace(/\/$/, '') : null;
  }

  private async meili<T>(method: string, path: string, body?: unknown): Promise<T> {
    const key = process.env.MEILI_MASTER_KEY ?? process.env.MEILI_API_KEY;
    const res = await fetch(`${this.host}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(key ? { authorization: `Bearer ${key}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok && res.status !== 404)
      throw new Error(
        `Meilisearch ${method} ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`,
      );
    return (res.status === 404 ? null : await res.json()) as T;
  }

  /** Wait until Meilisearch has done a task (indexing is asynchronous). */
  private async done(task: { taskUid: number }) {
    const end = Date.now() + TASK_TIMEOUT_MS;
    for (;;) {
      const t = await this.meili<{ status: string; error?: { message: string } }>(
        'GET',
        `/tasks/${task.taskUid}`,
      );
      if (t.status === 'succeeded') return;
      if (t.status === 'failed' || t.status === 'canceled')
        throw new Error(`Meilisearch task ${task.taskUid} ${t.status}: ${t.error?.message ?? ''}`);
      if (Date.now() > end) throw new Error(`Meilisearch task ${task.taskUid} still ${t.status}`);
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  /** Changes whenever a published course is added, changed or removed, or a category is renamed or moved. */
  private async fingerprint(): Promise<string> {
    const [agg, categories] = await Promise.all([
      prisma.course.aggregate({
        where: { status: 'PUBLISHED' },
        _count: { _all: true },
        _max: { updatedAt: true },
      }),
      prisma.category.findMany({ where: { OR: [{ courses: { some: { status: 'PUBLISHED' } } }, { children: { some: {} } }] }, orderBy: { id: 'asc' }, select: { id: true, name: true, parentId: true } }),
    ]);
    const names = createHash('sha1').update(JSON.stringify(categories)).digest('hex').slice(0, 12);
    return `${agg._count._all}:${agg._max.updatedAt?.getTime() ?? 0}:${names}`;
  }

  /** Bring the index up to date: only the courses that changed, unless it is the first time or a category changed. */
  private async update(fingerprint: string) {
    const categories = (f: string) => f.slice(f.lastIndexOf(':'));
    if (!this.indexed || categories(this.indexed) !== categories(fingerprint)) return this.rebuild(fingerprint);
    const now = await prisma.course.findMany({ where: { status: 'PUBLISHED' }, select: { id: true, updatedAt: true } });
    const changed = now.filter((c) => this.seen.get(c.id)?.at !== c.updatedAt.getTime()).map((c) => c.id);
    const published = new Set(now.map((c) => c.id));
    const gone = [...this.seen.keys()].filter((id) => !published.has(id));
    const rows = changed.length ? await prisma.course.findMany({ where: { id: { in: changed }, status: 'PUBLISHED' }, select: searchSelect }) : [];
    const read = rows.map((row) => ({ at: row.updatedAt.getTime(), doc: courseSearchDocument(row) })).map((r) => ({ ...r, text: textHash(r.doc) }));
    const send = read.filter((r) => this.seen.get(r.doc.id)?.text !== r.text).map((r) => r.doc);
    const index = INDEX();
    if (send.length) await this.done(await this.meili('POST', `/indexes/${index}/documents`, send));
    if (gone.length) await this.done(await this.meili('POST', `/indexes/${index}/documents/delete-batch`, gone));
    for (const r of read) this.seen.set(r.doc.id, { at: r.at, text: r.text });
    for (const id of gone) this.seen.delete(id);
    this.indexed = fingerprint;
    if (send.length || gone.length) this.logger.log(`Search index "${index}": ${send.length} courses updated, ${gone.length} removed`);
  }

  /** Make the index match the published catalog: add or replace every course, then remove the ones gone. */
  private async rebuild(fingerprint: string) {
    const index = INDEX();
    await this.done(await this.meili('POST', '/indexes', { uid: index, primaryKey: 'id' })).catch(
      () => undefined,
    ); // exists already
    await this.done(
      await this.meili('PATCH', `/indexes/${index}/settings`, {
        searchableAttributes: SEARCHABLE_ATTRIBUTES,
        displayedAttributes: ['id'],
        // Meilisearch's defaults: one typo in words of 5 letters or more, two from 9.
        typoTolerance: { enabled: true },
      }),
    );
    const rows = await prisma.course.findMany({
      where: { status: 'PUBLISHED' },
      select: searchSelect,
    });
    const docs = rows.map(courseSearchDocument);
    if (docs.length) await this.done(await this.meili('POST', `/indexes/${index}/documents`, docs));
    const keep = new Set(rows.map((r) => r.id));
    const all = await this.meili<{ results: { id: string }[] }>(
      'GET',
      `/indexes/${index}/documents?fields=id&limit=100000`,
    );
    const stale = (all?.results ?? []).map((d) => d.id).filter((id) => !keep.has(id));
    if (stale.length)
      await this.done(await this.meili('POST', `/indexes/${index}/documents/delete-batch`, stale));
    this.seen = new Map(rows.map((r, i) => [r.id, { at: r.updatedAt.getTime(), text: textHash(docs[i]) }]));
    this.indexed = fingerprint;
    this.logger.log(
      `Search index "${index}" rebuilt: ${rows.length} courses${stale.length ? `, ${stale.length} removed` : ''}`,
    );
  }

  private async fresh() {
    const fp = await this.fingerprint();
    if (fp === this.indexed) return;
    this.rebuilding ??= this.update(fp).finally(() => (this.rebuilding = null));
    await this.rebuilding;
  }

  /**
   * The ids of published courses matching a typed search, best first; null when Meilisearch can't answer, so the
   * caller searches the database instead.
   */
  async search(q: string): Promise<string[] | null> {
    if (!this.host) return null;
    try {
      await this.fresh();
      // When not every word matches, the most common words are dropped first, so "data analytcs" keeps "analytics".
      const res = await this.meili<{ hits: { id: string }[] }>(
        'POST',
        `/indexes/${INDEX()}/search`,
        {
          q: searchQuery(q),
          limit: 1000,
          attributesToRetrieve: ['id'],
          matchingStrategy: 'frequency',
        },
      );
      if (this.warned) this.logger.log('Meilisearch is back: search forgives typos again.');
      this.warned = false;
      return res.hits.map((h) => h.id);
    } catch (err) {
      if (!this.warned)
        this.logger.warn(
          `Meilisearch is unavailable, so search uses the database (no typo tolerance): ${(err as Error).message}`,
        );
      this.warned = true;
      this.indexed = null;
      return null;
    }
  }
}
