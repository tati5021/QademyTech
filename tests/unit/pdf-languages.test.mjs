/** Text in every course language in certificates, invoices and statements (FR-PAY-004, FR-INS-019, FR-CRT-001): suite UT-PDF. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { COURSE_LANGUAGE_OPTIONS } from '@qademy/shared';
import { pdfText } from '../scripts/pdf-text.mjs';
import { tc } from '../scripts/tc.mjs';

const { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, rgb } = await import('pdf-lib');
const { ownDirection, pdfFonts, wrap } = createRequire(import.meta.url)('../../apps/api/dist/modules/certificates/pdf-fonts.js');

/** A course title in each language a course can be taught in, with the letters that join, stack or move. */
const TITLES = {
  en: 'Python for beginners', hi: 'हिन्दी प्रोग्रामिंग की संपूर्ण शिक्षा, क्षत्रिय विद्यार्थी', bn: 'বাংলায় প্রোগ্রামিং শিক্ষা', te: 'తెలుగులో ప్రోగ్రామింగ్ నేర్చుకోండి',
  mr: 'मराठीत प्रोग्रामिंग शिका', ta: 'தமிழில் நிரலாக்கம் கற்றுக்கொள்ளுங்கள்', ur: 'اردو میں پروگرامنگ سیکھیں', gu: 'ગુજરાતીમાં પ્રોગ્રામિંગ શીખો',
  kn: 'ಕನ್ನಡದಲ್ಲಿ ಪ್ರೋಗ್ರಾಮಿಂಗ್ ಕಲಿಯಿರಿ', ml: 'മലയാളത്തിൽ പ്രോഗ്രാമിംഗ് പഠിക്കാം', pa: 'ਪੰਜਾਬੀ ਵਿੱਚ ਪ੍ਰੋਗਰਾਮਿੰਗ ਸਿੱਖੋ', or: 'ଓଡ଼ିଆରେ ପ୍ରୋଗ୍ରାମିଂ ଶିଖନ୍ତୁ', as: 'অসমীয়াত প্ৰগ্ৰামিং শিকক',
  es: 'Programación para niños', fr: 'Apprendre à programmer, leçon où tout débute', de: 'Programmieren für Anfänger: Übungen', pt: 'Programação: noções básicas',
  ar: 'تعلم البرمجة بلغة بسيطة', zh: '编程入门：从零开始', ja: 'プログラミング入門「基礎」',
};
const INK = rgb(0, 0, 0);
/** A page with each text on a line of its own, and what is in the file. */
async function print(texts, weight = 'regular') {
  const doc = await PDFDocument.create();
  for (const d of ['setCreationDate', 'setModificationDate']) doc[d](new Date(0));
  const fonts = await pdfFonts(doc);
  const page = doc.addPage();
  texts.forEach((t, i) => fonts[weight].draw(page, t, { x: 40, y: 800 - i * 24, size: 12, color: INK }));
  const bytes = Buffer.from(await fonts.save());
  return { bytes, text: pdfText(bytes), fonts: fonts };
}

tc('UT-PDF-01', async () => {
  assert.deepEqual(Object.keys(TITLES).sort(), [...COURSE_LANGUAGE_OPTIONS].sort(), 'a title for every language a course can have');
  for (const weight of ['regular', 'bold']) {
    for (const [language, title] of Object.entries(TITLES)) {
      const { bytes, text } = await print([title], weight);
      assert.equal(text.trim(), title.normalize('NFC'), `${language}, ${weight}: the whole title, as it is written`);
      assert.ok(bytes.length < 40_000, `${language}: only the letters used are in the file (${bytes.length} bytes)`);
    }
  }
  // Names and money signs of other kinds, in one line with English.
  const mixed = (await print(['Nguyễn Łódź ₹499 Русский •••• 4242'])).text.replaceAll('\n', '');
  assert.equal(mixed, 'Nguyễn Łódź ₹499 Русский •••• 4242');
  assert.equal((await print(['Asha 🎉'])).text, 'Asha ?', 'what no font has still never breaks the PDF');
  // English needs no other font.
  assert.ok(!(await print(['Plain English'])).bytes.includes('FontFile2'));
});

