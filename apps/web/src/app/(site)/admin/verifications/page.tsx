import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatInZone, PAN_CHECK_LABEL, VERIFICATION_STATUS_LABEL, VERIFICATION_STATUSES, type VerificationStatus } from '@qademy/shared';
import { getSessionUser, getTimeZone } from '@/lib/session';
import { getVerifications } from '@/lib/studio';

export const metadata = { title: 'Instructor verification' };

/** In the person's time zone (FR-ACC-007). */
const when = (iso: string, tz: string) => formatInZone(iso, 'dateTime', tz);
const CHECK_CLASS = { MATCH: 'text-success-600', MISMATCH: 'text-amber-900', NOT_FOUND: 'text-danger-600', UNCHECKED: 'text-text-secondary' } as const;

/** Admin › Instructor verification (FR-ADM-009): instructors' identity and tax details waiting for a finance admin. */
export default async function VerificationsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const tz = await getTimeZone();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/verifications');
  if (!user.canVerifyInstructors) redirect('/admin');
  const { status: asked } = await searchParams;
  const status = (VERIFICATION_STATUSES as readonly string[]).includes(asked ?? '') ? (asked as VerificationStatus) : 'IN_REVIEW';
  const list = await getVerifications(status);

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Instructor verification</h1>
      <p className="mt-2 max-w-3xl text-body-lg text-text-secondary">
        Instructors give the name on their PAN card, their PAN, a GSTIN if they have one, and a copy of the PAN card. The PAN is checked with the
        register when they send it. Compare the details with the card, then approve them or send them back with a reason. The card is deleted
        once you decide.
      </p>

      <nav aria-label="Status" className="mt-6 flex flex-wrap gap-2">
        {VERIFICATION_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/verifications?status=${s}`}
            aria-current={s === status ? 'page' : undefined}
            className={`rounded-full border px-3 py-1 text-body-sm ${s === status ? 'border-primary bg-primary/10 font-semibold text-primary' : 'border-border hover:border-primary'}`}
          >
            {VERIFICATION_STATUS_LABEL[s]}
            {s === 'IN_REVIEW' && list ? ` (${list.waiting})` : ''}
          </Link>
        ))}
      </nav>

      {list === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the list just now. Please try again in a moment.</p>
      ) : list.items.length === 0 ? (
        <p className="mt-8 rounded-lg border border-border bg-bg-subtle p-6 text-body text-text-secondary">
          {status === 'IN_REVIEW' ? 'Nothing waiting.' : `No details ${status === 'VERIFIED' ? 'verified' : 'sent back'} yet.`}
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-body-sm">
            <thead className="border-b border-border text-text-secondary">
              <tr>
                <th className="py-2 pr-4 font-semibold">Instructor</th>
                <th className="py-2 pr-4 font-semibold">Name on PAN card</th>
                <th className="py-2 pr-4 font-semibold">PAN</th>
                <th className="py-2 pr-4 font-semibold">PAN check</th>
                <th className="py-2 pr-4 font-semibold">{status === 'IN_REVIEW' ? 'Sent' : 'Decided'}</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((v) => (
                <tr key={v.userId} className="border-b border-border align-top">
                  <td className="py-3 pr-4">
                    <Link href={`/admin/verifications/${v.userId}`} className="font-semibold text-primary hover:underline">
                      {v.name}
                    </Link>
                    <span className="block text-caption text-text-secondary">{v.email}</span>
                  </td>
                  <td className="py-3 pr-4">{v.legalName}</td>
                  <td className="py-3 pr-4 font-mono">
                    {v.pan}
                    {v.panUsedElsewhere && <span className="ml-2 rounded-sm bg-danger-50 px-1.5 py-0.5 font-sans text-caption font-bold text-danger-600">Also on another account</span>}
                  </td>
                  <td className={`py-3 pr-4 ${CHECK_CLASS[v.panCheck]}`}>{PAN_CHECK_LABEL[v.panCheck]}</td>
                  <td className="py-3 pr-4 text-text-secondary">{when((status === 'IN_REVIEW' ? v.submittedAt : v.decidedAt) ?? v.submittedAt, tz)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
