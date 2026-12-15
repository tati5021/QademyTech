/**
 * Diagrams written as code in lesson pages (FR-INS-004): suite UT-DGM. A ```mermaid block becomes the figure the course
 * player and the builder's preview draw as a picture, its code escaped, and the lesson HTML sanitizer keeps it.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-DGM-01', async () => {
  const { renderLessonMarkdown, renderPageHtml, diagramHtml, DIAGRAM_LANGUAGES } =
    await import('@qademy/shared');
  assert.deepEqual(DIAGRAM_LANGUAGES, ['mermaid']);

  // A Mermaid block, with ``` or ~~~, in any case: the figure holding the code, escaped, not a code box (<pre>).
  const code = 'flowchart LR\n  A["<b>User</b> & co"] --> B\n';
  const figure =
    '<figure class="diagram diagram-mermaid" aria-label="Diagram"><div class="diagram-src">flowchart LR\n  A[&quot;&lt;b&gt;User&lt;/b&gt; &amp; co&quot;] --&gt; B</div></figure>';
  assert.equal(renderLessonMarkdown('```mermaid\n' + code + '```'), figure);
  assert.equal(renderLessonMarkdown('~~~Mermaid\n' + code + '~~~'), figure);
  assert.equal(diagramHtml('mermaid', code).trim(), figure);
  assert.ok(
    !renderLessonMarkdown('```mermaid\n' + code + '```').includes('<pre'),
    'the player wraps every <pre> in a code box',
  );
  // Text around it, and inside a tip box.
  assert.equal(
    renderLessonMarkdown('Before.\n\n```mermaid\nflowchart TD\n```\n\nAfter.'),
    '<p>Before.</p>\n<figure class="diagram diagram-mermaid" aria-label="Diagram"><div class="diagram-src">flowchart TD</div></figure>\n<p>After.</p>',
  );
  assert.match(
    renderLessonMarkdown('::: tip Flow\n```mermaid\nflowchart TD\n```\n:::'),
    /<div class="callout tip"><b>Flow<\/b><figure class="diagram diagram-mermaid"/,
  );
  // Other code, and the other diagram languages, stay code.
  assert.equal(
    renderLessonMarkdown('```python\nprint(1)\n```'),
    '<pre><code class="language-python">print(1)</code></pre>',
  );
  assert.equal(
    renderLessonMarkdown('```plantuml\n@startuml\n```'),
    '<pre><code class="language-plantuml">@startuml</code></pre>',
  );
  // A page, as published.
  assert.ok(
    renderPageHtml({ title: 'P', markdown: '```mermaid\nflowchart TD\n```' }).includes(
      'class="diagram diagram-mermaid"',
    ),
  );

  // The sanitizer for lesson HTML (HTML pages, imported packages) keeps the figure, its classes and its code.
  const { sanitizeLessonHtml } =
    await import('../../apps/api/dist/modules/courses/course-import.js');
  // (It writes &quot; in text as a plain ", the same text.)
  const plain = (html) => html.replaceAll('&quot;', '"');
  assert.equal(plain(sanitizeLessonHtml(figure)), plain(figure));
});
