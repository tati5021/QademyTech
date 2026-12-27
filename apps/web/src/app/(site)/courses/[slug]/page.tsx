import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { affiliateLink, breadcrumbJsonLd, categoryPath, countryName, courseDescription, courseJsonLd, coursePath, COURSE_LEVEL_LABEL, type CourseDetail, type LectureOutline } from '@qademy/shared';
import { BestsellerBadge, CatalogCourseCard, RatingOrNew } from '@/components/catalog/catalog-course-card';
import { UpcomingLiveClasses } from '@/components/live/upcoming-live-classes';
import { CourseAnnouncementsList } from '@/components/catalog/course-announcements';
import { CourseReviews } from '@/components/catalog/course-reviews';
import { CourseImage } from '@/components/catalog/course-image';
import { CoursePrice } from '@/components/catalog/course-price';
import { levelBars } from '@/components/catalog/language-thumb';
import { PromoVideo } from '@/components/catalog/promo-video';
import { WishlistButton } from '@/components/catalog/wishlist';
import { CopyLink } from '@/components/affiliate/affiliate-home';
import { CheckIcon } from '@/components/icons';
import { LocalPriceNote } from '@/components/local-price';
import { CourseActions } from '@/components/learning/course-actions';
import { JsonLd } from '@/components/seo/json-ld';
import { getTimeZone } from '@/lib/session';
import { getCart, getCourseAnnouncements, getCourseLiveClasses, getCourseReviews, getCourseState, getPaymentsConfig } from '@/lib/learning';
import { getAffiliateLink } from '@/lib/studio';
import { CatalogUnavailable, formatCoursePrice, formatMonth, getCourse, getLearningPaths, languageName } from '@/lib/catalog';
import { canonical, shareCard } from '@/lib/site-url';
import { getT } from '@/lib/i18n';
import { count, dated, duration, hours } from '@/lib/counts';
import { rich } from '@/lib/rich';

type Params = Promise<{ slug: string }>;