/** The glyph numbers drawn, in order, and the font they are from. */
async function glyphs(text) {
  const { bytes } = await print([text]);
  const doc = await PDFDocument.load(bytes);
  const content = doc.getPage(0).node.Contents();
  const streams = content instanceof PDFRawStream ? [content] : content.asArray().map((r) => doc.context.lookup(r));
  const ops = streams.map((s) => Buffer.from(decodePDFRawStream(s).decode()).toString('latin1')).join('\n');
  const drawn = [...ops.matchAll(/\[([^\]]*)\] TJ/g)].flatMap((m) => [...m[1].matchAll(/<([0-9A-F]{4})>/g)].map((g) => parseInt(g[1], 16)));
  const fonts = doc.getPage(0).node.Resources().lookup(PDFName.of('Font'));
  const noto = fonts.entries().find(([name]) => name.toString().startsWith('/Noto'));
  const font = doc.context.lookup(noto[1]);
  const letters = doc.context.lookup(doc.context.lookup(font.get(PDFName.of('DescendantFonts'))).get(0));
  const descriptor = doc.context.lookup(letters.get(PDFName.of('FontDescriptor')));
  const file = Buffer.from(decodePDFRawStream(doc.context.lookup(descriptor.get(PDFName.of('FontFile2')))).decode());
  const map = Buffer.from(decodePDFRawStream(doc.context.lookup(font.get(PDFName.of('ToUnicode')))).decode()).toString();
  const meaning = new Map([...map.matchAll(/^<([0-9A-F]{4})> <([0-9A-F]+)>$/gm)].map((m) => [parseInt(m[1], 16), Buffer.from(m[2], 'hex').swap16().toString('utf16le')]));
  return { drawn, file, read: drawn.map((g) => meaning.get(g)) };
}

tc('UT-PDF-02', async () => {
  // Letters are joined and moved, not set one after the other: क् + ष is one letter, and in Tamil கொ has a part on each side.
  assert.equal((await glyphs('क्ष')).drawn.length, 1, 'a conjunct is one shape');
  assert.equal((await glyphs('கொ')).drawn.length, 3, 'a vowel written on both sides');
  // Urdu runs from the right: the last letter is drawn first.
  assert.deepEqual((await glyphs('اردو')).read, [...'اردو'].reverse());
  // The English word in an Urdu title comes between its two sides, with the first Urdu words on the right.
  const order = (await print([ownDirection('اردو میں Python سیکھیں')])).text.split('\n').map((l) => l.trim());
  assert.deepEqual(order.filter(Boolean), ['سیکھیں', 'Python', 'اردو میں']);

  // The font in the file is a sound one: its tables are inside it, and it holds little more than the letters drawn.
  const { drawn, file } = await glyphs('हिन्दी');
  const tables = Object.fromEntries(Array.from({ length: file.readUInt16BE(4) }, (_, i) => [file.toString('latin1', 12 + i * 16, 16 + i * 16), [file.readUInt32BE(20 + i * 16), file.readUInt32BE(24 + i * 16)]]));
  for (const t of ['glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp']) assert.ok(tables[t] && tables[t][0] + tables[t][1] <= file.length, t);
  const count = file.readUInt16BE(tables.maxp[0] + 4);
  assert.ok(count > Math.max(...drawn) && count < 20, `${count} glyphs`);
  assert.equal(file.readUInt32BE(tables.loca[0] + count * 4), tables.glyf[1], 'the outlines end where the table does');

  // The same text gives the same file.
  assert.ok((await print([TITLES.ta, TITLES.ur])).bytes.equals((await print([TITLES.ta, TITLES.ur])).bytes));
});

tc('UT-PDF-03', async () => {
  const { regular } = await pdfFonts(await PDFDocument.create());
  const fits = (lines, width) => lines.forEach((l) => assert.ok(regular.widthOfTextAtSize(l, 9) <= width, l));
  for (const [language, title] of Object.entries(TITLES)) {
    const long = Array(4).fill(title).join(' ');
    const lines = wrap(long, regular, 9, 120);
    assert.ok(lines.length > 1, language);
    fits(lines, 120);
    assert.equal(lines.join('').replace(/\s/g, ''), long.normalize('NFC').replace(/\s/g, ''), `${language}: nothing is lost`);
  }
  // Chinese has no spaces: lines break between characters, but never before a full stop.
  const chinese = wrap('从零开始学习数据结构。'.repeat(5), regular, 9, 99);
  assert.ok(chinese.length >= 5 && chinese.every((l) => !/^[。，]/.test(l)));
  // A word longer than a line is continued, not cut off or drawn over the next column.
  fits(wrap('a'.repeat(90), regular, 9, 100), 100);
  // A right-to-left title stays right to left on its second line.
  const urdu = wrap(ownDirection(`${TITLES.ur} Python ${TITLES.ur}`), regular, 9, 100);
  assert.ok(urdu.length > 1 && urdu.every((l) => l.startsWith('\u2067')));
});
