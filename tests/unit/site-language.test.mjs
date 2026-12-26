/** Qademy's own pages in other languages (FR-ADV-008): the messages are complete, and what is missing shows in English. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inReadersLanguage, parseTranslations, RECOMMENDATION_TEXT, siteLanguage, SITE_LANGUAGES, translationProblems, translator } from '@qademy/shared';
import { tc } from '../scripts/tc.mjs';

const WEB = fileURLToPath(new URL('../../apps/web/src/', import.meta.url));
const files = readdirSync(WEB, { recursive: true }).filter((f) => /\.tsx?$/.test(f) && !f.startsWith('messages'));
const LITERAL = String.raw`'((?:[^'\\\n]|\\.)+)'`;
const unquote = (s) => s.replace(/\\(.)/g, '$1');

/** The texts written inside t(…) in the web app, also both sides of t(x ? 'a' : 'b'). */
function textsInCode() {
  const found = new Map();
  for (const f of files) {
    const code = readFileSync(join(WEB, f), 'utf8');
    if (!/\b(useT|getT)\b/.test(code)) continue;
    const add = (text) => found.set(unquote(text), f);
    for (const [, text] of code.matchAll(new RegExp(String.raw`\btx?\(${LITERAL}`, 'g'))) add(text);
    for (const [, text] of code.matchAll(new RegExp(String.raw`\brich\(\w+, ${LITERAL}`, 'g'))) add(text);
    for (const [, a, b] of code.matchAll(new RegExp(String.raw`\btx?\([^'\n]*\? ${LITERAL} : ${LITERAL}`, 'g'))) [a, b].forEach(add);
    for (const [, a, b] of code.matchAll(new RegExp(String.raw`\bcount\([^'\n]*, ${LITERAL}, ${LITERAL}\)`, 'g'))) [a, b].forEach(add);
  }
  // The home page's own texts, which are kept beside it.
  const home = readFileSync(join(WEB, 'content/home.ts'), 'utf8');
  for (const [, text] of home.matchAll(new RegExp(String.raw`\b(?:title|body|detail|text|linkLabel): ${LITERAL}`, 'g'))) found.set(unquote(text), 'content/home.ts');
  for (const text of Object.values(RECOMMENDATION_TEXT)) found.set(text, 'recommendations');
  return found;
}
const values = (text) => [...text.matchAll(/\{\w+\}/g)].map(([v]) => v).sort();

tc('UT-LNG-01', async () => {
  const texts = textsInCode();
  assert.ok(texts.size > 150, `only ${texts.size} texts found: has t() changed?`);
  for (const { code } of SITE_LANGUAGES.filter((l) => l.code !== 'en')) {
    const { [code]: messages } = await import(new URL(`../../apps/web/src/messages/${code}.ts`, import.meta.url));
    const missing = [...texts].filter(([text]) => !messages[text]?.trim()).map(([text, f]) => `${f}: ${text}`);
    assert.deepEqual(missing, [], `without ${code}`);
    for (const [en, other] of Object.entries(messages)) {
      // A finished sentence may leave out a word its language doesn't need, such as "day" or "days".
      if (en.endsWith('##said')) assert.deepEqual(values(other).filter((v) => !values(en).includes(v)), [], `values of “${en}” in ${code}`);
      else assert.deepEqual(values(other), values(en), `values of “${en}” in ${code}`);
    }
  }
});

tc('UT-LNG-02', () => {
  const t = translator({ 'Log in': 'लॉग इन करें', '{n} hours': '{n} घंटे' });
  assert.equal(t('Log in'), 'लॉग इन करें');
  assert.equal(t('Not translated'), 'Not translated');
  assert.equal(t('constructor'), 'constructor');
  assert.equal(t('Paid##price'), 'Paid', 'the mark of a second meaning is not shown');
  assert.equal(t('{n} hours', { n: 4 }), '4 घंटे');
  assert.equal(t('Hello {name}, {other}', { name: '$& {n}' }), 'Hello $& {n}, {other}');
  const said = translator({ 'Wait {n} minutes, {who}.##said': '{who}, {n} मिनट रुकें।', '{n} hours##said': '{n} घंटे', Test: 'टेस्ट' });
  assert.equal(said('Wait 5 minutes, Test.'), 'टेस्ट, 5 मिनट रुकें।', 'a finished sentence is found by its pattern');
  assert.equal(said('Wait 5 minutes, A.*$ (b)?.'), 'A.*$ (b)?, 5 मिनट रुकें।');
  assert.equal(said('Wait 5 minutes, 2 hours.'), '2 घंटे, 5 मिनट रुकें।', 'also inside it');
  assert.equal(said('Please Wait 5 minutes, Test.'), 'Please Wait 5 minutes, Test.', 'only the whole sentence');
  for (const [given, expected] of [['hi', 'hi'], ['en', 'en'], ['xx', 'en'], ['', 'en'], [undefined, 'en'], ['HI; x', 'en']]) assert.equal(siteLanguage(given), expected);
});

