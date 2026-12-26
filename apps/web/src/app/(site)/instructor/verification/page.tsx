import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatInZone, VERIFICATION_STATUS_LABEL } from '@qademy/shared';
import { VerificationForm } from '@/components/instructor/verification-form';
import { getSessionUser, getTimeZone } from '@/lib/session';
import { getInstructorStatus, getMyVerification } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { dated } from '@/lib/counts';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Identity and tax details') };
}

/** In the person's time zone (FR-ACC-007). */
const when = (iso: string, tz: string) => formatInZone(iso, 'longDate', tz);

/** An instructor's identity and tax details (FR-ADM-009): checked by Qademy before their first payout. */
export default async function VerificationPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const t = await getT();
  const tz = await getTimeZone();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/verification');
  const status = await getInstructorStatus();
  if (status && !status.instructor && !status.affiliate) redirect('/instructor/apply');
  const loaded = await getMyVerification();
  const v = loaded?.verification ?? null;
  const { sent } = await searchParams;

  const badge =
    v?.status === 'VERIFIED' ? 'bg-success-50 text-success-600' : v?.status === 'REJECTED' ? 'bg-danger-50 text-danger-600' : 'bg-amber-100 text-amber-900';

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 md:px-6 md:py-12">
      {/* Affiliates who don't teach use this page too (FR-PAY-011). */}
      <Link href={user.canTeach ? '/instructor' : '/affiliate'} className="text-body-sm text-primary hover:underline">
        {user.canTeach ? t('← My courses') : t('← Affiliate program')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Identity and tax details')}</h1>
      <p className="mt-2 text-body text-text-secondary">
        {t('Before your first payout, Qademy checks who you are and your tax details: your PAN is needed to deduct and report tax (TDS) on your earnings. The PAN is checked with the Income Tax Department’s register, then a member of our finance team compares your details with your PAN card.')}
      </p>

      {sent && (
        <p role="status" className="mt-6 rounded-lg bg-success-50 px-4 py-3 text-body-sm text-success-600">
          {t('Thank you: your details were sent. We’ll email you when they are checked, usually within two working days.')}
        </p>
      )}

      {loaded === null ? (
        <p className="mt-6 text-body text-text-secondary">{t('We couldn’t load your details just now. Please try again in a moment.')}</p>
      ) : (
        <>
          {v && (
            <div className="mt-6 rounded-lg border border-border p-5" role="group" aria-label={t('Your details')}>
              <div className="flex flex-wrap items-center gap-3">
                <span className={`rounded-sm px-2 py-0.5 text-caption font-bold ${badge}`}>{t(VERIFICATION_STATUS_LABEL[v.status])}</span>
                <span className="text-body-sm text-text-secondary">
                  {t('Sent {submittedAt}', { submittedAt: dated(t, when(v.submittedAt, tz)) })}
                  {v.decidedAt ? t(v.status === 'VERIFIED' ? ' · verified {when}' : ' · sent back {when}', { when: dated(t, when(v.decidedAt, tz)) }) : ''}
                </span>
              </div>
              <dl className="mt-4 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-body-sm">
                <dt className="text-text-secondary">{t('Name on PAN card')}</dt>
                <dd>{v.legalName}</dd>
                <dt className="text-text-secondary">{t('PAN')}</dt>
                <dd className="font-mono">{v.pan}</dd>
                <dt className="text-text-secondary">{t('GSTIN')}</dt>
                <dd className="font-mono">{v.gstin ?? t('None')}</dd>
              </dl>
              {v.status === 'IN_REVIEW' && (
                <p className="mt-4 text-body-sm text-text-secondary">{t('We’re checking these. If you made a mistake, send them again below: the new details replace these.')}</p>
              )}
              {v.status === 'VERIFIED' && <p className="mt-4 text-body-sm text-text-secondary">{t('Your earnings can be paid out. To change these details, contact Qademy support.')}</p>}
              {v.status === 'REJECTED' && (
                <div className="mt-4 rounded-md border border-danger-600/30 bg-danger-50 px-4 py-3 text-body-sm text-danger-600">
                  <b>{t('Why they were sent back:')}</b> {v.reason}
                </div>
              )}
            </div>
          )}
          {v?.status !== 'VERIFIED' && (
            <div className="mt-8">
              <h2 className="font-display text-h3">{v ? t('Send your details again') : t('Your details')}</h2>
              <div className="mt-4">
                <VerificationForm key={v?.submittedAt ?? 'new'} before={v} />
              </div>
            </div>
          )}
          <p className="mt-8 text-caption text-text-secondary">
            {t('Qademy keeps your PAN encrypted and shows only its letters (such as ABCPE••••F), here and in your GSTIN. The copy of your PAN card is deleted as soon as it has been checked.')}
          </p>
        </>
      )}
    </section>
  );
}
