/** Course recommendations (FR-DSC-008): the rules that choose, order and explain them (UT-REC-01, UT-REC-02). */
import assert from 'node:assert/strict';
import { hasInterest, pickRecommendations, recommendationText } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const NOW = new Date('2026-12-24T12:00:00Z');
const daysAgo = (d) => new Date(NOW.getTime() - d * 86_400_000);
const LANG = { id: 'lang', name: 'Programming languages' };
const course = (id, sub, extra = {}) => ({
  id, slug: id, title: id, subtitle: null, level: 'BEGINNER', subcategory: { id: sub, name: sub }, category: LANG,
  prerequisites: [], enrollmentCount: 0, ratingAvg: 0, ratingCount: 0, ...extra,
});
const taken = (id, sub, extra = {}) => ({ id, slug: id, title: id, level: 'BEGINNER', subcategoryId: sub, categoryId: 'lang', progressPct: 10, completed: false, lastAt: daysAgo(1), ...extra });
const pick = (input) => pickRecommendations({ candidates: [], interests: [], learned: [], saved: [], together: [], now: NOW, ...input });
const brief = (list) => list.map((r) => [r.id, r.reason.kind, r.reason.name]);

tc('UT-REC-01', () => {
  // Nothing known, nothing suggested, however popular.
  assert.deepEqual(pick({ candidates: [course('a', 'Python', { enrollmentCount: 9000, ratingAvg: 5, ratingCount: 900 })] }), []);

  // Interests: a subject's name before a word in a title; only whole words.
  for (const [text, interest, want] of [['Learn Java today', 'java', true], ['JavaScript basics', 'Java', false], ['C++ basics', 'C', false], ['C# basics', 'C', false], ['C basics', 'c', true], ['Intro to C++', 'C++', true], ['Anything', '  ', false], ['हिन्दी में Python', 'python', true]])
    assert.equal(hasInterest(text, interest), want, `${interest} in ${text}`);
  assert.deepEqual(brief(pick({ interests: ['python', 'Testing'], candidates: [course('x', 'Java', { title: 'Testing with Java' }), course('y', 'Python'), course('z', 'C')] })), [
    ['y', 'interest', 'python'],
    ['x', 'interest', 'Testing'],
  ]);

  // The next course of a path, more so once the one before is completed; not one whose earlier courses are missing.
  const path = [course('py-2', 'Python', { prerequisites: ['py-1'], level: 'INTERMEDIATE' }), course('py-3', 'Python', { prerequisites: ['py-1', 'py-2'], level: 'ADVANCED' }), course('py-x', 'Python')];
  const done = pick({ candidates: path, learned: [taken('py-1', 'Python', { completed: true, progressPct: 100 })] });
  assert.deepEqual(brief(done)[0], ['py-2', 'next', 'py-1']);
  assert.ok(!done.slice(0, -1).some((r) => r.id === 'py-3'), 'never before the others');

  // A subject learned long ago counts for less than one learned now.
  assert.deepEqual(pick({ candidates: [course('old', 'C'), course('new', 'Go')], learned: [taken('go-1', 'Go'), taken('c-1', 'C', { lastAt: daysAgo(400) })] }).map((r) => r.id), ['new', 'old']);
  // Below what they completed in the subject goes under the next level.
  assert.deepEqual(
    pick({ candidates: [course('low', 'Go'), course('up', 'Go', { level: 'ADVANCED' })], learned: [taken('go-2', 'Go', { level: 'INTERMEDIATE', completed: true })] }).map((r) => r.id),
    ['up', 'low'],
  );
  // So does one that skips a level, and a weak reason isn't enough for it.
  assert.deepEqual(
    pick({ candidates: [course('hard', 'Go', { level: 'ADVANCED', ratingAvg: 5, ratingCount: 50 }), course('easy', 'Go'), course('far', 'C', { level: 'ADVANCED' })], learned: [taken('go-1', 'Go', { completed: true })] }).map((r) => r.id),
    ['easy', 'hard'],
  );
});

tc('UT-REC-02', () => {
  // Learners who take both: only from three, so nobody's own choices show.
  const both = (n) => pick({ candidates: [course('b', 'Art', { category: { id: 'art', name: 'Art' } })], learned: [taken('a', 'Go')], together: [{ from: 'a', to: 'b', both: n, of: 4 }] });
  assert.deepEqual(both(2), []);
  assert.deepEqual(brief(both(3)), [['b', 'together', 'a']]);
  // Saved courses, and the wider category, are weaker reasons.
  assert.deepEqual(brief(pick({ candidates: [course('near', 'C'), course('like', 'Rust')], learned: [taken('go-1', 'Go')], saved: [{ title: 'Rust 1', subcategoryId: 'Rust' }] })), [
    ['like', 'saved', 'Rust 1'],
    ['near', 'area', 'Programming languages'],
  ]);
  // Ratings and learners only settle ties.
  assert.deepEqual(pick({ interests: ['Go'], candidates: [course('a', 'Go'), course('b', 'Go', { ratingAvg: 4.8, ratingCount: 9 })] }).map((r) => r.id), ['b', 'a']);
  // At most ten, and a mix: four of a subcategory before others, the rest only to fill the row.
  const many = [...Array.from({ length: 12 }, (_, i) => course(`p${i}`, 'Python')), course('g', 'Go'), course('h', 'Go')];
  const list = pick({ interests: ['Python'], learned: [taken('go-1', 'Go', { progressPct: 0 })], candidates: many }).map((r) => r.id);
  assert.equal(list.length, 10);
  assert.deepEqual(list.slice(4, 6), ['g', 'h']);
  // The reasons in words.
  assert.deepEqual(
    ['next', 'interest', 'together', 'subject', 'saved', 'area'].map((kind) => recommendationText({ kind, name: 'X' })),
    ['Next after X', 'Matches your interest in X', 'Learners of X also take this', 'Because you’re learning X', 'Like X, which you saved', 'More in X'],
  );
});
