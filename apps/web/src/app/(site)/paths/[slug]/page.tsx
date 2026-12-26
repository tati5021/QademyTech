import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { COURSE_LEVEL_LABEL, courseListJsonLd, landingBlocks, type LearningPathCourse } from '@qademy/shared';
import { CourseImage } from '@/components/catalog/course-image';
import { CoursePrice } from '@/components/catalog/course-price';
import { levelBars } from '@/components/catalog/language-thumb';
import { CheckIcon } from '@/components/icons';
import { JsonLd } from '@/components/seo/json-ld';
import { CatalogUnavailable, formatHours, getLearningPath, plural } from '@/lib/catalog';
import { getSessionUser } from '@/lib/session';
import { canonical, shareCard } from '@/lib/site-url';
import { getLearningPathPreview } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { count, hours } from '@/lib/counts';
import { rich } from '@/lib/rich';

type Params = Promise<{ slug: string }>;

/** The path, or an unpublished one for the staff who may edit it. */
const load = cache(async (slug: string) => {
  try {
    const path = await getLearningPath(slug);
    if (path) return path;
  } catch (err) {
    if (err instanceof CatalogUnavailable) return 'unavailable' as const;
    throw err;
  }
  return (await getSessionUser())?.canReview ? getLearningPathPreview(slug) : null;
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const path = await load((await params).slug);
  if (!path || path === 'unavailable') return { title: 'Learning path', robots: { index: false } };
  return { title: path.title, description: path.summary, ...canonical(`/paths/${path.slug}`), ...shareCard(`/paths/${path.slug}`, path.title, path.summary), ...(path.published ? {} : { robots: { index: false } }) };
}

/** A learning path (FR-CRT-004): its courses in order, how far the signed-in person is, and the certificate it earns. */
export default async function LearningPathPage({ params }: { params: Params }) {
  const t = await getT();
  const path = await load((await params).slug);
  if (path === 'unavailable') {
    return (
      <section className="mx-auto max-w-page px-4 py-12 md:px-6">
        <h1 className="font-display text-h1">{t('Learning path')}</h1>
        <p className="mt-3 text-body-lg text-text-secondary">{t('We couldn’t load this path just now. Please try again in a moment.')}</p>
      </section>
    );
  }
  if (!path) notFound();
  const total = path.courses.length;
  const missing = path.courses.some((c) => !c.card && !c.completed);

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      {path.published && <JsonLd make={(site) => courseListJsonLd(site, path.courses.flatMap((c) => (c.card ? [c.card.slug] : [])))} />}
      {!path.published && (
        <p role="status" className="mb-6 rounded-md border border-border bg-amber-100 p-3 text-body-sm text-amber-900">
          {rich(t, 'Not published: only admins and content moderators can see this path. {link}', { link: <Link href="/admin/learning-paths" className="font-semibold underline underline-offset-2">
            {t('Edit it in Learning paths')}
          </Link> })}
        </p>
      )}
      <Link href="/paths" className="text-body-sm text-text-secondary hover:text-primary">
        {t('← Learning paths')}
      </Link>
      <h1 className="mt-2 max-w-3xl font-display text-h1 break-words">{path.title}</h1>
      <p className="mt-3 max-w-3xl text-body-lg break-words text-text-secondary">{path.summary}</p>
      <p className="mt-3 text-body-sm">
        {count(t, total, '{n} course', '{n} courses')}
        {path.minutes > 0 && t(' · about {minutes} of study', { minutes: hours(t, path.minutes) })}{' '}{t('· one certificate for the whole path')}
      </p>

      <section aria-labelledby="path-certificate" className="mt-6 max-w-3xl rounded-lg border border-border p-5">
        <h2 id="path-certificate" className="font-display text-h4">
          {path.certificateCode ? t('You’ve earned this path’s certificate') : t('The path’s certificate')}
        </h2>
        {path.certificateCode ? (
          <Link href={`/certificates/${path.certificateCode}`} className="mt-3 inline-flex h-11 items-center rounded-md bg-primary px-5 text-button text-on-primary hover:bg-primary-hover">
            {t('View certificate')}
          </Link>
        ) : (
          <>
            <p className="mt-1 text-body-sm text-text-secondary">
              {t('Complete every course, in any order, and you get one combined certificate by email, as well as each course’s own. Courses you have already completed count.')}
            </p>
            {path.completed > 0 && (
              <div className="mt-3">
                <div role="progressbar" aria-label={t('Courses completed')} aria-valuemin={0} aria-valuemax={total} aria-valuenow={path.completed} aria-valuetext={`${path.completed} of ${total}`} className="h-2 overflow-hidden rounded-full bg-bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(100 * path.completed) / total}%` }} />
                </div>
                <p className="mt-1 text-caption text-text-secondary">
                  {t('{completed} of {total} courses completed', { completed: path.completed, total })}
                </p>
              </div>
            )}
            {missing && <p className="mt-3 text-body-sm font-semibold">{t('One or more of its courses aren’t available just now, so the path can’t be finished until they are back or replaced.')}</p>}
          </>
        )}
      </section>

      {path.body && (
        <div className="mt-8 flex max-w-3xl flex-col gap-4 text-body break-words">
          {landingBlocks(path.body).map((b, i) =>
            b.kind === 'heading' ? (
              <h2 key={i} className="mt-2 font-display text-h3">
                {b.text}
              </h2>
            ) : (
              <p key={i}>{b.text}</p>
            ),
          )}
        </div>
      )}

      <section aria-labelledby="path-courses" className="mt-10">
        <h2 id="path-courses" className="font-display text-h2">
          {t('Courses')}
        </h2>
        <ol className="mt-5 flex max-w-3xl flex-col gap-4">
          {path.courses.map((c, i) => (
            <li key={c.slug}>
              <PathCourse course={c} n={i + 1} />
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

async function PathCourse({ course, n }: { course: LearningPathCourse; n: number }) {
  const t = await getT();
  const { card } = course;
  const enrolled = course.progressPct !== null;
  return (
    <article className="flex flex-wrap gap-4 rounded-lg border border-border p-4">
      <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-full font-semibold ${course.completed ? 'bg-primary text-on-primary' : 'border border-border-strong'}`}>
        {course.completed ? <CheckIcon size={18} /> : n}
      </span>
      {card && (
        <div className="hidden aspect-video w-36 shrink-0 self-start overflow-hidden rounded-md sm:block">
          <CourseImage sizes="144px" thumbnailUrl={card.thumbnailUrl} subcategory={card.category?.slug} level={levelBars[card.level]} />
        </div>
      )}
      <div className="min-w-0 flex-1 basis-48">
        <h3 className="font-display text-card-title break-words">
          {card ? (
            <Link href={`/courses/${course.slug}`} className="hover:underline hover:underline-offset-3">
              {course.title}
            </Link>
          ) : (
            course.title
          )}
        </h3>
        {card ? (
          <p className="mt-1 text-caption text-text-secondary">
            {card.instructor} · {t(COURSE_LEVEL_LABEL[card.level])}
            {!!card.stats?.minutes && ` · ${formatHours(card.stats.minutes)}`}
          </p>
        ) : (
          <p className="mt-1 text-caption text-text-secondary">{t('Not in the catalog just now.')}</p>
        )}
        {course.completed ? (
          <p className="mt-2 text-body-sm font-semibold text-success-600">{t('Completed')}</p>
        ) : enrolled ? (
          <p className="mt-2 text-body-sm">
            {course.progressPct}{rich(t, '% complete · {link}', { link: <Link href={`/learn/${course.slug}`} className="font-semibold text-primary underline underline-offset-2">
              {rich(t, 'Continue{span}', { span: <span className="sr-only"> {course.title}</span> })}
            </Link> })}
          </p>
        ) : (
          card && (
            <div className="mt-2">
              <CoursePrice priceMinor={card.priceMinor} currency={card.currency} sale={card.sale} />
            </div>
          )
        )}
      </div>
    </article>
  );
}
