import { degrees, LineCapStyle, PDFDocument, rgb, type Color, type PDFPage } from 'pdf-lib';
import { rupeesInWords, type InvoicePayment, type InvoiceSnapshot } from '@qademy/shared';
import { ownDirection, pdfFonts, pdfPlain, wrap, type DocFont } from '../certificates/pdf-fonts';

// Brand colours (packages/brand/tokens.json).
export const TEAL = rgb(13 / 255, 107 / 255, 99 / 255);
export const TEAL_DARK = rgb(10 / 255, 82 / 255, 76 / 255);
export const AMBER = rgb(245 / 255, 179 / 255, 49 / 255);
export const INK = rgb(22 / 255, 25 / 255, 29 / 255);
export const MUTED = rgb(91 / 255, 100 / 255, 112 / 255);
export const LINE = rgb(222 / 255, 228 / 255, 232 / 255);
export const MINT = rgb(236 / 255, 246 / 255, 244 / 255);
export const MINT_STRONG = rgb(214 / 255, 236 / 255, 232 / 255);
const GREEN = rgb(22 / 255, 128 / 255, 61 / 255);
const GREEN_SOFT = rgb(220 / 255, 245 / 255, 228 / 255);
const WHITE = rgb(1, 1, 1);

/** The site's address, shown as the watermark and in the footer. */
const SITE = 'qademy.tech';

/** 42288 -> "422.88", 14999900 -> "1,49,999.00" (columns say INR). */
export const amount = (minor: number) => new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100);
export const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
/** 13 December 2026, 6:28 am IST */
const dateTime = (iso: string) =>
  `${longDate(iso)}, ${new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toLowerCase()} IST`;

