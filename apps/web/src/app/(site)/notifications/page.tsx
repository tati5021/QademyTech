import Link from 'next/link';
import { redirect } from 'next/navigation';
import { NotificationsList } from '@/components/account/notifications-list';
import { getNotifications } from '@/lib/learning';
import { getSessionUser } from '@/lib/session';

export const metadata = { title: 'Notifications' };

/** Notifications (FR-NOT-003): everything Qademy told the signed-in person on the site, newest first. */
export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ show?: string | string[] }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/notifications');
  const unreadOnly = (await searchParams).show === 'unread';
  const data = await getNotifications(unreadOnly);

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">Notifications</h1>
      <p className="mt-2 text-body text-text-secondary">
        Answers to your questions, grades, announcements from your courses and more. Choose what you get, here and by email, in{' '}
        <Link href="/account#notifications" className="text-primary underline hover:text-primary-hover">
          Account › Notifications
        </Link>
        .
      </p>
      {data === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load your notifications just now. Please try again in a moment.</p>
      ) : (
        <NotificationsList key={unreadOnly ? 'unread' : 'all'} initial={data} unreadOnly={unreadOnly} />
      )}
    </section>
  );
}
