import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatInZone, seatCount, type OrderSummary } from '@qademy/shared';
import { getOrders } from '@/lib/learning';
import { getSessionUser, getTimeZone } from '@/lib/session';
import { getT } from '@/lib/i18n';
import { dated } from '@/lib/counts';

export async function generateMetadata() {
  const t = await getT();
  return { title: t('Purchases') };
}

const money = (minor: number, currency: string) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);
/** In the person's time zone (FR-ACC-007). */
const date = (iso: string, tz: string) => formatInZone(iso, 'date', tz);

const STATUS: Record<OrderSummary['status'], { label: string; className: string }> = {
  PAID: { label: 'Paid', className: 'bg-success-50 text-success-600' },
  PENDING: { label: 'Not completed', className: 'bg-bg-muted text-text' },
  FAILED: { label: 'Payment failed', className: 'bg-danger-50 text-danger-600' },
  REFUNDED: { label: 'Refunded', className: 'bg-bg-muted text-text' },
  PARTIALLY_REFUNDED: { label: 'Partly refunded', className: 'bg-bg-muted text-text' },
};

/** The learner's orders: what they bought, when, for how much, the receipt number, and the invoice to download (FR-PAY-001, FR-DSH-003). */
export default async function PurchasesPage() {
  const t = await getT();
  const tz = await getTimeZone();
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/purchases');
  const orders = await getOrders();

  return (
    <section className="mx-auto max-w-page px-4 py-8 md:px-6 md:py-12">
      <h1 className="font-display text-h1">{t('Purchases')}</h1>
      <p className="mt-2 text-body-lg text-text-secondary">{t('Courses, gifts and subscriptions you have bought, with their receipts and invoices. Prices include GST.')}</p>
      {orders?.some((o) => o.gift && o.status === 'PAID') && (
        <Link href="/gifts" className="mt-3 inline-block text-body font-semibold text-primary underline underline-offset-2">
          {t('See your gifts')}
        </Link>
      )}

      {orders === null ? (
        <p className="mt-8 text-body text-text-secondary">{t('We couldn’t load your purchases just now. Please try again in a moment.')}</p>
      ) : orders.length === 0 ? (
        <div className="mt-8 rounded-xl border border-border bg-bg-subtle p-8 text-center">
          <p className="font-display text-h4">{t('No purchases yet')}</p>
          <p className="mt-2 text-body text-text-secondary">{t('Courses you buy will show up here with their receipts.')}</p>
          <Link href="/courses" className="mt-5 inline-flex h-11 items-center rounded-md bg-primary px-6 text-button text-on-primary hover:bg-primary-hover">
            {t('Browse courses')}
          </Link>
        </div>
      ) : (
        <div className="relative mt-8 overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[56rem] text-left text-body-sm">
            <thead className="bg-bg-subtle text-label text-text-secondary">
              <tr>
                <th scope="col" className="px-4 py-3">{t('Date')}</th>
                <th scope="col" className="px-4 py-3">{t('Course')}</th>
                <th scope="col" className="px-4 py-3 text-right">{t('Amount')}</th>
                <th scope="col" className="px-4 py-3">{t('Paid with')}</th>
                <th scope="col" className="px-4 py-3">{t('Receipt')}</th>
                <th scope="col" className="px-4 py-3">{t('Status')}</th>
                <th scope="col" className="px-4 py-3">
                  <span className="sr-only">{t('Invoice')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-t border-border">
                  <td className="px-4 py-3 whitespace-nowrap">{dated(t, date(o.paidAt ?? o.createdAt, tz))}</td>
                  <td className="px-4 py-3">
                    {o.subscription && (
                      <Link href="/subscribe" className="block font-semibold text-text hover:underline">
                        {o.subscription.title}
                        {o.subscription.startsAt && o.subscription.endsAt && (
                          <span className="block text-caption font-normal text-text-secondary">
                            {t('{startsAt} to {endsAt}', { startsAt: dated(t, date(o.subscription.startsAt, tz)), endsAt: dated(t, date(o.subscription.endsAt, tz)) })}
                          </span>
                        )}
                      </Link>
                    )}
                    {o.gift && <span className="block text-caption break-all text-text-secondary">{t('Gift')}{o.gift.to && t(' for {to}', { to: o.gift.to })}</span>}
                    {o.company && <span className="block text-caption break-words text-text-secondary">{t('For {company}', { company: o.company })}</span>}
                    {o.items.map((i) => (
                      <Link key={i.slug} href={o.status === 'PAID' ? (o.gift ? '/gifts' : o.company ? '/business' : `/learn/${i.slug}`) : `/courses/${i.slug}`} className="block font-semibold text-text hover:underline">
                        {i.title}
                        {i.seats && ` (${seatCount(i.seats)})`}
                      </Link>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {money(o.totalMinor, o.currency)}
                    {o.coupon && (
                      <span className="block text-caption text-success-600">
                        {t('{discountMinor} off with {code}', { discountMinor: money(o.coupon.discountMinor, o.currency), code: o.coupon.code })}
                      </span>
                    )}
                    {o.taxMinor > 0 && <span className="block text-caption text-text-secondary">{t('incl. GST {taxMinor}', { taxMinor: money(o.taxMinor, o.currency) })}</span>}
                  </td>
                  <td className="px-4 py-3">{o.paymentDetail ?? '—'}</td>
                  <td className="px-4 py-3 font-mono text-caption">{o.invoiceNumber ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-sm px-2 py-0.5 text-caption font-semibold ${STATUS[o.status].className}`}>{t(STATUS[o.status].label)}</span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {o.invoiceKind && (
                      <a
                        href={`/purchases/${o.id}/invoice`}
                        download
                        aria-label={t(o.invoiceKind === 'tax-invoice' ? 'Download invoice {number} (PDF)' : 'Download receipt {number} (PDF)', { number: o.invoiceNumber ?? '' })}
                        className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover"
                      >
                        {o.invoiceKind === 'tax-invoice' ? t('Invoice') : t('Receipt')}{' '}{t('(PDF)')}
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
