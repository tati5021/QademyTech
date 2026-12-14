# Qademy test cases

The test bed in `tests/`: every test case, the FRD requirements it verifies, its steps, expected result and latest result. Generated from `tests/test-cases.mjs` on 2026-12-14 16:03:38 UTC; edit the catalog, not this file.

## UT-PWD: Password policy (unit)

### UT-PWD-01 Passwords of 8 and 12 characters that meet every rule pass

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Positive |
| Steps | Run failedPasswordRules on valid 8- and 12-character passwords. |
| Expected | No rules fail. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/password-policy.test.mjs |

### UT-PWD-02 Passwords shorter than 8 or longer than 12 characters fail the length rule

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check 7- and 13-character passwords that meet the other rules. |
| Expected | Only "length" fails. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/password-policy.test.mjs |

### UT-PWD-03 A password needs a lowercase and an uppercase letter

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check an all-uppercase and an all-lowercase password. |
| Expected | "lowercase" fails for the first, "uppercase" for the second. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/password-policy.test.mjs |

### UT-PWD-04 A password needs one of the special characters ! @ # &

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check a password with letters and digits only. |
| Expected | Only "special" fails. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/password-policy.test.mjs |

### UT-PWD-05 Other symbols and spaces are refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check passwords that contain $, %, a space or a non-ASCII letter alongside an allowed special character. |
| Expected | "allowed" fails for each. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/password-policy.test.mjs |

### UT-PWD-06 An empty password fails every rule the browser can check

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Negative |
| Steps | Check the empty string. |
| Expected | length, lowercase, uppercase, special and allowed all fail. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/password-policy.test.mjs |

### UT-PWD-07 The rule list matches the agreed policy

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Unit / Positive |
| Steps | Read passwordRules and the policy constants. |
| Expected | Six rules in order (length, lowercase, uppercase, special, allowed, history); 8 to 12 characters; specials are ! @ # &; history depth 3 and checked only by the server. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/password-policy.test.mjs |

## UT-HSH: Password hashing (unit)

### UT-HSH-01 Stored hashes use scrypt with parameters and salt recorded

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Hash a password and split the stored string. |
| Expected | Format scrypt$16384$8$1$<salt>$<hash>, with a 16-byte salt and 64-byte hash. |
| Latest result | Pass (50 ms) |
| Automated in | tests/unit/password-hash.test.mjs |

### UT-HSH-02 The same password hashes differently each time

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Hash the same password twice. |
| Expected | The two stored values differ (random salt) and both verify. |
| Latest result | Pass (148 ms) |
| Automated in | tests/unit/password-hash.test.mjs |

### UT-HSH-03 Only the exact password verifies

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | Unit / Negative |
| Steps | Verify the right password, a different one and the same one in a different case. |
| Expected | True for the right password only. |
| Latest result | Pass (227 ms) |
| Automated in | tests/unit/password-hash.test.mjs |

### UT-HSH-04 Damaged or unknown stored values never verify

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Verify against an empty string, a bcrypt-style value and a hash with a changed character. |
| Expected | False each time, without throwing. |
| Latest result | Pass (87 ms) |
| Automated in | tests/unit/password-hash.test.mjs |

## UT-USR: Shared account helpers (unit)

### UT-USR-01 Account menu initials come from the name, or the email when there is no name

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Unit / Positive |
| Steps | Run initialsOf on two-word, three-word, one-word and empty names. |
| Expected | AL, AL (first and last), A, the email's first letter, then "?" when both are empty. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/account-helpers.test.mjs |

### UT-USR-02 Session and code settings shared by the web app and API

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003 |
| Level / type | Unit / Positive |
| Steps | Read SESSION_COOKIE, SIGNUP_CODE_LENGTH and the auth error codes (including ACCOUNT_SUSPENDED). |
| Expected | Cookie qademy_session; 6-digit codes; error codes as documented in the Developer Manual. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/account-helpers.test.mjs |

## UT-PAY: Payment signatures and checkout choice (unit)

### UT-PAY-01 Razorpay payment and webhook signatures are checked exactly

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | Unit / Security |
| Steps | Sign an order and payment id, and a webhook body, with HMAC-SHA256 as Razorpay does; check them, then change one character of the id, body, signature or secret. |
| Expected | The correct signatures are accepted (in either letter case); every changed one, and a signature that is not hex or has the wrong length, is refused. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/payments.test.mjs |

### UT-PAY-02 The checkout is Razorpay with keys, the test checkout without, and never the test checkout in production

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | Unit / Security |
| Steps | Work out the checkout for combinations of NODE_ENV, PAYMENTS_GATEWAY and the Razorpay keys. |
| Expected | Keys set: Razorpay; no keys in development: sandbox; no keys in production: off; sandbox asked for in production: off; razorpay asked for without keys: off; off: off. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/payments.test.mjs |

### UT-PAY-03 How a payment was made is described for receipts, without card numbers or UPI ids

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002, FR-PAY-004 |
| Level / type | Unit / Positive |
| Steps | Describe Razorpay payments made by UPI, card (credit, debit, EMI, missing or odd details), net banking (known and unknown banks), wallet, another method and none. |
| Expected | UPI; "Visa credit card ending 1111" style for cards (only the last 4 digits, only when they are 4 digits); "Net banking (HDFC Bank)", or the bank code when the bank is not known; "Paytm wallet"; nothing when there is no method. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/payments.test.mjs |

## UT-LES: Lesson Markdown (unit)

### UT-LES-01 Lesson text is shown safely: raw HTML is escaped and only safe links are kept

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004, NFR-004 |
| Level / type | Unit / Security |
| Steps | Render lesson Markdown with a <script> tag, a javascript: link and an https link; a tip box, an output block and ++underline++. |
| Expected | The script is shown as text, the javascript: link is dropped, the https link opens in a new tab; the tip box, output block and underline become the player's HTML. |
| Latest result | Pass (38 ms) |
| Automated in | tests/unit/lesson-markdown.test.mjs |

### UT-LES-02 Lesson text supports superscript (x^2^) and subscript (H~2~O)

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Unit / Positive |
| Steps | Render x^2^, H~2~O, a superscript with spaces, subscript inside bold, ~~strikethrough~~, a lone ^ or ~, and ^ inside code. |
| Expected | <sup> and <sub> where marked; ~~text~~ stays strikethrough; lone marks, marks next to a space and code are unchanged. |
| Latest result | Pass (4 ms) |
| Automated in | tests/unit/lesson-markdown.test.mjs |

### UT-LES-03 Lesson HTML shows C++ such as vector<int> as text and keeps real tags

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009, NFR-004 |
| Level / type | Unit / Security |
| Steps | Escape stray brackets in vector<int>, Grid<char, 3>, a <script> tag, an <iframe>, and in real tags such as <p>, <code>, <svg>, <path/> and a comment. |
| Expected | Unknown tags and anything not allowed become text (&lt;); allowed tags, self-closing SVG tags and comments are unchanged. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/lesson-markdown.test.mjs |

## UT-BLD: Course builder rules (unit)

