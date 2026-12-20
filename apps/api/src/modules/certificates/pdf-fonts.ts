import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  beginText,
  endText,
  moveText,
  PDFHexString,
  PDFName,
  PDFOperator,
  PDFOperatorNames,
  popGraphicsState,
  pushGraphicsState,
  setFillingColor,
  setFontAndSize,
  setTextRise,
  StandardFonts,
  type Color,
  type PDFDocument,
  type PDFFont,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib';
import bidiFactory from 'bidi-js';

/**
 * Text in PDFs (certificates, invoices, earnings statements) in every language a course can be taught in.
 *
 * Western text uses the PDF's built-in Helvetica. It has no letters of Indian or other scripts, so those come from the
 * Noto fonts in packages/brand/fonts/pdf. HarfBuzz joins and places their letters (Hindi, Tamil or Urdu are unreadable
 * without that), right-to-left text is put in reading order, and only the letters used are put into the file. Each piece
 * also carries its plain text, for searching, copying and screen readers.
 */
type HarfBuzz = typeof import('harfbuzzjs', { with: { 'resolution-mode': 'import' } });
const bidi = bidiFactory();

/** The Noto fonts, with the scripts each one is for. Chinese and Japanese share one font, in regular weight only. */
const NOTO: { name: string; script?: RegExp; regularOnly?: boolean }[] = [
  { name: 'NotoSansDevanagari', script: /\p{Script=Devanagari}/u }, // Hindi, Marathi
  { name: 'NotoSansBengali', script: /\p{Script=Bengali}/u }, // Bengali, Assamese
  { name: 'NotoSansTelugu', script: /\p{Script=Telugu}/u },
  { name: 'NotoSansTamil', script: /\p{Script=Tamil}/u },
  { name: 'NotoSansGujarati', script: /\p{Script=Gujarati}/u },
  { name: 'NotoSansKannada', script: /\p{Script=Kannada}/u },
  { name: 'NotoSansMalayalam', script: /\p{Script=Malayalam}/u },
  { name: 'NotoSansGurmukhi', script: /\p{Script=Gurmukhi}/u }, // Punjabi
  { name: 'NotoSansOriya', script: /\p{Script=Oriya}/u },
  { name: 'NotoNaskhArabic', script: /\p{Script=Arabic}/u }, // Urdu, Arabic
  { name: 'NotoSansCJK', script: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, regularOnly: true },
  { name: 'NotoSans' }, // other Latin letters, Greek, Cyrillic, the rupee sign
];
const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const JOINERS = /[\u200C\u200D\uFE00-\uFE0F]/g;
const HELVETICA = /^[\x20-\x7E¡-ÿ]+$/;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

/**
 * Text as it is printed: typographic quotes and dashes in their plain forms, and no invisible characters that would
 * change how it is laid out.
 */
export function pdfPlain(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”‟]/g, '"')
    .replace(/[–—−]/g, '-')
    .replace(/[›»]/g, '>')
    .replace(/…/g, '...')
    .replace(/[\p{Zs}\t\r\n]/gu, ' ')
    .replace(/[\p{Cc}\u00AD\u200B\u200E\u200F\u2028-\u202E\u2060-\u2066\u2068\u206A-\u206F\uFEFF]/gu, '');
}

/** The marks around a right-to-left title, so that it reads that way as a whole, English words included. Never printed. */
const [RTL_START, RTL_END] = ['\u2067', '\u2069'];

/** A title or name to print among other text: one that starts in Urdu or Arabic is kept together, right to left. */
export function ownDirection(text: string): string {
  const first = /\p{L}/u.exec(text)?.[0];
  return first && RTL.test(first) ? `${RTL_START}${text}${RTL_END}` : text;
}

/** One font file, ready to shape text. Read once, when first needed. */
interface Noto {
  name: string;
  font: InstanceType<HarfBuzz['Font']>;
  upem: number;
  covers: (text: string) => boolean;
  table: (tag: string) => Buffer;
}
const loaded = new Map<string, Noto>();
function noto(hb: HarfBuzz, name: string): Noto {
  let n = loaded.get(name);
  if (!n) {
    const bytes = readFileSync(require.resolve(`@qademy/brand/fonts/pdf/${name}.ttf`));
    const face = new hb.Face(new hb.Blob(new Uint8Array(bytes).buffer));
    const known = new Set(face.collectUnicodes());
    const tables = new Map<string, Buffer>();
    n = {
      name,
      font: new hb.Font(face),
      upem: face.upem,
      covers: (text) => [...text.replace(JOINERS, '')].every((c) => known.has(c.codePointAt(0)!)),
      table: (tag) => {
        let t = tables.get(tag);
        if (!t) tables.set(tag, (t = Buffer.from(face.referenceTable(tag) ?? [])));
        return t;
      },
    };
    loaded.set(name, n);
  }
  return n;
}

