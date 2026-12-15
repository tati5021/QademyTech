/**
 * Inserting a Markdown file into a page in the course builder (FR-INS-004, suite UI-48), and diagrams written as code
 * drawn as pictures in the course player (UI-49); inserting Word and PDF files (UI-50): with the Insert file button
 * or by dropping the file on the text box. The file's text goes in at the cursor, tidied, with notes on what the
 * player can't show; a file of the wrong kind or too large for the page is refused; Undo takes it out again.
 *
 * Uses the seeded test instructor. The draft it makes is named tb-md-… and is deleted afterwards, with its preview.
 */
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, before } from 'node:test';
import { TEST_INSTRUCTOR } from '@qademy/db/dist/test-fixtures.js';
import { LIMITS } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';
import { closeBrowser, journey, saveEvidence } from './browser.mjs';
import { api, assertStackUp, login, prisma } from './helpers.mjs';
import { DOCX_MARKDOWN, makeBlankPdf, makeDocx, makePdf, PDF_MARKDOWN } from '../fixtures/documents.mjs';

const COURSES_DIR = process.env.COURSES_DIR ? resolve(process.env.COURSES_DIR) : null;
const PREVIEWS_DIR =
  process.env.COURSE_PREVIEWS_DIR || (COURSES_DIR && join(COURSES_DIR, '..', 'previews'));
const s = {};
let draftIds = [];
const rid = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'o');
const INTRO = 'Intro paragraph.';

/** A note as people write them: front matter, Windows line endings, <sup>, a Mermaid diagram, a local image, <details>. */
const NOTE = [
  '---',
  'title: Hierarchical agents',
  '---',
  '# Hierarchical agents',
  '',
  'Agents work in tiers<sup>1</sup>.',
  '',
  '| Tier | Role |',
  '|---|---|',
  '| High | Strategy |',
  '',
  '```mermaid',
  'flowchart TD',
  '  H --- A',
  '```',
  '',
  '![Tiers](images/tiers.png)',
  '',
  '<details><summary>Source</summary>IBM Think</details>',
].join('\r\n');
const INSERTED = [
  '# Hierarchical agents',
  '',
  'Agents work in tiers^1^.',
  '',
  '| Tier | Role |',
  '|---|---|',
  '| High | Strategy |',
  '',
  '```mermaid',
  'flowchart TD',
  '  H --- A',
  '```',
  '',
  '![Tiers](images/tiers.png)',
  '',
  '<details><summary>Source</summary>IBM Think</details>',
  '',
].join('\n');

async function removeTestData() {
  const drafts = await prisma.courseDraft.findMany({
    where: { slug: { startsWith: 'tb-md' } },
    select: { id: true },
  });
  draftIds = [...new Set([...draftIds, ...drafts.map((d) => d.id)])];
  await prisma.courseDraft.deleteMany({ where: { id: { in: draftIds } } });
  if (PREVIEWS_DIR && existsSync(PREVIEWS_DIR))
    for (const id of draftIds) rmSync(join(PREVIEWS_DIR, id), { recursive: true, force: true });
}

before(async () => {
  await assertStackUp();
  await removeTestData();
  const res = await login(TEST_INSTRUCTOR.email, TEST_INSTRUCTOR.password);
  assert.equal(res.status, 200, 'log in as the test instructor');
  s.teacher = res.session.value;
});
after(async () => {
  saveEvidence();
  await closeBrowser();
  await removeTestData();
  await prisma.$disconnect();
});

