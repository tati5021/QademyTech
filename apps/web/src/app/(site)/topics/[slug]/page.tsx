import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { courseListJsonLd, landingBlocks } from '@qademy/shared';
import { CatalogCourseCard } from '@/components/catalog/catalog-course-card';
import { JsonLd } from '@/components/seo/json-ld';
import { CatalogUnavailable, getLandingPage } from '@/lib/catalog';
import { getSessionUser } from '@/lib/session';
import { canonical, shareCard } from '@/lib/site-url';
import { getLandingPreview } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';

type Params = Promise<{ slug: string }>;

/** The page, or an unpublished one for the staff who may edit it. */
const load = cache(async (slug: string) => {
  try {
    const page = await getLandingPage(slug);
    if (page) return page;
  } catch (err) {
    if (err instanceof CatalogUnavailable) return 'unavailable' as const;
    throw err;
  }
  return (await getSessionUser())?.canReview ? getLandingPreview(slug) : null;
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const page = await load((await params).slug);
  if (!page || page === 'unavailable') return { title: 'Courses', robots: { index: false } };
  const path = `/topics/${page.slug}`;
  return {
    title: page.seoTitle,
    description: page.seoDescription,
    ...canonical(path),
    ...shareCard(path, page.seoTitle, page.seoDescription),
    ...(page.published ? {} : { robots: { index: false } }),
  };
}

/** A landing page for search engines (FR-ADM-010), written by staff at Admin › Site content. */
export default async function LandingPageView({ params }: { params: Params }) {
  const t = await getT();
  const page = await load((await params).slug);
  if (page === 'unavailable') {
    return (
      <section className="mx-auto max-w-page px-4 py-12 md:px-6">
        <h1 className="font-display text-h1">{t('Courses')}</h1>
        <p className="mt-3 text-body-lg text-text-secondary">{t('We couldn’t load this page just now. Please try again in a moment.')}</p>
      </section>
    );
  }
  if (!page) notFound();

  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      {page.published && page.courses.length > 0 && <JsonLd make={(site) => courseListJsonLd(site, page.courses.map((c) => c.slug))} />}
      {!page.published && (
        <p role="status" className="mb-6 rounded-md border border-border bg-amber-100 p-3 text-body-sm text-amber-900">
          {rich(t, 'Not published: only admins and content moderators can see this page. {link}', { link: <Link href="/admin/site-content" className="font-semibold underline underline-offset-2">
            {t('Edit it in Site content')}
          </Link> })}
        </p>
      )}
      <h1 className="max-w-3xl font-display text-h1 break-words">{t(page.heading)}</h1>
      {page.body && (
        <div className="mt-4 flex max-w-3xl flex-col gap-4 text-body-lg break-words text-text-secondary">
          {landingBlocks(page.body).map((b, i) =>
            b.kind === 'heading' ? (
              <h2 key={i} className="mt-4 font-display text-h3 text-text">
                {b.text}
              </h2>
            ) : (
              <p key={i}>{b.text}</p>
            ),
          )}
        </div>
      )}
      <section aria-labelledby="topic-courses" className="mt-10">
        <h2 id="topic-courses" className="font-display text-h2">
          {t('Courses')}
        </h2>
        {page.courses.length ? (
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {page.courses.map((c) => (
              <li key={c.slug}>
                <CatalogCourseCard course={c} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-body text-text-secondary">{t('Courses on this topic are coming soon.')}</p>
        )}
        <Link href={page.category ? `/courses?category=${page.category.slug}` : '/courses'} className="mt-6 inline-block font-semibold text-primary underline underline-offset-3">
          {page.category ? t('See all {name} courses', { name: page.category.name }) : t('See all courses')}
        </Link>
      </section>
    </div>
  );
}
