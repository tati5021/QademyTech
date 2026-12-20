import { inflateSync } from 'node:zlib';

/** The text drawn on a pdf-lib PDF: inflate its content streams and decode the <hex> Tj strings. */
export function pdfText(bytes) {
  const buf = Buffer.from(bytes);
  const out = [];
  let at = 0;
  for (;;) {
    const s = buf.indexOf('stream', at);
    if (s < 0) break;
    const start = buf[s + 6] === 0x0d ? s + 8 : s + 7;
    const end = buf.indexOf('endstream', start);
    if (end < 0) break;
    let data = buf.subarray(start, end);
    try {
      data = inflateSync(data);
    } catch {
      /* not compressed */
    }
    // English text is in the drawing itself; text in other scripts is drawn by glyph number, with its plain text beside it.
    for (const m of data.toString('latin1').matchAll(/<([0-9A-Fa-f]+)> Tj|\/ActualText <FEFF([0-9A-F]+)>/g)) {
      out.push(m[1] ? Buffer.from(m[1], 'hex').toString('latin1') : Buffer.from(m[2], 'hex').swap16().toString('utf16le'));
    }
    at = end + 9;
  }
  return out.join('\n');
}
