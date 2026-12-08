import { test } from 'node:test';
import { testCases } from '../test-cases.mjs';

const byId = new Map(testCases.map((c) => [c.id, c]));

/**
 * Declare the automated test for a catalogued test case. The test is named "<id> <title>", which is how the
 * runner (scripts/run.mjs) links each result back to the catalog and its requirements.
 * @param {string} id test case ID from test-cases.mjs
 * @param {(t: import('node:test').TestContext) => unknown} fn
 * @param {import('node:test').TestOptions} [options]
 */
export function tc(id, fn, options = {}) {
  const c = byId.get(id);
  if (!c) throw new Error(`Test case ${id} is not in test-cases.mjs`);
  return test(`${id} ${c.title}`, options, fn);
}
