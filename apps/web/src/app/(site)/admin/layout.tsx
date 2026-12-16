import { redirect } from 'next/navigation';
import { RefreshBar } from '@/components/refresh-button';
import { getSessionUser } from '@/lib/session';

/**
 * Every screen here gets a Refresh button, to load the latest courses, reviews and statuses. Staff who haven't turned
 * on two-step sign-in (FR-ACC-006) are sent to turn it on first; the API refuses them the admin screens too.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (user?.mustTurnOnTwoStep) redirect('/account?two-step=required#two-step');
  return (
    <>
      <RefreshBar />
      {children}
    </>
  );
}
