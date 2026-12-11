import type { Metadata } from 'next';
import Link from 'next/link';
import { COURSE_LEVEL_LABEL, CourseLevel, type CategoryNode } from '@qademy/shared';
import { CatalogCourseCard } from '@/components/catalog/catalog-course-card';
import { CatalogUnavailable, getCategories, getCourses, type CourseFilters } from '@/lib/catalog';

type Search = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
const SORTS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'newest', label: 'Newest' },
  { value: 'title', label: 'Title A–Z' },
];

function readFilters(sp: Record<string, string | string[] | undefined>): CourseFilters {
  return { category: one(sp.category), sub: one(sp.sub), level: one(sp.level), q: one(sp.q), topic: one(sp.topic), sort: one(sp.sort) };
}

/** A /courses link with some filters changed (undefined removes one). */
function hrefWith(filters: CourseFilters, change: Partial<CourseFilters>) {
  const next = { ...filters, ...change };
  const params = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => !!e[1] && !(e[0] === 'sort' && e[1] === 'recommended')));
  const qs = params.toString();
  return qs ? `/courses?${qs}` : '/courses';
}

/** Where the filters point in the category tree, for the heading and breadcrumb. */
function locate(categories: CategoryNode[], f: CourseFilters) {
  const top =
    categories.find((c) => c.children.some((s) => s.slug === f.sub)) ??
    categories.find((c) => c.slug === f.sub) ??
    categories.find((c) => c.slug === f.category);
  const sub = top?.children.find((s) => s.slug === f.sub);
  return { top, sub };
}

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const f = readFilters(await searchParams);
  if (f.topic) return { title: `${f.topic} courses` };
  if (f.q) return { title: `Courses matching “${f.q}”` };
  try {
    const { top, sub } = locate(await getCategories(), f);
    return { title: sub ? `${sub.name} courses` : top ? `${top.name} courses` : 'Courses' };
  } catch {
    return { title: 'Courses' };
  }
}