/** A piece of text in one font and one direction; `noto` is null for Helvetica. */
interface Run {
  text: string;
  noto: Noto | null;
  level: number;
}
interface Glyph {
  id: number;
  text: string;
  advance: number;
  dx: number;
  dy: number;
}

/** The glyphs of a run, in the order they are drawn, each with its share of the run's text. */
function shape(hb: HarfBuzz, run: Run & { noto: Noto }): Glyph[] {
  const rtl = run.level % 2 === 1;
  const buffer = new hb.Buffer();
  buffer.addText(run.text);
  buffer.guessSegmentProperties();
  buffer.setDirection(rtl ? hb.Direction.RTL : hb.Direction.LTR);
  hb.shape(run.noto.font, buffer);
  const infos = buffer.getGlyphInfos();
  const positions = buffer.getGlyphPositions();
  const starts = [...new Set(infos.map((i) => i.cluster))].sort((a, b) => a - b);
  const glyphs = infos.map((info, i): Glyph => ({ id: info.codepoint, text: '', advance: positions[i].xAdvance, dx: positions[i].xOffset, dy: positions[i].yOffset }));
  starts.forEach((start, s) => {
    const chars = [...run.text.slice(start, starts[s + 1])];
    const own = glyphs.filter((_, i) => infos[i].cluster === start);
    if (rtl) own.reverse();
    own.forEach((g, i) => (g.text = i === own.length - 1 ? chars.slice(i).join('') : (chars[i] ?? '')));
  });
  return glyphs;
}

/** The glyphs of one Noto font that one document uses. Each gets a number in the document, which is its place in the font put into the file. */
class Embedded {
  readonly glyphs: { id: number; text: string }[] = [{ id: 0, text: '' }];
  private readonly numbers = new Map<string, number>();

  constructor(
    readonly noto: Noto,
    readonly ref: PDFRef,
  ) {}

  /** The same shape can stand for different letters, so it is numbered once for each. */
  number(g: Glyph): number {
    const key = `${g.id} ${g.text}`;
    let n = this.numbers.get(key);
    if (n === undefined) {
      n = this.glyphs.push({ id: g.id, text: g.text }) - 1;
      this.numbers.set(key, n);
    }
    return n;
  }

  width(id: number): number {
    return (this.noto.font.glyphHAdvance(id) * 1000) / this.noto.upem;
  }

  write(doc: PDFDocument): void {
    const { context } = doc;
    const file = subsetFont(this.noto, this.glyphs.map((g) => g.id));
    const tag = [...createHash('sha256').update(file).digest().subarray(0, 6)].map((b) => String.fromCharCode(65 + (b % 26))).join('');
    const name = `${tag}+${this.noto.name}`;
    const scale = 1000 / this.noto.upem;
    const head = this.noto.table('head');
    const hhea = this.noto.table('hhea');
    const [ascent, descent] = [hhea.readInt16BE(4) * scale, hhea.readInt16BE(6) * scale];
    const descriptor = context.register(
      context.obj({
        Type: 'FontDescriptor',
        FontName: name,
        Flags: 4,
        FontBBox: [36, 38, 40, 42].map((at) => head.readInt16BE(at) * scale),
        ItalicAngle: 0,
        Ascent: ascent,
        Descent: descent,
        CapHeight: 714,
        StemV: this.noto.name.endsWith('Bold') ? 140 : 80,
        FontFile2: context.register(context.flateStream(file, { Length1: file.length })),
      }),
    );
    const letters = context.register(
      context.obj({
        Type: 'Font',
        Subtype: 'CIDFontType2',
        BaseFont: name,
        CIDSystemInfo: { Registry: PDFHexString.of(Buffer.from('Adobe').toString('hex')), Ordering: PDFHexString.of(Buffer.from('Identity').toString('hex')), Supplement: 0 },
        FontDescriptor: descriptor,
        CIDToGIDMap: 'Identity',
        DW: 0,
        W: [0, this.glyphs.map((g) => this.width(g.id))],
      }),
    );
    context.assign(
      this.ref,
      context.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: name, Encoding: 'Identity-H', DescendantFonts: [letters], ToUnicode: context.register(context.flateStream(this.toUnicode())) }),
    );
  }

  /** Which text each glyph stands for. */
  private toUnicode(): string {
    const lines = this.glyphs.map((g, n) => `<${hex4(n)}> <${utf16(g.text || '\u200B')}>`).slice(1);
    const blocks: string[] = [];
    for (let i = 0; i < lines.length; i += 100) {
      const part = lines.slice(i, i + 100);
      blocks.push(`${part.length} beginbfchar\n${part.join('\n')}\nendbfchar`);
    }
    return [
      '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap',
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
      '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange',
      ...blocks,
      'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend',
    ].join('\n');
  }
}

