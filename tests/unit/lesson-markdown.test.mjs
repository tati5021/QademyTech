import assert from 'node:assert/strict';
import { escapeStrayBrackets, renderInlineMarkdown, renderLessonMarkdown } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

tc('UT-LES-01', () => {
  const html = renderLessonMarkdown('Hi <script>alert(1)</script> [bad](javascript:alert(1)) [ok](https://qademy.test)');
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>|javascript:/);
  assert.match(html, /<a href="https:\/\/qademy\.test" target="_blank" rel="noopener noreferrer">ok<\/a>/);
  assert.equal(renderLessonMarkdown('::: tip Before you start\nNo set-up needed.\n:::'), '<div class="callout tip"><b>Before you start</b>No set-up needed.</div>');
  assert.equal(renderLessonMarkdown('```output\n<a>\n```'), '<pre class="out"><code>&lt;a&gt;</code></pre>');
  assert.equal(renderInlineMarkdown('++under++'), '<u>under</u>');
});

tc('UT-LES-02', () => {
  assert.equal(renderInlineMarkdown('E = mc^2^ and H~2~O'), 'E = mc<sup>2</sup> and H<sub>2</sub>O');
  assert.equal(renderInlineMarkdown('x^n + 1^'), 'x<sup>n + 1</sup>');
  assert.equal(renderInlineMarkdown('**CO~2~**'), '<strong>CO<sub>2</sub></strong>');
  assert.equal(renderInlineMarkdown('~~gone~~'), '<del>gone</del>');
  // A lone mark, a mark next to a space, and code are left alone.
  assert.equal(renderInlineMarkdown('2^10 and ~5 minutes'), '2^10 and ~5 minutes');
  assert.equal(renderInlineMarkdown('a ^ b ^ c'), 'a ^ b ^ c');
  assert.equal(renderInlineMarkdown('`x^2^`'), '<code>x^2^</code>');
});

tc('UT-LES-03', () => {
  assert.equal(escapeStrayBrackets('<code>vector<int> v;</code>'), '<code>vector&lt;int> v;</code>');
  assert.equal(escapeStrayBrackets('Only Grid<char, 3>::count'), 'Only Grid&lt;char, 3>::count');
  assert.equal(escapeStrayBrackets('<script>alert(1)</script>'), '&lt;script>alert(1)&lt;/script>');
  assert.equal(escapeStrayBrackets('<iframe src="x">'), '&lt;iframe src="x">');
  const kept = '<p class="x">a <b>b</b></p><svg viewBox="0 0 1 1"><path d="M0"/></svg><!-- note --><br>';
  assert.equal(escapeStrayBrackets(kept), kept);
  assert.equal(escapeStrayBrackets('<pre>x</pre><table><tr><td>1</td></tr></table>'), '<pre>x</pre><table><tr><td>1</td></tr></table>');
});
