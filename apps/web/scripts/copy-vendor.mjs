/**
 * Copies browser libraries the course player loads from the site into public/vendor/ (not in git), before the web app
 * starts or builds:
 *
 *   /vendor/mermaid.min.js   draws diagrams written as code in lesson pages (the player's js/diagrams.js loads it only
 *                            on pages that have one). One copy for the whole site, so course packages stay small.
 *   /vendor/pdf.worker.min.mjs   pdf.js's worker, which reads a PDF inserted into a page in the course builder.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'vendor');
mkdirSync(out, { recursive: true });
copyFileSync(require.resolve('mermaid/dist/mermaid.min.js'), join(out, 'mermaid.min.js'));
copyFileSync(require.resolve('pdfjs-dist/build/pdf.worker.min.mjs'), join(out, 'pdf.worker.min.mjs'));
