/**
 * Course reviews (FR-COM-002): suite UT-REV. What a review may contain, how its text is cleaned, and how reviewers are
 * named in public.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

tc('UT-REV-01', async () => {
  const { checkReview, reviewerName, REVIEW_LIMITS } = await import('@qademy/shared');
  assert.equal(REVIEW_LIMITS.body, 2000);

  // Stars: a whole number from 1 to 5, and nothing else.
  for (const rating of [1, 2, 3, 4, 5])
    assert.deepEqual(checkReview({ rating }), { ok: true, rating, body: null });
  for (const input of [
    { rating: 0 },
    { rating: 6 },
    { rating: 4.5 },
    { rating: '5' },
    { rating: null },
    {},
    null,
    undefined,
  ]) {
    assert.deepEqual(
      checkReview(input),
      { ok: false, message: 'Choose from 1 to 5 stars.' },
      JSON.stringify(input),
    );
  }

  // Text: optional, cleaned, and within the limit.
  assert.equal(checkReview({ rating: 3, body: null }).body, null);
  assert.equal(checkReview({ rating: 3, body: '   \n\n ' }).body, null, 'blank is no text');
  assert.deepEqual(checkReview({ rating: 3, body: 42 }), {
    ok: false,
    message: 'Write the review as text.',
  });
  assert.equal(
    checkReview({ rating: 3, body: '  Great\u0007 course.\r\n\r\n\r\n\r\nWould\ttake again.  ' })
      .body,
    'Great course.\n\nWould\ttake again.',
  );
  assert.equal(checkReview({ rating: 3, body: 'x'.repeat(2000) }).ok, true);
  assert.deepEqual(checkReview({ rating: 3, body: 'x'.repeat(2001) }), {
    ok: false,
    message: 'Keep your review to 2,000 characters.',
  });

  // Reviewers show by first name and the initial of the last.
  assert.equal(reviewerName('priya sharma'), 'priya S.');
  assert.equal(reviewerName('  Arun   Kumar Rao '), 'Arun R.');
  assert.equal(reviewerName('Madonna'), 'Madonna');
  assert.equal(reviewerName('   '), 'Qademy learner');
});
