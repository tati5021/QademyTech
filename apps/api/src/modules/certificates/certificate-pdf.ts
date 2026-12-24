import { PDFDocument, rgb, type PDFPage } from 'pdf-lib';
import type { CertificateView } from '@qademy/shared';
import { ownDirection, pdfFonts, type DocFont } from './pdf-fonts';

const TEAL = rgb(13 / 255, 107 / 255, 99 / 255);
const INK = rgb(22 / 255, 25 / 255, 29 / 255);
const MUTED = rgb(91 / 255, 100 / 255, 112 / 255);
const LINE = rgb(207 / 255, 226 / 255, 224 / 255);

/** Draw `text` centred on the page at height y, shrinking it to fit `maxWidth`. */
function centred(page: PDFPage, text: string, y: number, font: DocFont, size: number, color = INK, maxWidth = page.getWidth() - 160) {
  text = ownDirection(text);
  let s = size;
  while (s > 10 && font.widthOfTextAtSize(text, s) > maxWidth) s -= 1;
  const width = font.widthOfTextAtSize(text, s);
  font.draw(page, text, { x: (page.getWidth() - width) / 2, y, size: s, color });
}

/** `text` broken between words into lines no wider than `maxWidth`. */
function wrap(text: string, font: DocFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && font.widthOfTextAtSize(longer, size) <= maxWidth) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** A certificate of completion, A4 landscape, in the Qademy colours. */
export async function certificatePdf(c: CertificateView, verifyUrl: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Certificate of completion: ${c.courseTitle}`);
  doc.setAuthor('Qademy');
  doc.setSubject(`${c.learnerName} completed ${c.courseTitle}`);
  doc.setCreator('Qademy');
  const page = doc.addPage([841.89, 595.28]); // A4 landscape, in points
  const { width, height } = page.getSize();
  const { regular, bold, save } = await pdfFonts(doc);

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
  centred(page, `has successfully completed the ${c.path ? 'learning path' : 'course'}`, height - 300, regular, 14, MUTED);
  centred(page, c.courseTitle, height - 340, bold, 24);
  if (c.path) {
    // Not "completed": the courses may have been completed before there was a path.
    centred(page, `Awarded on ${issued}`, height - 366, regular, 13, MUTED);
    // Its courses, as large as fits above the footer.
    const list = `${c.path.courses.length} courses: ${c.path.courses.join(' · ')}`;
    let size = 12;
    while (size > 5 && wrap(list, regular, size, width - 180).length * size * 1.35 > 76) size -= 0.5;
    wrap(list, regular, size, width - 180).forEach((line, i) => centred(page, line, height - 390 - i * size * 1.35, regular, size));
  } else {
    centred(page, `Instructor: ${c.instructorName}`, height - 372, regular, 13, MUTED);
    centred(page, `Completed on ${issued}`, height - 394, regular, 13, MUTED);
  }

  // Footer: the certificate's code and where to check it.
  page.drawLine({ start: { x: 80, y: 118 }, end: { x: width - 80, y: 118 }, thickness: 1, color: LINE });
  regular.draw(page, 'Certificate ID', { x: 80, y: 96, size: 10, color: MUTED });
  bold.draw(page, c.code, { x: 80, y: 78, size: 14, color: INK });
  const label = 'Verify this certificate at';
  const url = verifyUrl;
  regular.draw(page, label, { x: width - 80 - regular.widthOfTextAtSize(label, 10), y: 96, size: 10, color: MUTED });
  regular.draw(page, url, { x: width - 80 - regular.widthOfTextAtSize(url, 11), y: 78, size: 11, color: TEAL });
  return save();
}
