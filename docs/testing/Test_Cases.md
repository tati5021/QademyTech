# Qademy test cases

The test bed in `tests/`: every test case, the FRD requirements it verifies, its steps, expected result and latest result. Generated from `tests/test-cases.mjs` on 2026-12-08 14:52:23 UTC; edit the catalog, not this file.

## UT-PWD: Password policy (unit)

### UT-PWD-01 Passwords of 8 and 12 characters that meet every rule pass

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Positive |
| Steps | Run failedPasswordRules on valid 8- and 12-character passwords. |
| Expected | No rules fail. |
| Latest result | Pass (3 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-PWD-02 Passwords shorter than 8 or longer than 12 characters fail the length rule

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check 7- and 13-character passwords that meet the other rules. |
| Expected | Only "length" fails. |
| Latest result | Pass (1 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-PWD-03 A password needs a lowercase and an uppercase letter

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check an all-uppercase and an all-lowercase password. |
| Expected | "lowercase" fails for the first, "uppercase" for the second. |
| Latest result | Pass (0 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-PWD-04 A password needs one of the special characters ! @ # &

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check a password with letters and digits only. |
| Expected | Only "special" fails. |
| Latest result | Pass (0 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-PWD-05 Other symbols and spaces are refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check passwords that contain $, %, a space or a non-ASCII letter alongside an allowed special character. |
| Expected | "allowed" fails for each. |
| Latest result | Pass (1 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-PWD-06 An empty password fails every rule the browser can check

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check the empty string. |
| Expected | length, lowercase, uppercase, special and allowed all fail. |
| Latest result | Pass (0 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-PWD-07 The rule list matches the agreed policy

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Positive |
| Steps | Read passwordRules and the policy constants. |
| Expected | Six rules in order (length, lowercase, uppercase, special, allowed, history); 8 to 12 characters; specials are ! @ # &; history depth 3 and checked only by the server. |
| Latest result | Pass (3 ms) |
| Automated in | tests/scripts/tc.mjs |

## UT-HSH: Password hashing (unit)

### UT-HSH-01 Stored hashes use scrypt with parameters and salt recorded

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Hash a password and split the stored string. |
| Expected | Format scrypt$16384$8$1$<salt>$<hash>, with a 16-byte salt and 64-byte hash. |
| Latest result | Pass (117 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-HSH-02 The same password hashes differently each time

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Hash the same password twice. |
| Expected | The two stored values differ (random salt) and both verify. |
| Latest result | Pass (310 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-HSH-03 Only the exact password verifies

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | Unit / Negative |
| Steps | Verify the right password, a different one and the same one in a different case. |
| Expected | True for the right password only. |
| Latest result | Pass (530 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-HSH-04 Damaged or unknown stored values never verify

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Verify against an empty string, a bcrypt-style value and a hash with a changed character. |
| Expected | False each time, without throwing. |
| Latest result | Pass (225 ms) |
| Automated in | tests/scripts/tc.mjs |

## UT-USR: Shared account helpers (unit)

### UT-USR-01 Account menu initials come from the name, or the email when there is no name

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Unit / Positive |
| Steps | Run initialsOf on two-word, three-word, one-word and empty names. |
| Expected | AL, AL (first and last), A, the email's first letter, then "?" when both are empty. |
| Latest result | Pass (2 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-USR-02 Session and code settings shared by the web app and API

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003 |
| Level / type | Unit / Positive |
| Steps | Read SESSION_COOKIE, SIGNUP_CODE_LENGTH and the auth error codes. |
| Expected | Cookie qademy_session; 6-digit codes; error codes as documented in the Developer Manual. |
| Latest result | Pass (1 ms) |
| Automated in | tests/scripts/tc.mjs |

## API-SUP: Sign-up and email verification (API)

### API-SUP-01 A new email gets a 6-digit code by email through the job queue

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003, FR-NOT-001, NFR-009 |
| Level / type | API / Positive |
| Steps | POST /auth/signup/code with a new email; read the Mailpit inbox. |
| Expected | 202 {ok:true}; within 15 s an email "<code> is your Qademy verification code" arrives, with the same 6-digit code in its text and a 10-minute expiry. |
| Latest result | Pass (1271 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-02 A registered email gets the same reply and an "account exists" email, not a code

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/signup/code with the seeded account's email; read the inbox. |
| Expected | Same 202 body as for a new email; the email offers log-in and password reset and holds no code. |
| Latest result | Pass (457 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-03 Asking for another code within 60 seconds is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Negative |
| Steps | Request a code twice in a row for the same email. |
| Expected | Second reply 429 TOO_MANY_ATTEMPTS with retryAfterSeconds between 1 and 60. |
| Latest result | Pass (40 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-04 No more than 5 codes an hour for one email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Request 5 codes (moving each one back past the 60 s wait in the database), then a 6th. |
| Expected | The 6th is refused with 429 and a one-hour wait. |
| Latest result | Pass (113 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-05 Badly formed email or code is rejected

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST signup/code with "not-an-email"; POST signup/verify with codes "12345" and "abcdef". |
| Expected | 400 for each. |
| Latest result | Pass (17 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-06 A wrong code says how many tries are left

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Request a code, then verify a different 6-digit code. |
| Expected | 400 SIGNUP_CODE_INVALID, "4 tries left". |
| Latest result | Pass (367 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-07 After 5 wrong codes even the right code is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Enter 5 wrong codes, then the right one. |
| Expected | The 5th wrong try and the right code get 400 SIGNUP_CODE_EXPIRED. |
| Latest result | Pass (442 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-08 A code stops working after 10 minutes

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Request a code and move its expiry into the past in the database; verify it. |
| Expected | 400 SIGNUP_CODE_EXPIRED; the stored expiry was 10 minutes after the request. |
| Latest result | Pass (389 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-09 Only the newest code works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Security |
| Steps | Request code A, skip the 60 s wait, request code B; verify A, then B. |
| Expected | A is refused (SIGNUP_CODE_INVALID); B returns a proof. |
| Latest result | Pass (770 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-10 The right code returns a one-time proof

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Positive |
| Steps | Verify the emailed code. |
| Expected | 200 with a proof token of at least 40 characters; only its SHA-256 is stored. |
| Latest result | Pass (381 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-11 A password that breaks the rules is refused, with every failed rule listed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST /auth/signup with a valid proof and the password "short". |
| Expected | 400 PASSWORD_RULES with failed = length, uppercase, special; no account created. |
| Latest result | Pass (385 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-12 The account is not created unless the Terms are accepted

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-005 |
| Level / type | API / Negative |
| Steps | POST /auth/signup with termsAccepted false. |
| Expected | 400; no account created. |
| Latest result | Pass (385 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-13 An unknown proof cannot create an account

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/signup with a made-up proof. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED. |
| Latest result | Pass (9 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-14 A proof expires 60 minutes after the code was confirmed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Confirm a code, move the confirmation time back 61 minutes in the database, then create the account. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED. |
| Latest result | Pass (418 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-15 Creating the account signs the person in and stores what they agreed to

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003, NFR-003, NFR-005 |
| Level / type | API / Positive |
| Steps | POST /auth/signup with a valid proof and details; GET /auth/me with the returned cookie; read the User row. |
| Expected | 201 with name, email and initials; qademy_session cookie is HttpOnly, SameSite=Lax, 30 days; /auth/me returns the user; the row has the verified date, Terms date, country, marketing choice, an scrypt hash and one history entry. |
| Latest result | Pass (581 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-16 A proof works only once

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Repeat the account creation with the proof already used. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED; still one account. |
| Latest result | Pass (12 ms) |
| Automated in | tests/scripts/tc.mjs |

## API-LOG: Log-in, sessions and log-out (API)

### API-LOG-01 Log-in with the right details starts a session

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Positive |
| Steps | POST /auth/login with the seeded account; GET /auth/me with the cookie. |
| Expected | 200 with the user and a qademy_session cookie (HttpOnly, SameSite=Lax); /auth/me returns the same user. |
| Latest result | Pass (2268 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-02 The email is matched without regard to case

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Positive |
| Steps | Log in with the seeded email in capitals. (Spaces around the email: see finding F-07.) |
| Expected | 200 with the email of the account in lower case. |
| Latest result | Pass (130 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-03 A wrong password and an unknown email get the same reply

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | Log in with a wrong password for a real account, then with an unknown email. |
| Expected | Both 401 with the same body: INVALID_CREDENTIALS, "The email or password is incorrect." |
| Latest result | Pass (375 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-04 Unknown emails take about as long as wrong passwords

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Time 3 log-ins of each kind and compare the medians. |
| Expected | The medians are within a factor of 3 of each other (both run a password hash). |
| Latest result | Pass (827 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-05 Log-in is locked after 5 failures for an email

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Fail 5 log-ins for one email, then try again. |
| Expected | The 6th try gets 429 TOO_MANY_ATTEMPTS with a wait of 15 minutes or less. |
| Latest result | Pass (580 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-06 Badly formed log-in requests are rejected

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST /auth/login with an invalid email, then with an empty password. |
| Expected | 400 for each. |
| Latest result | Pass (11 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-07 Without a valid session nobody is signed in

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Negative |
| Steps | GET /auth/me with no cookie, then with a made-up token. |
| Expected | { user: null } both times. |
| Latest result | Pass (8 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-08 Only a hash of the session token is stored

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Log in and look up the Session row. |
| Expected | refreshTokenHash equals the SHA-256 of the cookie value; the token itself is not stored; expiry is 30 days. |
| Latest result | Pass (447 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-09 An expired session no longer signs anyone in

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Move a session's expiry into the past; GET /auth/me. |
| Expected | { user: null } and the Session row is deleted. |
| Latest result | Pass (164 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-10 Log-out ends the session on the server too

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/logout with the cookie; replay the old cookie on /auth/me. |
| Expected | 200 and the cookie is cleared; the replayed cookie returns { user: null }. |
| Latest result | Pass (144 ms) |
| Automated in | tests/scripts/tc.mjs |

## API-PWR: Forgot and reset password (API)

### API-PWR-01 An unknown email gets the usual reply and no email is sent

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/password/forgot with an unknown email; wait 5 s; read the inbox. |
| Expected | 202 {ok:true}; no email to that address. |
| Latest result | Pass (6095 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-02 A registered email gets a reset link that works for 30 minutes

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | POST /auth/password/forgot for the seeded account; read the inbox and the token row. |
| Expected | 202 with the same body as for unknown emails; email "Reset your Qademy password" with a /reset-password?token= link; expiry 30 minutes after the request; only the link's hash is stored. |
| Latest result | Pass (664 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-03 Asking again within 60 seconds sends no second email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Request a reset again straight away. |
| Expected | 202; still one reset email. |
| Latest result | Pass (3021 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-04 A valid link is confirmed with a masked email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Positive |
| Steps | POST /auth/password/reset/check with the token. |
| Expected | { valid: true, email: "le•••••…@qademy.test" } (first 2 letters only). |
| Latest result | Pass (15 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-05 A made-up or malformed link is not accepted

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Check a random 43-character token and a 5-character token. |
| Expected | { valid: false } and 400 respectively. |
| Latest result | Pass (14 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-06 A new password that breaks the rules is refused and the link still works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | POST /auth/password/reset with "password1"; check the token again. |
| Expected | 400 PASSWORD_RULES with failed = uppercase, special; the link is still valid. |
| Latest result | Pass (12 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-07 None of the last 3 passwords can be reused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Reset with each of the seeded account's 3 newest passwords. |
| Expected | 400 PASSWORD_REUSED with failed = history each time. |
| Latest result | Pass (389 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-08 An expired link is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Move the link's expiry into the past; check it and try a reset. |
| Expected | { valid: false } and 400 RESET_TOKEN_INVALID. |
| Latest result | Pass (36 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-09 Only the newest link works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Skip the 60 s wait and request a second link; check both. |
| Expected | The first is invalid, the second valid. |
| Latest result | Pass (412 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-10 Resetting saves the password, signs out everywhere and sends a confirmation

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, FR-NOT-001, NFR-003 |
| Level / type | API / Positive |
| Steps | Log in to get a session; reset with the account's oldest password (outside the last 3); call /auth/me with the old session; read the inbox. |
| Expected | 200 {ok:true}; the old session returns { user: null }; a "Your Qademy password was changed" email arrives. |
| Latest result | Pass (722 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-11 A reset link works only once

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Check the used link and try to reset with it again. |
| Expected | { valid: false } and 400 RESET_TOKEN_INVALID. |
| Latest result | Pass (21 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-12 Only the new password logs in after a reset

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Positive |
| Steps | Log in with the previous password, then with the new one. |
| Expected | 401, then 200. |
| Latest result | Pass (148 ms) |
| Automated in | tests/scripts/tc.mjs |

## API-CAT: Course catalog and course pages (API)

### API-CAT-01 The category tree lists Programming languages with its four subcategories and their course counts

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | API / Positive |
| Steps | GET /catalog/categories. |
| Expected | Programming languages has Python, C, C++ and JavaScript, in that order; each count equals the published courses in it, and the parent count is their sum. |
| Latest result | Pass (304 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-02 Filtering by category or subcategory returns exactly the published courses in it

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses with no filter, with category=programming-languages, and with sub=<each subcategory>; compare with the database. |
| Expected | The unfiltered and category lists hold every published course; each subcategory list holds exactly that subcategory's published courses, in learning-path order. |
| Latest result | Pass (38 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-03 A course that is not published is neither listed nor shown

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001, FR-DSC-004 |
| Level / type | API / Security |
| Steps | Set one course to DRAFT in the database; GET the list, its subcategory and its course page; then publish it again. |
| Expected | It is missing from both lists, its page returns 404, and the category counts drop by one. |
| Latest result | Pass (57 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-04 Keyword search, a category-name search and the level filter narrow the list

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002, FR-DSC-003 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses?q=oop, ?q=C, ?q=essentials&level=BEGINNER, and ?q=zzzz-no-match. |
| Expected | oop finds Advanced OOP in Python; C finds the C courses only (not every title containing "c"); the level filter keeps beginner Essentials courses only; a search with no match returns an empty list. |
| Latest result | Pass (22 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-05 Invalid filter values are rejected

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-003 |
| Level / type | API / Negative |
| Steps | GET /catalog/courses with level=EXPERT, sort=price, category='; DROP TABLE' and q longer than 100 characters; then with an unknown parameter. |
| Expected | 400 for each bad value; an unknown parameter is ignored (200, same list as no filter). |
| Latest result | Pass (8 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-06 The course page carries every field FR-DSC-004 lists

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses/<slug> for every published course. |
| Expected | Title, subtitle, description, outcomes, requirements, instructor name and bio, rating, enrolment count, price, last-updated date and a syllabus of sections with lectures; section durations add up to their lectures. |
| Latest result | Pass (120 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-07 An unknown or malformed course address returns 404

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Negative |
| Steps | GET /catalog/courses/no-such-course, /catalog/courses/UPPER_case and /catalog/courses/..%2Fetc. |
| Expected | 404 with code COURSE_NOT_FOUND each time. |
| Latest result | Pass (6 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-08 Each imported syllabus matches its course package

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Positive |
| Steps | For each course with a contentPath, load the package under COURSES_DIR (its content files in a vm context) and compare with GET /catalog/courses/<slug>. Skipped when COURSES_DIR is not set. |
| Expected | Same title, the same modules in order, and the same pages (titles and order) in each module. |
| Latest result | Pass (287 ms) |
| Automated in | tests/scripts/tc.mjs |

## WEB: Web pages (server-rendered)

### WEB-01 The home page is rendered on the server with its main sections

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007, NFR-011 |
| Level / type | Web / Positive |
| Steps | GET / and read the HTML. |
| Expected | 200; the hero heading, "Trending courses" and "Popular skills" sections are in the HTML. |
| Latest result | Pass (732 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-02 The header offers Log in and Sign up to visitors, and an account menu once signed in

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Web / Positive |
| Steps | GET / without a cookie, then with a session cookie. |
| Expected | Visitors see links to /login and /signup; a signed-in person sees their initials and name, and no Log in link. |
| Latest result | Pass (235 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-03 The sign-up, log-in and forgot-password pages render their forms

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004, NFR-011 |
| Level / type | Web / Positive |
| Steps | GET /signup, /login and /forgot-password. |
| Expected | 200 each, with the page heading and an email field. |
| Latest result | Pass (127 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-04 The reset page does not leak the link to other sites

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | Web / Security |
| Steps | GET /reset-password?token=… and read the head. |
| Expected | 200 with <meta name="referrer" content="no-referrer">. |
| Latest result | Pass (58 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-05 My learning sends visitors to log in first

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001 |
| Level / type | Web / Negative |
| Steps | GET /my-learning without a cookie. |
| Expected | 307 to /login?next=/my-learning. |
| Latest result | Pass (71 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-06 My learning greets a signed-in learner

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001 |
| Level / type | Web / Positive |
| Steps | GET /my-learning with a session cookie. |
| Expected | 200 with "Welcome back, <first name>". |
| Latest result | Pass (77 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-07 Signed-in people skip the log-in and sign-up pages

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Web / Positive |
| Steps | GET /login and /signup with a session cookie. |
| Expected | Each redirects to /my-learning. |
| Latest result | Pass (100 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-08 Pages declare their language and title, and form fields have labels

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Web / Positive |
| Steps | GET /, /login, /signup and /forgot-password; check <html lang>, <title>, and that each visible input has a name for screen readers (a <label for>, a wrapping <label>, aria-label or aria-labelledby). |
| Expected | lang="en", a non-empty title, and a name for every visible input. |
| Latest result | Pass (209 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-09 The catalog page lists every published course and its subcategory filter narrows the list

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | Web / Positive |
| Steps | GET /courses and /courses?category=programming-languages&sub=c. |
| Expected | /courses links to every published course and shows the course count; the C page is titled "C courses" and links only to C courses. |
| Latest result | Pass (324 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-10 A course page shows the FR-DSC-004 content and no made-up ratings

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | Web / Positive |
| Steps | GET /courses/<slug> for a course with no ratings. |
| Expected | The title (also in <title>), subtitle, What you’ll learn, every module in Course content, Requirements, Instructor, the price, "Last updated", and "No ratings yet" instead of stars. |
| Latest result | Pass (289 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-11 An unknown course address shows the not-found page

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | Web / Negative |
| Steps | GET /courses/no-such-course. |
| Expected | 404. |
| Latest result | Pass (74 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-12 A search from the header shows its results, or a clear empty state

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002 |
| Level / type | Web / Positive |
| Steps | GET /courses?q=testing and /courses?q=zzzz-no-match. |
| Expected | The first is headed with the search and links to both Python for Testing courses; the second says no courses match and links back to all courses. |
| Latest result | Pass (206 ms) |
| Automated in | tests/scripts/tc.mjs |
