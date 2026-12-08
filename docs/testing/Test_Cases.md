# Qademy test cases

The test bed in `tests/`: every test case, the FRD requirements it verifies, its steps, expected result and latest result. Generated from `tests/test-cases.mjs` on 2026-12-08 17:15:30 UTC; edit the catalog, not this file.

## UT-PWD: Password policy (unit)

### UT-PWD-01 Passwords of 8 and 12 characters that meet every rule pass

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Positive |
| Steps | Run failedPasswordRules on valid 8- and 12-character passwords. |
| Expected | No rules fail. |
| Latest result | Pass (1 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-PWD-02 Passwords shorter than 8 or longer than 12 characters fail the length rule

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check 7- and 13-character passwords that meet the other rules. |
| Expected | Only "length" fails. |
| Latest result | Pass (0 ms) |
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
| Latest result | Pass (0 ms) |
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
| Latest result | Pass (0 ms) |
| Automated in | tests/scripts/tc.mjs |

## UT-HSH: Password hashing (unit)

### UT-HSH-01 Stored hashes use scrypt with parameters and salt recorded

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Hash a password and split the stored string. |
| Expected | Format scrypt$16384$8$1$<salt>$<hash>, with a 16-byte salt and 64-byte hash. |
| Latest result | Pass (70 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-HSH-02 The same password hashes differently each time

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Hash the same password twice. |
| Expected | The two stored values differ (random salt) and both verify. |
| Latest result | Pass (150 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-HSH-03 Only the exact password verifies

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | Unit / Negative |
| Steps | Verify the right password, a different one and the same one in a different case. |
| Expected | True for the right password only. |
| Latest result | Pass (302 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-HSH-04 Damaged or unknown stored values never verify

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Verify against an empty string, a bcrypt-style value and a hash with a changed character. |
| Expected | False each time, without throwing. |
| Latest result | Pass (151 ms) |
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
| Latest result | Pass (2 ms) |
| Automated in | tests/scripts/tc.mjs |

## UT-PAY: Payment signatures and checkout choice (unit)

### UT-PAY-01 Razorpay payment and webhook signatures are checked exactly

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | Unit / Security |
| Steps | Sign an order and payment id, and a webhook body, with HMAC-SHA256 as Razorpay does; check them, then change one character of the id, body, signature or secret. |
| Expected | The correct signatures are accepted (in either letter case); every changed one, and a signature that is not hex or has the wrong length, is refused. |
| Latest result | Pass (2 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-PAY-02 The checkout is Razorpay with keys, the test checkout without, and never the test checkout in production

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | Unit / Security |
| Steps | Work out the checkout for combinations of NODE_ENV, PAYMENTS_GATEWAY and the Razorpay keys. |
| Expected | Keys set: Razorpay; no keys in development: sandbox; no keys in production: off; sandbox asked for in production: off; razorpay asked for without keys: off; off: off. |
| Latest result | Pass (1 ms) |
| Automated in | tests/scripts/tc.mjs |

### UT-PAY-03 How a payment was made is described for receipts, without card numbers or UPI ids

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002, FR-PAY-004 |
| Level / type | Unit / Positive |
| Steps | Describe Razorpay payments made by UPI, card (credit, debit, EMI, missing or odd details), net banking (known and unknown banks), wallet, another method and none. |
| Expected | UPI; "Visa credit card ending 1111" style for cards (only the last 4 digits, only when they are 4 digits); "Net banking (HDFC Bank)", or the bank code when the bank is not known; "Paytm wallet"; nothing when there is no method. |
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
| Latest result | Pass (636 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-02 A registered email gets the same reply and an "account exists" email, not a code

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/signup/code with the seeded account's email; read the inbox. |
| Expected | Same 202 body as for a new email; the email offers log-in and password reset and holds no code. |
| Latest result | Pass (433 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-03 Asking for another code within 60 seconds is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Negative |
| Steps | Request a code twice in a row for the same email. |
| Expected | Second reply 429 TOO_MANY_ATTEMPTS with retryAfterSeconds between 1 and 60. |
| Latest result | Pass (27 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-04 No more than 5 codes an hour for one email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Request 5 codes (moving each one back past the 60 s wait in the database), then a 6th. |
| Expected | The 6th is refused with 429 and a one-hour wait. |
| Latest result | Pass (103 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-05 Badly formed email or code is rejected

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST signup/code with "not-an-email"; POST signup/verify with codes "12345" and "abcdef". |
| Expected | 400 for each. |
| Latest result | Pass (9 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-06 A wrong code says how many tries are left

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Request a code, then verify a different 6-digit code. |
| Expected | 400 SIGNUP_CODE_INVALID, "4 tries left". |
| Latest result | Pass (360 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-07 After 5 wrong codes even the right code is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Enter 5 wrong codes, then the right one. |
| Expected | The 5th wrong try and the right code get 400 SIGNUP_CODE_EXPIRED. |
| Latest result | Pass (414 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-08 A code stops working after 10 minutes

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Request a code and move its expiry into the past in the database; verify it. |
| Expected | 400 SIGNUP_CODE_EXPIRED; the stored expiry was 10 minutes after the request. |
| Latest result | Pass (365 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-09 Only the newest code works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Security |
| Steps | Request code A, skip the 60 s wait, request code B; verify A, then B. |
| Expected | A is refused (SIGNUP_CODE_INVALID); B returns a proof. |
| Latest result | Pass (730 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-10 The right code returns a one-time proof

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Positive |
| Steps | Verify the emailed code. |
| Expected | 200 with a proof token of at least 40 characters; only its SHA-256 is stored. |
| Latest result | Pass (372 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-11 A password that breaks the rules is refused, with every failed rule listed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST /auth/signup with a valid proof and the password "short". |
| Expected | 400 PASSWORD_RULES with failed = length, uppercase, special; no account created. |
| Latest result | Pass (375 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-12 The account is not created unless the Terms are accepted

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-005 |
| Level / type | API / Negative |
| Steps | POST /auth/signup with termsAccepted false. |
| Expected | 400; no account created. |
| Latest result | Pass (377 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-13 An unknown proof cannot create an account

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/signup with a made-up proof. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED. |
| Latest result | Pass (5 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-14 A proof expires 60 minutes after the code was confirmed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Confirm a code, move the confirmation time back 61 minutes in the database, then create the account. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED. |
| Latest result | Pass (368 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-15 Creating the account signs the person in and stores what they agreed to

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003, NFR-003, NFR-005 |
| Level / type | API / Positive |
| Steps | POST /auth/signup with a valid proof and details; GET /auth/me with the returned cookie; read the User row. |
| Expected | 201 with name, email and initials; qademy_session cookie is HttpOnly, SameSite=Lax, 30 days; /auth/me returns the user; the row has the verified date, Terms date, country, marketing choice, an scrypt hash and one history entry. |
| Latest result | Pass (474 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-SUP-16 A proof works only once

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Repeat the account creation with the proof already used. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED; still one account. |
| Latest result | Pass (9 ms) |
| Automated in | tests/scripts/tc.mjs |

## API-LOG: Log-in, sessions and log-out (API)

### API-LOG-01 Log-in with the right details starts a session

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Positive |
| Steps | POST /auth/login with the seeded account; GET /auth/me with the cookie. |
| Expected | 200 with the user and a qademy_session cookie (HttpOnly, SameSite=Lax); /auth/me returns the same user. |
| Latest result | Pass (1252 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-02 The email is matched without regard to case

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Positive |
| Steps | Log in with the seeded email in capitals. (Spaces around the email: see finding F-07.) |
| Expected | 200 with the email of the account in lower case. |
| Latest result | Pass (71 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-03 A wrong password and an unknown email get the same reply

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | Log in with a wrong password for a real account, then with an unknown email. |
| Expected | Both 401 with the same body: INVALID_CREDENTIALS, "The email or password is incorrect." |
| Latest result | Pass (220 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-04 Unknown emails take about as long as wrong passwords

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Time 3 log-ins of each kind and compare the medians. |
| Expected | The medians are within a factor of 3 of each other (both run a password hash). |
| Latest result | Pass (498 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-05 Log-in is locked after 5 failures for an email

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Fail 5 log-ins for one email, then try again. |
| Expected | The 6th try gets 429 TOO_MANY_ATTEMPTS with a wait of 15 minutes or less. |
| Latest result | Pass (283 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-06 Badly formed log-in requests are rejected

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST /auth/login with an invalid email, then with an empty password. |
| Expected | 400 for each. |
| Latest result | Pass (4 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-07 Without a valid session nobody is signed in

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Negative |
| Steps | GET /auth/me with no cookie, then with a made-up token. |
| Expected | { user: null } both times. |
| Latest result | Pass (4 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-08 Only a hash of the session token is stored

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Log in and look up the Session row. |
| Expected | refreshTokenHash equals the SHA-256 of the cookie value; the token itself is not stored; expiry is 30 days. |
| Latest result | Pass (207 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-09 An expired session no longer signs anyone in

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Move a session's expiry into the past; GET /auth/me. |
| Expected | { user: null } and the Session row is deleted. |
| Latest result | Pass (84 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LOG-10 Log-out ends the session on the server too

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/logout with the cookie; replay the old cookie on /auth/me. |
| Expected | 200 and the cookie is cleared; the replayed cookie returns { user: null }. |
| Latest result | Pass (66 ms) |
| Automated in | tests/scripts/tc.mjs |

## API-PWR: Forgot and reset password (API)

### API-PWR-01 An unknown email gets the usual reply and no email is sent

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/password/forgot with an unknown email; wait 5 s; read the inbox. |
| Expected | 202 {ok:true}; no email to that address. |
| Latest result | Pass (5748 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-02 A registered email gets a reset link that works for 30 minutes

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | POST /auth/password/forgot for the seeded account; read the inbox and the token row. |
| Expected | 202 with the same body as for unknown emails; email "Reset your Qademy password" with a /reset-password?token= link; expiry 30 minutes after the request; only the link's hash is stored. |
| Latest result | Pass (573 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-03 Asking again within 60 seconds sends no second email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Request a reset again straight away. |
| Expected | 202; still one reset email. |
| Latest result | Pass (3022 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-04 A valid link is confirmed with a masked email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Positive |
| Steps | POST /auth/password/reset/check with the token. |
| Expected | { valid: true, email: "le•••••…@qademy.test" } (first 2 letters only). |
| Latest result | Pass (12 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-05 A made-up or malformed link is not accepted

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Check a random 43-character token and a 5-character token. |
| Expected | { valid: false } and 400 respectively. |
| Latest result | Pass (10 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-06 A new password that breaks the rules is refused and the link still works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | POST /auth/password/reset with "password1"; check the token again. |
| Expected | 400 PASSWORD_RULES with failed = uppercase, special; the link is still valid. |
| Latest result | Pass (9 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-07 None of the last 3 passwords can be reused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Reset with each of the seeded account's 3 newest passwords. |
| Expected | 400 PASSWORD_REUSED with failed = history each time. |
| Latest result | Pass (422 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-08 An expired link is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Move the link's expiry into the past; check it and try a reset. |
| Expected | { valid: false } and 400 RESET_TOKEN_INVALID. |
| Latest result | Pass (40 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-09 Only the newest link works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Skip the 60 s wait and request a second link; check both. |
| Expected | The first is invalid, the second valid. |
| Latest result | Pass (362 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-10 Resetting saves the password, signs out everywhere and sends a confirmation

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, FR-NOT-001, NFR-003 |
| Level / type | API / Positive |
| Steps | Log in to get a session; reset with the account's oldest password (outside the last 3); call /auth/me with the old session; read the inbox. |
| Expected | 200 {ok:true}; the old session returns { user: null }; a "Your Qademy password was changed" email arrives. |
| Latest result | Pass (680 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-11 A reset link works only once

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Check the used link and try to reset with it again. |
| Expected | { valid: false } and 400 RESET_TOKEN_INVALID. |
| Latest result | Pass (15 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PWR-12 Only the new password logs in after a reset

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Positive |
| Steps | Log in with the previous password, then with the new one. |
| Expected | 401, then 200. |
| Latest result | Pass (155 ms) |
| Automated in | tests/scripts/tc.mjs |

## API-CAT: Course catalog and course pages (API)

### API-CAT-01 The category tree lists Programming languages with its four subcategories and their course counts

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | API / Positive |
| Steps | GET /catalog/categories. |
| Expected | Programming languages has Python, C, C++ and JavaScript, in that order; each count equals the published courses in it, and the parent count is their sum. |
| Latest result | Pass (265 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-02 Filtering by category or subcategory returns exactly the published courses in it

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses with no filter, with category=programming-languages, and with sub=<each subcategory>; compare with the database. |
| Expected | The unfiltered and category lists hold every published course; each subcategory list holds exactly that subcategory's published courses, in learning-path order. |
| Latest result | Pass (43 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-03 A course that is not published is neither listed nor shown

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001, FR-DSC-004 |
| Level / type | API / Security |
| Steps | Set one course to DRAFT in the database; GET the list, its subcategory and its course page; then publish it again. |
| Expected | It is missing from both lists, its page returns 404, and the category counts drop by one. |
| Latest result | Pass (58 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-04 Keyword search, a category-name search and the level filter narrow the list

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002, FR-DSC-003 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses?q=oop, ?q=C, ?q=essentials&level=BEGINNER, and ?q=zzzz-no-match. |
| Expected | oop finds Advanced OOP in Python; C finds the C courses only (not every title containing "c"); the level filter keeps beginner Essentials courses only; a search with no match returns an empty list. |
| Latest result | Pass (25 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-05 Invalid filter values are rejected

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-003 |
| Level / type | API / Negative |
| Steps | GET /catalog/courses with level=EXPERT, sort=price, category='; DROP TABLE' and q longer than 100 characters; then with an unknown parameter. |
| Expected | 400 for each bad value; an unknown parameter is ignored (200, same list as no filter). |
| Latest result | Pass (10 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-06 The course page carries every field FR-DSC-004 lists

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses/<slug> for every published course. |
| Expected | Title, subtitle, description, outcomes, requirements, instructor name and bio, rating, enrolment count, price, last-updated date and a syllabus of sections with lectures; section durations add up to their lectures. |
| Latest result | Pass (140 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-07 An unknown or malformed course address returns 404

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Negative |
| Steps | GET /catalog/courses/no-such-course, /catalog/courses/UPPER_case and /catalog/courses/..%2Fetc. |
| Expected | 404 with code COURSE_NOT_FOUND each time. |
| Latest result | Pass (7 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-CAT-08 Each imported syllabus matches its course package

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Positive |
| Steps | For each course with a contentPath, load the package under COURSES_DIR (its content files in a vm context) and compare with GET /catalog/courses/<slug>. Skipped when COURSES_DIR is not set. |
| Expected | Same title, the same modules in order, and the same pages (titles and order) in each module. |
| Latest result | Pass (267 ms) |
| Automated in | tests/scripts/tc.mjs |

## API-LRN: Enrolment, course player and progress (API)

### API-LRN-01 A guest sees which pages of a course are free previews

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005 |
| Level / type | API / Positive |
| Steps | GET /learning/courses/<slug>/state without a session, for a free and a paid course. |
| Expected | Not signed in, not enrolled, the free flag matches the price, 5 preview pages that are the first 5 lectures, and the first page to resume at. |
| Latest result | Pass (594 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-02 A guest gets the full content of preview pages only; the rest is locked

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005 |
| Level / type | API / Security |
| Steps | GET /learn-player/<slug>/content.js (through the web app) without a session, and run it. |
| Expected | Every page is listed; the 5 preview pages keep their content; every other page is a locked notice with no code, solution, hint or quiz, and is listed in QADEMY_SITE.locked. |
| Latest result | Pass (20 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-03 The player is served without the old gate, and raw content and other files are refused

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005, FR-LRN-006 |
| Level / type | API / Security |
| Steps | GET index.html, css/qademy.css, js/access-gate.js, content/module1.js, a path with .. and a file outside css/, img/ and js/, through /learn-player. |
| Expected | index.html loads content.js and qademy-site.js, not access-gate.js or content/*.js, and may only be framed by the site; the stylesheet is served; the rest return 404. |
| Latest result | Pass (51 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-04 A signed-in learner can enrol in a free course, once

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001 |
| Level / type | API / Positive |
| Steps | POST /learning/enrollments { slug } for a free course, twice. |
| Expected | 200 with enrolled: true; one Enrollment row; the course learner count goes up by exactly one. |
| Latest result | Pass (230 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-05 Enrolling needs a session, a known course and, for now, a free one

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001, FR-PAY-001 |
| Level / type | API / Negative |
| Steps | POST /learning/enrollments without a session; for an unknown slug; for a paid course; with a malformed slug. |
| Expected | 401 NOT_SIGNED_IN, 404 COURSE_NOT_FOUND, 402 PAYMENT_REQUIRED and 400; no enrolment is created. |
| Latest result | Pass (21 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-06 Opening pages records progress and where to resume

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004, FR-DSH-002 |
| Level / type | API / Positive |
| Steps | As an enrolled learner, POST /learn-player/<slug>/progress { pageId } for two lesson pages, then GET the state. |
| Expected | Each page is complete, the progress percentage equals completed pages over all pages, and the course resumes at the last page opened. |
| Latest result | Pass (50 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-07 A quiz page completes only with a passing score, and every score is kept

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007, FR-LRN-004 |
| Level / type | API / Positive |
| Steps | POST progress for a quiz page with no score, with a score below its pass mark, then with a passing score. |
| Expected | Not complete after the first two, complete after the passing score; two quiz attempts are stored with their scores. |
| Latest result | Pass (84 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-08 Progress cannot be recorded without enrolment, or for pages and scores that are not valid

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004 |
| Level / type | API / Security |
| Steps | POST progress without a session; for a course the learner is not enrolled in; for an unknown page; with a page id of another course; with scorePct 101. |
| Expected | 401, 403 NOT_ENROLLED, 404 PAGE_NOT_FOUND (twice) and 400; nothing is recorded. |
| Latest result | Pass (50 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-09 An enrolled learner gets every page, with their completed pages and resume point

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004, FR-LRN-006 |
| Level / type | API / Positive |
| Steps | GET content.js through /learn-player with the session of an enrolled learner who has completed pages. |
| Expected | No page is locked; QADEMY_SITE says enrolled and lists the completed pages and the page to resume at. |
| Latest result | Pass (25 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-10 Completing the last page completes the course

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004 |
| Level / type | API / Positive |
| Steps | Mark every page but one complete in the database, then POST progress for the last one. |
| Expected | progressPct is 100 and completedAt is set, on the reply and on the enrolment. |
| Latest result | Pass (86 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-11 My courses lists enrolments with progress and the page to continue from

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001, FR-DSH-002 |
| Level / type | API / Positive |
| Steps | GET /learning/my-courses as an enrolled learner, and without a session. |
| Expected | The course with its progress, pages completed out of total, and the last page opened; 401 without a session. |
| Latest result | Pass (15 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-LRN-12 The player is served in the Qademy brand

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-006 |
| Level / type | API / Positive |
| Steps | GET index.html, qademy-brand.css, the logo, favicon and watermark images and a brand font through /learn-player. |
| Expected | index.html loads the brand fonts and qademy-brand.css after the package stylesheet and says Qademy, not Qademy.tech; the stylesheet maps the brand palette (teal-600 for the main colour, gray-900 for the player chrome) onto the default theme; the logo and favicon are the brand files and the watermark is built from the brand logo; the font is served; other paths under _brand/ return 404. |
| Latest result | Pass (55 ms) |
| Automated in | tests/scripts/tc.mjs |

## API-PAY: Checkout, payments and purchases (API)

### API-PAY-01 Checkout needs a session and a paid, published course the learner does not have

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Negative |
| Steps | POST /payments/checkout without a session; for an unknown course; for a free course; with a malformed slug. |
| Expected | 401 NOT_SIGNED_IN, 404 COURSE_NOT_FOUND, 400 FREE_COURSE and 400; no order is created. |
| Latest result | Pass (1224 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PAY-02 Checkout creates one pending order at the course price, and reuses it while it is open

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-PAY-002 |
| Level / type | API / Positive |
| Steps | POST /payments/checkout { slug } for a paid course, twice. |
| Expected | The same order both times: PENDING, one item for the course at its catalog price, the total equal to that price; the learner is not enrolled yet. |
| Latest result | Pass (66 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PAY-03 A failed payment does not enrol the learner, and they can try again

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | API / Negative |
| Steps | Complete the test checkout with outcome failed, then check out again. |
| Expected | The order is FAILED with no receipt number; the learner is not enrolled; the next checkout is a new order. |
| Latest result | Pass (31 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PAY-04 A successful payment enrols the learner, numbers the receipt and emails it

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-PAY-002, FR-PAY-004 |
| Level / type | API / Positive |
| Steps | Complete the test checkout with outcome paid; get the course state and content.js; read the inbox. |
| Expected | The order is PAID with a receipt number like QAD-YYYYMMDD-XXXXXXXX; the learner is enrolled, the learner count went up by one, no page is locked, and a receipt email with the course, the amount and the receipt number arrives. |
| Latest result | Pass (394 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PAY-05 Confirming a paid order again changes nothing, and the course cannot be bought twice

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Negative |
| Steps | Complete the paid order again; check out the same course again. |
| Expected | Still PAID with the same receipt number; one enrolment, the learner count and the receipt emails unchanged; checkout returns 409 ALREADY_ENROLLED. |
| Latest result | Pass (1577 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PAY-06 Payments cannot be confirmed for someone else, without a valid signature, or by a forged webhook

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | API / Security |
| Steps | Another learner completes the first learner’s order; POST /payments/verify for a test-checkout order and with malformed values; POST the Razorpay webhook with no signature and with a wrong one. |
| Expected | 404 ORDER_NOT_FOUND; 400 PAYMENT_NOT_VERIFIED and 400; the webhook is refused (400, or 503 when no webhook secret is set); no order changes and nobody is enrolled. |
| Latest result | Pass (62 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PAY-07 The purchase history lists the learner’s own orders, newest first

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Positive |
| Steps | GET /payments/orders as the learner, as another learner and without a session. |
| Expected | The learner’s paid and failed orders with course, amount, status and receipt number, newest first; the other learner sees none of them; 401 without a session. |
| Latest result | Pass (19 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PAY-08 A paid course still cannot be joined through the free enrolment route

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Security |
| Steps | POST /learning/enrollments { slug } for a paid course as a learner who has not bought it. |
| Expected | 402 PAYMENT_REQUIRED, and no enrolment. |
| Latest result | Pass (11 ms) |
| Automated in | tests/scripts/tc.mjs |

### API-PAY-09 UPI apps, credit and debit cards and net banking are all accepted and recorded

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002, FR-PAY-004 |
| Level / type | API / Positive |
| Steps | In the test checkout, pay for three courses with UPI (Google Pay), a debit card and net banking (HDFC Bank); first try paying with no method, an unknown method, an unknown UPI app, a card with no type and an unknown bank. |
| Expected | The five bad payments are refused with 400 and leave the order pending; each good one is PAID, with its method and "UPI (Google Pay)", "Debit card" or "Net banking (HDFC Bank)" on the order and in the purchase history. |
| Latest result | Pass (196 ms) |
| Automated in | tests/scripts/tc.mjs |

## WEB: Web pages (server-rendered)

### WEB-01 The home page is rendered on the server with its main sections

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007, NFR-011 |
| Level / type | Web / Positive |
| Steps | GET / and read the HTML. |
| Expected | 200; the hero heading, "Trending courses" and "Popular skills" sections are in the HTML. |
| Latest result | Pass (678 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-02 The header offers Log in and Sign up to visitors, and an account menu once signed in

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Web / Positive |
| Steps | GET / without a cookie, then with a session cookie. |
| Expected | Visitors see links to /login and /signup; a signed-in person sees their initials and name, and no Log in link. |
| Latest result | Pass (230 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-03 The sign-up, log-in and forgot-password pages render their forms

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004, NFR-011 |
| Level / type | Web / Positive |
| Steps | GET /signup, /login and /forgot-password. |
| Expected | 200 each, with the page heading and an email field. |
| Latest result | Pass (111 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-04 The reset page does not leak the link to other sites

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | Web / Security |
| Steps | GET /reset-password?token=… and read the head. |
| Expected | 200 with <meta name="referrer" content="no-referrer">. |
| Latest result | Pass (35 ms) |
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
| Latest result | Pass (92 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-07 Signed-in people skip the log-in and sign-up pages

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Web / Positive |
| Steps | GET /login and /signup with a session cookie. |
| Expected | Each redirects to /my-learning. |
| Latest result | Pass (120 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-08 Pages declare their language and title, and form fields have labels

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Web / Positive |
| Steps | GET /, /login, /signup and /forgot-password; check <html lang>, <title>, and that each visible input has a name for screen readers (a <label for>, a wrapping <label>, aria-label or aria-labelledby). |
| Expected | lang="en", a non-empty title, and a name for every visible input. |
| Latest result | Pass (241 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-09 The catalog page lists every published course and its subcategory filter narrows the list

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | Web / Positive |
| Steps | GET /courses and /courses?category=programming-languages&sub=c. |
| Expected | /courses links to every published course and shows the course count; the C page is titled "C courses" and links only to C courses. |
| Latest result | Pass (249 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-10 A course page shows the FR-DSC-004 content and no made-up ratings

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | Web / Positive |
| Steps | GET /courses/<slug> for a course with no ratings. |
| Expected | The title (also in <title>), subtitle, What you’ll learn, every module in Course content, Requirements, Instructor, the price, "Last updated", and "No ratings yet" instead of stars. |
| Latest result | Pass (199 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-11 An unknown course address shows the not-found page

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | Web / Negative |
| Steps | GET /courses/no-such-course. |
| Expected | 404. |
| Latest result | Pass (75 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-12 A search from the header shows its results, or a clear empty state

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002 |
| Level / type | Web / Positive |
| Steps | GET /courses?q=testing and /courses?q=zzzz-no-match. |
| Expected | The first is headed with the search and links to both Python for Testing courses; the second says no courses match and links back to all courses. |
| Latest result | Pass (143 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-13 A course page offers the right action to guests, and links its preview pages

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005 |
| Level / type | Web / Positive |
| Steps | GET a free and a paid course page without a session. |
| Expected | Free: "Log in to enrol for free" with ?next back to the course; paid: "Log in to buy for ₹…" with ?next back to the course; both: "Preview the course" and Preview links to /learn/<slug>?page=<id> for the 5 preview pages. |
| Latest result | Pass (513 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-14 An enrolled learner sees Continue on the course page and the course in My learning

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001, FR-DSH-002 |
| Level / type | Web / Positive |
| Steps | Enrol a test account, open a page, then GET the course page and /my-learning with its session. |
| Expected | The course page shows the progress and "Continue learning"; My learning lists the course with its progress and a Continue link to /learn/<slug>?page=<last page>. |
| Latest result | Pass (300 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-15 The learn page frames the course player and opens the page asked for

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-006 |
| Level / type | Web / Positive |
| Steps | GET /learn/<slug>, /learn/<slug>?page=<id>, /learn/<slug>?page=<bad id> and /learn/no-such-course. |
| Expected | A frame with src /learn-player/<slug>/index.html (with #<id> when a valid page is asked for, none for a bad one) under a bar with the course title; 404 for the unknown course. |
| Latest result | Pass (190 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-16 Log-in and sign-up keep a same-site ?next= and ignore other sites

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Web / Security |
| Steps | GET /login?next=/courses/c-essentials-1, /signup?next=/courses/c-essentials-1 and /login?next=//evil.example. |
| Expected | The link to the other page carries the same next; a next that leads to another site is dropped. |
| Latest result | Pass (112 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-17 A paid course page offers Buy to learners and Log in to buy to guests

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | Web / Positive |
| Steps | GET a paid course page without a session and as a signed-in learner. |
| Expected | Guest: "Log in to buy for ₹750" linking to log-in with ?next back to the course; learner: an enabled "Buy for ₹750" button; both say how payment works. |
| Latest result | Pass (886 ms) |
| Automated in | tests/scripts/tc.mjs |

### WEB-18 Purchases lists a bought course with its receipt number, and needs a session

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | Web / Positive |
| Steps | GET /purchases as the learner who bought a course, and without a session. |
| Expected | The course, ₹750, how it was paid (UPI (PhonePe)), its receipt number and Paid; without a session, a redirect to /login?next=/purchases. |
| Latest result | Pass (123 ms) |
| Automated in | tests/scripts/tc.mjs |