const hex4 = (n: number) => n.toString(16).toUpperCase().padStart(4, '0');
const utf16 = (text: string) => Array.from({ length: text.length }, (_, i) => hex4(text.charCodeAt(i))).join('');

/** A TrueType file with only the glyphs `ids`, in that order, and after them the parts that compound glyphs are made of. */
function subsetFont(n: Noto, ids: number[]): Buffer {
  const [head, hhea, maxp, hmtx, loca, glyf] = ['head', 'hhea', 'maxp', 'hmtx', 'loca', 'glyf'].map((t) => Buffer.from(n.table(t)));
  const offset = (id: number) => (head.readInt16BE(50) ? loca.readUInt32BE(id * 4) : loca.readUInt16BE(id * 2) * 2);
  const metricCount = hhea.readUInt16BE(34);
  const all = [...ids];
  const parts = new Map<number, number>();
  const outlines: Buffer[] = [];
  for (let i = 0; i < all.length; i++) {
    const data = Buffer.from(glyf.subarray(offset(all[i]), offset(all[i] + 1)));
    if (data.length && data.readInt16BE(0) < 0) {
      // A compound glyph: point it at its parts' new places.
      for (let at = 10, more = true; more; ) {
        const flags = data.readUInt16BE(at);
        const part = data.readUInt16BE(at + 2);
        if (!parts.has(part)) parts.set(part, all.push(part) - 1);
        data.writeUInt16BE(parts.get(part)!, at + 2);
        at += 4 + (flags & 0x1 ? 4 : 2) + (flags & 0x8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0);
        more = (flags & 0x20) !== 0;
      }
    }
    outlines.push(data, Buffer.alloc(-data.length & 3));
  }
  const newLoca = Buffer.alloc((all.length + 1) * 4);
  const newHmtx = Buffer.alloc(all.length * 4);
  let end = 0;
  all.forEach((id, i) => {
    end += outlines[i * 2].length + outlines[i * 2 + 1].length;
    newLoca.writeUInt32BE(end, (i + 1) * 4);
    hmtx.copy(newHmtx, i * 4, Math.min(id, metricCount - 1) * 4, Math.min(id, metricCount - 1) * 4 + 2);
    const bearing = id < metricCount ? id * 4 + 2 : metricCount * 4 + (id - metricCount) * 2;
    hmtx.copy(newHmtx, i * 4 + 2, bearing, bearing + 2);
  });
  head.writeInt16BE(1, 50); // long offsets
  head.writeUInt32BE(0, 8);
  hhea.writeUInt16BE(all.length, 34);
  maxp.writeUInt16BE(all.length, 4);

  const tables: [string, Buffer][] = [['glyf', Buffer.concat(outlines)], ['head', head], ['hhea', hhea], ['hmtx', newHmtx], ['loca', newLoca], ['maxp', maxp]];
  const directory = Buffer.alloc(12 + tables.length * 16);
  directory.writeUInt32BE(0x00010000, 0);
  directory.writeUInt16BE(tables.length, 4);
  directory.writeUInt16BE(64, 6);
  directory.writeUInt16BE(2, 8);
  directory.writeUInt16BE(tables.length * 16 - 64, 10);
  const body: Buffer[] = [];
  let at = directory.length;
  tables.forEach(([tag, data], i) => {
    const padded = Buffer.concat([data, Buffer.alloc(-data.length & 3)]);
    directory.write(tag, 12 + i * 16, 'latin1');
    directory.writeUInt32BE(checksum(padded), 16 + i * 16);
    directory.writeUInt32BE(at, 20 + i * 16);
    directory.writeUInt32BE(data.length, 24 + i * 16);
    body.push(padded);
    at += padded.length;
  });
  const file = Buffer.concat([directory, ...body]);
  const headAt = directory.length + body[0].length;
  file.writeUInt32BE((0xb1b0afba - checksum(file)) >>> 0, headAt + 8);
  return file;
}

