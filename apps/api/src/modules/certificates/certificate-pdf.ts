import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import type { CertificateView } from '@qademy/shared';

const TEAL = rgb(13 / 255, 107 / 255, 99 / 255);
const INK = rgb(22 / 255, 25 / 255, 29 / 255);
const MUTED = rgb(91 / 255, 100 / 255, 112 / 255);
const LINE = rgb(207 / 255, 226 / 255, 224 / 255);

/**
 * Text the PDF's standard fonts can draw (Windows-1252): typographic quotes and dashes become their plain forms, and
 * any other character outside that set becomes "?", so a name in another script never breaks the download.
 */
export function pdfSafe(text: string): string {
  return text
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”‟]/g, '"')
    .replace(/[–—−]/g, '-')
    .replace(/[›»]/g, '>')
    .replace(/…/g, '...')
    .replace(/[  ]/g, ' ')
    .replace(/[^\x20-\x7E¡-ÿ]/g, '?');
}

/** Draw `text` centred on the page at height y, shrinking it to fit `maxWidth`. */
function centred(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = INK, maxWidth = page.getWidth() - 160) {
  const safe = pdfSafe(text);
  let s = size;
  while (s > 10 && font.widthOfTextAtSize(safe, s) > maxWidth) s -= 1;
  const width = font.widthOfTextAtSize(safe, s);
  page.drawText(safe, { x: (page.getWidth() - width) / 2, y, size: s, font, color });
}

/** A certificate of completion, A4 landscape, in the Qademy colours. */
export async function certificatePdf(c: CertificateView, verifyUrl: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(`Certificate of completion: ${c.courseTitle}`));
  doc.setAuthor('Qademy');
  doc.setSubject(pdfSafe(`${c.learnerName} completed ${c.courseTitle}`));
  doc.setCreator('Qademy');
  const page = doc.addPage([841.89, 595.28]); // A4 landscape, in points
  const { width, height } = page.getSize();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Frame and header band.
  page.drawRectangle({ x: 24, y: 24, width: width - 48, height: height - 48, borderColor: TEAL, borderWidth: 3 });
  page.drawRectangle({ x: 34, y: 34, width: width - 68, height: height - 68, borderColor: LINE, borderWidth: 1 });
  page.drawRectangle({ x: 34, y: height - 110, width: width - 68, height: 76, color: TEAL });
  centred(page, 'qademy', height - 84, bold, 30, rgb(1, 1, 1));

  const issued = new Date(c.issuedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  centred(page, 'CERTIFICATE OF COMPLETION', height - 165, bold, 22, TEAL);
  centred(page, 'This certifies that', height - 210, regular, 14, MUTED);
  centred(page, c.learnerName, height - 255, bold, 34);
  page.drawLine({ start: { x: width / 2 - 200, y: height - 268 }, end: { x: width / 2 + 200, y: height - 268 }, thickness: 1, color: LINE });
  centred(page, 'has successfully completed the course', height - 300, regular, 14, MUTED);
  centred(page, c.courseTitle, height - 340, bold, 24);
  centred(page, `Instructor: ${c.instructorName}`, height - 372, regular, 13, MUTED);
  centred(page, `Completed on ${issued}`, height - 394, regular, 13, MUTED);

  // Footer: the certificate's code and where to check it.
  page.drawLine({ start: { x: 80, y: 118 }, end: { x: width - 80, y: 118 }, thickness: 1, color: LINE });
  page.drawText('Certificate ID', { x: 80, y: 96, size: 10, font: regular, color: MUTED });
  page.drawText(c.code, { x: 80, y: 78, size: 14, font: bold, color: INK });
  const label = 'Verify this certificate at';
  const url = pdfSafe(verifyUrl);
  page.drawText(label, { x: width - 80 - regular.widthOfTextAtSize(label, 10), y: 96, size: 10, font: regular, color: MUTED });
  page.drawText(url, { x: width - 80 - regular.widthOfTextAtSize(url, 11), y: 78, size: 11, font: regular, color: TEAL });
  return doc.save();
}
