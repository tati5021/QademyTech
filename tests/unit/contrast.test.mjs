/** The brand's colours against WCAG 2.1 AA (NFR-012): borders of fields and controls, and text, on the backgrounds they are used on. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tc } from '../scripts/tc.mjs';

const css = readFileSync(new URL('../../packages/brand/tokens.css', import.meta.url), 'utf8');
/** A token's colour, following var(--other). */
function colour(name) {
  const value = new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1].trim();
  assert.ok(value, `--${name} is a token`);
  const other = /^var\(--(.+)\)$/.exec(value);
  return other ? colour(other[1]) : value;
}
const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [light(colour(a)), light(colour(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

tc('UT-A11-01', () => {
  for (const bg of ['white', 'gray-50', 'gray-100']) {
    assert.ok(ratio('border-strong', bg) >= 3, `field borders on ${bg}: ${ratio('border-strong', bg).toFixed(2)}, at least 3`);
    for (const text of ['text', 'text-secondary', 'primary']) assert.ok(ratio(text, bg) >= 4.5, `${text} on ${bg}: ${ratio(text, bg).toFixed(2)}, at least 4.5`);
  }
});
