import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/session';
import { getModerationQueue, getReviewQueue, getVerifications } from '@/lib/studio';

export const metadata = { title: 'Admin' };

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin');
  if (!user.canReview && !user.canManageUsers && !user.canVerifyInstructors) {
    return (
      <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
        <h1 className="font-display text-h1">Admin</h1>
        <p className="mt-2 text-body-lg text-text-secondary">This area is for Qademy admins, content moderators, finance and support.</p>
      </section>
    );
  }
  const waiting = user.canReview ? await getReviewQueue('IN_REVIEW') : null;
  const reported = user.canReview ? await getModerationQueue() : null;
  const verifications = user.canVerifyInstructors ? await getVerifications('IN_REVIEW') : null;
  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">Admin</h1>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link href="/admin/dashboard" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Dashboard</span>
          <span className="mt-1 block text-body-sm text-text-secondary">
            New users, active learners, enrolments, reviews{user.canVerifyInstructors ? ', revenue' : ''} and the top courses, for the period you choose.
          </span>
        </Link>
        {user.canReview && (
        <>
        <Link href="/admin/review" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Course review</span>
          <span className="mt-1 block text-body-sm text-text-secondary">
            {waiting === null ? 'Approve or send back submitted courses.' : waiting.length ? `${waiting.length} course${waiting.length === 1 ? '' : 's'} waiting.` : 'Nothing waiting.'}
          </span>
        </Link>
        <Link href="/admin/moderation" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Reported content</span>
          <span className="mt-1 block text-body-sm text-text-secondary">
            {reported === null
              ? 'Reviews, questions and answers people reported: hide, remove or keep them.'
              : reported.counts.open
                ? `${reported.counts.open} reported post${reported.counts.open === 1 ? '' : 's'} waiting.`
                : 'Nothing reported.'}
          </span>
        </Link>
        <Link href="/admin/courses" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Courses and instructors</span>
          <span className="mt-1 block text-body-sm text-text-secondary">Choose who teaches each course and can change it in the course builder.</span>
        </Link>
        <Link href="/admin/categories" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Categories</span>
          <span className="mt-1 block text-body-sm text-text-secondary">Add, rename and move categories and subcategories, and choose their order.</span>
        </Link>
        <Link href="/admin/site-content" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Site content</span>
          <span className="mt-1 block text-body-sm text-text-secondary">The home page’s banners and featured courses, and landing pages for search engines.</span>
        </Link>
        <Link href="/admin/learning-paths" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Learning paths</span>
          <span className="mt-1 block text-body-sm text-text-secondary">Group courses into paths that award one combined certificate.</span>
        </Link>
        <Link href="/admin/skill-tests" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Skill tests</span>
          <span className="mt-1 block text-body-sm text-text-secondary">Skill and placement tests that recommend a course to start with.</span>
        </Link>
        <Link href="/admin/career-tracks" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
          <span className="font-display text-h4">Career tracks</span>
          <span className="mt-1 block text-body-sm text-text-secondary">Learning paths, projects and interview questions for a job role.</span>
        </Link>
        </>
        )}
        {user.canManageUsers && (
          <Link href="/admin/users" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Users</span>
            <span className="mt-1 block text-body-sm text-text-secondary">Find accounts; edit their details and roles; suspend, reactivate or delete them, one at a time or several at once.</span>
          </Link>
        )}
        {user.canManageUsers && (
          <Link href="/admin/newsletters" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Newsletters</span>
            <span className="mt-1 block text-body-sm text-text-secondary">Email offers and news to the people you choose, among those who asked for them.</span>
          </Link>
        )}
        {user.canVerifyInstructors && (
          <Link href="/admin/verifications" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Instructor verification</span>
            <span className="mt-1 block text-body-sm text-text-secondary">
              {verifications === null
                ? 'Check instructors’ identity and tax details before their first payout.'
                : verifications.waiting
                  ? `${verifications.waiting} instructor${verifications.waiting === 1 ? '' : 's'} waiting.`
                  : 'Nothing waiting.'}
            </span>
          </Link>
        )}
        {user.canVerifyInstructors && (
          <Link href="/admin/revenue-share" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Revenue share</span>
            <span className="mt-1 block text-body-sm text-text-secondary">Set how each sale is split between instructors and Qademy, and see the latest splits.</span>
          </Link>
        )}
        {user.canVerifyInstructors && (
          <Link href="/admin/affiliates" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Affiliates</span>
            <span className="mt-1 block text-body-sm text-text-secondary">The commission on sales through affiliates’ links, and who earns it.</span>
          </Link>
        )}
        {user.canVerifyInstructors && (
          <Link href="/admin/price-tiers" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Price tiers</span>
            <span className="mt-1 block text-body-sm text-text-secondary">The prices instructors choose from for a paid course, and the courses not on one.</span>
          </Link>
        )}
        {user.canVerifyInstructors && (
          <Link href="/admin/regional-prices" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Regional prices</span>
            <span className="mt-1 block text-body-sm text-text-secondary">Lower prices for learners in chosen countries.</span>
          </Link>
        )}
        {user.canVerifyInstructors && (
          <Link href="/admin/coupons" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Coupons and sales</span>
            <span className="mt-1 block text-body-sm text-text-secondary">Coupons for every course, and timed sales on all courses or some categories. Qademy pays for the discounts.</span>
          </Link>
        )}
        {user.canVerifyInstructors && (
          <Link href="/admin/subscriptions" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Subscriptions</span>
            <span className="mt-1 block text-body-sm text-text-secondary">Prices, the instructors’ share, subscribers, and how each month’s income was split by learning.</span>
          </Link>
        )}
        {user.canVerifyInstructors && (
          <Link href="/admin/payouts" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Payouts</span>
            <span className="mt-1 block text-body-sm text-text-secondary">The monthly payouts to instructors: run them, hold or release them, and set the minimum, TDS and payout day.</span>
          </Link>
        )}
        {user.canVerifyInstructors && (
          <Link href="/admin/transactions" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Transactions</span>
            <span className="mt-1 block text-body-sm text-text-secondary">Every order: who bought what, how they paid and how it was split, with totals and a CSV download.</span>
          </Link>
        )}
        {user.canViewAudit && (
          <Link href="/admin/system" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">System</span>
            <span className="mt-1 block text-body-sm text-text-secondary">Whether every part of Qademy works, how fast it answers, and the background jobs.</span>
          </Link>
        )}
        {user.canViewAudit && (
          <Link href="/admin/audit" className="rounded-lg border border-border p-5 transition-colors hover:border-primary hover:bg-bg-subtle">
            <span className="font-display text-h4">Audit log</span>
            <span className="mt-1 block text-body-sm text-text-secondary">Who did what to which course or account, when, and why.</span>
          </Link>
        )}
      </div>
      <p className="mt-8 text-body-sm text-text-secondary">Still to build: the rest of the admin console (FR-ADM), such as coupons, refunds and reports.</p>
    </section>
  );
}
