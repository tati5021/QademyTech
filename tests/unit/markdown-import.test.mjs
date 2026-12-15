/**
 * Inserting a file into a builder page (FR-INS-004): suite UT-MDI. How a Markdown file's text is tidied, and the
 * notes about what the course player can't show (01); Word files converted to Markdown (02); PDF files (03).
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-MDI-01', async () => {
  const {
    prepareMarkdownFile,
    isMarkdownFileName,
    MARKDOWN_FILE_MAX_BYTES,
    LIMITS,
    renderLessonMarkdown,
  } = await import('@qademy/shared');

  // Byte-order mark, Windows line endings and front matter go; extra blank lines close up; one line break at the end.
  const tidy = prepareMarkdownFile(
    '﻿---\r\ntitle: Notes\r\ntags: [a]\r\n---\r\n\r\n# Notes\r\n\r\n\r\n\r\nText.\r\n\r\n\r\n',
  );
  assert.equal(tidy.text, '# Notes\n\nText.\n');
  assert.deepEqual(tidy.notes, []);
  // A --- that isn't front matter (a rule further down) stays.
  assert.equal(prepareMarkdownFile('Intro\n\n---\n\nMore').text, 'Intro\n\n---\n\nMore\n');

  // <sup>, <sub> and <u> become the page's own marks, outside code only, and then raise no note.
  const marks = prepareMarkdownFile(
    'E = mc<sup>2</sup>, H<sub>2</sub>O, <u>key</u> and a note<sup>12</sup>.\n\n```html\n<sup>2</sup>\n```\n',
  );
  assert.equal(
    marks.text,
    'E = mc^2^, H~2~O, ++key++ and a note^12^.\n\n```html\n<sup>2</sup>\n```\n',
  );
  assert.deepEqual(marks.notes, []);
  assert.match(
    renderLessonMarkdown(marks.text),
    /mc<sup>2<\/sup>, H<sub>2<\/sub>O, <u>key<\/u>/,
    'they render as before',
  );
  // A tag around text with a space at an end can't be a mark, so it stays and is noted.
  assert.match(prepareMarkdownFile('a<sup> 1</sup>').text, /<sup> 1<\/sup>/);

  // Notes: diagram code the player can't draw (Mermaid it can), images with a local path, and other HTML tags (not
  // those inside code).
  const notes = prepareMarkdownFile(
    [
      '# Agents',
      '```mermaid',
      'flowchart LR',
      '  A --> B',
      '```',
      '~~~plantuml',
      '@startuml',
      '~~~',
      '```dot',
      'digraph { a -> b }',
      '```',
      '```python',
      'print("<b>not a tag</b>")',
      '```',
      '![Diagram](images/flow.png) ![Online](https://example.com/a.png) ![Up](../up.svg)',
      '<details>',
      '<summary>More</summary>',
      'Use `<div>` for boxes.',
      '</details>',
    ].join('\n'),
  ).notes;
  assert.equal(notes.length, 3, notes.join(' | '));
  assert.match(
    notes[0],
    /^2 diagrams written as PlantUML or Graphviz code will show as code, not as a picture: only Mermaid diagrams are drawn/,
  );
  assert.match(notes[1], /^2 images use a file path instead of an https:\/\/ address/);
  assert.match(
    notes[2],
    /^HTML tags \(<details>, <summary>\) show as plain text/,
    'not <b> (in code) or <div> (in `code`)',
  );
  assert.deepEqual(
    prepareMarkdownFile('```mermaid\nflowchart LR\n```').notes,
    [],
    'Mermaid is drawn, so no note',
  );
  assert.match(
    prepareMarkdownFile('```plantuml\na\n```').notes[0],
    /^A diagram written as PlantUML/,
  );
  assert.match(prepareMarkdownFile('![x](a.png)').notes[0], /^An image uses a file path/);

  // The files offered, and the largest one read.
  for (const ok of ['notes.md', 'NOTES.MD', 'a.markdown', 'plain.txt'])
    assert.ok(isMarkdownFileName(ok), ok);
  for (const no of ['notes.md.png', 'notes', 'page.html', 'doc.docx'])
    assert.ok(!isMarkdownFileName(no), no);
  assert.equal(MARKDOWN_FILE_MAX_BYTES, LIMITS.markdown * 4);
});

tc('UT-MDI-02', async () => {
  const { insertableKind, INSERT_FILE_ACCEPT, addLessonRules, TURNDOWN_OPTIONS, WORD_STYLE_MAP, prepareMarkdownFile } = await import('@qademy/shared');
  const { default: mammoth } = await import('mammoth');
  const { default: TurndownService } = await import('turndown');
  const { makeDocx, DOCX_MARKDOWN } = await import('../fixtures/documents.mjs');

  // The files Insert file takes, by name.
  const kinds = Object.fromEntries(['a.md', 'a.MARKDOWN', 'a.txt', 'a.docx', 'A.DOCX', 'a.pdf', 'a.doc', 'a.rtf', 'a.pdf.png', 'pdf'].map((n) => [n, insertableKind(n)]));
  assert.deepEqual(kinds, { 'a.md': 'markdown', 'a.MARKDOWN': 'markdown', 'a.txt': 'markdown', 'a.docx': 'word', 'A.DOCX': 'word', 'a.pdf': 'pdf', 'a.doc': null, 'a.rtf': null, 'a.pdf.png': null, pdf: null });
  for (const t of ['.docx', '.pdf', 'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']) assert.ok(INSERT_FILE_ACCEPT.split(',').includes(t), t);

  // A Word document, converted as the builder does: Word → HTML (mammoth) → lesson Markdown (Turndown).
  let pictures = 0;
  const { value: html } = await mammoth.convertToHtml(
    { buffer: await makeDocx() },
    { styleMap: WORD_STYLE_MAP, convertImage: mammoth.images.imgElement(async () => ((pictures += 1), { src: '' })) },
  );
  const markdown = prepareMarkdownFile(addLessonRules(new TurndownService(TURNDOWN_OPTIONS)).turndown(html));
  assert.equal(markdown.text, DOCX_MARKDOWN);
  assert.deepEqual(markdown.notes, [], 'nothing in it the player can’t show');
  assert.equal(pictures, 1, 'the picture is counted, and left out');
});

tc('UT-MDI-03', async () => {
  const { pdfTextToMarkdown } = await import('@qademy/shared');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { makePdf, PDF_MARKDOWN } = await import('../fixtures/documents.mjs');

  // A PDF, read as the builder does: its text and where it sits (pdf.js), then rebuilt as Markdown.
  const task = pdfjs.getDocument({ data: new Uint8Array(makePdf()), verbosity: 0 });
  const doc = await task.promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    pages.push(items.filter((i) => i.str).map((i) => ({ text: i.str, x: i.transform[4], y: i.transform[5], width: i.width, size: Math.hypot(i.transform[2], i.transform[3]) || i.height })));
  }
  await task.destroy();
  assert.equal(pdfTextToMarkdown(pages), PDF_MARKDOWN);

  // Runs on one line are joined, with a space only where there is a gap; a heading over two lines stays one heading.
  const at = (text, x, y, size = 12, width = text.length * size * 0.5) => ({ text, x, y, width, size });
  assert.equal(
    pdfTextToMarkdown([[at('Multi-agent', 72, 720, 20), at('systems', 72, 696, 20), at('Hel', 72, 660), at('lo', 90, 660), at('world', 110, 660), at('again, and once more.', 72, 645)]]),
    '# Multi-agent systems\n\nHello world again, and once more.\n',
  );
  // No text at all (a scanned PDF): nothing.
  assert.equal(pdfTextToMarkdown([[], []]), '');
});

tc('UT-MDI-04', async () => {
  const { prepareMarkdownFile, renderLessonMarkdown, addLessonRules, TURNDOWN_OPTIONS, WORD_STYLE_MAP } = await import('@qademy/shared');
  const { sanitizeLessonHtml } = await import('../../apps/api/dist/modules/courses/course-import.js');
  const { default: mammoth } = await import('mammoth');
  const { default: TurndownService } = await import('turndown');
  const { makeDocx } = await import('../fixtures/documents.mjs');
  /** What the page shows: the lesson HTML as the builder renders it and the API stores it. */
  const shown = (markdown) => sanitizeLessonHtml(renderLessonMarkdown(markdown));
  /** The page's real tags (escaped text is not a tag): no script or image, no on… attribute, links only to https://. */
  const inert = (html, what) => {
    for (const [tag, name, attrs] of html.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) {
      assert.ok(!['script', 'img', 'iframe', 'object', 'embed'].includes(name.toLowerCase()), `${what}: ${tag}`);
      assert.doesNotMatch(attrs, /\son\w+\s*=/i, `${what}: ${tag}`);
      for (const [, href] of attrs.matchAll(/\b(?:href|src)="([^"]*)"/gi)) assert.match(href, /^https:\/\//, `${what}: ${tag}`);
    }
  };

  // A Markdown file with script, an image that runs code, javascript: and data: links, and HTML in a diagram.
  const file = [
    '# Notes',
    '',
    '<script>alert(1)</script>',
    '',
    '<img src=x onerror=alert(1)>',
    '',
    '[click](javascript:alert(1)) and [data](data:text/html;base64,PHNjcmlwdD4=) and [ok](https://example.com)',
    '',
    '![p](javascript:alert(2))',
    '',
    '<a href="javascript:alert(3)">a</a>',
    '',
    '```mermaid',
    'flowchart LR',
    '  A["</div><script>alert(4)</script>"] --> B',
    '```',
    '',
  ].join('\n');
  const prepared = prepareMarkdownFile(file);
  assert.ok(prepared.notes.includes('HTML tags (<a>, <img>, <script>) show as plain text on the page. Use the toolbar’s formatting instead.'), prepared.notes.join(' | '));
  const html = shown(prepared.text);
  inert(html, 'Markdown file');
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/, 'the script shows as text');
  assert.match(html, /<p>click and data and <a href="https:\/\/example\.com"[^>]*>ok<\/a><\/p>/, 'the bad links keep only their words');
  // The diagram's code stays text inside its figure: the </div> can't close it early.
  const figure = /<figure class="diagram diagram-mermaid"[^>]*><div class="diagram-src">([\s\S]*?)<\/div><\/figure>/.exec(html);
  assert.ok(figure, 'one whole diagram figure');
  assert.match(figure[1], /&lt;\/div&gt;&lt;script&gt;alert\(4\)&lt;\/script&gt;/);

  // A Word file whose link goes to javascript: the link's words come through, not the link.
  const { value } = await mammoth.convertToHtml({ buffer: await makeDocx({ link: 'javascript:alert(5)' }) }, { styleMap: WORD_STYLE_MAP });
  const word = shown(prepareMarkdownFile(addLessonRules(new TurndownService(TURNDOWN_OPTIONS)).turndown(value)).text);
  inert(word, 'Word file');
  assert.match(word, /<p>IBM Think<\/p>/);
});
