import Link from 'next/link';
import { siteJsonLd, type CourseSummary, type HomeSections } from '@qademy/shared';
import { aiBand, certifications, essentialSkills, fallbackBanners, partners, popularSkills } from '@/content/home';
import { ArrowRightIcon, AwardIcon, CheckIcon } from '@/components/icons';
import { CourseCarousel } from '@/components/home/course-carousel';
import { CourseThumb, HeroArtwork } from '@/components/home/course-thumb';
import { HeroCarousel } from '@/components/home/hero-carousel';
import { RecommendedCourses } from '@/components/home/recommended-courses';
import { SkillTabs } from '@/components/home/skill-tabs';
import { JsonLd } from '@/components/seo/json-ld';
import { getHome } from '@/lib/catalog';
import { getT } from '@/lib/i18n';
import { getRecommendations } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';
import { canonical } from '@/lib/site-url';

export const metadata = canonical('/');

const container = 'mx-auto max-w-page px-4 md:px-6';
const primaryButton =
  'inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-button text-on-primary transition-colors hover:bg-primary-hover';
const secondaryButton =
  'inline-flex h-11 items-center gap-2 rounded-md border border-text bg-bg px-5 text-button text-text transition-colors hover:bg-bg-muted';

const EMPTY: HomeSections = { banners: [], featured: [], trending: [], bestsellers: [], newest: [], categories: [] };

/** A row of real courses (FR-DSC-007), left out when it has none. */
function CourseRow({ id, title, courses, more }: { id: string; title: string; courses: CourseSummary[]; more: { href: string; label: string } }) {
  if (courses.length === 0) return null;
  return (
    <section className={`${container} pb-12 md:pb-16`} aria-labelledby={id}>
      <div className="mb-6 flex items-end justify-between gap-4">
        <h2 id={id} className="font-display text-h2">
          {title}
        </h2>
        <Link href={more.href} className="hidden items-center gap-1 text-label text-primary hover:text-primary-hover sm:inline-flex">
          {more.label} <ArrowRightIcon size={16} />
        </Link>
      </div>
      <CourseCarousel courses={courses} label={title} />
    </section>
  );
}