/** A rectangle with rounded corners; (x, y) is its bottom-left corner, as for pdf-lib's own shapes. */
export function roundedRect(page: PDFPage, x: number, y: number, w: number, h: number, r: number, o: { color?: Color; borderColor?: Color; borderWidth?: number }) {
  const path = `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
  // SVG paths run downwards from their origin, so draw from the top-left corner.
  page.drawSvgPath(path, { x, y: y + h, color: o.color, borderColor: o.borderColor, borderWidth: o.borderWidth ?? 0 });
}

/** The Qademy mark (packages/brand/logos/qademy-mark.svg) at `size` points, bottom-left corner at (x, y). */
export function drawMark(page: PDFPage, x: number, y: number, size: number) {
  const k = size / 64;
  roundedRect(page, x, y, size, size, 15 * k, { color: TEAL });
  // The mark's circle is centred at (29.5, 29.5) from its top-left; its tail runs from (33, 33) to (47.5, 47.5).
  page.drawCircle({ x: x + 29.5 * k, y: y + size - 29.5 * k, size: 14 * k, borderColor: WHITE, borderWidth: 7.5 * k });
  page.drawLine({ start: { x: x + 33 * k, y: y + size - 33 * k }, end: { x: x + 47.5 * k, y: y + size - 47.5 * k }, thickness: 7.5 * k, color: AMBER, lineCap: LineCapStyle.Round });
}

/** A tax invoice or receipt for one paid order, A4 portrait, with how it was paid when `payment` is given. Many courses go on over
 * more pages. */
export async function invoicePdf(inv: InvoiceSnapshot, payment?: InvoicePayment): Promise<Uint8Array> {
  const tax = inv.kind === 'tax-invoice';
  const igst = inv.totals.igstMinor !== undefined;
  const title = tax ? 'Tax invoice' : 'Receipt';
  const doc = await PDFDocument.create();
  doc.setTitle(`${title} ${inv.number}`);
  doc.setAuthor(inv.seller.name);
  doc.setCreator('Qademy');
  // Dated when issued, not when drawn, so the same invoice always gives the same file.
  doc.setCreationDate(new Date(inv.issuedAt));
  doc.setModificationDate(new Date(inv.issuedAt));
  let page: PDFPage = doc.addPage([595.28, 841.89]);
  const W = page.getWidth();
  const H = page.getHeight();
  const { regular, bold, save } = await pdfFonts(doc);
  const left = 48;
  const right = W - 48;
  type TextOptions = { font?: DocFont; size?: number; color?: Color };
  const text = (s: string, x: number, y: number, o: TextOptions = {}) =>
    (o.font ?? regular).draw(page, s, { x, y, size: o.size ?? 10, color: o.color ?? INK });
  const textRight = (s: string, xRight: number, y: number, o: TextOptions = {}) => {
    const f = o.font ?? regular;
    text(s, xRight - f.widthOfTextAtSize(s, o.size ?? 10), y, o);
  };
  const rule = (y: number, color = LINE) => page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.75, color });

  // Header band: brand on the left, title and status on the right, with a teal and amber accent on top.
  const bandTop = H;
  const bandHeight = 112;
  page.drawRectangle({ x: 0, y: bandTop - bandHeight, width: W, height: bandHeight, color: MINT });
  page.drawRectangle({ x: 0, y: bandTop - 6, width: W, height: 6, color: TEAL });
  page.drawRectangle({ x: 0, y: bandTop - 6, width: 120, height: 6, color: AMBER });
  drawMark(page, left, bandTop - 78, 36);
  text('qademy', left + 46, bandTop - 66, { font: bold, size: 24, color: TEAL_DARK });
  text(SITE, left + 47, bandTop - 80, { size: 9, color: MUTED });
  textRight(title.toUpperCase(), right, bandTop - 58, { font: bold, size: 18, color: INK });
  // A "PAID" badge under the title.
  {
    const label = payment?.status === 'Refunded' ? 'REFUNDED' : 'PAID';
    const size = 9;
    const w = bold.widthOfTextAtSize(label, size) + 22;
    roundedRect(page, right - w, bandTop - 86, w, 18, 9, { color: GREEN_SOFT });
    page.drawCircle({ x: right - w + 9, y: bandTop - 77, size: 2.6, color: GREEN });
    text(label, right - w + 15, bandTop - 80.5, { font: bold, size, color: GREEN });
    if (!tax) textRight('Not a tax invoice', right - w - 10, bandTop - 80.5, { size: 8.5, color: MUTED });
  }

  // Seller (left) and invoice details (right).
  let y = bandTop - bandHeight - 30;
  const top = y;
  text('From', left, y, { size: 8, color: MUTED });
  y -= 14;
  text(inv.seller.name, left, y, { font: bold, size: 11 });
  y -= 14;
  for (const l of (inv.seller.address ?? '').split('|').map((s) => s.trim()).filter(Boolean)) {
    text(l, left, y, { color: MUTED, size: 9.5 });
    y -= 12.5;
  }
  if (inv.seller.gstin) {
    text(`GSTIN: ${inv.seller.gstin}`, left, y, { size: 9.5 });
    y -= 12.5;
  }
  if (inv.seller.stateName || inv.seller.stateCode) {
    text(`State: ${[inv.seller.stateName, inv.seller.stateCode && `code ${inv.seller.stateCode}`].filter(Boolean).join(', ')}`, left, y, { size: 9.5 });
    y -= 12.5;
  }
  const details: [string, string][] = [
    [tax ? 'Invoice number' : 'Receipt number', inv.number],
    ['Date', longDate(inv.issuedAt)],
    ...(tax ? ([['Receipt number', inv.receiptNumber]] as [string, string][]) : []),
    ...(tax ? ([['Place of supply', [inv.placeOfSupply.stateName, inv.placeOfSupply.stateCode && `(${inv.placeOfSupply.stateCode})`].filter(Boolean).join(' ') || '-']] as [string, string][]) : []),
  ];
  let dy = top;
  for (const [k, v] of details) {
    text(k, 330, dy, { color: MUTED, size: 9 });
    textRight(v, right, dy, { font: bold, size: 9.5 });
    dy -= 16;
  }
  y = Math.min(y, dy) - 16;

  // Buyer.
  text('Billed to', left, y, { size: 8, color: MUTED });
  y -= 14;
  text(inv.buyer.name, left, y, { font: bold, size: 11 });
  if (inv.buyer.email) {
    y -= 13;
    text(inv.buyer.email, left, y, { color: MUTED, size: 9.5 });
  }
  // A company's (FR-PAY-012).
  for (const l of (inv.buyer.address ?? '').split('\n').filter(Boolean).flatMap((s) => wrap(s, regular, 9.5, 300))) {
    y -= 12.5;
    text(l, left, y, { color: MUTED, size: 9.5 });
  }
  if (inv.buyer.gstin) {
    y -= 12.5;
    text(`GSTIN: ${inv.buyer.gstin}`, left, y, { size: 9.5 });
    y -= 12.5;
    text(`State: ${inv.buyer.stateName ?? ''}, code ${inv.buyer.stateCode ?? ''}`, left, y, { size: 9.5 });
  }
  y -= 30;

  // Lines. Columns: description, then numbers right-aligned at these edges.
  type Line = InvoiceSnapshot['lines'][number];
  const cols = tax
    ? [
        { head: 'SAC', at: 288, get: (l: Line) => l.sac ?? '' },
        { head: 'Taxable value', at: 368, get: (l: Line) => amount(l.taxableMinor) },
        ...(igst
          ? [{ head: `IGST ${inv.ratePct}%`, at: 452, get: (l: Line) => amount(l.igstMinor ?? 0) }]
          : [
              { head: `CGST ${inv.ratePct / 2}%`, at: 424, get: (l: Line) => amount(l.cgstMinor) },
              { head: `SGST ${inv.ratePct / 2}%`, at: 480, get: (l: Line) => amount(l.sgstMinor) },
            ]),
        { head: 'Amount', at: right - 10, get: (l: Line) => amount(l.amountMinor) },
      ]
    : [{ head: 'Amount', at: right - 10, get: (l: Line) => amount(l.amountMinor) }];
  const descWidth = (tax ? 252 : right - 140) - (left + 28);
  const lineHead = () => {
    roundedRect(page, left, y - 8, right - left, 26, 6, { color: TEAL });
    text('#', left + 10, y, { font: bold, size: 9, color: WHITE });
    text('Description', left + 28, y, { font: bold, size: 9, color: WHITE });
    for (const c of cols) textRight(c.head, c.at, y, { font: bold, size: 9, color: WHITE });
    y -= 28;
  };
  /** Start another page when the next `height` points would run into the footer. */
  const ensure = (height: number): boolean => {
    if (y - height >= 80) return false;
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: TEAL });
    page.drawRectangle({ x: 0, y: H - 6, width: 120, height: 6, color: AMBER });
    text(`${title} ${inv.number}, continued`, left, H - 40, { font: bold, size: 10, color: TEAL_DARK });
    y = H - 76;
    return true;
  };
  lineHead();
  inv.lines.forEach((l, i) => {
    const desc = wrap(`Online course: ${ownDirection(l.description)}`, regular, 9.5, descWidth);
    if (ensure((Math.max(1, desc.length) - 1) * 12 + 9)) lineHead();
    text(String(i + 1), left + 10, y, { size: 9.5, color: MUTED });
    desc.forEach((d, j) => text(d, left + 28, y - j * 12, { size: 9.5 }));
    for (const c of cols) textRight(c.get(l), c.at, y, { size: 9.5 });
    const bottom = y - (Math.max(1, desc.length) - 1) * 12 - 9;
    rule(bottom);
    y = bottom - 17;
  });

  // Totals, on the right; the total paid in a tinted box, with the amount in words.
  y -= 8;
  ensure((tax ? 56 : 0) + 58);
  const totalsLeft = 330;
  const sub = (label: string, value: string) => {
    text(label, totalsLeft + 12, y, { size: 9.5, color: MUTED });
    textRight(value, right - 10, y, { size: 9.5 });
    y -= 16;
  };
  if (tax) {
    sub('Taxable value', amount(inv.totals.taxableMinor));
    if (igst) sub(`IGST at ${inv.ratePct}%`, amount(inv.totals.igstMinor!));
    else {
      sub(`CGST at ${inv.ratePct / 2}%`, amount(inv.totals.cgstMinor));
      sub(`SGST at ${inv.ratePct / 2}%`, amount(inv.totals.sgstMinor));
    }
    y -= 8; // room above the total's box
  }
  roundedRect(page, totalsLeft, y - 11, right - totalsLeft, 30, 8, { color: MINT_STRONG });
  text(`Total paid (${inv.currency})`, totalsLeft + 12, y, { font: bold, size: 11, color: TEAL_DARK });
  textRight(amount(inv.totals.amountMinor), right - 10, y, { font: bold, size: 13, color: TEAL_DARK });
  y -= 34;
  if (inv.currency === 'INR') {
    for (const l of wrap(`Amount in words: ${rupeesInWords(inv.totals.amountMinor)}`, regular, 9, right - left)) {
      text(l, left, y, { size: 9, color: MUTED });
      y -= 12;
    }
  }
  if (inv.paidWith && !payment) {
    text(`Paid with: ${inv.paidWith}`, left, y, { size: 9, color: MUTED });
    y -= 12;
  }

  // Payment details: two columns of label and value in a rounded box with a teal edge.
  if (payment) {
    const rows: [string, string][] = [
      ['Status', payment.status],
      ['Paid on', payment.paidAt ? dateTime(payment.paidAt) : '-'],
      ['Amount paid', `${payment.currency} ${amount(payment.amountMinor)}`],
      ['Payment method', payment.method ?? 'Not recorded'],
      ['Payment ID', payment.paymentId ?? '-'],
      ['Gateway order ID', payment.gatewayOrderId ?? '-'],
      ['Processed by', payment.processedBy],
    ];
    const half = Math.ceil(rows.length / 2);
    ensure(14 + 14 + half * 27);
    y -= 14;
    const colX = [left + 18, left + (right - left) / 2 + 8];
    const boxHeight = 30 + half * 27;
    const boxBottom = y - boxHeight + 16;
    roundedRect(page, left, boxBottom, right - left, boxHeight, 10, { color: MINT, borderColor: MINT_STRONG, borderWidth: 0.75 });
    page.drawRectangle({ x: left, y: boxBottom + 10, width: 3, height: boxHeight - 20, color: TEAL });
    text('Payment details', left + 18, y, { font: bold, size: 10.5, color: TEAL_DARK });
    y -= 22;
    rows.forEach(([label, value], i) => {
      const x = colX[i < half ? 0 : 1];
      const ry = y - (i % half) * 27;
      text(label, x, ry, { size: 8, color: MUTED });
      // Shrink long values (payment IDs) to fit rather than cut them; cut only what still does not fit at 7 pt.
      const maxW = (right - left) / 2 - 30;
      let v = pdfPlain(value);
      let size = 9.5;
      while (size > 7 && bold.widthOfTextAtSize(v, size) > maxW) size -= 0.5;
      if (bold.widthOfTextAtSize(v, size) > maxW) {
        while (v.length > 4 && bold.widthOfTextAtSize(`${v}...`, size) > maxW) v = v.slice(0, -1);
        v = `${v}...`;
      }
      text(v, x, ry - 12, { font: bold, size, color: label === 'Status' ? GREEN : INK });
    });
    y = boxBottom - 8;
  }

  // Notes.
  y -= 14;
  const notes = tax
    ? [
        'Prices include GST. Tax is not payable on reverse charge.',
        `Supply of online educational services (SAC ${inv.lines[0]?.sac ?? ''}).`,
        'This is a computer-generated invoice and needs no signature.',
      ]
    : ['Prices include all taxes. This receipt confirms your payment; it is not a tax invoice.', 'This is a computer-generated receipt and needs no signature.'];
  ensure((notes.length - 1) * 12);
  for (const n of notes) {
    text(n, left, y, { size: 8.5, color: MUTED });
    y -= 12;
  }

  finishPages(doc, regular, bold, 'Thank you for learning with Qademy!');
  return save();
}

/** On every page: the footer (a closing line, the site, and the accent bar again) and the watermark. */
export function finishPages(doc: PDFDocument, regular: DocFont, bold: DocFont, thanks: string): void {
  const pages = doc.getPages();
  for (const [n, page] of pages.entries()) {
    const W = page.getWidth();
    const H = page.getHeight();
    const [left, right] = [48, W - 48];
    const centred = (s: string, y: number, font: DocFont, size: number, color: Color) => font.draw(page, s, { x: (W - font.widthOfTextAtSize(s, size)) / 2, y, size, color });
    if (pages.length > 1) {
      const label = `Page ${n + 1} of ${pages.length}`;
      regular.draw(page, label, { x: right - regular.widthOfTextAtSize(label, 9), y: 54, size: 9, color: MUTED });
    }
    page.drawLine({ start: { x: left, y: 74 }, end: { x: right, y: 74 }, thickness: 0.75, color: LINE });
    centred(thanks, 54, bold, 11, TEAL);
    centred(SITE, 38, regular, 9, MUTED);
    page.drawRectangle({ x: 0, y: 0, width: W, height: 6, color: TEAL });
    page.drawRectangle({ x: W - 120, y: 0, width: 120, height: 6, color: AMBER });

    // Watermark, drawn last so the boxes do not hide it, and faint enough to read through: the site's address repeated
    // across the whole page in staggered diagonal rows.
    {
      const size = 20;
      const rad = (35 * Math.PI) / 180;
      const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
      const step = bold.widthOfTextAtSize(SITE, size) + 56; // along a row
      const rowGap = 74; // between rows
      const reach = Math.hypot(W, H);
      for (let j = -Math.ceil(reach / rowGap); j <= Math.ceil(reach / rowGap); j++) {
        const shift = (j % 2) * (step / 2); // every other row starts half a step along, like bricks
        for (let i = -Math.ceil(reach / step); i <= Math.ceil(reach / step); i++) {
          // Rows run along the 35-degree slant; step across them at a right angle. Start from the page centre.
          const along = i * step + shift;
          const across = j * rowGap;
          const x = W / 2 + along * cos - across * sin;
          const y = H / 2 + along * sin + across * cos;
          if (x < -step || x > W + 20 || y < -step || y > H + 20) continue;
          page.drawText(SITE, { x, y, size, font: bold.latin, color: TEAL, opacity: 0.075, rotate: degrees(35) });
        }
      }
    }
  }
}
