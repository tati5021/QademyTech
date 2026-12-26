/**
 * Course search (FR-DSC-002): suite UT-SRC. What the search index keeps for a course, and the database search used
 * without Meilisearch.
 */
import assert from 'node:assert/strict';
import { tc } from '../scripts/tc.mjs';

const row = {
  id: 'course1',
  title: 'Python File Processing',
  subtitle: null,
  translations: { hi: { title: 'शीर्षक', subtitle: '', description: '', outcomes: [], requirements: [] } },
  description: 'Read and write files.',
  outcomes: ['Parse CSV files'],
  instructor: { name: 'Test Instructor' },
  category: { name: 'Python', parent: { name: 'Programming languages' } },
  sections: [
    {
      title: 'Files',
      lectures: [
        { title: 'Opening files', topic: 'Files' },
        { title: 'Closing files', topic: null },
      ],
    },
    { title: 'CSV', lectures: [{ title: 'Opening files', topic: '' }] },
  ],
};

tc('UT-SRC-01', async () => {
  const { courseSearchDocument, databaseSearchWhere, searchQuery, SEARCHABLE_ATTRIBUTES } =
    await import('../../apps/api/dist/modules/catalog/course-search.js');

  // The document: every searched field, the category path, and each syllabus line once.
  assert.deepEqual(courseSearchDocument(row), {
    id: 'course1',
    title: 'Python File Processing',
    subtitle: '',
    translations: ['शीर्षक'],
    category: ['Programming languages', 'Python'],
    outcomes: ['Parse CSV files'],
    syllabus: ['Files', 'Opening files', 'Closing files', 'CSV'],
    description: 'Read and write files.',
    instructor: 'Test Instructor',
  });
  assert.deepEqual(courseSearchDocument({ ...row, category: null }).category, []);
  // Matches in the title rank first, the description and instructor last.
  assert.deepEqual(SEARCHABLE_ATTRIBUTES, [
    'title',
    'subtitle',
    'translations',
    'category',
    'outcomes',
    'syllabus',
    'description',
    'instructor',
  ]);

  // The database search: every word, each in any searched field, ignoring case; at most ten words.
  const where = databaseSearchWhere('  csv   Files ');
  assert.equal(where.AND.length, 2);
  const [first] = where.AND;
  assert.deepEqual(first.OR[0], { title: { contains: 'csv', mode: 'insensitive' } });
  assert.deepEqual(
    first.OR.map((o) => Object.keys(o)[0]),
    ['title', 'subtitle', 'translations', 'translations', 'description', 'category', 'sections'],
  );
  assert.equal(
    databaseSearchWhere(Array.from({ length: 15 }, (_, i) => `w${i}`).join(' ')).AND.length,
    10,
  );

  // Hyphenated words are searched whole; quoted searches are left alone.
  assert.equal(searchQuery('zzzz-no-match'), '"zzzz-no-match"');
  assert.equal(searchQuery('  object-oriented   pyhton '), '"object-oriented" pyhton');
  assert.equal(searchQuery('c++ - files'), 'c++ - files', 'a lone dash is not a hyphenated word');
  assert.equal(searchQuery('"file processing" x-y'), '"file processing" x-y');
});
