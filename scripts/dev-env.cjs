/**
 * Loads the repository's .env for the API and worker dev servers (node --require ../../scripts/dev-env.cjs).
 *
 * It does what --env-file-if-exists=../../.env did, but under `node --watch-path` that flag also makes Node watch the
 * whole folder the .env file is in, the repository root, so every write to node_modules or the web app's .next cache
 * restarted the servers (and broke test runs). Variables already set in the shell still win over the file.
 * After changing .env, restart `npm run dev`.
 */
const { join } = require('node:path');

try {
  process.loadEnvFile(join(__dirname, '..', '.env'));
} catch (err) {
  if (err.code !== 'ENOENT') throw err; // no .env is fine, as with --env-file-if-exists
}
