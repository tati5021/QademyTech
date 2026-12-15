import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { formatInZone, PAN_CHECK_LABEL, VERIFICATION_STATUS_LABEL } from '@qademy/shared';
import { VerificationDecision } from '@/components/admin/verification-decision';
import { getSessionUser, getTimeZone } from '@/lib/session';
import { getVerification } from '@/lib/studio';

export const metadata = { title: 'Check instructor details' };

/** In the person's time zone (FR-ACC-007). */
const when = (iso: string, tz: string) => formatInZone(iso, 'longDateTime', tz);

/** One instructor's identity and tax details, the PAN in full, beside their PAN card (FR-ADM-009). */
export default async function VerificationDetailPage({ params }: { params: Promise<{ userId: string }> }) {
  const tz = await getTimeZone();
  const user = await getSessionUser();
  const { userId } = await params;
  if (!user) redirect(`/login?next=/admin/verifications/${userId}`);
  if (!user.canVerifyInstructors) redirect('/admin');
  const v = await getVerification(userId);
  if (!v) notFound();

  const doc = `/verification-document/${encodeURIComponent(v.userId)}`;
  const checkClass = v.panCheck === 'MATCH' ? 'text-success-600' : v.panCheck === 'NOT_FOUND' ? 'text-danger-600' : 'text-amber-900';

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin/verifications" className="text-body-sm text-text-secondary hover:text-primary">
        ← Instructor verification
      </Link>
      <h1 className="mt-2 font-display text-h1">{v.name}</h1>
      <p className="mt-1 text-body text-text-secondary">
        {v.email} · {VERIFICATION_STATUS_LABEL[v.status]} · sent {when(v.submittedAt, tz)}
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-h4">Details given</h2>
          <dl className="mt-3 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-body-sm">
            <dt className="text-text-secondary">Name on PAN card</dt>
            <dd className="font-semibold">{v.legalName}</dd>
            <dt className="text-text-secondary">PAN</dt>
            <dd className="font-mono font-semibold">{v.panFull}</dd>
            <dt className="text-text-secondary">GSTIN</dt>
            <dd className="font-mono">{v.gstin ?? 'None given'}</dd>
            <dt className="text-text-secondary">PAN check</dt>
            <dd className={checkClass}>
              {PAN_CHECK_LABEL[v.panCheck]}
              {v.panCheckName && v.panCheck === 'MISMATCH' && (
                <span className="block text-text">
                  Register name: <b>{v.panCheckName}</b>
                </span>
              )}
              {v.panCheckedAt && <span className="block text-caption text-text-secondary">Checked {when(v.panCheckedAt, tz)}</span>}
            </dd>
          </dl>
          {v.samePan.length > 0 && (
            <div role="alert" className="mt-4 rounded-md border border-danger-600/30 bg-danger-50 px-4 py-3 text-body-sm text-danger-600">
              The same PAN was given on {v.samePan.length === 1 ? 'another account' : `${v.samePan.length} other accounts`}:{' '}
              {v.samePan.map((s, i) => (
                <span key={s.userId}>
                  {i > 0 && ', '}
                  <Link href={`/admin/verifications/${s.userId}`} className="underline">
                    {s.name} ({s.email})
                  </Link>
                </span>
              ))}
              . One PAN belongs to one person.
            </div>
          )}
          {v.status === 'IN_REVIEW' ? (
            <div className="mt-6">
              <VerificationDecision userId={v.userId} panCheck={v.panCheck} self={v.userId === user.id} />
            </div>
          ) : (
            <div className="mt-6 rounded-lg border border-border bg-bg-subtle p-4 text-body-sm">
              <b>{v.status === 'VERIFIED' ? 'Verified' : 'Sent back'}</b>
              {v.decidedBy ? ` by ${v.decidedBy}` : ''}
              {v.decidedAt ? ` on ${when(v.decidedAt, tz)}` : ''}.{v.decisionNote && <span className="mt-1 block">{v.status === 'VERIFIED' ? 'Note' : 'Reason'}: {v.decisionNote}</span>}
            </div>
          )}
        </div>

        <div>
          <h2 className="font-display text-h4">PAN card</h2>
          {v.documentType === null ? (
            <p className="mt-3 rounded-lg border border-border bg-bg-subtle p-6 text-body-sm text-text-secondary">The copy of the PAN card was deleted when the decision was made.</p>
          ) : v.documentType === 'application/pdf' ? (
            <>
              <iframe src={doc} title="PAN card (PDF)" className="mt-3 h-[32rem] w-full rounded-lg border border-border" />
              <a href={doc} target="_blank" rel="noreferrer" className="mt-2 inline-block text-body-sm text-primary hover:underline">
                Open the PDF in a new tab
              </a>
            </>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- a private, never-cached image the API serves to reviewers only
            <img src={doc} alt={`PAN card given by ${v.name}`} className="mt-3 max-h-[32rem] w-full rounded-lg border border-border object-contain" />
          )}
          <p className="mt-2 text-caption text-text-secondary">Only finance admins and super admins see this. Opening these details is recorded in the audit log.</p>
        </div>
      </div>
    </section>
  );
}
