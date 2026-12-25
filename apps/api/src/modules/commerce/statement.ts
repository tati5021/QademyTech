import { PDFDocument, type Color, type PDFPage } from 'pdf-lib';
import { DOCUMENT_TIME_ZONE, formatInZone, monthLabel, SALE_KIND_LABEL, type EarningsPayout, type CommissionRow, type EarningsSale, type EarningsStatement, type SubscriptionEarningRow } from '@qademy/shared';
import { csvCell } from '../../csv';
import { ownDirection, pdfFonts, wrap, type DocFont } from '../certificates/pdf-fonts';
import { AMBER, amount, drawMark, finishPages, INK, LINE, longDate, MINT, MINT_STRONG, MUTED, roundedRect, TEAL, TEAL_DARK } from './invoice-pdf';

const day = (iso: string) => formatInZone(iso, 'date', DOCUMENT_TIME_ZONE);
type Entry =
  | { at: string; sale: EarningsSale; learning?: undefined; commission?: undefined; payout?: undefined }
  | { at: string; learning: SubscriptionEarningRow; sale?: undefined; commission?: undefined; payout?: undefined }
  | { at: string; commission: CommissionRow; sale?: undefined; learning?: undefined; payout?: undefined }
  | { at: string; payout: EarningsPayout; sale?: undefined; learning?: undefined; commission?: undefined };
/** "C Essentials: 12 learning days of subscribers" (FR-PAY-008) */
const learningText = (l: SubscriptionEarningRow, course = l.course) => `${course}: ${l.learningDays} learning ${l.learningDays === 1 ? 'day' : 'days'} of subscribers`;

/** "C Essentials (sale from your link)" (FR-PAY-011) */
const commissionText = (c: CommissionRow, course = c.course) => `${course} (sale from your link)`;

/** The sales, subscription earnings, commissions and payouts of the month together, oldest first. */
const entries = (s: EarningsStatement): Entry[] =>
  [...s.sales.map((sale): Entry => ({ at: sale.paidAt, sale })), ...s.subscriptions.map((learning): Entry => ({ at: learning.earnedAt, learning })), ...s.commissions.map((commission): Entry => ({ at: commission.paidAt, commission })), ...s.payouts.map((payout): Entry => ({ at: payout.paidAt!, payout }))].sort((a, b) =>
    a.at.localeCompare(b.at),
  );
const inr = (minor: number) => `INR ${amount(minor)}`;
/** "Payout to Bank account ••••6789 (HDFC0001234): INR 1.65 TDS withheld, INR 1,648.35 sent" */
const payoutText = (p: EarningsPayout) =>
  `Payout${p.destination ? ` to ${p.destination}` : ''}${p.tdsMinor ? `: ${inr(p.tdsMinor)} TDS withheld, ${inr(p.netMinor)} sent` : ''}`;
/** Payout labels are masked with bullets; stars keep them in the same font as the digits after them. */
const forPdf = (t: string) => t.replace(/[•●]/g, '*');

/** The statement as CSV: the opening balance, each sale and payout with the balance after it, and the closing balance. */
export function statementCsv(s: EarningsStatement): string {
  const rupees = (minor: number) => (minor / 100).toFixed(2); // plain numbers, so a spreadsheet can add them up
  const row = (c: { date?: string; type: string; what: string; kind?: string; share?: string; price?: string; gst?: string; earned?: string; paid?: string; balance: number }) =>
    [csvCell(c.date), csvCell(c.type), csvCell(c.what), csvCell(c.kind), c.share, c.price, c.gst, c.earned, c.paid, rupees(c.balance)].map((v) => v ?? '').join(',');
  const month = monthLabel(s.month);
  let balance = s.openingMinor;
  const lines = entries(s).map((e) => {
    if (e.sale) {
      balance += e.sale.earnedMinor;
      return row({
        date: day(e.at),
        type: 'Sale',
        what: e.sale.course,
        kind: SALE_KIND_LABEL[e.sale.kind],
        share: String(e.sale.sharePct),
        price: rupees(e.sale.priceMinor),
        gst: rupees(e.sale.taxMinor),
        earned: rupees(e.sale.earnedMinor),
        balance,
      });
    }
    if (e.learning) {
      balance += e.learning.amountMinor;
      return row({ date: day(e.at), type: 'Subscriptions', what: learningText(e.learning), earned: rupees(e.learning.amountMinor), balance });
    }
    if (e.commission) {
      const c = e.commission;
      balance += c.earnedMinor;
      return row({ date: day(e.at), type: 'Commission', what: commissionText(c), share: String(c.pct), price: rupees(c.priceMinor), gst: rupees(c.taxMinor), earned: rupees(c.earnedMinor), balance });
    }
    balance -= e.payout.amountMinor;
    return row({ date: day(e.at), type: 'Payout', what: payoutText(e.payout), paid: rupees(e.payout.amountMinor), balance });
  });
  const head = ['Date (India)', 'Type', 'Description', 'Kind of sale', 'Your share (%)', 'Price (INR)', 'GST (INR)', 'Earned (INR)', 'Paid out (INR)', 'Balance (INR)'];
  return `\uFEFF${[
    head.map(csvCell).join(','),
    row({ type: 'Opening balance', what: month, balance: s.openingMinor }),
    ...lines,
    row({ type: s.open ? 'Balance so far' : 'Closing balance', what: month, balance: s.closingMinor }),
  ].join('\r\n')}\r\n`;
}

