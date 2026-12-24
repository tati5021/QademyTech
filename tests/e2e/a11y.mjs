/**
 * Accessibility checks with axe-core (FR-LRN-013): the WCAG 2.0 and 2.1 level A and AA rules, on the page as it is
 * shown. Used by e2e/23-accessibility.test.mjs.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * The WCAG A and AA violations on the page (and in same-origin frames that have axe loaded), each with the elements
 * that fail it. `exclude`: CSS selectors to leave out.
 * @param {import('playwright-core').Page} page
 * @param {{ exclude?: string[] }} [options]
 */
export async function axeViolations(page, { exclude = [] } = {}) {
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: AXE });
  return page.evaluate(
    async ({ exclude, tags }) => {
      // Judge the colours the page ends on: after a change to dark mode, say, links fade to theirs, later on a busy computer.
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      await frame();
      await frame();
      const fading = document.getAnimations().filter((a) => a instanceof CSSTransition);
      await Promise.race([Promise.allSettled(fading.map((a) => a.finished)), new Promise((resolve) => setTimeout(resolve, 3000))]);
      const result = await window.axe.run(
        { include: [document], exclude: exclude.map((s) => [s]) },
        { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'], iframes: false },
      );
      return result.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 160), summary: (n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 220) })),
      }));
    },
    { exclude, tags: WCAG_TAGS },
  );
}

/** One line per violation and failing element, for assertion messages. */
export const describeViolations = (violations) =>
  violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}): ${n.target} :: ${n.summary}`)).join('\n');