### UT-BLD-01 A course title becomes a clean web address

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005 |
| Level / type | Unit / Positive |
| Steps | slugify titles with symbols, "C++", accents, extra spaces and dashes, nothing usable, and 200 characters; check good and bad addresses against SLUG. |
| Expected | Lowercase words joined by single dashes ("C++" becomes "cpp", accents are dropped); at most 80 characters and never ending in a dash; capitals, double dashes, spaces and underscores are not valid addresses. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-02 A new course starts with one module, one lesson and one reading page, each with its own id

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002 |
| Level / type | Unit / Positive |
| Steps | Call emptyContent twice; check the shape and ids; pass the result through parseDraftContent. |
| Expected | One module with one lesson and one text page; every id is 6 to 24 lowercase letters or digits and none repeats; the save checks accept it unchanged. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-03 Saving keeps reading, code, lab and quiz pages and drops anything the builder does not use

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-004, FR-INS-007, NFR-004 |
| Level / type | Unit / Positive |
| Steps | parseDraftContent on a curriculum with one page of each kind, a locked module, a YouTube link with spaces, solutions on text and code pages, an unknown quiz kind, repeated answers and extra fields. |
| Expected | Each kind keeps only its own fields (a solution only on labs); only locked: true is kept; the video link is trimmed; YouTube, youtu.be and Vimeo links are accepted; a quiz is "Quiz" unless it says "Test"; answers are de-duplicated and sorted; extra fields are dropped. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-04 Malformed curricula are refused with a message naming the problem

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-004, FR-INS-007, NFR-004 |
| Level / type | Unit / Negative |
| Steps | parseDraftContent on: no object, modules not a list, a bad id, a missing title, an id used twice, an unknown page kind, a video that is neither YouTube, Vimeo nor an https video file (a .mov, or an .mp4 over plain http), a file name with "../", a time limit of 241 or -1 (0, no limit, is kept), a pass mark of 101, an answer that is not a choice, and a title that is not text. |
| Expected | Each is refused with a message that says which item is wrong and why. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-05 A course cannot grow past the limits on modules, lessons, pages, text, code and choices

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-007 |
| Level / type | Unit / Negative |
| Steps | parseDraftContent on 61 modules, 61 lessons in a module, 61 pages in a lesson, 1508 pages in all, 100,001 characters of text, a 121-character title, 50,001 characters of code and 9 quiz choices; then on exactly 60 pages. |
| Expected | Every case over a limit is refused with the limit in the message; exactly 60 pages in a lesson is accepted. |
| Latest result | Pass (3 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-06 A course with missing details lists everything still to do before it can be submitted

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, FR-INS-006, FR-INS-021 |
| Level / type | Unit / Negative |
| Steps | draftProblems on a finished course; then on one with a blank title, a bad address, no subtitle, a 10-character description, only a blank outcome and no pages; then a finished course with one outcome; then courses of one lesson page and of one quiz page. |
| Expected | Nothing for the finished course; exactly six problems for the other: title, web address, subtitle, 50-character description, at least one outcome, at least one page; nothing for the course with one outcome; one page of any kind (a lesson or a quiz) is enough, and a finished one-page course can be submitted. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-07 Unfinished pages and quizzes are named, and problems in a locked module say to unlock it

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-004, FR-INS-006, FR-INS-007 |
| Level / type | Unit / Negative |
| Steps | draftProblems on: an empty reading page, a video-only page, a code page without code, a lab without a solution, a quiz with no questions and one with an empty question, an empty choice and no answer; a course with code pages and no code language; problems inside a locked module. |
| Expected | Each problem names the module, lesson and page; a video-only page is not empty; both code pages are flagged when there is no code language; every problem in the locked module ends with "unlock it first". |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-08 Instructors build courses; admins, super admins and content moderators review them, finance and support do not

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-011, FR-INS-006 |
| Level / type | Unit / Security |
| Steps | canTeach and canReview for learners, instructors and admins with no admin role, SUPER_ADMIN, CONTENT_MODERATOR, FINANCE and SUPPORT. |
| Expected | Only the instructor role can teach; only the admin role with no admin role, SUPER_ADMIN or CONTENT_MODERATOR can review. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-09 Quiz questions can be multiple choice, a blank filled by picking a choice, or a blank filled by typing the answer

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007, FR-INS-007 |
| Level / type | Unit / Positive |
| Steps | parseDraftContent on a typed blank (with choices left in), a picked blank and an unknown kind; questionType on an imported gap question and a plain one; draftProblems on blanks without ___, without an accepted answer, with two right choices, and on finished questions of each kind. |
| Expected | The typed blank keeps its accepted answers and letter case setting and loses its choices; an unknown kind is refused; an imported gap question is a picked blank; each unfinished blank names what is missing; finished questions of every kind (including multiple choice with two right answers) have no problems. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-10 Explanations hold up to 10,000 characters, and questions can show code in any language

| Field | Value |
| --- | --- |
| Requirements | FR-INS-007, FR-LRN-007 |
| Level / type | Unit / Boundary |
| Steps | parseDraftContent a question whose explanation has 10,000 and 10,001 characters; save a question with a Rust code block; render code blocks marked rust, go, kotlin, csharp, scala, c++, f# and my-lang; save a typed blank inside a Go code block. |
| Expected | 10,000 characters are kept and 10,001 are refused; the question is saved as written; each block keeps its language as language-<name> and shows the code as text (escaped); the blank stays ___ in the code and the question is a typed blank. |
| Latest result | Pass (34 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

## UT-CRT: Certificate codes and PDFs (unit)

### UT-CRT-01 Certificate codes are unique and unambiguous, and any name can go on a certificate PDF

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-001, FR-CRT-002 |
| Level / type | Unit / Positive |
| Steps | Make 2,000 certificate codes; clean names with typographic marks, accents and another script for the PDF. |
| Expected | No repeats, every code like 7K3M-9P2X-WT4R without I, L, O or U; quotes and dashes become plain, accents stay, other scripts become ? instead of breaking the PDF. |
| Latest result | Pass (989 ms) |
| Automated in | tests/unit/certificates.test.mjs |

## UT-INV: GST and invoice PDFs (unit)

### UT-INV-01 GST is taken out of GST-inclusive prices exactly, by financial year, with valid numbers and amounts in words

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004 |
| Level / type | Unit / Positive |
| Steps | Split ₹499 and every 37th amount up to ₹3,000 at 18%, and ₹499 at 0%; find the financial year either side of midnight on 1 April (India time); make invoice numbers; check GSTINs; write amounts in words. |
| Expected | ₹499 is 422.88 taxable + 38.06 CGST + 38.06 SGST; the parts always add up to the price, CGST and SGST differ by at most a paisa and GST is 18% of the taxable value; the year turns at midnight India time; numbers are at most 16 characters; malformed GSTINs are refused; words use lakh and crore. |
| Latest result | Pass (28 ms) |
| Automated in | tests/unit/invoices.test.mjs |

### UT-INV-02 With a GSTIN a paid order gets a numbered tax invoice PDF; without one, a receipt with no GST

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004, FR-DSH-003 |
| Level / type | Unit / Positive |
| Steps | Issue the invoice of a two-course ₹998 order with seller name, address, state and GSTIN set; issue another; draw the PDF with the Razorpay payment details; issue it again with a malformed GSTIN and draw it with a name in another script and a partly refunded test-checkout payment with no recorded detail and a long payment ID. |
| Expected | Tax invoice QA/26-27/00041 then 00042; state code 29 from the GSTIN and Karnataka as the place of supply; 845.76 taxable + 76.12 + 76.12; the PDF shows the title, number, GSTIN, buyer, CGST 9%, totals, amount in words, wrapping long titles, a PAID badge, qademy.tech repeated across the page as a watermark, a footer, and Payment details: status, paid on (India time), amount, method, payment ID, gateway order ID and Razorpay. Without a valid GSTIN: a receipt with no GST lines and no number taken; any name is drawn; the payment shows as partly refunded, by net banking, through the test checkout (no real payment), with the whole payment ID. |
| Latest result | Pass (266 ms) |
| Automated in | tests/unit/invoices.test.mjs |

### UT-INV-03 The GST rate and SAC come from the settings, numbers run per financial year, and an issued invoice never changes

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004 |
| Level / type | Unit / Positive |
| Steps | Issue a ₹499 invoice with GST_RATE_PCT=5 and INVOICE_SAC=998431; read the settings with the rate missing, blank, not a number, negative or above 28, with 0, with a blank SAC, and with a lower-case GSTIN with spaces and no legal name; issue invoices paid either side of midnight on 1 April (India time) and one paid earlier after them; draw an issued invoice before and after changing the seller settings. |
| Expected | 5%: 475.24 taxable + 11.88 + 11.88 under SAC 998431, shown as CGST 2.5% and SGST 2.5%; any unusable rate means 18% and an explicit 0 is kept; a blank SAC means 999293; the GSTIN is cleaned up and the seller is called Qademy. Numbers go QA/26-27/00001, 00002, then QA/27-28/00001, 00002, and the earlier-paid one takes QA/26-27/00003, dated when paid. The PDF of the issued invoice is identical after the settings change and still shows the old seller and 9%. |
| Latest result | Pass (32 ms) |
| Automated in | tests/unit/invoices.test.mjs |

### UT-INV-04 The invoice PDF is the same file every time, one A4 page, with a faint qademy.tech watermark at 35 degrees all over it

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004, FR-DSH-003 |
| Level / type | Unit / Positive |
| Steps | Draw the same tax invoice with its payment details twice; read the PDF's pages, size, title and dates, its transparency settings and where each qademy.tech is drawn; draw the receipt for the same order. |
| Expected | The two files are byte for byte the same and under 50 KB; one A4 portrait page titled "Tax invoice QA/26-27/00001", created and modified at the payment time; a 7.5% opacity setting; 40 to 100 copies of qademy.tech turned 35 degrees, at least 5 in each quarter of the page, all drawn after the footer so no box hides them, besides the level one in the header or footer; the receipt has as many copies. |
| Latest result | Pass (57 ms) |
| Automated in | tests/unit/invoices.test.mjs |

## UT-VID: Video addresses, captions and the player markup (unit)

### UT-VID-01 Only https video files, HLS streams and WebVTT captions are accepted, and they are drawn as Qademy player markup

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-001, FR-INS-004, NFR-003 |
| Level / type | Unit / Positive |
| Steps | Check addresses of .m3u8, .mp4, .webm and .vtt files over https and from a local server, and plain http, other extensions, javascript:, credentials and quotes; render pages with a stream and captions, a file, a YouTube link, half-filled captions and a title with quotes. |
| Expected | https files and streams (and localhost outside production) are accepted with their kind; the rest are refused; a stream renders as figure.qv with a <video>, its source type and a subtitles track per complete captions file, asking for CORS; a plain file does not ask for CORS; YouTube stays an embed; half-filled captions are left out; everything is escaped. |
| Latest result | Pass (67 ms) |
| Automated in | tests/unit/video.test.mjs |

### UT-VID-02 Captions save as typed but must be complete, unique and on a hosted video before the course can be submitted

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-001, FR-INS-004, FR-INS-006 |
| Level / type | Unit / Negative |
| Steps | Parse drafts with a video and captions (complete, half-filled, six files, not a list, a bad video address); run the submit checks with half-filled captions, a bad or upper-case language code, a repeated language, captions on a YouTube page and complete captions. |
| Expected | Half-filled captions are kept when saving; more than five files, captions that are not a list and a bad video address are refused; the submit checks name each problem (.vtt address, language code, repeated language, no hosted video) and pass complete captions. |
| Latest result | Pass (3 ms) |
| Automated in | tests/unit/video.test.mjs |

## UT-ADM: Who manages accounts, and the reason rule (unit)

### UT-ADM-01 Super admins and support admins manage accounts; only super admins act on staff; moderators and finance admins do neither

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011 |
| Level / type | Unit / Positive |
| Steps | canManageUsers, isSuperAdmin, isStaff and canReview for a learner, an instructor, a business admin, a plain admin, a super admin, a support admin, a content moderator, a finance admin, and an admin role without the ADMIN role. |
| Expected | Plain admins, super admins and support admins manage accounts; only plain admins and super admins are super admins; everyone with the ADMIN role or an admin role is staff; reviewing courses is unchanged; an admin role without the ADMIN role grants nothing. |
| Latest result | Pass (30 ms) |
| Automated in | tests/unit/admin-users.test.mjs |

### UT-ADM-02 A suspend or delete reason has 10 to 1000 characters, not counting the spaces around it

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001 |
| Level / type | Unit / Negative |
| Steps | reasonProblem on: nothing, a number, blank text, 9 characters, 10 characters padded with spaces, 1000 and 1001 characters. Also the list filters, limits and error codes. |
| Expected | Under 10 characters, or not text, asks for at least 10; 10 to 1000 pass; 1001 asks to keep it to 1000. The filters are current, active, suspended and deleted, and any, learner, instructor and staff; 25 accounts a page. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/admin-users.test.mjs |

### UT-ADM-03 Account edits are checked field by field; bulk actions and the audit log have their limits and labels

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011, FR-ADM-012 |
| Level / type | Unit / Negative |
| Steps | accountEditProblems on nothing, a full valid edit, a blank or 121-character name, five bad emails, a deleted-account address, an unknown admin role, a 1001-character note and several problems at once; the bulk and audit constants; canViewAudit for each role; the label of every audit action. |
| Expected | Only fields given are checked, each problem has its own message and all are listed; 100 accounts per bulk action, 50 audit entries a page, 5000 per CSV; only super admins and plain admins see the audit log; every action the API writes has a label, and an unknown one shows its code. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/admin-users.test.mjs |

## UT-TCH: Instructor Terms and payout details rules (unit)

### UT-TCH-01 Good payout details are tidied and shown masked; the current Instructor Terms must be accepted first

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001 |
| Level / type | Unit / Positive |
| Steps | payoutProblems on a bank account typed with spaces, dashes and a lower-case IFSC, and on a UPI ID with capitals and spaces; payoutLabel on both; applicationProblems with the terms accepted, not accepted, and accepted in an old version; the terms version in the seed. |
| Expected | The account number keeps only its digits, the IFSC is upper-cased and the UPI ID lower-cased; the labels read "Bank account ••••9012 (HDFC0001234)" and "UPI ID as•••@okhdfcbank", never the whole number; the terms not accepted, or an old version, are refused with a reason; the seeded test instructor accepted the current version. |
| Latest result | Pass (26 ms) |
| Automated in | tests/unit/instructor.test.mjs |

### UT-TCH-02 Payout details are refused with every problem listed: method, name, account number, IFSC and UPI ID

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001 |
| Level / type | Unit / Negative |
| Steps | payoutProblems with no method, an unknown method, an empty bank form, a 1-character and a 121-character name, account numbers of 8 and 19 digits or with letters, two numbers that differ, five malformed IFSCs and seven malformed UPI IDs; then account numbers of 9 and 18 digits. |
| Expected | Each is refused with a sentence saying what to fix (an empty bank form lists all three problems); 9 and 18 digits pass. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/instructor.test.mjs |

## API-SUP: Sign-up and email verification (API)

### API-SUP-01 A new email gets a 6-digit code by email through the job queue

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003, FR-NOT-001, NFR-009 |
| Level / type | API / Positive |
| Steps | POST /auth/signup/code with a new email; read the Mailpit inbox. |
| Expected | 202 {ok:true}; within 15 s an email "<code> is your Qademy verification code" arrives, with the same 6-digit code in its text and a 10-minute expiry. |
| Latest result | Pass (721 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-02 A registered email gets the same reply and an "account exists" email, not a code

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/signup/code with the seeded account's email; read the inbox. |
| Expected | Same 202 body as for a new email; the email offers log-in and password reset and holds no code. |
| Latest result | Pass (372 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-03 Asking for another code within 60 seconds is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Negative |
| Steps | Request a code twice in a row for the same email. |
| Expected | Second reply 429 TOO_MANY_ATTEMPTS with retryAfterSeconds between 1 and 60. |
| Latest result | Pass (39 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-04 No more than 5 codes an hour for one email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Request 5 codes (moving each one back past the 60 s wait in the database), then a 6th. |
| Expected | The 6th is refused with 429 and a one-hour wait. |
| Latest result | Pass (104 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-05 Badly formed email or code is rejected

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST signup/code with "not-an-email"; POST signup/verify with codes "12345" and "abcdef". |
| Expected | 400 for each. |
| Latest result | Pass (11 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-06 A wrong code says how many tries are left

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Request a code, then verify a different 6-digit code. |
| Expected | 400 SIGNUP_CODE_INVALID, "4 tries left". |
| Latest result | Pass (360 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-07 After 5 wrong codes even the right code is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Enter 5 wrong codes, then the right one. |
| Expected | The 5th wrong try and the right code get 400 SIGNUP_CODE_EXPIRED. |
| Latest result | Pass (426 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-08 A code stops working after 10 minutes

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Request a code and move its expiry into the past in the database; verify it. |
| Expected | 400 SIGNUP_CODE_EXPIRED; the stored expiry was 10 minutes after the request. |
| Latest result | Pass (386 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-09 Only the newest code works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Security |
| Steps | Request code A, skip the 60 s wait, request code B; verify A, then B. |
| Expected | A is refused (SIGNUP_CODE_INVALID); B returns a proof. |
| Latest result | Pass (759 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-10 The right code returns a one-time proof

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Positive |
| Steps | Verify the emailed code. |
| Expected | 200 with a proof token of at least 40 characters; only its SHA-256 is stored. |
| Latest result | Pass (368 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-11 A password that breaks the rules is refused, with every failed rule listed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST /auth/signup with a valid proof and the password "short". |
| Expected | 400 PASSWORD_RULES with failed = length, uppercase, special; no account created. |
| Latest result | Pass (393 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-12 The account is not created unless the Terms are accepted

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-005 |
| Level / type | API / Negative |
| Steps | POST /auth/signup with termsAccepted false. |
| Expected | 400; no account created. |
| Latest result | Pass (387 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-13 An unknown proof cannot create an account

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/signup with a made-up proof. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED. |
| Latest result | Pass (6 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-14 A proof expires 60 minutes after the code was confirmed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Confirm a code, move the confirmation time back 61 minutes in the database, then create the account. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED. |
| Latest result | Pass (387 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-15 Creating the account signs the person in and stores what they agreed to

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003, NFR-003, NFR-005 |
| Level / type | API / Positive |
| Steps | POST /auth/signup with a valid proof and details; GET /auth/me with the returned cookie; read the User row. |
| Expected | 201 with name, email and initials; qademy_session cookie is HttpOnly, SameSite=Lax, 30 days; /auth/me returns the user; the row has the verified date, Terms date, country, marketing choice, an scrypt hash and one history entry. |
| Latest result | Pass (510 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-17 A new account gets one welcome email

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-001, FR-ACC-001 |
| Level / type | API / Positive |
| Steps | Read the inbox of the account created in API-SUP-15; ask for a sign-up code for the same address again. |
| Expected | One "Welcome to Qademy" email, greeting the person by first name, with links to the courses and to My learning; asking again for that address sends the "already have an account" email and no second welcome. |
| Latest result | Pass (711 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-16 A proof works only once

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Repeat the account creation with the proof already used. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED; still one account. |
| Latest result | Pass (13 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

## API-LOG: Log-in, sessions and log-out (API)

### API-LOG-01 Log-in with the right details starts a session

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Positive |
| Steps | POST /auth/login with the seeded account; GET /auth/me with the cookie. |
| Expected | 200 with the user and a qademy_session cookie (HttpOnly, SameSite=Lax); /auth/me returns the same user. |
| Latest result | Pass (4171 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-02 The email is matched without regard to case

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Positive |
| Steps | Log in with the seeded email in capitals. (Spaces around the email: see finding F-07.) |
| Expected | 200 with the email of the account in lower case. |
| Latest result | Pass (70 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-03 A wrong password and an unknown email get the same reply

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | Log in with a wrong password for a real account, then with an unknown email. |
| Expected | Both 401 with the same body: INVALID_CREDENTIALS, "The email or password is incorrect." |
| Latest result | Pass (219 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-04 Unknown emails take about as long as wrong passwords

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Time 3 log-ins of each kind and compare the medians. |
| Expected | The medians are within a factor of 3 of each other (both run a password hash). |
| Latest result | Pass (493 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-05 Log-in is locked after 5 failures for an email

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Fail 5 log-ins for one email, then try again. |
| Expected | The 6th try gets 429 TOO_MANY_ATTEMPTS with a wait of 15 minutes or less. |
| Latest result | Pass (312 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-06 Badly formed log-in requests are rejected

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST /auth/login with an invalid email, then with an empty password. |
| Expected | 400 for each. |
| Latest result | Pass (5 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-07 Without a valid session nobody is signed in

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Negative |
| Steps | GET /auth/me with no cookie, then with a made-up token. |
| Expected | { user: null } both times. |
| Latest result | Pass (4 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-08 Only a hash of the session token is stored

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Log in and look up the Session row. |
| Expected | refreshTokenHash equals the SHA-256 of the cookie value; the token itself is not stored; expiry is 30 days. |
| Latest result | Pass (219 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-09 An expired session no longer signs anyone in

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Move a session's expiry into the past; GET /auth/me. |
| Expected | { user: null } and the Session row is deleted. |
| Latest result | Pass (96 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-10 Log-out ends the session on the server too

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/logout with the cookie; replay the old cookie on /auth/me. |
| Expected | 200 and the cookie is cleared; the replayed cookie returns { user: null }. |
| Latest result | Pass (68 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

## API-PWR: Forgot and reset password (API)

### API-PWR-01 An unknown email gets the usual reply and no email is sent

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/password/forgot with an unknown email; wait 5 s; read the inbox. |
| Expected | 202 {ok:true}; no email to that address. |
| Latest result | Pass (8597 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-02 A registered email gets a reset link that works for 30 minutes

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | POST /auth/password/forgot for the seeded account; read the inbox and the token row. |
| Expected | 202 with the same body as for unknown emails; email "Reset your Qademy password" with a /reset-password?token= link; expiry 30 minutes after the request; only the link's hash is stored. |
| Latest result | Pass (595 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-03 Asking again within 60 seconds sends no second email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Request a reset again straight away. |
| Expected | 202; still one reset email. |
| Latest result | Pass (3023 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-04 A valid link is confirmed with a masked email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Positive |
| Steps | POST /auth/password/reset/check with the token. |
| Expected | { valid: true, email: "le•••••…@qademy.test" } (first 2 letters only). |
| Latest result | Pass (15 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-05 A made-up or malformed link is not accepted

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Check a random 43-character token and a 5-character token. |
| Expected | { valid: false } and 400 respectively. |
| Latest result | Pass (14 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-06 A new password that breaks the rules is refused and the link still works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | POST /auth/password/reset with "password1"; check the token again. |
| Expected | 400 PASSWORD_RULES with failed = uppercase, special; the link is still valid. |
| Latest result | Pass (11 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-07 None of the last 3 passwords can be reused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Reset with each of the seeded account's 3 newest passwords. |
| Expected | 400 PASSWORD_REUSED with failed = history each time. |
| Latest result | Pass (408 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-08 An expired link is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Move the link's expiry into the past; check it and try a reset. |
| Expected | { valid: false } and 400 RESET_TOKEN_INVALID. |
| Latest result | Pass (40 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-09 Only the newest link works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Skip the 60 s wait and request a second link; check both. |
| Expected | The first is invalid, the second valid. |
| Latest result | Pass (372 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-10 Resetting saves the password, signs out everywhere and sends a confirmation

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, FR-NOT-001, NFR-003 |
| Level / type | API / Positive |
| Steps | Log in to get a session; reset with the account's oldest password (outside the last 3); call /auth/me with the old session; read the inbox. |
| Expected | 200 {ok:true}; the old session returns { user: null }; a "Your Qademy password was changed" email arrives. |
| Latest result | Pass (724 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-11 A reset link works only once

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Check the used link and try to reset with it again. |
| Expected | { valid: false } and 400 RESET_TOKEN_INVALID. |
| Latest result | Pass (20 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-12 Only the new password logs in after a reset

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Positive |
| Steps | Log in with the previous password, then with the new one. |
| Expected | 401, then 200. |
| Latest result | Pass (167 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

## API-CAT: Course catalog and course pages (API)

### API-CAT-01 The category tree lists Programming languages with its four subcategories and their course counts

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | API / Positive |
| Steps | GET /catalog/categories. |
| Expected | Programming languages has Python, C, C++ and JavaScript, in that order; each count equals the published courses in it, and the parent count is their sum. |
| Latest result | Pass (307 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-02 Filtering by category or subcategory returns exactly the published courses in it

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses with no filter, with category=programming-languages, and with sub=<each subcategory>; compare with the database. |
| Expected | The unfiltered and category lists hold every published course; each subcategory list holds exactly that subcategory's published courses, in learning-path order. |
| Latest result | Pass (47 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-03 A course that is not published is neither listed nor shown

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001, FR-DSC-004 |
| Level / type | API / Security |
| Steps | Set one course to DRAFT in the database; GET the list, its subcategory and its course page; then publish it again. |
| Expected | It is missing from both lists, its page returns 404, and the category counts drop by one. |
| Latest result | Pass (49 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-04 Keyword search, a category-name search and the level filter narrow the list

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002, FR-DSC-003 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses?q=oop, ?q=C, ?q=essentials&level=BEGINNER, and ?q=zzzz-no-match. |
| Expected | oop finds Advanced OOP in Python; C finds the C courses only (not every title containing "c"); the level filter keeps beginner Essentials courses only; a search with no match returns an empty list. |
| Latest result | Pass (32 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-05 Invalid filter values are rejected

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-003 |
| Level / type | API / Negative |
| Steps | GET /catalog/courses with level=EXPERT, sort=price, category='; DROP TABLE' and q longer than 100 characters; then with an unknown parameter. |
| Expected | 400 for each bad value; an unknown parameter is ignored (200, same list as no filter). |
| Latest result | Pass (9 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-06 The course page carries every field FR-DSC-004 lists

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses/<slug> for every published course. |
| Expected | Title, subtitle, description, outcomes, requirements, instructor name and bio, rating, enrolment count, price, last-updated date and a syllabus of sections with lectures; section durations add up to their lectures. |
| Latest result | Pass (144 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-07 An unknown or malformed course address returns 404

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Negative |
| Steps | GET /catalog/courses/no-such-course, /catalog/courses/UPPER_case and /catalog/courses/..%2Fetc. |
| Expected | 404 with code COURSE_NOT_FOUND each time. |
| Latest result | Pass (7 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-08 Each imported syllabus matches its course package

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Positive |
| Steps | For each course with a contentPath, load the package under COURSES_DIR (its content files in a vm context) and compare with GET /catalog/courses/<slug>. Skipped when COURSES_DIR is not set. |
| Expected | Same title, the same modules in order, and the same pages (titles and order) in each module. |
| Latest result | Pass (356 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

## API-LRN: Enrolment, course player and progress (API)

### API-LRN-01 A guest sees which pages of a course are free previews

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005 |
| Level / type | API / Positive |
| Steps | GET /learning/courses/<slug>/state without a session, for a free and a paid course. |
| Expected | Not signed in, not enrolled, the free flag matches the price, 5 preview pages that are the first 5 lectures, and the first page to resume at. |
| Latest result | Pass (879 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-02 A guest gets the full content of preview pages only; the rest is locked

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005 |
| Level / type | API / Security |
| Steps | GET /learn-player/<slug>/content.js (through the web app) without a session, and run it. |
| Expected | Every page is listed; the 5 preview pages keep their content; every other page is a locked notice with no code, solution, hint or quiz, and is listed in QADEMY_SITE.locked. |
| Latest result | Pass (36 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-03 The player is served without the old gate, and raw content and other files are refused

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005, FR-LRN-006 |
| Level / type | API / Security |
| Steps | GET index.html, css/qademy.css, js/access-gate.js, content/module1.js, a path with .. and a file outside css/, img/ and js/, through /learn-player. |
| Expected | index.html loads content.js and qademy-site.js, not access-gate.js or content/*.js, and may only be framed by the site; the stylesheet is served; the rest return 404. |
| Latest result | Pass (49 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-04 A signed-in learner can enrol in a free course, once

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001 |
| Level / type | API / Positive |
| Steps | POST /learning/enrollments { slug } for a free course, twice. |
| Expected | 200 with enrolled: true; one Enrollment row; the course learner count goes up by exactly one. |
| Latest result | Pass (70 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-05 Enrolling needs a session, a known course and, for now, a free one

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001, FR-PAY-001 |
| Level / type | API / Negative |
| Steps | POST /learning/enrollments without a session; for an unknown slug; for a paid course; with a malformed slug. |
| Expected | 401 NOT_SIGNED_IN, 404 COURSE_NOT_FOUND, 402 PAYMENT_REQUIRED and 400; no enrolment is created. |
| Latest result | Pass (24 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-06 Opening pages records progress and where to resume

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004, FR-DSH-002 |
| Level / type | API / Positive |
| Steps | As an enrolled learner, POST /learn-player/<slug>/progress { pageId } for two lesson pages, then GET the state. |
| Expected | Each page is complete, the progress percentage equals completed pages over all pages, and the course resumes at the last page opened. |
| Latest result | Pass (74 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-07 A quiz page completes only with a passing score, and every score is kept

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007, FR-LRN-004 |
| Level / type | API / Positive |
| Steps | POST progress for a quiz page with no score, with a score below its pass mark, then with a passing score. |
| Expected | Not complete after the first two, complete after the passing score; two quiz attempts are stored with their scores. |
| Latest result | Pass (95 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-08 Progress cannot be recorded without enrolment, or for pages and scores that are not valid

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004 |
| Level / type | API / Security |
| Steps | POST progress without a session; for a course the learner is not enrolled in; for an unknown page; with a page id of another course; with scorePct 101. |
| Expected | 401, 403 NOT_ENROLLED, 404 PAGE_NOT_FOUND (twice) and 400; nothing is recorded. |
| Latest result | Pass (49 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-09 An enrolled learner gets every page, with their completed pages and resume point

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004, FR-LRN-006 |
| Level / type | API / Positive |
| Steps | GET content.js through /learn-player with the session of an enrolled learner who has completed pages. |
| Expected | No page is locked; QADEMY_SITE says enrolled and lists the completed pages and the page to resume at. |
| Latest result | Pass (41 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-10 Completing the last page completes the course

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004 |
| Level / type | API / Positive |
| Steps | Mark every page but one complete in the database, then POST progress for the last one. |
| Expected | progressPct is 100 and completedAt is set, on the reply and on the enrolment. |
| Latest result | Pass (106 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-11 My courses lists enrolments with progress and the page to continue from

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001, FR-DSH-002 |
| Level / type | API / Positive |
| Steps | GET /learning/my-courses as an enrolled learner, and without a session. |
| Expected | The course with its progress, pages completed out of total, and the last page opened; 401 without a session. |
| Latest result | Pass (21 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-12 The player is served in the Qademy brand

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-006 |
| Level / type | API / Positive |
| Steps | GET index.html, qademy-brand.css, the logo, favicon and watermark images and a brand font through /learn-player. |
| Expected | index.html loads the brand fonts and qademy-brand.css after the package stylesheet and says Qademy, not Qademy.tech; the stylesheet maps the brand palette (teal-600 for the main colour, gray-900 for the player chrome) onto the default theme; the logo and favicon are the brand files and the watermark is built from the brand logo; the font is served; other paths under _brand/ return 404. |
| Latest result | Pass (58 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

## API-PAY: Checkout, payments and purchases (API)

### API-PAY-01 Checkout needs a session and a paid, published course the learner does not have

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Negative |
| Steps | POST /payments/checkout without a session; for an unknown course; for a free course; with a malformed slug. |
| Expected | 401 NOT_SIGNED_IN, 404 COURSE_NOT_FOUND, 400 FREE_COURSE and 400; no order is created. |
| Latest result | Pass (1309 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-02 Checkout creates one pending order at the course price, and reuses it while it is open

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-PAY-002 |
| Level / type | API / Positive |
| Steps | POST /payments/checkout { slug } for a paid course, twice. |
| Expected | The same order both times: PENDING, one item for the course at its catalog price, the total equal to that price; the learner is not enrolled yet. |
| Latest result | Pass (74 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-03 A failed payment does not enrol the learner, and they can try again

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | API / Negative |
| Steps | Complete the test checkout with outcome failed, then check out again. |
| Expected | The order is FAILED with no receipt number; the learner is not enrolled; the next checkout is a new order. |
| Latest result | Pass (39 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-04 A successful payment enrols the learner, numbers the receipt and emails it

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-PAY-002, FR-PAY-004 |
| Level / type | API / Positive |
| Steps | Complete the test checkout with outcome paid; get the course state and content.js; read the inbox. |
| Expected | The order is PAID with a receipt number like QAD-YYYYMMDD-XXXXXXXX; the learner is enrolled, the learner count went up by one, no page is locked, and a receipt email with the course, the amount and the receipt number arrives. |
| Latest result | Pass (516 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-05 Confirming a paid order again changes nothing, and the course cannot be bought twice

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Negative |
| Steps | Complete the paid order again; check out the same course again. |
| Expected | Still PAID with the same receipt number; one enrolment, the learner count and the receipt emails unchanged; checkout returns 409 ALREADY_ENROLLED. |
| Latest result | Pass (1591 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-06 Payments cannot be confirmed for someone else, without a valid signature, or by a forged webhook

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | API / Security |
| Steps | Another learner completes the first learner’s order; POST /payments/verify for a test-checkout order and with malformed values; POST the Razorpay webhook with no signature and with a wrong one. |
| Expected | 404 ORDER_NOT_FOUND; 400 PAYMENT_NOT_VERIFIED and 400; the webhook is refused (400, or 503 when no webhook secret is set); no order changes and nobody is enrolled. |
| Latest result | Pass (61 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-07 The purchase history lists the learner’s own orders, newest first

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Positive |
| Steps | GET /payments/orders as the learner, as another learner and without a session. |
| Expected | The learner’s paid and failed orders with course, amount, status and receipt number, newest first; the other learner sees none of them; 401 without a session. |
| Latest result | Pass (24 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-08 A paid course still cannot be joined through the free enrolment route

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Security |
| Steps | POST /learning/enrollments { slug } for a paid course as a learner who has not bought it. |
| Expected | 402 PAYMENT_REQUIRED, and no enrolment. |
| Latest result | Pass (17 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-09 UPI apps, credit and debit cards and net banking are all accepted and recorded

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002, FR-PAY-004 |
| Level / type | API / Positive |
| Steps | In the test checkout, pay for three courses with UPI (Google Pay), a debit card and net banking (HDFC Bank); first try paying with no method, an unknown method, an unknown UPI app, a card with no type and an unknown bank. |
| Expected | The five bad payments are refused with 400 and leave the order pending; each good one is PAID, with its method and "UPI (Google Pay)", "Debit card" or "Net banking (HDFC Bank)" on the order and in the purchase history. |
| Latest result | Pass (292 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

## API-INS: Course builder and course review (API)

### API-INS-01 Only instructors build courses, only admins and content moderators review them

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006, FR-ADM-011 |
| Level / type | API / Negative |
| Steps | Log in as a learner, an instructor and a content moderator; check the session flags; try POST /studio/drafts, POST /admin/categories and the review queue with each. |
| Expected | canTeach only for the instructor and canReview only for the moderator; a learner or moderator cannot create drafts (403), an instructor cannot create categories or see the queue (403), and nobody else can read an unsubmitted draft (404). |
| Latest result | Pass (5443 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-02 An instructor builds a course with reading, code, lab and quiz pages and its details

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-004, FR-INS-005, FR-INS-007, FR-INS-010 |
| Level / type | API / Positive |
| Steps | POST /studio/drafts with a title; PUT /studio/drafts/:id with modules, lessons and pages of every kind, a price and the details; then PUT a malformed curriculum and a web address another course uses. |
| Expected | The draft is created with an address from its title and saved whole; a malformed curriculum is refused (400) and a taken address is refused (409). |
| Latest result | Pass (177 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-03 A course is submitted whole for review and stays locked while it is reviewed

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006 |
| Level / type | API / Positive |
| Steps | Submit an unfinished draft; finish it and submit again; try to save it while in review; withdraw it and submit again. |
| Expected | The unfinished draft is refused with the list of what is missing; the finished one is In review and in the moderators' queue; saving it is refused (409) until it is withdrawn. |
| Latest result | Pass (258 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-04 Moderators preview a submitted course in the player with every page open and raw HTML escaped

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004 |
| Level / type | API / Security |
| Steps | GET /studio/drafts/:id/preview/index.html and content.js as the moderator and as a learner. |
| Expected | The moderator gets the player with every page open and lesson HTML escaped; a learner gets 404; nothing is written to the published folder. |
| Latest result | Pass (182 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-05 A moderator adds a category and subcategory, then sends the course back with a reason

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-002, FR-ADM-004, FR-INS-006 |
| Level / type | API / Positive |
| Steps | POST /admin/categories for a category, a subcategory and a third level; reject with a short note, then with a real one; the instructor fixes the course and submits it again. |
| Expected | Two levels are created and a third is refused (400); a note under 10 characters is refused; the course is Changes requested with the note, becomes a draft again when changed, and can be resubmitted. |
| Latest result | Pass (201 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-06 Approving publishes the course into its category's folder and the catalog, with paid pages locked

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-ADM-012, FR-DSC-005 |
| Level / type | API / Positive |
| Steps | Approve as the instructor (refused), into a top-level category (refused), then into the new subcategory; look in COURSES_DIR; GET the catalog course and the player content as a guest; read the audit log. |
| Expected | The package is in COURSES_DIR/<category>/<subcategory>/<slug>/ with the player and content files; the course is in the catalog under its subcategory with a "Before you start" note; a guest gets the preview pages and the rest locked without their answers; the approval is in the audit log. |
| Latest result | Pass (218 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-07 Editing a published course makes a new draft; learners keep the approved version until it is approved

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009 |
| Level / type | API / Positive |
| Steps | POST /studio/courses/:slug/edit twice; change a page and try to change the address; check the player; submit and approve; check the player and the folder again. |
| Expected | One new draft (opened again the second time) with the course's address unchanged; learners see the old page until approval and the new one after, with the same lecture rows. |
| Latest result | Pass (301 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-08 Course details are checked on every save: address, price, level, language, free pages and category

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, FR-INS-010 |
| Level / type | API / Negative |
| Steps | PUT /studio/drafts/:id with an address with capitals, a price of -1 and one over ₹1,00,000, the level EXPERT, the code language RUBY, -1 and 2.5 free pages, 21 outcomes and a top-level category; then a free course (price 0). |
| Expected | Each bad value is refused (400) and the draft is unchanged; price 0 is saved, so the course is free. |
| Latest result | Pass (114 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-09 New drafts get a unique web address, and an empty title becomes "Untitled course"

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, FR-INS-006 |
| Level / type | API / Positive |
| Steps | POST /studio/drafts twice with the same title, once with a blank title and once with a 121-character title. |
| Expected | The second draft gets the address with "-2"; the blank title is saved as "Untitled course"; the long title is refused (400). |
| Latest result | Pass (84 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-10 Instructors delete their own drafts, but not a course in review, a published version or another person's draft

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006 |
| Level / type | API / Negative |
| Steps | DELETE /studio/drafts/:id for a draft in review, an approved version, a draft as the moderator, and the instructor's own draft; read it again. |
| Expected | In review and approved are refused (409); the moderator is refused (403); the own draft is deleted and then not found (404). |
| Latest result | Pass (167 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-11 Submitting tells the reviewers, and sending back or approving tells the instructor

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006, FR-ADM-004 |
| Level / type | API / Positive |
| Steps | After the submit, reject and approve of API-INS-03 to API-INS-06, read the notifications of the moderator and the instructor. |
| Expected | The moderator has "waiting for review" linking to /admin/review/<draft>; the instructor has "needs changes" with the reviewer's note and "is published" linking to the course page. |
| Latest result | Pass (10 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-12 A course is reviewed once: reviewed, unsubmitted and unknown drafts cannot be decided again, and every decision is logged

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-ADM-012 |
| Level / type | API / Negative |
| Steps | Approve and reject the approved draft; approve an unsubmitted draft and an unknown id; read the decided queue and the audit log. |
| Expected | A reviewed draft is refused (409); unsubmitted and unknown drafts are not found (404); the decided queue lists the approved course; the rejection is in the audit log with its note. |
| Latest result | Pass (120 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-13 Nobody can approve their own course

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-ADM-011 |
| Level / type | API / Security |
| Steps | Give the moderator the instructor role for the test; as the moderator, build and submit a course, then approve and reject it. |
| Expected | Both are refused (403, "Another reviewer must review your own course") and the course stays in review. |
| Latest result | Pass (160 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-14 Only the author of a published course can start editing it

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009 |
| Level / type | API / Negative |
| Steps | POST /studio/courses/:slug/edit for an imported course of another instructor, an unknown address, a malformed address, and as a learner. |
| Expected | Another instructor's course, an unknown and a malformed address are not found (404); a learner is refused (403). |
| Latest result | Pass (69 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-15 Draft previews are private, never cached, and cannot read files outside the preview

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006, FR-ADM-004, NFR-004 |
| Level / type | API / Security |
| Steps | GET the preview of a new draft as its author, as a guest and as the moderator; check its headers; ask for ../ paths. |
| Expected | The author gets the player with no-store and noindex headers; a guest is refused (401) and the moderator gets 404 before it is submitted; ../ paths are refused. |
| Latest result | Pass (130 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-16 An approved change can move the course to another subcategory and make it free

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009, FR-INS-010, FR-ADM-002, FR-ADM-004, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Start another edit of the published course, set the price to 0 and submit; the moderator adds a second subcategory and approves the change into it; check the folders, the catalog and the audit log. |
| Expected | The course moves to <category>/<new subcategory>/<slug>/ and the old folder is removed; the catalog shows it free in the new subcategory; the audit log has an approve-update with the old and new folders. |
| Latest result | Pass (267 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-17 The instructor's list shows each course once, newest version first, and the builder offers the two-level categories

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, FR-INS-006 |
| Level / type | API / Positive |
| Steps | GET /studio/drafts as the instructor and the moderator; GET /studio/categories. |
| Expected | The instructor sees the published course once, as its newest version, with status, page count and category; nothing of anyone else's; the moderator is refused (403); the categories list Programming languages with its subcategories and the test category with its two. |
| Latest result | Pass (48 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-18 An admin or moderator assigns an imported course to an instructor, who then sees it in My courses

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-011, FR-ADM-012 |
| Level / type | API / Security |
| Steps | GET /admin/courses and /admin/instructors as the instructor, the learner and the moderator; the instructor tries to edit the course; assign it to the learner, to a course that does not exist, then to the instructor; read the audit log, the notifications and GET /studio/courses. |
| Expected | Only the moderator can list (403 otherwise); the instructor can't edit a course that isn't theirs (404); a non-instructor (400) and an unknown course (404) are refused; after assigning, the course lists the instructor, the change is in the audit log with before and after, the instructor is notified and sees the course as not changed in the builder yet. |
| Latest result | Pass (318 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-19 An imported course opens in the builder as it is: same ids, its HTML, its player settings and its own player files

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009 |
| Level / type | API / Positive |
| Steps | POST /studio/courses/:slug/edit twice for a hand-made package; read the draft; open its preview content and a file only that package has; change a page with an event handler and a script in it. |
| Expected | One draft (the same one the second time) with the course's details, category, free pages and code language; modules and pages keep their ids; pages and quiz questions keep their HTML; hints, input, extra files, gaps and course-wide values are kept; the preview uses the package's own player files and serves sanitized HTML; the change saves. |
| Latest result | Pass (220 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-20 Approving a change to an imported course rewrites it in place, archives the hand-made original and keeps learners' lectures

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009, FR-ADM-004, FR-INS-023 |
| Level / type | API / Positive |
| Steps | Submit the imported course; approve it into its own subcategory; read the package folder, the archive, the course row and its lectures; edit the course again. |
| Expected | The course stays in its folder, now written by the builder with its own player files, settings and ids, and the change without the event handler or script; stray "<" in C++ code is shown as text; the original is in the archive; the lectures are the same rows; the catalog position and instructor are kept; a new edit starts from the approved version. |
| Latest result | Pass (193 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-21 The review page groups courses: under review, awaiting review, awaiting the instructor, published

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-INS-006 |
| Level / type | API / Positive |
| Steps | Propose a new subcategory in a draft, then choose an existing one; submit it; open it as the author and as a moderator; send it back; change it (free preview pages: -1 and more than All are refused, 75 and All are kept); submit it again; approve it. Read the review board after each step. |
| Expected | The proposal is saved (tidied) and dropped once a subcategory is chosen; the course moves awaiting → under review (with the moderator's name; the author can't start it; the first reviewer keeps it) → awaiting the instructor (also while being changed) → awaiting (review start cleared) → published, once, with every page a free preview; learners can't read the board. |
| Latest result | Pass (474 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-22 A course needs at least one page to be submitted and to be published

| Field | Value |
| --- | --- |
| Requirements | FR-INS-021, FR-ADM-004 |
| Level / type | API / Negative |
| Steps | Submit and approve a course of one quiz page. Save a course with no pages and submit it. Give it one page, submit it, take its pages away while it waits for review, and approve it. |
| Expected | The one-page course is submitted and published. The course with no pages is not submitted ("A course needs at least one page."). Approving it without pages is refused (400, TOO_FEW_PAGES): nothing is published and it stays in review. |
| Latest result | Pass (271 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-23 An approved quiz is published with every question kind, no time limit, rich explanations and code in any language

| Field | Value |
| --- | --- |
| Requirements | FR-INS-007, FR-LRN-007, FR-ADM-004 |
| Level / type | API / Positive |
| Steps | Build a quiz with no time limit and four questions: multiple choice with two right answers, a blank filled by picking a choice, a blank in Python code filled by typing (two accepted answers, letter case must match), and multiple choice showing Rust code, with explanations holding code, output and a tip box. Read the draft preview package, then submit it, approve it into a new category and read the published files. |
| Expected | The quiz has no minutes; multiple choice keeps both answers; the picked blank has the player's gap and one answer; the typed blank has the gap inside the code, its trimmed accepted answers, matchCase and no choices; the Rust code keeps class language-rust; explanations are HTML with styled code, output and the tip box; the package loads the code runner (js/try-it.js) after the player; the published files match. |
| Latest result | Pass (5468 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |

### API-INS-24 A hand-made quiz with typed blanks and no time limit opens in the builder as it was

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009, FR-LRN-007 |
| Level / type | API / Positive |
| Steps | Make a hand-made course package whose quiz has no minutes, a picked blank and a typed blank (accepted answers with spaces, matchCase); assign it to the instructor and open it in the builder. |
| Expected | The quiz has no time limit (0 minutes); the picked blank is a "pick a choice" blank; the typed blank is a "type the answer" blank with its accepted answers, letter case rule and explanation. |
| Latest result | Pass (177 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |

## API-ADM: Unpublishing, publishing again and deleting courses (API)

### API-ADM-01 Unpublishing takes a course out of the catalog and sends it back to its instructor, and learners already enrolled keep it

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-012, FR-INS-006, FR-DSH-001, FR-ADM-013, FR-INS-022 |
| Level / type | API / Positive |
| Steps | Publish a free course and enrol a learner; unpublish it as the moderator with a reason; ask for it as a guest, another learner and the enrolled learner (catalog, search, state, enrol, player, progress, My learning); read the instructor's drafts, courses and notifications. |
| Expected | The course is gone from the catalog, search and course page (404), and nobody new can see, enrol in or open it; the enrolled learner still gets its state (published: false), player and progress, and it stays in My learning; the instructor gets it back as a sent-back change with the reason (marked as unpublished), still among their courses, and a notification that opens it; the change is logged with the reason. |
| Latest result | Pass (6982 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### API-ADM-02 Publishing again puts the course back as it was, and withdraws the request to the instructor

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-012, FR-ADM-013 |
| Level / type | API / Positive |
| Steps | Publish the unpublished course again as the moderator; open it as a guest and another learner; read the enrolled learner's My learning. Unpublish it again, let the instructor save a change to the sent-back course, and publish it again. |
| Expected | The course page is back (200), others see it as published, the learner's progress is kept, and the change is logged; an untouched sent-back change is removed, while one the instructor already changed stays as their change in progress, without the note. |
| Latest result | Pass (2432 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### API-ADM-03 Only an unpublished course nobody enrolled in or bought can be deleted, and its folder is archived

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-012, FR-ADM-013 |
| Level / type | API / Negative |
| Steps | Try to delete a published course, then the unpublished course with a learner; publish, unpublish and delete a course nobody joined. |
| Expected | A published course is refused (409, unpublish first); one with a learner is refused (409) and kept; the other is deleted with its drafts (the sent-back one too) and curriculum, its folder moved to archive/deleted/, and the deletion logged with what was deleted. |
| Latest result | Pass (449 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### API-ADM-04 Only reviewers can unpublish, publish again or delete a course, and unpublishing needs a reason

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-011, FR-ADM-013 |
| Level / type | API / Security |
| Steps | Unpublish, publish and delete as a guest, a learner and the instructor; act on an unknown course; unpublish a course twice; unpublish with no reason and with one too short. |
| Expected | Guests get 401, learners and instructors 403, and nothing changes; an unknown course is 404; unpublishing an unpublished course is refused (409); without a reason of at least 10 characters it is refused (400) and the course stays published. |
| Latest result | Pass (213 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### API-ADM-05 When the instructor resubmits the sent-back course and it is approved, it is back in the catalog

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-INS-006, FR-INS-009, FR-INS-022 |
| Level / type | API / Positive |
| Steps | As the instructor, open the unpublished course with Edit course, change its title and submit it; as the moderator, read the review page, Admin › Courses and the review screen, then approve it. |
| Expected | Edit course opens the sent-back change; the moderator is notified and finds it in Awaiting review marked Unpublished · resubmitted, linked from Admin › Courses, with a review screen that says approving publishes it again; once approved the course is published again with the new title (catalog page 200), the enrolled learner keeps their progress, and the instructor is told it is published again. |
| Latest result | Pass (818 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

## API-OAU: Sign-up and log-in with Google, LinkedIn or GitHub (API)

### API-OAU-01 Google, LinkedIn and GitHub are offered, and starting a sign-in ties it to the browser

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-002 |
| Level / type | API / Positive |
| Steps | Read the providers; start a LinkedIn sign-in from Sign up and open the page it leads to; start one with an unknown provider. |
| Expected | Google, LinkedIn and GitHub, as test sign-in pages without keys; a signed state cookie, a random state and a return address on the site; the test page says which keys are missing; an unknown provider goes back with NOT_AVAILABLE. |
| Latest result | Pass (407 ms) |
| Automated in | tests/e2e/13-social-login.test.mjs |

### API-OAU-02 Someone new signs up with Google: they accept the Terms, the account is created and Google signs them in next time

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-002, FR-ACC-001, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | Sign in with Google with a new email from Sign up; read the pending details; finish without the Terms, with a bad country, then properly; sign in with Google again, with and without a next page. |
| Expected | The finish page first, with no account yet; the Terms and a country code are required; the account is created signed in, with a verified email, no password and Google linked, and a welcome email; next time Google signs straight in to the next page or My learning. |
| Latest result | Pass (695 ms) |
| Automated in | tests/e2e/13-social-login.test.mjs |

### API-OAU-03 A verified provider email links to the existing account; an unverified one never does, and a suspended account cannot sign in

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-002, NFR-003 |
| Level / type | API / Security |
| Steps | Create an account with email; sign in with GitHub with the same email (in capitals); log in with the password; sign in with LinkedIn with the email unverified; suspend the account and sign in with GitHub. |
| Expected | GitHub is linked and signs in to the same account, and the password still works; the unverified email is refused (NO_VERIFIED_EMAIL) and links nothing; the suspended account is refused (ACCOUNT_UNAVAILABLE). |
| Latest result | Pass (786 ms) |
| Automated in | tests/e2e/13-social-login.test.mjs |

### API-OAU-04 Sign-ins that were cancelled, replayed, changed or forged are refused, and only site pages are followed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-002, NFR-003 |
| Level / type | API / Security |
| Steps | Cancel at the provider; replay a callback without its cookie; change the state; send a made-up code; ask to go to //evil.example afterwards; finish a sign-up with no or a made-up cookie; point the test page at another site. |
| Expected | Cancelled goes back to Sign up; replayed and changed states are EXPIRED; a made-up code is FAILED with no session; the next page falls back to My learning; finishing without the signed cookie is 404; the test page only returns to the site. |
| Latest result | Pass (664 ms) |
| Automated in | tests/e2e/13-social-login.test.mjs |

## API-CRT: Certificates of completion (API)

### API-CRT-01 Completing a course issues a certificate and emails it

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-001, FR-NOT-001, FR-DSH-001 |
| Level / type | API / Positive |
| Steps | Enrol in a free two-page course; open the first page, then the second; read the certificates, My learning and the inbox. |
| Expected | No certificate at 50%; at 100% one certificate with a code like 7K3M-9P2X-WT4R, linked from My learning, and a "Your certificate for …" email with the code and the link to its page. |
| Latest result | Pass (2791 ms) |
| Automated in | tests/e2e/12-certificates.test.mjs |

### API-CRT-02 Anyone can check a certificate by its code and download it as a PDF

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-002, FR-CRT-001 |
| Level / type | API / Positive |
| Steps | As a guest, read the certificate by its code (and in lower case), try unknown and malformed codes, and download the PDF. |
| Expected | The learner, course, instructor and date; the code works in any case; unknown or malformed codes are 404; the PDF is a real PDF named after the code; an unknown code has no PDF. |
| Latest result | Pass (75 ms) |
| Automated in | tests/e2e/12-certificates.test.mjs |

### API-CRT-03 A course gives one certificate, courses completed earlier get theirs quietly, and each learner sees only their own

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-001, FR-NOT-001 |
| Level / type | API / Negative |
| Steps | Open the completed course's pages again; remove the certificate and open My learning; read another learner's and a guest's certificates. |
| Expected | Still one certificate and one email; a completed course without a certificate gets a new one without an email; another learner has none; a guest gets 401. |
| Latest result | Pass (3242 ms) |
| Automated in | tests/e2e/12-certificates.test.mjs |

## API-ACC: Download your data and delete your account (API)

### API-ACC-01 A signed-in person downloads everything Qademy keeps about them, without any secrets

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-008, NFR-003 |
| Level / type | API / Positive |
| Steps | Ask for the account and the download signed out; sign up, give the account a finished course with a certificate, page progress, a quiz score, a note, a wishlist item and a purchase; download the data through the site. |
| Expected | Signed out is 401; the account summary shows the email and password sign-in; the download is a dated JSON attachment, not cached, with the account, sessions, course, certificate link, page, quiz score, note, wishlist and purchase, and no password hash, token or session. |
| Latest result | Pass (1486 ms) |
| Automated in | tests/e2e/14-account.test.mjs |

### API-ACC-02 Deleting the account needs the password, removes the personal data, signs out everywhere and keeps the order anonymously

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-008, FR-NOT-001, NFR-003 |
| Level / type | API / Positive |
| Steps | With learning and a paid order, and signed in on two devices: delete signed out, with no password and with a wrong one; then with the right password. Check the sessions, log-in, data, order, learner count, audit log and email; start sign-up again with the same email. |
| Expected | Signed out 401, no password 400 and wrong password 401, with nothing deleted; then 200 and the cookie cleared; both devices signed out and the password refused; enrolments, certificates, progress, quiz scores, notes, wishlist and password history gone; the order kept under "Deleted user"; the learner count drops; one audit entry; the confirmation email arrives; the email can sign up again. |
| Latest result | Pass (1298 ms) |
| Automated in | tests/e2e/14-account.test.mjs |

### API-ACC-03 Accounts without a password confirm with their email; instructors with courses and staff cannot delete here

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-008, FR-ACC-002 |
| Level / type | API / Negative |
| Steps | For an account that signs in with GitHub only: check the summary, delete with another email, then with its own email in other case and spaces. Log in as the instructor and the moderator and try to delete. |
| Expected | The summary shows GitHub and no password; another email is EMAIL_MISMATCH; its own email deletes it and unlinks GitHub; the instructor and the moderator see a reason and get 409 ACCOUNT_DELETE_BLOCKED, and still exist. |
| Latest result | Pass (981 ms) |
| Automated in | tests/e2e/14-account.test.mjs |

## API-PRF: Profile: photo, name, headline, bio and interests (API)

### API-PRF-01 Name, headline, bio and interests are saved cleaned up, within their limits

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-005 |
| Level / type | API / Positive |
| Steps | Save signed out; save with extra spaces, tabs, blank lines, a control character and a repeated interest; check the header user, account summary and data download; save an empty name, a 61-character headline, a 1001-character bio, 11 interests, a 41-character interest and interests that are not a list; clear the headline, bio and interests. |
| Expected | Signed out is 401; the profile is saved tidied (spaces collapsed, one blank line, no control character, no repeat) and shows in the header (new initials), summary, suggestions and download; each broken rule is 400 PROFILE_INVALID with its message and saves nothing; empty headline and bio are cleared. |
| Latest result | Pass (1342 ms) |
| Automated in | tests/e2e/15-profile.test.mjs |

### API-PRF-02 A profile photo is checked, cropped to 400 px WebP without location details, replaced and removed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-005, NFR-003 |
| Level / type | API / Security |
| Steps | Upload signed out; upload a 900 x 600 JPEG with camera and GPS details and fetch it through the site; upload text called .png, a GIF, a file over 5 MB and no file; upload a PNG, then remove the photo; ask for files outside the photo names. |
| Expected | Signed out 401; the photo is a 400 x 400 WebP with no EXIF, cached for good, and in the header user; the fake image and GIF are PHOTO_NOT_IMAGE, too big is 413 and no file is 400, all keeping the photo; the new photo replaces the old, whose file is deleted; removing goes back to no photo; other names and folders are 404. |
| Latest result | Pass (1047 ms) |
| Automated in | tests/e2e/15-profile.test.mjs |

### API-PRF-03 An instructor's photo, headline and bio show on their course page

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-005, FR-DSC-004 |
| Level / type | Web / Positive |
| Steps | As the instructor, upload a photo and save a headline and a two-line bio; open their published course page; put the profile back. |
| Expected | The course page shows the photo, the headline and the bio with its line break. |
| Latest result | Pass (687 ms) |
| Automated in | tests/e2e/15-profile.test.mjs |

## API-INV: Invoices for purchases (API)

### API-INV-01 A paid order has its invoice issued at payment, emailed as a PDF and downloadable only by its buyer

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-003, FR-PAY-004, NFR-003 |
| Level / type | API / Positive |
| Steps | Buy a course in the test checkout; read the order, Purchases and the receipt email; download the invoice through the site signed out, as another learner, for an unpaid order and as the buyer, twice. |
| Expected | The order has its invoice (a receipt while no GSTIN is set, so no GST) and Purchases offers it; the email has the PDF attached; signed out 401, another learner and the unpaid order 404; the buyer gets the same PDF both times, and it and the emailed one show the payment details (payment and order IDs, UPI (PhonePe), test checkout, time in IST). |
| Latest result | Pass (2078 ms) |
| Automated in | tests/e2e/16-invoices.test.mjs |

### API-INV-02 Orders paid before invoices existed get one on first download; deleting the account removes the buyer from invoices

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-003, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Take a paid order without an invoice and download it twice; download two at once for another such order; delete the account. |
| Expected | The invoice is issued once and kept (the same number each time; asked twice at once, the two files are identical); after deletion the invoices keep their numbers and amounts with the buyer shown as Deleted user. |
| Latest result | Pass (1024 ms) |
| Automated in | tests/e2e/16-invoices.test.mjs |

### API-INV-03 Tax invoice numbers taken at the same moment in the database are consecutive, with no gaps or repeats, and restart each financial year

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004, NFR-009 |
| Level / type | API / Positive |
| Steps | With a GSTIN set, issue 12 tax invoices at once, each in its own database transaction, for orders paid in a financial year no real order uses; issue 3 for the next year; then one in a transaction that fails. |
| Expected | The 12 numbers are 00001 to 00012 of that year, each once; the next year starts again at 00001 to 00003; the failed transaction takes no number, so the next one is 00013. The test removes its counters afterwards. |
| Latest result | Pass (160 ms) |
| Automated in | tests/e2e/16-invoices.test.mjs |

### API-INV-04 Only paid orders have an invoice: a failed or fully refunded order has none, and a partly refunded one still does

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-003, FR-PAY-004 |
| Level / type | API / Negative |
| Steps | Start a test-checkout payment and let it fail; read the order, Purchases and the inbox and try to download its invoice; buy a course, then mark the order partly refunded and download it; mark it fully refunded and download it again. |
| Expected | The failed order has no invoice or tax, Purchases offers none, no receipt is emailed and the download is 404 INVOICE_NOT_FOUND; the partly refunded order still downloads and its PDF says "Paid (partly refunded)"; once fully refunded, Purchases offers no invoice and the download is 404. |
| Latest result | Pass (1231 ms) |
| Automated in | tests/e2e/16-invoices.test.mjs |

## API-VID: Lesson videos in the course player (API)

### API-VID-01 Lesson videos: bad addresses are refused, captions are checked at submit, and the course player loads Qademy's video player and hls.js

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-001, FR-INS-004, FR-INS-006, NFR-003 |
| Level / type | API / Positive |
| Steps | Save a page with plain http, .mov, javascript: and credential addresses; save half-filled captions and submit; put captions on a YouTube page and submit; save the real course (HLS with English and Hindi captions, MP4, YouTube), preview, submit, approve and enrol; read index.html, qademy-video.js, qademy-hls.js and content.js. |
| Expected | Bad addresses 400; half-filled captions save but submit is refused naming them; captions on YouTube are refused at submit; the preview and the published player load qademy-video.js right after js/player.js, and serve it and hls.js (cached); content.js has the stream with both subtitles tracks, the MP4 without CORS, and the YouTube embed. |
| Latest result | Pass (2029 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |

## API-USR: User management: search, edit, suspend, reactivate and delete accounts, one or many (API)

### API-USR-01 Only super admins and support admins search accounts, by name, email or id, with status and role filters, 25 a page

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011 |
| Level / type | API / Positive |
| Steps | Call GET /admin/users signed out, and as a learner, a content moderator, a support admin and a super admin. As support, search for throwaway accounts by part of a name, an email in capitals, and an account id; filter by status and role; page through 30 matching accounts. |
| Expected | 401 signed out, 403 for the learner and the moderator, 200 for support and the super admin. Searches match name and email in any case and the exact id; filters keep only matching accounts; pages hold 25, the second the remaining 5, and a page past the end shows the last. |
| Latest result | Pass (1194 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

### API-USR-02 Suspending signs the person out and stops log-ins with a clear message; reactivating lets them back in; both are emailed and logged

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-012, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | As support, suspend a signed-in learner with a 9-character reason, then a proper one; check their session, log in with the right and a wrong password, and ask for a password reset. Suspend again; reactivate; reactivate again; log in. |
| Expected | The short reason is refused (400). Suspended: the old session no longer works, the right password gets 403 ACCOUNT_SUSPENDED with a message to check email, a wrong one the usual "incorrect" message, and no reset email is sent. The person gets an email with the reason; the account shows Suspended, the reason and a history entry by the admin. A second suspend is 409. Reactivated: they are emailed, can log in, and the history shows it; a second reactivate is 409. |
| Latest result | Pass (2694 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

### API-USR-03 Admins cannot act on their own account, support cannot act on staff, and suspended instructors are not offered for courses

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011 |
| Level / type | API / Negative |
| Steps | As support: view and suspend your own account; suspend and delete a throwaway content moderator; act on an unknown id. As a super admin: suspend and reactivate that moderator. Suspend a throwaway instructor and list the instructors courses can be given to. |
| Expected | Own account: can.why says it is yours and suspending is 403 USER_SELF. Support on staff: 403 USER_STAFF, and the detail says only a super admin can. Unknown id: 404. The super admin can suspend and reactivate the moderator. The suspended instructor is missing from the instructor list until reactivated. |
| Latest result | Pass (1166 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

### API-USR-04 Deleting an account removes its personal data, keeps its orders anonymously, and is refused while the person teaches a course

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, NFR-005, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Give a throwaway instructor a course they teach and try to delete them; give the course to someone else and delete them with a reason. Give a learner an enrolment with a certificate, progress, a note, a draft and a paid order, delete them, and look at what is left. Delete again; log in; search for deleted accounts. |
| Expected | While teaching: 409 USER_DELETE_BLOCKED naming the course count, and the detail says why. Deleted: the account is an anonymous "Deleted user" with no sign-ins, enrolments, progress, notes or unpublished drafts; the order stays without their name on the invoice; an email with the reason goes to the old address; the history has "Deleted by an admin" with the reason; a second delete is 404; log-in fails; the status filter "deleted" lists it. |
| Latest result | Pass (1657 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

### API-USR-05 Editing an account: name and email (unverified when changed), the instructor role, and admin roles by super admins only

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | As support: send a blank name, a bad email, a deleted-account address, an unknown role, another account's email in capitals, and no change; then change the name and email with a note; mark the email verified; make them an instructor; try an admin role; take the instructor role away while they teach a course, then after. As a super admin, make them a support admin and take it away, checking their open session each time. |
| Expected | Bad values 400, a taken email 409 USER_EMAIL_TAKEN, no change 400. The edit tidies the name, keeps the email in lower case and unverified, logs before and after with the note, emails the old and new addresses, and they log in with the new one. Support gives the instructor role but gets 403 for admin roles; removing the instructor role is 409 while they teach. The super admin's change applies to the open session at once; support then gets USER_STAFF on that account, and the person USER_SELF on their own. |
| Latest result | Pass (1795 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

### API-USR-06 Bulk actions suspend, reactivate or delete up to 100 accounts, skipping the ones that cannot be changed and saying why

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001 |
| Level / type | API / Positive |
| Steps | As a moderator, try a bulk action. As support, send none, 101 ids, an unknown action, and a suspend with no reason; suspend two learners, one already suspended, a staff account, an unknown id and a repeated id; reactivate three with no reason; delete a learner and an instructor who teaches a course. As a super admin, suspend the staff account. |
| Expected | The moderator gets 403; the bad requests 400. The result lists each account once with its name: two suspended and emailed; the others skipped as already suspended, staff, or not found. Reactivating needs no reason. Deleting removes the learner and skips the instructor with the reason. The super admin can suspend the staff account. |
| Latest result | Pass (2495 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

## API-AUD: The audit log (API)

### API-AUD-01 Super admins see the audit log, filtered by action, who, what and when, and download it as CSV with formulas defused

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-012, FR-ADM-011 |
| Level / type | API / Positive |
| Steps | Call the log signed out and as a learner, support and a moderator. Edit, suspend (with a reason that starts with =) and reactivate an account; read the log for that account; filter by one action, the account group, the course group, who did it, today and a past year, and a bad date; download the CSV through the site. |
| Expected | 401, then 403 for everyone but super admins. Three entries, newest first, each with its label, who did it, the account's name and link, the reason, and the values before and after. Filters give 1, 3, 0, 2 and 1, 3 for today and 0 for 2020; a bad date is ignored. The CSV has a byte-order mark, a header and three rows, and the formula starts with an apostrophe. |
| Latest result | Pass (1163 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

## API-TCH: Applying to teach: Instructor Terms and payout details (API)

### API-TCH-01 A learner with a verified email accepts the Instructor Terms, gives a bank account and becomes an instructor at once

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001, FR-ADM-012, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | A new learner reads GET /instructor/status, then POSTs /instructor/apply with the terms and a bank account; reads /auth/me, the course builder's list, the status again, the database row and the audit log; checks the email. |
| Expected | Before: can apply, not an instructor, and the builder refuses them. After: the instructor role, canTeach in the session, the builder answers; the status shows the current terms and "Bank account ••••<last 4> (<IFSC>)"; the database keeps only a payout-provider token and the masked label, never the account number; the audit log has "Became an instructor"; a welcome email says where payouts go. |
| Latest result | Pass (924 ms) |
| Automated in | tests/e2e/20-instructor-apply.test.mjs |

### API-TCH-02 Applying is refused when signed out, with an unverified email, without the current terms, with bad payout details, or twice

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001 |
| Level / type | API / Negative |
| Steps | POST /instructor/apply signed out; with the terms not accepted; with an old terms version; with a bad IFSC, account numbers that differ and a bad UPI ID; from an account whose email is not verified; from an instructor. PUT /instructor/payout from a learner. |
| Expected | 401 signed out; 400 with every problem listed for the terms and the details; 403 for an unverified email; 409 for an existing instructor; 403 when a learner changes payout details. Nothing is saved and no role is given. |
| Latest result | Pass (557 ms) |
| Automated in | tests/e2e/20-instructor-apply.test.mjs |

### API-TCH-03 Instructors change their payout details; one made an instructor by an admin accepts the terms and adds them; support sees them masked

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001, FR-ADM-001, FR-ADM-012, FR-ACC-008, NFR-005 |
| Level / type | API / Positive |
| Steps | The new instructor PUTs /instructor/payout with a UPI ID. Support makes another learner an instructor; that instructor reads the status, PUTs payout details without and then with the terms. Support opens both accounts; the first instructor downloads their data. |
| Expected | The label becomes "UPI ID …", an email gives the old and new details, and the audit log has "Payout details changed". The admin-made instructor has no profile until they accept the terms (400 without them). Support's account page shows the terms version and the masked details; the data download has them masked, never the full number. |
| Latest result | Pass (1467 ms) |
| Automated in | tests/e2e/20-instructor-apply.test.mjs |

## API-RES: Lecture downloads: PDFs, code and slides (API)

### API-RES-01 An instructor uploads a PDF and a code file, attaches them to pages, and the preview lists them and downloads them

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-005, FR-INS-004 |
| Level / type | API / Positive |
| Steps | As the instructor, POST "Week 1 slides — intro.pdf" and greet.py to /studio/drafts/:id/resources; save them on a reading page and a code page (the code renamed "Starter code"); save a download naming ../../.env. Open the preview's content.js and download both files; try the preview as a learner. |
| Expected | Each upload is stored under a new name (24 hex characters and its extension) and comes back with its name and size. The saved draft keeps them, the renamed one as "Starter code.py"; the made-up file is refused (400). The preview lists both under a Downloads heading; the PDF comes as application/pdf, the Python file as text/plain, both as attachments under their names (UTF-8 name included) with nosniff. A learner gets 404. |
| Latest result | Pass (4235 ms) |
| Automated in | tests/e2e/22-lecture-resources.test.mjs |

### API-RES-02 Uploading a download is refused for other file types, empty files, learners, visitors and unknown drafts, and stores nothing

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-005, FR-INS-004 |
| Level / type | API / Negative |
| Steps | As the instructor, upload setup.exe, diagram.svg, a file with no extension, an empty PDF and a request with no file; upload a PDF as the learner, as a visitor, and to a draft that does not exist. |
| Expected | The .exe, .svg and extensionless files get 400 RESOURCE_TYPE, the empty file 400 RESOURCE_EMPTY and the missing file 400; the learner gets 403, the visitor 401 and the unknown draft 404. No file is added to the uploads folder. |
| Latest result | Pass (58 ms) |
| Automated in | tests/e2e/22-lecture-resources.test.mjs |

### API-RES-03 In a published course, enrolled learners download every page's files; others only the free preview pages'

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-005, FR-DSC-005 |
| Level / type | API / Positive |
| Steps | Submit the course (one free preview page with the slides, a code page with the code) and have the moderator approve it; try an upload while it is in review. As a visitor, then as the learner before and after enrolling, open the player's content.js and download both files; ask for a made-up file, a path and the slides with the extension in capitals. |
| Expected | Uploading during review gets 409. Approval writes a Resource row for each download. Visitors and learners who are not enrolled see and get the slides only (the code page lists nothing and its file is 404 RESOURCE_NOT_FOUND). Once enrolled the learner sees and gets the code too, as greet.py, not cached. The made-up file, the path and the changed name are 404. |
| Latest result | Pass (322 ms) |
| Automated in | tests/e2e/22-lecture-resources.test.mjs |

## E2E: End-to-end journeys across features and roles (browser)

### E2E-01 A course from instructor to learner: built, submitted, approved, found, bought, completed, certified and receipted

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-005, FR-INS-006, FR-INS-010, FR-ADM-004, FR-ADM-011, FR-DSC-001, FR-DSC-002, FR-DSC-004, FR-PAY-001, FR-PAY-002, FR-PAY-004, FR-LRN-006, FR-DSH-001, FR-DSH-003, FR-CRT-001, FR-CRT-002, FR-NOT-001 |
| Level / type | Browser / Positive |
| Steps | In Chrome, all through the site: the instructor logs in, starts a course, fills in its details (₹49, one outcome), writes the lesson and submits it; the moderator logs in, opens it from Course review, files it in a subcategory and approves it; a learner logs in, finds it with the header search, opens its page, buys it with UPI (Google Pay) in the test checkout, reads the lesson, opens My learning and the certificate, and downloads the receipt from Purchases. |
| Expected | The builder says it is ready and then submitted; approval publishes it in the chosen subcategory at ₹49; search finds it and its page shows the subtitle and outcome; paying opens the lesson in the player; the course completes and a certificate is issued, linked from My learning, shown on its public page and emailed; the receipt email has the PDF; Purchases shows the order paid by UPI (Google Pay) and its PDF names the course, ₹49.00, the payment details and the watermark. |
| Latest result | Pass (29708 ms) |
| Automated in | tests/e2e/17-end-to-end.test.mjs |
| Addresses visited | `/login` → `/my-learning` → `/instructor` → `/instructor/courses/cmxngjpsc00dr2sqafyvxd36u` → `/login` → `/my-learning` → `/admin/review` → `/admin/review/cmxngjpsc00dr2sqafyvxd36u` → `/login` → `/my-learning` → `/` → `/courses?q=TB+E2E+Testing+Basics` → `/courses/tb-e2e-testing-basics-kmnj84` → `/learn/tb-e2e-testing-basics-kmnj84` → `/learn/tb-e2e-testing-basics-kmnj84?page=nxrn2lg5iyaw` → `/my-learning` → `/certificates/R1MP-VFMG-PAVE` → `/purchases` |
| Evidence | 11 steps, each with a screenshot: [Test_Report.md](Test_Report.md#e2e-01-a-course-from-instructor-to-learner-built-submitted-approved-found-bought-completed-certified-and-receipted) |

### E2E-02 A learner's account from sign-up to deletion: profile, purchase, receipt and their data on the way

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003, FR-ACC-005, FR-ACC-008, FR-PAY-001, FR-PAY-002, FR-DSH-003, FR-NOT-001, NFR-005 |
| Level / type | Browser / Positive |
| Steps | In Chrome: sign up with the emailed code; add a headline and bio on Account; buy Python Essentials 1 by card; download the receipt from Purchases; download my data; delete the account with the password; try to log in again. |
| Expected | Signed in and welcomed on My learning and by email; the profile is saved; the course opens in the player; the receipt PDF shows ₹750.00; the data file has the profile and the purchase and no secrets; the account is deleted, signed out and emailed; logging in again is refused, and the order is kept with the buyer shown as Deleted user. |
| Latest result | Pass (19961 ms) |
| Automated in | tests/e2e/17-end-to-end.test.mjs |
| Addresses visited | `/signup` → `/my-learning` → `/account` → `/courses/python-essentials-1` → `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/purchases` → `/account` → `/account/deleted` → `/login` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#e2e-02-a-learners-account-from-sign-up-to-deletion-profile-purchase-receipt-and-their-data-on-the-way) |

### E2E-03 Unpublishing the course: it leaves the catalog, the learner keeps it, and the instructor gets it back with the reason

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-013, FR-INS-022, FR-DSH-001, FR-DSC-001 |
| Level / type | Browser / Positive |
| Steps | In Chrome, after E2E-01: the moderator opens Admin › Courses and unpublishes the course with a reason; a visitor searches for it and opens its address; the learner opens My learning and the course; the instructor opens it from My courses. |
| Expected | The row shows 1 learner and 1 order; it is unpublished and sent back, and cannot be deleted because someone bought it; search no longer finds it and its page is not found; the learner still has it and it opens in the player; the builder shows the reason, the instructor is notified and learners get no email. |
| Latest result | Pass (21110 ms) |
| Automated in | tests/e2e/17-end-to-end.test.mjs |
| Addresses visited | `/login` → `/my-learning` → `/admin/courses` → `/courses?q=TB%20E2E%20Testing%20Basics` → `/courses/tb-e2e-testing-basics-kmnj84` → `/login` → `/my-learning` → `/learn/tb-e2e-testing-basics-kmnj84` → `/login` → `/my-learning` → `/instructor` → `/instructor/courses/cmxngkqq900eg2sqacqimd7ow` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#e2e-03-unpublishing-the-course-it-leaves-the-catalog-the-learner-keeps-it-and-the-instructor-gets-it-back-with-the-reason) |

## WEB: Web pages (server-rendered)

### WEB-01 The home page is rendered on the server with its main sections

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007, NFR-011 |
| Level / type | Web / Positive |
| Steps | GET / and read the HTML. |
| Expected | 200; the hero heading, "Trending courses" and "Popular skills" sections are in the HTML. |
| Latest result | Pass (991 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-02 The header offers Log in and Sign up to visitors, and an account menu once signed in

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Web / Positive |
| Steps | GET / without a cookie, then with a session cookie. |
| Expected | Visitors see links to /login and /signup; a signed-in person sees their initials and name, and no Log in link. |
| Latest result | Pass (262 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-03 The sign-up, log-in and forgot-password pages render their forms

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004, NFR-011 |
| Level / type | Web / Positive |
| Steps | GET /signup, /login and /forgot-password. |
| Expected | 200 each, with the page heading and an email field. |
| Latest result | Pass (243 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-04 The reset page does not leak the link to other sites

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | Web / Security |
| Steps | GET /reset-password?token=… and read the head. |
| Expected | 200 with <meta name="referrer" content="no-referrer">. |
| Latest result | Pass (54 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-05 My learning sends visitors to log in first

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001 |
| Level / type | Web / Negative |
| Steps | GET /my-learning without a cookie. |
| Expected | 307 to /login?next=/my-learning. |
| Latest result | Pass (115 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-06 My learning greets a signed-in learner

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001 |
| Level / type | Web / Positive |
| Steps | GET /my-learning with a session cookie for a new account; enrol it in a free course; GET /my-learning again. |
| Expected | 200 with "Welcome, <first name>" (not "Welcome back") before enrolling, and "Welcome back, <first name>" after. |
| Latest result | Pass (193 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-07 Signed-in people skip the log-in and sign-up pages

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Web / Positive |
| Steps | GET /login and /signup with a session cookie. |
| Expected | Each redirects to /my-learning. |
| Latest result | Pass (105 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-08 Pages declare their language and title, and form fields have labels

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Web / Positive |
| Steps | GET /, /login, /signup and /forgot-password; check <html lang>, <title>, and that each visible input has a name for screen readers (a <label for>, a wrapping <label>, aria-label or aria-labelledby). |
| Expected | lang="en", a non-empty title, and a name for every visible input. |
| Latest result | Pass (240 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-09 The catalog page lists every published course and its subcategory filter narrows the list

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | Web / Positive |
| Steps | GET /courses and /courses?category=programming-languages&sub=c. |
| Expected | /courses links to every published course and shows the course count; the C page is titled "C courses" and links only to C courses. |
| Latest result | Pass (394 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### WEB-10 A course page shows the FR-DSC-004 content and no made-up ratings

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | Web / Positive |
| Steps | GET /courses/<slug> for a course with no ratings. |
| Expected | The title (also in <title>), subtitle, What you’ll learn, every module in Course content, Requirements, Instructor, the price, "Last updated", and "No ratings yet" instead of stars. |
| Latest result | Pass (408 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### WEB-11 An unknown course address shows the not-found page

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | Web / Negative |
| Steps | GET /courses/no-such-course. |
| Expected | 404. |
| Latest result | Pass (85 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### WEB-12 A search from the header shows its results, or a clear empty state

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002 |
| Level / type | Web / Positive |
| Steps | GET /courses?q=testing and /courses?q=zzzz-no-match. |
| Expected | The first is headed with the search and links to both Python for Testing courses; the second says no courses match and links back to all courses. |
| Latest result | Pass (204 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### WEB-23 A skill link in the footer shows that topic's courses, or "Coming soon" when there are none yet

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-009, FR-DSC-002 |
| Level / type | Web / Positive |
| Steps | Read the home page's "Explore top skills and certifications" links; open /courses?topic=Cloud engineer and /courses?topic=Python; ask the catalog for the topics Java, JavaScript and Data analytics, and for a 101-character topic. |
| Expected | The links ask for their topic; Cloud engineer shows "Coming soon" with a link to all courses and no course; Python lists every Python course; Java finds no JavaScript course; JavaScript finds courses; Data analytics finds only titles with those words; the long topic is refused (400). |
| Latest result | Pass (397 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### WEB-24 A course published into a new category appears in the Explore menu straight away

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001, FR-ADM-002 |
| Level / type | Web / Positive |
| Steps | Publish a course into a new category and subcategory (API-INS-23); open the home page, then the new category's course list. |
| Expected | The Explore menu lists the new category, linking to /courses?category=tb-qa-topic, without a rebuild; its course list offers the new subcategory and lists the course. |
| Latest result | Pass (579 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |

### WEB-13 A course page offers the right action to guests, and links its preview pages

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005 |
| Level / type | Web / Positive |
| Steps | GET a free and a paid course page without a session. |
| Expected | Free: "Log in to enrol for free" with ?next back to the course; paid: "Log in to buy for ₹…" with ?next back to the course; both: "Preview the course" and Preview links to /learn/<slug>?page=<id> for the 5 preview pages. |
| Latest result | Pass (601 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### WEB-14 An enrolled learner sees Continue on the course page and the course in My learning

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001, FR-DSH-002 |
| Level / type | Web / Positive |
| Steps | Enrol a test account, open a page, then GET the course page and /my-learning with its session. |
| Expected | The course page shows the progress and "Continue learning"; My learning lists the course with its progress and a Continue link to /learn/<slug>?page=<last page>. |
| Latest result | Pass (394 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### WEB-15 The learn page frames the course player and opens the page asked for

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-006 |
| Level / type | Web / Positive |
| Steps | GET /learn/<slug>, /learn/<slug>?page=<id>, /learn/<slug>?page=<bad id> and /learn/no-such-course. |
| Expected | A frame with src /learn-player/<slug>/index.html (with #<id> when a valid page is asked for, none for a bad one) under a bar with the course title; 404 for the unknown course. |
| Latest result | Pass (195 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### WEB-16 Log-in and sign-up keep a same-site ?next= and ignore other sites

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Web / Security |
| Steps | GET /login?next=/courses/c-essentials-1, /signup?next=/courses/c-essentials-1 and /login?next=//evil.example. |
| Expected | The link to the other page carries the same next; a next that leads to another site is dropped. |
| Latest result | Pass (139 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### WEB-17 A paid course page offers Buy to learners and Log in to buy to guests

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | Web / Positive |
| Steps | GET a paid course page without a session and as a signed-in learner. |
| Expected | Guest: "Log in to buy for ₹750" linking to log-in with ?next back to the course; learner: an enabled "Buy for ₹750" button; both say how payment works. |
| Latest result | Pass (1087 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### WEB-18 Purchases lists a bought course with its receipt number, and needs a session

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | Web / Positive |
| Steps | GET /purchases as the learner who bought a course, and without a session. |
| Expected | The course, ₹750, how it was paid (UPI (PhonePe)), its receipt number and Paid; without a session, a redirect to /login?next=/purchases. |
| Latest result | Pass (169 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### WEB-19 The instructor dashboard lists an instructor's courses and explains teaching to other learners

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006, FR-ADM-011, FR-INS-001 |
| Level / type | Web / Positive |
| Steps | Open /instructor as the instructor and as a learner. |
| Expected | The instructor sees "My courses" with the test course, its status and its category; the learner sees "Teach on Qademy" and a "Become an instructor" panel that links to Apply to teach. |
| Latest result | Pass (935 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### WEB-20 The course builder opens only for the course's author

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-006 |
| Level / type | Web / Security |
| Steps | Open /instructor/courses/<draft> as the author, a learner, a guest, and for an unknown id. |
| Expected | The author gets the builder (200) with the course title; a learner is sent to /instructor; a guest to log in and back; an unknown id is not found (404). |
| Latest result | Pass (1132 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### WEB-21 The review queue is only for reviewers, and shows the courses waiting and decided

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-ADM-011 |
| Level / type | Web / Security |
| Steps | Open /admin/review as the moderator and the instructor; open /admin/review/<draft> for an unsubmitted draft. |
| Expected | The moderator sees "Course review" with the decided test course; the instructor is sent to /admin; an unsubmitted draft is not found (404). |
| Latest result | Pass (1014 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### WEB-22 Courses and instructors is only for reviewers; an assigned course shows in My courses

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-011 |
| Level / type | Web / Security |
| Steps | Open /admin/courses as the moderator, the instructor and a guest; open /instructor as the instructor after the course was assigned. |
| Expected | The moderator sees "Courses and instructors" with the test course; the instructor is sent to /admin and a guest to the login page; My courses shows its groups in order (Building under progress, Awaiting moderator’s response, Moderator waiting for my response, Published), with the course under Published with Edit course. |
| Latest result | Pass (884 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### WEB-25 An unpublished course opens only for learners enrolled in it, and waits for its instructor in the course builder

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-INS-006, FR-DSH-001, FR-ADM-013, FR-INS-022 |
| Level / type | Web / Security |
| Steps | Open /learn/<course> as the enrolled learner, another learner and a guest; open its course page; open My learning as the learner, /admin/courses as the moderator, and /instructor and the sent-back course in the builder as the instructor. |
| Expected | The enrolled learner gets the player with the course title; others and guests get 404, as does the course page; My learning lists it as no longer in the catalog; Admin › Courses shows it as Unpublished with Publish again; My courses shows it waiting for the instructor, marked unpublished, with the reason; the builder says a reviewer unpublished it and sent it back. |
| Latest result | Pass (1586 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### WEB-26 Every instructor and moderator screen has a Refresh button

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006, FR-ADM-003, FR-ADM-014 |
| Level / type | Web / Positive |
| Steps | Open Admin, Admin › Courses, the review page and a review screen as the moderator; My courses, the course builder and its preview as the instructor; the home page and My learning as a learner. |
| Expected | Each instructor and moderator screen has a Refresh button (which reloads the screen with the latest, saving the builder first); the learner's pages have none. |
| Latest result | Pass (2048 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### WEB-27 A certificate has a public page with a PDF download, linked from My learning

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-002, FR-CRT-001, FR-DSH-001 |
| Level / type | Web / Positive |
| Steps | Open /certificates/<code> as a guest and download the PDF from the site; open an unknown and a malformed code; open My learning as the learner. |
| Expected | The page says the certificate is valid, with the learner, course and code, and a Download PDF link that serves the PDF; unknown codes are 404; My learning links to the certificate. |
| Latest result | Pass (1283 ms) |
| Automated in | tests/e2e/12-certificates.test.mjs |

## UI: Browser journeys in Chrome (with screenshots)

### UI-01 A visitor finds their way around from the home page

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007, NFR-011 |
| Level / type | Browser / Positive |
| Steps | Open / as a visitor; hover Explore; scroll the whole page; click Explore; click the Qademy logo. |
| Expected | The home page shows the header (search, Log in, Sign up), hero and course sections; Explore opens the category menu and then the catalog; the logo returns home. |
| Latest result | Pass (5484 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/` → `/courses` → `/` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-01-a-visitor-finds-their-way-around-from-the-home-page) |

### UI-02 The catalog lists the courses, and topic, level and sort narrow and order the list

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001, FR-DSC-003 |
| Level / type | Browser / Positive |
| Steps | Open /courses; choose the Python subcategory; add the Beginner level; change the sort order. |
| Expected | All imported courses are listed with a count; each filter narrows the count and is kept in the address; the heading names the subcategory. |
| Latest result | Pass (3961 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/courses` → `/courses?category=programming-languages&sub=python` → `/courses?category=programming-languages&sub=python&level=BEGINNER` → `/courses?category=programming-languages&sub=python&level=BEGINNER&sort=newest` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-02-the-catalog-lists-the-courses-and-topic-level-and-sort-narrow-and-order-the-list) |

### UI-03 A course page shows what the course is and costs, and an unknown course is not found

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | Browser / Positive |
| Steps | From /courses?sub=python open Python Essentials 1; read the whole page; open /courses/no-such-course. |
| Expected | Title, subtitle, ₹750, "Log in to buy for ₹750", what the course includes and the syllabus, with no made-up ratings; the unknown address shows the not-found page. |
| Latest result | Pass (4514 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/courses?sub=python` → `/courses/python-essentials-1` → `/courses/no-such-course` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-03-a-course-page-shows-what-the-course-is-and-costs-and-an-unknown-course-is-not-found) |

### UI-04 Searching from the header lists matching courses, or says that none match

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002 |
| Level / type | Browser / Positive |
| Steps | On / type "python" in the header search and press Enter; then search for "zzqxv". |
| Expected | /courses?q=python lists Python Essentials 1; the second search shows "No courses match". |
| Latest result | Pass (4800 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/` → `/courses?q=python` → `/courses?q=zzqxv` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-04-searching-from-the-header-lists-matching-courses-or-says-that-none-match) |

### UI-05 A visitor previews a paid course in the player, and other pages are locked

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005, FR-LRN-006 |
| Level / type | Browser / Positive |
| Steps | On /courses/python-essentials-1 click Preview the course; go to the next page; open a page that is not a free preview. |
| Expected | The player opens marked Preview, free pages open in full, and the other page is replaced by "Buy the course (₹750) to open all … pages". |
| Latest result | Pass (7329 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/courses/python-essentials-1` → `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/learn/python-essentials-1?page=p1-m1-intro` → `/learn/python-essentials-1?page=p1-m1-interpreter` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-05-a-visitor-previews-a-paid-course-in-the-player-and-other-pages-are-locked) |

### UI-06 A visitor signs up through the four steps, and bad input is refused at each step

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003 |
| Level / type | Browser / Positive |
| Steps | On /signup: enter an email and a weak password, then a valid one; enter a wrong code, then the code from the email (Mailpit); enter name and country; create the account without and then with the Terms accepted. |
| Expected | The weak password, wrong code and missing Terms are refused with a message; the right details create the account and open My learning, which says "Welcome, Browser." |
| Latest result | Pass (7500 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/signup` → `/my-learning` |
| Evidence | 9 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-06-a-visitor-signs-up-through-the-four-steps-and-bad-input-is-refused-at-each-step) |

### UI-07 A learner logs in, a wrong password is refused, and logging out ends the session

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Browser / Positive |
| Steps | On /login enter the email, a wrong password, then the right one; open the account menu; log out; open /my-learning. |
| Expected | The wrong password is refused; the right one opens My learning; the account menu shows Log out; after logging out the header offers Log in and /my-learning sends the visitor to log in. |
| Latest result | Pass (7855 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/login` → `/my-learning` → `/` → `/login?next=/my-learning` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-07-a-learner-logs-in-a-wrong-password-is-refused-and-logging-out-ends-the-session) |

### UI-08 A learner resets a forgotten password from the emailed link, and a recent password is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | Browser / Positive |
| Steps | From /login follow "Forgot password?", send the link, open it from the email (Mailpit), try the current password, save a new one, and log in with it. |
| Expected | "Check your email"; the current password is refused as recently used; the new one is saved ("Your password has been changed") and logs in. |
| Latest result | Pass (6824 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/login` → `/forgot-password` → `/reset-password?token=5h4NFThTHIqnr7ft5EhAteAvIdZrTIhJ0urS8LbRfcE` → `/login` → `/my-learning` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-08-a-learner-resets-a-forgotten-password-from-the-emailed-link-and-a-recent-password-is-refused) |

### UI-09 Account pages send visitors to log in and bring them back afterwards

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-DSH-001 |
| Level / type | Browser / Positive |
| Steps | Open /purchases as a visitor and log in; open /my-learning; open /login while signed in. |
| Expected | Log in returns to /purchases (empty for a new account); My learning says "Welcome" with no courses; the log-in page is skipped when signed in. |
| Latest result | Pass (6466 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/login?next=/purchases` → `/purchases` → `/my-learning` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-09-account-pages-send-visitors-to-log-in-and-bring-them-back-afterwards) |

### UI-10 A learner enrols in a free course, reads pages, and continues where they stopped

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001, FR-DSH-002, FR-LRN-004, FR-LRN-006 |
| Level / type | Browser / Positive |
| Steps | Signed in, on /courses/c-essentials-1 (made free for the test) click Enrol for free; read four more pages; reload; open My learning and click Continue; reopen the course page. |
| Expected | The player opens, progress rises above 0% and the page stays in the address after a reload; My learning says "Welcome back" and lists the course with its progress; Continue opens the last page read; the course page says Continue learning. |
| Latest result | Pass (19887 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/courses/c-essentials-1` → `/learn/c-essentials-1` → `/learn/c-essentials-1?page=c1-welcome` → `/learn/c-essentials-1?page=c1-m1-languages` → `/learn/c-essentials-1?page=c1-m1-compile` → `/learn/c-essentials-1?page=c1-m1-first` → `/learn/c-essentials-1?page=c1-m1-errors` → `/my-learning` → `/learn/c-essentials-1?page=c1-m1-errors` → `/courses/c-essentials-1` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-10-a-learner-enrols-in-a-free-course-reads-pages-and-continues-where-they-stopped) |

### UI-11 A learner takes a quiz in the player and the score is kept

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007 |
| Level / type | Browser / Positive |
| Steps | As the learner from UI-10, open the Module 1 Quiz of C Essentials 1, start it, answer every question and submit; open the quiz again. |
| Expected | The quiz shows its questions, time limit and pass mark; after submitting a score is shown and saved, and the quiz page then shows a best score. |
| Latest result | Pass (12131 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/learn/c-essentials-1?page=c1-m1-quiz` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-11-a-learner-takes-a-quiz-in-the-player-and-the-score-is-kept) |

### UI-12 A learner buys a course in the test checkout after a failed attempt, and finds it in Purchases

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-PAY-002 |
| Level / type | Browser / Positive |
| Steps | Log in; on /courses/python-essentials-1 click Buy for ₹750; simulate a failed payment; buy again with UPI (PhonePe) and pay; open the course page, /purchases and /my-learning. |
| Expected | The failed payment shows "did not go through" and enrols nothing; the paid one opens the course (no Preview); the course page says enrolled; Purchases lists the paid order (UPI (PhonePe), receipt) and the failed one. |
| Latest result | Pass (11523 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/login` → `/my-learning` → `/courses/python-essentials-1` → `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/courses/python-essentials-1` → `/purchases` → `/my-learning` |
| Evidence | 8 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-12-a-learner-buys-a-course-in-the-test-checkout-after-a-failed-attempt-and-finds-it-in-purchases) |

### UI-13 The test checkout offers card types and banks, can be cancelled, and pays by net banking

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | Browser / Positive |
| Steps | Signed in, open the checkout for C++ Essentials 1 (₹500); choose card, then net banking; cancel; buy again with net banking (HDFC Bank); open /purchases. |
| Expected | Card types and at least three banks are offered; Cancel closes the checkout without buying; net banking pays and opens the course; Purchases shows "Net banking (HDFC Bank)". |
| Latest result | Pass (6705 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/courses/cpp-essentials-1` → `/learn/cpp-essentials-1` → `/learn/cpp-essentials-1?page=cpp1-welcome` → `/purchases` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-13-the-test-checkout-offers-card-types-and-banks-can-be-cancelled-and-pays-by-net-banking) |

### UI-14 The cart explains that buying several courses at once is coming, staff pages ask a guest to log in, and an unknown certificate is not found

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-CRT-002 |
| Level / type | Browser / Positive |
| Steps | Click the cart in the header; as a guest open /instructor and /admin; open /certificates/ZZZZ-ZZZZ-ZZZZ. |
| Expected | The cart says multi-course checkout is coming soon; /instructor and /admin send a guest to the log-in page and back afterwards; a certificate code that does not exist shows the not-found page. |
| Latest result | Pass (6538 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/` → `/cart` → `/login?next=/instructor` → `/login?next=/admin` → `/certificates/ZZZZ-ZZZZ-ZZZZ` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-14-the-cart-explains-that-buying-several-courses-at-once-is-coming-staff-pages-ask-a-guest-to-log-in-and-an-unknown-certificate-is-not-found) |

### UI-15 The main pages fit a 360 px phone screen without sideways scrolling

| Field | Value |
| --- | --- |
| Requirements | NFR-013 |
| Level / type | Browser / Positive |
| Steps | In a 360 x 760 window open /, /courses, /courses/python-essentials-1, /login and /signup. |
| Expected | Each page is no wider than the screen. |
| Latest result | Pass (9627 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/` → `/courses` → `/courses/python-essentials-1` → `/login` → `/signup` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-15-the-main-pages-fit-a-360-px-phone-screen-without-sideways-scrolling) |

### UI-16 An instructor composes quiz questions: kinds, code in any language, a blank in the code, accepted answers, no time limit and an explanation with examples

| Field | Value |
| --- | --- |
| Requirements | FR-INS-007 |
| Level / type | Browser / Positive |
| Steps | As the instructor open a quiz in the builder: tick No limit; make question 1 a typed blank; use Code ▾ › Other… to add Rust code with ___ in it; give an accepted answer and tick Letter case must match; open the Explanation with + and add a code example with Code ▾. |
| Expected | The preview shows the Rust code with the blank; the explanation opens into the lesson editor with its preview; the draft is saved with a typed blank, the rust code block, the accepted answer, matchCase, 0 minutes and the explanation's code. |
| Latest result | Pass (6962 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/instructor/courses/cmxnggkr7007p2sqal8p5vupo` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-16-an-instructor-composes-quiz-questions-kinds-code-in-any-language-a-blank-in-the-code-accepted-answers-no-time-limit-and-an-explanation-with-examples) |

### UI-17 A learner takes a quiz with every question kind and no time limit, then reviews the answers and runs the examples

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007, FR-LRN-014, FR-LRN-006 |
| Level / type | Browser / Positive |
| Steps | Preview a course whose lesson has JSON, JavaScript and C examples and whose quiz has no time limit and four kinds of question. In the lesson, check a JSON part and run the JavaScript example; take the quiz (picking the blank, typing "Input" where the case must match); submit; review each answer: run the JavaScript example, check the broken JSON and use the data in JavaScript, open Try it yourself, and run an endless loop. |
| Expected | The lesson examples have Run and Check buttons (the JSON part is valid inside { }, the JavaScript prints its result, C says it runs in C and C++ courses only); the quiz says No time limit and shows no Run buttons while it is taken; the picked and typed answers fill the blanks; the score is 3 of 4 (Input is wrong); the review shows each explanation under Why:, runs the JavaScript, locates the JSON mistake (line and column), runs JavaScript on the data, offers Try it yourself in Python, and stops the endless loop after 10 seconds. |
| Latest result | Pass (18601 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/instructor/courses/cmxnggpt0007q2sqa9w22rchm/preview` → `/instructor/courses/cmxnggpt0007q2sqa9w22rchm/preview?page=ujwergyzt2dq` |
| Evidence | 11 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-17-a-learner-takes-a-quiz-with-every-question-kind-and-no-time-limit-then-reviews-the-answers-and-runs-the-examples) |

### UI-18 In a C course a learner runs a C example from a quiz explanation, giving it input

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-014 |
| Level / type | Browser / Positive |
| Steps | Preview a C course whose quiz explanation has a program that reads a number with scanf; take the quiz, review it, open the example, type 7 as input and run it; then break the code and run it again. |
| Expected | The example waits for input instead of running; with 7 it prints "7 squared is 49"; the broken code shows a compile error with its line and column. |
| Latest result | Pass (4131 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/instructor/courses/cmxngh45i007r2sqardjuhdgm/preview` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-18-in-a-c-course-a-learner-runs-a-c-example-from-a-quiz-explanation-giving-it-input) |

### UI-19 A moderator finds courses in ordered groups that open and close, and cannot approve a course with no pages

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-INS-021, FR-ADM-011 |
| Level / type | Browser / Negative |
| Steps | As the moderator open Course review; collapse and expand all groups; open a submitted course whose pages were taken away while it waited. |
| Expected | The groups are Review under progress, Awaiting review, Awaiting instructor's response and Published courses, in that order; Collapse all closes them and Expand all opens them; the course's panel says "A course needs at least one page." and Approve and publish is disabled. |
| Latest result | Pass (5688 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/admin/review` → `/admin/review/cmxngh7d5007s2sqahf7clk7e` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-19-a-moderator-finds-courses-in-ordered-groups-that-open-and-close-and-cannot-approve-a-course-with-no-pages) |

### UI-20 An instructor's courses are grouped in order, and each group opens and closes with + and −

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006 |
| Level / type | Browser / Positive |
| Steps | As the instructor open My courses with a course being built and a course waiting for review; close and open a group with its − and + signs. |
| Expected | The groups are Building under progress, Awaiting moderator's response, Moderator waiting for my response and Published, in that order; the courses are in their groups; − closes a group and + opens it. |
| Latest result | Pass (3532 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/instructor` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-20-an-instructors-courses-are-grouped-in-order-and-each-group-opens-and-closes-with--and-) |

### UI-21 A visitor clicks a skill in the footer: a topic with no courses says Coming soon, a topic with courses lists them

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-009, FR-DSC-002 |
| Level / type | Browser / Positive |
| Steps | On the home page click Cloud engineer under Explore top skills and certifications; go back and click Python. |
| Expected | Cloud engineer opens "Cloud engineer courses" with a Coming soon badge and a link to all courses; Python lists the Python courses. |
| Latest result | Pass (5467 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/` → `/courses?topic=Cloud%20engineer` → `/` → `/courses?topic=Python` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-21-a-visitor-clicks-a-skill-in-the-footer-a-topic-with-no-courses-says-coming-soon-a-topic-with-courses-lists-them) |

### UI-22 Quiz scores kept in the browser count: opening the course sends them, completes it and issues the certificate

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-001, FR-LRN-007, FR-DSH-001 |
| Level / type | Browser / Positive |
| Steps | Enrol a learner in Python Essentials 1 with every lesson done and its quizzes passed only in the browser; open My learning, then the course, then the course again; open it as another learner in the same browser. |
| Expected | My learning says how many quizzes and tests are left; opening the course sends each saved score once, completes the course, issues the certificate and emails it; the other learner gets none of those scores. |
| Latest result | Pass (13170 ms) |
| Automated in | tests/e2e/12-certificates.test.mjs |

### UI-23 Sign up with LinkedIn, accept the Terms, and log in with LinkedIn again

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-002, FR-ACC-001 |
| Level / type | Browser / Positive |
| Steps | Open Sign up and choose LinkedIn; fill in the test sign-in page; on the finish page create the account without and then with the Terms; sign out, open Log in after a cancelled sign-in and continue with LinkedIn. |
| Expected | Three provider buttons; the finish page shows the LinkedIn email and name and requires the Terms; the account opens on My learning; Log in explains the cancelled sign-in, and LinkedIn signs straight in. |
| Latest result | Pass (12272 ms) |
| Automated in | tests/e2e/13-social-login.test.mjs |
| Addresses visited | `/signup` → `/auth/oauth/test/authorize?provider=linkedin&state=n9sUEmsAH1apxknW8XocJ1EveGy6rZLc&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Foauth%2Flinkedin%2Fcallback` → `/signup/social` → `/my-learning` → `/login?oauth_error=CANCELLED` → `/auth/oauth/test/authorize?provider=linkedin&state=-cuy5tolQf8rXGb-JML_rKf21EHGks37&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Foauth%2Flinkedin%2Fcallback` → `/my-learning` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-23-sign-up-with-linkedin-accept-the-terms-and-log-in-with-linkedin-again) |

### UI-24 Open Account, download your data, and delete the account

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-008 |
| Level / type | Browser / Positive |
| Steps | Signed in with some learning: open Account from the account menu; Download my data; Delete my account without ticking the box, then with a wrong password, then with the password; open Account again. |
| Expected | The page shows the details; the download is a JSON file with the account and course; the unticked box and the wrong password are refused; the right password lands on "Your account has been deleted" signed out; Account then asks to log in. |
| Latest result | Pass (10236 ms) |
| Automated in | tests/e2e/14-account.test.mjs |
| Addresses visited | `/my-learning` → `/account` → `/account/deleted` → `/login?next=/account` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-24-open-account-download-your-data-and-delete-the-account) |

### UI-25 Edit the profile: upload a photo, fill in headline, bio and interests, and remove the photo

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-005 |
| Level / type | Browser / Positive |
| Steps | Open Account; upload a photo; choose a text file; save a 61-character headline; fill in name, headline, bio, a suggested and a typed interest and save; reload; open the account menu; remove the photo. |
| Expected | The photo shows on the page and in the header; the text file is refused; the long headline is refused; the profile is saved and kept after reloading, with the new name in the menu; removing the photo brings back the initials. |
| Latest result | Pass (9952 ms) |
| Automated in | tests/e2e/15-profile.test.mjs |
| Addresses visited | `/account` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-25-edit-the-profile-upload-a-photo-fill-in-headline-bio-and-interests-and-remove-the-photo) |

### UI-26 Download a receipt from Purchases

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-003 |
| Level / type | Browser / Positive |
| Steps | Buy a course in the test checkout, open Purchases and download the receipt. |
| Expected | Purchases lists the order with a Receipt (PDF) link; the download is a PDF named after the receipt number. |
| Latest result | Pass (4591 ms) |
| Automated in | tests/e2e/16-invoices.test.mjs |
| Addresses visited | `/purchases` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-26-download-a-receipt-from-purchases) |

### UI-27 Watch an HLS lesson video: play, pause, quality 1080p and 360p, speed 0.5x to 2x, captions in two languages, keyboard seeking and volume, full screen

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-001, NFR-012 |
| Level / type | Browser / Positive |
| Steps | As an enrolled learner, open the stream lesson; play and pause; choose 1080p, 360p and Auto; set 2x, press <, set 0.5x; turn on English then Hindi captions and press C twice; press 0, →, ←, 5, M twice, ↓, Space twice; go full screen with the button and leave with F. |
| Expected | Qademy's controls replace the browser's, with Auto (naming the quality it plays), 1080p, 720p, 360p, seven speeds and Captions off, English, हिन्दी; the video plays and pauses; the picture switches to 1080 and 360 lines; the speed follows; the English caption shows over the picture, then Hindi, off and back; each key seeks, mutes, changes the volume or plays as labelled; full screen opens and closes; the speed and captions are remembered; no console errors. |
| Latest result | Pass (9195 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/learn/tb-vid-player?page=iwwxt076ldqv` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-27-watch-an-hls-lesson-video-play-pause-quality-1080p-and-360p-speed-05x-to-2x-captions-in-two-languages-keyboard-seeking-and-volume-full-screen) |

### UI-28 An MP4 lesson video plays in the same player and carries on where the learner stopped; YouTube keeps its own player

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-001, FR-LRN-002 |
| Level / type | Browser / Positive |
| Steps | Open the MP4 lesson, play it, stop at 0:03 and reload the page; open the YouTube lesson. |
| Expected | No quality or captions menu for a single file without captions; it plays; after reloading it is back at 0:03; the YouTube lesson shows YouTube's embedded player, allowed to go full screen. |
| Latest result | Pass (11153 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/learn/tb-vid-player?page=ghqa8j76rrwv` → `/learn/tb-vid-player?page=qrrhq1nkjdvv` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-28-an-mp4-lesson-video-plays-in-the-same-player-and-carries-on-where-the-learner-stopped-youtube-keeps-its-own-player) |

### UI-29 An instructor adds a hosted video and its captions to a page in the course builder

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004, FR-LRN-001 |
| Level / type | Browser / Positive |
| Steps | As the instructor, start a course; type a plain-http .mov address as the video; type an HLS stream address; add captions with a language code and file address but no name; add the name; change the video to a YouTube link. |
| Expected | The .mov address is flagged and no Captions section shows; the stream shows the Captions section; the half-filled row says the name is missing; once complete the draft is saved with the video and its English captions; with YouTube the Captions section goes. |
| Latest result | Pass (7085 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/instructor` → `/instructor/courses/cmxnglmn800f92sqax7ojdjw2` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-29-an-instructor-adds-a-hosted-video-and-its-captions-to-a-page-in-the-course-builder) |

### UI-30 A support admin finds an account, suspends it with a reason, reactivates it and deletes it in Admin › Users

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001 |
| Level / type | Browser / Positive |
| Steps | As support, open Admin and then Users; search for a throwaway learner; open the account; suspend with a short reason, then a proper one; reactivate; start deleting without typing DELETE, then type it; open the deleted list. |
| Expected | The admin home shows the Users card; the search finds the learner; the account page shows its details and actions; the short reason is flagged; the account shows Suspended with the reason and a history entry; reactivating shows Active; deleting asks for DELETE and then shows Deleted, "Deleted user" and its history; the Deleted filter lists it. |
| Latest result | Pass (8192 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |
| Addresses visited | `/admin` → `/admin/users` → `/admin/users?q=tb-usr-ui-mxnglrnq-0cb6%40qademy.test&status=current&role=any` → `/admin/users/cmxnglx7k00gb2sqamoe3gxzb` → `/admin/users?status=deleted&q=cmxnglx7k00gb2sqamoe3gxzb` |
| Evidence | 9 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-30-a-support-admin-finds-an-account-suspends-it-with-a-reason-reactivates-it-and-deletes-it-in-admin--users) |

### UI-31 A suspended learner is told at log-in that the account is suspended; a staff account cannot be changed by support

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ACC-001, FR-ADM-011 |
| Level / type | Browser / Negative |
| Steps | Suspend a throwaway learner through the API, then log in as them in the browser. As support, open the content moderator test account. |
| Expected | The log-in page shows "This account is suspended…" under the password. The moderator's page shows the account but no actions, only "Only a super admin can change, suspend or delete a staff account." |
| Latest result | Pass (3980 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |
| Addresses visited | `/login` → `/admin/users/cmxmlbxrs0006zcqaawsgyg8v` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-31-a-suspended-learner-is-told-at-log-in-that-the-account-is-suspended-a-staff-account-cannot-be-changed-by-support) |

### UI-32 Support edits an account's name and instructor role; a super admin gives it an admin role

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011 |
| Level / type | Browser / Positive |
| Steps | As support, open an account and Edit details and roles; save a blank name; rename it, tick Instructor and add a note. As a super admin, choose Content moderator as the admin role and save. |
| Expected | Support sees no admin role field, only that a super admin gives roles; the blank name is flagged; the save shows the new name, "Learner, Instructor" and the note in the history. The super admin's save shows "Learner, Instructor, Content moderator". |
| Latest result | Pass (4550 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |
| Addresses visited | `/admin/users/cmxngmat600i22sqaj3gyeyip` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-32-support-edits-an-accounts-name-and-instructor-role-a-super-admin-gives-it-an-admin-role) |

### UI-33 Support ticks accounts in the list and suspends or deletes them together

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001 |
| Level / type | Browser / Positive |
| Steps | As support, search for three throwaway accounts (one of them staff); tick all; suspend without a reason, then with one; tick two and delete them, first without typing DELETE. |
| Expected | The bar shows "3 chosen"; a missing reason is flagged; the result says 2 of 3 changed and the staff account was skipped with why; the rows show Suspended. Deleting asks for DELETE, then says 2 of 2 changed and the list has 1 account. |
| Latest result | Pass (4805 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |
| Addresses visited | `/admin/users?q=Bulk0b0aeb` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-33-support-ticks-accounts-in-the-list-and-suspends-or-deletes-them-together) |

### UI-34 A super admin filters the audit log, opens an entry and downloads it as CSV; support cannot open it

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-012, FR-ADM-011 |
| Level / type | Browser / Positive |
| Steps | Suspend a throwaway account. As a super admin, open Admin › Audit log; filter by "Account suspended" and the account id; open the entry; download the CSV. As support, open /admin/audit. |
| Expected | One entry; opening it shows the reason and the values before and after; the download is qademy-audit-log-<date>.csv. Support is sent to Admin, which has no Audit log card. |
| Latest result | Pass (6160 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |
| Addresses visited | `/admin` → `/admin/audit` → `/admin/audit?action=user.suspend&actor=&target=cmxngmi1900io2sqanfbzjm9e&from=&to=` → `/admin` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-34-a-super-admin-filters-the-audit-log-opens-an-entry-and-downloads-it-as-csv-support-cannot-open-it) |

### UI-35 A learner opens Teach on Qademy, applies with the Instructor Terms and a bank account, and lands in the course builder

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001 |
| Level / type | Browser / Positive |
| Steps | As a new learner, open /instructor; follow Apply to teach; submit the empty form; tick the terms and give a bank account with the second number mistyped; correct it and submit. |
| Expected | Teach on Qademy offers Apply to teach and the terms; the empty form lists the terms, name, account number and IFSC; the mistyped number is flagged; then My courses opens with a welcome and a Payout details link. |
| Latest result | Pass (4782 ms) |
| Automated in | tests/e2e/20-instructor-apply.test.mjs |
| Addresses visited | `/instructor` → `/instructor/apply` → `/instructor?welcome=1` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-35-a-learner-opens-teach-on-qademy-applies-with-the-instructor-terms-and-a-bank-account-and-lands-in-the-course-builder) |

### UI-36 An instructor sees where payouts go and changes them to a UPI ID; an instructor made by an admin is asked for payout details

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001 |
| Level / type | Browser / Positive |
| Steps | As the instructor from UI-35, open Payout details, choose Change payout details, switch to UPI and save. As an instructor made by support, open My courses and follow the prompt. |
| Expected | The page shows the masked bank account and that the identity and tax check is not done; after saving it shows "Saved" and the UPI ID masked. The admin-made instructor sees "Add payout details", which opens the form with the Instructor Terms. |
| Latest result | Pass (4713 ms) |
| Automated in | tests/e2e/20-instructor-apply.test.mjs |
| Addresses visited | `/instructor/payout` → `/instructor/payout?saved=1` → `/instructor` → `/instructor/payout` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-36-an-instructor-sees-where-payouts-go-and-changes-them-to-a-upi-id-an-instructor-made-by-an-admin-is-asked-for-payout-details) |

### UI-37 An instructor opens and closes the modules and lessons of the course outline, one at a time or all at once

| Field | Value |
| --- | --- |
| Requirements | FR-INS-024 |
| Level / type | Browser / Positive |
| Steps | As the instructor open a course with two modules (Module One: lessons of 1 and 2 pages; Module Two: one lesson) in the builder. Close lesson 1.2, then Module One, and open Module One again; close Module Two and open it from its summary line; use Collapse all, then Expand all; close lesson 1.1, then select a page of lesson 1.1 by adding a page to it after Expand all. |
| Expected | Every module and lesson starts open, with Expand all disabled. A closed lesson shows "2 pages" in place of its pages, and a closed module "2 lessons · 3 pages"; each toggle says whether it is open (aria-expanded). Lesson 1.2 stays closed when its module is closed and opened again. Clicking a summary opens it. Collapse all closes every module and lesson and is then disabled; Expand all opens them all. Adding a page selects it and its lesson opens. |
| Latest result | Pass (5398 ms) |
| Automated in | tests/e2e/21-builder-outline.test.mjs |
| Addresses visited | `/instructor/courses/cmxngmy0l00jq2sqacma703qj` |
| Evidence | 8 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-37-an-instructor-opens-and-closes-the-modules-and-lessons-of-the-course-outline-one-at-a-time-or-all-at-once) |

### UI-38 Locking a module hides its lessons: closed when locked, open when unlocked, also by undo and redo and after a reload

| Field | Value |
| --- | --- |
| Requirements | FR-INS-024 |
| Level / type | Browser / Positive |
| Steps | As the instructor, in the same course: lock Module One with its padlock; open it with + and look at lesson 1.1's title; unlock it; undo, then redo; lock it again, save and reload the builder. Lock lesson 2.1 on its own. |
| Expected | Locking Module One closes it and its summary reads "Locked · 2 lessons · 3 pages"; + opens it read-only (the lesson titles are disabled); unlocking opens it; undo locks and closes it again, redo unlocks and opens it. After saving, the draft has Module One locked, and after the reload it starts closed while Module Two is open. A lesson locked on its own stays open, with its title disabled. |
| Latest result | Pass (6524 ms) |
| Automated in | tests/e2e/21-builder-outline.test.mjs |
| Addresses visited | `/instructor/courses/cmxngn1rj00jr2sqa5rjwhnwz` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-38-locking-a-module-hides-its-lessons-closed-when-locked-open-when-unlocked-also-by-undo-and-redo-and-after-a-reload) |

### UI-39 An instructor adds a file to a page in the builder; an enrolled learner sees it under Downloads in the player and downloads it

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-005, FR-INS-004 |
| Level / type | Browser / Positive |
| Steps | As the instructor, open a draft in the builder; in the page's Downloads section choose tool.exe, then "Lesson notes.pdf"; rename it "Lesson 1 notes.pdf" and save. As the learner enrolled in API-RES-03, open its code page in the player and click its download. |
| Expected | The .exe is refused in the page, naming the kinds of file that can be added. The PDF is listed with its name, type and size; after saving, the draft has it under its new name. The player shows a Downloads box under the page with greet.py ("PY, … B"); clicking it downloads greet.py with the uploaded contents. |
| Latest result | Pass (7186 ms) |
| Automated in | tests/e2e/22-lecture-resources.test.mjs |
| Addresses visited | `/instructor/courses/cmxngnawu00kb2sqa4q289306` → `/learn/tb-res-course?page=pu2ml5i59arr` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-39-an-instructor-adds-a-file-to-a-page-in-the-builder-an-enrolled-learner-sees-it-under-downloads-in-the-player-and-downloads-it) |

### UI-40 A visitor chooses System, Light or Dark, also from the course player page; the choice is kept, applied before the page shows, and followed by the player at once

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-013 |
| Level / type | Browser / Positive |
| Steps | With the device in light mode open the home page, then switch the device to dark. Open the theme menu, choose Light, then Dark, and reload with the device light. On a 360 px screen choose System in the footer. As the learner open a course in the player with the site dark; choose Light in the player page's top bar; open the player's own theme menu and choose Dark; save Sepia as the player's theme the old way and reload; choose System in the player's menu and switch the device between light and dark. |
| Expected | System follows the device as it changes, with no cookie. Light and Dark are saved in the qademy-theme cookie and change the colours at once; after a reload the page is dark from the first paint (the script in <head> sets it; the server sends light) and shows the light logo. On a phone the theme menu is in the footer; System forgets the choice. The player is Midnight with the site dark. The player page's top bar has the theme menu, and choosing Light there turns the player light at once, without reloading it. The player's own theme menu offers System, Light and Dark (not the package's five themes), opens on the current choice, and choosing Dark there turns the player, the page around it and the top-bar menu dark, saved as the site theme; the menu closes and focus returns to its button. An old player theme (Sepia) is replaced by the site theme, and System in the player follows the device. |
| Latest result | Pass (14526 ms) |
| Automated in | tests/e2e/23-accessibility.test.mjs |
| Addresses visited | `/` → `/learn/python-essentials-2` |
| Evidence | 9 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-40-a-visitor-chooses-system-light-or-dark-also-from-the-course-player-page-the-choice-is-kept-applied-before-the-page-shows-and-followed-by-the-player-at-once) |

### UI-41 Keyboard users skip to the content, use the theme menu with the arrows and Escape, and Tab past the player's Prev on the first page

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-013 |
| Level / type | Browser / Positive |
| Steps | As the learner open My learning and press Tab, then Enter, then Tab. Focus the theme button: Down, Down, End, Down, Escape; then Enter, Up, Enter. Open a course in the player on its first page and go to the next. |
| Expected | The first Tab shows "Skip to main content" at the top; Enter moves focus to the main content and the next Tab stays there. Down opens the menu on the checked item (System); arrows and End move and wrap; Escape closes it and focus returns to the button; Enter chooses Dark. The focus ring is light teal in the dark theme. Prev on the first page is aria-disabled and out of the Tab order; on the second page it works again. |
| Latest result | Pass (6117 ms) |
| Automated in | tests/e2e/23-accessibility.test.mjs |
| Addresses visited | `/my-learning` → `/my-learning#main` → `/learn/python-essentials-2` → `/learn/python-essentials-2?page=p2-m1-intro` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-41-keyboard-users-skip-to-the-content-use-the-theme-menu-with-the-arrows-and-escape-and-tab-past-the-players-prev-on-the-first-page) |

### UI-42 No WCAG 2.1 A or AA problems (axe-core) on the main pages of every role in both themes, and no sideways scrolling at 320 px

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-013, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In the light and the dark theme, run axe-core (WCAG 2.0 and 2.1, A and AA) on 17 pages: the home, catalog, course, log-in, sign-up and forgot-password pages; the learner's My learning, account, purchases and cart; the instructor's dashboard, payout details and a draft in the builder; the moderator's review, courses, users and a user's account; with the theme, Explore and account menus and the checkout open; and inside the course player. Then open the 17 pages 320 px wide. |
| Expected | axe-core finds no problem anywhere, in either theme (contrast, names and labels, roles, landmarks and the rest). At 320 px no page scrolls sideways; wide tables scroll in their own box. |
| Latest result | Pass (79248 ms) |
| Automated in | tests/e2e/23-accessibility.test.mjs |
| Addresses visited | `/` → `/courses` → `/courses/python-essentials-2` → `/login` → `/signup` → `/forgot-password` → `/my-learning` → `/account` → `/purchases` → `/cart` → `/instructor` → `/instructor/payout` → `/instructor/courses/cmxngnk8600kg2sqapx5pwpn9` → `/admin/review` → `/admin/courses` → `/admin` → `/` → `/courses/python-essentials-2` → `/learn/python-essentials-2` → `/` → `/courses` → `/courses/python-essentials-2` → `/login` → `/signup` → `/forgot-password` → `/my-learning` → `/account` → `/purchases` → `/cart` → `/instructor` → `/instructor/payout` → `/instructor/courses/cmxngnk8600kg2sqapx5pwpn9` → `/admin/review` → `/admin/courses` → `/admin` → `/` → `/courses/python-essentials-2` → `/learn/python-essentials-2` → `/learn/python-essentials-2?page=p2-welcome` → `/` → `/courses` → `/courses/python-essentials-2` → `/login` → `/signup` → `/forgot-password` → `/my-learning` → `/account` → `/purchases` → `/cart` → `/instructor` → `/instructor/payout` → `/instructor/courses/cmxngnk8600kg2sqapx5pwpn9` → `/admin/review` → `/admin/courses` → `/admin` → `/purchases` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-42-no-wcag-21-a-or-aa-problems-axe-core-on-the-main-pages-of-every-role-in-both-themes-and-no-sideways-scrolling-at-320-px) |
