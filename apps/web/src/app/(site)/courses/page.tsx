import type { Metadata } from 'next';
import Link from 'next/link';
import {
  COURSES_PER_PAGE,
  COURSE_LEVEL_LABEL,
  DURATION_FILTERS,
  PRICE_FILTERS,
  languageList,
  pageLinks,
  RATING_FILTERS,
  breadcrumbJsonLd,
  categoryPath,
  courseListJsonLd,
  type CategoryNode,
  type FacetOption,
} from '@qademy/shared';
import { CatalogCourseCard } from '@/components/catalog/catalog-course-card';
import { Stars } from '@/components/home/course-card';
import { JsonLd } from '@/components/seo/json-ld';
import {
  CatalogUnavailable,
  getCategories,
  getCourses,
  languageName,
  type CourseFilters,
} from '@/lib/catalog';
import { getCourseLanguages } from '@/lib/preferences';
import { canonical, shareCard } from '@/lib/site-url';
import { getT } from '@/lib/i18n';
import { count } from '@/lib/counts';
import { rich } from '@/lib/rich';

type Search = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
/** The sorts offered; a search's first one is its best matches (FR-DSC-003). */
const sortsFor = (searching: boolean) => [
  searching
    ? { value: 'relevance', label: 'Relevance' }
    : { value: 'recommended', label: 'Recommended' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'newest', label: 'Newest' },
  { value: 'price-low', label: 'Price: low to high' },
  { value: 'price-high', label: 'Price: high to low' },
  { value: 'title', label: 'Title A–Z' },
];
const DEFAULT_SORTS = ['recommended', 'relevance'];
/** The filters a "Clear filters" link removes (not the topic or the search). */
const NARROWING = ['level', 'price', 'rating', 'duration', 'language', 'subtitles'] as const;

function readFilters(sp: Record<string, string | string[] | undefined>): CourseFilters {
  return {
    category: one(sp.category),
    sub: one(sp.sub),
    level: one(sp.level),
    q: one(sp.q),
    topic: one(sp.topic),
    sort: one(sp.sort),
    price: one(sp.price),
    rating: one(sp.rating),
    duration: one(sp.duration),
    language: one(sp.language),
    subtitles: one(sp.subtitles),
    page: /^[1-9]\d{0,4}$/.test(one(sp.page) ?? '') ? one(sp.page) : undefined,
    // FR-ACC-007: "all" shows every language rather than the person's course languages.
    languages: one(sp.languages) === 'all' ? 'all' : undefined,
  };
}

/** A /courses link with some filters changed (undefined removes one). It starts at the first page unless one is given. */
function hrefWith(filters: CourseFilters, change: Partial<CourseFilters>) {
  const next = { ...filters, page: undefined, ...change };
  const params = new URLSearchParams(
    Object.entries(next).filter(
      (e): e is [string, string] => !!e[1] && !(e[0] === 'sort' && DEFAULT_SORTS.includes(e[1])) && !(e[0] === 'page' && e[1] === '1'),
    ),
  );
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

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Search;
}): Promise<Metadata> {
  const t = await getT();
  const f = readFilters(await searchParams);
  // Search results aren't pages for search engines, though the courses they link to are (NFR-011).
  const unlisted = { robots: { index: false, follow: true } };
  if (f.topic) return { title: t('{name} courses', { name: t(f.topic) }), ...unlisted };
  if (f.q) return { title: t('Courses matching “{search}”', { search: f.q }), ...unlisted };
  try {
    const categories = await getCategories();
    const { top, sub } = locate(categories, f);
    const at = sub ?? top;
    // A category with no published courses, or one that doesn't exist.
    if (!at && (f.category || f.sub)) return { title: t('Courses'), ...unlisted };
    // Never past the last page, which is what a higher number shows.
    const total = at?.courseCount ?? categories.reduce((n, c) => n + c.courseCount, 0);
    const page = Math.min(Number(f.page ?? 1), Math.max(1, Math.ceil(total / COURSES_PER_PAGE)));
    const title = `${at ? t('{name} courses', { name: t(at.name) }) : t('Courses')}${page > 1 ? t(', page {page}', { page }) : ''}`;
    const description = at
      ? t(sub && top ? '{courses} in {name}, part of {top}. Learn in your browser with short lessons, labs and quizzes, and earn a certificate.' : '{courses} in {name}. Learn in your browser with short lessons, labs and quizzes, and earn a certificate.', { courses: count(t, at.courseCount, '{n} online course', '{n} online courses'), name: t(at.name), top: t(top?.name ?? '') })
      : t('Every online course on Qademy. Learn in your browser with short lessons, labs and quizzes, and earn a certificate for every course.');
    const start = at ? categoryPath(at.slug, sub ? top?.slug : null) : '/courses';
    // Filters and sorting show the same courses, so they all name the category's own address; further pages have their own.
    const path = page > 1 ? `${start}${start.includes('?') ? '&' : '?'}page=${page}` : start;
    return { title, description, ...canonical(path), ...shareCard(path, title, description) };
  } catch {
    return { title: t('Courses'), ...unlisted };
  }
}

