/**
 * Watches the live site from another computer and tells you when something is wrong (NFR-010, NFR-016).
 *
 *   npm run watch              look every minute until stopped
 *   npm run watch -- --once    look once, for cron or a task scheduler (exit code 1 when something is wrong)
 *   npm run watch -- --report  how much of each month the site was up
 *
 * Run it somewhere else than the server: a server that is down can't say so. It needs Node.js and this file only; to send
 * email also the nodemailer package, which this repository has. Settings:
 *   WATCH_SITE      the site, such as https://qademy.in
 *   HEALTH_TOKEN    the same as the API's: with it the message says what is wrong, not just that something is
 *   ALERT_EMAIL     who to email, with SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and EMAIL_FROM. Use another mail
 *                   service than the site's, if you can: it may be what is wrong
 *   ALERT_WEBHOOK   an address of Slack, Mattermost, Google Chat or the like, which gets {"text": "…"}
 *   WATCH_STATE     where it remembers what it told (default: watch-state.json in this folder)
 *
 * A problem is told when it is seen twice in a row, again every 6 hours while it lasts, and once more when it is over.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const SEEN_BEFORE_TOLD = 2;
export const REMIND_MS = 6 * 60 * 60_000;
const EVERY_MS = 60_000;
const WAIT_MS = 20_000;

/** One look at the site: what is wrong, and whether learners can use it. */
export async function look(site, token, get = fetch) {
  const signal = () => AbortSignal.timeout(WAIT_MS);
  const problems = [];
  try {
    const res = await get(`${site}/courses`, { signal: signal(), headers: { 'user-agent': 'site-watch' } });
    if (!res.ok || !(await res.text()).includes('Qademy')) problems.push({ key: 'site', text: `The site answers with an error (${res.status}).` });
  } catch {
    problems.push({ key: 'site', text: 'The site doesn’t answer.' });
  }
  if (!problems.length) {
    try {
      const res = await get(`${site}/health`, { signal: signal(), headers: token ? { authorization: `Bearer ${token}` } : {} });
      const body = await res.json();
      if (body.status === 'problems') problems.push(...(body.problems ?? [{ key: 'health', text: 'Something needs attention. Look at Admin › System.' }]));
      else if (body.status !== 'ok') problems.push({ key: 'api', text: `The API answers with an error (${res.status}).` });
    } catch {
      problems.push({ key: 'api', text: 'The API doesn’t answer.' });
    }
  }
  return { problems, up: !problems.some((p) => ['site', 'api', 'down:database'].includes(p.key)) };
}

/** What to tell after a look, and what to remember. */
export function decide(state, { problems, up }, now) {
  const before = state.problems ?? {};
  const next = {};
  const tell = [];
  for (const p of problems) {
    const was = before[p.key];
    const seen = (was?.seen ?? 0) + 1;
    const entry = { text: p.text, since: was?.since ?? now, seen, toldAt: was?.toldAt ?? null };
    if (seen >= SEEN_BEFORE_TOLD && (entry.toldAt === null || now - entry.toldAt >= REMIND_MS)) {
      tell.push(entry.toldAt === null ? p.text : `Still: ${p.text}`);
      entry.toldAt = now;
    }
    next[p.key] = entry;
  }
  for (const [key, was] of Object.entries(before)) if (!next[key] && was.toldAt !== null) tell.push(`Over, after ${Math.max(1, Math.round((now - was.since) / 60_000))} min: ${was.text}`);
  const month = new Date(now).toISOString().slice(0, 7);
  const m = state.months?.[month] ?? { looks: 0, down: 0 };
  return { tell, state: { problems: next, months: { ...state.months, [month]: { looks: m.looks + 1, down: m.down + (up ? 0 : 1) } } } };
}

export const uptime = ({ looks, down }) => (looks ? ((looks - down) / looks) * 100 : 100);

async function send(site, lines, env) {
  const text = `Qademy (${site}):\n${lines.map((l) => `• ${l}`).join('\n')}`;
  const ways = [];
  if (env.ALERT_WEBHOOK) {
    ways.push(
      fetch(env.ALERT_WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(WAIT_MS) }).then((r) => {
        if (!r.ok) throw new Error(`the webhook answered ${r.status}`);
      }),
    );
  }
  if (env.ALERT_EMAIL) {
    ways.push(
      import('nodemailer').then(({ default: mail }) => {
        const port = Number(env.SMTP_PORT || 1025);
        const transport = mail.createTransport({ host: env.SMTP_HOST || 'localhost', port, secure: port === 465, auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined });
        return transport.sendMail({ from: env.EMAIL_FROM || 'Qademy <no-reply@qademy.test>', to: env.ALERT_EMAIL, subject: lines.every((l) => l.startsWith('Over')) ? 'Qademy works again' : 'Qademy needs attention', text });
      }),
    );
  }
  if (!ways.length) return;
  const failed = (await Promise.allSettled(ways)).filter((r) => r.status === 'rejected');
  for (const f of failed) console.error(`Could not be told: ${f.reason.message}`);
  if (failed.length === ways.length) throw new Error('nobody was told');
}

async function main(env, args) {
  const site = (env.WATCH_SITE || 'http://localhost:3000').replace(/\/+$/, '');
  const file = env.WATCH_STATE || join(import.meta.dirname, 'watch-state.json');
  let state = {};
  if (existsSync(file)) {
    try {
      state = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      console.error(`${file} can't be read; starting anew.`);
    }
  }
  if (args.includes('--report')) {
    for (const [month, m] of Object.entries(state.months ?? {})) console.log(`${month}: up ${uptime(m).toFixed(2)}% of ${m.looks} looks`);
    return 0;
  }
  if (!env.ALERT_EMAIL && !env.ALERT_WEBHOOK) console.error('Neither ALERT_EMAIL nor ALERT_WEBHOOK is set: problems are only written here.');
  for (;;) {
    const seen = await look(site, env.HEALTH_TOKEN);
    const { tell, state: next } = decide(state, seen, Date.now());
    for (const line of tell) console.log(`${new Date().toISOString()} ${line}`);
    try {
      if (tell.length) await send(site, tell, env);
      state = next;
    } catch {
      // Nobody knows yet: what was to be told is kept as it was, and told at the next look.
      state = { ...next, problems: Object.fromEntries([...Object.entries(state.problems ?? {}), ...Object.entries(next.problems).map(([k, p]) => [k, { ...p, toldAt: state.problems?.[k]?.toldAt ?? null }])]) };
    }
    writeFileSync(`${file}.new`, JSON.stringify(state));
    renameSync(`${file}.new`, file);
    if (args.includes('--once')) return seen.problems.length ? 1 : 0;
    await new Promise((r) => setTimeout(r, EVERY_MS));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main(process.env, process.argv.slice(2));