/** Asked for once per visit, for the page and its metadata. */
const load = cache(async (slug: string): Promise<CourseDetail | 'unavailable' | null> => {
  try {
    return await getCourse(slug);
  } catch (err) {
    if (err instanceof CatalogUnavailable) return 'unavailable';
    throw err;
  }
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const course = await load((await params).slug);
  if (!course || course === 'unavailable') return { title: 'Course', robots: { index: false } };
  const description = courseDescription(course);
  const path = coursePath(course.slug);
  return { title: course.title, description, ...canonical(path), ...shareCard(path, course.title, description, course.thumbnailUrl) };
}

export default async function CoursePage({ params, searchParams }: { params: Params; searchParams: Promise<{ coupon?: string | string[] }> }) {
  const t = await getT();
  const course = await load((await params).slug);
  // A coupon code from a shared link (FR-PAY-005): only its shape is checked here; the API checks the rest.
  const sharedCoupon = (await searchParams).coupon;
  const coupon = typeof sharedCoupon === 'string' && /^[A-Za-z0-9-]{1,20}$/.test(sharedCoupon) ? sharedCoupon.toUpperCase() : '';
  if (course === null) notFound();
  if (course === 'unavailable') {
    return (
      <section className="mx-auto max-w-page px-4 py-12 md:px-6">
        <h1 className="font-display text-h1">{t('Course')}</h1>
        <p className="mt-3 text-body-lg text-text-secondary">{t('We couldn’t load this course just now. Please try again in a moment.')}</p>
      </section>
    );
  }

  const [state, payments, reviews, cart, paths] = await Promise.all([getCourseState(course.slug), getPaymentsConfig(), getCourseReviews(course.slug), getCart(), getLearningPaths(course.slug).catch(() => [])]);
  // FR-COM-003: the instructor's announcements, for learners enrolled in the course.
  const announcements = state?.enrolled ? await getCourseAnnouncements(course.slug) : null;
  // FR-ADV-004: live classes for learners of the course, its webinars for everyone.
  const live = await getCourseLiveClasses(course.slug);
  const liveClasses = typeof live === 'object' ? live : null;
  // FR-PAY-011: an affiliate copies their link to the course here.
  const share = state?.signedIn && !state.free ? await getAffiliateLink() : null;
  const previews = new Set(state?.enrolled ? [] : (state?.previewPageIds ?? []));
  const { stats } = course;
  const updated = dated(t, formatMonth(course.updatedAt));
  const sub = course.categoryPath.at(-1);
  const image = <CourseImage first sizes="(min-width: 1024px) 400px, 100vw" thumbnailUrl={course.thumbnailUrl} subcategory={sub?.slug} level={levelBars[course.level]} />;

  return (
    <>
      <JsonLd make={(site) => courseJsonLd(site, course)} />
      <JsonLd
        make={(site) =>
          breadcrumbJsonLd(site, [
            { name: 'Courses', path: '/courses' },
            ...course.categoryPath.map((c, i) => ({ name: c.name, path: categoryPath(c.slug, i === 0 ? null : course.categoryPath[0].slug) })),
            { name: course.title, path: coursePath(course.slug) },
          ])
        }
      />
      {/* Header band */}
      <section className="bg-bg-inverse text-text-inverse">
        <div className="mx-auto grid max-w-page gap-8 px-4 py-8 md:px-6 md:py-10 lg:grid-cols-[1fr_340px]">
          <div className="lg:min-h-48">
            <nav aria-label={t('Breadcrumb')} className="text-body-sm text-teal-200">
              <ol className="flex flex-wrap items-center gap-1">
                <li>
                  <Link href="/courses" className="hover:underline">{t('Courses')}</Link>
                </li>
                {course.categoryPath.map((c, i) => (
                  <li key={c.slug} className="before:mr-1 before:content-['/']">
                    <Link
                      href={i === 0 ? `/courses?category=${c.slug}` : `/courses?category=${course.categoryPath[0].slug}&sub=${c.slug}`}
                      className="hover:underline"
                    >
                      {t(c.name)}
                    </Link>
                  </li>
                ))}
              </ol>
            </nav>
            <h1 className="mt-3 font-display text-h1 md:text-display">{course.title}</h1>
            {course.subtitle && <p className="mt-3 max-w-3xl text-body-lg text-gray-200">{course.subtitle}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-body-sm">
              {course.bestseller && <BestsellerBadge />}
              <span className="rounded-sm bg-white/10 px-2 py-0.5 font-semibold">{t(COURSE_LEVEL_LABEL[course.level])}</span>
              <a href="#reviews" className="rounded-sm hover:underline">
                <RatingOrNew ratingAvg={course.ratingAvg} ratingCount={course.ratingCount} inverse />
              </a>
              {course.enrollmentCount > 0 && <span>{count(t, course.enrollmentCount, '{n} learner', '{n} learners')}</span>}
            </div>
            <p className="mt-3 text-body-sm text-gray-200">
              {rich(t, 'Created by {link}', { link: <a href="#instructor" className="font-semibold text-teal-200 underline underline-offset-3">{course.instructorProfile.name}</a> })}
            </p>
            <p className="mt-1 text-body-sm text-gray-300">
              {updated && <>{t('Last updated {updated} ·', { updated })}{' '}</>}
              {t(languageName(course.language))}
            </p>
            {!!stats?.subtitles?.length && (
              <p className="mt-1 text-body-sm text-gray-300">
                {t('Subtitles:')}{' '}{stats.subtitles.map((s) => `${t(languageName(s.lang))}${s.videos < (stats.videos ?? 0) ? ` (${s.videos} of ${stats.videos} videos)` : ''}`).join(', ')}
              </p>
            )}
          </div>

        </div>
      </section>

      <div className="mx-auto grid max-w-page gap-10 px-4 py-10 md:px-6 lg:grid-cols-[1fr_340px]">
        {/* Purchase card: first on small screens; on large ones it sits in the right column, overlapping the band. */}
        <aside className="self-start overflow-hidden rounded-lg border border-border bg-bg text-text shadow-lg lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:-mt-56">
          <div className="aspect-video">
            {course.promoVideoUrl ? (
              <PromoVideo slug={course.slug} url={course.promoVideoUrl} captions={course.promoCaptions ?? []} title={course.title}>
                {image}
              </PromoVideo>
            ) : (
              image
            )}
          </div>
          <div className="p-5">
            <CoursePrice priceMinor={course.priceMinor} currency={course.currency} sale={course.sale} size="page" />
            {!state?.enrolled && course.priceCountry && <p className="mt-1 text-caption text-text-secondary">{t('The price for learners in {priceCountry}', { priceCountry: countryName(course.priceCountry) })}</p>}
            {!state?.enrolled && <LocalPriceNote priceMinor={course.sale?.priceMinor ?? course.priceMinor} className="mt-1" />}
            <div className="mt-4">
              <CourseActions slug={course.slug} state={state} priceLabel={formatCoursePrice(course.sale?.priceMinor ?? course.priceMinor, course.currency)} gateway={payments?.gateway ?? null} inCart={!!cart?.items.some((i) => i.slug === course.slug)} coupon={coupon} />
            </div>
            {!state?.enrolled && (
              <div className="mt-2">
                <WishlistButton slug={course.slug} title={course.title} />
              </div>
            )}
            {share?.code && (
              <div className="mt-3 flex flex-col gap-1 text-center">
                <CopyLink url={affiliateLink(share.site, share.code, `/courses/${course.slug}`)} label={t('Copy your affiliate link')} className="text-body-sm font-semibold text-primary underline underline-offset-2" />
              </div>
            )}
            {stats && (
              <>
                <h2 className="mt-5 text-label">{t('This course includes')}</h2>
                <ul className="mt-2 flex flex-col gap-1.5 text-body-sm">
                  <Include>{t('About {minutes} of study', { minutes: hours(t, stats.minutes) })}</Include>
                  <Include>{count(t, stats.modules, '{n} module', '{n} modules')}, {count(t, stats.pages, '{n} lesson page', '{n} lesson pages')}</Include>
                  <Include>{t('{codePages} you can edit and run', { codePages: count(t, stats.codePages, '{n} code example', '{n} code examples') })}</Include>
                  {stats.labs > 0 && <Include>{t('{labs} with hints and solutions', { labs: count(t, stats.labs, '{n} hands-on lab', '{n} hands-on labs') })}</Include>}
                  <Include>{t('{quizzes} quizzes and tests ({questions})', { quizzes: stats.quizzes, questions: count(t, stats.questions, '{n} question', '{n} questions') })}</Include>
                  {!!stats.assignments && <Include>{t('{assignments} with feedback', { assignments: count(t, stats.assignments, '{n} graded assignment', '{n} graded assignments') })}</Include>}
                  <Include>{t('Runs in your browser, nothing to install')}</Include>
                </ul>
              </>
            )}
          </div>
        </aside>
        <div className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-start-1">
          {course.outcomes.length > 0 && (
            <section aria-labelledby="learn" className="rounded-lg border border-border p-6">
              <h2 id="learn" className="font-display text-h3">{t('What you’ll learn')}</h2>
              <ul className="mt-4 grid gap-x-6 gap-y-3 md:grid-cols-2">
                {course.outcomes.map((o) => {
                  const [module, ...rest] = o.split(': ');
                  return (
                    <li key={o} className="flex gap-3 text-body-sm">
                      <CheckIcon className="mt-0.5 shrink-0 text-primary" />
                      <span>
                        {rest.length ? (
                          <>
                            <b className="font-semibold">{module}.</b> {rest.join(': ')}
                          </>
                        ) : (
                          o
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <Syllabus course={course} previews={previews} />

          {course.requirements.length > 0 && (
            <section aria-labelledby="requirements">
              <h2 id="requirements" className="font-display text-h3">{t('Requirements')}</h2>
              {course.prerequisites.length > 0 && (
                <p className="mt-3 text-body-sm">
                  {t('Take first:')}{' '}
                  {course.prerequisites.map((p, i) => (
                    <span key={p.slug}>
                      {i > 0 && ', '}
                      <Link href={`/courses/${p.slug}`} className="font-semibold text-primary underline underline-offset-3">{p.title}</Link>
                    </span>
                  ))}
                </p>
              )}
              <ul className="mt-3 list-disc space-y-2 pl-5 text-body">
                {course.requirements.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </section>
          )}

          {course.description && (
            <section aria-labelledby="description">
              <h2 id="description" className="font-display text-h3">{t('Description')}</h2>
              <div className="mt-3 flex max-w-3xl flex-col gap-3 text-body">
                {course.description.split('\n\n').map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </section>
          )}

          {paths.length > 0 && (
            <section aria-labelledby="paths">
              <h2 id="paths" className="font-display text-h3">{t('Part of a learning path')}</h2>
              <p className="mt-2 text-body-sm text-text-secondary">{t('Complete every course of the path to earn one more certificate, for all of it.')}</p>
              <ul className="mt-3 flex flex-col gap-2">
                {paths.map((p) => (
                  <li key={p.slug} className="text-body">
                    <Link href={`/paths/${p.slug}`} className="font-semibold text-primary underline underline-offset-3">{p.title}</Link>{' '}
                    <span className="text-body-sm text-text-secondary">{count(t, p.courses, '{n} course', '{n} courses')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section id="instructor" aria-labelledby="instructor-h" className="scroll-mt-4">
            <h2 id="instructor-h" className="font-display text-h3">{t('Instructor')}</h2>
            <div className="mt-3 flex gap-4">
              {course.instructorProfile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a small square photo already sized by the API
                <img src={course.instructorProfile.avatarUrl} alt="" width={64} height={64} className="size-16 shrink-0 rounded-full object-cover" />
              ) : (
                <span aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-full bg-primary font-display text-h3 text-on-primary">
                  {course.instructorProfile.name.charAt(0)}
                </span>
              )}
              <div>
                <p className="font-display text-h4 text-primary">{course.instructorProfile.name}</p>
                {course.instructorProfile.headline && <p className="text-body-sm text-text-secondary">{course.instructorProfile.headline}</p>}
                {course.instructorProfile.bio && <p className="mt-2 max-w-3xl whitespace-pre-line text-body">{course.instructorProfile.bio}</p>}
              </div>
            </div>
          </section>

          {liveClasses && <UpcomingLiveClasses classes={liveClasses.classes.filter((c) => c.state === 'UPCOMING' || c.state === 'OPEN').slice(0, 4)} timeZone={await getTimeZone()} all={liveClasses.classes.length ? `/courses/${course.slug}/live` : undefined} className="mb-10" />}
          {announcements && <CourseAnnouncementsList slug={course.slug} initial={announcements} />}
          {reviews && <CourseReviews slug={course.slug} initial={reviews} />}
        </div>
      </div>

      {course.related.length > 0 && sub && (
        <section aria-labelledby="related" className="border-t border-border bg-bg-subtle">
          <div className="mx-auto max-w-page px-4 py-10 md:px-6">
            <h2 id="related" className="font-display text-h3">{t('More {name} courses', { name: t(sub.name) })}</h2>
            <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {course.related.slice(0, 4).map((c) => (
                <li key={c.slug}>
                  <CatalogCourseCard course={c} />
                </li>
              ))}
            </ul>
            {course.related.length > 4 && (
              <Link href={`/courses?category=${course.categoryPath[0].slug}&sub=${sub.slug}`} className="mt-5 inline-block font-semibold text-primary underline underline-offset-3">
                {t('See all {n} {name} courses', { n: course.related.length + 1, name: t(sub.name) })}
              </Link>
            )}
          </div>
        </section>
      )}
    </>
  );
}

function Include({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      <CheckIcon className="mt-0.5 shrink-0 text-primary" size={16} />
      <span>{children}</span>
    </li>
  );
}

const TYPE_LABEL: Record<LectureOutline['type'], string> = { ARTICLE: 'Lesson', ASSIGNMENT: 'Lab', QUIZ: 'Quiz', VIDEO: 'Video' };
const TYPE_STYLE: Record<LectureOutline['type'], string> = {
  ARTICLE: 'bg-bg-muted text-text',
  ASSIGNMENT: 'bg-teal-50 text-teal-800',
  QUIZ: 'bg-amber-50 text-amber-900',
  VIDEO: 'bg-info-50 text-info-600',
};

/** Course content: one collapsible block per module, its pages grouped under the package's own headings. */
async function Syllabus({ course, previews }: { course: CourseDetail; previews: Set<string> }) {
  const t = await getT();
  const pages = course.sections.reduce((n, s) => n + s.lectures.length, 0);
  const seconds = course.sections.reduce((n, s) => n + s.durationSeconds, 0);
  return (
    <section aria-labelledby="content">
      <h2 id="content" className="font-display text-h3">{t('Course content')}</h2>
      <p className="mt-2 text-body-sm text-text-secondary">
        {t('{sections} · {pages} · {seconds} estimated', { sections: count(t, course.sections.length, '{n} section', '{n} sections'), pages: count(t, pages, '{n} page', '{n} pages'), seconds: duration(t, seconds) })}
      </p>
      <div className="mt-4 overflow-hidden rounded-lg border border-border">
        {course.sections.map((section, i) => {
          const groups: { topic: string | null; lectures: LectureOutline[] }[] = [];
          for (const l of section.lectures) {
            const last = groups.at(-1);
            if (last && last.topic === l.topic) last.lectures.push(l);
            else groups.push({ topic: l.topic, lectures: [l] });
          }
          return (
            <details key={section.title} open={i === 0} className="group border-b border-border last:border-b-0">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 bg-bg-subtle px-5 py-4 hover:bg-bg-muted [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-3">
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180">
                    <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="font-semibold">{section.title}</span>
                </span>
                <span className="shrink-0 text-caption text-text-secondary">
                  {count(t, section.lectures.length, '{n} page', '{n} pages')} · {duration(t, section.durationSeconds)}
                </span>
              </summary>
              <div className="px-5 py-3">
                {groups.map((g, gi) => (
                  <div key={`${g.topic}-${gi}`} className="py-2">
                    {g.topic && groups.length > 1 && <h3 className="text-label text-text-secondary">{g.topic}</h3>}
                    <ul className="mt-1">
                      {g.lectures.map((l, li) => (
                        <li key={li} className="flex items-center justify-between gap-4 py-1.5 text-body-sm">
                          <span className="flex min-w-0 items-center gap-3">
                            <span className={`w-12 shrink-0 rounded-sm px-1.5 py-0.5 text-center text-caption ${TYPE_STYLE[l.type]}`}>{t(TYPE_LABEL[l.type])}</span>
                            {previews.has(l.pageId) ? (
                              <Link href={`/learn/${course.slug}?page=${encodeURIComponent(l.pageId)}`} className="min-w-0 text-primary underline underline-offset-3">
                                {l.title}
                              </Link>
                            ) : (
                              <span className="min-w-0">{l.title}</span>
                            )}
                            {previews.has(l.pageId) && <span className="shrink-0 rounded-sm bg-teal-50 px-1.5 py-0.5 text-caption font-semibold text-teal-800">{t('Preview')}</span>}
                          </span>
                          <span className="shrink-0 text-caption text-text-secondary">{duration(t, l.durationSeconds)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}