async function newDraft(markdown = INTRO) {
  const made = await api('POST', '/studio/drafts', {
    session: s.teacher,
    body: { title: 'TB Markdown File' },
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  draftIds.push(made.body.id);
  const details = {
    slug: `tb-md-${rid()}`,
    title: 'TB Markdown File',
    subtitle: '',
    description: '',
    level: 'BEGINNER',
    outcomes: [],
    requirements: [],
    priceMinor: 0,
    codeLanguage: 'NONE',
    previewPages: 1,
    categoryId: null,
  };
  const content = {
    modules: [
      {
        id: rid(),
        title: 'Module',
        lessons: [
          {
            id: rid(),
            title: 'Lesson',
            pages: [{ id: rid(), title: 'Agents', kind: 'text', markdown }],
          },
        ],
      },
    ],
  };
  const saved = await api('PUT', `/studio/drafts/${made.body.id}`, {
    session: s.teacher,
    body: { details, content },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  return saved.body;
}

const savedText = async (id) =>
  (await api('GET', `/studio/drafts/${id}`, { session: s.teacher })).body.content.modules[0]
    .lessons[0].pages[0].markdown;

tc('UI-48', async () => {
  const draft = await newDraft();
  const j = await journey('UI-48', { session: s.teacher });
  try {
    const { page: p } = j;
    await j.go(`/instructor/courses/${draft.id}`);
    const text = p.locator('#curriculum-body textarea').first();
    await text.waitFor();
    const picker = p.locator('#curriculum-body input[data-markdown-file]').first();
    const insertButton = p.getByRole('button', { name: 'Insert file' }).first();
    assert.ok(await insertButton.isVisible(), 'the toolbar has Insert file');
    await j.step('The page text box, with Insert file on its toolbar');

    // Choose the file with the cursor at the end of the text: it goes in after a blank line, tidied.
    await text.click();
    await p.keyboard.press('Control+End');
    await picker.setInputFiles({
      name: 'hierarchical-agents.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from(NOTE),
    });
    const report = p.getByRole('status').filter({ hasText: 'Inserted hierarchical-agents.md' });
    await report.waitFor();
    assert.equal(await text.inputValue(), `${INTRO}\n\n${INSERTED}`);
    const notes = await report.locator('li').allInnerTexts();
    assert.equal(notes.length, 2, notes.join(' | '));
    assert.match(notes[0], /An image uses a file path/);
    assert.match(notes[1], /HTML tags \(<details>, <summary>\)/);
    const preview = p.locator('#curriculum-body .lesson-html').first();
    await preview.locator('h1', { hasText: 'Hierarchical agents' }).waitFor();
    assert.equal(await preview.locator('sup').innerText(), '1', 'the superscript shows as one');
    assert.equal(await preview.locator('table th').count(), 2, 'the table shows as a table');
    // The Mermaid diagram is drawn as a picture of its two boxes, and its code is hidden.
    const drawn = preview.locator('figure.diagram-mermaid[data-drawn="yes"] svg');
    await drawn.waitFor({ timeout: 20_000 });
    assert.match(await drawn.textContent(), /H[\s\S]*A/, 'the boxes are labelled H and A');
    assert.equal(await preview.locator('figure.diagram-mermaid .diagram-src').isVisible(), false);
    await j.step(
      'Insert a .md file: its text goes in at the cursor and its Mermaid diagram is drawn, with notes on the image and the HTML tags',
    );

    // It is saved with the course.
    await p.getByText('All changes saved').waitFor({ timeout: 15_000 });
    assert.equal(await savedText(draft.id), `${INTRO}\n\n${INSERTED}`);

    // Undo takes the whole file out in one step.
    await p.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.equal(await text.inputValue(), INTRO);
    await j.step('Undo: the page is back to its one paragraph');

    // Wrong kind of file, and a file too large for the page: refused, the text unchanged.
    await picker.setInputFiles({
      name: 'tiers.png',
      mimeType: 'image/png',
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    });
    await p
      .getByRole('alert')
      .filter({ hasText: 'tiers.png wasn’t inserted. Choose a Markdown (.md), text (.txt), Word (.docx) or PDF (.pdf) file.' })
      .waitFor();
    await picker.setInputFiles({
      name: 'huge.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('a'.repeat(LIMITS.markdown)),
    });
    await p
      .getByRole('alert')
      .filter({
        hasText:
          /huge\.md wasn’t inserted\. It doesn’t fit: the page would have 1,00,0\d\d characters, and a page holds at most 1,00,000\. Split it/,
      })
      .waitFor();
    assert.equal(await text.inputValue(), INTRO);
    await j.step('A .png file and one too large for the page are refused, and say why');

    // Drop a file on the text box: it goes in at the cursor, here the start, before the paragraph.
    await text.click();
    await p.keyboard.press('Control+Home');
    await text.evaluate((el) => {
      const data = new DataTransfer();
      data.items.add(
        new File(['## Dropped\n\nFrom a file.'], 'dropped.md', { type: 'text/markdown' }),
      );
      el.dispatchEvent(
        new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data }),
      );
      el.dispatchEvent(
        new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }),
      );
    });
    await p.getByRole('status').filter({ hasText: 'Inserted dropped.md' }).waitFor();
    assert.equal(await text.inputValue(), `## Dropped\n\nFrom a file.\n\n${INTRO}`);
    await j.step('Drop a .md file on the text box: it goes in at the cursor');

    await p.getByRole('button', { name: 'Close this message' }).click();
    assert.equal(
      await p.getByRole('status').filter({ hasText: 'Inserted dropped.md' }).count(),
      0,
      'the message closes',
    );
  } catch (err) {
    await j
      .step(
        `FAILED here: ${String(err.message ?? err)
          .split('\n')[0]
          .slice(0, 80)}`,
      )
      .catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-49', async () => {
  const draft = await newDraft(
    [
      'How a request moves through the agents.',
      '',
      '```mermaid',
      'flowchart LR',
      '  U[User input] --> P[Planner] --> W[Workers]',
      '```',
      '',
      'A diagram with a mistake:',
      '',
      '```mermaid',
      'flowchart LR',
      '  A --> ((',
      '```',
    ].join('\n'),
  );
  const j = await journey('UI-49', { session: s.teacher });
  try {
    const { page: p } = j;
    await j.go(`/instructor/courses/${draft.id}/preview`);
    const player = p.frameLocator('iframe[title$=": preview"]');
    const figures = player.locator('figure.diagram-mermaid');
    const good = figures.nth(0);
    const bad = figures.nth(1);
    await good.locator('svg').waitFor({ timeout: 30_000 });
    assert.equal(await good.getAttribute('data-drawn'), 'yes');
    assert.match(await good.locator('svg').textContent(), /User input[\s\S]*Planner[\s\S]*Workers/);
    assert.equal(await good.locator('.diagram-src').isVisible(), false, 'its code is hidden');
    assert.equal(await player.locator('.codebox').count(), 0, 'no diagram is put in a code box');
    await bad.locator('.diagram-note').waitFor();
    assert.equal(await bad.getAttribute('data-drawn'), 'no');
    assert.ok(await bad.locator('.diagram-src').isVisible(), 'the broken one shows its code');
    assert.match(
      await bad.locator('.diagram-note').innerText(),
      /^This diagram has a mistake \(Parse error on line 2\), so it is shown as code\.$/,
    );
    await j.step(
      'The course player draws the Mermaid diagram as a picture; the one with a mistake shows its code and says so',
    );

    // The Midnight (dark) theme: the diagram is drawn again in its colours.
    const frame = p.frames().find((f) => f.url().includes('/course-preview/'));
    assert.ok(frame, 'the player frame');
    const before = await good.locator('svg').getAttribute('id');
    await frame.evaluate(() => document.documentElement.setAttribute('data-theme', 'midnight'));
    await p.waitForFunction(
      ([sel, id]) => {
        const f = document
          .querySelector('iframe[title$=": preview"]')
          ?.contentDocument?.querySelector(sel);
        const svg = f?.querySelector('svg');
        return f?.getAttribute('data-drawn') === 'yes' && svg && svg.id !== id;
      },
      ['figure.diagram-mermaid', before],
      { timeout: 20_000 },
    );
    await j.step('In the Midnight theme the diagram is drawn again, in dark colours');
  } catch (err) {
    await j
      .step(
        `FAILED here: ${String(err.message ?? err)
          .split('\n')[0]
          .slice(0, 80)}`,
      )
      .catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-50', async () => {
  const draft = await newDraft();
  const j = await journey('UI-50', { session: s.teacher });
  try {
    const { page: p } = j;
    await j.go(`/instructor/courses/${draft.id}`);
    const text = p.locator('#curriculum-body textarea').first();
    await text.waitFor();
    const picker = p.locator('#curriculum-body input[data-markdown-file]').first();
    const accept = (await picker.getAttribute('accept')).split(',');
    assert.ok(accept.includes('.docx') && accept.includes('.pdf'), 'the file picker offers Word and PDF files');
    const preview = p.locator('#curriculum-body .lesson-html').first();
    const atEnd = async () => {
      await text.click();
      await p.keyboard.press('Control+End');
    };

    // A Word file: converted, after the paragraph, with notes on checking it and the picture left out.
    await atEnd();
    await picker.setInputFiles({ name: 'orchestration.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: await makeDocx() });
    const word = p.getByRole('status').filter({ hasText: /Inserted orchestration\.docx \(from Word, [\d,]+ characters\)/ });
    await word.waitFor({ timeout: 30_000 });
    assert.equal(await text.inputValue(), `${INTRO}\n\n${DOCX_MARKDOWN}`);
    const wordNotes = await word.locator('li').allInnerTexts();
    assert.equal(wordNotes.length, 2, wordNotes.join(' | '));
    assert.match(wordNotes[0], /^Converted from Word: check the headings, lists and tables/);
    assert.match(wordNotes[1], /^A picture in the document was left out/);
    await preview.locator('h1', { hasText: 'Agent orchestration' }).waitFor();
    assert.deepEqual(await preview.locator('table tr').first().locator('th').allInnerTexts(), ['Tier', 'Role']);
    assert.equal(await preview.locator('sup').innerText(), '2');
    await j.step('Insert a Word file: converted to the page’s formatting, with its table, and a note that its picture was left out');

    // A PDF: its text rebuilt as Markdown, with a note that the structure was guessed.
    await p.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.equal(await text.inputValue(), INTRO);
    await atEnd();
    await picker.setInputFiles({ name: 'agent-notes.pdf', mimeType: 'application/pdf', buffer: makePdf() });
    const pdf = p.getByRole('status').filter({ hasText: /Inserted agent-notes\.pdf \(from PDF, [\d,]+ characters\)/ });
    await pdf.waitFor({ timeout: 30_000 });
    assert.equal(await text.inputValue(), `${INTRO}\n\n${PDF_MARKDOWN}`);
    assert.match((await pdf.locator('li').allInnerTexts()).join(' '), /^Converted from PDF: a PDF keeps text, not headings or lists, so they were guessed/);
    await preview.locator('h2', { hasText: 'Steps' }).waitFor();
    assert.equal(await preview.locator('ul li').count(), 2);
    await j.step('Insert a PDF: its text, headings and lists rebuilt from the layout, without the running header and page numbers');

    // An old Word file and a PDF with no text are refused, the text unchanged.
    await p.getByRole('button', { name: 'Undo', exact: true }).click();
    await picker.setInputFiles({ name: 'notes.doc', mimeType: 'application/msword', buffer: Buffer.from('not a docx') });
    await p.getByRole('alert').filter({ hasText: 'notes.doc wasn’t inserted. Word’s older .doc files can’t be read here. Open it in Word and save it as .docx' }).waitFor();
    await picker.setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: makeBlankPdf() });
    await p.getByRole('alert').filter({ hasText: 'scan.pdf wasn’t inserted. The PDF has no text to copy: it is probably a scan' }).waitFor({ timeout: 30_000 });
    assert.equal(await text.inputValue(), INTRO);
    await j.step('An old .doc file and a PDF with no text are refused, and say why');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-51', async () => {
  // A diagram whose labels hold HTML and script, with click actions that go to javascript:. Mermaid draws it in strict
  // mode: the labels' words show, and nothing in it runs, in the builder's preview or in the course player.
  const draft = await newDraft(
    [
      'A diagram someone tampered with:',
      '',
      '```mermaid',
      'flowchart LR',
      '  A["<img src=x onerror=window.__hit=1> Start"] --> B["<script>window.__hit=2</script> End"]',
      '  click A "javascript:window.__hit=3"',
      '  click B href "javascript:window.__hit=4"',
      '```',
    ].join('\n'),
  );
  const j = await journey('UI-51', { session: s.teacher });
  try {
    const { page: p } = j;
    const dialogs = [];
    p.on('dialog', (d) => {
      dialogs.push(d.message());
      d.dismiss().catch(() => {});
    });
    /** Nothing from the diagram ran or is set to run: no script, no on… attribute, no javascript: link. */
    const inert = async (frame, figure, where) => {
      assert.equal(await figure.getAttribute('data-drawn'), 'yes', `${where}: drawn`);
      assert.match(await figure.locator('svg').textContent(), /Start[\s\S]*End/, `${where}: the labels' words show`);
      const found = await figure.evaluate((f) => ({
        scripts: f.querySelectorAll('svg script').length,
        handlers: [...f.querySelectorAll('svg *')].flatMap((el) => [...el.attributes].filter((a) => /^on/i.test(a.name)).map((a) => `${el.tagName} ${a.name}`)),
        links: [...f.querySelectorAll('svg a')].map((a) => a.getAttribute('href') ?? a.getAttribute('xlink:href') ?? '').filter((h) => /^\s*javascript:/i.test(h)),
      }));
      assert.deepEqual(found, { scripts: 0, handlers: [], links: [] }, where);
      // Clicking the boxes does nothing either.
      for (const label of ['Start', 'End']) await figure.locator('svg').getByText(label).first().click({ force: true }).catch(() => {});
      await p.waitForTimeout(500);
      assert.equal(await frame.evaluate(() => window.__hit ?? null), null, `${where}: no code from the diagram ran`);
      assert.deepEqual(dialogs, [], `${where}: no dialog`);
    };

    await j.go(`/instructor/courses/${draft.id}`);
    const preview = p.locator('#curriculum-body .lesson-html figure.diagram-mermaid').first();
    await preview.locator('svg').waitFor({ timeout: 30_000 });
    await inert(p.mainFrame(), preview, 'builder preview');
    await j.step('The builder’s preview draws the tampered diagram with its words, and nothing in it runs, even when clicked');

    await j.go(`/instructor/courses/${draft.id}/preview`);
    const figure = p.frameLocator('iframe[title$=": preview"]').locator('figure.diagram-mermaid').first();
    await figure.locator('svg').waitFor({ timeout: 30_000 });
    const frame = p.frames().find((f) => f.url().includes('/course-preview/'));
    assert.ok(frame, 'the player frame');
    await inert(frame, figure, 'course player');
    await j.step('The course player draws it the same way: no script, no handlers, no javascript: links');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-52', async () => {
  // Word and PDF files that can't be read, and Word files over 25 MB, are refused with the reason; the text stays.
  const draft = await newDraft();
  const j = await journey('UI-52', { session: s.teacher });
  try {
    const { page: p } = j;
    await j.go(`/instructor/courses/${draft.id}`);
    const text = p.locator('#curriculum-body textarea').first();
    await text.waitFor();
    const picker = p.locator('#curriculum-body input[data-markdown-file]').first();
    const MB = 1024 * 1024;
    const refused = async (name, mimeType, buffer, reason) => {
      await picker.setInputFiles({ name, mimeType, buffer });
      await p.getByRole('alert').filter({ hasText: `${name} wasn’t inserted. ${reason}` }).waitFor({ timeout: 30_000 });
      assert.equal(await text.inputValue(), INTRO, `${name}: the text is unchanged`);
    };
    const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    await refused('broken.docx', DOCX, Buffer.from('PK\u0003\u0004 not really a Word file'), 'The Word file could not be read. Check it opens in Word, and save it again as .docx.');
    await refused('broken.pdf', 'application/pdf', Buffer.from('%PDF-1.4\nnot really a PDF\n%%EOF\n'), 'The PDF could not be read. Check it opens in a PDF reader.');
    await j.step('A damaged Word file and a damaged PDF are refused, saying how to fix them');

    // 25 MB is read (and found damaged); one byte more is too large to read at all.
    await refused('exactly-25mb.docx', DOCX, Buffer.alloc(25 * MB), 'The Word file could not be read.');
    await refused('too-large.docx', DOCX, Buffer.alloc(25 * MB + 1), 'The file is too large: Word and PDF files of up to 25 MB can be inserted.');
    await refused('too-large.pdf', 'application/pdf', Buffer.alloc(25 * MB + 1), 'The file is too large: Word and PDF files of up to 25 MB can be inserted.');
    await j.step('A file of 25 MB is read; Word and PDF files of more than 25 MB are refused as too large');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});

tc('UI-53', async () => {
  // With a long page and the Course details open, each box scrolls inside itself, and the page stays where it is.
  const lines = Array.from({ length: 200 }, (_, i) => `Line ${i + 1} of a long page.`).join('\n\n');
  const draft = await newDraft(lines);
  const j = await journey('UI-53', { session: s.teacher });
  try {
    const { page: p } = j;
    await j.go(`/instructor/courses/${draft.id}`);
    const text = p.locator('#curriculum-body textarea').first();
    await text.waitFor();
    await p.locator('#details-title').click();
    const details = p.locator('#details-body');
    await details.waitFor();

    /** The box is no taller than the window, holds more than it shows, and a wheel over it scrolls only the box. */
    const scrollsAlone = async (box, where, maxShare) => {
      await box.scrollIntoViewIfNeeded();
      const size = await box.evaluate((el) => ({ overflow: getComputedStyle(el).overflowY, client: el.clientHeight, scroll: el.scrollHeight, window: innerHeight }));
      assert.equal(size.overflow, 'auto', `${where}: has its own scroll bar`);
      assert.ok(size.scroll > size.client, `${where}: holds more than it shows (${size.scroll} > ${size.client})`);
      assert.ok(size.client <= size.window * maxShare + 1, `${where}: at most ${maxShare * 100}% of the window (${size.client} of ${size.window})`);
      const pageBefore = await p.evaluate(() => scrollY);
      await box.hover();
      await p.mouse.wheel(0, 300);
      await p.waitForFunction((el) => el.scrollTop > 0, await box.elementHandle());
      assert.equal(await p.evaluate(() => scrollY), pageBefore, `${where}: the page did not move`);
      // Scrolled to its end, more wheel does not carry on to the page (overscroll-contain).
      await box.evaluate((el) => (el.scrollTop = el.scrollHeight));
      const atEnd = await p.evaluate(() => scrollY);
      await box.hover();
      await p.mouse.wheel(0, 300);
      await p.waitForTimeout(400);
      assert.equal(await p.evaluate(() => scrollY), atEnd, `${where}: at its end, the page still did not move`);
    };
    await scrollsAlone(details, 'Course details', 1);
    await j.step('The Course details box scrolls inside itself; the page stays put, even at the box’s end');
    await scrollsAlone(text, 'page text box', 0.6);
    await j.step('The page text box (200 lines) is at most 60% of the window and scrolls inside itself');
  } catch (err) {
    await j.step(`FAILED here: ${String(err.message ?? err).split('\n')[0].slice(0, 80)}`).catch(() => {});
    throw err;
  } finally {
    await j.close();
  }
});