export default async function HomePage() {
  // Without the API the page still shows, without its course rows.
  const [t, found, recommended] = await Promise.all([getT(), getHome().catch(() => null), getSessionUser().then((user) => (user ? getRecommendations() : null))]);
  const home = found ?? EMPTY;
  return (
    <>
      <JsonLd make={siteJsonLd} />
      <HeroCarousel banners={home.banners.length ? home.banners : fallbackBanners} />

      {/* Learn essential career and life skills */}
      <section className={`${container} py-12 md:py-16`}>
        <div className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-center">
          <div>
            <h2 className="font-display text-h2">{t(essentialSkills.title)}</h2>
            <p className="mt-3 text-body text-text-secondary">{t(essentialSkills.body)}</p>
          </div>
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-6">
            {essentialSkills.categories.map((cat) => (
              <li key={cat.title}>
                <Link href={cat.href} className="group block overflow-hidden rounded-lg border border-border">
                  <div className="aspect-[4/3] transition-transform duration-200 group-hover:scale-[1.03]">
                    <CourseThumb art={cat.art} />
                  </div>
                  <span className="flex items-center justify-between gap-2 bg-bg px-4 py-3 font-display text-h4">
                    <span className="min-w-0 break-words hyphens-auto">{t(cat.title)}</span>
                    <ArrowRightIcon size={18} className="shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <RecommendedCourses data={recommended} className={`${container} pb-12 md:pb-16`} />
      <CourseRow id="featured-heading" title={t('Featured courses')} courses={home.featured} more={{ href: '/courses', label: t('See all courses') }} />
      <CourseRow id="trending-heading" title={t('Trending courses')} courses={home.trending} more={{ href: '/courses', label: t('See all courses') }} />
      <CourseRow id="bestsellers-heading" title={t('Bestsellers')} courses={home.bestsellers} more={{ href: '/courses?sort=rating', label: t('See top-rated courses') }} />
      <CourseRow id="new-heading" title={t('New courses')} courses={home.newest} more={{ href: '/courses?sort=newest', label: t('See the newest courses') }} />

      {/* Teach on Qademy banner */}
      <section className="bg-bg-subtle py-12 md:py-16">
        <div className={`${container} grid items-center gap-8 md:grid-cols-2 md:gap-12`}>
          <div className="aspect-[14/9] overflow-hidden rounded-lg">
            <HeroArtwork art="teach" />
          </div>
          <div>
            <p className="text-overline text-primary uppercase">{t('For instructors')}</p>
            <h2 className="mt-2 font-display text-h2 md:text-h1">{t('Share what you know with learners everywhere')}</h2>
            <p className="mt-3 text-body-lg text-text-secondary">
              {t('Plan, record and publish your course with Qademy’s course builder, then earn every time a learner enrols.')}
            </p>
            <ul className="mt-5 flex flex-col gap-2">
              {['Step-by-step course builder', 'Video hosting and transcoding included', 'Payouts and sales reports'].map((item) => (
                <li key={item} className="flex items-center gap-2 text-body">
                  <CheckIcon size={18} className="shrink-0 text-success-600" /> {t(item)}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/instructor" className={primaryButton}>
                {t('Start teaching today')}
              </Link>
              <Link href="/instructor" className={secondaryButton}>
                {t('Learn more')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Skills to transform your career and life: the biggest categories, with their courses */}
      {home.categories.length > 0 && (
      <section className={`${container} py-12 md:py-16`} aria-labelledby="skills-heading">
        <h2 id="skills-heading" className="font-display text-h2">
          {t('Skills to transform your career and life')}
        </h2>
        <p className="mt-2 mb-6 text-body-lg text-text-secondary">
          {t('From the skills employers want most to topics you’re simply curious about.')}
        </p>
        <SkillTabs categories={home.categories} />
      </section>
      )}

      {/* Trusted-by strip (SAMPLE partner placeholders) */}
      <section className="border-y border-border bg-bg-subtle py-10" aria-labelledby="trusted-heading">
        <div className={container}>
          <h2 id="trusted-heading" className="text-center text-body-lg text-text-secondary">
            {t('Trusted by teams and learners who want to keep growing')}
          </h2>
          <ul className="mt-6 flex flex-wrap justify-center gap-4 md:gap-8">
            {partners.map((p) => (
              <li
                key={p}
                className="grid h-12 w-32 place-items-center rounded-md border border-dashed border-border-strong text-body-sm text-text-secondary"
              >
                {p}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Get certified and get ahead */}
      <section className="bg-gray-900 py-12 text-white md:py-16" aria-labelledby="cert-heading">
        <div className={`${container} grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-center`}>
          <div>
            <AwardIcon size={36} className="text-amber-400" />
            <h2 id="cert-heading" className="mt-4 font-display text-h2">
              {t(certifications.title)}
            </h2>
            <p className="mt-3 text-body-lg text-gray-300">{t(certifications.body)}</p>
            <Link
              href="/courses"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-md bg-white px-5 text-button text-gray-900 transition-colors hover:bg-gray-200"
            >
              {t('Explore certifications')} <ArrowRightIcon size={18} />
            </Link>
          </div>
          <ul className="grid gap-6 sm:grid-cols-3">
            {certifications.tracks.map((track) => (
              <li key={track.title}>
                <Link href="/courses" className="group block overflow-hidden rounded-lg bg-bg text-text dark:bg-bg-muted">
                  <div className="aspect-video">
                    <CourseThumb art={track.art} />
                  </div>
                  <div className="p-4">
                    <h3 className="font-display text-h4 group-hover:underline">{t(track.title)}</h3>
                    <p className="mt-1 text-body-sm text-text-secondary">{t(track.detail)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Popular skills */}
      <section className={`${container} py-12 md:py-16`} aria-labelledby="popular-heading">
        <h2 id="popular-heading" className="font-display text-h2">
          {t('Popular skills')}
        </h2>
        <div className="mt-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {popularSkills.map((group) => (
            <div key={group.title}>
              <h3 className="text-label text-text-secondary">{t(group.title)}</h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {group.links.map((l) => (
                  <li key={l.label}>
                    <Link
                      href={l.href}
                      className="inline-flex h-9 items-center rounded-full border border-border px-4 text-body-sm font-semibold transition-colors hover:border-primary hover:bg-primary-subtle hover:text-primary"
                    >
                      {t(l.label)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* AI skills band */}
      <section className={`${container} pb-16 md:pb-24`} aria-labelledby="ai-heading">
        <div className="rounded-xl bg-teal-50 p-6 md:p-12">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-xl">
              <h2 id="ai-heading" className="font-display text-h2">
                {t(aiBand.title)}
              </h2>
              <p className="mt-2 text-body-lg text-text-secondary">{t(aiBand.body)}</p>
            </div>
            <Link href={aiBand.cta.href} className={primaryButton}>
              {t(aiBand.cta.label)} <ArrowRightIcon size={18} />
            </Link>
          </div>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {aiBand.paths.map((p) => (
              <li key={p.step} className="rounded-lg bg-bg p-6 shadow-sm">
                <span className="font-display text-h3 text-primary">{p.step}</span>
                <h3 className="mt-2 font-display text-h4">{t(p.title)}</h3>
                <p className="mt-1 text-body-sm text-text-secondary">{t(p.detail)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
