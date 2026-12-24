import type { Prisma } from '@qademy/db';
import { GST_STATES, DOCUMENT_TIME_ZONE, financialYear, formatInZone, gstFromInclusive, isGstin, taxInvoiceNumber, type InvoiceLine, type InvoiceSnapshot, subscriptionTitle, type SubscriptionPlan } from '@qademy/shared';

/**
 * The seller on invoices, from the environment (FR-PAY-004):
 *   SELLER_LEGAL_NAME, SELLER_ADDRESS (lines separated by "|"), SELLER_STATE_NAME, SELLER_GSTIN,
 *   GST_RATE_PCT (default 18), INVOICE_SAC (default 999293).
 * With a valid SELLER_GSTIN, paid orders get tax invoices; the state code is the GSTIN's first two digits.
 */
export function sellerSettings() {
  const gstin = (process.env.SELLER_GSTIN ?? '').trim().toUpperCase();
  // A blank setting would read as 0 (Number('') is 0) and silently drop GST, so only a written number counts.
  const rateText = (process.env.GST_RATE_PCT ?? '').trim();
  const rate = rateText === '' ? 18 : Number(rateText);
  return {
    legalName: (process.env.SELLER_LEGAL_NAME ?? '').trim() || 'Qademy',
    address: (process.env.SELLER_ADDRESS ?? '').trim() || null,
    stateName: (process.env.SELLER_STATE_NAME ?? '').trim() || null,
    gstin: isGstin(gstin) ? gstin : null,
    ratePct: Number.isFinite(rate) && rate >= 0 && rate <= 28 ? rate : 18,
    sac: (process.env.INVOICE_SAC ?? '').trim() || '999293',
  };
}

type OrderForInvoice = {
  id: string;
  totalMinor: number;
  currency: string;
  invoiceNumber: string | null;
  paymentDetail: string | null;
  paidAt: Date | null;
  user: { name: string; email: string };
  /** The coupon used (FR-PAY-005), if any. */
  coupon?: { code: string } | null;
  /** A subscription payment (FR-PAY-008), which has no items. */
  subscriptionPeriod?: { plan: SubscriptionPlan; startsAt: Date | null; endsAt: Date | null } | null;
  /** A course bought for someone else (FR-PAY-010): the line says so, never for whom. */
  gift?: { orderId: string } | null;
  /** The company it is for (FR-PAY-012): the invoice is in its name. */
  company?: { name: string; address: string | null; gstin: string | null } | null;
  items: { priceMinor: number; discountMinor?: number; seats?: number | null; course: { title: string }; sale?: { name: string } | null }[];
};

/**
 * Issue the invoice for a paid order, inside the transaction that marks it paid (or, for orders paid before invoices
 * existed, when it is first downloaded). Tax invoices take the next number of the financial year.
 */
export async function issueInvoice(tx: Prisma.TransactionClient, order: OrderForInvoice): Promise<InvoiceSnapshot> {
  const s = sellerSettings();
  const issuedAt = order.paidAt ?? new Date();
  const taxed = !!s.gstin;
  const stateCode = s.gstin?.slice(0, 2) ?? null;
  const { company } = order;
  const buyerState = company?.gstin?.slice(0, 2) ?? null;
  // GST law: IGST when the place of supply is another state than the seller's.
  const igst = taxed && !!buyerState && buyerState !== stateCode;
  const lines: InvoiceLine[] = order.items.map((i) => {
    const both = gstFromInclusive(i.priceMinor, taxed ? s.ratePct : 0);
    const gst = igst ? { taxableMinor: both.taxableMinor, cgstMinor: 0, sgstMinor: 0, igstMinor: both.cgstMinor + both.sgstMinor } : both;
    // GST is on what was paid, after the coupon; the line says which coupon it was.
    const discountMinor = i.discountMinor ?? 0;
    const each = i.seats ? (i.priceMinor / i.seats / 100).toLocaleString('en-IN') : '';
    const title = `${i.course.title}${order.gift ? ', a gift' : i.seats ? `, ${i.seats === 1 ? '1 seat' : `${i.seats} seats at INR ${each} each`}` : ''}`;
    const description = discountMinor && i.sale
      ? `${title} (in the ${i.sale.name})`
      : discountMinor && order.coupon
        ? `${title} (with coupon ${order.coupon.code})`
        : title;
    return { description, sac: taxed ? s.sac : null, amountMinor: i.priceMinor, ...(discountMinor ? { discountMinor } : {}), ...gst };
  });
  const period = order.subscriptionPeriod;
  if (period) {
    const day = (d: Date) => formatInZone(d, 'date', DOCUMENT_TIME_ZONE);
    const dates = period.startsAt && period.endsAt ? ` (${day(period.startsAt)} to ${day(period.endsAt)})` : '';
    lines.push({ description: `${subscriptionTitle(period.plan)}${dates}`, sac: taxed ? s.sac : null, amountMinor: order.totalMinor, ...gstFromInclusive(order.totalMinor, taxed ? s.ratePct : 0) });
  }
  const sum = (k: keyof Pick<InvoiceLine, 'amountMinor' | 'taxableMinor' | 'cgstMinor' | 'sgstMinor'>) => lines.reduce((t, l) => t + l[k], 0);
  let number = order.invoiceNumber ?? order.id;
  if (taxed) {
    const fy = financialYear(issuedAt);
    const counter = await tx.invoiceCounter.upsert({ where: { financialYear: fy }, create: { financialYear: fy, last: 1 }, update: { last: { increment: 1 } } });
    number = taxInvoiceNumber(fy, counter.last);
  }
  return {
    version: 1,
    kind: taxed ? 'tax-invoice' : 'receipt',
    number,
    receiptNumber: order.invoiceNumber ?? order.id,
    issuedAt: issuedAt.toISOString(),
    currency: order.currency,
    seller: { name: s.legalName, address: s.address, gstin: s.gstin, stateName: s.stateName, stateCode },
    buyer: company
      ? { name: company.name, email: order.user.email, address: company.address, gstin: company.gstin, stateCode: buyerState, stateName: buyerState && GST_STATES[buyerState] }
      : { name: order.user.name, email: order.user.email },
    // Without a GSTIN the buyer gives no state at checkout, so the place of supply is the seller's state (CGST and SGST).
    placeOfSupply: buyerState && taxed ? { stateName: GST_STATES[buyerState] ?? null, stateCode: buyerState } : { stateName: s.stateName, stateCode },
    ratePct: taxed ? s.ratePct : 0,
    lines,
    totals: { amountMinor: sum('amountMinor'), taxableMinor: sum('taxableMinor'), cgstMinor: sum('cgstMinor'), sgstMinor: sum('sgstMinor'), ...(igst ? { igstMinor: lines.reduce((t, l) => t + (l.igstMinor ?? 0), 0) } : {}) },
    paidWith: order.paymentDetail,
  };
}