export default async function CoursesPage({ searchParams }: { searchParams: Search }) {
  const t = await getT();
  const filters = readFilters(await searchParams);
  // FR-ACC-007: with no language chosen here, the list starts with the person's course languages.
  const preferred = await getCourseLanguages();
  const byPreference = !filters.language && filters.languages !== 'all' && preferred.length > 0;
  const asked = { ...filters, languages: byPreference ? preferred.join(',') : undefined };
  let categories: CategoryNode[];
  let result: Awaited<ReturnType<typeof getCourses>>;
  try {
    [categories, result] = await Promise.all([getCategories(), getCourses(asked)]);
  } catch (err) {
    if (!(err instanceof CatalogUnavailable)) throw err;
    return (
      <section className="mx-auto max-w-page px-4 py-12 md:px-6">
        <h1 className="font-display text-h1">{t('Courses')}</h1>
        <p className="mt-3 text-body-lg text-text-secondary">
          {t('We couldn’t load the course catalog just now. Please try again in a moment.')}
        </p>
      </section>
    );
  }
  const { top, sub } = locate(categories, filters);
  const heading = filters.topic
    ? t('{name} courses', { name: t(filters.topic) })
    : filters.q
      ? t('Results for “{search}”', { search: filters.q })
      : t(sub?.name ?? top?.name ?? 'All courses');
  const searching = !!filters.q;
  const sorts = sortsFor(searching);
  const sort =
    filters.sort === 'recommended' || filters.sort === 'relevance' || !filters.sort
      ? sorts[0].value
      : filters.sort;
  const narrowed = NARROWING.some((k) => filters[k]);
  const anyFilter = !!(filters.category || filters.sub || filters.q || filters.topic || narrowed);
  const { facets } = result;
  const countOf = (list: FacetOption[], value: string) =>
    list.find((o) => o.value === value)?.count ?? 0;

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-10">
      {!filters.q && !filters.topic && result.courses.length > 0 && (
        <>
          <JsonLd make={(site) => courseListJsonLd(site, result.courses.map((c) => c.slug))} />
          <JsonLd
            make={(site) =>
              breadcrumbJsonLd(site, [
                { name: 'Courses', path: '/courses' },
                ...(top ? [{ name: top.name, path: categoryPath(top.slug) }] : []),
                ...(top && sub ? [{ name: sub.name, path: categoryPath(sub.slug, top.slug) }] : []),
              ])
            }
          />
        </>
      )}
      <nav aria-label={t('Breadcrumb')} className="text-body-sm text-text-secondary">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/courses" className="hover:text-primary hover:underline">
              {t('Courses')}
            </Link>
          </li>
          {top && (
            <li className="before:mr-1 before:content-['/']">
              <Link
                href={hrefWith({}, { category: top.slug })}
                className="hover:text-primary hover:underline"
              >
                {t(top.name)}
              </Link>
            </li>
          )}
          {sub && <li className="before:mr-1 before:content-['/']">{t(sub.name)}</li>}
        </ol>
      </nav>

      <h1 className="mt-3 font-display text-h1">{sub ? t('{name} courses', { name: t(sub.name) }) : heading}</h1>
      {!filters.q && !filters.topic && (
        <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">
          {t('Interactive courses that run in your browser: read a short lesson, change the code and run it, then try a hands-on lab and check yourself with a quiz.')}
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside aria-label={t('Filters')} className="flex flex-col gap-6">
          <section>
            <h2 className="text-overline uppercase text-text-secondary">{t('Topic')}</h2>
            <ul className="mt-2 flex flex-col gap-1 text-body-sm">
              <FilterLink
                href={hrefWith(filters, {
                  category: undefined,
                  sub: undefined,
                  q: undefined,
                  topic: undefined,
                })}
                active={!filters.category && !filters.sub && !filters.q && !filters.topic}
              >
                {t('All courses')}
              </FilterLink>
              {categories.map((cat) => (
                <li key={cat.slug}>
                  <ul className="flex flex-col gap-1">
                    <FilterLink
                      href={hrefWith(filters, {
                        category: cat.slug,
                        sub: undefined,
                        q: undefined,
                        topic: undefined,
                      })}
                      active={filters.category === cat.slug && !filters.sub}
                      count={cat.courseCount}
                    >
                      {t(cat.name)}
                    </FilterLink>
                    {cat.children.map((s) => (
                      <FilterLink
                        key={s.slug}
                        indent
                        href={hrefWith(filters, {
                          category: cat.slug,
                          sub: s.slug,
                          q: undefined,
                          topic: undefined,
                        })}
                        active={filters.sub === s.slug}
                        count={s.courseCount}
                      >
                        {t(s.name)}
                      </FilterLink>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
          <FilterGroup title={t('Rating')}>
            <FilterLink href={hrefWith(filters, { rating: undefined })} active={!filters.rating}>
              {t('Any rating')}
            </FilterLink>
            {RATING_FILTERS.map((r) => (
              <FilterLink
                key={r.value}
                href={hrefWith(filters, { rating: r.value })}
                active={filters.rating === r.value}
                count={countOf(facets.rating, r.value)}
                label={t('{label} stars', { label: t(r.label) })}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Stars rating={r.min} />
                  {t(r.label)}
                </span>
              </FilterLink>
            ))}
          </FilterGroup>
          <FilterGroup title={t('Duration')}>
            <FilterLink
              href={hrefWith(filters, { duration: undefined })}
              active={!filters.duration}
            >
              {t('Any length')}
            </FilterLink>
            {DURATION_FILTERS.map((d) => (
              <FilterLink
                key={d.value}
                href={hrefWith(filters, { duration: d.value })}
                active={filters.duration === d.value}
                count={countOf(facets.duration, d.value)}
              >
                {t(d.label)}
              </FilterLink>
            ))}
          </FilterGroup>
          <FilterGroup title={t('Level')}>
            <FilterLink href={hrefWith(filters, { level: undefined })} active={!filters.level}>
              {t('Any level')}
            </FilterLink>
            {facets.level.map((lv) => (
              <FilterLink
                key={lv.value}
                href={hrefWith(filters, { level: lv.value })}
                active={filters.level === lv.value}
                count={lv.count}
              >
                {t(COURSE_LEVEL_LABEL[lv.value as keyof typeof COURSE_LEVEL_LABEL])}
              </FilterLink>
            ))}
          </FilterGroup>
          <FilterGroup title={t('Price')}>
            <FilterLink href={hrefWith(filters, { price: undefined })} active={!filters.price}>
              {t('Any price')}
            </FilterLink>
            {PRICE_FILTERS.map((p) => (
              <FilterLink
                key={p.value}
                href={hrefWith(filters, { price: p.value })}
                active={filters.price === p.value}
                count={countOf(facets.price, p.value)}
              >
                {t(p.value === 'paid' ? 'Paid##price' : p.label)}
              </FilterLink>
            ))}
          </FilterGroup>
          <FilterGroup title={t('Language')}>
            {preferred.length > 0 && (
              <FilterLink
                href={hrefWith(filters, { language: undefined, languages: undefined })}
                active={byPreference}
              >
                {t('Your languages ({preferred})', { preferred: languageList(preferred) })}
              </FilterLink>
            )}
            <FilterLink
              href={hrefWith(filters, { language: undefined, languages: preferred.length ? 'all' : undefined })}
              active={!filters.language && !byPreference}
            >
              {t('Any language')}
            </FilterLink>
            {facets.language.map((l) => (
              <FilterLink
                key={l.value}
                href={hrefWith(filters, { language: l.value })}
                active={filters.language === l.value}
                count={l.count}
              >
                {t(languageName(l.value))}
              </FilterLink>
            ))}
          </FilterGroup>
          {(facets.subtitles.length > 0 || filters.subtitles) && (
            <FilterGroup title={t('Subtitles')}>
              <FilterLink href={hrefWith(filters, { subtitles: undefined })} active={!filters.subtitles}>
                {t('Any subtitles')}
              </FilterLink>
              {facets.subtitles.map((l) => (
                <FilterLink key={l.value} href={hrefWith(filters, { subtitles: l.value })} active={filters.subtitles === l.value} count={l.count}>
                  {t(languageName(l.value))}
                </FilterLink>
              ))}
            </FilterGroup>
          )}
          {narrowed && (
            <Link
              href={hrefWith(filters, {
                level: undefined,
                price: undefined,
                rating: undefined,
                duration: undefined,
                language: undefined,
                subtitles: undefined,
              })}
              className="w-fit font-semibold text-primary underline underline-offset-3"
            >
              {t('Clear filters')}
            </Link>
          )}
        </aside>

        <section aria-labelledby="results">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <p id="results" className="text-body-sm text-text-secondary" aria-live="polite">
              {result.total.toLocaleString('en-IN')} {result.total === 1 ? t('course') : t('courses')}
              {result.pages > 1 && t(', page {page} of {pages}', { page: result.page, pages: result.pages })}
            </p>
            <nav aria-label={t('Sort by')} className="flex flex-wrap items-center gap-1 text-body-sm">
              <span className="mr-1 text-text-secondary">{t('Sort by')}</span>
              {sorts.map((s) => (
                <Link
                  key={s.value}
                  href={hrefWith(filters, { sort: s.value })}
                  aria-current={sort === s.value ? 'true' : undefined}
                  className={`rounded-sm px-2 py-1 ${sort === s.value ? 'bg-primary-subtle font-semibold text-primary' : 'hover:bg-bg-muted'}`}
                >
                  {t(s.label)}
                </Link>
              ))}
            </nav>
          </div>
          {byPreference && (
            <p className="mt-3 text-body-sm text-text-secondary" data-testid="language-preference">
              {rich(t, 'Showing courses in {preferred}, your course languages. {link} · {link2}', { preferred: languageList(preferred), link: <Link href={hrefWith(filters, { languages: 'all' })} className="font-semibold text-primary underline underline-offset-2">
                {t('Show all languages')}
              </Link>, link2: <Link href="/account#preferences" className="font-semibold text-primary underline underline-offset-2">
                {t('Change')}
              </Link> })}
            </p>
          )}

          {result.courses.length ? (
            <>
            <ul className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {result.courses.map((c) => (
                <li key={c.slug}>
                  <CatalogCourseCard course={c} />
                </li>
              ))}
            </ul>
            <Pages page={result.page} pages={result.pages} href={(page) => hrefWith(filters, { page: String(page) })} />
            </>
          ) : byPreference ? (
            <div className="mt-10 rounded-lg border border-border bg-bg-subtle p-8 text-center">
              <p className="font-display text-h4">
                {t('No courses in {preferred} match', { preferred: languageList(preferred) })}{' '}{filters.q ? `“${filters.q}”` : filters.topic ? filters.topic : t('these filters')}
              </p>
              <p className="mt-2 text-body-sm text-text-secondary">
                {t('There may be some in other languages.')}
              </p>
              <Link
                href={hrefWith(filters, { languages: 'all' })}
                className="mt-4 inline-block font-semibold text-primary underline underline-offset-3"
              >
                {t('Show all languages')}
              </Link>
            </div>
          ) : filters.topic ? (
            <div
              className="mt-10 rounded-lg border border-border bg-bg-subtle p-8 text-center"
              role="status"
            >
              <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-label text-amber-900">
                {t('Coming soon')}
              </span>
              <p className="mt-3 font-display text-h4">{t('{topic} courses are coming soon', { topic: filters.topic })}</p>
              <p className="mt-2 text-body-sm text-text-secondary">
                {t('We are preparing courses on {topic}. Until then, explore the courses we already have.', { topic: filters.topic })}
              </p>
              <Link
                href="/courses"
                className="mt-4 inline-block font-semibold text-primary underline underline-offset-3"
              >
                {t('See all courses')}
              </Link>
            </div>
          ) : (
            <div className="mt-10 rounded-lg border border-border bg-bg-subtle p-8 text-center">
              <p className="font-display text-h4">
                {t('No courses match')}{' '}{filters.q ? `“${filters.q}”` : t('these filters')}
              </p>
              <p className="mt-2 text-body-sm text-text-secondary">
                {t('Try a shorter search, another topic, or fewer filters.')}
              </p>
              {anyFilter && (
                <Link
                  href="/courses"
                  className="mt-4 inline-block font-semibold text-primary underline underline-offset-3"
                >
                  {t('See all courses')}
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** Links to the other pages of the results; nothing when they fit on one. */
async function Pages({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  const t = await getT();
  if (pages < 2) return null;
  const box = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md px-3 text-body-sm font-semibold';
  const link = `${box} text-primary hover:bg-bg-muted`;
  return (
    <nav aria-label={t('Pages of courses')} className="mt-8 flex flex-wrap items-center justify-center gap-1">
      {page > 1 && (
        <Link href={href(page - 1)} rel="prev" className={link}>
          {rich(t, 'Previous{span}', { span: <span className="sr-only">{' '}{t('page')}</span> })}
        </Link>
      )}
      {pageLinks(page, pages).map((n, i) =>
        n === null ? (
          <span key={`gap-${i}`} aria-hidden className="px-1 text-text-secondary">
            …
          </span>
        ) : (
          <Link key={n} href={href(n)} aria-label={t('Page {n}', { n })} aria-current={n === page ? 'page' : undefined} className={n === page ? `${box} bg-primary-subtle text-primary` : link}>
            {n}
          </Link>
        ),
      )}
      {page < pages && (
        <Link href={href(page + 1)} rel="next" className={link}>
          {rich(t, 'Next{span}', { span: <span className="sr-only">{' '}{t('page')}</span> })}
        </Link>
      )}
    </nav>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-overline uppercase text-text-secondary">{title}</h2>
      <ul className="mt-2 flex flex-col gap-1 text-body-sm">{children}</ul>
    </section>
  );
}

/**
 * One filter choice. With a count of 0 (and not chosen) it is shown but not a link, so no choice leads to an empty list.
 * `label` names it for screen readers when its content is not plain text (the stars of a rating).
 */
function FilterLink({
  href,
  active,
  count,
  indent,
  label,
  children,
}: {
  href: string;
  active: boolean;
  count?: number;
  indent?: boolean;
  label?: string;
  children: React.ReactNode;
}) {
  const box = `flex items-center justify-between gap-2 rounded-sm px-2 py-1.5 ${indent ? 'ml-3' : ''}`;
  const content = (
    <>
      <span aria-hidden={label ? true : undefined}>{children}</span>
      {label && <span className="sr-only">{label}</span>}
      {count !== undefined && <span className="text-caption text-text-secondary">{count}</span>}
    </>
  );
  if (count === 0 && !active) {
    return (
      <li>
        <span className={`${box} text-text-secondary opacity-70`} aria-disabled="true">
          {content}
        </span>
      </li>
    );
  }
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`${box} ${active ? 'bg-primary-subtle font-semibold text-primary' : 'text-text hover:bg-bg-muted'}`}
      >
        {content}
      </Link>
    </li>
  );
}
