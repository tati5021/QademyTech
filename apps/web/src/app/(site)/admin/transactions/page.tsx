import Link from 'next/link';
import { redirect } from 'next/navigation';
import { seatCount, countryName, formatInZone, TRANSACTION_STATUS_LABEL, TRANSACTION_STATUSES, TRANSACTIONS_EXPORT_MAX, type AdminTransaction } from '@qademy/shared';
import { input, secondaryBtn } from '@/components/builder/ui';
import { money } from '@/lib/money';
import { getSessionUser } from '@/lib/session';
import { getTransactions } from '@/lib/studio';

export const metadata = { title: 'Transactions' };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_CLASS: Record<AdminTransaction['status'], string> = {
  PAID: 'bg-success-50 text-success-600',
  PENDING: 'bg-bg-muted text-text',
  FAILED: 'bg-danger-50 text-danger-600',
  REFUNDED: 'bg-amber-100 text-amber-900',
  PARTIALLY_REFUNDED: 'bg-amber-100 text-amber-900',
};
const cell = 'px-3 py-3 align-top';
const num = `${cell} text-right tabular-nums whitespace-nowrap`;

/**
 * Admin › Transactions (FR-ADM-006): every order, newest first, with who bought what, how it was paid and how it was
 * split; filtered by status, a search and dates (India time), with totals and a CSV download. Finance and super admins.
 */