function checksum(data: Buffer): number {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum = (sum + data.readUInt32BE(i)) >>> 0;
  return sum;
}

/** One weight of the document's text: Helvetica, and Noto for what Helvetica does not have. */
export class DocFont {
  constructor(
    private readonly hb: HarfBuzz,
    /** The built-in font, for text that is always English. */
    readonly latin: PDFFont,
    private readonly weight: 'Regular' | 'Bold',
    private readonly embed: (n: Noto) => Embedded,
  ) {}

  private noto(font: (typeof NOTO)[number]): Noto {
    return noto(this.hb, `${font.name}-${font.regularOnly ? 'Regular' : this.weight}`);
  }

  /** The text's runs, in the order they are drawn from left to right. */
  private runs(raw: string): Run[] {
    const text = pdfPlain(raw);
    if (HELVETICA.test(text) || !text) return [{ text, noto: null, level: 0 }];
    const levels = RTL.test(text) ? bidi.getEmbeddingLevels(text, 'ltr').levels : null;
    const runs: Run[] = [];
    let at = 0;
    for (const word of text.split(/( +)/)) {
      // A word with a letter Helvetica does not have (Nguyễn) is drawn in one font, not two.
      const foreign = [...word].some((c) => /\p{Script=Latin}/u.test(c) && !HELVETICA.test(c));
      for (const { segment, index } of graphemes.segment(word)) {
        if (segment === RTL_START || segment === RTL_END) continue;
        const level = levels?.[at + index] ?? 0;
        const last = runs.at(-1);
        const piece = this.pick(segment, level, foreign, last?.level === level ? last.noto : null);
        if (last && last.level === level && last.noto === piece.noto) last.text += piece.text;
        else runs.push({ ...piece, level });
      }
      at += word.length;
    }
    // Right-to-left: turn round every stretch of runs at each level, the innermost first.
    for (let level = Math.max(...runs.map((r) => r.level)); level > 0; level--) {
      for (let i = 0; i < runs.length; i++) {
        let end = i;
        while (end < runs.length && runs[end].level >= level) end++;
        if (end > i) runs.splice(i, end - i, ...runs.slice(i, end).reverse());
        i = end;
      }
    }
    return runs;
  }

  /** The font for one character (with its marks): Helvetica if it can, else the font for its script, else any that has it. */
  private pick(c: string, level: number, foreign: boolean, current: Noto | null): { text: string; noto: Noto | null } {
    // Spaces and punctuation stay in the font they are in the middle of.
    if (current && !LETTER_OR_DIGIT.test(c) && current.covers(c)) return { text: c, noto: current };
    const plain = c.replace(JOINERS, '');
    if (!plain) return { text: '', noto: null };
    const rightToLeft = level % 2 === 1;
    if (!rightToLeft && !foreign && HELVETICA.test(plain)) return { text: plain, noto: null };
    const byScript = NOTO.find((f) => (rightToLeft ? f.name === 'NotoNaskhArabic' : f.script?.test(c))) ?? NOTO.at(-1)!;
    for (const f of [byScript, ...[...NOTO].reverse()]) {
      const n = this.noto(f);
      if (n.covers(c)) return { text: c, noto: n };
    }
    return { text: HELVETICA.test(plain) ? plain : '?', noto: null };
  }

  widthOfTextAtSize(text: string, size: number): number {
    let width = 0;
    for (const run of this.runs(text)) {
      if (run.noto) width += (shape(this.hb, { ...run, noto: run.noto }).reduce((w, g) => w + g.advance, 0) * size) / run.noto.upem;
      else width += this.latin.widthOfTextAtSize(run.text, size);
    }
    return width;
  }

  draw(page: PDFPage, text: string, o: { x: number; y: number; size: number; color: Color }): void {
    let { x } = o;
    for (const run of this.runs(text)) {
      if (run.noto) x += this.drawNoto(page, { ...run, noto: run.noto }, { ...o, x });
      else if (run.text) {
        page.drawText(run.text, { ...o, x, font: this.latin });
        x += this.latin.widthOfTextAtSize(run.text, o.size);
      }
    }
  }

