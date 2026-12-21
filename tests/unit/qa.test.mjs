/**
 * Lecture Q&A (FR-COM-001): suite UT-QA. What a question and an answer may contain, how their text is cleaned, and the
 * order of the list.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-QA-01', async () => {
  const { checkQuestion, checkAnswer, cleanQaText, parseQaSort, QA_LIMITS } = await import('@qademy/shared');
  assert.deepEqual([QA_LIMITS.titleMin, QA_LIMITS.title, QA_LIMITS.body, QA_LIMITS.pageSize], [5, 150, 5000, 20]);

  // Titles: 5 to 150 characters, on one line.
  for (const bad of [{}, null, undefined, { title: 42 }, { title: null }])
    assert.deepEqual(checkQuestion(bad), { ok: false, message: 'Write your question.' }, JSON.stringify(bad));
  assert.deepEqual(checkQuestion({ title: 'Why?' }), {
    ok: false,
    message: 'Write your question in at least 5 characters.',
  });
  assert.deepEqual(checkQuestion({ title: '   Why?   ' }).ok, false, 'spaces around do not count');
  assert.deepEqual(checkQuestion({ title: 'Why??' }), { ok: true, title: 'Why??', body: '' });
  assert.equal(checkQuestion({ title: 'x'.repeat(150) }).ok, true);
  assert.deepEqual(checkQuestion({ title: 'x'.repeat(151) }), {
    ok: false,
    message: 'Keep the question to 150 characters; add more in the details.',
  });
  assert.equal(
    checkQuestion({ title: '  Why does\r\nthe   loop\tstop early?  ' }).title,
    'Why does the loop stop early?',
    'a title is joined onto one line',
  );

  // Details: optional text of up to 5,000 characters, cleaned.
  const title = 'Why does the loop stop?';
  assert.equal(checkQuestion({ title, body: null }).body, '');
  assert.deepEqual(checkQuestion({ title, body: 7 }), { ok: false, message: 'Write the details as text.' });
  assert.equal(
    checkQuestion({ title, body: '  I tried\u0007 this:\r\n\r\n\r\n\r\nfor i in range(3):\n    print(i)  ' }).body,
    'I tried this:\n\nfor i in range(3):\n    print(i)',
    'control characters, Windows line ends and extra blank lines go; indentation stays',
  );
  assert.equal(checkQuestion({ title, body: 'x'.repeat(5000) }).ok, true);
  assert.deepEqual(checkQuestion({ title, body: 'x'.repeat(5001) }), {
    ok: false,
    message: 'Keep the details to 5,000 characters.',
  });

  // Answers: 1 to 5,000 characters.
  for (const bad of [{}, null, { body: 3 }, { body: '' }, { body: ' \n\t ' }])
    assert.deepEqual(checkAnswer(bad), { ok: false, message: 'Write your answer.' }, JSON.stringify(bad));
  assert.deepEqual(checkAnswer({ body: '  Use range(4).\r\n' }), { ok: true, body: 'Use range(4).' });
  assert.equal(checkAnswer({ body: 'x'.repeat(5000) }).ok, true);
  assert.deepEqual(checkAnswer({ body: 'x'.repeat(5001) }), {
    ok: false,
    message: 'Keep your answer to 5,000 characters.',
  });
  assert.equal(cleanQaText('<b>kept</b> as written'), '<b>kept</b> as written', 'markup is text, not removed');

  // Sorting: most upvoted unless newest is asked for.
  assert.deepEqual(
    ['top', 'new', 'NEW', 'oldest', undefined, null, 3].map(parseQaSort),
    ['top', 'new', 'top', 'top', 'top', 'top', 'top'],
  );
});
