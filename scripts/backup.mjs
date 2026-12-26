/**
 * Backups of the database and the files people uploaded (NFR-010: daily, so at most 24 hours are lost).
 *
 *   npm run backup                        make a backup, prove that it restores, and remove the oldest ones
 *   npm run backup -- --check             say whether the newest backup is less than 26 hours old (exit code 1 if not)
 *   npm run backup -- --restore <folder>  put a backup into the database DATABASE_URL names, which has to be empty;
 *                                         the files are unpacked in <folder>/files, to be moved into place by hand
 *
 * Run the first once a day on the live server (cron: 30 21 * * *  is 3 am in India). A backup on the same disk is lost with
 * it, so BACKUP_COPY_TO names a second place: a folder on another disk or computer, or a remote of rclone (rclone.org), such
 * as "offsite:qademy". A backup holds personal data: keep both as private as the database, and make the remote an encrypted
 * one (rclone's "crypt"). The copy is compared with the backup, and keeps as many backups.
 *
 * Settings: BACKUP_DIR (default ./backups), BACKUP_KEEP (how many to keep, default 14), PG_CONTAINER (run pg_dump and
 * pg_restore in this Docker container, when they are not installed here). The secrets in .env are not in a backup; keep
 * them somewhere safe too: without DATA_ENCRYPTION_KEY the payout and tax details can't be read.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';

const ROOT = resolve(import.meta.dirname, '..');
const { values: args } = parseArgs({ options: { check: { type: 'boolean' }, restore: { type: 'string' } } });
const DIR = resolve(ROOT, process.env.BACKUP_DIR || 'backups');
const KEEP = Math.max(1, Number(process.env.BACKUP_KEEP) || 14);
const COPY_TO = (process.env.BACKUP_COPY_TO || '').trim();
/** "offsite:qademy" is rclone's; "D:/backups" is a folder. */
const isRemote = (place) => /^[\w-]{2,}:/.test(place);
const NAME = /^qademy-\d{8}-\d{6}$/;
const CHECK_DB = 'qademy_restore_check';
const url = new URL(process.env.DATABASE_URL || 'postgresql://qademy:qademy@localhost:5432/qademy');
const db = decodeURIComponent(url.pathname.slice(1));
const user = decodeURIComponent(url.username);
const container = process.env.PG_CONTAINER;

