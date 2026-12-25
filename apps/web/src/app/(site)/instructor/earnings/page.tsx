import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DOCUMENT_TIME_ZONE, formatInZone, monthLabel, monthOf, PAYOUT_STATUS_LABEL, SALE_KIND_LABEL, tdsRateLabel, type InstructorStatus, type PayoutStatus } from '@qademy/shared';
import { secondaryBtn } from '@/components/builder/ui';
import { money } from '@/lib/money';
import { getSessionUser } from '@/lib/session';
import { getEarnings, getInstructorStatus } from '@/lib/studio';

export const metadata = { title: 'Earnings' };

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
function Table({ name, heads, children }: { name: string; heads: { text: string; right?: boolean }[]; children: React.ReactNode }) {
  return (
    <div className="relative mt-4 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label={name}>
      <table className="w-full min-w-[44rem] text-left text-body-sm">
        <thead className="bg-bg-subtle text-label text-text-secondary">
          <tr>
            {heads.map((h) => (
              <th key={h.text} scope="col" className={h.right ? `${cell} text-right` : cell}>
                {h.text}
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
        {user.canTeach ? '← My courses' : '← Affiliate program'}
      </Link>
      <h1 className="mt-2 font-display text-h1">Earnings</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        {affiliateOnly ? 'Your commission from courses bought through your links.' : 'What you earned from sales of your courses and from subscribers learning in them, after GST and Qademy’s share.'} Months follow India time.{' '}
        <Link href="/instructor/payout" className="text-primary underline underline-offset-2">
          {affiliateOnly ? 'Payout details' : 'Your share and payout details'}
        </Link>
      </p>

      {e === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load your earnings just now. Please try again in a moment.</p>
      ) : (
        <>
          <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                name: 'Pending balance',
                value: e.pendingMinor,
                help: e.processingMinor > 0 ? `${money(e.processingMinor, e.currency)} of it is in a payout being processed or on hold` : 'Earned and not paid out yet',
              },
              { name: 'Earned this month', value: e.thisMonthMinor, help: monthLabel(thisMonth) },
              { name: 'Total earned', value: e.totalMinor, help: affiliateOnly ? `Commission on ${e.commissions.total} ${e.commissions.total === 1 ? 'sale' : 'sales'}` : `From ${e.sales.total} ${e.sales.total === 1 ? 'sale' : 'sales'}${e.subscriptions.totalMinor > 0 ? ` and ${money(e.subscriptions.totalMinor, e.currency)} from subscriptions` : ''}${e.commissions.totalMinor > 0 ? ` and ${money(e.commissions.totalMinor, e.currency)} commission` : ''}` },
              { name: 'Paid out', value: e.paidMinor, help: 'Sent to you so far' },
            ].map(({ name, value, help }, i) => (
              <div key={name} className={`flex flex-col rounded-lg border p-5 ${i === 0 ? 'border-primary bg-bg-subtle' : 'border-border'}`}>
                <dt className="text-label text-text-secondary">{name}</dt>
                <dd className="mt-1 font-display text-h2 tabular-nums">{money(value, e.currency)}</dd>
                <dd className="mt-1 text-caption text-text-secondary">{help}</dd>
              </div>
            ))}
          </dl>

          {missing && e.pendingMinor > 0 && (
            <p role="status" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-body-sm text-amber-900">
              Qademy needs this before it can pay you:{' '}
              <Link href={missing.href} className="font-semibold underline">
                {missing.text}
              </Link>
            </p>
          )}

          <p className="mt-6 max-w-3xl text-body-sm text-text-secondary" id="next-payout">
            Next payout: <b className="text-text">{formatInZone(`${e.schedule.nextOn}T06:00:00Z`, 'date', DOCUMENT_TIME_ZONE)}</b>, for what you earned up to{' '}
            {formatInZone(e.schedule.paysUpTo, 'date', DOCUMENT_TIME_ZONE)}, once that is at least {money(e.schedule.minimumMinor, e.currency)}; smaller amounts wait for the
            next month. Qademy withholds {tdsRateLabel(affiliateOnly ? e.schedule.commissionTdsBasisPoints : e.schedule.tdsBasisPoints)} TDS{!affiliateOnly && e.commissions.total > 0 && ` (${tdsRateLabel(e.schedule.commissionTdsBasisPoints)} on commission)`} against your PAN and sends you the rest.
          </p>

          <h2 className="mt-10 font-display text-h3">Monthly statements</h2>
          {e.months.length === 0 ? (
            <p className="mt-2 text-body text-text-secondary">No statements yet. They start with the month of your first sale.</p>
          ) : (
            <Table
              name="Monthly statements"
              heads={[{ text: 'Month' }, { text: 'Sales', right: true }, { text: 'Earned', right: true }, { text: 'Paid out', right: true }, { text: 'Balance at the end', right: true }, { text: 'Statement' }]}
            >
              {e.months.map((m) => {
                const label = monthLabel(m.month);
                return (
                  <tr key={m.month} className="border-t border-border">
                    <td className={`${cell} whitespace-nowrap`}>
                      {label}
                      {m.month === thisMonth && <span className="text-text-secondary"> (so far)</span>}
                    </td>
                    <td className={num}>{m.sales}</td>
                    <td className={num}>{money(m.earnedMinor, e.currency)}</td>
                    <td className={num}>{money(m.paidMinor, e.currency)}</td>
                    <td className={num}>{money(m.balanceMinor, e.currency)}</td>
                    <td className={`${cell} whitespace-nowrap`}>
                      <a href={`/instructor/statements/${m.month}/pdf`} download aria-label={`PDF statement for ${label}`} className={link}>
                        PDF
                      </a>
                      <a href={`/instructor/statements/${m.month}/csv`} download aria-label={`CSV statement for ${label}`} className={`${link} ml-4`}>
                        CSV
                      </a>
                    </td>
                  </tr>
                );
              })}
            </Table>
          )}

          <h2 className="mt-10 font-display text-h3">Payout history</h2>
          {e.payouts.length === 0 ? (
            <p className="mt-2 text-body text-text-secondary">No payouts yet. Each payout to you will be listed here.</p>
          ) : (
            <Table
              name="Payout history"
              heads={[{ text: 'Date' }, { text: 'For sales' }, { text: 'Sent to' }, { text: 'Status' }, { text: 'Amount', right: true }, { text: 'TDS', right: true }, { text: 'You got', right: true }]}
            >
              {e.payouts.map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <td className={`${cell} whitespace-nowrap`}>{formatInZone(p.paidAt ?? p.createdAt, 'date', user.timeZone)}</td>
                  <td className={`${cell} whitespace-nowrap`}>
                    {formatInZone(p.periodStart, 'date', DOCUMENT_TIME_ZONE)} to {formatInZone(p.periodEnd, 'date', DOCUMENT_TIME_ZONE)}
                  </td>
                  <td className={cell}>{p.destination ?? '—'}</td>
                  <td className={cell}>
                    <span className={`rounded-sm px-2 py-0.5 text-caption font-semibold ${STATUS_CLASS[p.status]}`}>{PAYOUT_STATUS_LABEL[p.status]}</span>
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
              <h2 className="mt-10 font-display text-h3">Subscriptions</h2>
              <p className="mt-2 max-w-3xl text-body-sm text-text-secondary">
                Each month’s subscription income is shared between courses by learning days: one for each subscriber and day they learned in the course.
              </p>
              <Table name="Subscriptions" heads={[{ text: 'Month' }, { text: 'Course' }, { text: 'Learning days', right: true }, { text: 'You earned', right: true }]}>
                {e.subscriptions.items.map((s) => (
                  <tr key={s.id} className="border-t border-border">
                    <td className={`${cell} whitespace-nowrap`}>{monthLabel(s.month)}</td>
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
                Commissions
              </h2>
              {e.commissions.total === 0 ? (
                <p className="mt-2 text-body text-text-secondary">No commissions yet. When someone buys a course through your link, it appears here.</p>
              ) : (
                <>
                  <p className="mt-2 max-w-3xl text-body-sm text-text-secondary">
                    From courses bought through your affiliate links{e.commissions.total > e.commissions.items.length && `, the latest ${e.commissions.items.length} of ${e.commissions.total}. All of them are in the monthly statements`}.
                  </p>
                  <Table name="Commissions" heads={[{ text: 'Date' }, { text: 'Course' }, { text: 'Price', right: true }, { text: 'GST', right: true }, { text: 'Commission', right: true }, { text: 'You earned', right: true }]}>
                    {e.commissions.items.map((c) => (
                      <tr key={c.id} className="border-t border-border">
                        <td className={`${cell} whitespace-nowrap`}>{formatInZone(c.paidAt, 'dateTime', user.timeZone)}</td>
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
                Sales
              </h2>
              {e.sales.total === 0 ? (
                <p className="mt-2 text-body text-text-secondary">No sales yet. When someone buys one of your courses, the sale appears here.</p>
              ) : (
                <>
                  <Table
                    name="Sales"
                    heads={[{ text: 'Date' }, { text: 'Course' }, { text: 'Price', right: true }, { text: 'GST', right: true }, { text: 'Your share', right: true }, { text: 'You earned', right: true }]}
                  >
                    {e.sales.items.map((s) => (
                      <tr key={s.id} className="border-t border-border">
                        <td className={`${cell} whitespace-nowrap`}>{formatInZone(s.paidAt, 'dateTime', user.timeZone)}</td>
                        <td className={cell}>
                          {s.course}
                          {s.kind !== 'STANDARD' && <span className="block text-caption text-text-secondary">{SALE_KIND_LABEL[s.kind]}</span>}
                        </td>
                        <td className={num}>{money(s.priceMinor, e.currency)}</td>
                        <td className={num}>{money(s.taxMinor, e.currency)}</td>
                        <td className={num}>{s.sharePct}%</td>
                        <td className={`${num} font-semibold`}>{money(s.earnedMinor, e.currency)}</td>
                      </tr>
                    ))}
                  </Table>
                  {e.sales.pages > 1 && (
                    <nav aria-label="Pages of sales" className="mt-4 flex items-center gap-4 text-body-sm">
                      {e.sales.page > 1 && (
                        <Link href={`/instructor/earnings?page=${e.sales.page - 1}#sales`} className={secondaryBtn}>
                          Newer
                        </Link>
                      )}
                      <span className="text-text-secondary">
                        Page {e.sales.page} of {e.sales.pages}
                      </span>
                      {e.sales.page < e.sales.pages && (
                        <Link href={`/instructor/earnings?page=${e.sales.page + 1}#sales`} className={secondaryBtn}>
                          Older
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