tc('UT-LNG-03', () => {
  // A 'use client' file gives server pages its components only: a class name or function taken from one breaks the page.
  const read = (f) => readFileSync(join(WEB, f), 'utf8');
  const client = (code) => /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*['"]use client['"]/.test(code);
  const values = new Map(); // file → what it exports that isn't a component or a type
  for (const f of files) {
    const code = read(f);
    if (client(code)) values.set(f.replaceAll('\\', '/').replace(/\.tsx?$/, ''), new Set([...code.matchAll(/^export (?:const|function|async function) ([a-z]\w*|[A-Z][A-Z_\d]+)\b/gm)].map(([, name]) => name)));
  }
  const wrong = [];
  for (const f of files) {
    const code = read(f);
    if (client(code)) continue;
    // Pages, and components that run on the server; the others may be used by client components only.
    if (!/^app[\\/]/.test(f) && !/\bgetT\b/.test(code)) continue;
    for (const [, names, from] of code.matchAll(/^import \{([^}]*)\} from '((?:@\/|\.)[^']*)';/gm)) {
      const target = (from.startsWith('@/') ? from.slice(2) : join(f, '..', from)).replaceAll('\\', '/');
      for (const name of names.split(',').map((n) => n.trim().split(' as ')[0])) if (values.get(target)?.has(name)) wrong.push(`${f} takes ${name} from ${target}`);
    }
  }
  assert.deepEqual(wrong, []);
});

tc('UT-LNG-04', () => {
  const hi = { title: 'शीर्षक', subtitle: ' ', description: '', outcomes: ['एक', ' '], requirements: [] };
  const clean = { hi: { title: 'शीर्षक', subtitle: '', description: '', outcomes: ['एक'], requirements: [] } };
  assert.deepEqual(parseTranslations({ hi }), clean);
  assert.deepEqual(parseTranslations(null), {});
  assert.deepEqual(parseTranslations({ hi: {} }), {}, 'nothing written');
  for (const bad of [[], 'x', { fr: hi }, { hi: [] }, { hi: { title: 5 } }, { hi: { title: 'x'.repeat(121) } }, { hi: { outcomes: 'x' } }, { hi: { outcomes: Array(21).fill('x') } }]) assert.throws(() => parseTranslations(bad), undefined, JSON.stringify(bad).slice(0, 50));
  assert.deepEqual(translationProblems({ hi: { ...hi, title: ' ' } }, 'en'), ['Details in हिन्दी: give the title too, or clear the rest.']);
  assert.deepEqual(translationProblems({ hi: { ...hi, title: ' ' } }, 'hi'), [], 'the course is in Hindi itself');

  const courses = new Map([['a', { title: 'A course', translation: clean.hi }]]);
  const at = new Date();
  const answer = { at, total: null, list: [{ slug: 'a', title: 'A course', subtitle: 'Its subtitle', outcomes: ['One'], requirements: ['Two'] }, { slug: 'a', title: 'A path' }, { slug: 'b', title: 'A course' }], cart: { course: { slug: 'a', title: 'A course' } } };
  const before = structuredClone(answer);
  assert.deepEqual(inReadersLanguage(answer, courses), {
    at, total: null, list: [{ slug: 'a', title: 'शीर्षक', subtitle: 'Its subtitle', outcomes: ['एक'], requirements: ['Two'] }, { slug: 'a', title: 'A path' }, { slug: 'b', title: 'A course' }], cart: { course: { slug: 'a', title: 'शीर्षक' } },
  });
  assert.deepEqual(answer, before, 'the answer itself is not changed');
  assert.equal(inReadersLanguage(answer, new Map()), answer);
});
