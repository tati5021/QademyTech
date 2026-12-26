import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DOCUMENT_TIME_ZONE, formatInZone, monthLabel, monthOf, PAYOUT_STATUS_LABEL, SALE_KIND_LABEL, tdsRateLabel, type InstructorStatus, type PayoutStatus } from '@qademy/shared';
import { secondaryBtn } from '@/components/builder/ui';
import { money } from '@/lib/money';
import { getSessionUser } from '@/lib/session';
import { getEarnings, getInstructorStatus } from '@/lib/studio';
import { getT } from '@/lib/i18n';
import { rich } from '@/lib/rich';
import { count, dated } from '@/lib/counts';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Earnings') };
}

const STATUS_CLASS: Record<PayoutStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-900',
  ON_HOLD: 'bg-bg-muted text-text',
  PAID: 'bg-success-50 text-success-600',
  FAILED: 'bg-danger-50 text-danger-600',
};
const cell = 'px-4 py-3';
const num = `${cell} text-right tabular-nums whitespace-nowrap`;
const link = 'font-semibold text-primary underline underline-offset-2 hover:text-primary-hover';

/** A table that scrolls sideways on small screens, also by keyboard. Numbers have their headings on the right. */
async function Table({ name, heads, children }: { name: string; heads: { text: string; right?: boolean }[]; children: React.ReactNode }) {
  const tt = await getT();
  return (
    <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label={tt(name)}>
      <table className="w-full min-w-[44rem] text-left text-body-sm">
        <thead className="bg-bg-subtle text-label text-text-secondary">
          <tr>
            {heads.map((h) => (
              <th key={h.text} scope="col" className={h.right ? `${cell} text-right` : cell}>
                {tt(h.text)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** What Qademy still needs before it can pay this instructor, with where to give it. */
function missingFor(status: InstructorStatus | null): { href: string; text: string } | null {
  if (!status) return null;
  if (!status.profile?.payoutLabel) return { href: '/instructor/payout', text: 'Add payout details' };
  if (status.profile.verification !== 'VERIFIED' && status.profile.verification !== 'IN_REVIEW') return { href: '/instructor/verification', text: 'Give your identity and tax details' };
  return null;
}

/** Instructor › Earnings (FR-INS-019): earnings, the pending balance, monthly statements, payouts and sales. */
export default async function EarningsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const t = await getT();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/instructor/earnings');
  const { page } = await searchParams;
  const [e, status] = await Promise.all([getEarnings(page), getInstructorStatus()]);
  // Someone who no longer teaches still sees what they earned; anyone else is asked to apply.
  if (!e && !user.canTeach) redirect('/instructor/apply');
  const missing = missingFor(status);
  const affiliateOnly = !user.canTeach && e?.sales.total === 0 && e.subscriptions.totalMinor === 0;
  const thisMonth = monthOf(new Date());

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      {/* Affiliates who don't teach use this page too (FR-PAY-011). */}
      <Link href={user.canTeach ? '/instructor' : '/affiliate'} className="text-body-sm text-primary hover:underline">
        {user.canTeach ? t('← My courses') : t('← Affiliate program')}
      </Link>
      <h1 className="mt-2 font-display text-h1">{t('Earnings')}</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {affiliateOnly ? t('Your commission from courses bought through your links.') : t('What you earned from sales of your courses and from subscribers learning in them, after GST and Qademy’s share.')}{' '}{rich(t, 'Months follow India time. {link}', { link: <Link href="/instructor/payout" className="text-primary underline underline-offset-2">
          {affiliateOnly ? t('Payout details') : t('Your share and payout details')}
        </Link> })}
      </p>

      {e === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your earnings just now. Please try again in a moment.')}</p>
      ) : (
        <>
          <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                name: 'Pending balance',
                value: e.pendingMinor,
                help: e.processingMinor > 0 ? t('{amount} of it is in a payout being processed or on hold', { amount: money(e.processingMinor, e.currency) }) : t('Earned and not paid out yet'),
              },
              { name: 'Earned this month', value: e.thisMonthMinor, help: dated(t, monthLabel(thisMonth)) },
              { name: 'Total earned', value: e.totalMinor, help: affiliateOnly ? count(t, e.commissions.total, 'Commission on {n} sale', 'Commission on {n} sales') : `${count(t, e.sales.total, 'From {n} sale', 'From {n} sales')}${e.subscriptions.totalMinor > 0 ? t(' and {amount} from subscriptions', { amount: money(e.subscriptions.totalMinor, e.currency) }) : ''}${e.commissions.totalMinor > 0 ? t(' and {amount} commission', { amount: money(e.commissions.totalMinor, e.currency) }) : ''}` },
              { name: 'Paid out', value: e.paidMinor, help: t('Sent to you so far') },
            ].map(({ name, value, help }, i) => (
              <div key={name} className={`flex flex-col rounded-lg border p-5 ${i === 0 ? 'border-primary bg-bg-subtle' : 'border-border'}`}>
                <dt className="text-label text-text-secondary">{t(name)}</dt>
                <dd className="mt-1 font-display text-h2 tabular-nums">{money(value, e.currency)}</dd>
                <dd className="mt-1 text-caption text-text-secondary">{help}</dd>
              </div>
            ))}
          </dl>

          {missing && e.pendingMinor > 0 && (
            <p role="status" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-body-sm text-amber-900">
              {rich(t, 'Qademy needs this before it can pay you: {link}', { link: <Link href={missing.href} className="font-semibold underline">
                {t(missing.text)}
              </Link> })}
            </p>
          )}

          <p className="mt-6 max-w-3xl text-body-sm text-text-secondary" id="next-payout">
            {rich(t, 'Next payout: {b}, for what you earned up to {paysUpTo}, once that is at least {minimumMinor}; smaller amounts wait for the next month. Qademy withholds {tdsRateLabel} TDS', { b: <b className="text-text">{dated(t, formatInZone(`${e.schedule.nextOn}T06:00:00Z`, 'date', DOCUMENT_TIME_ZONE))}</b>, paysUpTo: dated(t, formatInZone(e.schedule.paysUpTo, 'date', DOCUMENT_TIME_ZONE)), minimumMinor: money(e.schedule.minimumMinor, e.currency), tdsRateLabel: tdsRateLabel(affiliateOnly ? e.schedule.commissionTdsBasisPoints : e.schedule.tdsBasisPoints) })}{!affiliateOnly && e.commissions.total > 0 && t(' ({commissionTdsBasisPoints} on commission)', { commissionTdsBasisPoints: tdsRateLabel(e.schedule.commissionTdsBasisPoints) })}{' '}{t('against your PAN and sends you the rest.')}
          </p>

          <h2 className="mt-10 font-display text-h3">{t('Monthly statements')}</h2>
          {e.months.length === 0 ? (
            <p className="mt-2 text-body text-text-secondary">{t('No statements yet. They start with the month of your first sale.')}</p>
          ) : (
            <Table
              name="Monthly statements"
              heads={[{ text: 'Month' }, { text: 'Sales', right: true }, { text: 'Earned', right: true }, { text: 'Paid out', right: true }, { text: 'Balance at the end', right: true }, { text: 'Statement' }]}
            >
              {e.months.map((m) => {
                const label = dated(t, monthLabel(m.month));
                return (
                  <tr key={m.month} className="border-t border-border">
                    <td className={`${cell} whitespace-nowrap`}>
                      {label}
                      {m.month === thisMonth && <span className="text-text-secondary">{' '}{t('(so far)')}</span>}
                    </td>
                    <td className={num}>{m.sales}</td>
                    <td className={num}>{money(m.earnedMinor, e.currency)}</td>
                    <td className={num}>{money(m.paidMinor, e.currency)}</td>
                    <td className={num}>{money(m.balanceMinor, e.currency)}</td>
                    <td className={`${cell} whitespace-nowrap`}>
                      <a href={`/instructor/statements/${m.month}/pdf`} download aria-label={t('PDF statement for {label}', { label })} className={link}>
                        {t('PDF')}
                      </a>
                      <a href={`/instructor/statements/${m.month}/csv`} download aria-label={t('CSV statement for {label}', { label })} className={`${link} ml-4`}>
                        {t('CSV')}
                      </a>
                    </td>
                  </tr>
                );
              })}
            </Table>
          )}

          <h2 className="mt-10 font-display text-h3">{t('Payout history')}</h2>
          {e.payouts.length === 0 ? (
            <p className="mt-2 text-body text-text-secondary">{t('No payouts yet. Each payout to you will be listed here.')}</p>
          ) : (
            <Table
              name="Payout history"
              heads={[{ text: 'Date' }, { text: 'For sales' }, { text: 'Sent to' }, { text: 'Status' }, { text: 'Amount', right: true }, { text: 'TDS', right: true }, { text: 'You got', right: true }]}
            >
              {e.payouts.map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <td className={`${cell} whitespace-nowrap`}>{dated(t, formatInZone(p.paidAt ?? p.createdAt, 'date', user.timeZone))}</td>
                  <td className={`${cell} whitespace-nowrap`}>
                    {t('{periodStart} to {periodEnd}', { periodStart: dated(t, formatInZone(p.periodStart, 'date', DOCUMENT_TIME_ZONE)), periodEnd: dated(t, formatInZone(p.periodEnd, 'date', DOCUMENT_TIME_ZONE)) })}
                  </td>
                  <td className={cell}>{p.destination ?? '—'}</td>
                  <td className={cell}>
                    <span className={`rounded-sm px-2 py-0.5 text-caption font-semibold ${STATUS_CLASS[p.status]}`}>{t(PAYOUT_STATUS_LABEL[p.status])}</span>
                  </td>
                  <td className={num}>{money(p.amountMinor, e.currency)}</td>
                  <td className={num}>{money(p.tdsMinor, e.currency)}</td>
                  <td className={`${num} font-semibold`}>{money(p.netMinor, e.currency)}</td>
                </tr>
              ))}
            </Table>
          )}

          {e.subscriptions.items.length > 0 && (
            <>
              <h2 className="mt-10 font-display text-h3">{t('Subscriptions')}</h2>
              <p className="mt-2 max-w-3xl text-body-sm text-text-secondary">
                {t('Each month’s subscription income is shared between courses by learning days: one for each subscriber and day they learned in the course.')}
              </p>
              <Table name="Subscriptions" heads={[{ text: 'Month' }, { text: 'Course' }, { text: 'Learning days', right: true }, { text: 'You earned', right: true }]}>
                {e.subscriptions.items.map((s) => (
                  <tr key={s.id} className="border-t border-border">
                    <td className={`${cell} whitespace-nowrap`}>{dated(t, monthLabel(s.month))}</td>
                    <td className={cell}>{s.course}</td>
                    <td className={num}>{s.learningDays.toLocaleString('en-IN')}</td>
                    <td className={`${num} font-semibold`}>{money(s.amountMinor, e.currency)}</td>
                  </tr>
                ))}
              </Table>
            </>
          )}

          {(affiliateOnly || e.commissions.total > 0) && (
            <>
              <h2 id="commissions" className="mt-10 scroll-mt-24 font-display text-h3">
                {t('Commissions')}
              </h2>
              {e.commissions.total === 0 ? (
                <p className="mt-2 text-body text-text-secondary">{t('No commissions yet. When someone buys a course through your link, it appears here.')}</p>
              ) : (
                <>
                  <p className="mt-2 max-w-3xl text-body-sm text-text-secondary">
                    {t('From courses bought through your affiliate links')}{e.commissions.total > e.commissions.items.length && t(', the latest {items} of {total}. All of them are in the monthly statements', { items: e.commissions.items.length, total: e.commissions.total })}.
                  </p>
                  <Table name="Commissions" heads={[{ text: 'Date' }, { text: 'Course' }, { text: 'Price', right: true }, { text: 'GST', right: true }, { text: 'Commission', right: true }, { text: 'You earned', right: true }]}>
                    {e.commissions.items.map((c) => (
                      <tr key={c.id} className="border-t border-border">
                        <td className={`${cell} whitespace-nowrap`}>{dated(t, formatInZone(c.paidAt, 'dateTime', user.timeZone))}</td>
                        <td className={cell}>{c.course}</td>
                        <td className={num}>{money(c.priceMinor, e.currency)}</td>
                        <td className={num}>{money(c.taxMinor, e.currency)}</td>
                        <td className={num}>{c.pct}%</td>
                        <td className={`${num} font-semibold`}>{money(c.earnedMinor, e.currency)}</td>
                      </tr>
                    ))}
                  </Table>
                </>
              )}
            </>
          )}

          {!affiliateOnly && (
            <>
              <h2 id="sales" className="mt-10 scroll-mt-24 font-display text-h3">
                {t('Sales')}
              </h2>
              {e.sales.total === 0 ? (
                <p className="mt-2 text-body text-text-secondary">{t('No sales yet. When someone buys one of your courses, the sale appears here.')}</p>
              ) : (
                <>
                  <Table
                    name="Sales"
                    heads={[{ text: 'Date' }, { text: 'Course' }, { text: 'Price', right: true }, { text: 'GST', right: true }, { text: 'Your share', right: true }, { text: 'You earned', right: true }]}
                  >
                    {e.sales.items.map((s) => (
                      <tr key={s.id} className="border-t border-border">
                        <td className={`${cell} whitespace-nowrap`}>{dated(t, formatInZone(s.paidAt, 'dateTime', user.timeZone))}</td>
                        <td className={cell}>
                          {s.course}
                          {s.kind !== 'STANDARD' && <span className="block text-caption text-text-secondary">{t(SALE_KIND_LABEL[s.kind])}</span>}
                        </td>
                        <td className={num}>{money(s.priceMinor, e.currency)}</td>
                        <td className={num}>{money(s.taxMinor, e.currency)}</td>
                        <td className={num}>{s.sharePct}%</td>
                        <td className={`${num} font-semibold`}>{money(s.earnedMinor, e.currency)}</td>
                      </tr>
                    ))}
                  </Table>
                  {e.sales.pages > 1 && (
                    <nav aria-label={t('Pages of sales')} className="mt-4 flex items-center gap-4 text-body-sm">
                      {e.sales.page > 1 && (
                        <Link href={`/instructor/earnings?page=${e.sales.page - 1}#sales`} className={secondaryBtn}>
                          {t('Newer')}
                        </Link>
                      )}
                      <span className="text-text-secondary">
                        {t('Page {page} of {pages}', { page: e.sales.page, pages: e.sales.pages })}
                      </span>
                      {e.sales.page < e.sales.pages && (
                        <Link href={`/instructor/earnings?page=${e.sales.page + 1}#sales`} className={secondaryBtn}>
                          {t('Older')}
                        </Link>
                      )}
                    </nav>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
