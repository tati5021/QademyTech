#!/usr/bin/env node
/**
 * Fails when the Prisma packages are not on one major version.
 *
 * The prisma CLI must match @prisma/client (and @prisma/adapter-pg): Prisma 7 reads the database URL from
 * packages/db/prisma.config.ts, and a 6.x CLI refuses the schema without it (P1012), which broke `npm run build`
 * on main from d4d0eee to 45c1032. Checks both what packages/db/package.json asks for and what package-lock.json
 * installs. Run by CI before the build, and locally with `npm run check:deps`.
 */
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const PACKAGES = ['prisma', '@prisma/client', '@prisma/adapter-pg'];

const db = read('packages/db/package.json');
const declared = { ...db.dependencies, ...db.devDependencies };
const lock = read('package-lock.json').packages ?? {};

const major = (v) => /(\d+)\./.exec(v ?? '')?.[1] ?? null;
const rows = PACKAGES.map((name) => ({
  name,
  range: declared[name] ?? null,
  installed: lock[`node_modules/${name}`]?.version ?? lock[`packages/db/node_modules/${name}`]?.version ?? null,
}));

const problems = [];
for (const r of rows) {
  if (!r.range) problems.push(`${r.name} is not listed in packages/db/package.json`);
  if (!r.installed) problems.push(`${r.name} is not in package-lock.json: run npm install`);
}
const majors = new Set(rows.flatMap((r) => [major(r.range), major(r.installed)]).filter(Boolean));
if (majors.size > 1) problems.push(`the Prisma packages are on different major versions (${[...majors].sort().join(' and ')}); keep prisma, @prisma/client and @prisma/adapter-pg on one`);

for (const r of rows) console.log(`${r.name.padEnd(20)} wants ${String(r.range).padEnd(10)} installed ${r.installed}`);
if (problems.length) {
  for (const p of problems) console.error(`✖ ${p}`);
  process.exit(1);
}
console.log('✔ Prisma packages are on one major version');
