import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SiteContentEditor } from '@/components/admin/site-content';
import { getSessionUser } from '@/lib/session';
import { getSiteContent } from '@/lib/studio';

export const metadata = { title: 'Site content' };

/** Admin › Site content (FR-ADM-010): the home page's banners and featured courses, and landing pages for search engines. */
export default async function SiteContentPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/site-content');
  if (!user.canReview) redirect('/admin');
  const content = await getSiteContent();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Site content</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        The home page’s banners and featured courses, and landing pages for search engines. Changes show on the site as soon as they are saved.
      </p>
      {content === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the site content just now. Please try again in a moment.</p>
      ) : (
        <SiteContentEditor initial={content} />
      )}
    </section>
  );
}
