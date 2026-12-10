/**
 * Test case catalog: one entry per test case, with the FRD requirements it verifies.
 * Each automated test is declared with tc('<id>', fn) (see scripts/tc.mjs), which takes its title from here,
 * so the test output, the results file and the report all carry the same ID and requirement mapping.
 *
 * Levels: Unit (no services), API (HTTP against apps/api, with Mailpit and the database), Web (pages from apps/web),
 * Browser (journeys in Chrome through the real web app, with the address and a screenshot of every step).
 * Types: Positive (expected use), Negative (bad input or misuse), Security (abuse resistance, secrets, privacy).
 */

/** @typedef {{ id: string, suite: string, title: string, requirements: string[], level: 'Unit'|'API'|'Web'|'Browser', type: 'Positive'|'Negative'|'Security', steps: string, expected: string }} TestCase */

export const suites = {
  'UT-PWD': 'Password policy (unit)',
  'UT-HSH': 'Password hashing (unit)',
  'UT-USR': 'Shared account helpers (unit)',
  'UT-PAY': 'Payment signatures and checkout choice (unit)',
  'UT-LES': 'Lesson Markdown (unit)',
  'UT-BLD': 'Course builder rules (unit)',
  'API-SUP': 'Sign-up and email verification (API)',
  'API-LOG': 'Log-in, sessions and log-out (API)',
  'API-PWR': 'Forgot and reset password (API)',
  'API-CAT': 'Course catalog and course pages (API)',
  'API-LRN': 'Enrolment, course player and progress (API)',
  'API-PAY': 'Checkout, payments and purchases (API)',
  'API-INS': 'Course builder and course review (API)',
  WEB: 'Web pages (server-rendered)',
  UI: 'Browser journeys in Chrome (with screenshots)',
};

