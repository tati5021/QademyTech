/**
 * Observations from building and running the test bed that are not test failures: gaps against the FRD,
 * design risks and small code issues. Reviewed by hand; the report lists them as they are written here.
 * Severity: High (fix before launch), Medium (plan a fix), Low (tidy-up), Info (known and accepted for now).
 */
export const findings = [
  {
    id: 'F-01', severity: 'Medium', requirements: ['NFR-003'],
    title: 'Password hashing uses scrypt; the FRD names bcrypt or Argon2',
    detail:
      'packages/db/src/password-hash.ts uses Node\'s scrypt (N=16384, r=8, p=1). scrypt is an accepted memory-hard algorithm, ' +
      'but it is not what NFR-003 says. Either update NFR-003 to allow scrypt or move to Argon2id; the stored format records ' +
      'the algorithm, so old hashes can keep working during a move.',
  },
  {
    id: 'F-02', severity: 'Medium', requirements: ['NFR-003'],
    title: 'There is no general API rate limit',
    detail:
      'NFR-003 asks for rate limits on log-in and the APIs. Today only log-in (5 failures per email), sign-up codes ' +
      '(60 s apart, 5 an hour) and reset emails (60 s apart) are limited, each per email. Nothing limits requests per IP ' +
      'address, so one client can try many emails quickly. Add a global throttle (for example @nestjs/throttler backed by Redis).',
  },
  {
    id: 'F-03', severity: 'Medium', requirements: ['NFR-003', 'NFR-009'],
    title: 'Log-in lockout counts live in one API process\'s memory',
    detail:
      'AuthService keeps failure counts in a Map, so they are lost when the API restarts and are not shared when more than ' +
      'one API process runs (NFR-009 asks for horizontal scaling). The code already notes this as a TODO; move the counts to Redis.',
  },
  {
    id: 'F-04', severity: 'Low', requirements: ['NFR-003'],
    title: 'Anyone who knows an email can lock its owner out for 15 minutes',
    detail:
      'Five wrong passwords lock the email, whoever sends them (API-LOG-05). This is the usual trade-off of per-account lockout. ' +
      'Once per-IP limits exist (F-02), consider a challenge such as a CAPTCHA instead of a hard lock.',
  },
  {
    id: 'F-05', severity: 'Low', requirements: ['FR-ACC-001'],
    title: 'The "password must differ from the email" check in sign-up can never trigger',
    detail:
      'SignupService.createAccount refuses a password equal to the email, but every valid email contains a dot, which the ' +
      'password rules do not allow, so the rules check always refuses such a password first. The check is harmless but dead code.',
  },
  {
    id: 'F-06', severity: 'Low', requirements: ['FR-ACC-001', 'FR-ACC-002'],
    title: 'A code comment labels email log-in as FR-ACC-002',
    detail:
      'apps/api/src/modules/auth/auth.service.ts says "Email + password log-in (FR-ACC-002)". In the FRD, FR-ACC-002 is social ' +
      'log-in; email log-in belongs with FR-ACC-001. Correct the comment so traceability searches find the right code.',
  },
  {
    id: 'F-07', severity: 'Low', requirements: ['FR-ACC-001', 'FR-ACC-004'],
    title: 'The API refuses an email with spaces around it, although the services trim it',
    detail:
      'Log-in, sign-up and forgot-password requests with " name@example.com " get 400 from the email validator before ' +
      'the trim() in the service runs (found by the first run of API-LOG-02). The web forms trim the email first, so people ' +
      'using the site are not affected; other API clients are. Trim in the request DTOs (a class-transformer @Transform) ' +
      'or remove the unreachable trim() calls.',
  },
  {
    id: 'F-08', severity: 'Info', requirements: ['FR-ACC-002'],
    title: 'Social sign-in (a Phase 1 "Must") is not built',
    detail:
      'The sign-up and log-in pages show Google and GitHub buttons, but they are not connected, and LinkedIn is not offered. ' +
      'FR-ACC-002 has no tests yet.',
  },
  {
    id: 'F-09', severity: 'Info', requirements: ['NFR-003'],
    title: 'HTTPS and the Secure cookie flag can only be checked on a deployed environment',
    detail:
      'Locally the site runs on plain HTTP and the session cookie is sent without Secure (it is added when NODE_ENV is production). ' +
      'Check both on staging before launch.',
  },
];