  /** Draw a run glyph by glyph where HarfBuzz placed them; gives the run's width. */
  private drawNoto(page: PDFPage, run: Run & { noto: Noto }, o: { x: number; y: number; size: number; color: Color }): number {
    const embedded = this.embed(run.noto);
    const { name: fontName, upem } = run.noto;
    page.node.setFontDictionary(PDFName.of(fontName), embedded.ref);
    const op = (name: PDFOperatorNames, args: string[] = []) => PDFOperator.of(name, args);
    const ops: PDFOperator[] = [];
    let shown = '';
    let rise = 0;
    const flush = () => {
      if (shown) ops.push(op(PDFOperatorNames.ShowTextAdjusted, [`[${shown}]`]));
      shown = '';
    };
    let pen = 0; // where the next glyph belongs, and
    let at = 0; // where the PDF is, both in thousandths of the font size
    for (const g of shape(this.hb, run)) {
      const dy = (g.dy * o.size) / upem;
      if (dy !== rise) {
        flush();
        ops.push(setTextRise(dy));
        rise = dy;
      }
      const target = pen + (g.dx * 1000) / upem;
      if (Math.abs(target - at) > 0.01) shown += ` ${(at - target).toFixed(2)} `;
      shown += `<${hex4(embedded.number(g))}>`;
      at = target + embedded.width(g.id);
      pen += (g.advance * 1000) / upem;
    }
    flush();
    page.pushOperators(
      op(PDFOperatorNames.BeginMarkedContentSequence, ['/Span', `<</ActualText <FEFF${utf16(run.text)}>>>`]),
      pushGraphicsState(),
      beginText(),
      setFillingColor(o.color),
      setFontAndSize(fontName, o.size),
      moveText(o.x, o.y),
      ...ops,
      endText(),
      popGraphicsState(),
      op(PDFOperatorNames.EndMarkedContent),
    );
    return (pen * o.size) / 1000;
  }
}

/** The two weights for a document, and `save`, which puts the letters used into the file. */
export async function pdfFonts(doc: PDFDocument): Promise<{ regular: DocFont; bold: DocFont; save: () => Promise<Uint8Array> }> {
  const hb = await import('harfbuzzjs');
  const used = new Map<string, Embedded>();
  const embed = (n: Noto) => {
    let e = used.get(n.name);
    if (!e) used.set(n.name, (e = new Embedded(n, doc.context.nextRef())));
    return e;
  };
  return {
    regular: new DocFont(hb, await doc.embedFont(StandardFonts.Helvetica), 'Regular', embed),
    bold: new DocFont(hb, await doc.embedFont(StandardFonts.HelveticaBold), 'Bold', embed),
    save: () => {
      for (const e of used.values()) e.write(doc);
      return doc.save();
    },
  };
}

/** Chinese and Japanese have no spaces between words: a line can end after any character that closing punctuation does not follow. */
const PIECES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー][、。，．：；！？）」』】〉》ー々]*|[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+/gu;

/** Split text into lines that fit `width`. */
export function wrap(text: string, font: DocFont, size: number, width: number): string[] {
  const fits = (t: string) => font.widthOfTextAtSize(t, size) <= width;
  const lines: string[] = [];
  let line = '';
  for (const word of pdfPlain(text).split(/\s+/)) {
    (word.match(PIECES) ?? []).forEach((piece, i) => {
      const next = line ? `${line}${i ? '' : ' '}${piece}` : piece;
      if (fits(next)) {
        line = next;
        return;
      }
      if (line) lines.push(line);
      line = '';
      // A word wider than the line itself goes on over the next ones.
      for (const { segment } of graphemes.segment(fits(piece) ? '' : piece)) {
        if (line && !fits(line + segment)) {
          lines.push(line);
          line = '';
        }
        line += segment;
      }
      line ||= piece;
    });
  }
  if (line) lines.push(line);
  // A right-to-left title that goes on over the next line stays right to left there.
  for (let i = 1; i < lines.length; i++) {
    const before = lines[i - 1];
    if (before.lastIndexOf(RTL_START) > before.lastIndexOf(RTL_END)) lines[i] = RTL_START + lines[i];
  }
  return lines;
}