/** Run a program; resolves with what it printed, or writes that to a file. Its error text is the reason when it fails. */
async function run(command, params, { from, to, env, cwd } = {}) {
  const child = spawn(command, params, { cwd, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let out = '';
  let err = '';
  child.stderr.on('data', (d) => (err += d));
  const ended = new Promise((done, fail) => {
    child.on('error', fail);
    child.on('close', (code) => (code === 0 ? done() : fail(new Error(`${command} ended with ${code}: ${err.trim().slice(-1500)}`))));
  });
  const reading = to ? pipeline(child.stdout, createWriteStream(to, { mode: 0o600 })) : (async () => { for await (const d of child.stdout) out += d; })();
  // A program that stops early closes its input: what it says about it matters, not the broken pipe.
  const writing = from ? pipeline(createReadStream(from), child.stdin).catch(() => {}) : child.stdin.end();
  await Promise.all([ended, reading, writing]);
  return out;
}
/** A PostgreSQL program, here or in the container. The password never shows in the list of processes. */
function pg(program, params, options = {}) {
  if (container) return run('docker', ['exec', '-i', container, program, '-U', user, ...params], options);
  return run(program, ['-h', url.hostname, '-p', url.port || '5432', '-U', user, ...params], { ...options, env: { PGPASSWORD: decodeURIComponent(url.password), ...(url.searchParams.get('sslmode') ? { PGSSLMODE: url.searchParams.get('sslmode') } : {}) } });
}
const sql = async (database, query) => (await pg('psql', ['-d', database, '-At', '-v', 'ON_ERROR_STOP=1', '-c', query])).trim();
/** The rows in every table, to compare a restored copy with. */
const countRows = async (database) => {
  const tables = (await sql(database, `select quote_ident(tablename) from pg_tables where schemaname = 'public' order by 1`)).split(/\r?\n/).filter(Boolean);
  if (!tables.length) return {};
  const rows = await sql(database, tables.map((t) => `select '${t.replaceAll("'", "''")}', count(*) from ${t}`).join(' union all '));
  return Object.fromEntries(rows.split(/\r?\n/).map((r) => r.split('|')).map(([t, n]) => [t, Number(n)]));
};
const sha256 = async (file) => {
  const hash = createHash('sha256');
  await pipeline(createReadStream(file), hash);
  return hash.digest('hex');
};
const manifestOf = (folder) => JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'));
/** The finished backups, newest first. */
const backups = () => (existsSync(DIR) ? readdirSync(DIR).filter((n) => NAME.test(n) && existsSync(join(DIR, n, 'manifest.json'))).sort().reverse() : []);

/** The folders of files that people made; the site is not whole without them. */
const FILES = {
  uploads: resolve(process.env.UPLOADS_DIR || join(ROOT, 'apps', 'api', 'uploads')),
  courses: process.env.COURSES_DIR && resolve(process.env.COURSES_DIR),
  previews: process.env.COURSE_PREVIEWS_DIR && resolve(process.env.COURSE_PREVIEWS_DIR),
  archive: process.env.COURSE_ARCHIVE_DIR && resolve(process.env.COURSE_ARCHIVE_DIR),
};

async function backup() {
  const name = `qademy-${new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)}`;
  const partial = join(DIR, `${name}.partial`);
  mkdirSync(partial, { recursive: true, mode: 0o700 });
  try {
    const files = {};
    await pg('pg_dump', ['-Fc', '--no-owner', '--no-privileges', db], { to: join(partial, 'database.dump') });
    for (const [what, folder] of Object.entries(FILES)) {
      if (!folder || !existsSync(folder)) continue;
      // tar runs in the folder that holds the archive: a drive letter in its name would be taken for another computer.
      await run('tar', ['-czf', '-', '-C', dirname(folder), basename(folder)], { to: join(partial, `${what}.tar.gz`) });
    }
    const rows = await restoredRows(join(partial, 'database.dump'));
    if (!Object.values(rows).some((n) => n > 0)) throw new Error('the restored copy has no rows in it');
    for (const f of readdirSync(partial)) files[f] = await sha256(join(partial, f));
    writeFileSync(join(partial, 'manifest.json'), JSON.stringify({ madeAt: new Date().toISOString(), database: db, rows, files }, null, 2), { mode: 0o600 });
    renameSync(partial, join(DIR, name));
    const total = Object.values(rows).reduce((a, b) => a + b, 0);
    console.log(`Backup ${join(DIR, name)}: ${Object.keys(rows).length} tables and ${total} rows restored in a trial; ${Object.keys(files).length} files.`);
  } catch (err) {
    rmSync(partial, { recursive: true, force: true });
    throw err;
  }
  for (const old of backups().slice(KEEP)) {
    rmSync(join(DIR, old), { recursive: true, force: true });
    console.log(`Removed the old backup ${old}.`);
  }
  if (COPY_TO) await copy(name);
}

/** Puts a finished backup in the second place too, and proves that it arrived whole. */
async function copy(name) {
  const from = join(DIR, name);
  if (isRemote(COPY_TO)) {
    const to = `${COPY_TO.replace(/\/+$/, '')}/${name}`;
    await run('rclone', ['copy', from, to]);
    await run('rclone', ['check', '--one-way', '--download', from, to]);
    const there = (await run('rclone', ['lsf', '--dirs-only', COPY_TO])).split(/\r?\n/).map((n) => n.replace(/\/$/, ''));
    for (const old of there.filter((n) => NAME.test(n)).sort().reverse().slice(KEEP)) await run('rclone', ['purge', `${COPY_TO.replace(/\/+$/, '')}/${old}`]);
  } else {
    const place = resolve(ROOT, COPY_TO);
    // A disk that isn't there must not be taken for an empty folder on this one.
    if (!existsSync(place)) throw new Error(`the backup is made, but its second place ${place} isn’t there`);
    const to = join(place, name);
    cpSync(from, `${to}.partial`, { recursive: true });
    for (const [f, sum] of Object.entries(manifestOf(`${to}.partial`).files)) if ((await sha256(join(`${to}.partial`, f))) !== sum) throw new Error(`the copy of ${f} is damaged`);
    renameSync(`${to}.partial`, to);
    for (const old of readdirSync(place).filter((n) => NAME.test(n)).sort().reverse().slice(KEEP)) rmSync(join(place, old), { recursive: true, force: true });
  }
  console.log(`Copied to ${COPY_TO}, and compared.`);
}

/** Restore a dump into a database of its own and count its rows: a backup nobody restored is only a hope. */
async function restoredRows(dump) {
  await sql(db, `drop database if exists ${CHECK_DB} with (force)`);
  await sql(db, `create database ${CHECK_DB}`);
  try {
    await pg('pg_restore', ['--exit-on-error', '--no-owner', '-d', CHECK_DB], { from: dump });
    return await countRows(CHECK_DB);
  } finally {
    await sql(db, `drop database if exists ${CHECK_DB} with (force)`);
  }
}

async function restore(folder) {
  const { files, rows, madeAt } = manifestOf(folder);
  for (const [f, sum] of Object.entries(files)) if ((await sha256(join(folder, f))) !== sum) throw new Error(`${f} is damaged: it isn’t what was backed up`);
  const there = Object.keys(await countRows(db));
  if (there.length) throw new Error(`the database ${db} isn’t empty (${there.length} tables). Make a new one, name it in DATABASE_URL, and try again`);
  await pg('pg_restore', ['--exit-on-error', '--single-transaction', '--no-owner', '-d', db], { from: join(folder, 'database.dump') });
  const now = await countRows(db);
  const wrong = Object.keys(rows).filter((t) => now[t] !== rows[t]);
  if (wrong.length) throw new Error(`these tables came back different: ${wrong.join(', ')}`);
  const into = join(folder, 'files');
  mkdirSync(into, { recursive: true });
  for (const f of Object.keys(files).filter((x) => x.endsWith('.tar.gz'))) await run('tar', ['-xzf', '-', '-C', '.'], { from: join(folder, f), cwd: into });
  console.log(`Restored the backup of ${madeAt} into ${db}. The files are in ${into}: move them to the folders .env names, then rebuild the search index.`);
}

function check() {
  const [newest] = backups();
  const age = newest ? (Date.now() - Date.parse(manifestOf(join(DIR, newest)).madeAt)) / 3_600_000 : Infinity;
  console.log(newest ? `The newest backup is ${newest}, ${age.toFixed(1)} hours old.` : `There is no backup in ${DIR}.`);
  if (age > 26) process.exitCode = 1;
}

try {
  if (args.check) check();
  else if (args.restore) await restore(resolve(args.restore));
  else await backup();
} catch (err) {
  console.error(`The backup failed: ${err.message}`);
  process.exitCode = 1;
}