/** The statement as a PDF, A4 portrait, in the style of the invoices. A busy month goes on over more pages. */
export async function statementPdf(s: EarningsStatement): Promise<Uint8Array> {
  const month = monthLabel(s.month);
  const doc = await PDFDocument.create();
  doc.setTitle(`Earnings statement, ${month}`);
  doc.setAuthor(s.payer.name);
  doc.setCreator('Qademy');
  doc.setCreationDate(new Date(s.issuedAt));
  doc.setModificationDate(new Date(s.issuedAt));
  const { regular, bold, save } = await pdfFonts(doc);
  const [W, H] = [595.28, 841.89];
  const [left, right] = [48, W - 48];
  let page: PDFPage = doc.addPage([W, H]);
  type Style = { font?: DocFont; size?: number; color?: Color };
  const text = (t: string, x: number, at: number, o: Style = {}) =>
    (o.font ?? regular).draw(page, forPdf(t), { x, y: at, size: o.size ?? 9, color: o.color ?? INK });
  const textRight = (t: string, x: number, at: number, o: Style = {}) => text(t, x - (o.font ?? regular).widthOfTextAtSize(forPdf(t), o.size ?? 9), at, o);

  // Header band, as on invoices.
  page.drawRectangle({ x: 0, y: H - 112, width: W, height: 112, color: MINT });
  page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: TEAL });
  page.drawRectangle({ x: 0, y: H - 6, width: 120, height: 6, color: AMBER });
  drawMark(page, left, H - 78, 36);
  text('qademy', left + 46, H - 66, { font: bold, size: 24, color: TEAL_DARK });
  text('qademy.tech', left + 47, H - 80, { color: MUTED });
  textRight('EARNINGS STATEMENT', right, H - 58, { font: bold, size: 16 });
  textRight(s.open ? `${month}, so far` : month, right, H - 78, { font: bold, size: 11, color: TEAL_DARK });

  // Who pays (left) and who earned (right).
  const party = (x: number, heading: string, name: string, more: string[]): number => {
    let at = H - 142;
    text(heading, x, at, { size: 8, color: MUTED });
    for (const l of wrap(name, bold, 11, 227)) text(l, x, (at -= 14), { font: bold, size: 11 });
    for (const m of more) for (const l of wrap(m, regular, 9, 227)) text(l, x, (at -= 12.5), { color: MUTED });
    return at;
  };
  const address = (s.payer.address ?? '')
    .split('|')
    .map((l) => l.trim())
    .filter(Boolean);
  let y = Math.min(
    party(left, 'From', s.payer.name, [...address, ...(s.payer.gstin ? [`GSTIN: ${s.payer.gstin}`] : [])]),
    party(320, s.affiliateOnly ? 'Affiliate' : 'Instructor', s.instructor.name, [s.instructor.email, `Statement made on ${longDate(s.issuedAt)}`]),
  );

  // The month in four numbers.
  y -= 74;
  roundedRect(page, left, y, right - left, 50, 8, { color: MINT, borderColor: MINT_STRONG, borderWidth: 0.75 });
  const boxes: [string, number][] = [
    ['Opening balance', s.openingMinor],
    ['Earned', s.earnedMinor],
    ['Paid out', s.paidMinor],
    [s.open ? 'Balance so far' : 'Closing balance', s.closingMinor],
  ];
  boxes.forEach(([label, value], i) => {
    const x = left + 14 + (i * (right - left)) / 4;
    text(label, x, y + 31, { size: 8.5, color: MUTED });
    text(`INR ${amount(value)}`, x, y + 13, { font: bold, size: 10.5, color: i === 3 ? TEAL_DARK : INK });
  });
  y -= 34;

  // Sales and payouts. Numbers are right-aligned at these edges.
  const col = { date: left + 10, what: left + 76, share: 350, price: 418, gst: 474, amount: right - 10 };
  const head = () => {
    roundedRect(page, left, y - 8, right - left, 26, 6, { color: TEAL });
    const style: Style = { font: bold, color: MINT };
    text('Date', col.date, y, style);
    text('Sale or payout', col.what, y, style);
    textRight('Share', col.share, y, style);
    textRight('Price', col.price, y, style);
    textRight('GST', col.gst, y, style);
    textRight('Amount', col.amount, y, style);
    y -= 28;
  };
  /** Start another page when the next `height` points would run into the footer. */
  const ensure = (height: number): boolean => {
    if (y - height >= 84) return false;
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: TEAL });
    page.drawRectangle({ x: 0, y: H - 6, width: 120, height: 6, color: AMBER });
    text(`Earnings statement, ${month}, continued`, left, H - 40, { font: bold, size: 10, color: TEAL_DARK });
    y = H - 76;
    return true;
  };
  head();
  const all = entries(s);
  if (!all.length) {
    text('No sales or payouts in this month.', col.date, y, { color: MUTED });
    y -= 20;
  }
  for (const e of all) {
    const what = e.sale ? `${ownDirection(e.sale.course)}${e.sale.kind === 'STANDARD' ? '' : ` (${SALE_KIND_LABEL[e.sale.kind]})`}` : e.learning ? learningText(e.learning, ownDirection(e.learning.course)) : e.commission ? commissionText(e.commission, ownDirection(e.commission.course)) : payoutText(e.payout);
    const lines = wrap(forPdf(what), regular, 9, col.share - 36 - col.what);
    const height = (Math.max(1, lines.length) - 1) * 11.5 + 9;
    if (ensure(height)) head();
    text(day(e.at), col.date, y, { color: MUTED });
    lines.forEach((l, i) => text(l, col.what, y - i * 11.5));
    if (e.sale) {
      textRight(`${e.sale.sharePct}%`, col.share, y);
      textRight(amount(e.sale.priceMinor), col.price, y);
      textRight(amount(e.sale.taxMinor), col.gst, y);
      textRight(amount(e.sale.earnedMinor), col.amount, y, { font: bold });
    } else if (e.commission) {
      textRight(`${e.commission.pct}%`, col.share, y);
      textRight(amount(e.commission.priceMinor), col.price, y);
      textRight(amount(e.commission.taxMinor), col.gst, y);
      textRight(amount(e.commission.earnedMinor), col.amount, y, { font: bold });
    } else if (e.learning) {
      textRight(amount(e.learning.amountMinor), col.amount, y, { font: bold });
    } else {
      textRight(`-${amount(e.payout.amountMinor)}`, col.amount, y, { font: bold });
    }
    page.drawLine({ start: { x: left, y: y - height }, end: { x: right, y: y - height }, thickness: 0.75, color: LINE });
    y -= height + 16;
  }

  const notes = [
    s.affiliateOnly ? 'Amounts are in Indian rupees; payouts are shown with a minus sign.' : 'Amounts are in Indian rupees. You earn your share of the price after GST; payouts are shown with a minus sign.',
    s.tdsMinor
      ? `Dates are in India time. This statement is not a tax invoice. Payouts are shown before TDS; INR ${amount(s.tdsMinor)} of them was withheld as TDS against your PAN.`
      : 'Dates are in India time. This statement is not a tax invoice, and no tax has been deducted in it.',
    ...(s.subscriptions.length ? ['Subscription income is shared between courses by the days subscribers learned in them in the month.'] : []),
    ...(s.commissions.length ? ['Commission is a percentage of the price after GST of sales from your affiliate links.'] : []),
    ...(s.open ? ['This month is not over yet, so its statement can still change.'] : []),
  ];
  y -= 4;
  ensure(notes.length * 12);
  for (const n of notes) {
    text(n, left, y, { size: 8.5, color: MUTED });
    y -= 12;
  }
  finishPages(doc, regular, bold, s.affiliateOnly ? 'Thank you for sharing Qademy!' : 'Thank you for teaching with Qademy!');
  return save();
}
