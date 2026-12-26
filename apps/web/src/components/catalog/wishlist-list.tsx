'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { WishlistCourse } from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { CatalogCourseCard } from './catalog-course-card';
import { useWishlist, WISHLIST_EVENT } from './wishlist';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

const button =
  'inline-flex h-11 items-center justify-center rounded-md px-4 text-button disabled:cursor-wait disabled:opacity-60';
const errorText = (err: unknown) => (err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong. Please try again.');

/** The courses on the wishlist (FR-DSC-006), each with Add to cart (or Enrol, if free) and Remove. */
export function WishlistList({ initial }: { initial: WishlistCourse[] }) {
  const t = useT();
  const router = useRouter();
  const { toggle } = useWishlist();
  const [courses, setCourses] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ slug: string; message: string } | null>(null);
  const [done, setDone] = useState<{ slug: string; title: string } | null>(null);

  // A heart taken off elsewhere on the page (on a card here) takes the course off this list too.
  useEffect(() => {
    const follow = (e: Event) => {
      const slugs = new Set((e as CustomEvent<string[]>).detail);
      setCourses((list) => list.filter((c) => slugs.has(c.slug)));
    };
    window.addEventListener(WISHLIST_EVENT, follow);
    return () => window.removeEventListener(WISHLIST_EVENT, follow);
  }, []);

  const act = async (c: WishlistCourse, what: 'cart' | 'enrol' | 'remove') => {
    setBusy(c.slug);
    setError(null);
    setDone(null);
    try {
      if (what === 'remove') {
        const message = await toggle(c.slug, c.title);
        if (message) setError({ slug: c.slug, message });
      } else if (what === 'cart') {
        await apiSend('POST', '/cart', { slug: c.slug });
        setCourses((list) => list.map((x) => (x.slug === c.slug ? { ...x, inCart: true } : x)));
        router.refresh(); // the cart's count in the header
      } else {
        await apiSend('POST', '/learning/enrollments', { slug: c.slug });
        setCourses((list) => list.filter((x) => x.slug !== c.slug));
        setDone({ slug: c.slug, title: c.title });
        router.refresh();
      }
    } catch (err) {
      setError({ slug: c.slug, message: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div role="status" className="mt-4">
        {done && (
          <p className="rounded-md border border-success-600/40 bg-bg-subtle p-3 text-body-sm">
            {rich(t, 'You’re enrolled in {title}. {link}', { title: done.title, link: <Link href={`/courses/${done.slug}`} className="font-semibold text-primary underline underline-offset-2">
              {t('Start learning')}
            </Link> })}
          </p>
        )}
      </div>
      {courses.length === 0 ? (
        <p className="mt-6 text-body text-text-secondary">
          {t('Your wishlist is empty. Press the heart on a course to save it here.')}
        </p>
      ) : (
        <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4" aria-label={t('Courses on your wishlist')}>
          {courses.map((c) => (
            <li key={c.slug} className="flex flex-col gap-2">
              <div className="flex-1">
                <CatalogCourseCard course={c} heading="h2" />
              </div>
              <div className="flex flex-wrap gap-2">
                {c.priceMinor === 0 ? (
                  <button type="button" className={`${button} bg-primary text-on-primary hover:bg-primary-hover`} disabled={busy === c.slug} onClick={() => act(c, 'enrol')} aria-label={t('Enrol for free in {title}', { title: c.title })}>
                    {t('Enrol for free')}
                  </button>
                ) : c.inCart ? (
                  <Link href="/cart" className={`${button} border border-border-strong text-text hover:bg-bg-subtle`}>
                    {t('In your cart')}
                  </Link>
                ) : (
                  <button type="button" className={`${button} bg-primary text-on-primary hover:bg-primary-hover`} disabled={busy === c.slug} onClick={() => act(c, 'cart')} aria-label={t('Add to cart: {title}', { title: c.title })}>
                    {t('Add to cart')}
                  </button>
                )}
                <button type="button" className={`${button} text-primary hover:bg-bg-subtle`} disabled={busy === c.slug} onClick={() => act(c, 'remove')} aria-label={t('Remove {title} from your wishlist', { title: c.title })}>
                  {t('Remove')}
                </button>
              </div>
              {error?.slug === c.slug && (
                <p role="alert" className="text-body-sm text-danger-600">
                  {t(error.message)}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