export default async function CoursesPage({ searchParams }: { searchParams: Search }) {
  const filters = readFilters(await searchParams);
  let categories: CategoryNode[];
  let result: Awaited<ReturnType<typeof getCourses>>;
  try {
    [categories, result] = await Promise.all([getCategories(), getCourses(filters)]);
  } catch (err) {
    if (!(err instanceof CatalogUnavailable)) throw err;
    return (
      <section className="mx-auto max-w-page px-4 py-12 md:px-6">
        <h1 className="font-display text-h1">Courses</h1>
        <p className="mt-3 text-body-lg text-text-secondary">We couldn’t load the course catalog just now. Please try again in a moment.</p>
      </section>
    );
  }
  const { top, sub } = locate(categories, filters);
  const heading = filters.topic ? `${filters.topic} courses` : filters.q ? `Results for “${filters.q}”` : (sub?.name ?? top?.name ?? 'All courses');
  const sort = filters.sort ?? 'recommended';
  const anyFilter = !!(filters.category || filters.sub || filters.level || filters.q || filters.topic);

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-10">
      <nav aria-label="Breadcrumb" className="text-body-sm text-text-secondary">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/courses" className="hover:text-primary hover:underline">Courses</Link>
          </li>
          {top && (
            <li className="before:mr-1 before:content-['/']">
              <Link href={hrefWith({}, { category: top.slug })} className="hover:text-primary hover:underline">{top.name}</Link>
            </li>
          )}
          {sub && <li className="before:mr-1 before:content-['/']">{sub.name}</li>}
        </ol>
      </nav>

      <h1 className="mt-3 font-display text-h1">{sub ? `${sub.name} courses` : heading}</h1>
      {!filters.q && !filters.topic && (
        <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">
          Interactive courses that run in your browser: read a short lesson, change the code and run it, then try a hands-on lab
          and check yourself with a quiz.
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside aria-label="Filters" className="flex flex-col gap-6">
          <section>
            <h2 className="text-overline uppercase text-text-secondary">Topic</h2>
            <ul className="mt-2 flex flex-col gap-1 text-body-sm">
              <FilterLink href={hrefWith(filters, { category: undefined, sub: undefined, q: undefined, topic: undefined })} active={!filters.category && !filters.sub && !filters.q && !filters.topic}>
                All courses
              </FilterLink>
              {categories.map((cat) => (
                <li key={cat.slug}>
                  <ul className="flex flex-col gap-1">
                    <FilterLink href={hrefWith(filters, { category: cat.slug, sub: undefined, q: undefined, topic: undefined })} active={filters.category === cat.slug && !filters.sub} count={cat.courseCount}>
                      {cat.name}
                    </FilterLink>
                    {cat.children.map((s) => (
                      <FilterLink
                        key={s.slug}
                        indent
                        href={hrefWith(filters, { category: cat.slug, sub: s.slug, q: undefined, topic: undefined })}
                        active={filters.sub === s.slug}
                        count={s.courseCount}
                      >
                        {s.name}
                      </FilterLink>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="text-overline uppercase text-text-secondary">Level</h2>
            <ul className="mt-2 flex flex-col gap-1 text-body-sm">
              <FilterLink href={hrefWith(filters, { level: undefined })} active={!filters.level}>Any level</FilterLink>
              {[CourseLevel.BEGINNER, CourseLevel.INTERMEDIATE, CourseLevel.ADVANCED].map((lv) => (
                <FilterLink key={lv} href={hrefWith(filters, { level: lv })} active={filters.level === lv}>
                  {COURSE_LEVEL_LABEL[lv]}
                </FilterLink>
              ))}
            </ul>
          </section>
        </aside>

        <section aria-labelledby="results">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <p id="results" className="text-body-sm text-text-secondary" aria-live="polite">
              {result.total.toLocaleString('en-IN')} {result.total === 1 ? 'course' : 'courses'}
            </p>
            <nav aria-label="Sort by" className="flex items-center gap-1 text-body-sm">
              <span className="mr-1 text-text-secondary">Sort by</span>
              {SORTS.map((s) => (
                <Link
                  key={s.value}
                  href={hrefWith(filters, { sort: s.value })}
                  aria-current={sort === s.value ? 'true' : undefined}
                  className={`rounded-sm px-2 py-1 ${sort === s.value ? 'bg-primary-subtle font-semibold text-primary' : 'hover:bg-bg-muted'}`}
                >
                  {s.label}
                </Link>
              ))}
            </nav>
          </div>

          {result.courses.length ? (
            <ul className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {result.courses.map((c) => (
                <li key={c.slug}>
                  <CatalogCourseCard course={c} />
                </li>
              ))}
            </ul>
          ) : filters.topic ? (
            <div className="mt-10 rounded-lg border border-border bg-bg-subtle p-8 text-center" role="status">
              <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-label text-amber-900">Coming soon</span>
              <p className="mt-3 font-display text-h4">{filters.topic} courses are coming soon</p>
              <p className="mt-2 text-body-sm text-text-secondary">We are preparing courses on {filters.topic}. Until then, explore the courses we already have.</p>
              <Link href="/courses" className="mt-4 inline-block font-semibold text-primary underline underline-offset-3">
                See all courses
              </Link>
            </div>
          ) : (
            <div className="mt-10 rounded-lg border border-border bg-bg-subtle p-8 text-center">
              <p className="font-display text-h4">No courses match {filters.q ? `“${filters.q}”` : 'these filters'}</p>
              <p className="mt-2 text-body-sm text-text-secondary">Try a shorter search, or another topic or level.</p>
              {anyFilter && (
                <Link href="/courses" className="mt-4 inline-block font-semibold text-primary underline underline-offset-3">
                  See all courses
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function FilterLink({ href, active, count, indent, children }: { href: string; active: boolean; count?: number; indent?: boolean; children: React.ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`flex items-center justify-between rounded-sm px-2 py-1.5 ${indent ? 'ml-3' : ''} ${
          active ? 'bg-primary-subtle font-semibold text-primary' : 'text-text hover:bg-bg-muted'
        }`}
      >
        <span>{children}</span>
        {count !== undefined && <span className="text-caption text-text-secondary">{count}</span>}
      </Link>
    </li>
  );
}
