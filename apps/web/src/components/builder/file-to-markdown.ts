'use client';

/**
 * Turns a file chosen for Insert file into lesson Markdown, in the browser: Markdown as it is, Word (.docx) through
 * mammoth (Word → HTML) and Turndown (HTML → Markdown), and PDF through pdf.js (the text and where it sits) and
 * pdfTextToMarkdown. The libraries load only when such a file is inserted.
 */
import {
  addLessonRules,
  DOCUMENT_FILE_MAX_BYTES,
  insertableKind,
  LIMITS,
  MARKDOWN_FILE_MAX_BYTES,
  pdfTextToMarkdown,
  TURNDOWN_OPTIONS,
  WORD_STYLE_MAP,
  type InsertableKind,
  type PdfTextItem,
} from '@qademy/shared';

export interface Converted {
  kind: InsertableKind;
  markdown: string;
  /** Things the instructor should know about the conversion, one sentence each. */
  notes: string[];
}

/** A file Insert file can't take, with the reason to show. */
export class NotInsertable extends Error {}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

export async function fileToMarkdown(file: File): Promise<Converted> {
  const kind = insertableKind(file.name);
  if (!kind) {
    throw new NotInsertable(
      /\.doc$/i.test(file.name)
        ? 'Word’s older .doc files can’t be read here. Open it in Word and save it as .docx, then insert that.'
        : 'Choose a Markdown (.md), text (.txt), Word (.docx) or PDF (.pdf) file.',
    );
  }
  const max = kind === 'markdown' ? MARKDOWN_FILE_MAX_BYTES : DOCUMENT_FILE_MAX_BYTES;
  if (file.size > max) {
    throw new NotInsertable(
      kind === 'markdown'
        ? `The file is too large: a page holds at most ${LIMITS.markdown.toLocaleString('en-IN')} characters.`
        : `The file is too large: Word and PDF files of up to ${DOCUMENT_FILE_MAX_BYTES / 1024 / 1024} MB can be inserted.`,
    );
  }
  if (kind === 'markdown') return { kind, markdown: await file.text(), notes: [] };
  return kind === 'word' ? wordToMarkdown(file) : pdfToMarkdown(file);
}

async function wordToMarkdown(file: File): Promise<Converted> {
  const [{ default: mammoth }, { default: TurndownService }] = await Promise.all([import('mammoth'), import('turndown')]);
  let pictures = 0;
  let html: string;
  try {
    const result = await mammoth.convertToHtml(
      { arrayBuffer: await file.arrayBuffer() },
      {
        // Pictures are counted, not kept: they are inside the file, and a page links pictures by https:// address.
        styleMap: WORD_STYLE_MAP,
        convertImage: mammoth.images.imgElement(async () => {
          pictures += 1;
          return { src: '' };
        }),
      },
    );
    html = result.value;
  } catch {
    throw new NotInsertable('The Word file could not be read. Check it opens in Word, and save it again as .docx.');
  }
  const markdown = addLessonRules(new TurndownService(TURNDOWN_OPTIONS)).turndown(html);
  const notes = ['Converted from Word: check the headings, lists and tables came through as you want.'];
  if (pictures) {
    notes.push(
      `${plural(pictures, 'A picture', 'pictures')} in the document ${pictures === 1 ? 'was' : 'were'} left out. Put ${pictures === 1 ? 'it' : 'them'} online and add ${pictures === 1 ? 'it' : 'each one'} with the toolbar’s Image button.`,
    );
  }
  return { kind: 'word', markdown, notes };
}

async function pdfToMarkdown(file: File): Promise<Converted> {
  const pdfjs = await import('pdfjs-dist');
  // The worker reads the PDF off the page's main thread; it is served from the site (scripts/copy-vendor.mjs).
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  let pages: PdfTextItem[][];
  try {
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const doc = await task.promise;
    pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      pages.push(
        content.items.flatMap((item) =>
          'str' in item && item.str
            ? [{ text: item.str, x: item.transform[4], y: item.transform[5], width: item.width, size: Math.hypot(item.transform[2], item.transform[3]) || item.height }]
            : [],
        ),
      );
    }
    await task.destroy();
  } catch (err) {
    if ((err as Error)?.name === 'PasswordException') throw new NotInsertable('The PDF is protected with a password. Save a copy without one, then insert that.');
    throw new NotInsertable('The PDF could not be read. Check it opens in a PDF reader.');
  }
  const markdown = pdfTextToMarkdown(pages);
  if (!markdown.trim()) throw new NotInsertable('The PDF has no text to copy: it is probably a scan or pictures of pages.');
  return {
    kind: 'pdf',
    markdown,
    notes: [
      'Converted from PDF: a PDF keeps text, not headings or lists, so they were guessed from the text’s size and layout. Check the text, and redo any tables, which come through as plain lines. Pictures aren’t brought in.',
    ],
  };
}