/** @type {TestCase[]} */
export const testCases = [
  // ------------------------------------------------------------------ password policy (packages/shared)
  {
    id: 'UT-PWD-01', title: 'Passwords of 8 and 12 characters that meet every rule pass', requirements: ['FR-ACC-001', 'FR-ACC-004'],
    level: 'Unit', type: 'Positive',
    steps: 'Run failedPasswordRules on valid 8- and 12-character passwords.',
    expected: 'No rules fail.',
  },
  {
    id: 'UT-PWD-02', title: 'Passwords shorter than 8 or longer than 12 characters fail the length rule', requirements: ['FR-ACC-001', 'FR-ACC-004'],
    level: 'Unit', type: 'Negative',
    steps: 'Check 7- and 13-character passwords that meet the other rules.',
    expected: 'Only "length" fails.',
  },
  {
    id: 'UT-PWD-03', title: 'A password needs a lowercase and an uppercase letter', requirements: ['FR-ACC-001', 'FR-ACC-004'],
    level: 'Unit', type: 'Negative',
    steps: 'Check an all-uppercase and an all-lowercase password.',
    expected: '"lowercase" fails for the first, "uppercase" for the second.',
  },
  {
    id: 'UT-PWD-04', title: 'A password needs one of the special characters ! @ # &', requirements: ['FR-ACC-001', 'FR-ACC-004'],
    level: 'Unit', type: 'Negative',
    steps: 'Check a password with letters and digits only.',
    expected: 'Only "special" fails.',
  },
  {
    id: 'UT-PWD-05', title: 'Other symbols and spaces are refused', requirements: ['FR-ACC-001', 'FR-ACC-004'],
    level: 'Unit', type: 'Negative',
    steps: 'Check passwords that contain $, %, a space or a non-ASCII letter alongside an allowed special character.',
    expected: '"allowed" fails for each.',
  },
  {
    id: 'UT-PWD-06', title: 'An empty password fails every rule the browser can check', requirements: ['FR-ACC-001', 'FR-ACC-004'],
    level: 'Unit', type: 'Negative',
    steps: 'Check the empty string.',
    expected: 'length, lowercase, uppercase, special and allowed all fail.',
  },
  {
    id: 'UT-PWD-07', title: 'The rule list matches the agreed policy', requirements: ['FR-ACC-001', 'FR-ACC-004'],
    level: 'Unit', type: 'Positive',
    steps: 'Read passwordRules and the policy constants.',
    expected: 'Six rules in order (length, lowercase, uppercase, special, allowed, history); 8 to 12 characters; specials are ! @ # &; history depth 3 and checked only by the server.',
  },

  // ------------------------------------------------------------------ hashing (packages/db)
  {
    id: 'UT-HSH-01', title: 'Stored hashes use scrypt with parameters and salt recorded', requirements: ['NFR-003'],
    level: 'Unit', type: 'Security',
    steps: 'Hash a password and split the stored string.',
    expected: 'Format scrypt$16384$8$1$<salt>$<hash>, with a 16-byte salt and 64-byte hash.',
  },
  {
    id: 'UT-HSH-02', title: 'The same password hashes differently each time', requirements: ['NFR-003'],
    level: 'Unit', type: 'Security',
    steps: 'Hash the same password twice.',
    expected: 'The two stored values differ (random salt) and both verify.',
  },
  {
    id: 'UT-HSH-03', title: 'Only the exact password verifies', requirements: ['FR-ACC-001', 'NFR-003'],
    level: 'Unit', type: 'Negative',
    steps: 'Verify the right password, a different one and the same one in a different case.',
    expected: 'True for the right password only.',
  },
  {
    id: 'UT-HSH-04', title: 'Damaged or unknown stored values never verify', requirements: ['NFR-003'],
    level: 'Unit', type: 'Security',
    steps: 'Verify against an empty string, a bcrypt-style value and a hash with a changed character.',
    expected: 'False each time, without throwing.',
  },

  // ------------------------------------------------------------------ course builder rules (packages/shared course-builder.ts)
  {
    id: 'UT-BLD-01', title: 'A course title becomes a clean web address', requirements: ['FR-INS-005'],
    level: 'Unit', type: 'Positive',
    steps: 'slugify titles with symbols, "C++", accents, extra spaces and dashes, nothing usable, and 200 characters; check good and bad addresses against SLUG.',
    expected: 'Lowercase words joined by single dashes ("C++" becomes "cpp", accents are dropped); at most 80 characters and never ending in a dash; capitals, double dashes, spaces and underscores are not valid addresses.',
  },
  {
    id: 'UT-BLD-02', title: 'A new course starts with one module, one lesson and one reading page, each with its own id', requirements: ['FR-INS-002'],
    level: 'Unit', type: 'Positive',
    steps: 'Call emptyContent twice; check the shape and ids; pass the result through parseDraftContent.',
    expected: 'One module with one lesson and one text page; every id is 6 to 24 lowercase letters or digits and none repeats; the save checks accept it unchanged.',
  },
  {
    id: 'UT-BLD-03', title: 'Saving keeps reading, code, lab and quiz pages and drops anything the builder does not use', requirements: ['FR-INS-002', 'FR-INS-004', 'FR-INS-007', 'NFR-004'],
    level: 'Unit', type: 'Positive',
    steps: 'parseDraftContent on a curriculum with one page of each kind, a locked module, a YouTube link with spaces, solutions on text and code pages, an unknown quiz kind, repeated answers and extra fields.',
    expected: 'Each kind keeps only its own fields (a solution only on labs); only locked: true is kept; the video link is trimmed; YouTube, youtu.be and Vimeo links are accepted; a quiz is "Quiz" unless it says "Test"; answers are de-duplicated and sorted; extra fields are dropped.',
  },
  {
    id: 'UT-BLD-04', title: 'Malformed curricula are refused with a message naming the problem', requirements: ['FR-INS-002', 'FR-INS-004', 'FR-INS-007', 'NFR-004'],
    level: 'Unit', type: 'Negative',
    steps: 'parseDraftContent on: no object, modules not a list, a bad id, a missing title, an id used twice, an unknown page kind, a video link to another site, a file name with "../", a time limit of 0, a pass mark of 101, an answer that is not a choice, and a title that is not text.',
    expected: 'Each is refused with a message that says which item is wrong and why.',
  },
  {
    id: 'UT-BLD-05', title: 'A course cannot grow past the limits on modules, lessons, pages, text, code and choices', requirements: ['FR-INS-002', 'FR-INS-007'],
    level: 'Unit', type: 'Negative',
    steps: 'parseDraftContent on 61 modules, 61 lessons in a module, 61 pages in a lesson, 1508 pages in all, 100,001 characters of text, a 121-character title, 50,001 characters of code and 9 quiz choices; then on exactly 60 pages.',
    expected: 'Every case over a limit is refused with the limit in the message; exactly 60 pages in a lesson is accepted.',
  },
  {
    id: 'UT-BLD-06', title: 'A course with missing details lists everything still to do before it can be submitted', requirements: ['FR-INS-005', 'FR-INS-006'],
    level: 'Unit', type: 'Negative',
    steps: 'draftProblems on a finished course; then on one with a blank title, a bad address, no subtitle, a 10-character description, one outcome and one page.',
    expected: 'Nothing for the finished course; exactly six problems for the other: title, web address, subtitle, 50-character description, two outcomes, three pages.',
  },
  {
    id: 'UT-BLD-07', title: 'Unfinished pages and quizzes are named, and problems in a locked module say to unlock it', requirements: ['FR-INS-002', 'FR-INS-004', 'FR-INS-006', 'FR-INS-007'],
    level: 'Unit', type: 'Negative',
    steps: 'draftProblems on: an empty reading page, a video-only page, a code page without code, a lab without a solution, a quiz with no questions and one with an empty question, an empty choice and no answer; a course with code pages and no code language; problems inside a locked module.',
    expected: 'Each problem names the module, lesson and page; a video-only page is not empty; both code pages are flagged when there is no code language; every problem in the locked module ends with "unlock it first".',
  },
  {
    id: 'UT-BLD-08', title: 'Instructors build courses; admins, super admins and content moderators review them, finance and support do not', requirements: ['FR-ADM-011', 'FR-INS-006'],
    level: 'Unit', type: 'Security',
    steps: 'canTeach and canReview for learners, instructors and admins with no admin role, SUPER_ADMIN, CONTENT_MODERATOR, FINANCE and SUPPORT.',
    expected: 'Only the instructor role can teach; only the admin role with no admin role, SUPER_ADMIN or CONTENT_MODERATOR can review.',
  },
  // ------------------------------------------------------------------ shared helpers
  {
    id: 'UT-LES-01', title: 'Lesson text is shown safely: raw HTML is escaped and only safe links are kept', requirements: ['FR-INS-004', 'NFR-004'],
    level: 'Unit', type: 'Security',
    steps: 'Render lesson Markdown with a <script> tag, a javascript: link and an https link; a tip box, an output block and ++underline++.',
    expected: 'The script is shown as text, the javascript: link is dropped, the https link opens in a new tab; the tip box, output block and underline become the player\'s HTML.',
  },
  {
    id: 'UT-LES-02', title: 'Lesson text supports superscript (x^2^) and subscript (H~2~O)', requirements: ['FR-INS-004'],
    level: 'Unit', type: 'Positive',
    steps: 'Render x^2^, H~2~O, a superscript with spaces, subscript inside bold, ~~strikethrough~~, a lone ^ or ~, and ^ inside code.',
    expected: '<sup> and <sub> where marked; ~~text~~ stays strikethrough; lone marks, marks next to a space and code are unchanged.',
  },
  {
    id: 'UT-USR-01', title: 'Account menu initials come from the name, or the email when there is no name', requirements: ['FR-ACC-001'],
    level: 'Unit', type: 'Positive',
    steps: 'Run initialsOf on two-word, three-word, one-word and empty names.',
    expected: 'AL, AL (first and last), A, the email\'s first letter, then "?" when both are empty.',
  },
  {
    id: 'UT-USR-02', title: 'Session and code settings shared by the web app and API', requirements: ['FR-ACC-001', 'FR-ACC-003'],
    level: 'Unit', type: 'Positive',
    steps: 'Read SESSION_COOKIE, SIGNUP_CODE_LENGTH and the auth error codes.',
    expected: 'Cookie qademy_session; 6-digit codes; error codes as documented in the Developer Manual.',
  },

  // ------------------------------------------------------------------ sign-up
  {
    id: 'API-SUP-01', title: 'A new email gets a 6-digit code by email through the job queue', requirements: ['FR-ACC-001', 'FR-ACC-003', 'FR-NOT-001', 'NFR-009'],
    level: 'API', type: 'Positive',
    steps: 'POST /auth/signup/code with a new email; read the Mailpit inbox.',
    expected: '202 {ok:true}; within 15 s an email "<code> is your Qademy verification code" arrives, with the same 6-digit code in its text and a 10-minute expiry.',
  },
  {
    id: 'API-SUP-02', title: 'A registered email gets the same reply and an "account exists" email, not a code', requirements: ['FR-ACC-001', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'POST /auth/signup/code with the seeded account\'s email; read the inbox.',
    expected: 'Same 202 body as for a new email; the email offers log-in and password reset and holds no code.',
  },
  {
    id: 'API-SUP-03', title: 'Asking for another code within 60 seconds is refused', requirements: ['FR-ACC-003', 'NFR-003'],
    level: 'API', type: 'Negative',
    steps: 'Request a code twice in a row for the same email.',
    expected: 'Second reply 429 TOO_MANY_ATTEMPTS with retryAfterSeconds between 1 and 60.',
  },
  {
    id: 'API-SUP-04', title: 'No more than 5 codes an hour for one email', requirements: ['FR-ACC-003', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Request 5 codes (moving each one back past the 60 s wait in the database), then a 6th.',
    expected: 'The 6th is refused with 429 and a one-hour wait.',
  },
  {
    id: 'API-SUP-05', title: 'Badly formed email or code is rejected', requirements: ['FR-ACC-001'],
    level: 'API', type: 'Negative',
    steps: 'POST signup/code with "not-an-email"; POST signup/verify with codes "12345" and "abcdef".',
    expected: '400 for each.',
  },
  {
    id: 'API-SUP-06', title: 'A wrong code says how many tries are left', requirements: ['FR-ACC-003'],
    level: 'API', type: 'Negative',
    steps: 'Request a code, then verify a different 6-digit code.',
    expected: '400 SIGNUP_CODE_INVALID, "4 tries left".',
  },
  {
    id: 'API-SUP-07', title: 'After 5 wrong codes even the right code is refused', requirements: ['FR-ACC-003', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Enter 5 wrong codes, then the right one.',
    expected: 'The 5th wrong try and the right code get 400 SIGNUP_CODE_EXPIRED.',
  },
  {
    id: 'API-SUP-08', title: 'A code stops working after 10 minutes', requirements: ['FR-ACC-003'],
    level: 'API', type: 'Negative',
    steps: 'Request a code and move its expiry into the past in the database; verify it.',
    expected: '400 SIGNUP_CODE_EXPIRED; the stored expiry was 10 minutes after the request.',
  },
  {
    id: 'API-SUP-09', title: 'Only the newest code works', requirements: ['FR-ACC-003'],
    level: 'API', type: 'Security',
    steps: 'Request code A, skip the 60 s wait, request code B; verify A, then B.',
    expected: 'A is refused (SIGNUP_CODE_INVALID); B returns a proof.',
  },
  {
    id: 'API-SUP-10', title: 'The right code returns a one-time proof', requirements: ['FR-ACC-003'],
    level: 'API', type: 'Positive',
    steps: 'Verify the emailed code.',
    expected: '200 with a proof token of at least 40 characters; only its SHA-256 is stored.',
  },
  {
    id: 'API-SUP-11', title: 'A password that breaks the rules is refused, with every failed rule listed', requirements: ['FR-ACC-001'],
    level: 'API', type: 'Negative',
    steps: 'POST /auth/signup with a valid proof and the password "short".',
    expected: '400 PASSWORD_RULES with failed = length, uppercase, special; no account created.',
  },
  {
    id: 'API-SUP-12', title: 'The account is not created unless the Terms are accepted', requirements: ['FR-ACC-001', 'NFR-005'],
    level: 'API', type: 'Negative',
    steps: 'POST /auth/signup with termsAccepted false.',
    expected: '400; no account created.',
  },
  {
    id: 'API-SUP-13', title: 'An unknown proof cannot create an account', requirements: ['FR-ACC-003', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'POST /auth/signup with a made-up proof.',
    expected: '400 EMAIL_VERIFICATION_REQUIRED.',
  },
  {
    id: 'API-SUP-14', title: 'A proof expires 60 minutes after the code was confirmed', requirements: ['FR-ACC-003'],
    level: 'API', type: 'Negative',
    steps: 'Confirm a code, move the confirmation time back 61 minutes in the database, then create the account.',
    expected: '400 EMAIL_VERIFICATION_REQUIRED.',
  },
  {
    id: 'API-SUP-15', title: 'Creating the account signs the person in and stores what they agreed to', requirements: ['FR-ACC-001', 'FR-ACC-003', 'NFR-003', 'NFR-005'],
    level: 'API', type: 'Positive',
    steps: 'POST /auth/signup with a valid proof and details; GET /auth/me with the returned cookie; read the User row.',
    expected: '201 with name, email and initials; qademy_session cookie is HttpOnly, SameSite=Lax, 30 days; /auth/me returns the user; the row has the verified date, Terms date, country, marketing choice, an scrypt hash and one history entry.',
  },
  {
    id: 'API-SUP-16', title: 'A proof works only once', requirements: ['FR-ACC-003', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Repeat the account creation with the proof already used.',
    expected: '400 EMAIL_VERIFICATION_REQUIRED; still one account.',
  },

  // ------------------------------------------------------------------ log-in and sessions
  {
    id: 'API-LOG-01', title: 'Log-in with the right details starts a session', requirements: ['FR-ACC-001'],
    level: 'API', type: 'Positive',
    steps: 'POST /auth/login with the seeded account; GET /auth/me with the cookie.',
    expected: '200 with the user and a qademy_session cookie (HttpOnly, SameSite=Lax); /auth/me returns the same user.',
  },
  {
    id: 'API-LOG-02', title: 'The email is matched without regard to case', requirements: ['FR-ACC-001'],
    level: 'API', type: 'Positive',
    steps: 'Log in with the seeded email in capitals. (Spaces around the email: see finding F-07.)',
    expected: '200 with the email of the account in lower case.',
  },
  {
    id: 'API-LOG-03', title: 'A wrong password and an unknown email get the same reply', requirements: ['FR-ACC-001', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Log in with a wrong password for a real account, then with an unknown email.',
    expected: 'Both 401 with the same body: INVALID_CREDENTIALS, "The email or password is incorrect."',
  },
  {
    id: 'API-LOG-04', title: 'Unknown emails take about as long as wrong passwords', requirements: ['NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Time 3 log-ins of each kind and compare the medians.',
    expected: 'The medians are within a factor of 3 of each other (both run a password hash).',
  },
  {
    id: 'API-LOG-05', title: 'Log-in is locked after 5 failures for an email', requirements: ['NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Fail 5 log-ins for one email, then try again.',
    expected: 'The 6th try gets 429 TOO_MANY_ATTEMPTS with a wait of 15 minutes or less.',
  },
  {
    id: 'API-LOG-06', title: 'Badly formed log-in requests are rejected', requirements: ['FR-ACC-001'],
    level: 'API', type: 'Negative',
    steps: 'POST /auth/login with an invalid email, then with an empty password.',
    expected: '400 for each.',
  },
  {
    id: 'API-LOG-07', title: 'Without a valid session nobody is signed in', requirements: ['FR-ACC-001', 'NFR-003'],
    level: 'API', type: 'Negative',
    steps: 'GET /auth/me with no cookie, then with a made-up token.',
    expected: '{ user: null } both times.',
  },
  {
    id: 'API-LOG-08', title: 'Only a hash of the session token is stored', requirements: ['NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Log in and look up the Session row.',
    expected: 'refreshTokenHash equals the SHA-256 of the cookie value; the token itself is not stored; expiry is 30 days.',
  },
  {
    id: 'API-LOG-09', title: 'An expired session no longer signs anyone in', requirements: ['NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Move a session\'s expiry into the past; GET /auth/me.',
    expected: '{ user: null } and the Session row is deleted.',
  },
  {
    id: 'API-LOG-10', title: 'Log-out ends the session on the server too', requirements: ['FR-ACC-001', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'POST /auth/logout with the cookie; replay the old cookie on /auth/me.',
    expected: '200 and the cookie is cleared; the replayed cookie returns { user: null }.',
  },

  // ------------------------------------------------------------------ forgot and reset password
  {
    id: 'API-PWR-01', title: 'An unknown email gets the usual reply and no email is sent', requirements: ['FR-ACC-004', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'POST /auth/password/forgot with an unknown email; wait 5 s; read the inbox.',
    expected: '202 {ok:true}; no email to that address.',
  },
  {
    id: 'API-PWR-02', title: 'A registered email gets a reset link that works for 30 minutes', requirements: ['FR-ACC-004', 'FR-NOT-001'],
    level: 'API', type: 'Positive',
    steps: 'POST /auth/password/forgot for the seeded account; read the inbox and the token row.',
    expected: '202 with the same body as for unknown emails; email "Reset your Qademy password" with a /reset-password?token= link; expiry 30 minutes after the request; only the link\'s hash is stored.',
  },
  {
    id: 'API-PWR-03', title: 'Asking again within 60 seconds sends no second email', requirements: ['FR-ACC-004', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Request a reset again straight away.',
    expected: '202; still one reset email.',
  },
  {
    id: 'API-PWR-04', title: 'A valid link is confirmed with a masked email', requirements: ['FR-ACC-004'],
    level: 'API', type: 'Positive',
    steps: 'POST /auth/password/reset/check with the token.',
    expected: '{ valid: true, email: "le•••••…@qademy.test" } (first 2 letters only).',
  },
  {
    id: 'API-PWR-05', title: 'A made-up or malformed link is not accepted', requirements: ['FR-ACC-004'],
    level: 'API', type: 'Negative',
    steps: 'Check a random 43-character token and a 5-character token.',
    expected: '{ valid: false } and 400 respectively.',
  },
  {
    id: 'API-PWR-06', title: 'A new password that breaks the rules is refused and the link still works', requirements: ['FR-ACC-004'],
    level: 'API', type: 'Negative',
    steps: 'POST /auth/password/reset with "password1"; check the token again.',
    expected: '400 PASSWORD_RULES with failed = uppercase, special; the link is still valid.',
  },
  {
    id: 'API-PWR-07', title: 'None of the last 3 passwords can be reused', requirements: ['FR-ACC-004'],
    level: 'API', type: 'Negative',
    steps: 'Reset with each of the seeded account\'s 3 newest passwords.',
    expected: '400 PASSWORD_REUSED with failed = history each time.',
  },
  {
    id: 'API-PWR-08', title: 'An expired link is refused', requirements: ['FR-ACC-004'],
    level: 'API', type: 'Negative',
    steps: 'Move the link\'s expiry into the past; check it and try a reset.',
    expected: '{ valid: false } and 400 RESET_TOKEN_INVALID.',
  },
  {
    id: 'API-PWR-09', title: 'Only the newest link works', requirements: ['FR-ACC-004', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Skip the 60 s wait and request a second link; check both.',
    expected: 'The first is invalid, the second valid.',
  },
  {
    id: 'API-PWR-10', title: 'Resetting saves the password, signs out everywhere and sends a confirmation', requirements: ['FR-ACC-004', 'FR-NOT-001', 'NFR-003'],
    level: 'API', type: 'Positive',
    steps: 'Log in to get a session; reset with the account\'s oldest password (outside the last 3); call /auth/me with the old session; read the inbox.',
    expected: '200 {ok:true}; the old session returns { user: null }; a "Your Qademy password was changed" email arrives.',
  },
  {
    id: 'API-PWR-11', title: 'A reset link works only once', requirements: ['FR-ACC-004', 'NFR-003'],
    level: 'API', type: 'Security',
    steps: 'Check the used link and try to reset with it again.',
    expected: '{ valid: false } and 400 RESET_TOKEN_INVALID.',
  },
  {
    id: 'API-PWR-12', title: 'Only the new password logs in after a reset', requirements: ['FR-ACC-004'],
    level: 'API', type: 'Positive',
    steps: 'Log in with the previous password, then with the new one.',
    expected: '401, then 200.',
  },

  // ------------------------------------------------------------------ web pages
  {
    id: 'WEB-01', title: 'The home page is rendered on the server with its main sections', requirements: ['FR-DSC-007', 'NFR-011'],
    level: 'Web', type: 'Positive',
    steps: 'GET / and read the HTML.',
    expected: '200; the hero heading, "Trending courses" and "Popular skills" sections are in the HTML.',
  },
  {
    id: 'WEB-02', title: 'The header offers Log in and Sign up to visitors, and an account menu once signed in', requirements: ['FR-ACC-001'],
    level: 'Web', type: 'Positive',
    steps: 'GET / without a cookie, then with a session cookie.',
    expected: 'Visitors see links to /login and /signup; a signed-in person sees their initials and name, and no Log in link.',
  },
  {
    id: 'WEB-03', title: 'The sign-up, log-in and forgot-password pages render their forms', requirements: ['FR-ACC-001', 'FR-ACC-004', 'NFR-011'],
    level: 'Web', type: 'Positive',
    steps: 'GET /signup, /login and /forgot-password.',
    expected: '200 each, with the page heading and an email field.',
  },
  {
    id: 'WEB-04', title: 'The reset page does not leak the link to other sites', requirements: ['FR-ACC-004', 'NFR-003'],
    level: 'Web', type: 'Security',
    steps: 'GET /reset-password?token=… and read the head.',
    expected: '200 with <meta name="referrer" content="no-referrer">.',
  },
  {
    id: 'WEB-05', title: 'My learning sends visitors to log in first', requirements: ['FR-DSH-001'],
    level: 'Web', type: 'Negative',
    steps: 'GET /my-learning without a cookie.',
    expected: '307 to /login?next=/my-learning.',
  },
  {
    id: 'WEB-06', title: 'My learning greets a signed-in learner', requirements: ['FR-DSH-001'],
    level: 'Web', type: 'Positive',
    steps: 'GET /my-learning with a session cookie for a new account; enrol it in a free course; GET /my-learning again.',
    expected: '200 with "Welcome, <first name>" (not "Welcome back") before enrolling, and "Welcome back, <first name>" after.',
  },
  {
    id: 'WEB-07', title: 'Signed-in people skip the log-in and sign-up pages', requirements: ['FR-ACC-001'],
    level: 'Web', type: 'Positive',
    steps: 'GET /login and /signup with a session cookie.',
    expected: 'Each redirects to /my-learning.',
  },
  {
    id: 'WEB-08', title: 'Pages declare their language and title, and form fields have labels', requirements: ['NFR-012'],
    level: 'Web', type: 'Positive',
    steps: 'GET /, /login, /signup and /forgot-password; check <html lang>, <title>, and that each visible input has a name for screen readers (a <label for>, a wrapping <label>, aria-label or aria-labelledby).',
    expected: 'lang="en", a non-empty title, and a name for every visible input.',
  },
  // ------------------------------------------------------------------ course catalog (apps/api catalog module, imported packages)
  {
    id: 'API-CAT-01', title: 'The category tree lists Programming languages with its four subcategories and their course counts', requirements: ['FR-DSC-001'],
    level: 'API', type: 'Positive',
    steps: 'GET /catalog/categories.',
    expected: 'Programming languages has Python, C, C++ and JavaScript, in that order; each count equals the published courses in it, and the parent count is their sum.',
  },
  {
    id: 'API-CAT-02', title: 'Filtering by category or subcategory returns exactly the published courses in it', requirements: ['FR-DSC-001'],
    level: 'API', type: 'Positive',
    steps: 'GET /catalog/courses with no filter, with category=programming-languages, and with sub=<each subcategory>; compare with the database.',
    expected: "The unfiltered and category lists hold every published course; each subcategory list holds exactly that subcategory's published courses, in learning-path order.",
  },
  {
    id: 'API-CAT-03', title: 'A course that is not published is neither listed nor shown', requirements: ['FR-DSC-001', 'FR-DSC-004'],
    level: 'API', type: 'Security',
    steps: 'Set one course to DRAFT in the database; GET the list, its subcategory and its course page; then publish it again.',
    expected: 'It is missing from both lists, its page returns 404, and the category counts drop by one.',
  },
  {
    id: 'API-CAT-04', title: 'Keyword search, a category-name search and the level filter narrow the list', requirements: ['FR-DSC-002', 'FR-DSC-003'],
    level: 'API', type: 'Positive',
    steps: 'GET /catalog/courses?q=oop, ?q=C, ?q=essentials&level=BEGINNER, and ?q=zzzz-no-match.',
    expected: 'oop finds Advanced OOP in Python; C finds the C courses only (not every title containing "c"); the level filter keeps beginner Essentials courses only; a search with no match returns an empty list.',
  },
  {
    id: 'API-CAT-05', title: 'Invalid filter values are rejected', requirements: ['FR-DSC-003'],
    level: 'API', type: 'Negative',
    steps: "GET /catalog/courses with level=EXPERT, sort=price, category='; DROP TABLE' and q longer than 100 characters; then with an unknown parameter.",
    expected: '400 for each bad value; an unknown parameter is ignored (200, same list as no filter).',
  },
  {
    id: 'API-CAT-06', title: 'The course page carries every field FR-DSC-004 lists', requirements: ['FR-DSC-004'],
    level: 'API', type: 'Positive',
    steps: 'GET /catalog/courses/<slug> for every published course.',
    expected: 'Title, subtitle, description, outcomes, requirements, instructor name and bio, rating, enrolment count, price, last-updated date and a syllabus of sections with lectures; section durations add up to their lectures.',
  },
  {
    id: 'API-CAT-07', title: 'An unknown or malformed course address returns 404', requirements: ['FR-DSC-004'],
    level: 'API', type: 'Negative',
    steps: 'GET /catalog/courses/no-such-course, /catalog/courses/UPPER_case and /catalog/courses/..%2Fetc.',
    expected: '404 with code COURSE_NOT_FOUND each time.',
  },
  {
    id: 'API-CAT-08', title: 'Each imported syllabus matches its course package', requirements: ['FR-DSC-004'],
    level: 'API', type: 'Positive',
    steps: 'For each course with a contentPath, load the package under COURSES_DIR (its content files in a vm context) and compare with GET /catalog/courses/<slug>. Skipped when COURSES_DIR is not set.',
    expected: 'Same title, the same modules in order, and the same pages (titles and order) in each module.',
  },
  {
    id: 'WEB-09', title: 'The catalog page lists every published course and its subcategory filter narrows the list', requirements: ['FR-DSC-001'],
    level: 'Web', type: 'Positive',
    steps: 'GET /courses and /courses?category=programming-languages&sub=c.',
    expected: '/courses links to every published course and shows the course count; the C page is titled "C courses" and links only to C courses.',
  },
  {
    id: 'WEB-10', title: 'A course page shows the FR-DSC-004 content and no made-up ratings', requirements: ['FR-DSC-004'],
    level: 'Web', type: 'Positive',
    steps: 'GET /courses/<slug> for a course with no ratings.',
    expected: 'The title (also in <title>), subtitle, What you’ll learn, every module in Course content, Requirements, Instructor, the price, "Last updated", and "No ratings yet" instead of stars.',
  },
  {
    id: 'WEB-11', title: 'An unknown course address shows the not-found page', requirements: ['FR-DSC-004'],
    level: 'Web', type: 'Negative',
    steps: 'GET /courses/no-such-course.',
    expected: '404.',
  },
  {
    id: 'WEB-12', title: 'A search from the header shows its results, or a clear empty state', requirements: ['FR-DSC-002'],
    level: 'Web', type: 'Positive',
    steps: 'GET /courses?q=testing and /courses?q=zzzz-no-match.',
    expected: 'The first is headed with the search and links to both Python for Testing courses; the second says no courses match and links back to all courses.',
  },

  // ------------------------------------------------------------------ enrolment, player and progress (apps/api learning module)
  {
    id: 'API-LRN-01', title: 'A guest sees which pages of a course are free previews', requirements: ['FR-DSC-005'],
    level: 'API', type: 'Positive',
    steps: 'GET /learning/courses/<slug>/state without a session, for a free and a paid course.',
    expected: 'Not signed in, not enrolled, the free flag matches the price, 5 preview pages that are the first 5 lectures, and the first page to resume at.',
  },
  {
    id: 'API-LRN-02', title: 'A guest gets the full content of preview pages only; the rest is locked', requirements: ['FR-DSC-005'],
    level: 'API', type: 'Security',
    steps: 'GET /learn-player/<slug>/content.js (through the web app) without a session, and run it.',
    expected: 'Every page is listed; the 5 preview pages keep their content; every other page is a locked notice with no code, solution, hint or quiz, and is listed in QADEMY_SITE.locked.',
  },
  {
    id: 'API-LRN-03', title: 'The player is served without the old gate, and raw content and other files are refused', requirements: ['FR-DSC-005', 'FR-LRN-006'],
    level: 'API', type: 'Security',
    steps: 'GET index.html, css/qademy.css, js/access-gate.js, content/module1.js, a path with .. and a file outside css/, img/ and js/, through /learn-player.',
    expected: 'index.html loads content.js and qademy-site.js, not access-gate.js or content/*.js, and may only be framed by the site; the stylesheet is served; the rest return 404.',
  },
  {
    id: 'API-LRN-04', title: 'A signed-in learner can enrol in a free course, once', requirements: ['FR-DSH-001'],
    level: 'API', type: 'Positive',
    steps: 'POST /learning/enrollments { slug } for a free course, twice.',
    expected: '200 with enrolled: true; one Enrollment row; the course learner count goes up by exactly one.',
  },
  {
    id: 'API-LRN-05', title: 'Enrolling needs a session, a known course and, for now, a free one', requirements: ['FR-DSH-001', 'FR-PAY-001'],
    level: 'API', type: 'Negative',
    steps: 'POST /learning/enrollments without a session; for an unknown slug; for a paid course; with a malformed slug.',
    expected: '401 NOT_SIGNED_IN, 404 COURSE_NOT_FOUND, 402 PAYMENT_REQUIRED and 400; no enrolment is created.',
  },
  {
    id: 'API-LRN-06', title: 'Opening pages records progress and where to resume', requirements: ['FR-LRN-004', 'FR-DSH-002'],
    level: 'API', type: 'Positive',
    steps: 'As an enrolled learner, POST /learn-player/<slug>/progress { pageId } for two lesson pages, then GET the state.',
    expected: 'Each page is complete, the progress percentage equals completed pages over all pages, and the course resumes at the last page opened.',
  },
  {
    id: 'API-LRN-07', title: 'A quiz page completes only with a passing score, and every score is kept', requirements: ['FR-LRN-007', 'FR-LRN-004'],
    level: 'API', type: 'Positive',
    steps: 'POST progress for a quiz page with no score, with a score below its pass mark, then with a passing score.',
    expected: 'Not complete after the first two, complete after the passing score; two quiz attempts are stored with their scores.',
  },
  {
    id: 'API-LRN-08', title: 'Progress cannot be recorded without enrolment, or for pages and scores that are not valid', requirements: ['FR-LRN-004'],
    level: 'API', type: 'Security',
    steps: 'POST progress without a session; for a course the learner is not enrolled in; for an unknown page; with a page id of another course; with scorePct 101.',
    expected: '401, 403 NOT_ENROLLED, 404 PAGE_NOT_FOUND (twice) and 400; nothing is recorded.',
  },
  {
    id: 'API-LRN-09', title: 'An enrolled learner gets every page, with their completed pages and resume point', requirements: ['FR-LRN-004', 'FR-LRN-006'],
    level: 'API', type: 'Positive',
    steps: 'GET content.js through /learn-player with the session of an enrolled learner who has completed pages.',
    expected: 'No page is locked; QADEMY_SITE says enrolled and lists the completed pages and the page to resume at.',
  },
  {
    id: 'API-LRN-10', title: 'Completing the last page completes the course', requirements: ['FR-LRN-004'],
    level: 'API', type: 'Positive',
    steps: 'Mark every page but one complete in the database, then POST progress for the last one.',
    expected: 'progressPct is 100 and completedAt is set, on the reply and on the enrolment.',
  },
  {
    id: 'API-LRN-11', title: 'My courses lists enrolments with progress and the page to continue from', requirements: ['FR-DSH-001', 'FR-DSH-002'],
    level: 'API', type: 'Positive',
    steps: 'GET /learning/my-courses as an enrolled learner, and without a session.',
    expected: 'The course with its progress, pages completed out of total, and the last page opened; 401 without a session.',
  },
  {
    id: 'API-LRN-12', title: 'The player is served in the Qademy brand', requirements: ['FR-LRN-006'],
    level: 'API', type: 'Positive',
    steps: 'GET index.html, qademy-brand.css, the logo, favicon and watermark images and a brand font through /learn-player.',
    expected: 'index.html loads the brand fonts and qademy-brand.css after the package stylesheet and says Qademy, not Qademy.tech; the stylesheet maps the brand palette (teal-600 for the main colour, gray-900 for the player chrome) onto the default theme; the logo and favicon are the brand files and the watermark is built from the brand logo; the font is served; other paths under _brand/ return 404.',
  },
  {
    id: 'WEB-13', title: 'A course page offers the right action to guests, and links its preview pages', requirements: ['FR-DSC-005'],
    level: 'Web', type: 'Positive',
    steps: 'GET a free and a paid course page without a session.',
    expected: 'Free: "Log in to enrol for free" with ?next back to the course; paid: "Log in to buy for ₹…" with ?next back to the course; both: "Preview the course" and Preview links to /learn/<slug>?page=<id> for the 5 preview pages.',
  },
  {
    id: 'WEB-14', title: 'An enrolled learner sees Continue on the course page and the course in My learning', requirements: ['FR-DSH-001', 'FR-DSH-002'],
    level: 'Web', type: 'Positive',
    steps: 'Enrol a test account, open a page, then GET the course page and /my-learning with its session.',
    expected: 'The course page shows the progress and "Continue learning"; My learning lists the course with its progress and a Continue link to /learn/<slug>?page=<last page>.',
  },
  {
    id: 'WEB-15', title: 'The learn page frames the course player and opens the page asked for', requirements: ['FR-LRN-006'],
    level: 'Web', type: 'Positive',
    steps: 'GET /learn/<slug>, /learn/<slug>?page=<id>, /learn/<slug>?page=<bad id> and /learn/no-such-course.',
    expected: 'A frame with src /learn-player/<slug>/index.html (with #<id> when a valid page is asked for, none for a bad one) under a bar with the course title; 404 for the unknown course.',
  },
  {
    id: 'WEB-16', title: 'Log-in and sign-up keep a same-site ?next= and ignore other sites', requirements: ['FR-ACC-001', 'FR-ACC-004'],
    level: 'Web', type: 'Security',
    steps: 'GET /login?next=/courses/c-essentials-1, /signup?next=/courses/c-essentials-1 and /login?next=//evil.example.',
    expected: 'The link to the other page carries the same next; a next that leads to another site is dropped.',
  },

  // ------------------------------------------------------------------ payments (apps/api commerce module)
  {
    id: 'UT-PAY-01', title: 'Razorpay payment and webhook signatures are checked exactly', requirements: ['FR-PAY-002'],
    level: 'Unit', type: 'Security',
    steps: 'Sign an order and payment id, and a webhook body, with HMAC-SHA256 as Razorpay does; check them, then change one character of the id, body, signature or secret.',
    expected: 'The correct signatures are accepted (in either letter case); every changed one, and a signature that is not hex or has the wrong length, is refused.',
  },
  {
    id: 'UT-PAY-02', title: 'The checkout is Razorpay with keys, the test checkout without, and never the test checkout in production', requirements: ['FR-PAY-002'],
    level: 'Unit', type: 'Security',
    steps: 'Work out the checkout for combinations of NODE_ENV, PAYMENTS_GATEWAY and the Razorpay keys.',
    expected: 'Keys set: Razorpay; no keys in development: sandbox; no keys in production: off; sandbox asked for in production: off; razorpay asked for without keys: off; off: off.',
  },
  {
    id: 'UT-PAY-03', title: 'How a payment was made is described for receipts, without card numbers or UPI ids', requirements: ['FR-PAY-002', 'FR-PAY-004'],
    level: 'Unit', type: 'Positive',
    steps: 'Describe Razorpay payments made by UPI, card (credit, debit, EMI, missing or odd details), net banking (known and unknown banks), wallet, another method and none.',
    expected: 'UPI; "Visa credit card ending 1111" style for cards (only the last 4 digits, only when they are 4 digits); "Net banking (HDFC Bank)", or the bank code when the bank is not known; "Paytm wallet"; nothing when there is no method.',
  },
  {
    id: 'API-PAY-01', title: 'Checkout needs a session and a paid, published course the learner does not have', requirements: ['FR-PAY-001'],
    level: 'API', type: 'Negative',
    steps: 'POST /payments/checkout without a session; for an unknown course; for a free course; with a malformed slug.',
    expected: '401 NOT_SIGNED_IN, 404 COURSE_NOT_FOUND, 400 FREE_COURSE and 400; no order is created.',
  },
  {
    id: 'API-PAY-02', title: 'Checkout creates one pending order at the course price, and reuses it while it is open', requirements: ['FR-PAY-001', 'FR-PAY-002'],
    level: 'API', type: 'Positive',
    steps: 'POST /payments/checkout { slug } for a paid course, twice.',
    expected: 'The same order both times: PENDING, one item for the course at its catalog price, the total equal to that price; the learner is not enrolled yet.',
  },
  {
    id: 'API-PAY-03', title: 'A failed payment does not enrol the learner, and they can try again', requirements: ['FR-PAY-002'],
    level: 'API', type: 'Negative',
    steps: 'Complete the test checkout with outcome failed, then check out again.',
    expected: 'The order is FAILED with no receipt number; the learner is not enrolled; the next checkout is a new order.',
  },
  {
    id: 'API-PAY-04', title: 'A successful payment enrols the learner, numbers the receipt and emails it', requirements: ['FR-PAY-001', 'FR-PAY-002', 'FR-PAY-004'],
    level: 'API', type: 'Positive',
    steps: 'Complete the test checkout with outcome paid; get the course state and content.js; read the inbox.',
    expected: 'The order is PAID with a receipt number like QAD-YYYYMMDD-XXXXXXXX; the learner is enrolled, the learner count went up by one, no page is locked, and a receipt email with the course, the amount and the receipt number arrives.',
  },
  {
    id: 'API-PAY-05', title: 'Confirming a paid order again changes nothing, and the course cannot be bought twice', requirements: ['FR-PAY-001'],
    level: 'API', type: 'Negative',
    steps: 'Complete the paid order again; check out the same course again.',
    expected: 'Still PAID with the same receipt number; one enrolment, the learner count and the receipt emails unchanged; checkout returns 409 ALREADY_ENROLLED.',
  },
  {
    id: 'API-PAY-06', title: 'Payments cannot be confirmed for someone else, without a valid signature, or by a forged webhook', requirements: ['FR-PAY-002'],
    level: 'API', type: 'Security',
    steps: 'Another learner completes the first learner\u2019s order; POST /payments/verify for a test-checkout order and with malformed values; POST the Razorpay webhook with no signature and with a wrong one.',
    expected: '404 ORDER_NOT_FOUND; 400 PAYMENT_NOT_VERIFIED and 400; the webhook is refused (400, or 503 when no webhook secret is set); no order changes and nobody is enrolled.',
  },
  {
    id: 'API-PAY-07', title: 'The purchase history lists the learner\u2019s own orders, newest first', requirements: ['FR-PAY-001'],
    level: 'API', type: 'Positive',
    steps: 'GET /payments/orders as the learner, as another learner and without a session.',
    expected: 'The learner\u2019s paid and failed orders with course, amount, status and receipt number, newest first; the other learner sees none of them; 401 without a session.',
  },
  {
    id: 'API-PAY-08', title: 'A paid course still cannot be joined through the free enrolment route', requirements: ['FR-PAY-001'],
    level: 'API', type: 'Security',
    steps: 'POST /learning/enrollments { slug } for a paid course as a learner who has not bought it.',
    expected: '402 PAYMENT_REQUIRED, and no enrolment.',
  },
  {
    id: 'API-PAY-09', title: 'UPI apps, credit and debit cards and net banking are all accepted and recorded', requirements: ['FR-PAY-002', 'FR-PAY-004'],
    level: 'API', type: 'Positive',
    steps: 'In the test checkout, pay for three courses with UPI (Google Pay), a debit card and net banking (HDFC Bank); first try paying with no method, an unknown method, an unknown UPI app, a card with no type and an unknown bank.',
    expected: 'The five bad payments are refused with 400 and leave the order pending; each good one is PAID, with its method and "UPI (Google Pay)", "Debit card" or "Net banking (HDFC Bank)" on the order and in the purchase history.',
  },
  {
    id: 'WEB-17', title: 'A paid course page offers Buy to learners and Log in to buy to guests', requirements: ['FR-PAY-001'],
    level: 'Web', type: 'Positive',
    steps: 'GET a paid course page without a session and as a signed-in learner.',
    expected: 'Guest: "Log in to buy for \u20b9750" linking to log-in with ?next back to the course; learner: an enabled "Buy for \u20b9750" button; both say how payment works.',
  },
  {
    id: 'WEB-18', title: 'Purchases lists a bought course with its receipt number, and needs a session', requirements: ['FR-PAY-001'],
    level: 'Web', type: 'Positive',
    steps: 'GET /purchases as the learner who bought a course, and without a session.',
    expected: 'The course, \u20b9750, how it was paid (UPI (PhonePe)), its receipt number and Paid; without a session, a redirect to /login?next=/purchases.',
  },
  // ------------------------------------------------------------------ browser journeys (tests/e2e/8-browser-journeys.test.mjs)
  {
    id: 'UI-01', title: 'A visitor finds their way around from the home page', requirements: ['FR-DSC-007', 'NFR-011'],
    level: 'Browser', type: 'Positive',
    steps: 'Open / as a visitor; hover Explore; scroll the whole page; click Explore; click the Qademy logo.',
    expected: 'The home page shows the header (search, Log in, Sign up), hero and course sections; Explore opens the category menu and then the catalog; the logo returns home.',
  },
  {
    id: 'UI-02', title: 'The catalog lists the courses, and topic, level and sort narrow and order the list', requirements: ['FR-DSC-001', 'FR-DSC-003'],
    level: 'Browser', type: 'Positive',
    steps: 'Open /courses; choose the Python subcategory; add the Beginner level; change the sort order.',
    expected: 'All imported courses are listed with a count; each filter narrows the count and is kept in the address; the heading names the subcategory.',
  },
  {
    id: 'UI-03', title: 'A course page shows what the course is and costs, and an unknown course is not found', requirements: ['FR-DSC-004'],
    level: 'Browser', type: 'Positive',
    steps: 'From /courses?sub=python open Python Essentials 1; read the whole page; open /courses/no-such-course.',
    expected: 'Title, subtitle, ₹750, "Log in to buy for ₹750", what the course includes and the syllabus, with no made-up ratings; the unknown address shows the not-found page.',
  },
  {
    id: 'UI-04', title: 'Searching from the header lists matching courses, or says that none match', requirements: ['FR-DSC-002'],
    level: 'Browser', type: 'Positive',
    steps: 'On / type "python" in the header search and press Enter; then search for "zzqxv".',
    expected: '/courses?q=python lists Python Essentials 1; the second search shows "No courses match".',
  },
  {
    id: 'UI-05', title: 'A visitor previews a paid course in the player, and other pages are locked', requirements: ['FR-DSC-005', 'FR-LRN-006'],
    level: 'Browser', type: 'Positive',
    steps: 'On /courses/python-essentials-1 click Preview the course; go to the next page; open a page that is not a free preview.',
    expected: 'The player opens marked Preview, free pages open in full, and the other page is replaced by "Buy the course (₹750) to open all … pages".',
  },
  {
    id: 'UI-06', title: 'A visitor signs up through the four steps, and bad input is refused at each step', requirements: ['FR-ACC-001', 'FR-ACC-003'],
    level: 'Browser', type: 'Positive',
    steps: 'On /signup: enter an email and a weak password, then a valid one; enter a wrong code, then the code from the email (Mailpit); enter name and country; create the account without and then with the Terms accepted.',
    expected: 'The weak password, wrong code and missing Terms are refused with a message; the right details create the account and open My learning, which says "Welcome, Browser."',
  },
  {
    id: 'UI-07', title: 'A learner logs in, a wrong password is refused, and logging out ends the session', requirements: ['FR-ACC-001'],
    level: 'Browser', type: 'Positive',
    steps: 'On /login enter the email, a wrong password, then the right one; open the account menu; log out; open /my-learning.',
    expected: 'The wrong password is refused; the right one opens My learning; the account menu shows Log out; after logging out the header offers Log in and /my-learning sends the visitor to log in.',
  },
  {
    id: 'UI-08', title: 'A learner resets a forgotten password from the emailed link, and a recent password is refused', requirements: ['FR-ACC-004'],
    level: 'Browser', type: 'Positive',
    steps: 'From /login follow "Forgot password?", send the link, open it from the email (Mailpit), try the current password, save a new one, and log in with it.',
    expected: '"Check your email"; the current password is refused as recently used; the new one is saved ("Your password has been changed") and logs in.',
  },
  {
    id: 'UI-09', title: 'Account pages send visitors to log in and bring them back afterwards', requirements: ['FR-ACC-001', 'FR-DSH-001'],
    level: 'Browser', type: 'Positive',
    steps: 'Open /purchases as a visitor and log in; open /my-learning; open /login while signed in.',
    expected: 'Log in returns to /purchases (empty for a new account); My learning says "Welcome" with no courses; the log-in page is skipped when signed in.',
  },
  {
    id: 'UI-10', title: 'A learner enrols in a free course, reads pages, and continues where they stopped', requirements: ['FR-DSH-001', 'FR-DSH-002', 'FR-LRN-004', 'FR-LRN-006'],
    level: 'Browser', type: 'Positive',
    steps: 'Signed in, on /courses/c-essentials-1 (made free for the test) click Enrol for free; read four more pages; reload; open My learning and click Continue; reopen the course page.',
    expected: 'The player opens, progress rises above 0% and the page stays in the address after a reload; My learning says "Welcome back" and lists the course with its progress; Continue opens the last page read; the course page says Continue learning.',
  },
  {
    id: 'UI-11', title: 'A learner takes a quiz in the player and the score is kept', requirements: ['FR-LRN-007'],
    level: 'Browser', type: 'Positive',
    steps: 'As the learner from UI-10, open the Module 1 Quiz of C Essentials 1, start it, answer every question and submit; open the quiz again.',
    expected: 'The quiz shows its questions, time limit and pass mark; after submitting a score is shown and saved, and the quiz page then shows a best score.',
  },
  {
    id: 'UI-12', title: 'A learner buys a course in the test checkout after a failed attempt, and finds it in Purchases', requirements: ['FR-PAY-001', 'FR-PAY-002'],
    level: 'Browser', type: 'Positive',
    steps: 'Log in; on /courses/python-essentials-1 click Buy for ₹750; simulate a failed payment; buy again with UPI (PhonePe) and pay; open the course page, /purchases and /my-learning.',
    expected: 'The failed payment shows "did not go through" and enrols nothing; the paid one opens the course (no Preview); the course page says enrolled; Purchases lists the paid order (UPI (PhonePe), receipt) and the failed one.',
  },
  {
    id: 'UI-13', title: 'The test checkout offers card types and banks, can be cancelled, and pays by net banking', requirements: ['FR-PAY-002'],
    level: 'Browser', type: 'Positive',
    steps: 'Signed in, open the checkout for C++ Essentials 1 (₹500); choose card, then net banking; cancel; buy again with net banking (HDFC Bank); open /purchases.',
    expected: 'Card types and at least three banks are offered; Cancel closes the checkout without buying; net banking pays and opens the course; Purchases shows "Net banking (HDFC Bank)".',
  },
  {
    id: 'UI-14', title: 'The cart explains that buying several courses at once is coming, staff pages ask a guest to log in, and unbuilt pages show a holding page', requirements: ['FR-PAY-001'],
    level: 'Browser', type: 'Positive',
    steps: 'Click the cart in the header; as a guest open /instructor and /admin; open /certificates/QDM-TEST.',
    expected: 'The cart says multi-course checkout is coming soon; /instructor and /admin send a guest to the log-in page and back afterwards; the certificate page loads with its heading and a "To build" note (FR-CRT is not built yet).',
  },
  {
    id: 'UI-15', title: 'The main pages fit a 360 px phone screen without sideways scrolling', requirements: ['NFR-013'],
    level: 'Browser', type: 'Positive',
    steps: 'In a 360 x 760 window open /, /courses, /courses/python-essentials-1, /login and /signup.',
    expected: 'Each page is no wider than the screen.',
  },
  // ------------------------------------------------------------------ course builder and course review (apps/api courses and admin modules)
  {
    id: 'API-INS-01', title: 'Only instructors build courses, only admins and content moderators review them', requirements: ['FR-INS-006', 'FR-ADM-011'],
    level: 'API', type: 'Negative',
    steps: 'Log in as a learner, an instructor and a content moderator; check the session flags; try POST /studio/drafts, POST /admin/categories and the review queue with each.',
    expected: 'canTeach only for the instructor and canReview only for the moderator; a learner or moderator cannot create drafts (403), an instructor cannot create categories or see the queue (403), and nobody else can read an unsubmitted draft (404).',
  },
  {
    id: 'API-INS-02', title: 'An instructor builds a course with reading, code, lab and quiz pages and its details', requirements: ['FR-INS-002', 'FR-INS-004', 'FR-INS-005', 'FR-INS-007', 'FR-INS-010'],
    level: 'API', type: 'Positive',
    steps: 'POST /studio/drafts with a title; PUT /studio/drafts/:id with modules, lessons and pages of every kind, a price and the details; then PUT a malformed curriculum and a web address another course uses.',
    expected: 'The draft is created with an address from its title and saved whole; a malformed curriculum is refused (400) and a taken address is refused (409).',
  },
  {
    id: 'API-INS-03', title: 'A course is submitted whole for review and stays locked while it is reviewed', requirements: ['FR-INS-006'],
    level: 'API', type: 'Positive',
    steps: 'Submit an unfinished draft; finish it and submit again; try to save it while in review; withdraw it and submit again.',
    expected: "The unfinished draft is refused with the list of what is missing; the finished one is In review and in the moderators' queue; saving it is refused (409) until it is withdrawn.",
  },
  {
    id: 'API-INS-04', title: 'Moderators preview a submitted course in the player with every page open and raw HTML escaped', requirements: ['FR-ADM-004'],
    level: 'API', type: 'Security',
    steps: 'GET /studio/drafts/:id/preview/index.html and content.js as the moderator and as a learner.',
    expected: 'The moderator gets the player with every page open and lesson HTML escaped; a learner gets 404; nothing is written to the published folder.',
  },
  {
    id: 'API-INS-05', title: 'A moderator adds a category and subcategory, then sends the course back with a reason', requirements: ['FR-ADM-002', 'FR-ADM-004', 'FR-INS-006'],
    level: 'API', type: 'Positive',
    steps: 'POST /admin/categories for a category, a subcategory and a third level; reject with a short note, then with a real one; the instructor fixes the course and submits it again.',
    expected: 'Two levels are created and a third is refused (400); a note under 10 characters is refused; the course is Changes requested with the note, becomes a draft again when changed, and can be resubmitted.',
  },
  {
    id: 'API-INS-06', title: "Approving publishes the course into its category's folder and the catalog, with paid pages locked", requirements: ['FR-ADM-004', 'FR-ADM-012', 'FR-DSC-005'],
    level: 'API', type: 'Positive',
    steps: 'Approve as the instructor (refused), into a top-level category (refused), then into the new subcategory; look in COURSES_DIR; GET the catalog course and the player content as a guest; read the audit log.',
    expected: 'The package is in COURSES_DIR/<category>/<subcategory>/<slug>/ with the player and content files; the course is in the catalog under its subcategory with a "Before you start" note; a guest gets the preview pages and the rest locked without their answers; the approval is in the audit log.',
  },
  {
    id: 'API-INS-07', title: 'Editing a published course makes a new draft; learners keep the approved version until it is approved', requirements: ['FR-INS-009'],
    level: 'API', type: 'Positive',
    steps: 'POST /studio/courses/:slug/edit twice; change a page and try to change the address; check the player; submit and approve; check the player and the folder again.',
    expected: "One new draft (opened again the second time) with the course's address unchanged; learners see the old page until approval and the new one after, with the same lecture rows.",
  },
  {
    id: 'API-INS-08', title: 'Course details are checked on every save: address, price, level, language, free pages and category', requirements: ['FR-INS-005', 'FR-INS-010'],
    level: 'API', type: 'Negative',
    steps: 'PUT /studio/drafts/:id with an address with capitals, a price of -1 and one over ₹1,00,000, the level EXPERT, the code language RUBY, 51 free pages, 21 outcomes and a top-level category; then a free course (price 0).',
    expected: 'Each bad value is refused (400) and the draft is unchanged; price 0 is saved, so the course is free.',
  },
  {
    id: 'API-INS-09', title: 'New drafts get a unique web address, and an empty title becomes "Untitled course"', requirements: ['FR-INS-005', 'FR-INS-006'],
    level: 'API', type: 'Positive',
    steps: 'POST /studio/drafts twice with the same title, once with a blank title and once with a 121-character title.',
    expected: 'The second draft gets the address with "-2"; the blank title is saved as "Untitled course"; the long title is refused (400).',
  },
  {
    id: 'API-INS-10', title: 'Instructors delete their own drafts, but not a course in review, a published version or another person\'s draft', requirements: ['FR-INS-006'],
    level: 'API', type: 'Negative',
    steps: 'DELETE /studio/drafts/:id for a draft in review, an approved version, a draft as the moderator, and the instructor\'s own draft; read it again.',
    expected: 'In review and approved are refused (409); the moderator is refused (403); the own draft is deleted and then not found (404).',
  },
  {
    id: 'API-INS-11', title: 'Submitting tells the reviewers, and sending back or approving tells the instructor', requirements: ['FR-INS-006', 'FR-ADM-004'],
    level: 'API', type: 'Positive',
    steps: 'After the submit, reject and approve of API-INS-03 to API-INS-06, read the notifications of the moderator and the instructor.',
    expected: 'The moderator has "waiting for review" linking to /admin/review/<draft>; the instructor has "needs changes" with the reviewer\'s note and "is published" linking to the course page.',
  },
  {
    id: 'API-INS-12', title: 'A course is reviewed once: reviewed, unsubmitted and unknown drafts cannot be decided again, and every decision is logged', requirements: ['FR-ADM-004', 'FR-ADM-012'],
    level: 'API', type: 'Negative',
    steps: 'Approve and reject the approved draft; approve an unsubmitted draft and an unknown id; read the decided queue and the audit log.',
    expected: 'A reviewed draft is refused (409); unsubmitted and unknown drafts are not found (404); the decided queue lists the approved course; the rejection is in the audit log with its note.',
  },
  {
    id: 'API-INS-13', title: 'Nobody can approve their own course', requirements: ['FR-ADM-004', 'FR-ADM-011'],
    level: 'API', type: 'Security',
    steps: 'Give the moderator the instructor role for the test; as the moderator, build and submit a course, then approve and reject it.',
    expected: 'Both are refused (403, "Another reviewer must review your own course") and the course stays in review.',
  },
  {
    id: 'API-INS-14', title: 'Only the author of a published course can start editing it', requirements: ['FR-INS-009'],
    level: 'API', type: 'Negative',
    steps: 'POST /studio/courses/:slug/edit for an imported course of another instructor, an unknown address, a malformed address, and as a learner.',
    expected: 'Another instructor\'s course, an unknown and a malformed address are not found (404); a learner is refused (403).',
  },
  {
    id: 'API-INS-15', title: 'Draft previews are private, never cached, and cannot read files outside the preview', requirements: ['FR-INS-006', 'FR-ADM-004', 'NFR-004'],
    level: 'API', type: 'Security',
    steps: 'GET the preview of a new draft as its author, as a guest and as the moderator; check its headers; ask for ../ paths.',
    expected: 'The author gets the player with no-store and noindex headers; a guest is refused (401) and the moderator gets 404 before it is submitted; ../ paths are refused.',
  },
  {
    id: 'API-INS-16', title: 'An approved change can move the course to another subcategory and make it free', requirements: ['FR-INS-009', 'FR-INS-010', 'FR-ADM-002', 'FR-ADM-004', 'FR-ADM-012'],
    level: 'API', type: 'Positive',
    steps: 'Start another edit of the published course, set the price to 0 and submit; the moderator adds a second subcategory and approves the change into it; check the folders, the catalog and the audit log.',
    expected: 'The course moves to <category>/<new subcategory>/<slug>/ and the old folder is removed; the catalog shows it free in the new subcategory; the audit log has an approve-update with the old and new folders.',
  },
  {
    id: 'API-INS-17', title: "The instructor's list shows each course once, newest version first, and the builder offers the two-level categories", requirements: ['FR-INS-005', 'FR-INS-006'],
    level: 'API', type: 'Positive',
    steps: 'GET /studio/drafts as the instructor and the moderator; GET /studio/categories.',
    expected: 'The instructor sees the published course once, as its newest version, with status, page count and category; nothing of anyone else\'s; the moderator is refused (403); the categories list Programming languages with its subcategories and the test category with its two.',
  },
  // ------------------------------------------------------------------ instructor and review pages (apps/web)
  {
    id: 'WEB-19', title: 'The instructor dashboard lists an instructor\'s courses and explains teaching to other learners', requirements: ['FR-INS-006', 'FR-ADM-011'],
    level: 'Web', type: 'Positive',
    steps: 'Open /instructor as the instructor and as a learner.',
    expected: 'The instructor sees "My courses" with the test course, its status and its category; the learner sees "Teach on Qademy" and that their account is not an instructor account.',
  },
  {
    id: 'WEB-20', title: 'The course builder opens only for the course\'s author', requirements: ['FR-INS-002', 'FR-INS-006'],
    level: 'Web', type: 'Security',
    steps: 'Open /instructor/courses/<draft> as the author, a learner, a guest, and for an unknown id.',
    expected: 'The author gets the builder (200) with the course title; a learner is sent to /instructor; a guest to log in and back; an unknown id is not found (404).',
  },
  {
    id: 'WEB-21', title: 'The review queue is only for reviewers, and shows the courses waiting and decided', requirements: ['FR-ADM-004', 'FR-ADM-011'],
    level: 'Web', type: 'Security',
    steps: 'Open /admin/review as the moderator and the instructor; open /admin/review/<draft> for an unsubmitted draft.',
    expected: 'The moderator sees "Course review" with the decided test course; the instructor is sent to /admin; an unsubmitted draft is not found (404).',
  },
];

for (const c of testCases) c.suite = c.id.replace(/-\d+$/, '');
