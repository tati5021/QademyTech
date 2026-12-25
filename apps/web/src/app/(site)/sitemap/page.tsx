import type { Metadata } from 'next';
import Link from 'next/link';
import { categoryPath, coursePath, type SitemapData } from '@qademy/shared';
import { getSitemap } from '@/lib/catalog';
import { canonical } from '@/lib/site-url';

export const metadata: Metadata = { title: 'Sitemap', description: 'Every category, learning path and course on Qademy, on one page.', ...canonical('/sitemap') };

const link = 'rounded-sm text-body text-text hover:text-primary hover:underline';

function Group({ id, title, links }: { id: string; title: string; links: { href: string; label: string }[] }) {
  if (links.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="font-display text-h2">{title}</h2>
      <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className={link}>{l.label}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The site's pages for people (NFR-011); /sitemap.xml is the same list for search engines. */
export default async function SitemapPage() {
  let data: SitemapData | null = null;
  try {
    data = await getSitemap();
  } catch {
    // The API is down: said below.
  }
  const tops = data?.categories.filter((c) => !c.parent) ?? [];
  return (
    <div className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">Sitemap</h1>
      <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">Every category, learning path and course on Qademy.</p>
      {!data ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the list just now. Please try again in a moment.</p>
      ) : (
        <>
          {tops.length > 0 && (
            <section aria-labelledby="map-categories" className="mt-10">
              <h2 id="map-categories" className="font-display text-h2">Categories</h2>
              <ul className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {tops.map((top) => {
                  const subs = data.categories.filter((c) => c.parent === top.slug);
                  return (
                    <li key={top.slug}>
                      <Link href={categoryPath(top.slug)} className={`${link} font-semibold`}>{top.name}</Link>
                      {subs.length > 0 && (
                        <ul className="mt-2 flex flex-col gap-1 border-l border-border pl-4">
                          {subs.map((s) => (
                            <li key={s.slug}>
                              <Link href={categoryPath(s.slug, top.slug)} className={link}>{s.name}</Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <Group id="map-topics" title="Topics" links={data.topics.map((t) => ({ href: `/topics/${t.slug}`, label: t.title }))} />
          <Group id="map-paths" title="Learning paths" links={data.paths.map((p) => ({ href: `/paths/${p.slug}`, label: p.title }))} />
          <Group id="map-courses" title="Courses" links={data.courses.map((c) => ({ href: coursePath(c.slug), label: c.title }))} />
        </>
      )}
    </div>
  );
}
