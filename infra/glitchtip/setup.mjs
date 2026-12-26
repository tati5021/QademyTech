/**
 * npm run errors:up - starts GlitchTip, where errors of the website, API, worker and mobile app are collected (NFR-016),
 * and prints the settings for .env. Safe to run again: it changes nothing that exists.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '.env');
const random = (bytes) => randomBytes(bytes).toString('hex');

if (!existsSync(envFile)) {
  const text = `# Settings of GlitchTip on this server, made by npm run errors:up. Not in git: it holds passwords.
SECRET_KEY=${random(32)}
DB_PASSWORD=${random(16)}
# The first account, which is made when GlitchTip starts for the first time. Problems are emailed to it.
ADMIN_EMAIL=errors-admin@qademy.test
ADMIN_PASSWORD=${random(10)}
# On the live server: GlitchTip's own https address, and the mail server as smtp://user:password@host:587/?tls=True
GLITCHTIP_DOMAIN=
EMAIL_URL=
FROM_EMAIL=
# Reports are deleted after this many days (90).
KEEP_DAYS=
`;
  writeFileSync(envFile, text, { mode: 0o600 });
  console.log(`Made ${envFile}`);
}
const settings = Object.fromEntries(
  readFileSync(envFile, 'utf8')
    .split(/\r?\n/)
    .map((l) => /^([A-Z_]+)=(.*)$/.exec(l))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim()]),
);
const compose = (args, options) => execFileSync('docker', ['compose', '-f', join(here, 'compose.yml'), '--env-file', envFile, ...args], options);

compose(['up', '-d', '--wait'], { stdio: 'inherit' });
const out = compose(['exec', '-T', '-e', 'ADMIN_EMAIL', '-e', 'ADMIN_PASSWORD', 'glitchtip', 'python', 'manage.py', 'shell', '-c', readFileSync(join(here, 'setup.py'), 'utf8')], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, ADMIN_EMAIL: settings.ADMIN_EMAIL, ADMIN_PASSWORD: settings.ADMIN_PASSWORD },
});
const dsns = JSON.parse(/^DSNS (.*)$/m.exec(out)[1]);
console.log(`
GlitchTip is ready at ${settings.GLITCHTIP_DOMAIN || 'http://localhost:8100'}
Sign in as ${settings.ADMIN_EMAIL}; the password is ADMIN_PASSWORD in ${envFile}

Settings for .env (then restart the API and the worker):
ERROR_DSN_API=${dsns.API}
ERROR_DSN_WORKER=${dsns.Worker}
ERROR_DSN_WEBSITE=${dsns.Website}
ERROR_DSN_MOBILE=${dsns['Mobile app']}

The web server needs ERROR_DSN_WEBSITE too; while developing, put that line in apps/web/.env.local.`);