export default async function TransactionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/admin/transactions');
  if (!user.canVerifyInstructors) redirect('/admin');

  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string).slice(0, 100) : '');
  const filters = {
    status: (TRANSACTION_STATUSES as readonly string[]).includes(one('status')) ? one('status') : '',
    q: one('q'),
    from: DATE.test(one('from')) ? one('from') : '',
    to: DATE.test(one('to')) ? one('to') : '',
  };
  const query = (p?: number) => {
    const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
    if (p && p > 1) q.set('page', String(p));
    return q.toString();
  };
  const t = await getTransactions(query(Math.max(1, Number(one('page')) || 1)));
  const filtered = Object.values(filters).some(Boolean);

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <Link href="/admin" className="text-body-sm text-text-secondary hover:text-primary">
        ← Admin
      </Link>
      <h1 className="mt-2 font-display text-h1">Transactions</h1>
      <p className="mt-2 max-w-3xl text-body text-text-secondary">
        Every order: who bought what, how they paid, and how each course was split between its instructor and Qademy. Dates are India time.{' '}
        <Link href="/admin/payouts" className="text-primary underline underline-offset-2">
          Payouts to instructors
        </Link>
      </p>

      <form role="search" aria-label="Transactions" action="/admin/transactions" className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1.5fr_auto_auto_auto] lg:items-end">
        <label>
          <span className="block text-label text-text">Status</span>
          <select name="status" defaultValue={filters.status} className={`${input} mt-1`}>
            <option value="">Every status</option>
            {TRANSACTION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {TRANSACTION_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="block text-label text-text">Search</span>
          <input name="q" type="search" defaultValue={filters.q} placeholder="Receipt, buyer, course or payment id" className={`${input} mt-1`} />
        </label>
        <label>
          <span className="block text-label text-text">From</span>
          <input name="from" type="date" defaultValue={filters.from} className={`${input} mt-1`} />
        </label>
        <label>
          <span className="block text-label text-text">To</span>
          <input name="to" type="date" defaultValue={filters.to} className={`${input} mt-1`} />
        </label>
        <div className="flex gap-2">
          <button type="submit" className={secondaryBtn}>
            Filter
          </button>
          {filtered && (
            <Link href="/admin/transactions" className={secondaryBtn}>
              Clear
            </Link>
          )}
        </div>
      </form>

      {t === null ? (
        <p className="mt-8 text-body text-text-secondary">We couldn’t load the transactions just now. Please try again in a moment.</p>
      ) : (
        <>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { name: 'Paid orders', value: String(t.totals.paidCount), help: `Of ${t.total} that match` },
              { name: 'Taken', value: money(t.totals.totalMinor, 'INR'), help: `Of which GST: ${money(t.totals.taxMinor, 'INR')}` },
              { name: 'Instructors’ share', value: money(t.totals.instructorsMinor, 'INR'), help: 'Paid out to them monthly' },
              { name: 'Affiliates’ commission', value: money(t.totals.affiliatesMinor, 'INR'), help: 'Out of Qademy’s part' },
              { name: 'Qademy’s share', value: money(t.totals.platformMinor, 'INR'), help: 'Before the gateway’s fees' },
            ].map(({ name, value, help }) => (
              <div key={name} className="flex flex-col rounded-lg border border-border p-4">
                <dt className="text-label text-text-secondary">{name}</dt>
                <dd className="mt-1 font-display text-h3 tabular-nums">{value}</dd>
                <dd className="mt-1 text-caption text-text-secondary">{help}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-body-sm text-text-secondary" aria-live="polite">
              {t.total === 0 ? 'No transactions match.' : `${t.total} transaction${t.total === 1 ? '' : 's'}${t.pages > 1 ? `, page ${t.page} of ${t.pages}` : ''}.`}
            </p>
            {t.total > 0 && (
              <a href={`/admin/transactions/export${query() ? `?${query()}` : ''}`} download className={secondaryBtn}>
                Download CSV{t.total > TRANSACTIONS_EXPORT_MAX ? ` (newest ${TRANSACTIONS_EXPORT_MAX.toLocaleString('en-IN')})` : ''}
              </a>
            )}
          </div>

          {t.items.length > 0 && (
            <div className="relative mt-3 overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label="Transactions">
              <table className="w-full min-w-[64rem] text-left text-body-sm">
                <thead className="bg-bg-subtle text-label text-text-secondary">
                  <tr>
                    {['Date', 'Buyer', 'Courses', 'Payment', 'Status'].map((h) => (
                      <th key={h} scope="col" className={cell}>
                        {h}
                      </th>
                    ))}
                    {['Total', 'GST', 'Instructors', 'Affiliates', 'Qademy'].map((h) => (
                      <th key={h} scope="col" className={`${cell} text-right`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.items.map((o) => (
                    <tr key={o.id} className="border-t border-border">
                      <td className={`${cell} whitespace-nowrap`}>
                        {formatInZone(o.paidAt ?? o.createdAt, 'dateTime', user.timeZone)}
                        <span className="block text-caption text-text-secondary">{o.receiptNumber ?? o.id}</span>
                      </td>
                      <td className={cell}>
                        <span className="block break-words">{o.buyer.name}</span>
                        <span className="block text-caption break-all text-text-secondary">{o.buyer.email}</span>
                      </td>
                      <td className={cell}>
                        {o.subscription && (
                          <>
                            {o.subscription}
                            <span className="block text-caption text-text-secondary">Instructors’ part split by learning, month by month</span>
                          </>
                        )}
                        <ul>
                          {o.items.map((i, n) => (
                            <li key={n}>
                              {i.course}
                              {o.gift && ' (gift)'}
                              {i.seats && ` (${seatCount(i.seats)} for ${o.company ?? 'a company'})`}
                              <span className="block text-caption text-text-secondary">
                                {i.instructor ?? 'Qademy’s own course'} · {money(i.priceMinor, o.currency)}
                                {i.discountMinor > 0 && ` (${money(i.discountMinor, o.currency)} off ${i.sale ? `in the ${i.sale}` : `with ${o.coupon ?? 'a coupon'}`})`}
                                {i.standardPriceMinor !== null && ` (price for ${countryName(o.priceCountry ?? '')}, usually ${money(i.standardPriceMinor, o.currency)})`}
                                {i.sharePct !== null && ` · ${i.sharePct}% to the instructor`}
                                {i.affiliate && ` · ${i.commissionPct}% commission to ${i.affiliate}`}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className={cell}>
                        {o.paymentDetail ?? (o.gateway === 'SANDBOX' ? 'Test checkout' : o.gateway)}
                        {o.gatewayPaymentRef && <span className="block font-mono text-caption break-all text-text-secondary">{o.gatewayPaymentRef}</span>}
                      </td>
                      <td className={cell}>
                        <span className={`rounded-sm px-2 py-0.5 text-caption font-semibold whitespace-nowrap ${STATUS_CLASS[o.status]}`}>{TRANSACTION_STATUS_LABEL[o.status]}</span>
                      </td>
                      <td className={`${num} font-semibold`}>{money(o.totalMinor, o.currency)}</td>
                      <td className={num}>{money(o.taxMinor, o.currency)}</td>
                      <td className={num}>{money(o.instructorsMinor, o.currency)}</td>
                      <td className={num}>{money(o.affiliatesMinor, o.currency)}</td>
                      <td className={num}>{money(o.platformMinor, o.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {t.pages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center gap-3 text-body-sm">
              {t.page > 1 && (
                <Link href={`/admin/transactions?${query(t.page - 1)}`} className={secondaryBtn}>
                  ‹ Newer
                </Link>
              )}
              <span className="text-text-secondary">
                Page {t.page} of {t.pages}
              </span>
              {t.page < t.pages && (
                <Link href={`/admin/transactions?${query(t.page + 1)}`} className={secondaryBtn}>
                  Older ›
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </section>
  );
}
