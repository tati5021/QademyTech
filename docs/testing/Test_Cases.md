# Qademy test cases

The test bed in `tests/`: every test case, the FRD requirements it verifies, its steps, expected result and latest result. Generated from `tests/test-cases.mjs` on 2026-12-27 11:10:55 UTC; edit the catalog, not this file.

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
| Expected | Format scrypt$16384$8$5$<salt>$<hash>, with a 16-byte salt and 64-byte hash. |
| Latest result | Pass (184 ms) |
| Automated in | tests/unit/password-hash.test.mjs |

### UT-HSH-02 The same password hashes differently each time

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Hash the same password twice. |
| Expected | The two stored values differ (random salt) and both verify. |
| Latest result | Pass (565 ms) |
| Automated in | tests/unit/password-hash.test.mjs |

### UT-HSH-03 Only the exact password verifies

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | Unit / Negative |
| Steps | Verify the right password, a different one and the same one in a different case. |
| Expected | True for the right password only. |
| Latest result | Pass (957 ms) |
| Automated in | tests/unit/password-hash.test.mjs |

### UT-HSH-04 Damaged or unknown stored values never verify

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Verify against an empty string, a bcrypt-style value and a hash with a changed character. |
| Expected | False each time, without throwing. |
| Latest result | Pass (372 ms) |
| Automated in | tests/unit/password-hash.test.mjs |

### UT-HSH-05 Hashes made with the older, cheaper settings still verify, are marked for renewal, and take as long on a wrong password

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Make a hash with p=1; verify the right and a wrong password; ask needsRehash about it and a new hash; time a wrong password on both, 5 times each. |
| Expected | The right password verifies and the wrong one does not; only the old hash needs renewing; the fastest times are within a factor of 1.7. |
| Latest result | Pass (2571 ms) |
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
| Latest result | Pass (1 ms) |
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
| Latest result | Pass (41 ms) |
| Automated in | tests/unit/lesson-markdown.test.mjs |

### UT-LES-02 Lesson text supports superscript (x^2^) and subscript (H~2~O)

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Unit / Positive |
| Steps | Render x^2^, H~2~O, a superscript with spaces, subscript inside bold, ~~strikethrough~~, a lone ^ or ~, and ^ inside code. |
| Expected | <sup> and <sub> where marked; ~~text~~ stays strikethrough; lone marks, marks next to a space and code are unchanged. |
| Latest result | Pass (3 ms) |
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
| Latest result | Pass (2 ms) |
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
| Latest result | Pass (1 ms) |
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
| Latest result | Pass (32 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-11 Modules, lessons and pages move to any place in the outline, also into another lesson or module

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002 |
| Level / type | Unit / Positive |
| Steps | Move pages within a lesson and to a lesson of another module, lessons between modules and a module to the top; move an item to where it is, to places that do not exist, and one step at a time. |
| Expected | Each item lands at the place given and takes its contents along; moving to the same place or to one that does not exist changes nothing; steps go through the lesson, then into the next lesson and module, and stop at the ends of the course. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-12 Locked items keep their place in the outline, take nothing in, and a full lesson takes no more pages

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-024 |
| Level / type | Unit / Negative |
| Steps | With a locked module, then a locked lesson, try to move them, move something out of or into them, and move other items so that they would shift; move a page into a lesson of 60 pages. |
| Expected | Each move is refused with the reason and changes nothing. Moves that leave the locked items where they are still work, as does moving inside a full lesson. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-13 A promo video needs a video address, and a thumbnail is only ever a picture uploaded to Qademy

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, NFR-004 |
| Level / type | Unit / Negative |
| Steps | draftProblems with no promo video, YouTube, Vimeo, MP4, stream and uploaded addresses, then with other addresses; match thumbnail addresses, real and made up. |
| Expected | No promo video is fine; every video address is accepted; anything else is named as a problem to fix before submitting. Only /media/courses/<file>.webp is a thumbnail address. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

### UT-BLD-14 Free previews are the first pages, plus or minus the pages chosen one by one

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004, FR-DSC-005 |
| Level / type | Unit / Positive |
| Steps | For a course of four pages with the first two free, mark the last page free and the first one not; change the number; move the marked page; undo the choices; save pages with other values. |
| Expected | Pages 2 and 4 are free. A choice stays with its page when the number changes or the page moves, and disappears when it says the same as the number. Only true and false are saved. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/course-builder.test.mjs |

## UT-CRT: Certificate codes and PDFs (unit)

### UT-CRT-01 Certificate codes are unique and unambiguous, and any name can go on a certificate PDF

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-001, FR-CRT-002 |
| Level / type | Unit / Positive |
| Steps | Make 2,000 certificate codes; clean names with typographic marks and accents for the PDF; draw a certificate with names and a title in Hindi, Tamil and Urdu. |
| Expected | No repeats, every code like 7K3M-9P2X-WT4R without I, L, O or U; quotes and dashes become plain, accents stay, and names and titles in other scripts are printed as they are written. |
| Latest result | Pass (1127 ms) |
| Automated in | tests/unit/certificates.test.mjs |

## UT-INV: GST and invoice PDFs (unit)

### UT-INV-01 GST is taken out of GST-inclusive prices exactly, by financial year, with valid numbers and amounts in words

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004 |
| Level / type | Unit / Positive |
| Steps | Split ₹499 and every 37th amount up to ₹3,000 at 18%, and ₹499 at 0%; find the financial year either side of midnight on 1 April (India time); make invoice numbers; check GSTINs; write amounts in words. |
| Expected | ₹499 is 422.88 taxable + 38.06 CGST + 38.06 SGST; the parts always add up to the price, CGST and SGST differ by at most a paisa and GST is 18% of the taxable value; the year turns at midnight India time; numbers are at most 16 characters; malformed GSTINs are refused; words use lakh and crore. |
| Latest result | Pass (41 ms) |
| Automated in | tests/unit/invoices.test.mjs |

### UT-INV-02 With a GSTIN a paid order gets a numbered tax invoice PDF; without one, a receipt with no GST

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004, FR-DSH-003 |
| Level / type | Unit / Positive |
| Steps | Issue the invoice of a two-course ₹998 order with seller name, address, state and GSTIN set; issue another; draw the PDF with the Razorpay payment details; issue it again with a malformed GSTIN and draw it with a name in another script and a partly refunded test-checkout payment with no recorded detail and a long payment ID. |
| Expected | Tax invoice QA/26-27/00041 then 00042; state code 29 from the GSTIN and Karnataka as the place of supply; 845.76 taxable + 76.12 + 76.12; the PDF shows the title, number, GSTIN, buyer, CGST 9%, totals, amount in words, wrapping long titles, a PAID badge, qademy.tech repeated across the page as a watermark, a footer, and Payment details: status, paid on (India time), amount, method, payment ID, gateway order ID and Razorpay. Without a valid GSTIN: a receipt with no GST lines and no number taken; a name in another script is printed as it is written; the payment shows as partly refunded, by net banking, through the test checkout (no real payment), with the whole payment ID. |
| Latest result | Pass (282 ms) |
| Automated in | tests/unit/invoices.test.mjs |

### UT-INV-03 The GST rate and SAC come from the settings, numbers run per financial year, and an issued invoice never changes

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004 |
| Level / type | Unit / Positive |
| Steps | Issue a ₹499 invoice with GST_RATE_PCT=5 and INVOICE_SAC=998431; read the settings with the rate missing, blank, not a number, negative or above 28, with 0, with a blank SAC, and with a lower-case GSTIN with spaces and no legal name; issue invoices paid either side of midnight on 1 April (India time) and one paid earlier after them; draw an issued invoice before and after changing the seller settings. |
| Expected | 5%: 475.24 taxable + 11.88 + 11.88 under SAC 998431, shown as CGST 2.5% and SGST 2.5%; any unusable rate means 18% and an explicit 0 is kept; a blank SAC means 999293; the GSTIN is cleaned up and the seller is called Qademy. Numbers go QA/26-27/00001, 00002, then QA/27-28/00001, 00002, and the earlier-paid one takes QA/26-27/00003, dated when paid. The PDF of the issued invoice is identical after the settings change and still shows the old seller and 9%. |
| Latest result | Pass (28 ms) |
| Automated in | tests/unit/invoices.test.mjs |

### UT-INV-04 The invoice PDF is the same file every time, one A4 page, with a faint qademy.tech watermark at 35 degrees all over it

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004, FR-DSH-003 |
| Level / type | Unit / Positive |
| Steps | Draw the same tax invoice with its payment details twice; read the PDF's pages, size, title and dates, its transparency settings and where each qademy.tech is drawn; draw the receipt for the same order. |
| Expected | The two files are byte for byte the same and under 50 KB; one A4 portrait page titled "Tax invoice QA/26-27/00001", created and modified at the payment time; a 7.5% opacity setting; 40 to 100 copies of qademy.tech turned 35 degrees, at least 5 in each quarter of the page, all drawn after the footer so no box hides them, besides the level one in the header or footer; the receipt has as many copies. |
| Latest result | Pass (44 ms) |
| Automated in | tests/unit/invoices.test.mjs |

### UT-INV-05 An invoice for many courses goes on over more pages

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004, FR-PAY-001 |
| Level / type | Unit / Positive |
| Steps | Draw tax invoices and receipts with 1 to 20 courses with long titles, and read their text and page counts. |
| Expected | One course fits one page; every course, the total, the payment details and the notes are there for every count; longer ones have numbered pages headed with the invoice number. |
| Latest result | Pass (231 ms) |
| Automated in | tests/unit/invoices.test.mjs |

## UT-PDF: Course languages in PDFs (unit)

### UT-PDF-01 PDFs can print every language a course can be taught in

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004, FR-INS-019, FR-CRT-001 |
| Level / type | Unit / Positive |
| Steps | Print a course title in each of the 20 course languages, in regular and bold; then names with other Latin and Russian letters, the rupee sign, an emoji and plain English. |
| Expected | Every title is in the PDF as it is written, with no question marks, in files under 40 KB because only the letters used are put in. An emoji becomes ? and the PDF is still made. Plain English needs no extra font. |
| Latest result | Pass (189 ms) |
| Automated in | tests/unit/pdf-languages.test.mjs |

### UT-PDF-02 Letters in PDFs are joined and placed as each script needs, and Urdu and Arabic run from right to left

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004, FR-INS-019, FR-CRT-001 |
| Level / type | Unit / Positive |
| Steps | Print a Hindi conjunct, a Tamil vowel with parts on both sides, Urdu, and an Urdu title with an English word; read the font put into the file; print the same text twice. |
| Expected | The conjunct is one shape and the Tamil vowel has its part on each side; Urdu is drawn from the right, with the English word in its place; the font in the file is complete and small; the two files are identical. |
| Latest result | Pass (25 ms) |
| Automated in | tests/unit/pdf-languages.test.mjs |

### UT-PDF-03 Long titles in every language wrap inside their column in PDFs

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004, FR-INS-019 |
| Level / type | Unit / Boundary |
| Steps | Wrap long titles in the 20 languages, Chinese without spaces, a word longer than the line and an Urdu title with an English word. |
| Expected | Every line fits and nothing is lost; Chinese breaks between characters but not before a full stop; the long word goes on over the next line; the second Urdu line stays right to left. |
| Latest result | Pass (55 ms) |
| Automated in | tests/unit/pdf-languages.test.mjs |

## UT-CHK: The quality checklist of course reviews (unit)

### UT-CHK-01 The quality checklist: which points apply, when a course can be approved or sent back, and the reason the instructor gets

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004 |
| Level / type | Unit / Positive |
| Steps | Work out the points for reading, code, lab and quiz courses; check complete, incomplete and needs-changes checklists; check reasons with and without a note. |
| Expected | Only a course without code, labs or quizzes skips that point; approval needs every point OK; sending back needs a note or explained points; the reason is the note followed by the points. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/review-checklist.test.mjs |

### UT-CHK-02 A checklist from outside is checked, and is reset when a course is submitted again or withdrawn

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004 |
| Level / type | Unit / Negative |
| Steps | Parse unknown points, wrong values, notes that are not text or too long; reset a decided checklist for a new submission and for a withdrawal. |
| Expected | Each bad checklist is refused with the reason; a new submission keeps only what was asked for last time, and a withdrawal drops the half-finished review. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/review-checklist.test.mjs |

## UT-SHR: Revenue share rules (unit)

### UT-SHR-01 A sale is split into GST, the instructor's share and Qademy's, which always add up to the price

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007 |
| Level / type | Unit / Positive |
| Steps | Split ₹1,180 with 18% GST at 50%, and prices from 1 paisa to ₹2,000 at 0, 33, 50, 97 and 100%. |
| Expected | ₹180 GST, ₹500 and ₹500; every split adds up to the price, to the nearest paisa, with no negative part. |
| Latest result | Pass (7 ms) |
| Automated in | tests/unit/revenue-share.test.mjs |

### UT-SHR-02 The share depends on the kind of sale, and an agreed share replaces the standard one only

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007 |
| Level / type | Unit / Positive |
| Steps | Read the default shares; work out the share of standard, coupon and affiliate sales with and without an agreed share (also 0%); check good and bad percentages. |
| Expected | The defaults are 33, 70 and 50%. The agreed share is used for standard sales only. Only whole numbers from 0 to 100 are accepted. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/revenue-share.test.mjs |

### UT-SHR-03 Each course of an order is split after its own GST, by its own instructor's share

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007, FR-PAY-004 |
| Level / type | Unit / Positive |
| Steps | Record the splits of an order with GST for three courses: one on the standard share, one with an agreed share and one of Qademy's own. |
| Expected | Each course keeps its GST, its instructor, the percentage and both parts; Qademy's own course has no instructor and is all Qademy's. |
| Latest result | Pass (679 ms) |
| Automated in | tests/unit/revenue-share.test.mjs |

### UT-SHR-04 The launch shares in rupees: a course sold at ₹1,180 with 18% GST

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007 |
| Level / type | Unit / Positive |
| Steps | Split ₹1,180 (₹180 GST) with the launch shares as a standard, coupon and affiliate sale, and with a share of 45% agreed with the instructor. |
| Expected | Instructor and Qademy get ₹330 and ₹670 (standard), ₹700 and ₹300 (coupon), ₹500 and ₹500 (affiliate), ₹450 and ₹550 (agreed). |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/revenue-share.test.mjs |

## UT-ERN: Instructor earnings and statements (unit)

### UT-ERN-01 Statement months start and end at midnight in India

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019 |
| Level / type | Unit / Positive |
| Steps | Check good and bad months; find the month of moments around midnight in India, also at New Year; check the start and end of months, also in a leap year. |
| Expected | Only months written 2026-12 are accepted; 18:30 UTC is already the next day in India; each month runs up to the start of the next. |
| Latest result | Pass (4 ms) |
| Automated in | tests/unit/earnings.test.mjs |

### UT-ERN-02 The balance at the end of each month carries over

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019 |
| Level / type | Unit / Positive |
| Steps | Work out the balances of three months with sales, a payout and a gap. |
| Expected | ₹500.01, ₹0 and ₹3; no months give none. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/earnings.test.mjs |

### UT-ERN-03 The statement PDF shows the balances, sales and payouts, over as many pages as needed

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019 |
| Level / type | Unit / Positive |
| Steps | Draw statements of a finished month, an unfinished one without sales, and a month with 120 sales. |
| Expected | Names, GSTIN, balances, shares, GST and payouts are there, oldest first, every character readable. An unfinished month says so. All 120 sales are there, on numbered pages. |
| Latest result | Pass (187 ms) |
| Automated in | tests/unit/earnings.test.mjs |

### UT-ERN-04 The statement CSV opens in a spreadsheet, with a running balance

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019 |
| Level / type | Unit / Positive |
| Steps | Write a statement with two sales and a payout, one course title looking like a formula. |
| Expected | UTF-8 with headings, the opening balance, each entry with the balance after it, and the closing balance; amounts are plain numbers; the formula is not run. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/earnings.test.mjs |

### UT-ERN-05 The statement keeps course titles in Indian languages in the PDF and the CSV, and amounts from a paisa to crores

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019 |
| Level / type | Unit / Positive |
| Steps | Write statements with Hindi and Tamil course titles, and with amounts of one paisa and over a crore. |
| Expected | The CSV has the titles as they are and every amount in full. So has the PDF, with the right amounts and no question marks. |
| Latest result | Pass (28 ms) |
| Automated in | tests/unit/earnings.test.mjs |

## UT-POUT: Payouts: TDS, the minimum, the payout day and the payout provider (unit)

### UT-POUT-01 TDS is withheld at the rate set, to the paisa, and the rate reads and types as a percentage

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020 |
| Level / type | Unit / Positive |
| Steps | Check the starting rules; work out the TDS on payouts from a paisa to crores at 0.1%, 10% and 0%; show and read rates such as 0.1, 10 and 1.25, and refuse bad ones. |
| Expected | The rules start at ₹1,000, 0.1% and the 15th. 0.1% of ₹1,650 is ₹1.65; the TDS is always whole paise within the payout. Rates show as 0.1%, 10% and 1.25%; text that is not a percentage with at most two decimals is refused. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/payouts.test.mjs |

### UT-POUT-02 The run pays an instructor only with payout details, verified details and at least the minimum, and holds a held instructor's payout

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020, FR-ADM-006, FR-ADM-009 |
| Level / type | Unit / Positive |
| Steps | Plan payouts for balances at, above and below the minimum, of nothing and below nothing; without payout details, without verification, and for a held instructor. |
| Expected | At or above the minimum the instructor is paid, or the payout is made on hold when they are held. Below it, without details (asked first), unverified, or owed nothing, the money stays in the balance with the reason. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/payouts.test.mjs |

### UT-POUT-03 The run pays up to midnight at the end of the month in India, and is due from the payout day

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020 |
| Level / type | Unit / Positive |
| Steps | Find the months before and after, the cutoff of November and December, the day in India around 18:30 UTC, and the next run before, on and after the payout day, and over the new year. |
| Expected | The November run pays up to 30 November 18:30 UTC. It is due from 18:30 UTC on the 14th (the 15th in India); once it ran, the next is December's, on 15 January. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/payouts.test.mjs |

### UT-POUT-04 Payout rules out of range are refused, each with its reason; a hold needs a reason

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020, FR-ADM-006 |
| Level / type | Unit / Negative |
| Steps | Check the rules at their lowest and highest, out of range, missing and not whole numbers; and hold reasons that are empty, short, blank, too long or not text. |
| Expected | ₹1 to ₹10,00,000, 0% to 30% and days 1 to 28 pass; anything else gives one problem per rule. A hold needs 10 to 500 characters. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/payouts.test.mjs |

### UT-POUT-05 Statements show the TDS withheld from each payout

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019, FR-INS-020 |
| Level / type | Unit / Positive |
| Steps | Write the CSV and PDF statements of a month with a payout of ₹1,650 with ₹1.65 TDS, and one without TDS. |
| Expected | The payout says the TDS withheld and what was sent; the whole payout comes off the balance; the PDF notes the TDS against the PAN. Without TDS the statement says none was deducted. |
| Latest result | Pass (80 ms) |
| Automated in | tests/unit/payouts.test.mjs |

### UT-POUT-06 The payout provider: RazorpayX statuses, the sandbox, and when the run starts by itself

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020 |
| Level / type | Unit / Positive |
| Steps | Map RazorpayX payout statuses; send payouts through the sandbox to a working account, one that refuses, and an unknown provider; check PAYOUTS_AUTO_RUN in production and development. |
| Expected | processed is paid, queued and processing are on their way, failed, reversed, rejected and cancelled fail with the bank's reason. The sandbox pays at once or refuses; an unknown provider is an error. The run starts by itself in production only, unless the setting says otherwise. |
| Latest result | Pass (5 ms) |
| Automated in | tests/unit/payouts.test.mjs |

## UT-TIER: Price tiers: the tiers, adding one, and the prices a course can have (unit)

### UT-TIER-01 The starting price tiers are ₹250 to ₹5,000, and every course's price when tiers came in is one of them

| Field | Value |
| --- | --- |
| Requirements | FR-INS-010 |
| Level / type | Unit / Positive |
| Steps | Read the starting tiers and their labels; check the prices courses had (₹500, ₹600, ₹750 and ₹1,250); label ₹1,00,000. |
| Expected | ₹250, 500, 600, 750, 1,000, 1,250, 1,500, 2,000, 2,500, 3,000, 4,000 and 5,000, cheapest first; every former price is a tier; amounts use Indian grouping. |
| Latest result | Pass (12 ms) |
| Automated in | tests/unit/price-tiers.test.mjs |

### UT-TIER-02 A new tier is whole rupees from ₹100 to ₹1,00,000, not one there already, and at most 40 tiers

| Field | Value |
| --- | --- |
| Requirements | FR-INS-010 |
| Level / type | Unit / Negative |
| Steps | Check ₹3,500, ₹100 and ₹1,00,000; then ₹99, over ₹1,00,000, zero, negative, part rupees, text and nothing; ₹500 again; a 41st tier. |
| Expected | The first three are fine. Each other gets its reason: the range, whole rupees, already a tier, or at most 40 tiers. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/price-tiers.test.mjs |

### UT-TIER-03 A course is free, a tier or a price it already has; the builder offers just those

| Field | Value |
| --- | --- |
| Requirements | FR-INS-010 |
| Level / type | Unit / Positive |
| Steps | Check Free, a tier, ₹499, and ₹550 with and without the course having it; list the builder's choices with no kept price, and with ₹550 twice and ₹3,500. |
| Expected | Free, tiers and kept prices are allowed; anything else is refused with "Choose Free or one of Qademy's price tiers." The choices are Free and each tier, plus each kept price once, marked as no longer a tier, all in price order. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/price-tiers.test.mjs |

## UT-DSH: The instructor dashboard: periods, days and months in a time zone (unit)

### UT-DSH-01 Each period covers the right days in the instructor's time zone, day by day or month by month

| Field | Value |
| --- | --- |
| Requirements | FR-INS-017 |
| Level / type | Unit / Positive |
| Steps | Work out the last 7, 30 and 90 days, the last 12 months, all time with and without data, and chosen dates, from a fixed today; find today in two time zones either side of midnight. |
| Expected | Each covers today and the right first day; up to 92 days go day by day, longer periods and 12 months month by month; all time starts on the first day with data. Today follows the time zone. |
| Latest result | Pass (12 ms) |
| Automated in | tests/unit/instructor-dashboard.test.mjs |

### UT-DSH-02 Chosen dates must be real, in order, not in the future and at most 10 years apart

| Field | Value |
| --- | --- |
| Requirements | FR-INS-017 |
| Level / type | Unit / Negative |
| Steps | Choose no dates, 30 February, the dates the wrong way round, a future start, more than 10 years, and an end after today. |
| Expected | Each gets its reason; an end after today is cut to today. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/instructor-dashboard.test.mjs |

### UT-DSH-03 Days and months are listed in order with readable labels, and ratings show to one decimal

| Field | Value |
| --- | --- |
| Requirements | FR-INS-017 |
| Level / type | Unit / Positive |
| Steps | List the days across a month end and a leap day, and the months across a year end; label a day and a month; show averages of 9 from 2 and none. |
| Expected | Every day and month once, in order; "29 Feb 2028" and "Dec 2026"; "4.5" and "–". Figures add up. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/instructor-dashboard.test.mjs |

## UT-VID: Video addresses, captions and the player markup (unit)

### UT-VID-01 Only https video files, HLS streams and WebVTT captions are accepted, and they are drawn as Qademy player markup

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-001, FR-INS-004, NFR-003 |
| Level / type | Unit / Positive |
| Steps | Check addresses of .m3u8, .mp4, .webm and .vtt files over https and from a local server, and plain http, other extensions, javascript:, credentials and quotes; render pages with a stream and captions, a file, a YouTube link, half-filled captions and a title with quotes. |
| Expected | https files and streams (and localhost outside production) are accepted with their kind; the rest are refused; a stream renders as figure.qv with a <video>, its source type and a subtitles track per complete captions file, asking for CORS; a plain file does not ask for CORS; YouTube stays an embed; half-filled captions are left out; everything is escaped. |
| Latest result | Pass (74 ms) |
| Automated in | tests/unit/video.test.mjs |

### UT-VID-02 Captions save as typed but must be complete, unique and on a hosted video before the course can be submitted

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-001, FR-INS-004, FR-INS-006 |
| Level / type | Unit / Negative |
| Steps | Parse drafts with a video and captions (complete, half-filled, six files, not a list, a bad video address); run the submit checks with half-filled captions, a bad or upper-case language code, a repeated language, captions on a YouTube page and complete captions. |
| Expected | Half-filled captions are kept when saving; more than five files, captions that are not a list and a bad video address are refused; the submit checks name each problem (.vtt address, language code, repeated language, no hosted video) and pass complete captions. |
| Latest result | Pass (5 ms) |
| Automated in | tests/unit/video.test.mjs |

### UT-VID-03 The watched share of a video counts each part once, and pages with a video are recognised

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-003 |
| Level / type | Unit / Positive |
| Steps | Join watched parts that overlap, touch, repeat or are empty, and more than 500 of them; work out the share watched with repeats, a skip to the end and a part past the end; check pages with a stream, a file, an uploaded video, YouTube and Vimeo, and pages with none, including video markup shown as code. |
| Expected | Parts come out in order and joined, at most 500 with the shortest dropped; a part watched twice counts once, skipped time does not count, and the share is never above 1; only pages that show a video are recognised. |
| Latest result | Pass (3 ms) |
| Automated in | tests/unit/video.test.mjs |

### UT-VID-04 A page's estimated time includes its uploaded video

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004, FR-DSC-004 |
| Level / type | Unit / Positive |
| Steps | Work out the minutes of pages with no video, an uploaded video of 10 minutes, one of unknown length and a Vimeo link, a lab with a video and a timed quiz; add up a course; write 1, 50, 60 and 85 minutes as text. |
| Expected | The length of an uploaded video is added to the reading, code and lab time; videos of unknown length add nothing; a timed quiz takes its time limit; the course total follows; the texts are 1 min, 50 min, 1 h and 1 h 25 min. |
| Latest result | Pass (5 ms) |
| Automated in | tests/unit/video.test.mjs |

## UT-UPL: Uploaded videos: addresses, qualities and the ffmpeg command (unit)

### UT-UPL-01 An uploaded video is kept as /media/videos/<24 hex>/master.m3u8, plays as HLS, and is made in 360p, 720p and 1080p without enlarging

| Field | Value |
| --- | --- |
| Requirements | FR-INS-003 |
| Level / type | Unit / Positive |
| Steps | Build the address of an uploaded video and read its id back; try look-alike addresses (another playlist, capitals, a longer id, a path, another host, another folder); render a page with it. Check the accepted file names, the 4 GB and 8 MB limits, and the qualities for sources 2160, 1080, 1079, 720, 480 and 240 pixels tall. |
| Expected | Only the exact address is an uploaded video, of kind hls, drawn as Qademy player markup; the look-alikes are refused. MP4, MOV, M4V, WebM, MKV and AVI (any case) are accepted, nothing else. 2160 and 1080 give 360/720/1080, 1079 and 720 give 360/720, 480 and 240 give 360. |
| Latest result | Pass (91 ms) |
| Automated in | tests/unit/video-upload.test.mjs |

### UT-UPL-02 The worker reads the source from ffmpeg (size, rotation, length, sound) and builds one HLS command for every quality

| Field | Value |
| --- | --- |
| Requirements | FR-INS-003, NFR-001 |
| Level / type | Unit / Positive |
| Steps | Parse ffmpeg descriptions of a 1080p MP4 with sound, a rotated phone video without sound, a text file and a sound-only file; build the ffmpeg arguments for the first two. |
| Expected | 1920x1080, 62.5 s, with sound; the phone video reads as 1080x1920 portrait, 10 s, silent; the others are not videos. The command splits the picture into 360p, 720p and 1080p (by height, or by width for portrait), at 800k, 2800k and 5000k, H.264 with AAC in every quality when there is sound (none otherwise), as 6-second VOD segments named <quality>_<n>.ts, with master.m3u8. |
| Latest result | Pass (214 ms) |
| Automated in | tests/unit/video-upload.test.mjs |

## UT-NOT: Notification choices: stored choices, defaults and topics (unit)

### UT-NOT-01 Notification choices: only known topics and channels are kept, the defaults apply, and offers and news by email follow the sign-up opt-in

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-007 |
| Level / type | Unit / Positive |
| Steps | Read stored choices with unknown topics, channels and values, and junk; ask whether each topic is wanted on each channel with and without choices; map notification types to topics; hide an address. |
| Expected | Only course-updates, review-queue and marketing, on their own channels, with true or false, are kept; junk reads as no choices. Course, course-review and review-queue notifications default to on, both ways; offers and news is email only and follows the opt-in whatever is stored. course.submitted is a review-queue notification, review.new a course-review one, and the other course.* types are course notifications. sam.k@example.com shows as s•••@example.com. |
| Latest result | Pass (38 ms) |
| Automated in | tests/unit/notification-prefs.test.mjs |

## UT-FLT: Catalog filters: price, rating and duration choices at their edges (unit)

### UT-FLT-01 Price, rating and duration filters keep the right courses at their edges; the sorts and language codes the API accepts

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-003 |
| Level / type | Unit / Positive |
| Steps | Check free and paid at ₹0 and ₹0.01; ratings 4.5, 4.49 and an unrated 5; study times of 0, 59, 60, 359, 360, 1,020 and 100,000 minutes and none; the sort list; language codes en, hi, pt-BR, fil, EN, english, e, pt-br and en_US. |
| Expected | Free is exactly ₹0. 4.49 is not 4.5 & up but is 4.0 & up; an unrated course matches no rating. Each study time falls in exactly one duration (0–1 up to 59 minutes, 1–3 from 60, 6–17 from 360, 17+ from 1,020) and none matches nothing. The sorts are recommended, relevance, rating, newest, price-low, price-high and title. Lower-case codes (with an upper-case region) are accepted, the rest refused. |
| Latest result | Pass (73 ms) |
| Automated in | tests/unit/catalog-filters.test.mjs |

## UT-DGM: Diagrams written as code: how a Mermaid block is rendered for the player (unit)

### UT-DGM-01 A Mermaid code block becomes a diagram figure, its code escaped, that the lesson HTML sanitizer keeps

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Unit / Positive |
| Steps | Render ```mermaid and ~~~Mermaid blocks whose code has <b>, & and quotes; one between paragraphs and one in a tip box; a Python and a PlantUML block; a whole page. Pass the figure through the lesson HTML sanitizer. |
| Expected | Each Mermaid block is <figure class="diagram diagram-mermaid" aria-label="Diagram"> with the code, escaped, in <div class="diagram-src"> and no <pre> (the player puts every <pre> in a code box). It sits between the paragraphs and inside the tip box. Python and PlantUML stay code blocks. The published page has the figure, and the sanitizer leaves it exactly as it is. |
| Latest result | Pass (237 ms) |
| Automated in | tests/unit/diagrams.test.mjs |

## UT-MDI: Inserting a file into a builder page: Markdown tidied, Word and PDF converted (unit)

### UT-MDI-01 A Markdown file is tidied for a lesson page, with notes on what the player can't show

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Unit / Positive |
| Steps | Tidy a file with a byte-order mark, Windows line endings, front matter and extra blank lines; one with a --- rule; one with <sup>, <sub> and <u> in text and in code; one with Mermaid, PlantUML and Graphviz (dot) diagrams, a Python block, local and https:// images, <details> and `<div>`. Check the file names offered and the size limit. |
| Expected | The mark, line endings, front matter and extra blank lines go; a rule further down stays. <sup>2</sup>, <sub>2</sub> and <u>key</u> become ^2^, ~2~ and ++key++ (not in code) and render as before. Three notes: 2 diagrams (PlantUML and Graphviz; Mermaid is drawn, so it isn't noted) shown as code, 2 images with a file path, and the HTML tags <details> and <summary> (not <b> in code or <div> in `code`). .md, .markdown and .txt are offered, in any case, and nothing else; files up to 400,000 bytes are read. |
| Latest result | Pass (79 ms) |
| Automated in | tests/unit/markdown-import.test.mjs |

### UT-MDI-02 A Word file is converted to lesson Markdown, keeping its headings, formatting, links, lists and tables, without its pictures

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Unit / Positive |
| Steps | Check which file names Insert file takes and its accept list. Convert a Word file made in the test (Heading 1; bold, italic, superscript, underline and strikethrough; a link; a bulleted and a numbered list; a 2×2 table with a \| in a cell; a picture; Heading 2) with mammoth and Turndown, as the builder does. |
| Expected | .md, .markdown, .txt, .docx and .pdf are taken in any case; .doc, .rtf and others are not. The Markdown is # and ## headings, **bold**, _italic_, ^2^, ++key++, ~~old~~, the link, "- " and "1. " lists, and a table with its first row as the heading row and the \| escaped. The picture is counted and left out, and nothing raises a note. |
| Latest result | Pass (219 ms) |
| Automated in | tests/unit/markdown-import.test.mjs |

### UT-MDI-03 A PDF's text is rebuilt as lesson Markdown from its layout: headings, paragraphs and lists guessed, page furniture left out

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Unit / Positive |
| Steps | Read a three-page PDF made in the test with pdf.js (a running header and page numbers on every page; a 24-point title, a two-line paragraph with a hyphen-broken word, a 16-point heading, two bulleted and two numbered lines, then a paragraph on each other page) and rebuild it. Also rebuild runs of text placed by hand, and pages with no text. |
| Expected | The title is #, the heading ##; the paragraph is one line with "system" whole; the bullets are "- " and the numbers "1. " and "2. "; the header and page numbers are gone. Runs on one line join with a space only at a gap, a two-line heading stays one heading, and pages with no text give nothing. |
| Latest result | Pass (155 ms) |
| Automated in | tests/unit/markdown-import.test.mjs |

### UT-MDI-04 Harmful content in an inserted Markdown or Word file shows as text: no script, no code in an image, no javascript: or data: link, and a diagram can't break out of its figure

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Unit / Security |
| Steps | Tidy and render a Markdown file holding a <script>, an <img onerror>, javascript: and data: links, a javascript: image, an <a href="javascript:…"> and a Mermaid diagram whose label has </div><script>; clean the page as the API stores it. Convert the Word file of UT-MDI-02 with its link going to javascript:alert(5). |
| Expected | A note says the HTML tags (<a>, <img>, <script>) show as plain text. The page has no script, no image, no on… attribute and no link except to https://: the script shows as text, the bad links keep only their words, and the diagram's code stays text inside one whole figure. From the Word file, "IBM Think" comes through as words with no link. |
| Latest result | Pass (243 ms) |
| Automated in | tests/unit/markdown-import.test.mjs |

## UT-SRC: Course search: the search index document and the database search (unit)

### UT-SRC-01 The search index keeps each course's title, subtitle, category path, outcomes, syllabus (each line once), description and instructor, title first; the database search needs every word somewhere

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002 |
| Level / type | Unit / Positive |
| Steps | Build the search document for a course with repeated and empty syllabus lines, and for one with no category. Build the database search for "  csv   Files " and for fifteen words. Prepare the queries zzzz-no-match, object-oriented pyhton, c++ - files and a quoted one for Meilisearch. |
| Expected | The document has the fields in order of importance, the category path ["Programming languages", "Python"] (empty without a category) and each syllabus line once. The database search has one condition per word (title, subtitle, description, category or syllabus, ignoring case), at most ten. Hyphenated words are quoted for Meilisearch (zzzz-no-match becomes "zzzz-no-match"); a lone dash and searches already quoted are left alone. |
| Latest result | Pass (504 ms) |
| Automated in | tests/unit/course-search.test.mjs |

## UT-REV: Course reviews: the rating and text rules, and reviewers' names (unit)

### UT-REV-01 A review needs a whole number of stars from 1 to 5 and at most 2,000 characters of text, cleaned; reviewers are shown by first name and last initial

| Field | Value |
| --- | --- |
| Requirements | FR-COM-002 |
| Level / type | Unit / Positive |
| Steps | Check reviews with ratings 1 to 5, 0, 6, 4.5, "5" and none; text that is missing, null, a number, blank, messy (control characters, Windows line ends, many blank lines) and 2,000 and 2,001 characters long. Name reviewers with one, two and three names, and none. |
| Expected | Ratings 1 to 5 pass and the others are refused with "Choose from 1 to 5 stars."; missing, null and blank text is no text; messy text is cleaned; 2,000 characters pass and 2,001 are refused. "priya sharma" shows as "priya S.", "Arun Kumar Rao" as "Arun R.", "Madonna" as "Madonna", and no name as "Qademy learner". |
| Latest result | Pass (97 ms) |
| Automated in | tests/unit/reviews.test.mjs |

## UT-QA: Lecture Q&A: what a question and an answer may contain, and how the list is sorted (unit)

### UT-QA-01 A question needs a title of 5 to 150 characters and at most 5,000 characters of details; an answer 1 to 5,000; text is cleaned; the list sorts by upvotes unless newest is asked for

| Field | Value |
| --- | --- |
| Requirements | FR-COM-001 |
| Level / type | Unit / Positive |
| Steps | Check questions with titles missing, not text, 4, 5, 150 and 151 characters, on several lines; details missing, null, a number, messy and 5,000 and 5,001 characters. Check answers missing, blank, messy, 5,000 and 5,001 characters. Read the sorts top, new, junk and none. |
| Expected | Titles of 5 to 150 characters pass, joined onto one line; the others are refused with a message saying why. Missing or null details are empty; messy text loses control characters, Windows line ends and extra blank lines. Answers need text and at most 5,000 characters. Only "new" sorts newest first; anything else is most upvoted. |
| Latest result | Pass (50 ms) |
| Automated in | tests/unit/qa.test.mjs |

## UT-ASG: Assignments: what is handed in, grades, passes and peer grades; assignment pages and true-or-false questions in the builder (unit)

### UT-ASG-01 Work handed in needs text, a link or files, only those the assignment takes, within their limits; a grade is a whole number of points; a pass is the pass mark’s share of the points; peer grades average

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-008, FR-INS-016 |
| Level / type | Unit / Positive |
| Steps | Check work that is empty, of a kind the assignment doesn’t take, messy text, 20,000 and 20,001 characters, links that are not web addresses, 6 files and repeated files; file names by type; grades missing, negative, too high, fractional and as text, with feedback and to send back without it; passes at and below the mark; averages of peer grades. |
| Expected | Empty work and kinds not taken are refused saying why; text is cleaned and limited to 20,000 characters; only http(s) addresses with a domain pass; at most 5 files, each once; PDF and Python files pass, .exe and names without an extension do not. Grades are whole numbers from 0 to the points; sending back needs feedback. 60 of 100 passes at 60%, 59 does not; peer grades average to whole points. |
| Latest result | Pass (72 ms) |
| Automated in | tests/unit/assignments.test.mjs |

### UT-ASG-02 The course builder keeps an assignment page’s settings within their limits and asks for a brief and something to hand in; a true-or-false question always has the choices True and False and one right answer

| Field | Value |
| --- | --- |
| Requirements | FR-INS-007, FR-LRN-007 |
| Level / type | Unit / Positive |
| Steps | Read assignment pages with full settings, loose ones, points 0 and 1,001, a pass mark of 101, 6 peer grades, no settings, and a 10,001-character grading guide; check one with no brief and nothing to hand in. Read true-or-false questions with other choices, an answer of 2, two answers, and none. |
| Expected | Settings are kept as given; loose ones fall back (instructor grading, 2 peer grades, nothing handed in); out-of-range ones are refused. The empty assignment has two problems: write the brief, choose what learners hand in. True-or-false questions get the choices True and False; answers other than one of them are refused, and no answer is a problem to fix. |
| Latest result | Pass (6 ms) |
| Automated in | tests/unit/assignments.test.mjs |

## UT-QZM: Quizzes marked on the server: the marking rules, questions without answers, and the course players (unit)

### UT-QZM-01 Quizzes are marked as the player marks them; answers are checked first; a learner’s player gets the questions without their answers, and the right answers and explanations once marked

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007 |
| Level / type | Unit / Positive |
| Steps | Mark multiple-choice (one and two right), picked-blank and typed-blank questions (letter case ignored, and kept) with right, wrong, partial, too many and no answers; check answers that are not lists, one too few, options out of range, negative, fractions, twice, text for a choice, two or a number typed, and 501 characters typed. Hide the answers of each kind, and give their key. |
| Expected | Right answers score 100% and wrong ones 0%; a partial or excess choice is wrong; any accepted typed answer counts, with spaces and letter case ignored unless the question keeps case; scores are rounded. Every malformed answer list is refused, unanswered questions and 500 characters are fine. Hidden questions keep their text and options with -1 for each right answer and no explanation or accepted answers; the key has the right answers, accepted answers and explanation. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/quiz-marking.test.mjs |

### UT-QZM-02 Every course player can hand its answers to the server: the change applies to each template, published course and draft, and marks in the browser when the bridge doesn’t ask

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007 |
| Level / type | Unit / Positive |
| Steps | Patch every js/player.js under the course templates, published courses and drafts; parse each. Patch a file without the quiz functions. Run a small player patched, with and without window.__qademyQuiz. |
| Expected | Every player can be patched, starts and submits through window.__qademyQuiz, and still parses; a file without the functions is left as it is. Without the bridge the player marks in the browser as before; with it, the answers go to the server instead. |
| Latest result | Pass (78 ms) |
| Automated in | tests/unit/quiz-marking.test.mjs |

## UT-CPN: Coupons: codes, discounts, dates and limits (unit)

### UT-CPN-01 A coupon code is 4 to 20 capital letters, digits and single hyphens; codes are kept in capitals

| Field | Value |
| --- | --- |
| Requirements | FR-INS-011 |
| Level / type | Unit / Positive |
| Steps | Normalise ' python-50 ', then check good codes and bad ones (too short or long, hyphens at the ends or doubled, spaces, other characters). |
| Expected | ' python-50 ' becomes PYTHON-50; the good codes pass and the bad ones are refused. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/coupons.test.mjs |

### UT-CPN-02 A discount is in whole rupees, rounded down, and always leaves at least ₹1 to pay

| Field | Value |
| --- | --- |
| Requirements | FR-INS-011, FR-PAY-005 |
| Level / type | Unit / Boundary |
| Steps | Work out 20% off ₹499, 50% off ₹1,000, ₹250 off ₹1,000, ₹600 and 100% off ₹500, and 50% off ₹1; label 20% and ₹1,500. |
| Expected | ₹99, ₹500, ₹250, ₹499 (twice) and nothing; the labels read 20% off and ₹1,500 off. |
| Latest result | Pass (11 ms) |
| Automated in | tests/unit/coupons.test.mjs |

### UT-CPN-03 A new coupon is checked field by field: one discount, its range, the last day (India time, at most a year ahead) and the usage limit; its state follows its dates and uses

| Field | Value |
| --- | --- |
| Requirements | FR-INS-011 |
| Level / type | Unit / Negative |
| Steps | Check a good coupon and one change at a time to it; work out when a last day ends; find the state of running, used-up, expired and ended coupons. |
| Expected | The good coupon has no problems; each bad change is reported on its own field; 31 December ends at 18:30 UTC; the states are running, used up, expired and ended (ended first). |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/coupons.test.mjs |

## UT-SAL: Platform coupons and sales: sale rules, the sale on a course, the better offer and the split Qademy pays for (unit)

### UT-SAL-01 A new sale is checked field by field: a name, a whole percentage from 1 to 90, a first day from today to a year ahead, a last day no earlier and at most 90 days on, and categories that exist

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-007 |
| Level / type | Unit / Negative |
| Steps | Check a good sale, one for every paid course, and one change at a time to it. |
| Expected | The good sales have no problems; each bad change is reported on its own field; a sale of exactly 90 days is allowed. |
| Latest result | Pass (3 ms) |
| Automated in | tests/unit/sales.test.mjs |

### UT-SAL-02 The sale on a course is the biggest that covers it; free courses are never on sale; a sale is upcoming, running, over or ended early

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-007 |
| Level / type | Unit / Positive |
| Steps | Find the sale on courses in different categories, with no category, and free; work out when a day starts in India; find the state of four sales. |
| Expected | The programming course gets the 40% programming sale over the 20% one for all; others get the 20% one; a free course none; 25 December starts at 18:30 UTC the day before; the states are upcoming, running, over and ended. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/sales.test.mjs |

### UT-SAL-03 A course gets the lower of its sale price and its coupon price, never both (a tie goes to the sale); when Qademy pays the discount the instructor's share is of the full price

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-007, FR-PAY-007 |
| Level / type | Unit / Positive |
| Steps | Compare a 30% sale with 20%, ₹400 and 30% coupons and with none; split sales of ₹600 and ₹100 that were ₹1,000, without and with GST. |
| Expected | The sale, the coupon, the sale, the coupon and nothing; the instructor gets 33% (or 50%, 70%) of the full price after GST, Qademy the rest of what was paid, even below nothing; without a discount the split is the usual one. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/sales.test.mjs |

## UT-MOD: Reporting and moderation: the checks on a report and on a moderator’s action (unit)

### UT-MOD-01 A report needs one of the reasons, and details for “Something else”; details are cleaned and kept to 500 characters

| Field | Value |
| --- | --- |
| Requirements | FR-COM-006 |
| Level / type | Unit / Negative |
| Steps | Check reports with each kind of reason, with and without details, too short, too long and not text. |
| Expected | Good reports are cleaned (trimmed, at most one blank line); a missing or unknown reason, short details for “Something else”, and too long or non-text details are refused on their field. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/moderation.test.mjs |

### UT-MOD-02 Hiding or removing a post needs the reason its author is told, with an optional note; dismissing and restoring take neither

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-005 |
| Level / type | Unit / Negative |
| Steps | Check hide, remove, dismiss and restore with and without a reason and note, an unknown action and a long note. |
| Expected | Hide and remove keep the reason and the trimmed note; dismiss and restore drop them; a missing action, a missing or unknown reason and a note over 500 characters are refused on their field. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/moderation.test.mjs |

## UT-ANN: Course announcements: the checks on an announcement and the limit of 3 a week (unit)

### UT-ANN-01 An announcement needs a one-line title of 5 to 120 characters and a message of 10 to 5,000; both are cleaned

| Field | Value |
| --- | --- |
| Requirements | FR-INS-015 |
| Level / type | Unit / Negative |
| Steps | Check a good announcement with extra spaces and blank lines, and ones with each field missing, too short, too long or not text. |
| Expected | The good one is cleaned (the title on one line, at most one blank line in the message); each bad field is reported on its own. |
| Latest result | Pass (14 ms) |
| Automated in | tests/unit/announcements.test.mjs |

### UT-ANN-02 A course can have 3 announcements in any 7 days: the next may go once the oldest of the last three is 7 days old

| Field | Value |
| --- | --- |
| Requirements | FR-INS-015 |
| Level / type | Unit / Positive |
| Steps | Work out when the next announcement may go after none, two, three in the week, three with one over a week old, and four. |
| Expected | Now, now, 7 days after the oldest of the three, now, and 7 days after the third newest. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/announcements.test.mjs |

## UT-INB: In-app notifications: links that stay on the site, and the unread count on the bell (unit)

### UT-INB-01 A notification's link is followed only if it is a path on this site; the bell counts up to 99, then 99+

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-003, NFR-004 |
| Level / type | Unit / Negative |
| Steps | Check site paths, links to other sites (full, protocol-relative, backslash, javascript:), relative ones, ones with spaces or line breaks, very long ones and non-text; and the badge for 0, 1, 9, 99, 100, 1234, -3 and 2.7. |
| Expected | Site paths are kept; every other link is dropped; the badge reads 0, 1, 9, 99, 99+, 99+, 0 and 2. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/inbox.test.mjs |

## UT-RPL: Instructors’ replies to reviews: the check on a reply, and replies as a kind of report (unit)

### UT-RPL-01 A reply is plain text of 1 to 2,000 characters, cleaned like a review; a reply can be reported as its own kind of post

| Field | Value |
| --- | --- |
| Requirements | FR-INS-014, FR-COM-006 |
| Level / type | Unit / Negative |
| Steps | Check a reply with extra spaces, blank lines and a control character, one of exactly 2,000 characters, and empty, blank, non-text, missing and over-long ones; and the kinds of post that can be reported. |
| Expected | The first is cleaned and the 2,000-character one kept; the others are refused, the long one saying 2,000 characters; reply is a kind of report, labelled Instructor’s reply. |
| Latest result | Pass (20 ms) |
| Automated in | tests/unit/review-replies.test.mjs |

## UT-HOM: The home page’s rows: which courses are bestsellers, and how long a course is new (unit)

### UT-HOM-01 The Bestseller badge goes to at most 10 courses with the most paid purchases, each with at least 3

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007 |
| Level / type | Unit / Positive |
| Steps | Pick the bestsellers from sales of 2, 7, 3, 7 and 3 purchases, with a smaller limit, a higher minimum, none, and 15 courses. |
| Expected | Those with at least 3, most sold first, then most learners, then by id; at most the limit; none from none; the first 10 of 15. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/home.test.mjs |

### UT-HOM-02 A course is new for 90 days after it is first published

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007 |
| Level / type | Unit / Negative |
| Steps | Check courses published now, 89.9 and 90 days ago, 200 days ago, never, with a bad date, in the future, and 20 days ago against 14 days. |
| Expected | New only for now and 89.9 days; not at 90 days or later, never published, a bad date, a future date, or past a shorter window. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/home.test.mjs |

## UT-WSH: The wishlist: its limit and error codes (unit)

### UT-WSH-01 A wishlist holds at most 200 courses, with its error codes

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-006 |
| Level / type | Unit / Positive |
| Steps | Read the wishlist's limit and error codes. |
| Expected | 200 courses; COURSE_NOT_FOUND, ALREADY_ENROLLED and WISHLIST_FULL. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/home.test.mjs |

## UT-LNK: Sharing a certificate on LinkedIn: the profile and share links (unit)

### UT-LNK-01 A certificate's LinkedIn links fill in the course, Qademy, the month and year in India time, its ID and its public page

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-003 |
| Level / type | Unit / Positive |
| Steps | Make the links for a certificate issued at 20:00 UTC on 31 January, with an & in its title and a site address ending in /; and for one issued in December. |
| Expected | The profile link opens LinkedIn's certification form with the course, Qademy, February 2026, the ID and the page; the share link has the page; the title is encoded; December is 12. |
| Latest result | Pass (12 ms) |
| Automated in | tests/unit/linkedin.test.mjs |

## UT-CUR: Local prices: amounts, countries and reading the exchange rates (unit)

### UT-CUR-01 A rupee price in another currency: its sign, decimals and rounding, and the currency of each country

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-003 |
| Level / type | Unit / Positive |
| Steps | Convert prices to dollars, euros, yen and rupiah, around 100, free, too small, and with unknown currencies and rates; look up countries. |
| Expected | From 100 up there are no decimals, and yen never have any. Free courses, tiny amounts and unknown currencies or rates give nothing. India and countries we don’t cover get the rupee. |
| Latest result | Pass (61 ms) |
| Automated in | tests/unit/local-prices.test.mjs |

### UT-CUR-02 The European Central Bank’s feed is read as rates per rupee, with the pegged currencies; anything else is refused

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-003 |
| Level / type | Unit / Negative |
| Steps | Read a feed with a currency we don’t show; then empty text, a web page, and feeds without the rupee, the dollar or a real date. |
| Expected | Rates are per rupee. The dirham, the Saudi and Qatari riyals and the Nepalese rupee follow their fixed rates. Nothing is taken from a bad feed. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/local-prices.test.mjs |

## UT-LIM: Rate limits: which limit a request counts towards, who a visitor is, and counting without Redis (unit)

### UT-LIM-01 Every request counts towards the right limit, however its address is written

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Sort sample requests: log-in, sign-up, forgotten passwords, changes, reads, player files, health checks and payment events. |
| Expected | Each has its own limit; capital letters or a slash at the end change nothing. Health checks and payment events have none. |
| Latest result | Pass (335 ms) |
| Automated in | tests/unit/rate-limits.test.mjs |

### UT-LIM-02 A visitor is an IPv4 address or an IPv6 network; our own network is not a visitor

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | Unit / Security |
| Steps | Read public, private and badly formed addresses; read the TRUST_PROXY and RATE_LIMIT settings. |
| Expected | Addresses of one IPv6 /64 network are one visitor. Private and local addresses are not counted. Only proxies on our own network are believed unless others are named. |
| Latest result | Pass (8 ms) |
| Automated in | tests/unit/rate-limits.test.mjs |

### UT-LIM-03 Attempts are still counted when Redis can’t be reached, and a request over the limit gets 429

| Field | Value |
| --- | --- |
| Requirements | NFR-003, NFR-009 |
| Level / type | Unit / Security |
| Steps | Count, take back and clear attempts with no Redis there; send a request at the limit and one over it. |
| Expected | Counts are right and end with their window. The request at the limit passes; the one over it gets 429 with Retry-After and a message. |
| Latest result | Pass (151 ms) |
| Automated in | tests/unit/rate-limits.test.mjs |

## UT-SIG: Signed video addresses: how long they work, and for which video (unit)

### UT-SIG-01 A signed video address works until the end of the next hour, for its own video only

| Field | Value |
| --- | --- |
| Requirements | NFR-002 |
| Level / type | Unit / Security |
| Steps | Sign a video’s address at set times; read its key before and after it ends, for another video, with a later end, and with the signature changed. |
| Expected | The address is the same within an hour and works for one to two hours. Expired, changed and other videos’ keys are refused. |
| Latest result | Pass (451 ms) |
| Automated in | tests/unit/signed-videos.test.mjs |

## UT-STC: Site content: banner links, landing page addresses and text (unit)

### UT-STC-01 A banner’s button goes only to a page of the site, and its words are tidied and kept within their limits

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-010 |
| Level / type | Unit / Negative |
| Steps | Check links to pages of the site, to other sites, with backslashes, spaces and scripts; banners with an empty title, words at and over their limits, and an unknown picture. |
| Expected | Only addresses starting with one / pass; //, /\, https: and javascript: do not. Spaces are tidied; empty and too long words and unknown pictures are refused saying why. |
| Latest result | Pass (11 ms) |
| Automated in | tests/unit/site-content.test.mjs |

### UT-STC-02 A landing page’s address comes from its heading, it needs something to list before it is published, and its text is plain paragraphs and headings

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-010 |
| Level / type | Unit / Positive |
| Steps | Make addresses from headings with accents, signs, other scripts and too many letters; check good and bad addresses; pages with nothing to list, unpublished and published, and over the limits; read text with headings, broken lines and HTML. |
| Expected | Addresses have small letters, digits and single hyphens. A page with no category or courses can wait but not be published. Blank lines part paragraphs, ## makes a heading, and HTML stays as typed. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/site-content.test.mjs |

## UT-ANL: Learning analytics and the admin dashboard: shares, drops and hardest questions (unit)

### UT-ANL-01 Shares and percentages are whole numbers or a dash, and quiz questions read as short plain text

| Field | Value |
| --- | --- |
| Requirements | FR-INS-018, FR-ADM-008 |
| Level / type | Unit / Positive |
| Steps | Work out shares of 1, 2 and 0 out of 3 or 5, and of nothing; turn quiz HTML with a gap, entities and code, and a very long question, into text. |
| Expected | 33, 67, 0 and none; 45%, 0% and a dash; the gap shows as ___, entities are decoded, tags dropped, and a long question is cut to 160 characters with an ellipsis. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/analytics.test.mjs |

### UT-ANL-02 The biggest drops between pages are marked, and a quiz's hardest questions come first

| Field | Value |
| --- | --- |
| Requirements | FR-INS-018 |
| Level / type | Unit / Positive |
| Steps | Mark drops for pages reached by 80, 40, 40 and 20%, with a limit of 1, with no learners, and when reach rises; list the hardest of five questions, one not answered. |
| Expected | Drops of 20, 40, 0 and 20, the three real drops marked (the largest alone with a limit of 1); none without learners or when reach rises; hardest first, ties in quiz order, the unanswered one left out. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/analytics.test.mjs |

## UT-REM: Learning reminders: when one is due, which course it is about, and what it says (unit)

### UT-REM-01 A reminder is due after 7 days away, one last email after 30, and nothing before 7, after 90 or twice in one spell

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-004 |
| Level / type | Unit / Positive |
| Steps | Ask what is due 6, 7, 29, 30, 90 and 91 days after the last learning day, with nothing sent, the reminder sent, and the last email sent. |
| Expected | Nothing at 6 and 91 days; the reminder at 7 and 29 days, then nothing once it is sent; the last email at 30 and 90 days, also when no reminder was sent, then nothing. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/learning-reminders.test.mjs |

### UT-REM-02 The reminder is about the course learned in most recently, and says how far the learner got and what else waits

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-004 |
| Level / type | Unit / Positive |
| Steps | Pick among courses with different last days, the same day and different progress, and none; write the reminder and the last email for a course 40% done with 2 others waiting, and for one not started with none. |
| Expected | The most recent course, then the one furthest along; none from none. The reminder names the course, 40%, the days away and the 2 other courses, with Continue learning; the last email says it is the last until they learn again, and Start the course for one not started. |
| Latest result | Pass (12 ms) |
| Automated in | tests/unit/learning-reminders.test.mjs |

## UT-GOAL: Weekly learning goals: the week, when a reminder is due, and what it says (unit)

### UT-GOAL-01 Weeks run from Monday to Sunday, and each learning day of the week counts once

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-004 |
| Level / type | Unit / Positive |
| Steps | Find the week of each day from 28 December 2026 to 3 January 2027 and of the days around it; count progress with days of another week and one day twice. |
| Expected | All seven are in the week of 28 December; the days around it are in others. Only different days of this week count, with the days still needed and left. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/learning-goals.test.mjs |

### UT-GOAL-02 A goal reminder is due with one day to spare or none, and never once reached, out of reach or on a day already learned

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-004 |
| Level / type | Unit / Positive |
| Steps | For goals of 1, 2, 3, 6 and 7 days and different days learned, ask on each day of the week whether a reminder is due. |
| Expected | A goal of 1 day: Saturday and Sunday; 3 days: Thursday and Friday; 6: Monday and Tuesday; 7: Monday; later when days are already learned. None once reached, out of reach, or when today already counts. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/learning-goals.test.mjs |

### UT-GOAL-03 My learning and the reminder say how the week is going and what is left to do

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-004 |
| Level / type | Unit / Positive |
| Steps | Write the message for a goal reached, out of reach, with today learned, with days to spare, on the last day and with none to spare; write the reminder mid-week and on Sunday. |
| Expected | Each says what is left to do, with day or days as fits. The reminder names the goal, the days learned and left, the course and how far along it is. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/learning-goals.test.mjs |

## UT-CAP: Automatic captions

### UT-CAP-01 The sound of a video is cut at pauses and what is heard becomes lines

| Field | Value |
| --- | --- |
| Requirements | FR-INS-008 |
| Level / type | Unit / Positive |
| Steps | Cut speech with short pauses, with none, with long silences and only silence; read lines with sounds described, repeats and damage. |
| Expected | No part is over 28 seconds or cuts a word where there is a pause; silence is left out; lines are at their times in the video, without [Music] or repeats. |
| Latest result | Pass (297 ms) |
| Automated in | tests/unit/captions.test.mjs |

### UT-CAP-02 Corrected captions are checked and written as a subtitles file

| Field | Value |
| --- | --- |
| Requirements | FR-INS-008 |
| Level / type | Unit / Positive |
| Steps | Write lines out of order with special characters and read them back; read good and bad times; check lines that end before they start, are too long or empty. |
| Expected | The file reads back the same; bad times and lines are named. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/captions.test.mjs |

## API-CAP: Automatic captions

### API-CAP-01 Captions are made from what is said in an uploaded video

| Field | Value |
| --- | --- |
| Requirements | FR-INS-008, FR-INS-003 |
| Level / type | API / Positive |
| Steps | Upload a video with two spoken sentences and a silence between, a silent one and one without sound; ask again; ask in a language that can’t be heard, as a learner and signed out. |
| Expected | Without being asked, the first gets captions with the words said at their times; the silent one says no speech was heard and stays ready; asked again, a new file is made; the others are refused. |
| Latest result | Pass (27724 ms) |
| Automated in | tests/e2e/86-auto-captions.test.mjs |

## API-APP: The mobile app

### API-APP-01 The mobile app signs in through the site and signs out

| Field | Value |
| --- | --- |
| Requirements | NFR-014, NFR-004 |
| Level / type | API / Positive |
| Steps | Get a code on the site and give it to the app with its secret; try it twice, with another secret, made up, and signed out; open a page inside the app with a page code, in a browser, twice and towards another site; sign out. |
| Expected | Only the app that asked gets a session, once; pages open signed in only in the app and only on Qademy; after signing out the session is refused. |
| Latest result | Pass (2767 ms) |
| Automated in | tests/e2e/87-mobile-app.test.mjs |

### API-APP-02 The app gets a lecture to keep: its text, subtitles and video file

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-012, NFR-002 |
| Level / type | API / Positive |
| Steps | Publish a course with an uploaded video, a quiz and a YouTube video; as an enrolled learner read its contents, keep the lecture and download the video in two parts; try as someone not enrolled, signed out, and with a changed address. |
| Expected | The contents say what can be kept; the video is one MP4 that plays, made once; the download carries on from where it stopped; everyone else is refused. |
| Latest result | Pass (775 ms) |
| Automated in | tests/e2e/87-mobile-app.test.mjs |

### API-APP-03 Push notifications go to the phones of whoever wants them

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-006, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Register a phone; answer the learner’s question; turn the channel off and answer again; let the push service say the phone is gone; register the phone for another person; sign out; send bad tokens. |
| Expected | One push with the title, text and address of the answer; none when turned off; a phone that is gone, belongs to someone else now or signed out gets nothing more; bad tokens are refused. |
| Latest result | Pass (3395 ms) |
| Automated in | tests/e2e/87-mobile-app.test.mjs |

## UT-ERR: Error reports (unit)

### UT-ERR-01 Personal data and secrets are taken out of an error’s text

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Unit / Security |
| Steps | Clean messages with emails, phone and PAN numbers, passwords, codes, tokens, addresses with a query, and a database error that holds the whole query. |
| Expected | None of them is left; what went wrong still is. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/error-reports.test.mjs |

### UT-ERR-02 A report holds only what is on the list

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Unit / Security |
| Steps | Clean page addresses with ids and codes in them, and an event with a user, cookies, headers, form data and variables. |
| Expected | Ids and codes are left out of addresses. The event keeps only the error, its place in the code and its labels. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/error-reports.test.mjs |

### UT-ERR-03 What a browser or the app may report, and how often

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Unit / Negative |
| Steps | Check reports of the wrong shape or size, the same problem twice, a browser extension’s error, and more than five problems. |
| Expected | Wrong ones are refused and long ones cut. Each problem is sent once, five in a visit, and none that isn’t ours. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/error-reports.test.mjs |

### UT-ERR-04 Reports are off without an address

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Unit / Negative |
| Steps | Read right, empty and wrong GlitchTip addresses, and the settings made from them. |
| Expected | Only a right address switches reports on, and every report is cleaned before it is sent. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/error-reports.test.mjs |

### UT-ERR-05 The API reports faults, and nothing it answers on purpose

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Unit / Positive |
| Steps | Run the API’s reporting against a stand-in for GlitchTip: a fault in a request, answers of 400, 404, 429 and 503, a warning, a logged error and a crash. |
| Expected | The fault comes with its route, then the logged error and the crash, without the learner’s data. The crash still stops the API. |
| Latest result | Pass (2543 ms) |
| Automated in | tests/unit/error-reports.test.mjs |

### UT-ERR-06 The worker, browsers and the mobile app report too

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Unit / Positive |
| Steps | Report a failed job with tries left and one without; pass on an error of the mobile app. |
| Expected | Only the job that is given up is reported. The app’s error arrives in its own project with its line in the code. |
| Latest result | Pass (986 ms) |
| Automated in | tests/unit/error-reports.test.mjs |

## API-ERR: Error reports

### API-ERR-01 Errors from browsers are accepted from Qademy’s own pages only

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | API / Security |
| Steps | Send a report, a broken one and an empty one; send one from another site’s page; read the address. |
| Expected | Reports get an empty answer, also the broken ones. The other site is refused. |
| Latest result | Pass (268 ms) |
| Automated in | tests/e2e/93-error-reports.test.mjs |

## UT-SYS: Status, logs and alerts (unit)

### UT-SYS-01 What somebody has to be told about

| Field | Value |
| --- | --- |
| Requirements | NFR-016, NFR-010 |
| Level / type | Unit / Boundary |
| Steps | Judge a system that works, and ones with a part down, jobs that wait, failed or slow requests and an old backup, each just inside and just outside its limit. |
| Expected | Only what is over its limit is a problem. Making videos may wait longer than sending emails, and a few faults are no alarm. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/system-health.test.mjs |

### UT-SYS-02 Answer times of several servers add up

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Unit / Positive |
| Steps | Count fast, slow and failed requests in two servers, add them up, and read the time that half and 95% of them took. |
| Expected | The times are right for both together; an answer that isn’t timed counts as a request only. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/system-health.test.mjs |

### UT-SYS-03 Logs are one line of JSON each, without personal data

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Unit / Security |
| Steps | Write log lines with an email address, an error and extra labels, as a live site does and as in development. |
| Expected | Each is one line with time, level, program and request number. No address is left in it, and text stays text in development. |
| Latest result | Pass (4 ms) |
| Automated in | tests/unit/system-health.test.mjs |

### UT-SYS-04 The checker on another computer tells what is wrong, once

| Field | Value |
| --- | --- |
| Requirements | NFR-016, NFR-010 |
| Level / type | Unit / Positive |
| Steps | Let the checker look at a site that works, is down, shows another page, or whose API, database or search is down; follow one problem from start to end. |
| Expected | It names each problem. One is told at the second look, again after six hours, and when it is over. The month’s uptime is counted. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/system-health.test.mjs |

## API-SYS: Status, logs and alerts

### API-SYS-01 The status check tries every part

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | API / Positive |
| Steps | Read the status with and without the token, on the site’s address too; then ask a second API whose search is unreachable. |
| Expected | All is well here. The second answers 503; only with the token it says that search doesn’t answer, and it still says that it is alive. |
| Latest result | Pass (4301 ms) |
| Automated in | tests/e2e/94-system-status.test.mjs |

### API-SYS-02 A request’s number is in its answer and its log line

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | API / Positive |
| Steps | Ask a second API, which logs as a live site does, for a page that isn’t there; read its answer and its log. |
| Expected | The answer carries a number. The log has one line of JSON for it with the route, status and time, without the search words or address. |
| Latest result | Pass (336 ms) |
| Automated in | tests/e2e/94-system-status.test.mjs |

### API-SYS-03 A second copy of each backup is compared, and a missing disk is noticed

| Field | Value |
| --- | --- |
| Requirements | NFR-010 |
| Level / type | API / Positive |
| Steps | Make a backup with a second folder, then with one that isn’t there. |
| Expected | The copy is whole. A folder that isn’t there is an error, and the first backup is kept. |
| Latest result | Pass (5417 ms) |
| Automated in | tests/e2e/94-system-status.test.mjs |

## API-CRD: Card data

### API-CRD-01 Of a card payment only the network, type and last 4 digits are kept

| Field | Value |
| --- | --- |
| Requirements | NFR-006 |
| Level / type | API / Security |
| Steps | With Razorpay switched on (a made-up one), start a checkout, send a card to the API, then send a signed payment message with a card number, name, security code, token and phone number. |
| Expected | The card sent to the API is refused. The order is paid and says "Visa credit card ending 1111"; none of the rest is kept anywhere in the order, its invoice, the notifications or the audit log. |
| Latest result | Pass (3694 ms) |
| Automated in | tests/e2e/95-card-data.test.mjs |

### API-CRD-02 The database has no place for card details

| Field | Value |
| --- | --- |
| Requirements | NFR-006 |
| Level / type | API / Security |
| Steps | List every column of the database. |
| Expected | None is for a card number, security code, expiry date or cardholder. |
| Latest result | Pass (9 ms) |
| Automated in | tests/e2e/95-card-data.test.mjs |

## API-STA: Product statistics

### API-STA-01 Only people who allow it are counted, under a code

| Field | Value |
| --- | --- |
| Requirements | NFR-015, NFR-005 |
| Level / type | API / Positive |
| Steps | With a made-up PostHog, sign up, enrol twice, finish a page twice and buy a course, as four people: one allowing statistics, one refusing them, one who hasn’t chosen and one with the older cookie choice. |
| Expected | Only the first is counted: signed up, enrolled, lecture completed, purchased, enrolled, each once. No name, email address or account number is sent. |
| Latest result | Pass (12700 ms) |
| Automated in | tests/e2e/96-statistics.test.mjs |

## API-RET: How long data is kept

### API-RET-01 Spent sign-ins, codes and links are deleted after 30 days

| Field | Value |
| --- | --- |
| Requirements | NFR-005 |
| Level / type | API / Positive |
| Steps | Give two accounts sign-ins, emailed codes and password links that ended 29 to 170 days ago, and run the daily clean-up twice. |
| Expected | What ended over 30 days ago is gone. Somebody’s newest sign-in stays as a date only, without its address and browser. People who are signed in stay so, and the second run finds nothing. |
| Latest result | Pass (1582 ms) |
| Automated in | tests/e2e/98-retention.test.mjs |

## UT-PRV: The privacy policy (unit)

### UT-PRV-01 The privacy policy has no blanks once published, and names every outside service

| Field | Value |
| --- | --- |
| Requirements | NFR-005 |
| Level / type | Unit / Positive |
| Steps | Read the policy: its version, its blanks, its addresses, and the services and time limits the code uses. |
| Expected | A published policy has no [blank] left; a draft may. Every outside service and automatic time limit in the code is in it. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/privacy.test.mjs |

## UT-TRM: The Terms of Use (unit)

### UT-TRM-01 The Terms of Use have no blanks once published, and agree with the site’s rules

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-005 |
| Level / type | Unit / Positive |
| Steps | Read the terms: their version, blanks and addresses, and the numbers the code uses for reminders, gifts and exams. |
| Expected | Published terms have no [blank] left; a draft may. The numbers in them are the ones in the code. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/terms.test.mjs |

## UT-LAB: Hands-on labs (unit)

### UT-LAB-01 What a hands-on lab needs before review

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-009 |
| Level / type | Unit / Negative |
| Steps | Check the example lab, then labs with missing files, unsafe names and bugs that change nothing. |
| Expected | Each problem is named; a broken lab is never shown as one. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/lab-projects.test.mjs |

### UT-LAB-02 Planted bugs and the learner’s files

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-009 |
| Level / type | Unit / Positive |
| Steps | Put a bug in a copy of the app; check test files of the wrong name, number and size. |
| Expected | Only the copy changes; only .spec.js files are kept. |
| Latest result | Pass (11 ms) |
| Automated in | tests/unit/lab-projects.test.mjs |

### UT-LAB-03 Marking a hands-on lab

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-009 |
| Level / type | Unit / Positive |
| Steps | Mark runs with passing, failing, skipped and missing tests. |
| Expected | It passes only when every test passes on the app and every bug makes one fail. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/lab-projects.test.mjs |

## API-LAB: Hands-on labs

### API-LAB-01 A hands-on lab opens only for enrolled learners

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-009, NFR-004 |
| Level / type | API / Security |
| Steps | Read the player and the lab as an enrolled learner, a stranger and a visitor; try to complete the page; read the policy of the page that runs code. |
| Expected | No files leak; the page can’t be completed by asking; the code page is sealed. |
| Latest result | Pass (4424 ms) |
| Automated in | tests/e2e/92-hands-on-labs.test.mjs |

### API-LAB-02 The learner’s tests are kept and marked

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-009 |
| Level / type | API / Positive |
| Steps | Save tests, hand in runs that fail, find some bugs and find them all. |
| Expected | The page completes only when every bug is found, and stays complete. |
| Latest result | Pass (163 ms) |
| Automated in | tests/e2e/92-hands-on-labs.test.mjs |

### API-LAB-03 Lab work is exported, and erased with the account

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-009, NFR-005 |
| Level / type | API / Security |
| Steps | Download the personal data; delete the account. |
| Expected | The tests are in the download and gone afterwards. |
| Latest result | Pass (184 ms) |
| Automated in | tests/e2e/92-hands-on-labs.test.mjs |

## UT-CAR: Skill tests and career tracks (unit)

### UT-CAR-01 Test questions written as text are read, checked and written back

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-006 |
| Level / type | Unit / Positive |
| Steps | Read good and broken question texts; write the questions back as text and read them again. |
| Expected | The same questions come back; each problem names its line. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/careers.test.mjs |

### UT-CAR-02 What a skill test needs, and the level a score reaches

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-006 |
| Level / type | Unit / Negative |
| Steps | Check tests with missing questions, levels and courses; look up levels at their edges. |
| Expected | Each problem is named; a level starts exactly at its percentage. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/careers.test.mjs |

### UT-CAR-03 A skill test is marked by topic

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-006 |
| Level / type | Unit / Positive |
| Steps | Mark right, half-right and broken answers. |
| Expected | A question counts only with exactly its right choices; the weakest topic comes first; broken answers are refused. |
| Latest result | Pass (6 ms) |
| Automated in | tests/unit/careers.test.mjs |

### UT-CAR-04 Projects, interview questions and progress in a career track

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-007 |
| Level / type | Unit / Positive |
| Steps | Read and write the texts; check tracks; work out the progress; check project links; list the pages for search engines. |
| Expected | Courses, projects and questions count for a third each; only https links pass. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/careers.test.mjs |

## API-CAR: Skill tests and career tracks

### API-CAR-01 Only admins and content moderators edit skill tests and career tracks

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-006, FR-ADV-007 |
| Level / type | API / Security |
| Steps | Try every change signed out and in other roles; save broken ones; publish; read the audit log and the sitemap. |
| Expected | Others are refused; unpublished ones are hidden; changes are in the audit log. |
| Latest result | Pass (4230 ms) |
| Automated in | tests/e2e/91-careers.test.mjs |

### API-CAR-02 A placement test recommends a course to start with

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-006 |
| Level / type | API / Positive |
| Steps | Read a test as a visitor; hand in poor, good and broken answers; take a recommended course out of the catalog. |
| Expected | The answers are never sent; the level and its courses come back; a learner’s last result is kept. |
| Latest result | Pass (63 ms) |
| Automated in | tests/e2e/91-careers.test.mjs |

### API-CAR-03 A learner ticks off a career track

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-007 |
| Level / type | API / Positive |
| Steps | Tick projects and questions, three at once; send bad links; complete a course; change the track. |
| Expected | Every tick is kept; the progress follows; unsafe links are refused; ticks survive an edit of the text. |
| Latest result | Pass (196 ms) |
| Automated in | tests/e2e/91-careers.test.mjs |

### API-CAR-04 Results and ticks are exported, and erased with the account

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-006, FR-ADV-007, NFR-005 |
| Level / type | API / Security |
| Steps | Download the personal data; delete the account. |
| Expected | Both are in the download and gone afterwards. |
| Latest result | Pass (214 ms) |
| Automated in | tests/e2e/91-careers.test.mjs |

## UT-EXM: Proctored exams (unit)

### UT-EXM-01 What the reviewer of an exam should look at first

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-005 |
| Level / type | Unit / Positive |
| Steps | Work out the photos expected for a length, and the flags for exams with and without events. |
| Expected | A few missing photos are allowed, more are flagged; each kind of event gives its own flag. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/exams.test.mjs |

### UT-EXM-02 The checks on an exam decision, and who is told

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-005, FR-NOT-007 |
| Level / type | Unit / Negative |
| Steps | Check decisions with and without a note; read the topics of the exam notifications. |
| Expected | Not accepting needs a reason; the messages follow the assignment topics. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/exams.test.mjs |

### UT-EXM-03 A proctored exam in the course builder

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-005, FR-INS-007 |
| Level / type | Unit / Positive |
| Steps | Read drafts whose quiz is an exam, is not, or has a broken setting; check one without a time limit. |
| Expected | The setting is kept only when it is on; an exam without a time limit can’t be submitted. |
| Latest result | Pass (6 ms) |
| Automated in | tests/unit/exams.test.mjs |

## API-EXM: Proctored exams

### API-EXM-01 An exam’s questions are sent only once it starts, without answers

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-005, FR-LRN-007 |
| Level / type | API / Security |
| Steps | Read the player’s course content as a learner, a stranger and a visitor; try the quiz’s own start and hand-in; start with and without agreeing. |
| Expected | No question or answer is found before the start; only the learner may start, after agreeing; the paper has no answers. |
| Latest result | Pass (4583 ms) |
| Automated in | tests/e2e/90-exams.test.mjs |

### API-EXM-02 An exam from its photos to the instructor’s decision

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-005, FR-CRT-001 |
| Level / type | API / Positive |
| Steps | Send good and bad photos, hand in, refuse the exam with a reason, take it again and accept it; open photos as others. |
| Expected | A pass completes the page only once it is accepted; the photos open only for the learner and the instructor; both hear of it. |
| Latest result | Pass (362 ms) |
| Automated in | tests/e2e/90-exams.test.mjs |

### API-EXM-03 Leaving, running out of time and starting too often

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-005 |
| Level / type | API / Negative |
| Steps | Leave three times; hand in late; never hand in; start a fourth time; start in two windows; hand in a changed exam. |
| Expected | The third leave ends the time; late answers score 0; three starts in 24 hours; one exam for two windows; a changed exam isn’t marked. |
| Latest result | Pass (236 ms) |
| Automated in | tests/e2e/90-exams.test.mjs |

### API-EXM-04 Exam photos are deleted 30 days after the review

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-005, NFR-005 |
| Level / type | API / Security |
| Steps | Run the daily clean-up 29 and 31 days after a review. |
| Expected | The photo goes after 30 days, from the disk too; the result stays. |
| Latest result | Pass (410 ms) |
| Automated in | tests/e2e/90-exams.test.mjs |

## UT-LIVE: Live classes and webinars (unit)

### UT-LIVE-01 What a live class needs, and when learners can go in

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-004 |
| Level / type | Unit / Negative |
| Steps | Check good and broken details and meeting links; read the state around the start and the end. |
| Expected | Only known meeting services over https are taken; it opens 10 minutes before and closes 30 after. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/live-classes.test.mjs |

### UT-LIVE-02 A picked time means that time in the person’s time zone

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-004 |
| Level / type | Unit / Positive |
| Steps | Turn picked times into moments and back in four time zones, across clock changes. |
| Expected | Every time comes back as it was picked; a time the clock skips still gives a moment. |
| Latest result | Pass (14 ms) |
| Automated in | tests/unit/live-classes.test.mjs |

### UT-LIVE-03 Zoom’s messages are checked, and the best recording is kept

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-004 |
| Level / type | Unit / Security |
| Steps | Check signatures that are right, changed, old and made with another key; choose among recording files. |
| Expected | Only the right, fresh signature passes; the screen with the speaker wins, and the longest part of it. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/live-classes.test.mjs |

## API-LIVE: Live classes and webinars

### API-LIVE-01 A live class from its scheduling to its recording

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-004, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Schedule with bad and good details; read and join as a learner, a stranger and signed out; move it; let it come near, open and end; add a recording. |
| Expected | Learners hear of it, of a new time, once an hour before, and of the recording; the link is given only to them and only while it is open. |
| Latest result | Pass (7684 ms) |
| Automated in | tests/e2e/89-live-classes.test.mjs |

### API-LIVE-02 A webinar is open to anyone who takes a place

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-004 |
| Level / type | API / Positive |
| Steps | See it as a visitor; join without a place, with one, and after giving it up; cancel it. |
| Expected | Only people with a place, and the course’s learners, get the link; they hear that it is cancelled. |
| Latest result | Pass (141 ms) |
| Automated in | tests/e2e/89-live-classes.test.mjs |

### API-LIVE-03 Zoom makes the meetings, and its recording joins the course

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-004 |
| Level / type | API / Positive |
| Steps | With a made-up Zoom: schedule at the same time until its hosts are taken; let Zoom fail; change one; send recording messages, false and repeated; fetch and watch the recording. |
| Expected | Each host has one meeting at a time; nothing is kept that Zoom refused; only signed messages count; the recording is fetched once and plays for learners only. |
| Latest result | Pass (710 ms) |
| Automated in | tests/e2e/89-live-classes.test.mjs |

## UT-AI: AI tutor, summaries and practice (unit)

### UT-AI-01 What the tutor reads of a page, and which passages fit a question

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-001 |
| Level / type | Unit / Positive |
| Steps | Read a page with a video, subtitles in two languages, text and code; search two pages for questions, one in another script. |
| Expected | Passages carry the time they are said; the ones that answer are found; a question that matches nothing brings the page being read. |
| Latest result | Pass (6 ms) |
| Automated in | tests/unit/study-aids.test.mjs |

### UT-AI-02 Summaries, questions, cards and a learner’s question are checked

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-001, FR-ADV-002, FR-ADV-003 |
| Level / type | Unit / Negative |
| Steps | Check good and broken data; look for a model without a key, with the stand-in, and with the stand-in on a live site. |
| Expected | Broken data is refused; without a key there is no model; the stand-in never runs on a live site. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/study-aids.test.mjs |

### UT-AI-03 What is sent to Claude and what is made of its replies

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-001, FR-ADV-002, FR-ADV-003 |
| Level / type | Unit / Positive |
| Steps | With a made-up Anthropic server: an answer with sources, a refusal, a summary, a reply cut off, and practice with a broken question. |
| Expected | Course passages go as documents with citations; sources map to their passages; refusals and cut-off replies are errors; broken questions are left out. |
| Latest result | Pass (57 ms) |
| Automated in | tests/unit/study-aids.test.mjs |

## API-AI: AI tutor, summaries and practice

### API-AI-01 The AI tutor answers enrolled learners from the course and names the lecture and time

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-001 |
| Level / type | API / Positive |
| Steps | Ask about something said in a video, something in a page’s text, and something only a quiz has; ask when not enrolled, signed out, with bad questions, and 41 times. |
| Expected | Answers name the page and the second; quizzes are never read; others are refused; the 41st question in a day gets 429. |
| Latest result | Pass (3196 ms) |
| Automated in | tests/e2e/88-ai-study.test.mjs |

### API-AI-02 A published lecture gets a summary under its video, which its instructor can change

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-002 |
| Level / type | API / Positive |
| Steps | Publish a course; read the player; edit, hide, show and rewrite the summary; try as others. |
| Expected | The summary appears without asking; edits show as plain text; hidden ones don’t show; only the course’s instructor can change it. |
| Latest result | Pass (460 ms) |
| Automated in | tests/e2e/88-ai-study.test.mjs |

### API-AI-03 Learners see practice only after the instructor approves it

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-003 |
| Level / type | API / Positive |
| Steps | Have practice written; read it as a learner; approve one question and an edited card; have more written; hide and delete. |
| Expected | Nothing shows before approval; who approved and when is kept; approved items stay when more is written. |
| Latest result | Pass (871 ms) |
| Automated in | tests/e2e/88-ai-study.test.mjs |

## API-CTR: Course titles and descriptions in other languages

### API-CTR-01 A course is found and shown under its translated title

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, FR-INS-005, FR-INS-009, FR-DSC-002 |
| Level / type | API / Positive |
| Steps | Save malformed translations, then a Hindi title, subtitle, description and outcome; submit and approve the course; with Hindi chosen read the course, search for it in Hindi and in English, and open My learning, the course page and the instructor’s courses; change the Hindi title and compare the versions. |
| Expected | Malformed ones are refused; readers of Hindi see the Hindi details and others the course’s own; what isn’t translated stays in English; both searches find it; the instructor sees the own title; the comparison names the change, which shows only once approved. |
| Latest result | Pass (5755 ms) |
| Automated in | tests/e2e/85-course-translations.test.mjs |
| Addresses visited | `/courses/tb-ctr-course` → `/learn/tb-ctr-course` → `/learn/tb-ctr-course?page=tbctrpage001` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#api-ctr-01-a-course-is-found-and-shown-under-its-translated-title) |

## UT-LNG: Qademy’s own pages in other languages (unit)

### UT-LNG-01 Every text of the translated pages is in every language

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008 |
| Level / type | Unit / Positive |
| Steps | Find the texts the web app translates; look each up in each language’s messages; compare the {values} in each pair. |
| Expected | None is missing or empty, and each translation has the values of its English text. |
| Latest result | Pass (116 ms) |
| Automated in | tests/unit/site-language.test.mjs |

### UT-LNG-02 A text without a translation shows in English, with its values

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008 |
| Level / type | Unit / Negative |
| Steps | Translate a known text, an unknown one, one named like a built-in property and one with values; read known and unknown language codes. |
| Expected | The known one is translated, the others stay as they are with values filled in; an unknown language is English. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/site-language.test.mjs |

### UT-LNG-03 Server pages take only components from client files

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008 |
| Level / type | Unit / Negative |
| Steps | Read every page and server component of the web app, and what each takes from files marked “use client”. |
| Expected | None takes a class name or a function, which would break the page or lose its style. |
| Latest result | Pass (60 ms) |
| Automated in | tests/unit/site-language.test.mjs |

### UT-LNG-04 A course’s translated title and description are read, checked and shown

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, FR-INS-005 |
| Level / type | Unit / Positive |
| Steps | Read good, empty and malformed translations; list the problems of one without a title; put one into an answer that names the course, a learning path with the same address and another course. |
| Expected | Blank lines go; malformed or too long ones are refused; a title is needed; only the course changes, what isn’t translated stays, and the answer itself is untouched. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/site-language.test.mjs |

## UT-CCK: Automatic checks of a lab’s code: comparing output, and checks in the builder (unit)

### UT-CCK-01 A program’s output is compared with what a check expects

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-011 |
| Level / type | Unit / Positive |
| Steps | Compare outputs that match, that differ in line ends, spaces at line ends and empty lines around, in case and in spaces inside; a check that only has to contain its text; a run with an error; malformed runs. |
| Expected | Only space at the ends is ignored. A run with an error never passes. Malformed runs are named. A hidden check loses its expected output. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/code-checks.test.mjs |

### UT-CCK-02 The course builder keeps, checks and compares a lab’s checks

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-011, FR-INS-004, FR-INS-009 |
| Level / type | Unit / Positive |
| Steps | Read a lab with checks, 11 checks, too long an output, and checks on a page that is no lab; list the problems of an unfinished check; write the lab as a course package and open it again; compare two versions; read the player’s script. |
| Expected | Checks stay on labs only, at most 10; a check without expected output can’t be submitted; the package keeps them; versions say “Checks” changed; the script is valid. |
| Latest result | Pass (520 ms) |
| Automated in | tests/unit/code-checks.test.mjs |

## UT-A11: Colours that are easy to see (unit)

### UT-A11-01 The brand’s colours are easy enough to see

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Unit / Positive |
| Steps | Work out the contrast of field borders and text on white and the two light greys. |
| Expected | Borders of fields at least 3 to 1; text and links at least 4.5 to 1. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/contrast.test.mjs |

## UT-LOD: Many learners at once: work kept, not repeated (unit)

### UT-LOD-01 What is kept of a course’s files is renewed as soon as they change

| Field | Value |
| --- | --- |
| Requirements | NFR-009 |
| Level / type | Unit / Positive |
| Steps | Read a course’s version, video pages and scripts; change a page, a script and the list of files in index.html; remove a file. |
| Expected | Unchanged files are worked out once; each change shows at once; a missing file is no crash. |
| Latest result | Pass (716 ms) |
| Automated in | tests/unit/repeated-work.test.mjs |

### UT-LOD-02 Kept date formats give each time zone its own day

| Field | Value |
| --- | --- |
| Requirements | NFR-009, FR-ACC-007 |
| Level / type | Unit / Positive |
| Steps | Ask twice for today’s date in four time zones, and whether real and made-up zones exist. |
| Expected | The right day for each, both times; made-up zones, abbreviations and other values are refused both times. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/repeated-work.test.mjs |

## UT-SPD: Speed: pages of courses (unit)

### UT-SPD-01 Links to the pages of courses

| Field | Value |
| --- | --- |
| Requirements | NFR-007, NFR-008 |
| Level / type | Unit / Positive |
| Steps | Work out the page numbers to link to on the first, a middle and the last page, for 1 to 42 pages. |
| Expected | The first, the last, the current page and those beside it, once each and in order, with dots only where two or more are left out. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/page-links.test.mjs |

## UT-SEC: Security: sealed lesson code, addresses, headers, secrets and video files (unit)

### UT-SEC-01 Every course player and Try it script runs lesson code sealed off from the site

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | Unit / Negative |
| Steps | Seal js/player.js and js/try-it.js of every template, published course and draft; seal ones it does not know. |
| Expected | Python and workers run only through the sealed frame, whose sandbox never has allow-same-origin; the scripts still parse; an unknown player can’t run Python at all. |
| Latest result | Pass (92 ms) |
| Automated in | tests/unit/security.test.mjs |

### UT-SEC-02 Only a path on this site is followed after logging in

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | Unit / Negative |
| Steps | Check paths, other sites, addresses with tabs, line breaks and backslashes, scripts, and every ASCII character after the first slash. |
| Expected | Paths are kept; everything a browser could read as another site is refused. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/security.test.mjs |

### UT-SEC-03 Security headers, and changes only from Qademy’s own pages

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | Unit / Negative |
| Steps | Make the headers in development and production; send changes from Qademy’s addresses, other sites, look-alike addresses, a sealed frame (Origin: null) and a server (no Origin). |
| Expected | nosniff, same-origin framing and a policy always, HSTS in production; changes from other origins are 403 OTHER_SITE; reading is not affected. |
| Latest result | Pass (253 ms) |
| Automated in | tests/unit/security.test.mjs |

### UT-SEC-04 A live site doesn’t start with missing or example secrets

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | Unit / Negative |
| Steps | Check settings in production with a missing, short or example AUTH_SECRET and example database, search and storage passwords; and in development. |
| Expected | Each is named as a problem without showing its value; development starts with the example file. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/security.test.mjs |

### UT-SEC-05 An uploaded “video” can’t make the converter open other files

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | Unit / Negative |
| Steps | Give ffmpeg, with the worker’s settings, a concat list and an HLS playlist named .mp4 that name another file, and a real video. |
| Expected | The lists are refused without opening the file they name; the real video reads. |
| Latest result | Pass (539 ms) |
| Automated in | tests/unit/security.test.mjs |

### UT-SEC-06 On a live site nobody gets a regional price by claiming a country

| Field | Value |
| --- | --- |
| Requirements | NFR-004, FR-PAY-013 |
| Level / type | Unit / Negative |
| Steps | In production, work out the price country with no COUNTRY_HEADER, a wrong one and Cloudflare’s; with made-up headers, a country chosen at sign-up, and an unknown country. |
| Expected | Usual prices until the header is named. Then only that header counts, and an account must be seen in its own country. While developing, all three known headers work. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/security.test.mjs |

## UT-SEO: Sitemap and search-engine data (unit)

### UT-SEO-01 The sitemap lists every page worth finding once, and robots.txt names it

| Field | Value |
| --- | --- |
| Requirements | NFR-011 |
| Level / type | Unit / Positive |
| Steps | Make the sitemap and robots.txt from a course, categories, a landing page and a learning path; with no paths; with more than 50,000 courses; without the site’s address. |
| Expected | Valid XML with & escaped and dates only when known; at most 50,000 addresses; no path page without paths; nothing in the sitemap is refused by robots.txt. |
| Latest result | Pass (17 ms) |
| Automated in | tests/unit/seo.test.mjs |

### UT-SEO-02 A course’s structured data says what its page shows

| Field | Value |
| --- | --- |
| Requirements | NFR-011 |
| Level / type | Unit / Positive |
| Steps | Make the schema.org Course for a paid course, one with reviews, a picture and a sale, a free one, and ones of different lengths. |
| Expected | Name, description, provider, price in rupees (the sale price during a sale), level, study time and instructor; a rating only with reviews and a picture only when there is one. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/seo.test.mjs |

### UT-SEO-03 Descriptions are short, and course text can’t break out of the structured data

| Field | Value |
| --- | --- |
| Requirements | NFR-011 |
| Level / type | Unit / Positive |
| Steps | Describe courses with and without a subtitle and with a very long one; put </script> in a title; make breadcrumbs and a course list. |
| Expected | At most 300 characters, cut between words; no < in the output, and it reads back the same; positions from 1 with full addresses. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/seo.test.mjs |

## UT-CKC: Cookie consent (unit)

### UT-CKC-01 The consent cookie says which optional cookies are allowed

| Field | Value |
| --- | --- |
| Requirements | NFR-005 |
| Level / type | Unit / Positive |
| Steps | Write and read each combination, then odd and older values. |
| Expected | Each combination comes back; anything else means the person hasn’t chosen. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/cookie-consent.test.mjs |

### UT-CKC-02 Every cookie in the code is listed on Cookie settings

| Field | Value |
| --- | --- |
| Requirements | NFR-005 |
| Level / type | Unit / Positive |
| Steps | Find the cookie names in the source code and compare them with the list. |
| Expected | None is missing. |
| Latest result | Pass (69 ms) |
| Automated in | tests/unit/cookie-consent.test.mjs |

## UT-AFF: Affiliate program: commission, links and statements (unit)

### UT-AFF-01 The commission is a percentage of the price without GST, and the program’s rules have limits

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011 |
| Level / type | Unit / Positive |
| Steps | Work out commissions, the part of a payout that is commission, and check good and bad rules and reasons. |
| Expected | 10% of ₹1,000 net is ₹100, rounded to the paisa; a payout never counts commission twice; each problem is said in words. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/affiliates.test.mjs |

### UT-AFF-02 Affiliate links lead only to the home page, the catalog or a course

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011 |
| Level / type | Unit / Positive |
| Steps | Make links, and try addresses of other sites, other pages and strange paths. |
| Expected | Course and catalog links are made; everything else becomes the home page or is refused. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/affiliates.test.mjs |

### UT-AFF-03 Statements show commissions

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011, FR-INS-019 |
| Level / type | Unit / Positive |
| Steps | Make the CSV and PDF statement of an affiliate who doesn’t teach. |
| Expected | The commission has its own line with its percentage; the balance adds up; the wording is for an affiliate. |
| Latest result | Pass (76 ms) |
| Automated in | tests/unit/affiliates.test.mjs |

## UT-SGR: Study groups: what one holds and its plan (unit)

### UT-SGR-01 A study group needs a name, a size and a whole plan or none, and a message some words

| Field | Value |
| --- | --- |
| Requirements | FR-COM-004 |
| Level / type | Unit / Positive |
| Steps | Tidy and check groups and messages with missing, long and impossible parts. |
| Expected | Each problem is said in plain words; good ones pass. |
| Latest result | Pass (19 ms) |
| Automated in | tests/unit/study-groups.test.mjs |

### UT-SGR-02 A group’s plan says how much of the course should be done by today

| Field | Value |
| --- | --- |
| Requirements | FR-COM-004, FR-NOT-007 |
| Level / type | Unit / Positive |
| Steps | Work out a ten-day plan before, during and after it; check that groups can be reported and their notifications turned off. |
| Expected | Nothing before it starts, half on the middle day, never over 100%; both are covered. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/study-groups.test.mjs |

## UT-NWS: Newsletters: what one holds and who it is for (unit)

### UT-NWS-01 A newsletter needs a subject and text, links only to Qademy, and says who it is for

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-005 |
| Level / type | Unit / Positive |
| Steps | Tidy and check newsletters with missing and long parts, half a button and links to other sites; put audiences into words. |
| Expected | Problems are said in plain words; only pages on Qademy can be linked; the audience names its group, subject and countries. |
| Latest result | Pass (11 ms) |
| Automated in | tests/unit/newsletters.test.mjs |

## UT-LPA: Learning paths: the rules and the combined certificate (unit)

### UT-LPA-01 A learning path needs a title, a summary and 2 to 20 courses, and is earned by completing every one

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-004 |
| Level / type | Unit / Positive |
| Steps | Tidy and check paths with too few, enough and too many courses, long texts and bad addresses; decide who has completed a path; order the paths someone has begun. |
| Expected | Each course counts once and the order is kept; problems are said in plain words; an unpublished path may lack courses; only every course earns it; the nearest to finished comes first. |
| Latest result | Pass (17 ms) |
| Automated in | tests/unit/learning-paths.test.mjs |

### UT-LPA-02 The combined certificate’s PDF names the path and lists its courses

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-004 |
| Level / type | Unit / Positive |
| Steps | Make the PDF for two courses, one with a Tamil title, and for 20 courses with long titles. |
| Expected | It says learning path, with the title, every course and the code, and no instructor. |
| Latest result | Pass (264 ms) |
| Automated in | tests/unit/learning-paths.test.mjs |

## UT-ACH: Achievements: streaks, badges, points and ranking (unit)

### UT-ACH-01 A streak counts days in a row and lasts until a whole day is missed

| Field | Value |
| --- | --- |
| Requirements | FR-COM-005 |
| Level / type | Unit / Positive |
| Steps | Work out the streak from days over a new year, out of order, repeated, up to today, yesterday and the day before, and with a day still to come. |
| Expected | Current and longest streaks are right; yesterday’s streak still stands, an older one is over; the message says what to do today. |
| Latest result | Pass (3 ms) |
| Automated in | tests/unit/achievements.test.mjs |

### UT-ACH-02 Badges are earned at their targets, and each kind of learning has its points

| Field | Value |
| --- | --- |
| Requirements | FR-COM-005 |
| Level / type | Unit / Positive |
| Steps | Find the badges for counts just below and at each target; write the notification for one badge and for two; count points. |
| Expected | Badges come at the target and not before; keys and names are unique; several badges share one notification; points match the rules. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/achievements.test.mjs |

### UT-ACH-03 The leaderboard ranks by points, with ties sharing a place

| Field | Value |
| --- | --- |
| Requirements | FR-COM-005 |
| Level / type | Unit / Positive |
| Steps | Rank five people with a tie, one without points and the reader below the rows shown; rank with the reader among them. |
| Expected | Ties share a place and the next place is skipped; nobody without points is listed; the reader sees their own place once. |
| Latest result | Pass (14 ms) |
| Automated in | tests/unit/achievements.test.mjs |

## UT-REC: Course recommendations: choosing, ordering and explaining them (unit)

### UT-REC-01 Courses are recommended by interests and by what someone learns

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-008 |
| Level / type | Unit / Positive |
| Steps | Choose from made-up courses with no interests or learning, by interest, after completing the first course of a path, by subjects learned lately and long ago, and by level. |
| Expected | Nothing known gives nothing. Interests match whole words only, so Java is not JavaScript. The next course of a path comes first; older learning, lower levels and skipped levels count less. |
| Latest result | Pass (8 ms) |
| Automated in | tests/unit/recommendations.test.mjs |

### UT-REC-02 Recommendations mix subjects, say why, and never tell of one learner

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-008 |
| Level / type | Unit / Boundary |
| Steps | Give two and then three learners who take both courses; saved courses; ratings; twelve courses of one subject; every kind of reason. |
| Expected | Fewer than three learners in common say nothing. Ratings only settle ties. At most ten, four of a subject before others, each with its reason in words. |
| Latest result | Pass (6 ms) |
| Automated in | tests/unit/recommendations.test.mjs |

## UT-SUBT: Subtitles: files, languages and markup (unit)

### UT-SUBT-01 Subtitles files are read, and their language found

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008 |
| Level / type | Unit / Boundary |
| Steps | Read SubRip and WebVTT files, with Windows line ends, colours and signs, and files that aren’t subtitles; find the language in file names; search in Hindi. |
| Expected | SubRip becomes WebVTT with the same lines and times, WebVTT stays as it is, and others are refused with the reason. A language chosen for one region serves another. |
| Latest result | Pass (14 ms) |
| Automated in | tests/unit/subtitles.test.mjs |

### UT-SUBT-02 Uploaded subtitles in a page, and a course’s count of them

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008 |
| Level / type | Unit / Positive |
| Steps | Write a video’s markup with uploaded subtitles and with some from another site; count the subtitles of a course. |
| Expected | Uploaded ones load from the player’s own address, without CORS. The course counts its videos and those with each language. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/subtitles.test.mjs |

### UT-SUBT-03 Subtitles of a promo video are checked

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008 |
| Level / type | Unit / Negative |
| Steps | Check a course’s details with promo subtitles on a video file, on YouTube, without a language and in the wrong form; compare two versions. |
| Expected | They need a video that plays in Qademy, and a language and a file each. A comparison shows that they changed. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/subtitles.test.mjs |

## UT-TEAM: Seats for teams: details, invitations and invoices (unit)

### UT-TEAM-01 Company details, seat numbers and pasted email addresses are checked

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-012 |
| Level / type | Unit / Boundary |
| Steps | Check right and wrong names, GSTINs, addresses and seat numbers; read a pasted list of people. |
| Expected | Each problem is given for its field. Names with links are refused, an address given twice counts once, and what isn’t an address is listed. |
| Latest result | Pass (4 ms) |
| Automated in | tests/unit/business.test.mjs |

### UT-TEAM-02 A company’s invoice is in its name, with IGST when its GSTIN is from another state

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-012, FR-PAY-004 |
| Level / type | Unit / Positive |
| Steps | Issue invoices for companies in another state, in the seller’s, without a GSTIN, and when the seller has none; read the PDF. |
| Expected | IGST and the company’s state as place of supply for another state, otherwise CGST and SGST; a receipt has no tax. The PDF shows the company, its address and GSTIN, and the seats. |
| Latest result | Pass (301 ms) |
| Automated in | tests/unit/business.test.mjs |

## UT-RGN: Regional prices: regions, and whose prices someone gets (unit)

### UT-RGN-01 A price region is checked: its name, countries and lower prices

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-013 |
| Level / type | Unit / Boundary |
| Steps | Check regions with wrong names, countries and prices; lower prices by a percentage. |
| Expected | Each problem is given for its part. A country is in one region only, never India; each price is whole rupees, from ₹100 and under the usual one. A percentage rounds to ₹10. |
| Latest result | Pass (23 ms) |
| Automated in | tests/unit/regional-prices.test.mjs |

### UT-RGN-02 Whose prices someone gets depends on their account’s country and where they are

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-013 |
| Level / type | Unit / Security |
| Steps | Work it out for accounts and guests, with and without a country from the content network. |
| Expected | The account’s country counts, but only while the visitor isn’t seen in another. A guest gets the prices of where they are. Otherwise the usual prices. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/regional-prices.test.mjs |

## UT-GIFT: Gifts: who a gift is for (unit)

### UT-GIFT-01 Who a gift is for is tidied and checked, by field

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-010 |
| Level / type | Unit / Boundary |
| Steps | Check good, wrong and own email addresses, names and messages at and over their limits, and messages with links. |
| Expected | One valid address that isn’t the buyer’s; a name up to 80 and a message up to 300 characters, without links. Each problem is given for its field. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/gifts.test.mjs |

## UT-SUB: Subscriptions: settings, paid periods, reminders, and splitting a month’s income by learning (unit)

### UT-SUB-01 Subscription settings are checked, and a period ends the same day a month or a year later

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008 |
| Level / type | Unit / Boundary |
| Steps | Check settings with wrong prices and shares; work out ends from 24 December, 31 January and 29 February; ask whether the next period can be paid. |
| Expected | Each problem gets a sentence and the placeholders are off sale. Short months end on their last day, in India time. At most one period can be paid ahead. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/subscriptions.test.mjs |

### UT-SUB-02 A payment’s months add up to it, and a pool is split by learning days to the paisa

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008 |
| Level / type | Unit / Positive |
| Steps | Divide a year’s payment between its months, for several amounts; split pools by days that don’t divide evenly, and by none. |
| Expected | Every sum is exact; odd paise go to the largest remainders; without learning nothing is given out. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/subscriptions.test.mjs |

### UT-SUB-03 Reminders are due 3 days before a month ends and 14 before a year, not after cancelling; courses not opted in are in no sale

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-009, FR-INS-012 |
| Level / type | Unit / Boundary |
| Steps | Ask on both sides of each limit, cancelled and ended; find the sale of a course in and out of sales. |
| Expected | Due only within the limit while running and not cancelled. Only the course that opted in is on sale. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/subscriptions.test.mjs |

### UT-SUB-04 When an automatically renewed period ends, and when renewal can still be turned on

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008 |
| Level / type | Unit / Boundary |
| Steps | Work out the end of a renewed month with Razorpay’s own end, without one and with one that makes no sense; the days it stays open; turn renewal on two days before the end and a second later. |
| Expected | Razorpay’s end is used when it is near ours, so the next charge falls on it. The courses stay open 4 more days. Two days before is the last moment to turn it on. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/subscriptions.test.mjs |

## UT-TRN: Transcripts: reading a video’s captions file, searching its lines and the line being spoken (unit)

### UT-TRN-01 A WebVTT captions file becomes transcript lines with their times; notes, styles, tags and repeated lines are left out

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-010 |
| Level / type | Unit / Positive |
| Steps | Read a WebVTT file with a header, a note, a style, a cue with an id and settings, a voice tag, a line repeated by the next cue, a comma in a time, two lines with an inner time tag, an hour-long time with entities, and a cue with no text; then an SRT file, a near-WebVTT header, an empty file, cues out of order and a file over 10,000 cues. |
| Expected | Three lines: “Hello & welcome” from 0.5 to 4 seconds (kept once), “Café loops second line” and “Late été <tag>” at 1:02:03. The SRT file and the wrong header are not read; the empty file has no lines; lines come in time order, and at most 10,000 are kept. |
| Latest result | Pass (31 ms) |
| Automated in | tests/unit/transcript.test.mjs |

### UT-TRN-02 A transcript search finds the lines with every word, ignoring case and accents, and the line being spoken follows the time

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-010 |
| Level / type | Unit / Positive |
| Steps | Search four lines for one word in capitals, two words with extra spaces and without an accent, two words in another order, a word no line has and only spaces; find the line being spoken before the start, at and between line starts and after the end. |
| Expected | The two lines about loops; the café line; the line with both words; nothing for a missing word or spaces. No line before the first starts, then the last line started at each time. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/transcript.test.mjs |

## UT-NTE: Notes and bookmarks: what a note may hold, its time, the order of notes and the Markdown download (unit)

### UT-NTE-01 A note needs text and a bookmark no label; text and labels have a length limit, and the time is a second within the video

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-009 |
| Level / type | Unit / Negative |
| Steps | Check notes with text, spaces, no text, text that is not a string and text at and over the limit; bookmarks with no label and too long a label; an unknown kind; times that are negative, text, not a number, endless and over 24 hours. Show times as the player does. |
| Expected | Notes keep their trimmed text and the time rounded down to the second; empty ones are NOTE_EMPTY and too long ones NOTE_TOO_LONG; a bookmark is fine without a label; an unknown kind is NOTE_BAD_KIND and each bad time NOTE_BAD_TIME. Times read 0:00, 0:05, 3:24 and 1:02:03. |
| Latest result | Pass (16 ms) |
| Automated in | tests/unit/lecture-notes.test.mjs |

### UT-NTE-02 Notes are listed in the course’s order, page by page and by time, and download as Markdown with a heading for each page

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-009 |
| Level / type | Unit / Positive |
| Steps | Sort notes on two pages and a page no longer in the course, with and without times and two at the same time; turn notes, a bookmark with a label and a note of two lines into Markdown, and no notes. |
| Expected | A page’s own notes (no time) first, then by time, then oldest first, pages in the course’s order and the removed page last. The Markdown has the course title, a heading per page, each note with its time, the bookmark with its label and the second line indented; with no notes it says so. |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/lecture-notes.test.mjs |

## UT-CVR: Course versions: what changed in the details, outcomes and curriculum, and in page text (unit)

### UT-CVR-01 Comparing two versions lists the course details and price that changed and the outcomes and requirements added or removed

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009 |
| Level / type | Unit / Positive |
| Steps | Compare a version with a copy of itself, with one whose title has spaces around it and whose quiz keys are in another order, and with one with a new title, category, level, price, promo video, outcome and no requirements; name versions and prices. |
| Expected | The same twice; then the title, category, level, price (Free to ₹499) and promo video before and after, in the builder’s order, an outcome added and one removed, a requirement removed, and no curriculum change. Versions are Version 3, Change in progress, Change waiting for review and Change sent back. |
| Latest result | Pass (16 ms) |
| Automated in | tests/unit/course-versions.test.mjs |

### UT-CVR-02 The curriculum comparison finds modules, lessons and pages added, removed, renamed, moved and changed, and shows the text that changed

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009 |
| Level / type | Unit / Positive |
| Steps | Swap two pages within their lesson, move one to another lesson, rename a page and change its text, change a quiz and a page’s downloads, remove a module with its lesson and add one with a lesson and page; compare texts of 20 lines with one line changed, and a text over 2,000 lines. |
| Expected | The new and removed modules once each (not their lessons and pages), one of the two swapped pages as moved within its lesson, the one moved from Data › Lists, the renamed page with its old title, and the changed parts (Text, Quiz, Downloads); the counts before and after. The text shows the changed line with two lines either side and gaps for the rest; the long text is too long to compare. |
| Latest result | Pass (1 ms) |
| Automated in | tests/unit/course-versions.test.mjs |

## UT-ADM: Who manages accounts, and the reason rule (unit)

### UT-ADM-01 Super admins and support admins manage accounts; only super admins act on staff; moderators and finance admins do neither

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011 |
| Level / type | Unit / Positive |
| Steps | canManageUsers, isSuperAdmin, isStaff and canReview for a learner, an instructor, a business admin, a plain admin, a super admin, a support admin, a content moderator, a finance admin, and an admin role without the ADMIN role. |
| Expected | Plain admins, super admins and support admins manage accounts; only plain admins and super admins are super admins; everyone with the ADMIN role or an admin role is staff; reviewing courses is unchanged; an admin role without the ADMIN role grants nothing. |
| Latest result | Pass (61 ms) |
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
| Latest result | Pass (49 ms) |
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

## UT-VER: Instructor verification: identity and tax details, and the PAN check (unit)

### UT-VER-01 Good identity and tax details are tidied, the PAN is shown masked, and a GSTIN's check character is worked out

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-009 |
| Level / type | Unit / Positive |
| Steps | verificationProblems on a name with extra spaces, a PAN typed in lower case with a space, no GSTIN, and then a real-format GSTIN for that PAN; maskPan; gstinCheckChar and isGstinValid on 27AAPFU0939F1ZV; documentTypeOf on the first bytes of a JPEG, a PNG and a PDF; canVerifyInstructors for each role. |
| Expected | The name's spaces are squeezed, the PAN is upper-cased without spaces and an empty GSTIN is null; the PAN shows as ABCPE••••F, never its digits, and a GSTIN as 27ABCPE••••F1Z and its last character; the check character of 27AAPFU0939F1Z is V and the GSTIN is valid; the three files are recognised by their bytes; finance admins, super admins and full admins may verify, content moderators, support, instructors and learners may not. |
| Latest result | Pass (41 ms) |
| Automated in | tests/unit/verification.test.mjs |

### UT-VER-02 Bad names, PANs, GSTINs and files are refused, each with a reason; a PAN not in the register can never be approved

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-009 |
| Level / type | Unit / Negative |
| Steps | verificationProblems with nothing; a 1-character name, a 121-character name and one with only digits; seven malformed PANs (too short, digits first, a fourth letter that is not a holder type); a GSTIN of the wrong length, one with a wrong check character and one for another PAN. documentTypeOf on a GIF, an .exe and an empty file. approvalProblem for each PAN check result, with and without a note. |
| Expected | Each is refused with a sentence saying what to fix (nothing given lists the name and the PAN); the GIF, .exe and empty file are not accepted. A PAN not found can't be approved, even with a note; a name mismatch or an unchecked PAN needs a note of at least 10 characters; a match needs none. |
| Latest result | Pass (0 ms) |
| Automated in | tests/unit/verification.test.mjs |

### UT-VER-03 PANs are kept encrypted (AES-256-GCM): tampering is caught, production needs its own key, and the sandbox PAN check gives each outcome

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-009, NFR-005 |
| Level / type | Unit / Security |
| Steps | encrypt a PAN twice and decrypt both; change one character of a value and decrypt it; decrypt with another key; lookupHash the PAN twice. With NODE_ENV=production and no DATA_ENCRYPTION_KEY, and with a short key, ask canEncrypt. checkPan with PANs whose digits are 1234, 9999, 0000 and 8888, and with PAN_CHECK_PROVIDER=off; ask for the provider in production. |
| Expected | The two values differ and neither contains the PAN; both decrypt to it; the changed value and the other key give null, not the PAN; the lookup hash is the same both times and is not the PAN. Production without a key, or with a short one, cannot encrypt. The sandbox answers MATCH with the name, MISMATCH with another name, NOT_FOUND, and UNCHECKED when it fails; off and production give UNCHECKED and no provider. |
| Latest result | Pass (357 ms) |
| Automated in | tests/unit/verification.test.mjs |

## UT-PREF: Preferences: time zones and course languages (unit)

### UT-PREF-01 Time zones: only real ones count, under their current names; dates are shown in the person's time zone, India time by default

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-007 |
| Level / type | Unit / Positive |
| Steps | isTimeZone with real zones (old names included), abbreviations, offsets and made-up zones; currentZoneName for Asia/Calcutta and Europe/Kiev; the chooser's list and its labels, in winter and summer; formatInZone for one moment in India, London, Los Angeles, Kiritimati and UTC in each style, with an unknown zone, no zone and no moment. |
| Expected | Real zones count, IST, +05:30 and Mars/Base do not; old names become Asia/Kolkata and Europe/Kyiv. The list starts with UTC, then A–Z under current names (Asia/Kolkata, not Asia/Calcutta), labelled like "Asia/Kolkata (GMT+5:30)", with summer time. 20:30 UTC on 15 December is 2:00 am on 16 December in India and 8:30 pm on the 15th in London; an unknown or missing zone gives India time; no moment gives nothing. Guests and tax documents use India time. |
| Latest result | Pass (83 ms) |
| Automated in | tests/unit/preferences.test.mjs |

### UT-PREF-02 Course languages: language codes only, repeats dropped, at most 10; every problem is listed; languages are named in English with their own name

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-007 |
| Level / type | Unit / Negative |
| Steps | parseCourseLanguages with a list with repeats and spaces, a cookie value, empty values, names instead of codes, wrong case, other types, 10 and 11 languages; preferenceProblems with nothing, good values and two bad ones; the chooser's languages; languageLabel and languageList. |
| Expected | Codes are trimmed with repeats dropped and their order kept; "en,pt-BR" is read; empty is every language; "English", "en_US", "EN" and 11 languages are refused. Two bad values give both problems. The chooser starts with English, Hindi and Bengali; Hindi is "Hindi (हिन्दी)"; lists read "English, Hindi and Tamil". |
| Latest result | Pass (2 ms) |
| Automated in | tests/unit/preferences.test.mjs |

## UT-TWO: Two-step sign-in: codes, backup codes and who must use it (unit)

### UT-TWO-01 Two-step sign-in: codes are read as people type them, backup codes avoid look-alike characters, and staff must use it

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-006 |
| Level / type | Unit / Negative |
| Steps | readTwoStepCode with six digits, spaces, a dash, a leading zero, five and seven digits, letters, other digits and other types; readBackupCode in either case, with and without the dash, too short and too long and with 0, 1 and l; formatBackupCode; twoStepRequired for each role; the limits. |
| Expected | Six digits are read with spaces and a dash removed and the leading zero kept; anything else is refused. Backup codes are 10 characters without 0, 1, i, l or o, read in any case and shown as xxxxx-xxxxx. Staff (any admin) must use it; learners, instructors and business admins need not. Codes are 6 digits for 10 minutes, 5 tries, a new one after 60 seconds, 10 backup codes. |
| Latest result | Pass (58 ms) |
| Automated in | tests/unit/two-step.test.mjs |

## API-SUP: Sign-up and email verification (API)

### API-SUP-01 A new email gets a 6-digit code by email through the job queue

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003, FR-NOT-001, NFR-009 |
| Level / type | API / Positive |
| Steps | POST /auth/signup/code with a new email; read the Mailpit inbox. |
| Expected | 202 {ok:true}; within 15 s an email "<code> is your Qademy verification code" arrives, with the same 6-digit code in its text and a 10-minute expiry. |
| Latest result | Pass (1345 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-02 A registered email gets the same reply and an "account exists" email, not a code

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/signup/code with the seeded account's email; read the inbox. |
| Expected | Same 202 body as for a new email; the email offers log-in and password reset and holds no code. |
| Latest result | Pass (366 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-03 Asking for another code within 60 seconds is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Negative |
| Steps | Request a code twice in a row for the same email. |
| Expected | Second reply 429 TOO_MANY_ATTEMPTS with retryAfterSeconds between 1 and 60. |
| Latest result | Pass (22 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-04 No more than 5 codes an hour for one email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Request 5 codes (moving each one back past the 60 s wait in the database), then a 6th. |
| Expected | The 6th is refused with 429 and a one-hour wait. |
| Latest result | Pass (69 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-05 Badly formed email or code is rejected

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST signup/code with "not-an-email"; POST signup/verify with codes "12345" and "abcdef". |
| Expected | 400 for each. |
| Latest result | Pass (6 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-06 A wrong code says how many tries are left

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Request a code, then verify a different 6-digit code. |
| Expected | 400 SIGNUP_CODE_INVALID, "4 tries left". |
| Latest result | Pass (361 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-07 After 5 wrong codes even the right code is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Enter 5 wrong codes, then the right one. |
| Expected | The 5th wrong try and the right code get 400 SIGNUP_CODE_EXPIRED. |
| Latest result | Pass (379 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-08 A code stops working after 10 minutes

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Request a code and move its expiry into the past in the database; verify it. |
| Expected | 400 SIGNUP_CODE_EXPIRED; the stored expiry was 10 minutes after the request. |
| Latest result | Pass (356 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-09 Only the newest code works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Security |
| Steps | Request code A, skip the 60 s wait, request code B; verify A, then B. |
| Expected | A is refused (SIGNUP_CODE_INVALID); B returns a proof. |
| Latest result | Pass (720 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-10 The right code returns a one-time proof

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Positive |
| Steps | Verify the emailed code. |
| Expected | 200 with a proof token of at least 40 characters; only its SHA-256 is stored. |
| Latest result | Pass (366 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-11 A password that breaks the rules is refused, with every failed rule listed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST /auth/signup with a valid proof and the password "short". |
| Expected | 400 PASSWORD_RULES with failed = length, uppercase, special; no account created. |
| Latest result | Pass (384 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-12 The account is not created unless the Terms are accepted

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-005 |
| Level / type | API / Negative |
| Steps | POST /auth/signup with termsAccepted false. |
| Expected | 400; no account created. |
| Latest result | Pass (364 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-13 An unknown proof cannot create an account

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/signup with a made-up proof. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED. |
| Latest result | Pass (4 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-14 A proof expires 60 minutes after the code was confirmed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003 |
| Level / type | API / Negative |
| Steps | Confirm a code, move the confirmation time back 61 minutes in the database, then create the account. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED. |
| Latest result | Pass (372 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-15 Creating the account signs the person in and stores what they agreed to

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003, NFR-003, NFR-005 |
| Level / type | API / Positive |
| Steps | POST /auth/signup with a valid proof and details; GET /auth/me with the returned cookie; read the User row. |
| Expected | 201 with name, email and initials; qademy_session cookie is HttpOnly, SameSite=Lax, 30 days; /auth/me returns the user; the row has the verified date, Terms date, country, marketing choice, an scrypt hash and one history entry. |
| Latest result | Pass (571 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-17 A new account gets one welcome email

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-001, FR-ACC-001 |
| Level / type | API / Positive |
| Steps | Read the inbox of the account created in API-SUP-15; ask for a sign-up code for the same address again. |
| Expected | One "Welcome to Qademy" email, greeting the person by first name, with links to the courses and to My learning; asking again for that address sends the "already have an account" email and no second welcome. |
| Latest result | Pass (345 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

### API-SUP-16 A proof works only once

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-003, NFR-003 |
| Level / type | API / Security |
| Steps | Repeat the account creation with the proof already used. |
| Expected | 400 EMAIL_VERIFICATION_REQUIRED; still one account. |
| Latest result | Pass (7 ms) |
| Automated in | tests/e2e/1-signup.test.mjs |

## API-LOG: Log-in, sessions and log-out (API)

### API-LOG-01 Log-in with the right details starts a session

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Positive |
| Steps | POST /auth/login with the seeded account; GET /auth/me with the cookie. |
| Expected | 200 with the user and a qademy_session cookie (HttpOnly, SameSite=Lax); /auth/me returns the same user. |
| Latest result | Pass (6132 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-02 The email is matched without regard to case

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Positive |
| Steps | Log in with the seeded email in capitals. (Spaces around the email: see finding F-07.) |
| Expected | 200 with the email of the account in lower case. |
| Latest result | Pass (575 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-03 A wrong password and an unknown email get the same reply

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | Log in with a wrong password for a real account, then with an unknown email. |
| Expected | Both 401 with the same body: INVALID_CREDENTIALS, "The email or password is incorrect." |
| Latest result | Pass (669 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-04 Unknown emails take about as long as wrong passwords

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Time 3 log-ins of each kind and compare the medians. |
| Expected | The medians are within a factor of 3 of each other (both run a password hash). |
| Latest result | Pass (1423 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-05 Log-in is locked after 5 failures for an email

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Fail 5 log-ins for one email, then try again. |
| Expected | The 6th try gets 429 TOO_MANY_ATTEMPTS with a wait of 15 minutes or less. |
| Latest result | Pass (994 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-06 Badly formed log-in requests are rejected

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | API / Negative |
| Steps | POST /auth/login with an invalid email, then with an empty password. |
| Expected | 400 for each. |
| Latest result | Pass (6 ms) |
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
| Latest result | Pass (335 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-09 An expired session no longer signs anyone in

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Move a session's expiry into the past; GET /auth/me. |
| Expected | { user: null } and the Session row is deleted. |
| Latest result | Pass (285 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-10 Log-out ends the session on the server too

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/logout with the cookie; replay the old cookie on /auth/me. |
| Expected | 200 and the cookie is cleared; the replayed cookie returns { user: null }. |
| Latest result | Pass (209 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

### API-LOG-11 Logging in renews a password hash made with older settings

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | Give an account a p=1 hash, also in its password history after an earlier password; log in with a wrong password, then twice with the right one. |
| Expected | The wrong password changes nothing. The first right one replaces the hash with a p=5 one in both places and leaves the earlier password alone; the second works and changes nothing. |
| Latest result | Pass (789 ms) |
| Automated in | tests/e2e/2-login-session.test.mjs |

## API-PWR: Forgot and reset password (API)

### API-PWR-01 An unknown email gets the usual reply and no email is sent

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | POST /auth/password/forgot with an unknown email; wait 5 s; read the inbox. |
| Expected | 202 {ok:true}; no email to that address. |
| Latest result | Pass (9725 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-02 A registered email gets a reset link that works for 30 minutes

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | POST /auth/password/forgot for the seeded account; read the inbox and the token row. |
| Expected | 202 with the same body as for unknown emails; email "Reset your Qademy password" with a /reset-password?token= link; expiry 30 minutes after the request; only the link's hash is stored. |
| Latest result | Pass (484 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-03 Asking again within 60 seconds sends no second email

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Request a reset again straight away. |
| Expected | 202; still one reset email. |
| Latest result | Pass (3020 ms) |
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
| Latest result | Pass (10 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-06 A new password that breaks the rules is refused and the link still works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | POST /auth/password/reset with "password1"; check the token again. |
| Expected | 400 PASSWORD_RULES with failed = uppercase, special; the link is still valid. |
| Latest result | Pass (8 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-07 None of the last 3 passwords can be reused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Reset with each of the seeded account's 3 newest passwords. |
| Expected | 400 PASSWORD_REUSED with failed = history each time. |
| Latest result | Pass (1106 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-08 An expired link is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Negative |
| Steps | Move the link's expiry into the past; check it and try a reset. |
| Expected | { valid: false } and 400 RESET_TOKEN_INVALID. |
| Latest result | Pass (27 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-09 Only the newest link works

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Skip the 60 s wait and request a second link; check both. |
| Expected | The first is invalid, the second valid. |
| Latest result | Pass (361 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-10 Resetting saves the password, signs out everywhere and sends a confirmation

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, FR-NOT-001, NFR-003 |
| Level / type | API / Positive |
| Steps | Log in to get a session; reset with the account's oldest password (outside the last 3); call /auth/me with the old session; read the inbox. |
| Expected | 200 {ok:true}; the old session returns { user: null }; a "Your Qademy password was changed" email arrives. |
| Latest result | Pass (1309 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-11 A reset link works only once

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Security |
| Steps | Check the used link and try to reset with it again. |
| Expected | { valid: false } and 400 RESET_TOKEN_INVALID. |
| Latest result | Pass (8 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

### API-PWR-12 Only the new password logs in after a reset

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004 |
| Level / type | API / Positive |
| Steps | Log in with the previous password, then with the new one. |
| Expected | 401, then 200. |
| Latest result | Pass (710 ms) |
| Automated in | tests/e2e/3-password-reset.test.mjs |

## API-CAT: Course catalog and course pages (API)

### API-CAT-01 The category tree lists Programming languages with its four subcategories and their course counts

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | API / Positive |
| Steps | GET /catalog/categories. |
| Expected | Programming languages has Python, C, C++ and JavaScript, in that order; each count equals the published courses in it, and the parent count is their sum. |
| Latest result | Pass (358 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-02 Filtering by category or subcategory returns exactly the published courses in it

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses with no filter, with category=programming-languages, and with sub=<each subcategory>; compare with the database. |
| Expected | The unfiltered and category lists hold every published course; each subcategory list holds exactly that subcategory's published courses, in learning-path order. |
| Latest result | Pass (60 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-03 A course that is not published is neither listed nor shown

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001, FR-DSC-004 |
| Level / type | API / Security |
| Steps | Set one course to DRAFT in the database; GET the list, its subcategory and its course page; then publish it again. |
| Expected | It is missing from both lists, its page returns 404, and the category counts drop by one. |
| Latest result | Pass (34 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-04 Keyword search, a category-name search and the level filter narrow the list

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002, FR-DSC-003 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses?q=oop, ?q=C, ?q=essentials&level=BEGINNER, and ?q=zzzz-no-match. |
| Expected | oop finds Advanced OOP in Python first; C finds the C courses only (not every title containing "c"); the level filter keeps beginner courses only, with the Essentials courses (the title matches) first; a search with no match returns an empty list. |
| Latest result | Pass (54 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-05 Invalid filter values are rejected

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-003 |
| Level / type | API / Negative |
| Steps | GET /catalog/courses with level=EXPERT, sort=price, category='; DROP TABLE' and q longer than 100 characters; then with an unknown parameter. |
| Expected | 400 for each bad value; an unknown parameter is ignored (200, same list as no filter). |
| Latest result | Pass (14 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-06 The course page carries every field FR-DSC-004 lists

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Positive |
| Steps | GET /catalog/courses/<slug> for every published course. |
| Expected | Title, subtitle, description, outcomes, requirements, instructor name and bio, rating, enrolment count, price, last-updated date and a syllabus of sections with lectures; section durations add up to their lectures. |
| Latest result | Pass (168 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-07 An unknown or malformed course address returns 404

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Negative |
| Steps | GET /catalog/courses/no-such-course, /catalog/courses/UPPER_case and /catalog/courses/..%2Fetc. |
| Expected | 404 with code COURSE_NOT_FOUND each time. |
| Latest result | Pass (6 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### API-CAT-08 Each imported syllabus matches its course package

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | API / Positive |
| Steps | For each course with a contentPath, load the package under COURSES_DIR (its content files in a vm context) and compare with GET /catalog/courses/<slug>. Skipped when COURSES_DIR is not set. |
| Expected | Same title, the same modules in order, and the same pages (titles and order) in each module. |
| Latest result | Pass (424 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

## API-LRN: Enrolment, course player and progress (API)

### API-LRN-01 A guest sees which pages of a course are free previews

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005 |
| Level / type | API / Positive |
| Steps | GET /learning/courses/<slug>/state without a session, for a free and a paid course. |
| Expected | Not signed in, not enrolled, the free flag matches the price, 5 preview pages that are the first 5 lectures, and the first page to resume at. |
| Latest result | Pass (993 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-02 A guest gets the full content of preview pages only; the rest is locked

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005 |
| Level / type | API / Security |
| Steps | GET /learn-player/<slug>/content.js (through the web app) without a session, and run it. |
| Expected | Every page is listed; the 5 preview pages keep their content; every other page is a locked notice with no code, solution, hint or quiz, and is listed in QADEMY_SITE.locked. |
| Latest result | Pass (16 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-03 The player is served without the old gate, and raw content and other files are refused

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005, FR-LRN-006 |
| Level / type | API / Security |
| Steps | GET index.html, css/qademy.css, js/access-gate.js, content/module1.js, a path with .. and a file outside css/, img/ and js/, through /learn-player. |
| Expected | index.html loads content.js and qademy-site.js, not access-gate.js or content/*.js, and may only be framed by the site; the stylesheet is served; the rest return 404. |
| Latest result | Pass (37 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-04 A signed-in learner can enrol in a free course, once

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001 |
| Level / type | API / Positive |
| Steps | POST /learning/enrollments { slug } for a free course, twice. |
| Expected | 200 with enrolled: true; one Enrollment row; the course learner count goes up by exactly one. |
| Latest result | Pass (55 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-05 Enrolling needs a session, a known course and, for now, a free one

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001, FR-PAY-001 |
| Level / type | API / Negative |
| Steps | POST /learning/enrollments without a session; for an unknown slug; for a paid course; with a malformed slug. |
| Expected | 401 NOT_SIGNED_IN, 404 COURSE_NOT_FOUND, 402 PAYMENT_REQUIRED and 400; no enrolment is created. |
| Latest result | Pass (19 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-06 Opening pages records progress and where to resume

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004, FR-DSH-002 |
| Level / type | API / Positive |
| Steps | As an enrolled learner, POST /learn-player/<slug>/progress { pageId } for two lesson pages, then GET the state. |
| Expected | Each page is complete, the progress percentage equals completed pages over all pages, and the course resumes at the last page opened. |
| Latest result | Pass (94 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-07 A quiz page completes only with a passing score, and every score is kept

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007, FR-LRN-003, FR-LRN-004 |
| Level / type | API / Positive |
| Steps | POST progress for a quiz page with no score, marking it complete by hand, and with a score of 100; then hand in the quiz (quiz/start and quiz/submit) with every answer wrong, then every answer right. |
| Expected | Not complete when opened; marking it complete is refused (400) and so is a score from the browser (400 QUIZ_MARKED_ON_SERVER); not complete after the wrong answers, complete after the right ones; two quiz attempts are stored with the scores the server worked out, 0 and 100. |
| Latest result | Pass (179 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-08 Progress cannot be recorded without enrolment, or for pages and scores that are not valid

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004 |
| Level / type | API / Security |
| Steps | POST progress without a session; for a course the learner is not enrolled in; for an unknown page; with a page id of another course; with scorePct 101. |
| Expected | 401, 403 NOT_ENROLLED, 404 PAGE_NOT_FOUND (twice) and 400; nothing is recorded. |
| Latest result | Pass (55 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-09 An enrolled learner gets every page, with their completed pages and resume point

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004, FR-LRN-006 |
| Level / type | API / Positive |
| Steps | GET content.js through /learn-player with the session of an enrolled learner who has completed pages. |
| Expected | No page is locked; QADEMY_SITE says enrolled and lists the completed pages and the page to resume at. |
| Latest result | Pass (35 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-13 The player gets the time of every page, lesson and module, as on the course page

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004 |
| Level / type | API / Positive |
| Steps | GET content.js through /learn-player as an enrolled learner and as a guest, and compare its times with the course in the catalog. |
| Expected | Every page has its time, locked pages too; module totals match the course page; every lesson has a total. |
| Latest result | Pass (48 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-10 Completing the last page completes the course

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004 |
| Level / type | API / Positive |
| Steps | Mark every page but one complete in the database, then POST progress for the last one. |
| Expected | progressPct is 100 and completedAt is set, on the reply and on the enrolment. |
| Latest result | Pass (105 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-11 My courses lists enrolments with progress and the page to continue from

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001, FR-DSH-002 |
| Level / type | API / Positive |
| Steps | GET /learning/my-courses as an enrolled learner, and without a session. |
| Expected | The course with its progress, pages completed out of total, and the last page opened; 401 without a session. |
| Latest result | Pass (15 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### API-LRN-12 The player is served in the Qademy brand

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-006 |
| Level / type | API / Positive |
| Steps | GET index.html, qademy-brand.css, the logo, favicon and watermark images and a brand font through /learn-player. |
| Expected | index.html loads the brand fonts and qademy-brand.css after the package stylesheet and says Qademy, not Qademy.tech; the stylesheet maps the brand palette (teal-600 for the main colour, gray-900 for the player chrome) onto the default theme; the logo and favicon are the brand files and the watermark is built from the brand logo; the font is served; other paths under _brand/ return 404. |
| Latest result | Pass (67 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

## API-PAY: Checkout, payments and purchases (API)

### API-PAY-01 Checkout needs a session and a paid, published course the learner does not have

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Negative |
| Steps | POST /payments/checkout without a session; for an unknown course; for a free course; with a malformed slug. |
| Expected | 401 NOT_SIGNED_IN, 404 COURSE_NOT_FOUND, 400 FREE_COURSE and 400; no order is created. |
| Latest result | Pass (1532 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-02 Checkout creates one pending order at the course price, and reuses it while it is open

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-PAY-002 |
| Level / type | API / Positive |
| Steps | POST /payments/checkout { slug } for a paid course, twice. |
| Expected | The same order both times: PENDING, one item for the course at its catalog price, the total equal to that price; the learner is not enrolled yet. |
| Latest result | Pass (62 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-03 A failed payment does not enrol the learner, and they can try again

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | API / Negative |
| Steps | Complete the test checkout with outcome failed, then check out again. |
| Expected | The order is FAILED with no receipt number; the learner is not enrolled; the next checkout is a new order. |
| Latest result | Pass (43 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-04 A successful payment enrols the learner, numbers the receipt and emails it

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-PAY-002, FR-PAY-004 |
| Level / type | API / Positive |
| Steps | Complete the test checkout with outcome paid; get the course state and content.js; read the inbox. |
| Expected | The order is PAID with a receipt number like QAD-YYYYMMDD-XXXXXXXX; the learner is enrolled, the learner count went up by one, no page is locked, and a receipt email with the course, the amount and the receipt number arrives. |
| Latest result | Pass (126 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-05 Confirming a paid order again changes nothing, and the course cannot be bought twice

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Negative |
| Steps | Complete the paid order again; check out the same course again. |
| Expected | Still PAID with the same receipt number; one enrolment, the learner count and the receipt emails unchanged; checkout returns 409 ALREADY_ENROLLED. |
| Latest result | Pass (1559 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-06 Payments cannot be confirmed for someone else, without a valid signature, or by a forged webhook

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002 |
| Level / type | API / Security |
| Steps | Another learner completes the first learner’s order; POST /payments/verify for a test-checkout order and with malformed values; POST the Razorpay webhook with no signature and with a wrong one. |
| Expected | 404 ORDER_NOT_FOUND; 400 PAYMENT_NOT_VERIFIED and 400; the webhook is refused (400, or 503 when no webhook secret is set); no order changes and nobody is enrolled. |
| Latest result | Pass (43 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-07 The purchase history lists the learner’s own orders, newest first

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Positive |
| Steps | GET /payments/orders as the learner, as another learner and without a session. |
| Expected | The learner’s paid and failed orders with course, amount, status and receipt number, newest first; the other learner sees none of them; 401 without a session. |
| Latest result | Pass (18 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-08 A paid course still cannot be joined through the free enrolment route

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Security |
| Steps | POST /learning/enrollments { slug } for a paid course as a learner who has not bought it. |
| Expected | 402 PAYMENT_REQUIRED, and no enrolment. |
| Latest result | Pass (11 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-09 UPI apps, credit and debit cards and net banking are all accepted and recorded

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-002, FR-PAY-004 |
| Level / type | API / Positive |
| Steps | In the test checkout, pay for three courses with UPI (Google Pay), a debit card and net banking (HDFC Bank); first try paying with no method, an unknown method, an unknown UPI app, a card with no type and an unknown bank. |
| Expected | The five bad payments are refused with 400 and leave the order pending; each good one is PAID, with its method and "UPI (Google Pay)", "Debit card" or "Net banking (HDFC Bank)" on the order and in the purchase history. |
| Latest result | Pass (268 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### API-PAY-10 Each learner has a cart of paid courses they don't have yet, up to 20

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Positive |
| Steps | Add two courses, one of them twice; remove one twice; read and change another learner's cart; use the cart without a session; add an unknown, unpublished, free and already bought course and a bad address; add 21 courses. |
| Expected | The cart lists the courses with current prices and the total; adding or removing twice changes nothing; learners only see and change their own cart; 401 without a session; the others are refused (404, 404, 400, 409, 400) with the reason; the 21st course is refused (409). |
| Latest result | Pass (2328 ms) |
| Automated in | tests/e2e/38-cart.test.mjs |

### API-PAY-11 One payment buys every course in the cart, with one receipt and one invoice

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-PAY-002, FR-PAY-004, FR-DSH-003 |
| Level / type | API / Positive |
| Steps | Check out a cart of three courses twice; fail the payment; check out again and pay; confirm the payment again; read the order, the purchase history, the receipt email and its PDF. |
| Expected | One order for the sum of the prices, reused while it is open; after the failed payment the cart is kept and nothing is enrolled; after paying, the learner is enrolled in all three and the cart is empty; the history, the single receipt email and the invoice list all three courses. |
| Latest result | Pass (2435 ms) |
| Automated in | tests/e2e/38-cart.test.mjs |

### API-PAY-12 A cart that changed since it was shown is not charged

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | API / Negative |
| Steps | Check out with a course missing, a wrong total, and after a price change; unpublish one course and make another free; check out what is left; check out with nothing to buy; send malformed requests. |
| Expected | Each mismatch is refused (409) and no order is started; the cart shows the old and new price; unpublished and free courses stay listed but are not in the total or the order; nothing to buy and malformed requests are refused (400). |
| Latest result | Pass (848 ms) |
| Automated in | tests/e2e/38-cart.test.mjs |

### API-PAY-13 A course leaves the cart however the learner gets it, and orders are never mixed up

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-DSH-001 |
| Level / type | API / Positive |
| Steps | With three courses in the cart, buy one from its own page and enrol in another that became free; check out two different courses of the same price; pay another learner's cart order. |
| Expected | Both courses leave the cart and the third stays; the two checkouts are separate orders for the right course; another learner's order is not found (404). |
| Latest result | Pass (1435 ms) |
| Automated in | tests/e2e/38-cart.test.mjs |

## API-SHR: Revenue share (API)

### API-SHR-01 Paying splits each course of an order by its instructor's share; Qademy's own courses are all Qademy's

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007, FR-PAY-001 |
| Level / type | API / Positive |
| Steps | With a standard share of 50% and 70% agreed with one instructor, buy a cart with a course of each and one of Qademy's own; read the order before and after paying, and the admin page's latest sales. |
| Expected | Nothing is split before the payment. Then 50%, 70% and 0% are kept with the courses, with who earned them; the parts add up to each price and the GST to the invoice's; the sales are listed for finance. |
| Latest result | Pass (5787 ms) |
| Automated in | tests/e2e/39-revenue-share.test.mjs |

### API-SHR-02 Sales with an instructor's coupon or through an affiliate use their own shares

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007 |
| Level / type | API / Positive |
| Steps | Mark the courses of an unpaid order as a coupon sale and an affiliate sale directly (affiliates are not built yet), one by an instructor with an agreed share; pay it. |
| Expected | The coupon sale is split at 97% and the affiliate sale at 40%, the shares set for them, not the agreed or standard share. |
| Latest result | Pass (759 ms) |
| Automated in | tests/e2e/39-revenue-share.test.mjs |

### API-SHR-03 The share in force when a sale is paid counts, and earlier sales never change

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007 |
| Level / type | API / Positive |
| Steps | Pay one order; change the standard share from 50 to 60%; pay an order started before the change; hand the course to another instructor and sell it again. |
| Expected | The second order is split at 60%. The first keeps its 50%, amounts and instructor; the sale after the hand-over goes to the new instructor. |
| Latest result | Pass (2127 ms) |
| Automated in | tests/e2e/39-revenue-share.test.mjs |

### API-SHR-04 Only finance and super admins see and change the shares; changes are checked, logged and told to the instructor

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007, FR-ADM-012 |
| Level / type | API / Negative |
| Steps | Read and change the shares signed out and as a learner, instructor, moderator and support admin; send bad percentages; agree a share with an unknown account, Qademy's own and an instructor without accepted terms, and as a finance admin with themselves; then change both as a super admin and a finance admin, twice. |
| Expected | The others get 401 or 403; bad values 400; unknown and Qademy's own accounts 404; without accepted terms 409; their own share 403; nothing changes. Good changes are in the audit log once, with the values before and after, and the instructor gets one email and sees the share. |
| Latest result | Pass (1582 ms) |
| Automated in | tests/e2e/39-revenue-share.test.mjs |

### API-SHR-05 Until an admin saves others, the launch shares apply: 33% standard, 70% with the instructor's coupon, 50% through an affiliate

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007 |
| Level / type | API / Positive |
| Steps | With no shares saved, read them as a finance admin and as an instructor; pay for a course as a standard, a coupon and an affiliate sale (the last two marked by hand). |
| Expected | Both see 33, 70 and 50%. The instructor gets 33%, 70% and 50% of the price without GST, and Qademy the rest: 67%, 30% and 50%. |
| Latest result | Pass (2044 ms) |
| Automated in | tests/e2e/39-revenue-share.test.mjs |

### API-SHR-06 A failed payment is not split; a course bought straight from its page is

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007, FR-PAY-002 |
| Level / type | API / Negative |
| Steps | Start buying one course from its page and let the payment fail; buy it again and pay; read both orders and the latest sales. |
| Expected | The failed order has no percentage, earner or instructor's part and is not in the latest sales. The paid one is split at 33% and is listed. |
| Latest result | Pass (680 ms) |
| Automated in | tests/e2e/39-revenue-share.test.mjs |

### API-SHR-07 A payment confirmed twice is split once

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007 |
| Level / type | API / Negative |
| Steps | Pay an order at 33%; change the standard share to 60%; confirm the same payment again. |
| Expected | The order keeps its one split at 33%, with the same amounts. |
| Latest result | Pass (663 ms) |
| Automated in | tests/e2e/39-revenue-share.test.mjs |

## API-ERN: Instructor earnings and statements (API)

### API-ERN-01 An instructor's earnings, pending balance, payouts and sales add up, without naming buyers

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019, FR-PAY-007 |
| Level / type | API / Positive |
| Steps | Read the earnings of an instructor with two standard sales, a coupon sale, a refunded sale, and payouts that are paid, failed, being processed and on hold; and of one without sales. |
| Expected | Total earned is what was paid out plus the pending balance. Only the paid payout lowers the balance, the refunded sale does not count, and the payouts under way are shown as part of it. No buyer is named. Without sales everything is zero and empty. |
| Latest result | Pass (5205 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |

### API-ERN-02 Monthly statements follow India time, and each opens where the last one closed

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019 |
| Level / type | API / Positive |
| Steps | Make one sale in the last second of October and one in the first second of November, India time; download both months as CSV and November as a PDF, from the site. |
| Expected | Each sale is in its own month; November opens with October's closing balance and closes at the balance on the page; the files are downloads that are not cached, with the instructor's name and no buyer. |
| Latest result | Pass (61 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |

### API-ERN-03 Earnings and statements are only for the instructor they belong to

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019, NFR-003 |
| Level / type | API / Negative |
| Steps | Ask for earnings and statements signed out, as a learner, as an instructor without sales, for months without a statement, and as someone who no longer teaches. |
| Expected | 401, 403 and 404; months before the first sale, in the future or not a month are 404. Nobody sees another instructor's sales. Someone who taught before still sees what they earned. |
| Latest result | Pass (126 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |

### API-ERN-04 A sale counts as soon as it is paid; long lists of sales come in pages

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019, FR-PAY-007 |
| Level / type | API / Positive |
| Steps | Read both pages of 23 sales, and pages that do not exist; then buy a course through the test checkout, before and after paying. |
| Expected | 20 and 3 sales, each once; an odd page number gives the nearest page. The sale counts only once it is paid, for the instructor's part kept with it, also in this month's statement so far. |
| Latest result | Pass (725 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |

### API-ERN-05 Earnings are in the data download, and the records stay when the account is deleted

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | As an instructor with a sale and a payout, download the account's data; hand the course over and delete the account. |
| Expected | The download lists the sale and the payout without the buyer. The account can be deleted; the payout and the sale stay on record, and the new instructor does not get the earlier sale. |
| Latest result | Pass (334 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |

### API-ERN-06 A payout lowers the pending balance only once it is paid, and one that fails is owed again

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019 |
| Level / type | API / Positive |
| Steps | As an instructor who earned ₹330, follow a ₹200 payout: being processed, on hold, paid, then failed. Read the earnings and the month's statement each time. |
| Expected | The pending balance stays ₹330 until the payout is paid, is ₹130 then, and ₹330 again when it fails. Total earned is always ₹330, paid out plus pending, and the statement closes at the same balance. |
| Latest result | Pass (87 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |

### API-ERN-07 Every month has a statement, also a quiet one, and the PDF and the CSV agree

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019 |
| Level / type | API / Positive |
| Steps | With sales in August and October, a payout in November and nothing in September, download the PDF and the CSV of all four months. |
| Expected | Each month opens where the one before closed; September says nothing happened; both files of a month show the same closing balance; the last one closes at the pending balance on the page. |
| Latest result | Pass (156 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |

### API-ERN-08 Only paid sales in rupees by the instructor count, and earnings can only be read

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019, NFR-003 |
| Level / type | API / Negative |
| Steps | Add an order that is not paid, one whose payment failed, a refunded one, one in dollars and a sale of Qademy's own; then try to change the earnings through the API. |
| Expected | The earnings and the statement stay as they were; there is no way to change them (404). |
| Latest result | Pass (80 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |

### API-ERN-09 Statements, invoices and certificates downloaded from the site print Hindi, Tamil and Urdu

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019, FR-PAY-004, FR-DSH-003, FR-CRT-002 |
| Level / type | API / Positive |
| Steps | Sell a course with a Hindi title by an instructor with a Tamil name to a learner with an Urdu name, who completes it; download the statement, the invoice and the certificate as PDFs. |
| Expected | All three PDFs have the title and the names as they are written, with no question marks. |
| Latest result | Pass (1223 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |

## API-POUT: Monthly payouts, and holding and releasing them (API)

### API-POUT-01 Finance and super admins set the payout rules; nobody else sees or changes payouts or transactions

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020, FR-ADM-006, FR-ADM-011, FR-ADM-012 |
| Level / type | API / Security |
| Steps | Read Admin › Payouts as a finance admin; save rules out of range, then ₹1,500, 1.25% and the 10th, then the starting rules as a super admin. Try the payouts, the rules, a run and the transactions as a content moderator, a support admin, a learner, an instructor and signed out. |
| Expected | The rules start at ₹1,000, 0.1% TDS and the 15th, with the sandbox provider and no automatic run outside production. Rules out of range are refused with every problem; good ones are saved and audit-logged. Everyone else gets 403, and 401 signed out. |
| Latest result | Pass (7709 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

### API-POUT-02 The monthly run pays each instructor owed at least the minimum up to the end of the month, less TDS, and tells them

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020, FR-NOT-002, FR-INS-019, FR-ADM-009 |
| Level / type | API / Positive |
| Steps | Hold one instructor; run June 2019 for instructors who are owed ₹1,650 (one paid, one refused by the bank, one held), ₹495, without payout details, unverified, and only from July. Read the paid instructor's earnings and email. |
| Expected | Up to midnight at the end of June in India: Ann is paid ₹1,650 less ₹1.65 TDS from her first sale in May, with the sandbox's reference; the July sale and unpaid orders are left out. The held payout is on hold and the refused one failed. Below the minimum, without details and unverified are not paid, with why. Her balance drops by ₹1,650, and she gets "Qademy sent you ₹1,648.35" and a notification. The run is audit-logged. |
| Latest result | Pass (256 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

### API-POUT-03 A month is paid once, and only once it is over

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020 |
| Level / type | API / Negative |
| Steps | Run June 2019 again as a super admin; run this month; run months that are not months. |
| Expected | 409 for the month already paid, 400 for this month and for bad months; no second payout. The run is listed with who started it and what it did. |
| Latest result | Pass (48 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

### API-POUT-04 A payout the bank refuses leaves the money in the balance; finance can pay an instructor at once

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020, FR-ADM-006, FR-NOT-002 |
| Level / type | API / Positive |
| Steps | Read the refused payout and the instructor's earnings and email; give working details and Pay now; Pay now again; pay instructors without details or verification, and yourself. |
| Expected | The payout failed with the bank's reason; the balance is unchanged and the next run would pay it; the email says so. Pay now pays all she is owed less TDS; again there is nothing to pay (409). Without details or verification it says so (409); nobody pays themselves (403). |
| Latest result | Pass (173 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

### API-POUT-05 An instructor's payouts held: the run makes them on hold, the instructor isn't told why, and releasing sends them

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-006, FR-INS-020, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Read the payout of the instructor held before the run, their email and earnings, and the payouts on hold; release the instructor. |
| Expected | The payout is on hold with the reason and not sent; the email says it is on hold without the reason. Release sends it at once and it is paid; the hold and the release are audit-logged with the reason. |
| Latest result | Pass (97 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

### API-POUT-06 Holding and releasing one payout before it is sent

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-006, FR-ADM-012 |
| Level / type | API / Negative |
| Steps | Hold a payout not yet sent with a short reason, then a good one, then again; release it as a super admin. Hold and release a payout already paid, and one that doesn't exist; hold your own payouts; hold with a short reason. |
| Expected | A short reason is refused (400); held, then 409 a second time; released, it is paid and the reason stays on record. A paid payout can't be held or released (409), a missing one is 404, your own is 403. Each change is audit-logged. |
| Latest result | Pass (102 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

### API-POUT-07 RazorpayX tells Qademy how a payout ended, by signed webhook only

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020, NFR-003 |
| Level / type | API / Security |
| Steps | Send payout.processed for a payout on its way unsigned and with a forged signature; then, signed, payout.processed and payout.reversed with the bank's reason; then payout.processed for the reversed one. |
| Expected | Unsigned and forged webhooks are refused and change nothing. Signed, one is paid with its date and the other failed with the bank's reason; a payout that ended stays as it ended. |
| Latest result | Skipped (11 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

### API-POUT-08 Finance sees what each instructor is owed, what the next run would do, and every payout by status

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-006, FR-INS-020 |
| Level / type | API / Positive |
| Steps | Read Admin › Payouts: the instructors, the totals, the paid payouts, and a page past the end. |
| Expected | Each instructor shows what they are owed, what the next run pays and why not when it doesn't; the totals of what is owed, paid and withheld; only paid payouts when asked; the last page for a page past the end. |
| Latest result | Pass (47 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

## API-TRX: Transactions for finance (API)

### API-TRX-01 Finance sees every transaction, with filters and totals of the paid ones

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-006, FR-PAY-007 |
| Level / type | API / Positive |
| Steps | List a buyer's 11 orders (paid, failed and unpaid), then only failed ones, then May and June 2019 in India time, then by course and by receipt number. |
| Expected | All 11, newest first, with the buyer, each course, its instructor and share; totals count only the 9 paid ones and the parts add up. Filters give 1 failed (earning nobody anything), 1 in May, 8 in June (the last second of June in India is June), 1 by course and 1 by receipt. |
| Latest result | Pass (84 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

### API-TRX-02 Transactions download as CSV, a line per course bought, safe in a spreadsheet

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-006 |
| Level / type | API / Security |
| Steps | Download the buyer's transactions from the site as a finance admin, then as a content moderator. |
| Expected | A CSV download that isn't cached: a heading and one line per course, with its price, GST, share and both parts; a buyer name like a formula is defused. The moderator gets 403. |
| Latest result | Pass (18 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

### API-TRX-03 Payout tokens never leave the server, and instructors never see their buyers

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-006, FR-INS-019, NFR-003 |
| Level / type | API / Security |
| Steps | Look through the transactions, the payouts board and an instructor's earnings, and the held instructor's emails. |
| Expected | No payout token anywhere; the instructor's earnings don't name the buyer; no email gives the hold's reason. |
| Latest result | Pass (44 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |

## API-TIER: Price tiers: keeping them, and choosing a price in the course builder (API)

### API-TIER-01 Finance and super admins see the price tiers and the courses not on one; nobody else sees or changes them

| Field | Value |
| --- | --- |
| Requirements | FR-INS-010, FR-ADM-011, FR-ADM-012 |
| Level / type | API / Security |
| Steps | Read Admin › Price tiers as a finance admin and a super admin, with a published course at ₹550. Read, add and remove tiers as a content moderator, a support admin, a learner, an instructor and signed out. |
| Expected | The twelve starting tiers show, cheapest first, each with its published courses and drafts; the ₹550 course is listed as not on a tier. Everyone else gets 403, and 401 signed out; nothing changes. |
| Latest result | Pass (3481 ms) |
| Automated in | tests/e2e/42-price-tiers.test.mjs |

### API-TIER-02 A finance admin adds and removes a tier, audit-logged; bad, repeated, unknown and last tiers are refused

| Field | Value |
| --- | --- |
| Requirements | FR-INS-010, FR-ADM-012 |
| Level / type | API / Negative |
| Steps | Add ₹99, ₹1,234.50, over ₹1,00,000, text and a negative amount; add ₹3,500, then again; remove it, then again; remove "abc"; read the audit log; remove the only tier left. |
| Expected | Bad amounts get 400 with the reason. ₹3,500 is added (201) in price order; again is 409. It is removed; again is 404, "abc" 400. The audit log has "Price tier added" and "Price tier removed" by the admin, linked to Price tiers. The last tier gets 409 and stays. |
| Latest result | Pass (129 ms) |
| Automated in | tests/e2e/42-price-tiers.test.mjs |

### API-TIER-03 The course builder gets the tiers, and a course can be saved only free or at a tier

| Field | Value |
| --- | --- |
| Requirements | FR-INS-010, FR-INS-005 |
| Level / type | API / Negative |
| Steps | Read the tiers as an instructor and signed out. Save a new draft at ₹499, ₹550, one paisa and ₹1,00,000; then at ₹500, ₹5,000, ₹250 and Free. |
| Expected | The instructor gets the tiers, cheapest first; signed out is 401. Prices that aren't tiers get 400 PRICE_NOT_A_TIER, "Choose Free or one of Qademy's price tiers." Tiers and Free are saved. |
| Latest result | Pass (138 ms) |
| Automated in | tests/e2e/42-price-tiers.test.mjs |

### API-TIER-04 Removing a tier changes no course: a draft or published course keeps its price until it is changed

| Field | Value |
| --- | --- |
| Requirements | FR-INS-010 |
| Level / type | API / Positive |
| Steps | Add ₹3,500; save a draft at it; remove the tier; save the draft again at ₹3,500, then ₹500, then ₹3,500. Start a change of a course that costs ₹550 and save it at ₹550. |
| Expected | The draft is counted at ₹3,500. After the tier goes it keeps ₹3,500 and can move to ₹500, but not back. The change shows the course's ₹550 and keeps it; a new course has no published price. |
| Latest result | Pass (186 ms) |
| Automated in | tests/e2e/42-price-tiers.test.mjs |

## API-DSH: The instructor dashboard: enrolments, revenue and ratings per course and period (API)

### API-DSH-01 Only an instructor sees their own dashboard, for a period that makes sense

| Field | Value |
| --- | --- |
| Requirements | FR-INS-017 |
| Level / type | API / Security |
| Steps | Read the dashboard signed out, as a learner, and as an instructor for another instructor's course; ask for dates missing, the wrong way round, in the future, over 10 years and impossible; then the default. |
| Expected | 401, 403 and 404; each bad period gets 400 with its reason. The default is the last 30 days, day by day, with only their own courses and no learner named. |
| Latest result | Pass (4081 ms) |
| Automated in | tests/e2e/43-dashboard.test.mjs |

### API-DSH-02 Enrolments, sales, earnings and ratings add up per day, per month and per course

| Field | Value |
| --- | --- |
| Requirements | FR-INS-017, FR-PAY-007, FR-COM-002 |
| Level / type | API / Positive |
| Steps | Read March 2025 with enrolments, sales and reviews on known days, including the instructor's own enrolment, a failed order, a sale another instructor earned and a hidden review; narrow to one course; read 2025 month by month; read it as the other instructor. |
| Expected | 4 enrolments, 2 sales earning ₹660 (₹2,360 paid), 3 reviews of 4.0 on average, on the right days with zeros elsewhere; the excluded ones don't count. One course narrows the figures, not the list. 2025 has 12 months. The other instructor sees the sale they earned. |
| Latest result | Pass (43 ms) |
| Automated in | tests/e2e/43-dashboard.test.mjs |

### API-DSH-03 Days follow the instructor's time zone, and every period has the right number of days or months

| Field | Value |
| --- | --- |
| Requirements | FR-INS-017, FR-ACC-007 |
| Level / type | API / Positive |
| Steps | Set the time zone to New York and read March 2025, all time, the last 12 months, 7 days and 90 days. |
| Expected | An enrolment at 19:00 UTC on 31 March counts on 31 March in New York (it was 1 April in India); all time starts on 5 March 2025, month by month; 12, 7 and 90 buckets. |
| Latest result | Pass (49 ms) |
| Automated in | tests/e2e/43-dashboard.test.mjs |

## API-INS: Course builder and course review (API)

### API-INS-01 Only instructors build courses, only admins and content moderators review them

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006, FR-ADM-011 |
| Level / type | API / Negative |
| Steps | Log in as a learner, an instructor and a content moderator; check the session flags; try POST /studio/drafts, POST /admin/categories and the review queue with each. |
| Expected | canTeach only for the instructor and canReview only for the moderator; a learner or moderator cannot create drafts (403), an instructor cannot create categories or see the queue (403), and nobody else can read an unsubmitted draft (404). |
| Latest result | Pass (6495 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-02 An instructor builds a course with reading, code, lab and quiz pages and its details

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-004, FR-INS-005, FR-INS-007, FR-INS-010 |
| Level / type | API / Positive |
| Steps | POST /studio/drafts with a title; PUT /studio/drafts/:id with modules, lessons and pages of every kind, a price and the details; then PUT a malformed curriculum and a web address another course uses. |
| Expected | The draft is created with an address from its title and saved whole; a malformed curriculum is refused (400) and a taken address is refused (409). |
| Latest result | Pass (65 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-03 A course is submitted whole for review and stays locked while it is reviewed

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006 |
| Level / type | API / Positive |
| Steps | Submit an unfinished draft; finish it and submit again; try to save it while in review; withdraw it and submit again. |
| Expected | The unfinished draft is refused with the list of what is missing; the finished one is In review and in the moderators' queue; saving it is refused (409) until it is withdrawn. |
| Latest result | Pass (112 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-04 Moderators preview a submitted course in the player with every page open and raw HTML escaped

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004 |
| Level / type | API / Security |
| Steps | GET /studio/drafts/:id/preview/index.html and content.js as the moderator and as a learner. |
| Expected | The moderator gets the player with every page open and lesson HTML escaped; a learner gets 404; nothing is written to the published folder. |
| Latest result | Pass (37 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-05 A moderator adds a category and subcategory, then sends the course back with a reason

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-002, FR-ADM-004, FR-INS-006 |
| Level / type | API / Positive |
| Steps | POST /admin/categories for a category, a subcategory and a third level; reject with a short note, then with a real one; the instructor fixes the course and submits it again. |
| Expected | Two levels are created and a third is refused (400); a note under 10 characters is refused; the course is Changes requested with the note, becomes a draft again when changed, and can be resubmitted. |
| Latest result | Pass (125 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-06 Approving publishes the course into its category's folder and the catalog, with paid pages locked

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-ADM-012, FR-DSC-005 |
| Level / type | API / Positive |
| Steps | Approve as the instructor (refused), into a top-level category (refused), then into the new subcategory; look in COURSES_DIR; GET the catalog course and the player content as a guest; read the audit log. |
| Expected | The package is in COURSES_DIR/<category>/<subcategory>/<slug>/ with the player and content files; the course is in the catalog under its subcategory with a "Before you start" note; a guest gets the preview pages and the rest locked without their answers; the approval is in the audit log. |
| Latest result | Pass (90 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-07 Editing a published course makes a new draft; learners keep the approved version until it is approved

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009 |
| Level / type | API / Positive |
| Steps | POST /studio/courses/:slug/edit twice; change a page and try to change the address; check the player; submit and approve; check the player and the folder again. |
| Expected | One new draft (opened again the second time) with the course's address unchanged; learners see the old page until approval and the new one after, with the same lecture rows. |
| Latest result | Pass (155 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-08 Course details are checked on every save: address, price, level, language, free pages and category

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, FR-INS-010 |
| Level / type | API / Negative |
| Steps | PUT /studio/drafts/:id with an address with capitals, a price of -1 and one over ₹1,00,000, the level EXPERT, the code language RUBY, -1 and 2.5 free pages, 21 outcomes and a top-level category; then a free course (price 0). |
| Expected | Each bad value is refused (400) and the draft is unchanged; price 0 is saved, so the course is free. |
| Latest result | Pass (64 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-09 New drafts get a unique web address, and an empty title becomes "Untitled course"

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, FR-INS-006 |
| Level / type | API / Positive |
| Steps | POST /studio/drafts twice with the same title, once with a blank title and once with a 121-character title. |
| Expected | The second draft gets the address with "-2"; the blank title is saved as "Untitled course"; the long title is refused (400). |
| Latest result | Pass (39 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-10 Instructors delete their own drafts, but not a course in review, a published version or another person's draft

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006 |
| Level / type | API / Negative |
| Steps | DELETE /studio/drafts/:id for a draft in review, an approved version, a draft as the moderator, and the instructor's own draft; read it again. |
| Expected | In review and approved are refused (409); the moderator is refused (403); the own draft is deleted and then not found (404). |
| Latest result | Pass (115 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-11 Submitting tells the reviewers, and sending back or approving tells the instructor

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006, FR-ADM-004 |
| Level / type | API / Positive |
| Steps | After the submit, reject and approve of API-INS-03 to API-INS-06, read the notifications of the moderator and the instructor. |
| Expected | The moderator has "waiting for review" linking to /admin/review/<draft>; the instructor has "needs changes" with the reviewer's note and "is published" linking to the course page. |
| Latest result | Pass (4 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-12 A course is reviewed once: reviewed, unsubmitted and unknown drafts cannot be decided again, and every decision is logged

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-ADM-012 |
| Level / type | API / Negative |
| Steps | Approve and reject the approved draft; approve an unsubmitted draft and an unknown id; read the decided queue and the audit log. |
| Expected | A reviewed draft is refused (409); unsubmitted and unknown drafts are not found (404); the decided queue lists the approved course; the rejection is in the audit log with its note. |
| Latest result | Pass (88 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-13 Nobody can approve their own course

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-ADM-011 |
| Level / type | API / Security |
| Steps | Give the moderator the instructor role for the test; as the moderator, build and submit a course, then approve and reject it. |
| Expected | Both are refused (403, "Another reviewer must review your own course") and the course stays in review. |
| Latest result | Pass (105 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-14 Only the author of a published course can start editing it

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009 |
| Level / type | API / Negative |
| Steps | POST /studio/courses/:slug/edit for an imported course of another instructor, an unknown address, a malformed address, and as a learner. |
| Expected | Another instructor's course, an unknown and a malformed address are not found (404); a learner is refused (403). |
| Latest result | Pass (30 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-15 Draft previews are private, never cached, and cannot read files outside the preview

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006, FR-ADM-004, NFR-004 |
| Level / type | API / Security |
| Steps | GET the preview of a new draft as its author, as a guest and as the moderator; check its headers; ask for ../ paths. |
| Expected | The author gets the player with no-store and noindex headers; a guest is refused (401) and the moderator gets 404 before it is submitted; ../ paths are refused. |
| Latest result | Pass (57 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-16 An approved change can move the course to another subcategory and make it free

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009, FR-INS-010, FR-ADM-002, FR-ADM-004, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Start another edit of the published course, set the price to 0 and submit; the moderator adds a second subcategory and approves the change into it; check the folders, the catalog and the audit log. |
| Expected | The course moves to <category>/<new subcategory>/<slug>/ and the old folder is removed; the catalog shows it free in the new subcategory; the audit log has an approve-update with the old and new folders. |
| Latest result | Pass (143 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-17 The instructor's list shows each course once, newest version first, and the builder offers the two-level categories

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, FR-INS-006 |
| Level / type | API / Positive |
| Steps | GET /studio/drafts as the instructor and the moderator; GET /studio/categories. |
| Expected | The instructor sees the published course once, as its newest version, with status, page count and category; nothing of anyone else's; the moderator is refused (403); the categories list Programming languages with its subcategories and the test category with its two. |
| Latest result | Pass (32 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-18 An admin or moderator assigns an imported course to an instructor, who then sees it in My courses

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-011, FR-ADM-012 |
| Level / type | API / Security |
| Steps | GET /admin/courses and /admin/instructors as the instructor, the learner and the moderator; the instructor tries to edit the course; assign it to the learner, to a course that does not exist, then to the instructor; read the audit log, the notifications and GET /studio/courses. |
| Expected | Only the moderator can list (403 otherwise); the instructor can't edit a course that isn't theirs (404); a non-instructor (400) and an unknown course (404) are refused; after assigning, the course lists the instructor, the change is in the audit log with before and after, the instructor is notified and sees the course as not changed in the builder yet. |
| Latest result | Pass (178 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-19 An imported course opens in the builder as it is: same ids, its HTML, its player settings and its own player files

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009 |
| Level / type | API / Positive |
| Steps | POST /studio/courses/:slug/edit twice for a hand-made package; read the draft; open its preview content and a file only that package has; change a page with an event handler and a script in it. |
| Expected | One draft (the same one the second time) with the course's details, category, free pages and code language; modules and pages keep their ids; pages and quiz questions keep their HTML; hints, input, extra files, gaps and course-wide values are kept; the preview uses the package's own player files and serves sanitized HTML; the change saves. |
| Latest result | Pass (115 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-20 Approving a change to an imported course rewrites it in place, archives the hand-made original and keeps learners' lectures

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009, FR-ADM-004, FR-INS-023 |
| Level / type | API / Positive |
| Steps | Submit the imported course; approve it into its own subcategory; read the package folder, the archive, the course row and its lectures; edit the course again. |
| Expected | The course stays in its folder, now written by the builder with its own player files, settings and ids, and the change without the event handler or script; stray "<" in C++ code is shown as text; the original is in the archive; the lectures are the same rows; the catalog position and instructor are kept; a new edit starts from the approved version. |
| Latest result | Pass (134 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-21 The review page groups courses: under review, awaiting review, awaiting the instructor, published

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-INS-006 |
| Level / type | API / Positive |
| Steps | Propose a new subcategory in a draft, then choose an existing one; submit it; open it as the author and as a moderator; send it back; change it (free preview pages: -1 and more than All are refused, 75 and All are kept); submit it again; approve it. Read the review board after each step. |
| Expected | The proposal is saved (tidied) and dropped once a subcategory is chosen; the course moves awaiting → under review (with the moderator's name; the author can't start it; the first reviewer keeps it) → awaiting the instructor (also while being changed) → awaiting (review start cleared) → published, once, with every page a free preview; learners can't read the board. |
| Latest result | Pass (414 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-22 A course needs at least one page to be submitted and to be published

| Field | Value |
| --- | --- |
| Requirements | FR-INS-021, FR-ADM-004 |
| Level / type | API / Negative |
| Steps | Submit and approve a course of one quiz page. Save a course with no pages and submit it. Give it one page, submit it, take its pages away while it waits for review, and approve it. |
| Expected | The one-page course is submitted and published. The course with no pages is not submitted ("A course needs at least one page."). Approving it without pages is refused (400, TOO_FEW_PAGES): nothing is published and it stays in review. |
| Latest result | Pass (187 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### API-INS-23 An approved quiz is published with every question kind, no time limit, rich explanations and code in any language

| Field | Value |
| --- | --- |
| Requirements | FR-INS-007, FR-LRN-007, FR-ADM-004 |
| Level / type | API / Positive |
| Steps | Build a quiz with no time limit and four questions: multiple choice with two right answers, a blank filled by picking a choice, a blank in Python code filled by typing (two accepted answers, letter case must match), and multiple choice showing Rust code, with explanations holding code, output and a tip box. Read the draft preview package, then submit it, approve it into a new category and read the published files. |
| Expected | The quiz has no minutes; multiple choice keeps both answers; the picked blank has the player's gap and one answer; the typed blank has the gap inside the code, its trimmed accepted answers, matchCase and no choices; the Rust code keeps class language-rust; explanations are HTML with styled code, output and the tip box; the package loads the code runner (js/try-it.js) after the player; the published files match. |
| Latest result | Pass (6020 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |

### API-INS-24 A hand-made quiz with typed blanks and no time limit opens in the builder as it was

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009, FR-LRN-007 |
| Level / type | API / Positive |
| Steps | Make a hand-made course package whose quiz has no minutes, a picked blank and a typed blank (accepted answers with spaces, matchCase); assign it to the instructor and open it in the builder. |
| Expected | The quiz has no time limit (0 minutes); the picked blank is a "pick a choice" blank; the typed blank is a "type the answer" blank with its accepted answers, letter case rule and explanation. |
| Latest result | Pass (101 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |

### API-INS-25 A published course that is rearranged reaches learners in its new order, and they keep their completed pages

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-009, FR-LRN-006 |
| Level / type | API / Positive |
| Steps | Publish a course of two modules; a learner enrols and completes a page. Start a change, move that page to the other module and that module to the top, submit it and approve it. |
| Expected | The catalog shows the modules and pages in the new order; the moved page is the same lecture as before, and it is still completed for the learner. |
| Latest result | Pass (1029 ms) |
| Automated in | tests/e2e/21-builder-outline.test.mjs |

### API-INS-26 A thumbnail is cropped to 1280 × 720 WebP without its metadata; other files, small pictures and other people are refused

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, NFR-004 |
| Level / type | API / Negative |
| Steps | POST a JPEG, a tall PNG and a 640 × 360 WebP to /studio/drafts/:id/thumbnail and open them; then an SVG, text, a GIF, half a JPEG, a 639-pixel-wide picture, nothing, and more than 5 MB; as a guest, a learner, for an unknown draft and for one in review. Save a draft with a thumbnail from elsewhere. |
| Expected | The three pictures are served to anyone as 1280 × 720 WebP with no metadata. The others are refused with the reason (400, 413), and so are the guest (401), the learner (403), the unknown draft (404) and the one in review (409). A thumbnail that was not uploaded to Qademy is not saved. |
| Latest result | Pass (2455 ms) |
| Automated in | tests/e2e/33-course-media.test.mjs |

### API-INS-27 The thumbnail, promo video and course language go from the draft to the published course, and changes only once approved

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, FR-INS-009, FR-DSC-003, FR-DSC-004 |
| Level / type | API / Positive |
| Steps | Submit a draft with a wrong promo address, then with an uploaded video still processing. Save a thumbnail, a YouTube promo video and Hindi, save again without them, publish; read the course, the catalog by language and My learning. Start a change, take them off, and publish that. |
| Expected | The first two submissions are refused, naming the promo video. The published course, its catalog card and My learning have the picture; it is found under Hindi, not English. The change starts from the same values, and learners see them gone only once it is approved. |
| Latest result | Pass (565 ms) |
| Automated in | tests/e2e/33-course-media.test.mjs |

### API-INS-28 Free previews chosen page by page are published, open to guests with their downloads, and kept in a later edit

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004, FR-DSC-005, FR-LRN-005 |
| Level / type | API / Positive |
| Steps | Publish a paid course of five pages, the first two free, with page 1 taken out and page 4 added. As a guest read its state, its course page data, the player's content and the downloads of pages 4 and 5. Start a change, move page 4 and make page 2 paid, and publish it. Publish a version with no free pages. |
| Expected | Pages 2 and 4 are free, and no other. A guest starts on page 2; the text of the other pages is not sent, and only the download of page 4 is given. The change starts with the same choices, page 4 stays free where it was moved, and nothing changes for guests until it is approved. With no free pages everything is locked. |
| Latest result | Pass (2097 ms) |
| Automated in | tests/e2e/34-free-previews.test.mjs |

## API-ADM: Unpublishing, publishing again and deleting courses (API)

### API-ADM-01 Unpublishing takes a course out of the catalog and sends it back to its instructor, and learners already enrolled keep it

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-012, FR-INS-006, FR-DSH-001, FR-ADM-013, FR-INS-022 |
| Level / type | API / Positive |
| Steps | Publish a free course and enrol a learner; unpublish it as the moderator with a reason; ask for it as a guest, another learner and the enrolled learner (catalog, search, state, enrol, player, progress, My learning); read the instructor's drafts, courses and notifications. |
| Expected | The course is gone from the catalog, search and course page (404), and nobody new can see, enrol in or open it; the enrolled learner still gets its state (published: false), player and progress, and it stays in My learning; the instructor gets it back as a sent-back change with the reason (marked as unpublished), still among their courses, and a notification that opens it; the change is logged with the reason. |
| Latest result | Pass (7530 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### API-ADM-02 Publishing again puts the course back as it was, and withdraws the request to the instructor

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-012, FR-ADM-013 |
| Level / type | API / Positive |
| Steps | Publish the unpublished course again as the moderator; open it as a guest and another learner; read the enrolled learner's My learning. Unpublish it again, let the instructor save a change to the sent-back course, and publish it again. |
| Expected | The course page is back (200), others see it as published, the learner's progress is kept, and the change is logged; an untouched sent-back change is removed, while one the instructor already changed stays as their change in progress, without the note. |
| Latest result | Pass (2333 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### API-ADM-03 Only an unpublished course nobody enrolled in or bought can be deleted, and its folder is archived

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-012, FR-ADM-013 |
| Level / type | API / Negative |
| Steps | Try to delete a published course, then the unpublished course with a learner; publish, unpublish and delete a course nobody joined. |
| Expected | A published course is refused (409, unpublish first); one with a learner is refused (409) and kept; the other is deleted with its drafts (the sent-back one too) and curriculum, its folder moved to archive/deleted/, and the deletion logged with what was deleted. |
| Latest result | Pass (267 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### API-ADM-04 Only reviewers can unpublish, publish again or delete a course, and unpublishing needs a reason

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-011, FR-ADM-013 |
| Level / type | API / Security |
| Steps | Unpublish, publish and delete as a guest, a learner and the instructor; act on an unknown course; unpublish a course twice; unpublish with no reason and with one too short. |
| Expected | Guests get 401, learners and instructors 403, and nothing changes; an unknown course is 404; unpublishing an unpublished course is refused (409); without a reason of at least 10 characters it is refused (400) and the course stays published. |
| Latest result | Pass (112 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### API-ADM-05 When the instructor resubmits the sent-back course and it is approved, it is back in the catalog

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-INS-006, FR-INS-009, FR-INS-022 |
| Level / type | API / Positive |
| Steps | As the instructor, open the unpublished course with Edit course, change its title and submit it; as the moderator, read the review page, Admin › Courses and the review screen, then approve it. |
| Expected | Edit course opens the sent-back change; the moderator is notified and finds it in Awaiting review marked Unpublished · resubmitted, linked from Admin › Courses, with a review screen that says approving publishes it again; once approved the course is published again with the new title (catalog page 200), the enrolled learner keeps their progress, and the instructor is told it is published again. |
| Latest result | Pass (523 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### API-ADM-06 A reviewer edits a course directly and publishes it, and the course stays with its instructor

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-012, FR-ADM-013 |
| Level / type | API / Positive |
| Steps | As the moderator, edit a published course a learner is enrolled in; change its title and text, preview it, try to submit it, publish it with too short a note and without a category, then with a note; read the course, Admin › Courses, the audit log and the instructor's notifications; as the instructor, edit the course. |
| Expected | Edit opens a draft of the published version, and the same one again; learners keep the published version until it is published, and the instructor doesn't see the draft. It can't be submitted (409), and is refused without a note of at least 10 characters or a category (400). Published, the course has the new title and text, the same instructor and learners; the edit is logged with its note, the instructor is told what changed, and their next change starts from the new version. |
| Latest result | Pass (2836 ms) |
| Automated in | tests/e2e/35-direct-edit.test.mjs |

### API-ADM-07 Only reviewers edit a course directly, one at a time, and never a course they teach

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-011 |
| Level / type | API / Security |
| Steps | Edit a course and publish the edit as a guest, a learner and the instructor; as another admin, edit a course the moderator is editing, then take it over; give the course to the admin who is editing it; discard the edit; edit a course the admin teaches; take the moderator's role away while they have an edit open. |
| Expected | Guests get 401, learners and instructors 403, and an unknown course is 404. A second reviewer is told who is editing (409) and can take the edit over with its changes; the first can no longer save or publish it. The course can't be given to someone who is editing it directly (409). A discarded edit leaves the course as it was. A reviewer who teaches the course must submit the change for review (403, 409). Someone who is no longer a reviewer can't open, save or publish their edit. |
| Latest result | Pass (424 ms) |
| Automated in | tests/e2e/35-direct-edit.test.mjs |

### API-ADM-08 A direct edit works next to the instructor's own change, and puts an unpublished course back in the catalog

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-INS-009 |
| Level / type | API / Positive |
| Steps | Start a change as the instructor and edit the same course as the moderator; publish the edit; read the instructor's change and notification. Unpublish the course, edit and publish it as the moderator; edit it again and unpublish it while the edit is open. |
| Expected | The edit starts from the published version, without the instructor's change; both are listed. Publishing it keeps the instructor's change and marks it as started before the published version, and the notification says so. Publishing an edit of an unpublished course publishes the course again and removes the untouched change it was sent back with. Unpublishing while an edit is open still sends the course back to its instructor, and keeps the edit. |
| Latest result | Pass (465 ms) |
| Automated in | tests/e2e/35-direct-edit.test.mjs |

### API-ADM-09 Uploaded videos stay usable when a reviewer and the instructor take turns editing a course

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-INS-003 |
| Level / type | API / Positive |
| Steps | Publish a course with a video the instructor uploaded; as the moderator, edit it, read that video, start an upload and add a video of their own, and publish; as the instructor, change the course and submit it; use the moderator's video in another course. |
| Expected | The moderator can read the instructor's video only while editing the course, upload videos to the edit, and publish with both. The instructor's next change keeps the moderator's video and can be submitted. In a course the video doesn't belong to, it is refused (400). |
| Latest result | Pass (409 ms) |
| Automated in | tests/e2e/35-direct-edit.test.mjs |

### API-ADM-10 A moderator adds, renames and moves categories, and their web addresses stay the same

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-002 |
| Level / type | API / Positive |
| Steps | Add two categories and three subcategories, one called C#; rename one, also to names that are in use, too short, too long or without letters; add one whose address is taken; move a subcategory under the other category, under a subcategory and under nothing that exists; try to move a top-level category. |
| Expected | New ones go last, with an address made from the name (C# becomes csharp). Renaming tidies spaces and keeps the address; a name in use on either level is refused whatever its capitals (409), like a bad one (400) and a taken address (409). A moved subcategory goes to the end of the other list; a third level and moving a top-level category are refused (400), and unknown ones are 404. |
| Latest result | Pass (2504 ms) |
| Automated in | tests/e2e/36-categories.test.mjs |

### API-ADM-11 Categories and subcategories are put in order, and an order from an outdated list is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-002 |
| Level / type | API / Positive |
| Steps | Put three subcategories, then the top level, in another order; read the lists of Admin and the course builder; send an order with an id missing, unknown, twice or from elsewhere, for a subcategory, and one that is not a list. |
| Expected | Both lists are in the new order. An order that isn't exactly the current categories is refused (409) and changes nothing; a subcategory has no order of its own (400). |
| Latest result | Pass (191 ms) |
| Automated in | tests/e2e/36-categories.test.mjs |

### API-ADM-12 Only reviewers manage categories, and every change is in the audit log

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-002, FR-ADM-011, FR-ADM-012 |
| Level / type | API / Security |
| Steps | List, add, rename and reorder as a guest, a learner and an instructor; as the moderator, add, rename (twice with the same name) and reorder; read the audit log's category actions as a super admin. |
| Expected | Guests get 401, learners and instructors 403. The log has who added, renamed and reordered what, with the names and order before and after; saving without a change is not logged. |
| Latest result | Pass (163 ms) |
| Automated in | tests/e2e/36-categories.test.mjs |

### API-ADM-13 Courses follow their renamed, moved or reordered category in the catalog and search

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-002, FR-DSC-001, FR-DSC-002 |
| Level / type | API / Positive |
| Steps | Publish a course in each of two subcategories; reorder, rename and move a subcategory; read the category list, the catalog, search and the course page; publish a new version of the moved course and open it. |
| Expected | The catalog lists subcategories and their courses in the new order; search finds the course by the new category name at once; links with the old address still work; the moved subcategory's course is listed under the other category, and keeps its folder after its next version. |
| Latest result | Pass (715 ms) |
| Automated in | tests/e2e/36-categories.test.mjs |

### API-ADM-14 A course is approved only when every point of the quality checklist is OK

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004 |
| Level / type | API / Negative |
| Steps | As the moderator, approve a submitted course with no checklist, with one point left, with a point that needs changes, and with unknown points or values; then with every point OK. Approve a course of reading pages without the point on code, labs and quizzes. |
| Expected | Each incomplete checklist is refused (400) with the number of points left or the point that needs changes, and nothing is published; with all points OK the course is published, and the checklist is kept with it and in the audit log. The reading course does not need the point on code. |
| Latest result | Pass (1630 ms) |
| Automated in | tests/e2e/37-review-checklist.test.mjs |

### API-ADM-15 Sending a course back says what to change, point by point

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-INS-006, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Send a course back with no reason, a note of 5 characters, and a point without (or with too short) an explanation; then with two explained points and a note. Send another back with one point and no note. |
| Expected | Without a reason it is refused (400). The instructor gets the note followed by each point that needs changes, in the builder and as a notification; the audit log has the reason and the result of each point. |
| Latest result | Pass (236 ms) |
| Automated in | tests/e2e/37-review-checklist.test.mjs |

### API-ADM-16 A reviewer's checklist is kept while they work, and starts again when the course is withdrawn

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004 |
| Level / type | API / Positive |
| Steps | Save half a checklist as the moderator; read the draft as the moderator and as its instructor; save as the instructor, signed out, with an unknown point and for an unknown draft; withdraw and submit the course again; save after the decision. |
| Expected | The moderator gets the saved checklist back; the instructor does not see it. The other saves are refused (403, 401, 400, 404). After withdrawing, the checklist is empty; after the decision it can't be changed (409). |
| Latest result | Pass (241 ms) |
| Automated in | tests/e2e/37-review-checklist.test.mjs |

### API-ADM-17 A course submitted again is checked anew, with what was asked for last time

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-INS-006 |
| Level / type | API / Positive |
| Steps | Send a course back for one point; submit it again; decide on it as a reviewer who still has the first version open; send it back for another point and submit it once more. |
| Expected | Every point is open again and shows what was asked for last time; a decision on the older version is refused (409); a point settled in the second round is not brought up in the third. |
| Latest result | Pass (216 ms) |
| Automated in | tests/e2e/37-review-checklist.test.mjs |

## API-OAU: Sign-up and log-in with Google, LinkedIn or GitHub (API)

### API-OAU-01 Google, LinkedIn and GitHub are offered, and starting a sign-in ties it to the browser

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-002 |
| Level / type | API / Positive |
| Steps | Read the providers; start a LinkedIn sign-in from Sign up and open the page it leads to; start one with an unknown provider. |
| Expected | Google, LinkedIn and GitHub, as test sign-in pages without keys; a signed state cookie, a random state and a return address on the site; the test page says which keys are missing; an unknown provider goes back with NOT_AVAILABLE. |
| Latest result | Pass (250 ms) |
| Automated in | tests/e2e/13-social-login.test.mjs |

### API-OAU-02 Someone new signs up with Google: they accept the Terms, the account is created and Google signs them in next time

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-002, FR-ACC-001, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | Sign in with Google with a new email from Sign up; read the pending details; finish without the Terms, with a bad country, then properly; sign in with Google again, with and without a next page. |
| Expected | The finish page first, with no account yet; the Terms and a country code are required; the account is created signed in, with a verified email, no password and Google linked, and a welcome email; next time Google signs straight in to the next page or My learning. |
| Latest result | Pass (212 ms) |
| Automated in | tests/e2e/13-social-login.test.mjs |

### API-OAU-03 A verified provider email links to the existing account; an unverified one never does, and a suspended account cannot sign in

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-002, NFR-003 |
| Level / type | API / Security |
| Steps | Create an account with email; sign in with GitHub with the same email (in capitals); log in with the password; sign in with LinkedIn with the email unverified; suspend the account and sign in with GitHub. |
| Expected | GitHub is linked and signs in to the same account, and the password still works; the unverified email is refused (NO_VERIFIED_EMAIL) and links nothing; the suspended account is refused (ACCOUNT_UNAVAILABLE). |
| Latest result | Pass (832 ms) |
| Automated in | tests/e2e/13-social-login.test.mjs |

### API-OAU-04 Sign-ins that were cancelled, replayed, changed or forged are refused, and only site pages are followed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-002, NFR-003 |
| Level / type | API / Security |
| Steps | Cancel at the provider; replay a callback without its cookie; change the state; send a made-up code; ask to go to //evil.example afterwards; finish a sign-up with no or a made-up cookie; point the test page at another site. |
| Expected | Cancelled goes back to Sign up; replayed and changed states are EXPIRED; a made-up code is FAILED with no session; the next page falls back to My learning; finishing without the signed cookie is 404; the test page only returns to the site. |
| Latest result | Pass (608 ms) |
| Automated in | tests/e2e/13-social-login.test.mjs |

## API-CRT: Certificates of completion (API)

### API-CRT-01 Completing a course issues a certificate and emails it

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-001, FR-NOT-001, FR-DSH-001 |
| Level / type | API / Positive |
| Steps | Enrol in a free two-page course; open the first page, then the second; read the certificates, My learning and the inbox. |
| Expected | No certificate at 50%; at 100% one certificate with a code like 7K3M-9P2X-WT4R, linked from My learning, and a "Your certificate for …" email with the code and the link to its page. |
| Latest result | Pass (2705 ms) |
| Automated in | tests/e2e/12-certificates.test.mjs |

### API-CRT-02 Anyone can check a certificate by its code and download it as a PDF

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-002, FR-CRT-001 |
| Level / type | API / Positive |
| Steps | As a guest, read the certificate by its code (and in lower case), try unknown and malformed codes, and download the PDF. |
| Expected | The learner, course, instructor and date; the code works in any case; unknown or malformed codes are 404; the PDF is a real PDF named after the code; an unknown code has no PDF. |
| Latest result | Pass (31 ms) |
| Automated in | tests/e2e/12-certificates.test.mjs |

### API-CRT-03 A course gives one certificate, courses completed earlier get theirs quietly, and each learner sees only their own

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-001, FR-NOT-001 |
| Level / type | API / Negative |
| Steps | Open the completed course's pages again; remove the certificate and open My learning; read another learner's and a guest's certificates. |
| Expected | Still one certificate and one email; a completed course without a certificate gets a new one without an email; another learner has none; a guest gets 401. |
| Latest result | Pass (3174 ms) |
| Automated in | tests/e2e/12-certificates.test.mjs |

## API-ACC: Download your data and delete your account (API)

### API-ACC-01 A signed-in person downloads everything Qademy keeps about them, without any secrets

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-008, NFR-003 |
| Level / type | API / Positive |
| Steps | Ask for the account and the download signed out; sign up, give the account a finished course with a certificate, page progress, a quiz score, a note, a wishlist item and a purchase; download the data through the site. |
| Expected | Signed out is 401; the account summary shows the email and password sign-in; the download is a dated JSON attachment, not cached, with the account, sessions, course, certificate link, page, quiz score, note, wishlist and purchase, and no password hash, token or session. |
| Latest result | Pass (1033 ms) |
| Automated in | tests/e2e/14-account.test.mjs |

### API-ACC-02 Deleting the account needs the password, removes the personal data, signs out everywhere and keeps the order anonymously

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-008, FR-NOT-001, NFR-003 |
| Level / type | API / Positive |
| Steps | With learning and a paid order, and signed in on two devices: delete signed out, with no password and with a wrong one; then with the right password. Check the sessions, log-in, data, order, learner count, audit log and email; start sign-up again with the same email. |
| Expected | Signed out 401, no password 400 and wrong password 401, with nothing deleted; then 200 and the cookie cleared; both devices signed out and the password refused; enrolments, certificates, progress, quiz scores, notes, wishlist and password history gone; the order kept under "Deleted user"; the learner count drops; one audit entry; the confirmation email arrives; the email can sign up again. |
| Latest result | Pass (1495 ms) |
| Automated in | tests/e2e/14-account.test.mjs |

### API-ACC-03 Accounts without a password confirm with their email; instructors with courses and staff cannot delete here

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-008, FR-ACC-002 |
| Level / type | API / Negative |
| Steps | For an account that signs in with GitHub only: check the summary, delete with another email, then with its own email in other case and spaces. Log in as the instructor and the moderator and try to delete. |
| Expected | The summary shows GitHub and no password; another email is EMAIL_MISMATCH; its own email deletes it and unlinks GitHub; the instructor and the moderator see a reason and get 409 ACCOUNT_DELETE_BLOCKED, and still exist. |
| Latest result | Pass (1410 ms) |
| Automated in | tests/e2e/14-account.test.mjs |

## API-PRF: Profile: photo, name, headline, bio and interests (API)

### API-PRF-01 Name, headline, bio and interests are saved cleaned up, within their limits

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-005 |
| Level / type | API / Positive |
| Steps | Save signed out; save with extra spaces, tabs, blank lines, a control character and a repeated interest; check the header user, account summary and data download; save an empty name, a 61-character headline, a 1001-character bio, 11 interests, a 41-character interest and interests that are not a list; clear the headline, bio and interests. |
| Expected | Signed out is 401; the profile is saved tidied (spaces collapsed, one blank line, no control character, no repeat) and shows in the header (new initials), summary, suggestions and download; each broken rule is 400 PROFILE_INVALID with its message and saves nothing; empty headline and bio are cleared. |
| Latest result | Pass (1052 ms) |
| Automated in | tests/e2e/15-profile.test.mjs |

### API-PRF-02 A profile photo is checked, cropped to 400 px WebP without location details, replaced and removed

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-005, NFR-003 |
| Level / type | API / Security |
| Steps | Upload signed out; upload a 900 x 600 JPEG with camera and GPS details and fetch it through the site; upload text called .png, a GIF, a file over 5 MB and no file; upload a PNG, then remove the photo; ask for files outside the photo names. |
| Expected | Signed out 401; the photo is a 400 x 400 WebP with no EXIF, cached for good, and in the header user; the fake image and GIF are PHOTO_NOT_IMAGE, too big is 413 and no file is 400, all keeping the photo; the new photo replaces the old, whose file is deleted; removing goes back to no photo; other names and folders are 404. |
| Latest result | Pass (751 ms) |
| Automated in | tests/e2e/15-profile.test.mjs |

### API-PRF-03 An instructor's photo, headline and bio show on their course page

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-005, FR-DSC-004 |
| Level / type | Web / Positive |
| Steps | As the instructor, upload a photo and save a headline and a two-line bio; open their published course page; put the profile back. |
| Expected | The course page shows the photo, the headline and the bio with its line break. |
| Latest result | Pass (665 ms) |
| Automated in | tests/e2e/15-profile.test.mjs |

## API-INV: Invoices for purchases (API)

### API-INV-01 A paid order has its invoice issued at payment, emailed as a PDF and downloadable only by its buyer

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-003, FR-PAY-004, NFR-003 |
| Level / type | API / Positive |
| Steps | Buy a course in the test checkout; read the order, Purchases and the receipt email; download the invoice through the site signed out, as another learner, for an unpaid order and as the buyer, twice. |
| Expected | The order has its invoice (a receipt while no GSTIN is set, so no GST) and Purchases offers it; the email has the PDF attached; signed out 401, another learner and the unpaid order 404; the buyer gets the same PDF both times, and it and the emailed one show the payment details (payment and order IDs, UPI (PhonePe), test checkout, time in IST). |
| Latest result | Pass (1661 ms) |
| Automated in | tests/e2e/16-invoices.test.mjs |

### API-INV-02 Orders paid before invoices existed get one on first download; deleting the account removes the buyer from invoices

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-003, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Take a paid order without an invoice and download it twice; download two at once for another such order; delete the account. |
| Expected | The invoice is issued once and kept (the same number each time; asked twice at once, the two files are identical); after deletion the invoices keep their numbers and amounts with the buyer shown as Deleted user. |
| Latest result | Pass (940 ms) |
| Automated in | tests/e2e/16-invoices.test.mjs |

### API-INV-03 Tax invoice numbers taken at the same moment in the database are consecutive, with no gaps or repeats, and restart each financial year

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-004, NFR-009 |
| Level / type | API / Positive |
| Steps | With a GSTIN set, issue 12 tax invoices at once, each in its own database transaction, for orders paid in a financial year no real order uses; issue 3 for the next year; then one in a transaction that fails. |
| Expected | The 12 numbers are 00001 to 00012 of that year, each once; the next year starts again at 00001 to 00003; the failed transaction takes no number, so the next one is 00013. The test removes its counters afterwards. |
| Latest result | Pass (66 ms) |
| Automated in | tests/e2e/16-invoices.test.mjs |

### API-INV-04 Only paid orders have an invoice: a failed or fully refunded order has none, and a partly refunded one still does

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-003, FR-PAY-004 |
| Level / type | API / Negative |
| Steps | Start a test-checkout payment and let it fail; read the order, Purchases and the inbox and try to download its invoice; buy a course, then mark the order partly refunded and download it; mark it fully refunded and download it again. |
| Expected | The failed order has no invoice or tax, Purchases offers none, no receipt is emailed and the download is 404 INVOICE_NOT_FOUND; the partly refunded order still downloads and its PDF says "Paid (partly refunded)"; once fully refunded, Purchases offers no invoice and the download is 404. |
| Latest result | Pass (1071 ms) |
| Automated in | tests/e2e/16-invoices.test.mjs |

## API-VID: Lesson videos in the course player (API)

### API-VID-01 Lesson videos: bad addresses are refused, captions are checked at submit, and the course player loads Qademy's video player and hls.js

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-001, FR-INS-004, FR-INS-006, NFR-003 |
| Level / type | API / Positive |
| Steps | Save a page with plain http, .mov, javascript: and credential addresses; save half-filled captions and submit; put captions on a YouTube page and submit; save the real course (HLS with English and Hindi captions, MP4, YouTube), preview, submit, approve and enrol; read index.html, qademy-video.js, qademy-hls.js and content.js. |
| Expected | Bad addresses 400; half-filled captions save but submit is refused naming them; captions on YouTube are refused at submit; the preview and the published player load qademy-video.js right after js/player.js, and serve it and hls.js (cached); content.js has the stream with both subtitles tracks, the MP4 without CORS, and the YouTube embed. |
| Latest result | Pass (2042 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |

### API-VID-02 The place in a video is kept per learner on the server, without touching completion or the page the course resumes on

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-002 |
| Level / type | API / Positive |
| Steps | As an enrolled learner, open two pages and send a place for the first; read the course state and content.js; send 0; send a negative, a fractional and a too large place, and an unknown page; send one signed out and one as a learner who is not enrolled. |
| Expected | The place is in the state and in content.js for that learner only; the resume page and progress stay as they were; 0 is kept; bad places 400, unknown page 404, signed out 401, not enrolled 403. |
| Latest result | Pass (213 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |

### API-VID-03 A page with a video completes at 90% watched or when the learner marks it, not when opened

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-003, FR-CRT-001 |
| Level / type | API / Positive |
| Steps | As a new learner, open a page with a video; send watched parts: 0-50%, some of it again, up to 89%, then another video's address, then two parts at the same moment that make 90%; send only a place for the second page, then mark it complete; send bad parts, length, address and complete values; mark a page while not enrolled; watch the last page through. |
| Expected | Opening does not complete the page but the course resumes there; parts add up and repeats count once; 89% is not enough; another video starts from nothing; both simultaneous parts are kept and complete the page; marking completes the second page and it stays complete; My learning counts one video still open; bad values 400, not enrolled 403; the last page completes the course and earns its certificate. |
| Latest result | Pass (853 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |

### API-VID-04 The time of a page counts an uploaded video, and says so when the length of a video is not known

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004, FR-DSC-004, FR-INS-003 |
| Level / type | API / Positive |
| Steps | GET content.js for the course with a stream, an MP4 and a YouTube video; then save a draft with an uploaded video of 25 minutes, GET its preview's content.js, publish it and GET it from the catalog. |
| Expected | Pages with a video on another site say "1 min + video" and the totals "3 min + video"; the uploaded video counts in the preview (25 min), on the course page and in the course's study time. |
| Latest result | Pass (260 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |

## API-USR: User management: search, edit, suspend, reactivate and delete accounts, one or many (API)

### API-USR-01 Only super admins and support admins search accounts, by name, email or id, with status and role filters, 25 a page

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011 |
| Level / type | API / Positive |
| Steps | Call GET /admin/users signed out, and as a learner, a content moderator, a support admin and a super admin. As support, search for throwaway accounts by part of a name, an email in capitals, and an account id; filter by status and role; page through 30 matching accounts. |
| Expected | 401 signed out, 403 for the learner and the moderator, 200 for support and the super admin. Searches match name and email in any case and the exact id; filters keep only matching accounts; pages hold 25, the second the remaining 5, and a page past the end shows the last. |
| Latest result | Pass (2896 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

### API-USR-02 Suspending signs the person out and stops log-ins with a clear message; reactivating lets them back in; both are emailed and logged

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-012, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | As support, suspend a signed-in learner with a 9-character reason, then a proper one; check their session, log in with the right and a wrong password, and ask for a password reset. Suspend again; reactivate; reactivate again; log in. |
| Expected | The short reason is refused (400). Suspended: the old session no longer works, the right password gets 403 ACCOUNT_SUSPENDED with a message to check email, a wrong one the usual "incorrect" message, and no reset email is sent. The person gets an email with the reason; the account shows Suspended, the reason and a history entry by the admin. A second suspend is 409. Reactivated: they are emailed, can log in, and the history shows it; a second reactivate is 409. |
| Latest result | Pass (2773 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

### API-USR-03 Admins cannot act on their own account, support cannot act on staff, and suspended instructors are not offered for courses

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011 |
| Level / type | API / Negative |
| Steps | As support: view and suspend your own account; suspend and delete a throwaway content moderator; act on an unknown id. As a super admin: suspend and reactivate that moderator. Suspend a throwaway instructor and list the instructors courses can be given to. |
| Expected | Own account: can.why says it is yours and suspending is 403 USER_SELF. Support on staff: 403 USER_STAFF, and the detail says only a super admin can. Unknown id: 404. The super admin can suspend and reactivate the moderator. The suspended instructor is missing from the instructor list until reactivated. |
| Latest result | Pass (1344 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

### API-USR-04 Deleting an account removes its personal data, keeps its orders anonymously, and is refused while the person teaches a course

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, NFR-005, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Give a throwaway instructor a course they teach and try to delete them; give the course to someone else and delete them with a reason. Give a learner an enrolment with a certificate, progress, a note, a draft and a paid order, delete them, and look at what is left. Delete again; log in; search for deleted accounts. |
| Expected | While teaching: 409 USER_DELETE_BLOCKED naming the course count, and the detail says why. Deleted: the account is an anonymous "Deleted user" with no sign-ins, enrolments, progress, notes or unpublished drafts; the order stays without their name on the invoice; an email with the reason goes to the old address; the history has "Deleted by an admin" with the reason; a second delete is 404; log-in fails; the status filter "deleted" lists it. |
| Latest result | Pass (1632 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

### API-USR-05 Editing an account: name and email (unverified when changed), the instructor role, and admin roles by super admins only

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | As support: send a blank name, a bad email, a deleted-account address, an unknown role, another account's email in capitals, and no change; then change the name and email with a note; mark the email verified; make them an instructor; try an admin role; take the instructor role away while they teach a course, then after. As a super admin, make them a support admin and take it away, checking their open session each time. |
| Expected | Bad values 400, a taken email 409 USER_EMAIL_TAKEN, no change 400. The edit tidies the name, keeps the email in lower case and unverified, logs before and after with the note, emails the old and new addresses, and they log in with the new one. Support gives the instructor role but gets 403 for admin roles; removing the instructor role is 409 while they teach. The super admin's change applies to the open session at once; support then gets USER_STAFF on that account, and the person USER_SELF on their own. |
| Latest result | Pass (1798 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

### API-USR-06 Bulk actions suspend, reactivate or delete up to 100 accounts, skipping the ones that cannot be changed and saying why

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001 |
| Level / type | API / Positive |
| Steps | As a moderator, try a bulk action. As support, send none, 101 ids, an unknown action, and a suspend with no reason; suspend two learners, one already suspended, a staff account, an unknown id and a repeated id; reactivate three with no reason; delete a learner and an instructor who teaches a course. As a super admin, suspend the staff account. |
| Expected | The moderator gets 403; the bad requests 400. The result lists each account once with its name: two suspended and emailed; the others skipped as already suspended, staff, or not found. Reactivating needs no reason. Deleting removes the learner and skips the instructor with the reason. The super admin can suspend the staff account. |
| Latest result | Pass (2450 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

## API-AUD: The audit log (API)

### API-AUD-01 Super admins see the audit log, filtered by action, who, what and when, and download it as CSV with formulas defused

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-012, FR-ADM-011 |
| Level / type | API / Positive |
| Steps | Call the log signed out and as a learner, support and a moderator. Edit, suspend (with a reason that starts with =) and reactivate an account; read the log for that account; filter by one action, the account group, the course group, who did it, today and a past year, and a bad date; download the CSV through the site. |
| Expected | 401, then 403 for everyone but super admins. Three entries, newest first, each with its label, who did it, the account's name and link, the reason, and the values before and after. Filters give 1, 3, 0, 2 and 1, 3 for today and 0 for 2020; a bad date is ignored. The CSV has a byte-order mark, a header and three rows, and the formula starts with an apostrophe. |
| Latest result | Pass (1308 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |

## API-TCH: Applying to teach: Instructor Terms and payout details (API)

### API-TCH-01 A learner with a verified email accepts the Instructor Terms, gives a bank account and becomes an instructor at once

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001, FR-ADM-012, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | A new learner reads GET /instructor/status, then POSTs /instructor/apply with the terms and a bank account; reads /auth/me, the course builder's list, the status again, the database row and the audit log; checks the email. |
| Expected | Before: can apply, not an instructor, and the builder refuses them. After: the instructor role, canTeach in the session, the builder answers; the status shows the current terms and "Bank account ••••<last 4> (<IFSC>)"; the database keeps only a payout-provider token and the masked label, never the account number; the audit log has "Became an instructor"; a welcome email says where payouts go. |
| Latest result | Pass (1520 ms) |
| Automated in | tests/e2e/20-instructor-apply.test.mjs |

### API-TCH-02 Applying is refused when signed out, with an unverified email, without the current terms, with bad payout details, or twice

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001 |
| Level / type | API / Negative |
| Steps | POST /instructor/apply signed out; with the terms not accepted; with an old terms version; with a bad IFSC, account numbers that differ and a bad UPI ID; from an account whose email is not verified; from an instructor. PUT /instructor/payout from a learner. |
| Expected | 401 signed out; 400 with every problem listed for the terms and the details; 403 for an unverified email; 409 for an existing instructor; 403 when a learner changes payout details. Nothing is saved and no role is given. |
| Latest result | Pass (630 ms) |
| Automated in | tests/e2e/20-instructor-apply.test.mjs |

### API-TCH-03 Instructors change their payout details; one made an instructor by an admin accepts the terms and adds them; support sees them masked

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001, FR-ADM-001, FR-ADM-012, FR-ACC-008, NFR-005 |
| Level / type | API / Positive |
| Steps | The new instructor PUTs /instructor/payout with a UPI ID. Support makes another learner an instructor; that instructor reads the status, PUTs payout details without and then with the terms. Support opens both accounts; the first instructor downloads their data. |
| Expected | The label becomes "UPI ID …", an email gives the old and new details, and the audit log has "Payout details changed". The admin-made instructor has no profile until they accept the terms (400 without them). Support's account page shows the terms version and the masked details; the data download has them masked, never the full number. |
| Latest result | Pass (1599 ms) |
| Automated in | tests/e2e/20-instructor-apply.test.mjs |

## API-RES: Lecture downloads: PDFs, code and slides (API)

### API-RES-01 An instructor uploads a PDF and a code file, attaches them to pages, and the preview lists them and downloads them

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-005, FR-INS-004 |
| Level / type | API / Positive |
| Steps | As the instructor, POST "Week 1 slides — intro.pdf" and greet.py to /studio/drafts/:id/resources; save them on a reading page and a code page (the code renamed "Starter code"); save a download naming ../../.env. Open the preview's content.js and download both files; try the preview as a learner. |
| Expected | Each upload is stored under a new name (24 hex characters and its extension) and comes back with its name and size. The saved draft keeps them, the renamed one as "Starter code.py"; the made-up file is refused (400). The preview lists both under a Downloads heading; the PDF comes as application/pdf, the Python file as text/plain, both as attachments under their names (UTF-8 name included) with nosniff. A learner gets 404. |
| Latest result | Pass (6403 ms) |
| Automated in | tests/e2e/22-lecture-resources.test.mjs |

### API-RES-02 Uploading a download is refused for other file types, empty files, learners, visitors and unknown drafts, and stores nothing

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-005, FR-INS-004 |
| Level / type | API / Negative |
| Steps | As the instructor, upload setup.exe, diagram.svg, a file with no extension, an empty PDF and a request with no file; upload a PDF as the learner, as a visitor, and to a draft that does not exist. |
| Expected | The .exe, .svg and extensionless files get 400 RESOURCE_TYPE, the empty file 400 RESOURCE_EMPTY and the missing file 400; the learner gets 403, the visitor 401 and the unknown draft 404. No file is added to the uploads folder. |
| Latest result | Pass (41 ms) |
| Automated in | tests/e2e/22-lecture-resources.test.mjs |

### API-RES-03 In a published course, enrolled learners download every page's files; others only the free preview pages'

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-005, FR-DSC-005 |
| Level / type | API / Positive |
| Steps | Submit the course (one free preview page with the slides, a code page with the code) and have the moderator approve it; try an upload while it is in review. As a visitor, then as the learner before and after enrolling, open the player's content.js and download both files; ask for a made-up file, a path and the slides with the extension in capitals. |
| Expected | Uploading during review gets 409. Approval writes a Resource row for each download. Visitors and learners who are not enrolled see and get the slides only (the code page lists nothing and its file is 404 RESOURCE_NOT_FOUND). Once enrolled the learner sees and gets the code too, as greet.py, not cached. The made-up file, the path and the changed name are 404. |
| Latest result | Pass (307 ms) |
| Automated in | tests/e2e/22-lecture-resources.test.mjs |

## API-UPL: Video upload and transcoding to HLS (API)

### API-UPL-01 An instructor uploads a video in 8 MB pieces; pieces from the wrong place or too large are refused, and the last one queues it

| Field | Value |
| --- | --- |
| Requirements | FR-INS-003 |
| Level / type | API / Positive |
| Steps | As the instructor, start an upload of "Lecture 1 — intro.MP4" (17 MB) to a draft; PUT the first 8 MB at offset 0; PUT at offset 5, at offset 0 again, and more than 8 MB; PUT the rest; PUT one more byte. Ask for the stream through the site. |
| Expected | The upload gets a 24-hex id, pieces of 8 MB, status UPLOADING and the address /media/videos/<id>/master.m3u8. Wrong offsets get 409 VIDEO_OFFSET with the bytes received so far; the oversized piece 413 VIDEO_CHUNK. After the last piece the video is PROCESSING with every byte received; more bytes get 409 VIDEO_UPLOADED. The stream is 404 until it is ready. |
| Latest result | Pass (5926 ms) |
| Automated in | tests/e2e/24-video-upload.test.mjs |

### API-UPL-02 Starting an upload is refused for other file types, empty and over-4 GB files, learners, visitors and unknown drafts; unfinished uploads can be cancelled

| Field | Value |
| --- | --- |
| Requirements | FR-INS-003 |
| Level / type | API / Negative |
| Steps | As the instructor, start uploads of setup.exe, a name without extension, an empty file, one of 4 GB + 1 byte and one of exactly 4 GB; as the learner and as a visitor; to a made-up draft. Send a piece of the instructor's upload as the learner and to a made-up id; cancel the upload; ask the stream route for the source file and for a path. |
| Expected | VIDEO_TYPE (400) for the .exe and the extensionless name, VIDEO_EMPTY (400), VIDEO_TOO_LARGE (413); exactly 4 GB is accepted. The learner gets 403, the visitor 401, the made-up draft 404, and only the 4 GB upload is created. Pieces from the learner get 403 and to a made-up id 404. The cancelled upload is gone (204, then 404) with its folder. The stream route serves none of the other paths (404). |
| Latest result | Pass (115 ms) |
| Automated in | tests/e2e/24-video-upload.test.mjs |

### API-UPL-03 The worker transcodes an upload to HLS at 360p, 720p and 1080p (never above the source), and the page plays it

| Field | Value |
| --- | --- |
| Requirements | FR-INS-003, FR-LRN-001, NFR-001 |
| Level / type | API / Positive |
| Steps | Make a 4-second 1080p MP4 with sound and a 3-second 480p MOV without (ffmpeg). Upload both; save a reading page with the 1080p video; wait for the worker. Fetch the master playlist, the 720p playlist and a segment through the site, at the signed address; open the preview's content.js; submit the course; try to remove the ready video. |
| Expected | The 1080p video is READY with 360p, 720p and 1080p, 100% and 4 seconds; the 480p one with 360p only. The upload is removed. The master playlist (application/vnd.apple.mpegurl) lists the three qualities with 1920x1080; the 720p playlist is VOD; segments come as video/mp2t, cached while the address works. The preview page shows the video in Qademy's player (data-kind="hls"). The course is submitted. Removing a ready video gets 409. Skipped when ffmpeg is not installed. |
| Latest result | Pass (2362 ms) |
| Automated in | tests/e2e/24-video-upload.test.mjs |

### API-UPL-04 A file that is not a video fails with a reason, and a course can't be submitted while a video is failed, unfinished or unknown

| Field | Value |
| --- | --- |
| Requirements | FR-INS-003, FR-INS-006 |
| Level / type | API / Negative |
| Steps | Upload a text file named notes.mp4 and wait for the worker. Save it on a reading page and submit the course; then do the same with an upload that has not finished, and with a made-up uploaded-video address. Remove the failed video. |
| Expected | The video is FAILED with a sentence the instructor can act on, and no stream is left. Each submission gets 400 NOT_READY naming the page: "the video could not be processed …", "the video has not finished uploading. Upload it again." and "the uploaded video was not found. Upload it again." The failed video is removed (204). |
| Latest result | Pass (655 ms) |
| Automated in | tests/e2e/24-video-upload.test.mjs |

## API-NPF: Notification choices and one-click unsubscribe (API)

### API-NPF-01 Each person chooses the notifications that fit their roles, on each channel; one change keeps the others, and wrong choices are refused

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-007 |
| Level / type | API / Positive |
| Steps | As the learner, the instructor and the moderator, read Account › Notifications. Turn the instructor's course emails off and the learner's offers and news on. Then choose a topic not offered, an unknown topic and the wrong shape, and try without logging in. |
| Expected | The learner is offered offers and news (email, off); the instructor also "Your courses" and "Reviews of your courses", and the moderator "Courses waiting for review" (email and on Qademy, on); each sees what is always sent. Turning course emails off leaves them on Qademy, and only that change is stored; offers and news is kept as the sign-up opt-in. Refused with 400 BAD_TOPIC, BAD_TOPIC and BAD_PREFS, and 401 without a session. |
| Latest result | Pass (6405 ms) |
| Automated in | tests/e2e/25-notification-prefs.test.mjs |

### API-NPF-02 Course notifications follow each person's choices, by email and on Qademy, and every optional email can be stopped in one click

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-007, FR-NOT-002 |
| Level / type | API / Positive |
| Steps | The instructor submits a course and the moderator sends it back, three times: with the defaults; with the instructor's course emails off; and with their notifications on Qademy off and all of the moderator's review notifications off. Read the emails and their headers. |
| Expected | With the defaults the instructor gets the notification and an email with the reviewer's note, a link to the course, why it was sent and an unsubscribe link, with List-Unsubscribe (one-click address) and List-Unsubscribe-Post: List-Unsubscribe=One-Click; the moderator gets a "waiting for review" email. Email off: only the notification. On Qademy off: only the email; the moderator gets neither. |
| Latest result | Pass (6697 ms) |
| Automated in | tests/e2e/25-notification-prefs.test.mjs |

### API-NPF-03 Unsubscribing from an email works in one click without logging in, can be undone, and only with a genuine link

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-007 |
| Level / type | API / Negative |
| Steps | Open the unsubscribe link from a "needs changes" email; POST "List-Unsubscribe=One-Click" to its List-Unsubscribe address on the site; send another course back; undo. Unsubscribe the learner from offers and news. Then try a changed link, one made for another purpose, an expired one, one for an unknown topic and none. |
| Expected | Opening the link changes nothing and shows "Your courses" for i•••@qademy.test. The one-click POST (200) turns off only course emails: the next one is on Qademy, not emailed. Undo turns them back on; the offers and news link turns off the sign-up opt-in. Every bad link gets 404 BAD_UNSUBSCRIBE_LINK. |
| Latest result | Pass (3593 ms) |
| Automated in | tests/e2e/25-notification-prefs.test.mjs |

### API-NPF-04 The instructor is emailed and notified when their course is published and when it is unpublished, each email with the reason, a link and a one-click unsubscribe

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-002, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | With the instructor's notification choices at their defaults, the moderator approves a new course (TB CS Mail), then unpublishes it with a reason. Read the instructor's emails, their headers and notifications. |
| Expected | "“TB CS Mail” is published" arrives by email and on Qademy, saying learners can find it in the catalog, linking to the course page, with an unsubscribe link and the List-Unsubscribe and List-Unsubscribe-Post: List-Unsubscribe=One-Click headers. "“TB CS Mail” was unpublished and sent back to you" arrives with the reason, what to do next and a link to the course in the course builder. One email each, nothing more. |
| Latest result | Pass (514 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

## API-REV: Course reviews and ratings (API)

### API-REV-01 Enrolled learners rate and review a course; the course rating follows every new, changed and deleted review

| Field | Value |
| --- | --- |
| Requirements | FR-COM-002, FR-DSC-004 |
| Level / type | API / Positive |
| Steps | Read the reviews of a new free course as a guest, an enrolled learner, a learner not enrolled and its instructor. Three enrolled learners review it (5 stars with text, 4 stars alone, 2 stars). Read them as a guest and as a reviewer, and open the course page. Change one review to 3 stars, delete another, and delete it again. |
| Expected | No reviews at first; only the enrolled learner may review (others: sign-in, enrol, own-course). Text is cleaned; the reviewer shows as "Testbed L.". The rating is 3.67 from 3 with the breakdown 0/1/0/1/1, newest first; a reviewer sees their own review apart; the course page shows "Rated 3.7 out of 5 from 3 ratings" and the reviews. The change is marked edited (4.0 from 3); the deletion leaves 4.0 from 2; deleting again is 404 NO_REVIEW. |
| Latest result | Pass (8652 ms) |
| Automated in | tests/e2e/26-course-reviews.test.mjs |

### API-REV-02 Only enrolled learners review, never their own course, with 1 to 5 stars and at most 2,000 characters; hidden reviews don't count; reviews come ten at a time

| Field | Value |
| --- | --- |
| Requirements | FR-COM-002, FR-DSC-004 |
| Level / type | API / Negative |
| Steps | Review as a learner not enrolled, as the instructor, without logging in, and a course not in the catalog. Send ratings 0, 6, 4.5 and "5", text that is not text, 2,001 and 2,000 characters. Hide a review. Add eleven more reviews and read them in pages. |
| Expected | 403 NOT_ENROLLED, 403 OWN_COURSE, 401, 404 COURSE_NOT_FOUND; 400 BAD_REVIEW for each bad rating or text, and 2,000 characters is accepted. A hidden review leaves the rating and the list. Thirteen reviews come as ten and three, newest first, none twice. |
| Latest result | Pass (6908 ms) |
| Automated in | tests/e2e/26-course-reviews.test.mjs |

### API-REV-03 The instructor is told of each new review, by email and on Qademy, as they choose

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-002, FR-NOT-007, FR-COM-002 |
| Level / type | API / Positive |
| Steps | A learner reviews the course with 4 stars and text; then changes it; another rates it 1 star with no text. The instructor turns review emails off, and a third learner reviews it. |
| Expected | The instructor gets a notification "“TB RV Course” has a new 4-star review" with the stars, the reviewer's name and the text, linking to the course's reviews, and an email with the same, why it was sent, an unsubscribe link and one-click headers. A change tells nobody; the 1-star rating says "with no written review". With review emails off, the review is only on Qademy, and course emails stay on. |
| Latest result | Pass (3225 ms) |
| Automated in | tests/e2e/26-course-reviews.test.mjs |

### API-REV-04 A review full of markup and script is kept as written and shown only as text: on the course page, in the notification and in the instructor's email

| Field | Value |
| --- | --- |
| Requirements | FR-COM-002, FR-NOT-002 |
| Level / type | API / Security |
| Steps | An enrolled learner reviews the course with 2 stars and the text <script>alert("x")</script> <img src=x onerror=alert(1)> <a href="javascript:alert(2)">see</a> **bold**. Read the reviews, the course page's HTML, the instructor's notification and their email (text and HTML). |
| Expected | The review is stored and returned exactly as written. The course page shows the script as text and has no script, image or javascript: link from it. The notification and the plain-text email carry it as written; the HTML email escapes it and has no tag from it. |
| Latest result | Pass (300 ms) |
| Automated in | tests/e2e/26-course-reviews.test.mjs |

## API-QA: Lecture Q&A: questions, answers and upvotes (API)

### API-QA-01 Enrolled learners ask questions on a page of a course; others answer them; the instructor answers with a badge; the list is per page or for the whole course, sorted and searchable

| Field | Value |
| --- | --- |
| Requirements | FR-COM-001 |
| Level / type | API / Positive |
| Steps | Learner A asks a question on page 1 (with messy details) and another on page 2. Read the questions of page 1, of the whole course, newest first and searched. Learner B and the instructor answer the first question; read it. A reviewer reads it. A answers their own question too. |
| Expected | Each question is kept on its page, by "Testbed L.", with cleaned text. Page 1 lists one question with its page title; the course lists both; newest first puts the page 2 question first; a search finds only the matching one. The question has two answers in order, the instructor's marked Instructor, and is marked "Instructor answered". The reviewer reads it but may not ask, answer or vote. The instructor may not ask (OWN_COURSE). |
| Latest result | Pass (8543 ms) |
| Automated in | tests/e2e/44-lecture-qa.test.mjs |

### API-QA-02 Upvotes count once per person, never on one's own question or answer, can be taken back, and order the list and the answers

| Field | Value |
| --- | --- |
| Requirements | FR-COM-001 |
| Level / type | API / Positive |
| Steps | B and C upvote A's question; B upvotes it again; A upvotes it. C upvotes the instructor's answer; B upvotes their own. B takes back their vote, twice. Read the list most upvoted first, and the question's answers. |
| Expected | The question has 2 upvotes after B and C, still 2 after B votes again, and A is refused (403 OWN_POST); each reader sees whether they voted. After B takes the vote back it has 1, and again 1. The most upvoted question is first; the answer with an upvote comes before older answers without. |
| Latest result | Pass (202 ms) |
| Automated in | tests/e2e/44-lecture-qa.test.mjs |

### API-QA-03 Authors change and delete their own questions and answers; a question others answered can't be deleted; nobody changes another's

| Field | Value |
| --- | --- |
| Requirements | FR-COM-001 |
| Level / type | API / Positive |
| Steps | A changes their question; B tries to change and delete it. B changes their answer, then deletes it. A tries to delete their answered question. A asks a third question, answers it themselves and deletes it. |
| Expected | The change is kept and marked edited. B is refused (403 NOT_YOURS) both times. B's answer is changed (edited), then gone, with its upvotes. Deleting the answered question is refused (409 QUESTION_HAS_ANSWERS) and canDelete is false; the question answered only by its author is deleted with its answer, and reading it again is 404. |
| Latest result | Pass (190 ms) |
| Automated in | tests/e2e/44-lecture-qa.test.mjs |

### API-QA-04 Only those enrolled, the instructor and reviewers see a course's Q&A; questions need a page of the course and valid text; hidden posts are left out

| Field | Value |
| --- | --- |
| Requirements | FR-COM-001 |
| Level / type | API / Negative |
| Steps | Read and ask as a guest, a learner not enrolled and on a course that does not exist. Ask with no page, a page of another course, a bad page id, and a title or details that are too short or long. Answer with no text and 5,001 characters. Hide a question and an answer, then read and act on them. Ask 21 questions and read them in pages. |
| Expected | 401 NOT_SIGNED_IN; 403 NOT_ENROLLED; 404 COURSE_NOT_FOUND. 400 BAD_PAGE, 404 PAGE_NOT_FOUND, 400 BAD_QUESTION and 400 BAD_ANSWER for each. A hidden question is not listed or counted and is 404 QUESTION_NOT_FOUND; a hidden answer is not shown and is 404 ANSWER_NOT_FOUND. The questions come 20 and then the rest, none twice. |
| Latest result | Pass (302 ms) |
| Automated in | tests/e2e/44-lecture-qa.test.mjs |

### API-QA-05 The author of a question is told of each new answer, by email and on Qademy, as they choose; text full of markup stays text

| Field | Value |
| --- | --- |
| Requirements | FR-COM-001, FR-NOT-007 |
| Level / type | API / Security |
| Steps | B answers A's question with <script>alert(1)</script> and **bold**. A answers their own question. A turns Q&A emails off and the instructor answers. A deletes the account of C, who voted. |
| Expected | A gets a notification "New answer to your question …" with B's name and the text as written, linking to /learn/<course>?page=<page>&question=<id>, and an email with the same, escaped in HTML. Their own answer tells nobody. With emails off the instructor's answer is only on Qademy. Deleting an account takes its upvotes away from the counts. |
| Latest result | Pass (1884 ms) |
| Automated in | tests/e2e/44-lecture-qa.test.mjs |

### API-QA-06 The instructor marks one answer to a question as the accepted one: it comes first and the question counts as answered; only the instructor may, and can take the mark back

| Field | Value |
| --- | --- |
| Requirements | FR-INS-013, FR-COM-001 |
| Level / type | API / Positive |
| Steps | A asks; B and the instructor answer, and B upvotes the instructor’s answer. Accept B’s answer as A, B, a moderator, a learner not enrolled and a guest; then as the instructor, twice. Accept the instructor’s answer instead, take the mark back, accept no such answer and a hidden one; B deletes an accepted answer. B answers again, it is accepted, and B downloads their data. |
| Expected | Only the instructor gets canAccept. The others are refused (403 NOT_INSTRUCTOR, 403 NOT_ENROLLED, 401). B’s accepted answer is first though it has fewer upvotes, and the list shows the question has an accepted answer; accepting again changes nothing. Accepting another moves the mark (one accepted answer); taking it back leaves none. 404 for no such or a hidden answer; a deleted accepted answer takes the mark with it. B’s data download says the answer was accepted. |
| Latest result | Pass (408 ms) |
| Automated in | tests/e2e/44-lecture-qa.test.mjs |

### API-QA-07 Instructor › Q&A lists the questions on the instructor’s courses: those waiting for them oldest first, the answered newest first, with counts; and opens one

| Field | Value |
| --- | --- |
| Requirements | FR-INS-013 |
| Level / type | API / Positive |
| Steps | Make four questions: one answered only by a learner, one with no answer, one the instructor answered, one with an accepted learner answer. GET /studio/questions for the course with no filter, answered, all and an unknown filter; the instructor answers the first, a question is hidden; GET one question. Try it as a guest and a learner, and for a question on another instructor’s course. |
| Expected | Waiting for you: the first two, oldest first, with course, page, author, answer count and status; counts 2 waiting, 2 answered, 4 in all; the course is offered as a filter. Answered: newest first, one answered by the instructor and one with an accepted answer. An unknown filter shows those waiting. Answering and hiding take questions out (0 waiting, 3 answered, 3 in all). One question comes with its course and canAccept. Guests get 401, learners 403 NOT_INSTRUCTOR, another instructor’s question 404 and is never listed. |
| Latest result | Pass (255 ms) |
| Automated in | tests/e2e/44-lecture-qa.test.mjs |

### API-QA-08 The instructor is told of each new question, and a learner whose answer is accepted is told once

| Field | Value |
| --- | --- |
| Requirements | FR-INS-013, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | A asks a question with details; the instructor accepts B’s answer twice, then their own answer. The instructor turns off emails about questions, and A asks again. |
| Expected | The instructor gets a notification titled “New question in …” with the page, the question and its details, linking to /instructor/questions/<id>, and an email saying why it was sent. B is told once that the instructor accepted their answer, with a link to the question beside its page, and gets an email; accepting the instructor’s own answer tells nobody. With emails off, the second question is only a notification. |
| Latest result | Pass (1700 ms) |
| Automated in | tests/e2e/44-lecture-qa.test.mjs |

## API-ASG: Assignments: handing in work, grading it with feedback, and peer grading (API)

### API-ASG-01 An instructor builds a course with an assignment they grade, one graded by peers, and a true-or-false question; once published, the assignments are stored and the player shows how to hand in

| Field | Value |
| --- | --- |
| Requirements | FR-INS-007 |
| Level / type | API / Positive |
| Steps | As the test instructor, save a draft whose assignment takes nothing and submit it; fix it and submit; the moderator approves. Read the assignments, the course stats, the player’s pages and an enrolled learner’s state. |
| Expected | The first submit is refused (choose what learners hand in). After approval there are two Assignment rows with their points, pass marks, what they take, who grades and the grading guide as HTML; their lectures are ASSIGNMENT and the course counts 2 assignments. The player page shows "Hand in your work" with the points, pass mark and grading guide; the true-or-false question is a choice of True and False. The state lists the two assignment pages. |
| Latest result | Pass (8526 ms) |
| Automated in | tests/e2e/45-assignments.test.mjs |

### API-ASG-02 An enrolled learner hands in text and files for an assignment and changes it before it is graded; the instructor is told and finds it to grade; opening the page doesn’t complete it

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-008, FR-INS-016 |
| Level / type | API / Positive |
| Steps | Learner A reads the assignment, opens its page and tries to mark it complete. A uploads a PDF and hands it in with text; changes the text and adds a Python file. The instructor reads the list of work to grade and opens it. |
| Expected | Nothing is handed in yet; the page is not complete, and marking it complete is refused (400 ASSIGNMENT_NOT_PASSED). The work is waiting for a grade with its file and can be changed. The instructor gets one notification linking to it, also after the change. It is listed to grade with the course and assignment, without the learner’s email, and opens with its text, two files and the grading guide. |
| Latest result | Pass (209 ms) |
| Automated in | tests/e2e/45-assignments.test.mjs |

### API-ASG-03 The instructor sends work back saying what to change, the learner hands it in again, and the instructor grades it with feedback; a pass completes the page and the learner is told

| Field | Value |
| --- | --- |
| Requirements | FR-INS-016, FR-LRN-008, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | The instructor sends A’s work back without feedback, then with. They try to grade it. A hands it in again with one file. The instructor grades 50 (below the pass mark); A tries to change it. The instructor tries invalid grades, then grades 80. |
| Expected | Without feedback: 400 "Say what to change." Sent back: A sees the feedback and can change it, and is told with a link to the assignment. Grading it before it is handed in again is 409. Handed in again it waits for a grade, with the left-out file removed. At 50 it is graded, not passed, the page not complete, and can’t be changed (409 SUBMISSION_LOCKED). Invalid grades are 400. At 80 it passes, the page is completed, and A gets "…is graded: 80 out of 100" on Qademy and by email. |
| Latest result | Pass (269 ms) |
| Automated in | tests/e2e/45-assignments.test.mjs |

### API-ASG-04 Only enrolled learners hand in work, of the kinds and file types the assignment takes; handed-in files reach only their author, the instructor, reviewers and peers; grading is for the course’s instructor

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-008, FR-INS-016 |
| Level / type | API / Security |
| Steps | Read and hand in as a guest and a learner not enrolled; read a text page and a course that doesn’t exist as assignments. Hand in a link where none is taken, nothing, and a javascript: link. Upload an .exe and a file where none are taken; hand in someone else’s file. Download A’s file as A, the instructor, B, a guest and a path with ../. As a learner, list and grade work. |
| Expected | 401; 403 NOT_ENROLLED; NOT_AN_ASSIGNMENT; 404. Each refusal says why (400). 400 FILE_TYPE and NO_FILES; the other’s file is "missing". A and the instructor download it as an attachment with its name; B gets 404, the guest 401, the path 404. The learner is refused (403). |
| Latest result | Pass (212 ms) |
| Automated in | tests/e2e/45-assignments.test.mjs |

### API-ASG-05 For an assignment graded by peers, learners who handed in their own work grade others’ without names; the average of the grades needed is the grade, and the instructor can grade it instead

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-008 |
| Level / type | API / Positive |
| Steps | C asks for work to grade before handing in. A, B and C hand in links. A gets work to grade, tries their own, too many points and no feedback, grades B 8, then again. B tries to change their work. C grades B 7. B grades C. The instructor reads C’s work and grades it. |
| Expected | C is refused (403 SUBMIT_FIRST). The instructor is not told of peer-graded work. A gets B’s or C’s work without a name; own work is refused (OWN_WORK), and the bad grades (400); the second grade of B is ALREADY_GRADED. B’s work is locked (409). After C’s grade B’s is graded 8 (the rounded average), passed, by peers, and the page complete. B has given 1 grade with 1 waiting. The instructor sees C’s peer grade and their own grade replaces it. |
| Latest result | Pass (471 ms) |
| Automated in | tests/e2e/45-assignments.test.mjs |

### API-ASG-06 A learner’s handed-in work and the grades they gave are in their data download, and are deleted with their account, files included

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-008, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | C hands in a PDF for the instructor-graded assignment; download C’s data; delete C’s account. |
| Expected | The download lists two pieces of work (with the file’s name) and one grade given. After deletion C has no work, grades or files left, and the PDF is gone from the disk. |
| Latest result | Pass (363 ms) |
| Automated in | tests/e2e/45-assignments.test.mjs |

## API-QZM: Quizzes marked on the server: answers kept back, marking, scores and the time limit (API)

### API-QZM-01 An enrolled learner’s player gets every quiz question without its answers and explanation, and a player and bridge that hand the answers to the server

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007 |
| Level / type | API / Security |
| Steps | As a learner enrolled in C Essentials 1, GET content.js, js/player.js and qademy-site.js through /learn-player. |
| Expected | content.js says markOnServer; each quiz question keeps its text and how many options to choose, with no right answers, accepted typed answers or explanations, and no explanation appears anywhere in the file. player.js calls window.__qademyQuiz to start and submit; the bridge posts quiz/submit and never sends a score. |
| Latest result | Pass (984 ms) |
| Automated in | tests/e2e/46-quiz-marking.test.mjs |

### API-QZM-02 A learner hands in a quiz: the server marks it against the course, records the score, completes the page on a pass, and returns the right answers and explanations

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007, FR-LRN-003 |
| Level / type | API / Positive |
| Steps | Start and hand in the first quiz of C Essentials 1 with every answer wrong, every answer right, half right, and typed answers in capitals with extra spaces; then GET content.js. |
| Expected | Wrong: 0 correct, 0%, not passed, the page not complete, with every right answer, accepted answer and explanation for the review. Right: 100%, passed, best 100%, the pass mark and the course progress, and the page complete. Half right: recorded, best still 100%, the page still complete. Each try is stored with the server’s score, source server and the answers given; typed answers match in any case. content.js has the best score, 100. |
| Latest result | Pass (215 ms) |
| Automated in | tests/e2e/46-quiz-marking.test.mjs |

### API-QZM-03 A score from the browser is refused, and so are answers from someone not signed in or enrolled, to a page that is not a quiz, or that don’t fit the quiz

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007 |
| Level / type | API / Negative |
| Steps | POST progress with a score of 100. Hand in a quiz signed out, not enrolled, for no such page, for a lesson page, with one answer too few and too many, not a list, an option that is not there, an option twice, text for a choice, a typed answer of 501 characters and two typed answers. Start a quiz for no such page and when not enrolled. |
| Expected | 400 QUIZ_MARKED_ON_SERVER for the score; 401, 403, 404, 400 NOT_A_QUIZ, 409 QUIZ_CHANGED (twice), 400, and 400 INVALID_ANSWERS for each bad answer; starting gives 404 and 403. Nothing is recorded and the quiz is not complete. |
| Latest result | Pass (159 ms) |
| Automated in | tests/e2e/46-quiz-marking.test.mjs |

### API-QZM-04 The time limit is counted on the server: answers after it, or without a start, score 0; each start allows one try

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007 |
| Level / type | API / Negative |
| Steps | Start a timed quiz; set its start to just past the limit and its 30-second grace, and hand in every right answer; hand them in again without starting; start again, set the start to within the grace, and hand them in. |
| Expected | The start ends after the quiz’s minutes. Past the grace: marked (every answer right, with the review) but late, scoring 0 and not passed, and the start is used up. Without a start: late, 0. Within the grace: on time, 100%, passed and the page complete. The tries are stored as 0 late, 0 late and 100. |
| Latest result | Pass (136 ms) |
| Automated in | tests/e2e/46-quiz-marking.test.mjs |

## API-CCK: Automatic checks of a lab’s code: hidden checks, passing them and completing the page (API)

### API-CCK-01 What a hidden check expects never reaches learners or visitors

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-011, FR-DSC-005, FR-INS-006 |
| Level / type | API / Negative |
| Steps | Publish a course with labs through the builder; GET content.js as an enrolled learner, a visitor (one lab is a free preview) and the draft’s author. |
| Expected | Learners get hidden checks without the expected output; visitors only the other checks and how many more there are; the author everything. |
| Latest result | Pass (7996 ms) |
| Automated in | tests/e2e/83-code-checks.test.mjs |

### API-CCK-02 A lab with checks completes only when they all pass

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-011, FR-LRN-003, FR-DSH-001 |
| Level / type | API / Positive |
| Steps | Open the lab; mark it complete; send outputs with one wrong, one with an error, then all right, then wrong again. Open a lab without checks. Look at My learning. |
| Expected | Opening or marking doesn’t complete it; each check’s result is returned; all right completes it and it stays complete. The other lab completes when opened. My learning counts the labs still open. |
| Latest result | Pass (263 ms) |
| Automated in | tests/e2e/83-code-checks.test.mjs |

### API-CCK-03 Outputs that can’t be compared are refused

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-011, NFR-004 |
| Level / type | API / Negative |
| Steps | Send outputs signed out, not enrolled, for a page that is not there or has no checks, too few, malformed and too long. |
| Expected | 401, 403, 404, 400, 409, 400 and 400; nothing is completed. |
| Latest result | Pass (84 ms) |
| Automated in | tests/e2e/83-code-checks.test.mjs |

## API-CPN: Coupons: instructors make them, learners apply one at checkout (API)

### API-CPN-01 An instructor makes coupons only for their own published paid courses; every field is checked and codes are unique

| Field | Value |
| --- | --- |
| Requirements | FR-INS-011 |
| Level / type | API / Positive |
| Steps | As a learner and logged out, open the coupons; as instructor Ann make a 50% coupon with a lower-case code; then try a taken code, another's course, a free course, a draft, a bad code, 95%, both discounts, too much off, a past and a too-late last day and 0 uses; as Bob list and end Ann's coupon. |
| Expected | 403 and 401; the coupon is kept in capitals with its course, discount, last day (ending at midnight India time), limit, state and shareable link; each bad one is refused with the field at fault and nothing kept; Bob sees none of Ann's coupons and can't end them. |
| Latest result | Pass (2238 ms) |
| Automated in | tests/e2e/47-coupons.test.mjs |

### API-CPN-02 A learner applies a coupon and pays the price after it; the sale is split at the instructor-coupon share, and the invoice, receipt, purchases and instructor show it

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-005, FR-INS-011, FR-PAY-007 |
| Level / type | API / Positive |
| Steps | Check a 20% coupon on a ₹1,000 course; start a checkout with it twice and once without; pay the one with it. |
| Expected | It takes ₹200 off: ₹800 to pay. The checkout is reused with the coupon and separate without it; the use counts only once paid. The order keeps ₹1,000, ₹200 and ₹800; the course is an instructor-coupon sale at its share; the invoice line names the coupon; Purchases and the receipt email show it; the instructor sees one use. |
| Latest result | Pass (796 ms) |
| Automated in | tests/e2e/47-coupons.test.mjs |

### API-CPN-03 A coupon that doesn't exist, is expired, ended, used up, for another course, for one's own course, or already used by the learner is refused, with the reason

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-005 |
| Level / type | API / Negative |
| Steps | Check, and start a checkout with, an unknown code, a bad code, and expired, ended, used-up and another course's coupons; as Bob use his own coupon; use one coupon, then try it again; check while logged out. |
| Expected | Each is refused with its own code and message, and no order starts; the second use is refused as already used; 401 when logged out. |
| Latest result | Pass (851 ms) |
| Automated in | tests/e2e/47-coupons.test.mjs |

### API-CPN-04 In the cart a coupon takes off only the course it is for, and the cart is paid at the total with the coupon

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-005, FR-PAY-001 |
| Level / type | API / Positive |
| Steps | Put three courses in the cart; check a ₹150 coupon for one of them; check out with the coupon at the total without it, then at the total with it; pay. |
| Expected | Only that course is ₹150 less (₹1,849 in all); the old total is refused as CART_CHANGED; the new one is paid; that course is an instructor-coupon sale and the others standard; the cart is emptied. |
| Latest result | Pass (821 ms) |
| Automated in | tests/e2e/47-coupons.test.mjs |

### API-CPN-05 The last use of a coupon is held by an open checkout for 30 minutes; ending a coupon stops it at once, but a checkout already started with it can still be paid

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-005, FR-INS-011 |
| Level / type | API / Boundary |
| Steps | Make a coupon with one use; one learner starts a checkout with it and a second checks it; make the first checkout 31 minutes old and check again; end the coupon; check again; pay the first checkout. |
| Expected | The second learner is told it is used up, then may use it once the hold lapses; after ending it is refused as ended; the first payment goes through and counts one use. |
| Latest result | Pass (1292 ms) |
| Automated in | tests/e2e/47-coupons.test.mjs |

### API-CPN-06 Admin › Transactions shows the coupon and its discount, in the list and the CSV

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-005, FR-ADM-006 |
| Level / type | API / Positive |
| Steps | As a finance admin, search the transactions for the order paid with a coupon, then export them. |
| Expected | The order shows the coupon code, ₹200 off and the course at ₹800 with ₹200 off; the CSV has the coupon and the discount columns. |
| Latest result | Pass (570 ms) |
| Automated in | tests/e2e/47-coupons.test.mjs |

## API-SAL: Platform coupons and timed sales: set up by finance, shown in the catalog, paid for by Qademy (API)

### API-SAL-01 Only finance and super admins set up platform coupons and sales; every field is checked, codes are unique across all coupons, and each change is in the audit log

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-007, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | As a learner, moderator and support admin open Admin › Coupons and sales; as finance make a platform coupon and a sale, then try a taken code, a bad discount, a past first day, a last day before the first and an unknown category. |
| Expected | 403 for the three; the coupon and sale are listed with their days, categories and state; each bad one is refused with the field at fault and nothing kept; the audit log has coupon.create and sale.create. |
| Latest result | Pass (3916 ms) |
| Automated in | tests/e2e/48-sales.test.mjs |

### API-SAL-02 A running sale lowers the price in the catalog, the course page and the cart, and the course is bought at it; Qademy pays the discount

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-007, FR-PAY-007, FR-PAY-004 |
| Level / type | API / Positive |
| Steps | Set up a 40% sale for one category and one starting tomorrow for all courses; read the catalog, a course page and a cart with courses in and out of the category; buy them. |
| Expected | Only the category's courses show the sale (name, price, end); the sale starting tomorrow changes nothing; the cart total and the payment are at the sale price; the course on sale keeps the sale and the discount Qademy pays; the instructor gets their standard share of the full price; the invoice line and receipt name the sale; Admin › Transactions shows it. |
| Latest result | Pass (802 ms) |
| Automated in | tests/e2e/48-sales.test.mjs |

### API-SAL-03 During a sale a coupon is used only where it gives a lower price; a coupon that beats the sale nowhere is refused

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-007, FR-PAY-005 |
| Level / type | API / Positive |
| Steps | With a 40% sale on a course, apply its instructor's 20% coupon; then buy that course with a 60% coupon; and a cart of the sale course and another with a coupon for the other one. |
| Expected | The 20% coupon is refused as COUPON_NOT_BETTER; the 60% coupon applies as an instructor-coupon sale without the sale; in the cart, each course gets its own best price and the coupon counts one use. |
| Latest result | Pass (1430 ms) |
| Automated in | tests/e2e/48-sales.test.mjs |

### API-SAL-04 A platform coupon takes its discount off every paid course in the order, and Qademy pays for it

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-007, FR-PAY-005, FR-PAY-007 |
| Level / type | API / Positive |
| Steps | As a learner, check and use a 10% platform coupon on a cart of two courses by different instructors; use it again; check it as the instructor of one course. |
| Expected | Each course is 10% less; both are standard sales with the instructors' shares of the full prices; the coupon counts one use; the second use is refused; the instructor's own course gets no discount from it. |
| Latest result | Pass (1382 ms) |
| Automated in | tests/e2e/48-sales.test.mjs |

### API-SAL-05 Ending a sale or a platform coupon stops it at once; the board counts what each sale sold

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-007, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | End the running sale and the platform coupon; read the course and check the coupon; read the board and the audit log. |
| Expected | The course is back at its full price; the coupon is refused as ended; the sale is listed as Ended early with what it sold; the audit log has sale.end and coupon.end. |
| Latest result | Pass (647 ms) |
| Automated in | tests/e2e/48-sales.test.mjs |

## API-MOD: Reporting reviews, questions and answers, and moderating them: hide, restore, remove or keep (API)

### API-MOD-01 Anyone signed in reports someone else's review, once, with a reason; nothing is hidden until a moderator acts

| Field | Value |
| --- | --- |
| Requirements | FR-COM-006 |
| Level / type | API / Positive |
| Steps | As a guest, the review's author, and three other people (one not enrolled), report a review; report it twice; report one that doesn't exist. |
| Expected | 401 for the guest; REPORT_OWN_POST for the author; short details for “Something else” refused; the three reports kept with their reasons and details; the second report refused as ALREADY_REPORTED; POST_NOT_FOUND; the review stays on the course page. |
| Latest result | Pass (5711 ms) |
| Automated in | tests/e2e/49-moderation.test.mjs |

### API-MOD-02 Learners enrolled in a course and its instructor report its questions and answers, once each, never their own

| Field | Value |
| --- | --- |
| Requirements | FR-COM-006, FR-COM-001 |
| Level / type | API / Positive |
| Steps | Ask a question and answer it; report the answer as someone not enrolled, a moderator, its author, a learner and the instructor; report the question; report again; report an unknown answer. |
| Expected | NOT_ENROLLED for the outsider and the moderator; REPORT_OWN_POST for the author; the learner's and the instructor's reports kept; ALREADY_REPORTED the second time; 404 for the unknown answer. |
| Latest result | Pass (145 ms) |
| Automated in | tests/e2e/49-moderation.test.mjs |

### API-MOD-03 Only content moderators and super admins see Reported content: the posts most reported first, with the reasons and details, never who reported them

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-005 |
| Level / type | API / Positive |
| Steps | As a learner, a support admin and a finance admin open Reported content; as a super admin and a moderator read it. |
| Expected | 403 for the three; the review (3 reports), the answer (2) and the question (1), in that order, each with its author, text, link and reports by reason, and no reporter's name or email. |
| Latest result | Pass (70 ms) |
| Automated in | tests/e2e/49-moderation.test.mjs |

### API-MOD-04 Hiding a post takes it out of sight and out of the rating, and tells its author why; restoring puts it back; keeping it dismisses the reports

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-005, FR-ADM-012, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | Hide the reported review without a reason, then with one and a note; read the course; restore it; keep the reported question; read the audit log. |
| Expected | The reason is required; the review is gone from the course and its rating, listed under Hidden, its reports actioned and it can't be reported again; its author still sees it with the reason and is notified and emailed with the note; restored, it is counted again and the author is told; the kept question stays and its report is dismissed, with nobody told; the audit log has content.hide, content.restore and reports.dismiss. |
| Latest result | Pass (184 ms) |
| Automated in | tests/e2e/49-moderation.test.mjs |

### API-MOD-05 Removing a post deletes it for good (a question with its answers), closes its reports, keeps its text in the audit log and tells its author

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-005, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Remove the reported answer; hide the question, then remove it with its answers; act on posts that don't exist. |
| Expected | The answer is deleted and its reports actioned; the audit log keeps its text and author; its author is emailed the reason; the hidden question is gone from the course, and removing it deletes its answers and closes their reports; 404 for missing posts and unknown kinds. |
| Latest result | Pass (208 ms) |
| Automated in | tests/e2e/49-moderation.test.mjs |

## API-ANN: Course announcements: instructors send them, learners get and read them (API)

### API-ANN-01 Only a course's own instructor sends its announcements, and each is checked

| Field | Value |
| --- | --- |
| Requirements | FR-INS-015 |
| Level / type | API / Negative |
| Steps | As a guest, a learner and another instructor, open Instructor › Announcements and send to the course; as its instructor, list the courses and send a bad one. |
| Expected | 401, 403 and COURSE_NOT_FOUND; the instructor sees the course with its 3 learners and none sent; the bad one is refused on its title and message. |
| Latest result | Pass (4427 ms) |
| Automated in | tests/e2e/50-announcements.test.mjs |

### API-ANN-02 An announcement goes to every learner enrolled, on Qademy and by email with an unsubscribe link, as each chose

| Field | Value |
| --- | --- |
| Requirements | FR-INS-015, FR-COM-003, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Send an announcement to a course with three learners, one of whom turned announcement emails off. |
| Expected | It is listed as sent to 3 learners; each learner has a notification linking to the course page's announcements, nobody else; two get the email, with the message and a one-click unsubscribe; the third gets none. |
| Latest result | Pass (1578 ms) |
| Automated in | tests/e2e/50-announcements.test.mjs |

### API-ANN-03 Learners enrolled in the course, its instructor and course reviewers read its announcements; others can't

| Field | Value |
| --- | --- |
| Requirements | FR-COM-003 |
| Level / type | API / Positive |
| Steps | Read the course's announcements as a learner, the instructor, a moderator, someone not enrolled and a guest; then enrol the outsider and read again. |
| Expected | The three read them; NOT_ENROLLED and 401 for the others; once enrolled, the earlier announcements are there too. |
| Latest result | Pass (72 ms) |
| Automated in | tests/e2e/50-announcements.test.mjs |

### API-ANN-04 At most 3 announcements per course in any 7 days, deleted ones counted; deleting takes one off the course

| Field | Value |
| --- | --- |
| Requirements | FR-INS-015 |
| Level / type | API / Negative |
| Steps | Send two more, then a fourth; delete the first; delete it again, and as another instructor; move the first back 8 days. |
| Expected | The fourth is refused with when the next may go (7 days after the first); the deleted one is gone for learners but still counts; ANNOUNCEMENT_NOT_FOUND and 404; once the first is over a week old, the next may go. |
| Latest result | Pass (112 ms) |
| Automated in | tests/e2e/50-announcements.test.mjs |

## API-INB: In-app notifications: the list, the unread count, reading, deleting and the 90-day clean-up (API)

### API-INB-01 Each person sees only their own notifications, newest first, 20 at a time, with the unread count

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-003, NFR-004 |
| Level / type | API / Positive |
| Steps | As a guest, call each notification route; as a learner, list none; then list 26 (3 read, one linking off the site), the next page, the unread ones and the count; as another learner, list theirs. |
| Expected | 401 for the guest; an empty list; the newest 20 with 23 unread, the outside link given as none; the other 6 with which are read; unread only; 23; only their own. Listing reads nothing. |
| Latest result | Pass (2766 ms) |
| Automated in | tests/e2e/51-notifications.test.mjs |

### API-INB-02 Opening a notification reads it; one can be deleted, or all read at once; never someone else's

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-003 |
| Level / type | API / Positive |
| Steps | Read one twice; read and delete another learner's; delete an unread one, twice; mark all as read. |
| Expected | The count drops by one, and not again; NOTIFICATION_NOT_FOUND and 404 for another's, whose count is unchanged; the count drops and then 404; none unread, the other learner's untouched. |
| Latest result | Pass (55 ms) |
| Automated in | tests/e2e/51-notifications.test.mjs |

### API-INB-03 An announcement shows in the learner's notifications, unless they turned announcements off on Qademy

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-003, FR-COM-003, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | The instructor announces to a course a learner is enrolled in; the learner turns course announcements off on Qademy, and the instructor announces again. |
| Expected | The first is listed for the learner, unread, with the course and title, the message and a link to the course's announcements; the second is not listed. |
| Latest result | Pass (83 ms) |
| Automated in | tests/e2e/51-notifications.test.mjs |

### API-INB-04 The worker's daily clean-up deletes read notifications over 90 days old, and nothing else

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-003 |
| Level / type | API / Positive |
| Steps | Make a read and an unread notification 100 days old, a read one 10 days old and a read one 89 days old; run the clean-up twice. |
| Expected | Only the old read one is deleted; the second run deletes nothing. |
| Latest result | Pass (13 ms) |
| Automated in | tests/e2e/51-notifications.test.mjs |

### API-INB-05 Everyone can delete all their notifications at once, whatever their role

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-003 |
| Level / type | API / Positive |
| Steps | As a learner, instructor, content moderator, support, finance and super admin in turn, delete 23 notifications, read and unread, at once, and again. |
| Expected | All 23 are deleted, those past the first page too, and then none; nobody else’s are touched, and new ones still arrive. |
| Latest result | Pass (169 ms) |
| Automated in | tests/e2e/51-notifications.test.mjs |

## API-RPL: Instructors’ public replies to reviews: writing, changing, deleting, Instructor › Reviews, reporting and moderating them (API)

### API-RPL-01 Only the course's own instructor replies to its reviews, with some text

| Field | Value |
| --- | --- |
| Requirements | FR-INS-014 |
| Level / type | API / Negative |
| Steps | As a guest, a learner and another instructor, reply to a review; as the instructor, reply to another course's review, with blank and over-long text, and delete a reply that isn't there; read the reviews as each. |
| Expected | 401, then NOT_YOUR_COURSE twice; NO_REVIEW, REPLY_INVALID twice and NO_REPLY; only the instructor's view says they can reply, and no review has a reply yet. |
| Latest result | Pass (3898 ms) |
| Automated in | tests/e2e/52-review-replies.test.mjs |

### API-RPL-02 A reply shows under the review for everyone, and the reviewer is told; it can be changed (marked edited) or deleted

| Field | Value |
| --- | --- |
| Requirements | FR-INS-014, FR-NOT-007, FR-NOT-003 |
| Level / type | API / Positive |
| Steps | Reply to a review; read it as a guest and as the reviewer; change it; reply to another review and delete that reply; the reviewer changes their review. |
| Expected | The reply is cleaned and shown with the instructor's name to everyone, without moderation details; the reviewer gets a notification linking to the review and an email with an unsubscribe link; the change is marked edited, with no new notice; the deleted one is gone; the reply stays when the review changes. |
| Latest result | Pass (124 ms) |
| Automated in | tests/e2e/52-review-replies.test.mjs |

### API-RPL-03 Instructor › Reviews lists the reviews of the instructor's own published courses, those without a reply first

| Field | Value |
| --- | --- |
| Requirements | FR-INS-014 |
| Level / type | API / Positive |
| Steps | As a learner, open the list; as the instructor, list all their reviews; as another instructor, list theirs and the first instructor's course; hide a review and list again. |
| Expected | 403 for the learner; the two without a reply first, newest first, then the replied one, with the course's counts; only the other instructor's own review, and none of the course that isn't theirs; the hidden review is left out and can't be replied to. |
| Latest result | Pass (48 ms) |
| Automated in | tests/e2e/52-review-replies.test.mjs |

### API-RPL-04 Anyone signed in can report a reply; moderators hide (the instructor is told why), restore or remove it

| Field | Value |
| --- | --- |
| Requirements | FR-INS-014, FR-COM-006, FR-ADM-005, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Report the reply as a guest, as the instructor and twice as a learner, and as the reviewer; a moderator hides it; the instructor tries to change it; then restore it, report it again and remove it; the instructor writes a new one; download the instructor's data. |
| Expected | 401, REPORT_OWN_POST, ALREADY_REPORTED; it is in Admin › Reported content with which review it answers and 2 reports; hidden, only the instructor sees it, with why, can't change it (REPLY_HIDDEN), and is told; it can't be reported while hidden; the hide is audit-logged; restored it shows again; removed, the review stays without it; the new reply can be reported again; the download lists the instructor's replies. |
| Latest result | Pass (321 ms) |
| Automated in | tests/e2e/52-review-replies.test.mjs |

## API-WSH: The wishlist: adding and removing courses, leaving it on enrolling or buying, and its limit (API)

### API-WSH-01 Signed-in people add published courses to their wishlist, newest first, and take them off

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-006 |
| Level / type | API / Positive |
| Steps | As a guest, read and add; as a learner, add a course that isn't there, a draft and one they're enrolled in; add two courses, one twice; list them; put one in the cart; unpublish and republish it; take one off twice; read another learner's. |
| Expected | 401; COURSE_NOT_FOUND twice and ALREADY_ENROLLED; the slugs newest first, once each; the cards with when added, the Bestseller badge and whether in the cart; an unpublished course is out of sight until it is back; taking off is safe twice; each wishlist is its owner's. |
| Latest result | Pass (5709 ms) |
| Automated in | tests/e2e/53-wishlist-home.test.mjs |

### API-WSH-02 A course leaves the wishlist when the learner enrols in it or buys it

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-006 |
| Level / type | API / Positive |
| Steps | Put a free and a paid course on a wishlist and enrol in the free one; another learner wishlists the paid course and buys it in the test checkout, then adds it again. |
| Expected | The free course is gone and the paid one stays; after buying, the wishlist is empty and adding it again is ALREADY_ENROLLED. |
| Latest result | Pass (131 ms) |
| Automated in | tests/e2e/53-wishlist-home.test.mjs |

### API-WSH-03 A wishlist holds at most 200 courses

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-006 |
| Level / type | API / Negative |
| Steps | Fill a wishlist with 200 courses and add another; take one off and add it again; delete the courses for good. |
| Expected | 409 WISHLIST_FULL, saying 200 courses; then it is added; deleted courses leave the wishlist. |
| Latest result | Pass (215 ms) |
| Automated in | tests/e2e/53-wishlist-home.test.mjs |

## API-HOM: The home page’s rows of real courses and the Bestseller badge (API)

### API-HOM-01 The home page's rows are made from real courses: Trending, Bestsellers, New courses and the skill tabs

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007 |
| Level / type | API / Positive |
| Steps | With courses enrolled in lately and 40 days ago, sold 3 times and with refunds, published yesterday and 200 days ago, and a draft, read the home page's rows. |
| Expected | No draft and at most 10 a row; Trending has the courses enrolled in lately, most first, not the old one; Bestsellers the course sold 3 times, not the one with refunds; New courses those published in 90 days, newest first; the tabs are categories with published courses, at most 6, each with its courses, most learners first. |
| Latest result | Pass (14 ms) |
| Automated in | tests/e2e/53-wishlist-home.test.mjs |

### API-HOM-02 The Bestseller badge shows on catalog cards and course pages, and follows paid sales

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007 |
| Level / type | API / Positive |
| Steps | List the category's courses; open the bestseller and another course; give the other a third paid sale, then delete it. |
| Expected | Only the course with 3 paid sales has the badge, in the list and on its page; the other gets it with its third sale and loses it when the sale is gone. |
| Latest result | Pass (62 ms) |
| Automated in | tests/e2e/53-wishlist-home.test.mjs |

## API-ARC: Archiving courses in My learning and moving them back (API)

### API-ARC-01 Learners archive courses they're enrolled in: they leave My learning's list for Archived, keeping progress and certificate

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-005 |
| Level / type | API / Positive |
| Steps | As a guest, another learner and for a course they aren't in, archive; as the learner, archive a completed course twice and another; list both views; open the course and its certificate. |
| Expected | 401 and NOT_ENROLLED twice; the courses move to Archived, last archived first, with the count; archiving twice keeps the first date; progress and certificate stay; the course still opens and the certificate still checks. |
| Latest result | Pass (2355 ms) |
| Automated in | tests/e2e/54-archive-linkedin.test.mjs |

### API-ARC-02 An archived course comes back with Move back or by enrolling again; unpublished courses can be archived

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-005 |
| Level / type | API / Positive |
| Steps | Move a course back twice; enrol again in an archived one; archive an unpublished course; make it a draft and move it back. |
| Expected | Moved back, and again changes nothing; enrolling again brings it back; an unpublished course archives; a draft is NOT_ENROLLED and isn't counted. |
| Latest result | Pass (77 ms) |
| Automated in | tests/e2e/54-archive-linkedin.test.mjs |

## API-LNK: Sharing a certificate on LinkedIn: the links for its owner only (API)

### API-LNK-01 Only a certificate's owner gets its LinkedIn links

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-003, FR-CRT-002 |
| Level / type | API / Positive |
| Steps | Read a certificate as a guest, as another learner and as its owner (with the code in small letters). |
| Expected | Others get mine false and no links; the owner gets LinkedIn's profile form filled in (the course, Qademy, 2026, month 2, the ID and the page) and the share link for the page. |
| Latest result | Pass (17 ms) |
| Automated in | tests/e2e/54-archive-linkedin.test.mjs |

## API-ACT: Recording the days learners learn (API)

### API-ACT-01 Each day a learner learns in a course is recorded once, in India time, in their data download

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-008, FR-INS-018, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Learners open pages of a course through the player's progress route; one opens a page again; download their data. |
| Expected | One row per learner who learned, for today in India, none for the one who did nothing; opening again adds none; learningDays in the download lists it. |
| Latest result | Pass (8106 ms) |
| Automated in | tests/e2e/55-analytics.test.mjs |

## API-ANL: Learning analytics for instructors: completion, where learners stop, quiz results (API)

### API-ANL-01 Instructors see each course's completion for the learners who enrolled in a period

| Field | Value |
| --- | --- |
| Requirements | FR-INS-018 |
| Level / type | API / Positive |
| Steps | As a guest, a learner and with a bad period, ask for the analytics; as the instructor, for the last 30 days and all time; ask for another instructor's course. |
| Expected | 401, 403 and ANALYTICS_BAD_PERIOD; 5 learners, 1 completed (20%), 4 active, 4 pages and 1 quiz in 30 days, 6 and 2 (33%) all time; another's course is ANALYTICS_UNKNOWN_COURSE. |
| Latest result | Pass (42 ms) |
| Automated in | tests/e2e/55-analytics.test.mjs |

### API-ANL-02 One course's analytics show how far learners got page by page and how they did in each quiz

| Field | Value |
| --- | --- |
| Requirements | FR-INS-018 |
| Level / type | API / Positive |
| Steps | Ask for the course's analytics for the last 30 days and all time. |
| Expected | Each page with its number, module, kind and how many reached it (4, 2, 2, 1 of 5), drops of 20, 40, 0 and 20 marked; the quiz with 2 learners, 3 tries, 50% pass rate, 25% first and 50% best, question 2 hardest; all time has 6 learners. |
| Latest result | Pass (28 ms) |
| Automated in | tests/e2e/55-analytics.test.mjs |

## API-CUR: Local prices: exchange rates, the currency chosen, and orders in rupees (API)

### API-CUR-01 Local prices use the latest rates, and are left out when the rates are over 10 days old

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-003 |
| Level / type | API / Negative |
| Steps | Read the rates and a course page in dollars with rates of today, 5 days ago and 11 days ago. |
| Expected | Rates up to 10 days old are given and used. After that none are, and the page shows the rupee price only. |
| Latest result | Pass (1047 ms) |
| Automated in | tests/e2e/61-local-prices.test.mjs |

### API-CUR-02 A person chooses their currency, or leaves it to follow their country; made-up ones are refused

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-003, FR-ACC-007, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | As a new account from the UAE, read the preferences and session; choose pounds, change the time zone, send bad currencies, and choose automatic; read the data download. |
| Expected | None is chosen at first and their country’s is the dirham. The choice is in the session and the data download, and other changes leave it. Bad ones are refused with nothing changed; signed out is 401. |
| Latest result | Pass (756 ms) |
| Automated in | tests/e2e/61-local-prices.test.mjs |

### API-CUR-03 Pages pick the currency from the choice, then the country; what is charged and recorded stays in rupees

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-003, FR-PAY-001 |
| Level / type | API / Positive |
| Steps | Read a course page as a guest with a country header and with a cookie; signed in with a sign-up country, a cookie and an account choice; buy the course. |
| Expected | A guest’s choice wins over the country; a signed-in person’s account choice wins, then the device’s, then the sign-up country. Unknown currencies and ones without a rate show rupees only. The order and Purchases are in rupees at the course’s price. |
| Latest result | Pass (3746 ms) |
| Automated in | tests/e2e/61-local-prices.test.mjs |

## API-LIM: Rate limits by address, and the log-in lockout shared by every API process (API)

### API-LIM-01 One address can ask for 100 emails in 15 minutes; writing other addresses in the request doesn’t help

| Field | Value |
| --- | --- |
| Requirements | NFR-003, FR-ACC-004 |
| Level / type | API / Security |
| Steps | Send 100 forgotten-password requests from two addresses of one network, then one more; send one with a made-up address in front; try from another network. |
| Expected | The first 100 are answered; then 429 RATE_LIMITED with the wait, also with the made-up address. Other visitors, and this one’s other requests, are not affected. |
| Latest result | Pass (308 ms) |
| Automated in | tests/e2e/62-rate-limits.test.mjs |

### API-LIM-02 Log-ins, changes, reads and files each have a limit; health checks and payment events have none

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Security |
| Steps | With every limit reached for an address, send one request of each kind, a health check and a payment event. |
| Expected | Each kind gets 429, which the site’s pages can read. The health check, the payment event and our own network are not limited. |
| Latest result | Pass (12 ms) |
| Automated in | tests/e2e/62-rate-limits.test.mjs |

### API-LIM-03 Pages count for the visitor who opens them, not for the web server

| Field | Value |
| --- | --- |
| Requirements | NFR-003 |
| Level / type | API / Positive |
| Steps | Open the catalog page from a visitor’s address and read that visitor’s count. |
| Expected | The web server’s requests to the API are counted for the visitor. |
| Latest result | Pass (219 ms) |
| Automated in | tests/e2e/62-rate-limits.test.mjs |

### API-LIM-04 The log-in lockout is shared by every API process and lasts through a restart

| Field | Value |
| --- | --- |
| Requirements | NFR-003, NFR-009 |
| Level / type | API / Security |
| Steps | Fail 5 log-ins for one email, spread over two API processes; try again on both; restart one and try again. |
| Expected | Both refuse the 6th try, and so does the restarted one. The count ends by itself, and no email address is kept in Redis. |
| Latest result | Pass (6998 ms) |
| Automated in | tests/e2e/62-rate-limits.test.mjs |

### API-LIM-05 Many tries at once don’t get past the lockout, and one address can’t try many emails

| Field | Value |
| --- | --- |
| Requirements | NFR-003, FR-ACC-001 |
| Level / type | API / Security |
| Steps | Send 20 wrong passwords for one email at the same time. From one address, reach 100 failures over many emails, then use a right password. |
| Expected | Only 5 of the 20 are checked. The address is refused after 100 failures; right passwords don’t count, and the account’s owner still gets in from elsewhere. |
| Latest result | Pass (1664 ms) |
| Automated in | tests/e2e/62-rate-limits.test.mjs |

### API-LIM-06 Setting a new password ends the lockout

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | API / Positive |
| Steps | Lock an account with 5 wrong passwords, set a new password from the emailed link, and log in. |
| Expected | The log-in works at once, as the lockout message promises. |
| Latest result | Pass (2563 ms) |
| Automated in | tests/e2e/62-rate-limits.test.mjs |

### API-LIM-07 Without Redis the API still answers, and the lockout still works

| Field | Value |
| --- | --- |
| Requirements | NFR-003, NFR-009 |
| Level / type | API / Negative |
| Steps | Start an API that can’t reach Redis; read the catalog’s currencies; fail 6 log-ins. |
| Expected | The read works, the 6th log-in gets 429, and nothing waits for Redis. |
| Latest result | Pass (4066 ms) |
| Automated in | tests/e2e/62-rate-limits.test.mjs |

## API-SIG: Signed video addresses: who gets one, and that they expire (API)

### API-SIG-01 Uploaded videos play only at signed addresses, which expire

| Field | Value |
| --- | --- |
| Requirements | NFR-002, FR-INS-003 |
| Level / type | API / Security |
| Steps | Ask for a video at the address its page keeps; at a signed one, with its playlist and a piece; at an expired one, one for another video and a changed one. |
| Expected | The page’s address is 404 for everyone. The signed one plays through the site, and its pieces are cached no longer than it works. The others get 403 VIDEO_ADDRESS_EXPIRED. |
| Latest result | Pass (4018 ms) |
| Automated in | tests/e2e/63-signed-videos.test.mjs |

### API-SIG-02 Only someone who may open a page gets its video’s address

| Field | Value |
| --- | --- |
| Requirements | NFR-002, FR-DSC-005, FR-LRN-001 |
| Level / type | API / Security |
| Steps | As a guest, a learner who is not enrolled and an enrolled one, ask the player for the video of the free page, of another page, the promo video and one on no page; end the enrolment and ask again. |
| Expected | Guests and learners not enrolled get the free page’s only; the enrolled learner gets both pages’, until the enrolment ends. A guest is never sent the other video’s id. |
| Latest result | Pass (162 ms) |
| Automated in | tests/e2e/63-signed-videos.test.mjs |

### API-SIG-03 A promo video plays for anyone, and a draft’s videos for its author and reviewers

| Field | Value |
| --- | --- |
| Requirements | NFR-002, FR-INS-005, FR-INS-006 |
| Level / type | API / Security |
| Steps | Ask for a published course’s promo video as a visitor; for a draft’s videos as its author, a moderator, learners and a visitor; for someone else’s video written into a draft. |
| Expected | The promo video plays for the visitor. The author and moderator get the draft’s videos; learners and visitors don’t. Someone else’s video is 404. |
| Latest result | Pass (122 ms) |
| Automated in | tests/e2e/63-signed-videos.test.mjs |

## API-STC: Site content: home page banners, featured courses and landing pages (API)

### API-STC-01 Only super admins and content moderators can see or change the site content

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-010 |
| Level / type | API / Security |
| Steps | Call every site content route as a guest, a learner and a finance admin; read it as a moderator and a super admin. |
| Expected | 401 for the guest and 403 for the others on every route, with nothing changed; the moderator and the super admin read it. |
| Latest result | Pass (3534 ms) |
| Automated in | tests/e2e/60-site-content.test.mjs |

### API-STC-02 Home page banners are added, changed, ordered, hidden and deleted, and one always shows

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-010, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Add banners with bad fields and a good one; order them, also leaving one out and naming one twice; change and hide it; add a ninth; hide the last two at the same moment and delete the last; delete a hidden one; read the audit log. |
| Expected | Bad fields and links to other sites are refused. Each change shows on the home page at once. An incomplete order is refused, and a ninth banner. Of two people hiding the last two, one is refused, and the last can’t be deleted. The audit log has each change with the values before. |
| Latest result | Pass (340 ms) |
| Automated in | tests/e2e/60-site-content.test.mjs |

### API-STC-03 Featured courses show on the home page in the order chosen; an unpublished one keeps its place unseen

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-010 |
| Level / type | API / Positive |
| Steps | Feature two courses, one named twice; then a draft, an unknown one and eleven; unpublish a featured one and add another; publish it again; feature none. |
| Expected | The home page has them in order, each once. Drafts, unknown courses and more than ten are refused and the row stays. The unpublished course is left out of the home page, keeps its place and comes back. With none, the row is empty. |
| Latest result | Pass (129 ms) |
| Automated in | tests/e2e/60-site-content.test.mjs |

### API-STC-04 A landing page is previewed by staff, published with its title and description for search engines, and keeps its address

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-010 |
| Level / type | API / Positive |
| Steps | Create pages with a bad address, category and course, and published with nothing to list; a good one, unpublished; open it as a guest, a learner and staff; publish it and read the web page’s HTML; change it with another address; unpublish and delete it; read the audit log. |
| Expected | Bad ones are refused saying why, and an address in use. Unpublished, visitors get 404 and staff a preview. Published, the server’s HTML has the title, description, headings and text (HTML in it shown as typed), the chosen course first and then the category’s, most learners first. The address never changes. Each change is in the audit log. |
| Latest result | Pass (973 ms) |
| Automated in | tests/e2e/60-site-content.test.mjs |

## API-ADB: The admin dashboard: users, active learners, enrolments, reviews, revenue and top courses (API)

### API-ADB-01 Staff see a period's new users, active learners, enrolments, reviews, revenue and top courses

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-008 |
| Level / type | API / Positive |
| Steps | As a guest, a learner and an instructor, ask for the admin dashboard; as a finance admin, for May 2018. |
| Expected | 401 and NOT_STAFF twice; 3 new users, 2 active learners, 3 enrolments, 2 reviews with 7 stars (a hidden one not counted), 1 paid order of ₹1,180 with ₹180 GST and ₹300 to Qademy, day by day; the two courses, most enrolments first, with sales and revenue. |
| Latest result | Pass (35 ms) |
| Automated in | tests/e2e/55-analytics.test.mjs |

### API-ADB-02 Staff without the finance role see the dashboard's counts without the money

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-008 |
| Level / type | API / Positive |
| Steps | As a content moderator, ask for May 2018, for 2018 and with the dates the wrong way round. |
| Expected | The same counts, with no revenue, orders or course sales; the year month by month with May's 3 enrolments; ANALYTICS_BAD_PERIOD. |
| Latest result | Pass (29 ms) |
| Automated in | tests/e2e/55-analytics.test.mjs |

## API-REM: Learning reminders and re-engagement emails to learners away for 7 and 30 days (API)

### API-REM-01 The daily run emails a reminder to learners away 7 days and one last email to those away 30, and no one else

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-004, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Learners of a free course last learned 3, 8, 31 and 200 days ago; one away 8 days finished the course and one away 10 days turned learning reminders off. Start the run signed out, as a learner and as a support admin. Read the emails, their headers, the notifications, the records and the audit log. |
| Expected | 401 and 403; the run counts at least one reminder and one last email. The learner away 8 days gets "Pick up where you left off in …" with the progress, 8 days, Continue learning to the course player, why it was sent, an unsubscribe link and the List-Unsubscribe headers; the one away 31 days gets "Your course is waiting: …", the last one. Nobody else is emailed, nothing is added to their notifications, each email is recorded and the run is audit-logged. |
| Latest result | Pass (8351 ms) |
| Automated in | tests/e2e/56-learning-reminders.test.mjs |

### API-REM-02 Running again sends nothing twice; learning again starts a new spell, and turning reminders back on works at once

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-004, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Start the run again. The learner away 8 days opens a page, and that day is moved 7 days back; the learner who turned reminders off turns them on. Start the run. |
| Expected | The second run sends no email and records nothing. Then the learner who came back gets a second reminder, for the new spell, and the one who turned reminders on gets their first. |
| Latest result | Pass (3169 ms) |
| Automated in | tests/e2e/56-learning-reminders.test.mjs |

### API-REM-03 Learning reminders are an email choice for everyone in Account › Notifications, and the email's link turns them off

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-004, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Read a learner's notification settings; open the unsubscribe link of their reminder and unsubscribe; read the settings again. |
| Expected | Learning reminders is listed, by email only and on; the link names Learning reminders and turns it off, and the settings show it off. |
| Latest result | Pass (24 ms) |
| Automated in | tests/e2e/56-learning-reminders.test.mjs |

## API-GOAL: Weekly learning goals and their reminders (API)

### API-GOAL-01 A learner sets, changes and removes a weekly goal of 1 to 7 days and sees the days learned this week

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-004 |
| Level / type | API / Positive |
| Steps | Signed out, read, set and remove a goal; as a learner, send 0, 8, 2.5, "3" and nothing; set 3, then 5; learn this week and last; remove it twice. |
| Expected | 401 signed out; 400 with "Choose a goal of 1 to 7 days a week."; the goal is saved and changed; only this week's days are listed; removing twice is fine, and other learners' goals are their own. |
| Latest result | Pass (6566 ms) |
| Automated in | tests/e2e/64-learning-goals.test.mjs |

### API-GOAL-02 The daily run reminds a learner of their goal once a week, by email and on Qademy, while it can still be reached

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-004, FR-NOT-004, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Learners with goals who are due, learned today, stopped four weeks ago, are away 8 days, turned the reminders off, or finished their course. Run twice, with one reminder turned on in between; then move the last reminder back a week and run again. |
| Expected | The learner who is due gets one email and one notification, with the course to open; the one away 8 days gets the learning reminder instead; the one who turned them on gets theirs on the chosen channel. Nobody else gets one, the second run repeats none, and a new week brings a new one. |
| Latest result | Pass (3275 ms) |
| Automated in | tests/e2e/64-learning-goals.test.mjs |

### API-GOAL-03 Weekly goal reminders are a choice in Account › Notifications, and the email's link turns the emails off

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-004, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Read the notification settings; use the unsubscribe link of a goal reminder; read them again. |
| Expected | Listed, on for email and on Qademy; the link turns off the email and leaves Qademy on. |
| Latest result | Pass (34 ms) |
| Automated in | tests/e2e/64-learning-goals.test.mjs |

## API-SEC: Security: other people’s things, staff routes, other sites and guessing codes (API)

### API-SEC-01 Nobody reaches another person’s things by their id

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | API / Negative |
| Steps | As a fellow learner, another instructor and a visitor, read and change someone’s notes, notifications, questions, answers, study group, invoice, gift, draft and its preview, versions, analytics, review reply, coupon and announcements. |
| Expected | Refused every time (401 for visitors), nothing private in the answers, and nothing changed; the owners get in. |
| Latest result | Pass (2915 ms) |
| Automated in | tests/e2e/79-security.test.mjs |

### API-SEC-02 Every staff route refuses learners, instructors and visitors

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | API / Negative |
| Steps | Read every route that asks for a staff role from the API’s controllers, and call each as a learner, an instructor and a visitor. |
| Expected | 401 or 403 (400 where the details are checked first), never an answer. |
| Latest result | Pass (245 ms) |
| Automated in | tests/e2e/79-security.test.mjs |

### API-SEC-03 Another site can’t log a visitor in or change anything for them

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | API / Negative |
| Steps | Post a log-in form, a log-out and a cookie choice with another site’s Origin and with Origin: null, to the API and through the site’s address; then from Qademy’s own. |
| Expected | 403 OTHER_SITE and no cookie; the visitor stays signed in; Qademy’s pages and servers without an Origin work. |
| Latest result | Pass (472 ms) |
| Automated in | tests/e2e/79-security.test.mjs |

### API-SEC-04 Guessing many codes at the same moment gets five tries, not more

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | API / Negative |
| Steps | Send 40 wrong sign-up codes at once, then the right one; send 40 wrong two-step codes at once. |
| Expected | Five are compared each time; the right code is then too late; the two-step sign-in ends. |
| Latest result | Pass (665 ms) |
| Automated in | tests/e2e/79-security.test.mjs |

## API-LOD: Many learners at once: progress, badges and indexes (API)

### API-LOD-01 Opening one page many times at once completes it once

| Field | Value |
| --- | --- |
| Requirements | NFR-009, FR-LRN-003, FR-COM-005 |
| Level / type | API / Positive |
| Steps | Open a page 20 times at the same moment, then once more; send a video position. |
| Expected | One record, complete, with its first date; the watched parts are dropped and the position kept; one badge and one notification. |
| Latest result | Pass (1094 ms) |
| Automated in | tests/e2e/81-load.test.mjs |

### API-LOD-02 Eight learners open ten pages each at the same moment

| Field | Value |
| --- | --- |
| Requirements | NFR-009, FR-LRN-003, FR-COM-005 |
| Level / type | API / Positive |
| Steps | Eight learners each open ten pages at once; read their progress, course state and achievements. |
| Expected | Each has exactly their ten pages and the right percentage; the badges given are those Achievements counts. |
| Latest result | Pass (1543 ms) |
| Automated in | tests/e2e/81-load.test.mjs |

### API-LOD-03 What every visit looks up has an index

| Field | Value |
| --- | --- |
| Requirements | NFR-009 |
| Level / type | API / Positive |
| Steps | Read the database’s indexes for the tables that grow with learners. |
| Expected | Each column looked up by a visit leads an index. |
| Latest result | Pass (13 ms) |
| Automated in | tests/e2e/81-load.test.mjs |

## API-SPD: Speed: pages of courses and search (API)

### API-SPD-01 Courses come in pages of 24

| Field | Value |
| --- | --- |
| Requirements | NFR-007, NFR-008, FR-DSC-003 |
| Level / type | API / Positive |
| Steps | Make 50 courses; read their three pages, a filter’s second page, a page past the end, a search with no match, and bad page numbers. |
| Expected | Each course once and in order; the total and the filters’ counts are of all pages; past the end is the last page; a bad number is 400. |
| Latest result | Pass (1456 ms) |
| Automated in | tests/e2e/80-speed.test.mjs |

### API-SPD-02 95% of searches answer in under 300 ms

| Field | Value |
| --- | --- |
| Requirements | NFR-008 |
| Level / type | API / Positive |
| Steps | Search 60 times, with typos, common words and no match, with an enrolment before every ten searches. |
| Expected | The 95th percentile is under 300 ms. |
| Latest result | Pass (793 ms) |
| Automated in | tests/e2e/80-speed.test.mjs |

### API-SPD-03 Search knows of each change at once

| Field | Value |
| --- | --- |
| Requirements | NFR-008, FR-DSC-002 |
| Level / type | API / Positive |
| Steps | Change a course’s title, another’s subtitle, a rating; unpublish the course, publish it again and change it back; search after each. |
| Expected | The next search shows each change, best match first, typos forgiven; an unpublished course is gone until it is back. |
| Latest result | Pass (451 ms) |
| Automated in | tests/e2e/80-speed.test.mjs |

## API-SEO: Sitemap and search-engine data (API)

### API-SEO-01 The sitemap data has only published pages

| Field | Value |
| --- | --- |
| Requirements | NFR-011 |
| Level / type | API / Positive |
| Steps | GET /catalog/sitemap with published and draft courses, an empty category, and published and unpublished landing pages and learning paths. |
| Expected | Published ones only, with when their content changed; a category has the date of its newest course. |
| Latest result | Pass (1062 ms) |
| Automated in | tests/e2e/78-search-engines.test.mjs |

## API-CKC: Cookie consent (API)

### API-CKC-01 No cookie is set by looking around, and the choice is kept for 180 days

| Field | Value |
| --- | --- |
| Requirements | NFR-005 |
| Level / type | API / Positive |
| Steps | Open pages without cookies; accept, refuse, send bad choices and a request another site could send. |
| Expected | No cookie before a choice; the banner is there until one is made and again for an older version; bad requests are refused. |
| Latest result | Pass (2652 ms) |
| Automated in | tests/e2e/77-cookie-consent.test.mjs |

### API-CKC-02 An affiliate link is remembered only with consent

| Field | Value |
| --- | --- |
| Requirements | NFR-005, FR-PAY-011 |
| Level / type | API / Positive |
| Steps | Follow a link before choosing, after refusing and after allowing; accept with a good, made-up, old and suspended link. |
| Expected | No cookie before consent; accepting makes the link count from when it was followed; refusing forgets it. |
| Latest result | Pass (255 ms) |
| Automated in | tests/e2e/77-cookie-consent.test.mjs |

## API-AFF: Affiliate program: joining, links, commission and payouts (API)

### API-AFF-01 Anyone with a confirmed email address joins by accepting the Affiliate Terms; staff can’t

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011 |
| Level / type | API / Positive |
| Steps | Join as a visitor, without the terms, with old terms, unconfirmed, as staff, and three times at once; then with new terms. |
| Expected | Only the right ones join, with one code each; new terms are accepted again and the code stays. |
| Latest result | Pass (5580 ms) |
| Automated in | tests/e2e/76-affiliates.test.mjs |

### API-AFF-02 Following an affiliate link opens the page and remembers the link

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011, NFR-003 |
| Level / type | API / Positive |
| Steps | Open links to the home page, the catalog and a course; try unknown codes, robots, chat previews, pictures and other sites’ addresses. |
| Expected | The visitor lands on the page with a cookie for the window that scripts can’t read; the others count for nobody, and no link leaves the site. |
| Latest result | Pass (93 ms) |
| Automated in | tests/e2e/76-affiliates.test.mjs |

### API-AFF-03 An affiliate earns 10% of courses bought after their link, out of Qademy’s part

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011, FR-PAY-007, FR-ADM-006 |
| Level / type | API / Positive |
| Steps | Follow two affiliates’ links and buy a course, a cart, a gift and team seats. |
| Expected | The last link counts, also for a checkout already open; tax, instructor, commission and Qademy add up to the price; the affiliate never sees the buyer; finance sees the affiliate. |
| Latest result | Pass (1740 ms) |
| Automated in | tests/e2e/76-affiliates.test.mjs |

### API-AFF-04 Own purchases, own courses, instructors’ coupons, late and suspended links earn nothing

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011 |
| Level / type | API / Positive |
| Steps | Buy as the affiliate, a course they teach, with the instructor’s coupon, after 30 days, just before, with a made-up cookie, and with the link suspended before and after the checkout; change the rate before paying. |
| Expected | Only the purchase within 30 days earns; the others are ordinary sales; the rate is the one in force when paid. |
| Latest result | Pass (4336 ms) |
| Automated in | tests/e2e/76-affiliates.test.mjs |

### API-AFF-05 Commission is paid in the monthly run with its own TDS

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011, FR-INS-020, FR-ADM-009 |
| Level / type | API / Positive |
| Steps | An affiliate who doesn’t teach gives payout details and is verified; run May 2018 for them and for an instructor who also has commission. |
| Expected | 2% TDS on commission and 0.1% on course earnings; the emails, balance and statement agree. |
| Latest result | Pass (247 ms) |
| Automated in | tests/e2e/76-affiliates.test.mjs |

### API-AFF-06 Finance and super admins set the rules and suspend links

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Change the rules and suspend as each role, with bad values, twice, and on one’s own; let the links count again. |
| Expected | Others are refused; the affiliate is told why by email and on Qademy, and keeps what they earned; everything is in the audit log. |
| Latest result | Pass (505 ms) |
| Automated in | tests/e2e/76-affiliates.test.mjs |

### API-AFF-07 Affiliate data follows the account

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Clean up old clicks, download the data, delete the account. |
| Expected | Clicks go after 90 days; the download has the code, clicks and commissions without buyers; deletion removes the code and clicks and keeps the sales’ records. |
| Latest result | Pass (321 ms) |
| Automated in | tests/e2e/76-affiliates.test.mjs |

## API-SGR: Study groups: joining, running, writing and moderation (API)

### API-SGR-01 Only people in the course see its study groups, and only members see inside one

| Field | Value |
| --- | --- |
| Requirements | FR-COM-004 |
| Level / type | API / Positive |
| Steps | Try as a visitor, someone not enrolled, a learner, a member, the instructor, a moderator and a finance admin; then take the course away from a member. |
| Expected | Learners see a group’s name and plan; members also see people and messages, with first names and last initials only; the instructor writes, moderators only read; others get nothing. |
| Latest result | Pass (5342 ms) |
| Automated in | tests/e2e/75-study-groups.test.mjs |

### API-SGR-02 A study group never has more people than its size, nor a learner more than three groups

| Field | Value |
| --- | --- |
| Requirements | FR-COM-004 |
| Level / type | API / Positive |
| Steps | Three learners take the last place at once; one learner, in one group already, starts three more at once. |
| Expected | One gets the place and the others are told it is full; the fourth group is refused. |
| Latest result | Pass (112 ms) |
| Automated in | tests/e2e/75-study-groups.test.mjs |

### API-SGR-03 The organiser and the instructor run a study group, and it passes on when they leave

| Field | Value |
| --- | --- |
| Requirements | FR-COM-004 |
| Level / type | API / Positive |
| Steps | Change it, remove someone, leave as organiser, leave as the last one; the instructor starts one and deletes a learner’s. |
| Expected | Others can’t; the person removed can’t join again and is told; the longest-standing member takes over; an empty group is deleted. |
| Latest result | Pass (328 ms) |
| Automated in | tests/e2e/75-study-groups.test.mjs |

### API-SGR-04 Members are told of new messages once until they open the group

| Field | Value |
| --- | --- |
| Requirements | FR-COM-004, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Write several messages to members who are away, looking, or turned notifications off; page through many; write too many at once. |
| Expected | One email and one notification until the group is opened, none for those looking or who turned them off; pages of 30 in order; at most 30 messages an hour. |
| Latest result | Pass (337 ms) |
| Automated in | tests/e2e/75-study-groups.test.mjs |

### API-SGR-05 Study groups and messages can be reported and moderated, and follow the account

| Field | Value |
| --- | --- |
| Requirements | FR-COM-004, FR-COM-006, FR-ADM-005, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Report a message and a group; hide, restore and remove each as a moderator; download the data and delete the account of an organiser. |
| Expected | Hidden ones are out of sight, and the author is told why; the download lists the groups and messages; the group carries on without the deleted account and its messages. |
| Latest result | Pass (853 ms) |
| Automated in | tests/e2e/75-study-groups.test.mjs |

## API-NWS: Newsletters: writing, choosing people, sending and stopping (API)

### API-NWS-01 Only super admins and support admins write newsletters, and every change is logged

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-005, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Try each address signed out, as a learner, moderator and finance admin; save bad ones; add, change and delete a draft. |
| Expected | 401 and 403; bad ones are refused; the audit log has each change. |
| Latest result | Pass (5619 ms) |
| Automated in | tests/e2e/74-newsletters.test.mjs |

### API-NWS-02 An audience counts only people who asked for offers and news and match all of it

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-005, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Count each group, by subject and country, for people who asked for news, one who didn’t and a suspended one; then learn, subscribe and teach. |
| Expected | Only those who asked for news and can use their account count; each group follows what they do. |
| Latest result | Pass (99 ms) |
| Automated in | tests/e2e/74-newsletters.test.mjs |

### API-NWS-03 A newsletter reaches each person once, and unsubscribing works from the email

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-005, FR-NOT-007 |
| Level / type | API / Positive |
| Steps | Send a test; send it by three requests at once; read the emails; unsubscribe with one click; send another; send one to nobody. |
| Expected | The test goes to the sender only; one send is taken; one email each, as plain text with the unsubscribe headers’ link; the person who unsubscribed gets no more; nobody is refused. |
| Latest result | Pass (2140 ms) |
| Automated in | tests/e2e/74-newsletters.test.mjs |

### API-NWS-04 Sending can be stopped, goes on after an interruption, and follows the account

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-005, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Stop one half sent; let one that was cut short go on, first with the email queue down, with someone unsubscribed since; download the data and delete the account. |
| Expected | Those left never get the stopped one; the other waits while the queue is down, then finishes without missing anyone or sending a second copy; the download lists what was sent, and deleting the account removes it. |
| Latest result | Pass (810 ms) |
| Automated in | tests/e2e/74-newsletters.test.mjs |

## API-LPA: Learning paths: managing them and earning the combined certificate (API)

### API-LPA-01 Only admins and content moderators manage learning paths, and every change is logged

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-004, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | Try each address signed out, as a learner, instructor and finance admin; save bad paths; add, preview, change and delete one; unpublish one of its courses. |
| Expected | 401 and 403; bad ones are refused with the reason; an unpublished path is hidden from learners; one that can’t be finished isn’t listed; the audit log has each change, before and after. |
| Latest result | Pass (5784 ms) |
| Automated in | tests/e2e/73-learning-paths.test.mjs |

### API-LPA-02 Completing every course of a path earns one combined certificate, by email

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-004, FR-CRT-002 |
| Level / type | API / Positive |
| Steps | Complete two courses in the other order, the last by three requests at once; read the certificate, its PDF and the emails; then change and delete the path. |
| Expected | One certificate and one email; anyone can check it; it keeps its title and courses after the path changes or goes. |
| Latest result | Pass (325 ms) |
| Automated in | tests/e2e/73-learning-paths.test.mjs |

### API-LPA-03 People who had already completed the courses get the certificate when they next look

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-004 |
| Level / type | API / Positive |
| Steps | Complete both courses; add the path unpublished, then publish it; look three times at once; look as someone with one course completed. |
| Expected | Nothing while it is unpublished; then one certificate, without an email; none for the other person. |
| Latest result | Pass (297 ms) |
| Automated in | tests/e2e/73-learning-paths.test.mjs |

### API-LPA-04 Path certificates are in the data download and deleted with the account

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-004, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Earn one, download the data, then delete the account. |
| Expected | The download lists the path, its courses and code; afterwards the certificate can’t be found. |
| Latest result | Pass (467 ms) |
| Automated in | tests/e2e/73-learning-paths.test.mjs |

## API-ACH: Achievements: points, badges and the weekly leaderboard (API)

### API-ACH-01 Earlier learning earns points and badges the first time a learner looks

| Field | Value |
| --- | --- |
| Requirements | FR-COM-005 |
| Level / type | API / Positive |
| Steps | Learn on five days, complete 24 pages in a day and two on another, pass a quiz with 100% and complete the course, all before; read the achievements twice, removing the quiz try in between. |
| Expected | 275 points, with 20 pages a day counting; a streak of 2 and a longest of 3; four badges and one notification; the badges stay and are not given again. |
| Latest result | Pass (6157 ms) |
| Automated in | tests/e2e/72-achievements.test.mjs |

### API-ACH-02 Learning and accepted answers earn badges at once, once each

| Field | Value |
| --- | --- |
| Requirements | FR-COM-005 |
| Level / type | API / Positive |
| Steps | Signed out, ask for each; on a third day in a row open the same page three times at once, then another; have an answer accepted, then the instructor’s own. |
| Expected | 401 signed out; one notification for the first page and one for the streak; the learner whose answer was accepted gets a badge and 20 points; the instructor gets none. |
| Latest result | Pass (153 ms) |
| Automated in | tests/e2e/72-achievements.test.mjs |

### API-ACH-03 The weekly leaderboard shows only those who joined, to those who joined

| Field | Value |
| --- | --- |
| Requirements | FR-COM-005 |
| Level / type | API / Positive |
| Steps | Look before joining; send bad choices; three learners join, one is then suspended, one never joins; read it, then leave. |
| Expected | Nothing of others before joining; 400 for bad choices; first name and initial with this week’s points only; no suspended account; someone who leaves is gone at once. |
| Latest result | Pass (109 ms) |
| Automated in | tests/e2e/72-achievements.test.mjs |

### API-ACH-04 Badge notifications are a choice, and badges are in the data download and deleted with the account

| Field | Value |
| --- | --- |
| Requirements | FR-COM-005, FR-NOT-007, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Turn the Badges notifications off and earn one; download the data; delete the account. |
| Expected | The badge is earned without a notification; the download lists it and the leaderboard choice; deleting the account removes both. |
| Latest result | Pass (375 ms) |
| Automated in | tests/e2e/72-achievements.test.mjs |

## API-REC: Course recommendations: what is suggested to whom (API)

### API-REC-01 Recommendations leave out what a person has, saved or teaches, and other languages

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-008 |
| Level / type | API / Security |
| Steps | Ask as a guest and as a new learner; add an interest, a course language, a saved course and an archived one; ask as the instructor. |
| Expected | 401 for the guest and none for the new learner. Then published courses of the interest, without drafts, other languages, saved, taken or own courses. |
| Latest result | Pass (4527 ms) |
| Automated in | tests/e2e/71-recommendations.test.mjs |

### API-REC-02 The next course and what other learners take are recommended

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-008 |
| Level / type | API / Positive |
| Steps | Complete the first course of a path; let two and then three other learners take another course too; enrol in the next one. |
| Expected | The next course comes first, named after the one completed. The other course is recommended by its learners only from three. A course taken is no longer recommended. |
| Latest result | Pass (81 ms) |
| Automated in | tests/e2e/71-recommendations.test.mjs |

## API-SUBT: Subtitles: uploading, reading and finding (API)

### API-SUBT-01 Instructors upload subtitles for a lesson video

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008 |
| Level / type | API / Security |
| Steps | Upload as a guest, a learner and the instructor; upload wrong, empty and too large files and other encodings; submit with a file that isn’t there; read them in the preview. |
| Expected | Only whoever may change the draft can upload, and not during a review. Unusable files are refused with the reason. The instructor and the reviewer can read them. |
| Latest result | Pass (2588 ms) |
| Automated in | tests/e2e/69-subtitles.test.mjs |

### API-SUBT-02 Subtitles are read by whoever may open the page; the catalog knows the languages

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008 |
| Level / type | API / Security |
| Steps | Read the subtitles as a guest, a learner who isn’t enrolled and an enrolled one; look at the course page and filter the catalog. |
| Expected | Guests read those of free previews only. The course page counts videos for each language, and the catalog filters by language, whatever the region. |
| Latest result | Pass (166 ms) |
| Automated in | tests/e2e/69-subtitles.test.mjs |

### API-SUBT-03 The promo video’s subtitles are kept, reviewed, published and open to anyone

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008 |
| Level / type | API / Security |
| Steps | Save promo subtitles in the wrong form, on a YouTube video and without their file; upload two, submit and approve; read them as a visitor; ask for the subtitles of a page for enrolled learners at the same address. |
| Expected | Wrong ones are refused with the reason. After the approval anyone can read the promo video’s own subtitles and no others, and the next change starts with them. |
| Latest result | Pass (290 ms) |
| Automated in | tests/e2e/69-subtitles.test.mjs |

## API-TEAM: Seats for teams: buying, inviting, joining and progress (API)

### API-TEAM-01 A company buys seats in several courses in one payment

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-012, FR-PAY-007, FR-ADM-007 |
| Level / type | API / Positive |
| Steps | Set up a company; ask the price with and without a sale; check out with an old price; pay, twice at once; look at the orders, Transactions, the earnings and the receipt. |
| Expected | The seats are there once, after paying, and the buyer isn’t enrolled. A sale counts for each seat. The invoice is the company’s, and the instructor’s sales are the seats. |
| Latest result | Pass (6543 ms) |
| Automated in | tests/e2e/68-team-seats.test.mjs |

### API-TEAM-02 People are invited by email and join once, with any account

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-012 |
| Level / type | API / Security |
| Steps | Invite with wrong addresses and too few seats, and twice at once; open the link logged out; join twice, as someone else and with an old link. |
| Expected | All are invited or nobody, and no seat is given twice. The link gives nothing until they join, works once, and only the newest one works. The manager doesn’t see the address of their account. |
| Latest result | Pass (459 ms) |
| Automated in | tests/e2e/68-team-seats.test.mjs |

### API-TEAM-03 A manager gives and takes back seats and sees the progress

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-012 |
| Level / type | API / Positive |
| Steps | Start and finish a course; give another and take it back, also from people who had it by subscription or own it; download the report. |
| Expected | A started course’s seat can’t be taken back; one not started goes back, and the person has what they had before. Progress in a course of their own isn’t shown. |
| Latest result | Pass (346 ms) |
| Automated in | tests/e2e/68-team-seats.test.mjs |

### API-TEAM-04 Leaving and removing people, and keeping others out

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-012 |
| Level / type | API / Security |
| Steps | Act on a team as another manager and as a member; leave, remove, invite again, and send an invitation six times. |
| Expected | Others get 404. Started courses stay with their learner and use up the seat; the rest go back. An invitation taken back doesn’t work. Five emails for one invitation. |
| Latest result | Pass (457 ms) |
| Automated in | tests/e2e/68-team-seats.test.mjs |

### API-TEAM-05 Deleting the account of an employee or of the manager

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-012, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Download the data and delete an employee’s account, then the manager’s. |
| Expected | The unused seat goes back and no name or address is kept. Invitations sent still work, and the invoice keeps the company’s name. |
| Latest result | Pass (926 ms) |
| Automated in | tests/e2e/68-team-seats.test.mjs |

## API-RGN: Regional prices: regions, prices shown and paid, sales and coupons (API)

### API-RGN-01 Only finance keeps the regions, a country is in one at most, and changes are in the audit log

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-013, FR-ADM-012 |
| Level / type | API / Security |
| Steps | Read and change regions as others and as finance; save two with one country at once; change and remove one. |
| Expected | Others get 401 or 403. Only one of the two is saved. The log has the prices before and after. |
| Latest result | Pass (5237 ms) |
| Automated in | tests/e2e/67-regional-prices.test.mjs |

### API-RGN-02 Learners in a region see its prices everywhere, and others the usual ones

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-013 |
| Level / type | API / Positive |
| Steps | Read a course as learners of several countries and as guests, also seen from another country; read the catalog sorted by price, related courses, the wishlist and the player. |
| Expected | The same regional price everywhere, and in the sorts. The usual price in other countries, for tiers without a lower one, and when seen elsewhere. |
| Latest result | Pass (270 ms) |
| Automated in | tests/e2e/67-regional-prices.test.mjs |

### API-RGN-03 A course is sold at the regional price, which the order, share, invoice and Transactions keep

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-013, FR-PAY-007 |
| Level / type | API / Positive |
| Steps | Buy two courses from the cart, one with a regional price; change the price before paying; check out from another country; remove the region. |
| Expected | A changed price stops the checkout, and from another country the usual price is asked. The order keeps the country and the usual price; the share is of what was paid. What was sold doesn’t change. |
| Latest result | Pass (367 ms) |
| Automated in | tests/e2e/67-regional-prices.test.mjs |

### API-RGN-04 Sales and coupons come off the regional price

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-013, FR-PAY-005, FR-ADM-007 |
| Level / type | API / Boundary |
| Steps | Use a 50% and a ₹600 coupon at both prices, run a 25% sale, and buy a gift. |
| Expected | The amount coupon takes the same part of the regional price. The sale comes off the regional price, and Qademy pays for it. A gift is at its buyer’s price. |
| Latest result | Pass (238 ms) |
| Automated in | tests/e2e/67-regional-prices.test.mjs |

## API-GIFT: Gifts: paying, sending, accepting and sending again (API)

### API-GIFT-01 A paid gift is emailed once to the person it is for, and its buyer is not enrolled

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-010, FR-PAY-004 |
| Level / type | API / Positive |
| Steps | Try a gift signed out, to oneself, of a free course and at an old price; start one next to a purchase of the same course, change who it is for, fail, pay, confirm twice. |
| Expected | The gift and the purchase are separate orders. One email with the message as plain text, one receipt that says it is a gift. The buyer’s wishlist stays, and the instructor earns their share. |
| Latest result | Pass (5317 ms) |
| Automated in | tests/e2e/66-gifts.test.mjs |

### API-GIFT-02 A gift is accepted once, by whoever opens its link, and the course is theirs for good

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-010 |
| Level / type | API / Security |
| Steps | Open the link signed out, a wrong link; accept twice at once with an account that had the course through a subscription, then with another account. |
| Expected | The link shows the course and the giver, no addresses, and only its hash is kept. One person gets the course, with their progress; the other is refused. The buyer is told once. |
| Latest result | Pass (239 ms) |
| Automated in | tests/e2e/66-gifts.test.mjs |

### API-GIFT-03 A gift not accepted yet can be sent again or to a corrected address, five times in all

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-010 |
| Level / type | API / Boundary |
| Steps | Accept with an account that has the course; send to another address as someone else and as the buyer; send five more times at once. |
| Expected | Someone who has the course doesn’t use the gift up. Only its buyer can send it, only the newest link works, and the sixth email is refused. |
| Latest result | Pass (873 ms) |
| Automated in | tests/e2e/66-gifts.test.mjs |

### API-GIFT-04 Deleting the buyer’s account clears who a gift was for; the gift can still be accepted

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-010, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | Buy a gift, download the data, delete the account, then accept the gift. |
| Expected | The download has who it was for. Afterwards address, name and message are gone, the giver is shown as Someone, and the course opens. |
| Latest result | Pass (467 ms) |
| Automated in | tests/e2e/66-gifts.test.mjs |

## API-REN: Automatic renewal of subscriptions: agreeing, charges, failures and stopping (API)

### API-REN-01 A subscription renews by itself for who chose it, until they cancel

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008, FR-PAY-009 |
| Level / type | API / Positive |
| Steps | Subscribe with automatic renewal in the test checkout; change the price; run the reminders twice at once two days before the end, and the hourly check twice after it; cancel, resume and let it end. |
| Expected | One email says when and how much. One charge at the agreed price, with its own invoice, starts where the last period ended. After cancelling nothing is charged, also after resuming. |
| Latest result | Pass (8257 ms) |
| Automated in | tests/e2e/102-auto-renewal.test.mjs |

### API-REN-02 Razorpay’s automatic charges count once, and failed ones are tried again

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008, NFR-006 |
| Level / type | API / Security |
| Steps | With a made-up Razorpay, agree to renewal, confirm with wrong and right signatures; send its messages of a charge, one failed twice, one charged three times at once, one of another amount, an unsigned one and one that gives up. |
| Expected | Only the right signature counts. Each charge makes one order. While a failed charge is tried again the courses stay open and the learner is told once; when Razorpay gives up, renewal is off and they are told. |
| Latest result | Pass (877 ms) |
| Automated in | tests/e2e/102-auto-renewal.test.mjs |

### API-REN-03 Renewal is turned on for a running subscription, and ends with a cancellation or the account

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008, FR-PAY-009, FR-ACC-008 |
| Level / type | API / Negative |
| Steps | Turn renewal on with wrong prices, signatures and someone else’s request, then rightly; cancel while Razorpay can’t be reached and again when it can; suspend one account and delete another. |
| Expected | Nothing is charged before the paid time ends. It never says cancelled while Razorpay could still charge. A suspended or deleted account is charged no more, and none is deleted while the charges can’t be stopped. |
| Latest result | Pass (927 ms) |
| Automated in | tests/e2e/102-auto-renewal.test.mjs |

## API-SUB: Subscriptions: paying, access, cancelling, pay by learning, reminders and instructors opting in (API)

### API-SUB-01 Finance sets the prices and share; instructors opt in course by course

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008, FR-INS-012 |
| Level / type | API / Security |
| Steps | Read and change the settings as learner, instructor, moderator and finance; opt courses in as their instructor and as another; hand a course to another instructor. |
| Expected | Only finance changes the settings, which are checked and audit-logged. Instructors choose for their own published, paid courses only. A course handed over is in neither. |
| Latest result | Pass (7083 ms) |
| Automated in | tests/e2e/65-subscriptions.test.mjs |

### API-SUB-02 Paying for a month opens every course in the subscription, and only those

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008 |
| Level / type | API / Positive |
| Steps | Subscribe through the test checkout: fail, pay, confirm twice; start courses in and out of the subscription; pay for a year ahead, and once more; take subscriptions off sale. |
| Expected | One period, with a receipt by email and in Purchases and Transactions. Courses in the subscription open, others ask for payment. The year starts when the month ends; a third period is refused. Off sale, a paid subscription runs on. |
| Latest result | Pass (380 ms) |
| Automated in | tests/e2e/65-subscriptions.test.mjs |

### API-SUB-03 A cancelled subscription runs until its paid period ends; then its courses close and the progress is kept

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-009, FR-PAY-008 |
| Level / type | API / Positive |
| Steps | Subscribe, start two courses, cancel, resume and cancel; let the period end; buy one course, subscribe again; take a course out of the subscription; download the data. |
| Expected | Open until the end; then pages, notes and announcements are refused. The bought course is theirs with its progress; subscribing again opens the other. A course taken out stays for those who started it. |
| Latest result | Pass (641 ms) |
| Automated in | tests/e2e/65-subscriptions.test.mjs |

### API-SUB-04 Each finished month is split once between courses by learning days, and reaches earnings, statements and payouts

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008, FR-INS-019, FR-INS-020 |
| Level / type | API / Positive |
| Steps | Set up payments and learning days in 2018: 3 days in one course and 1 in another, a month without learning, and an instructor’s own learning; read the board several times at once. |
| Expected | The month is split 3 to 1; the instructor’s own days don’t count; the month without learning hands its pool on. Earnings, statement, dashboard and balance agree, without who learned. |
| Latest result | Pass (159 ms) |
| Automated in | tests/e2e/65-subscriptions.test.mjs |

### API-SUB-05 Learners are reminded once before a subscription ends, and told when it has

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-009, FR-NOT-003 |
| Level / type | API / Positive |
| Steps | Run the reminders twice at once for a subscription ending in 2 days, a cancelled one and an ended one; move the end and run again. |
| Expected | One email and one notice for the first, none for the cancelled one, a notice for the ended one, and a new reminder for the new end. |
| Latest result | Pass (390 ms) |
| Automated in | tests/e2e/65-subscriptions.test.mjs |

### API-SUB-06 Platform-wide sales lower the price only of courses that opted in

| Field | Value |
| --- | --- |
| Requirements | FR-INS-012, FR-ADM-007 |
| Level / type | API / Positive |
| Steps | Run a 25% sale over two courses, one of which opted in; read their prices and start buying both; opt out. |
| Expected | Only the course that opted in has the sale price, in the catalog and at checkout, and only while it is in. |
| Latest result | Pass (146 ms) |
| Automated in | tests/e2e/65-subscriptions.test.mjs |

## API-NTE: Notes and bookmarks on course pages, for learners enrolled in the course (API)

### API-NTE-01 An enrolled learner adds notes and bookmarks on pages of a course, changes and deletes them, and sees only their own

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-009 |
| Level / type | API / Positive |
| Steps | As an enrolled learner, add a note at 0:04 on the second page, a note on the first page without a time and a bookmark at 0:02 on the second page; list them; change the note’s text and label the bookmark; delete the page note. Another enrolled learner lists theirs; check the learner’s data export. |
| Expected | Each comes back with its page, title and time; the list is in the course’s order (first page, then the second by time) with the course’s page order. The change keeps the page and time. The other learner sees none of them. The data export lists them with their course, page, kind and time. |
| Latest result | Pass (3562 ms) |
| Automated in | tests/e2e/58-lecture-notes.test.mjs |

### API-NTE-02 Notes are refused when not enrolled, signed out, on a page not in the course, empty or too long, or on another learner’s note

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-009 |
| Level / type | API / Negative |
| Steps | List and add notes signed out and as a learner not enrolled; add a note on a made-up page, an empty one, one over 2,000 characters and one at a negative time; change and delete another learner’s note. |
| Expected | Signed out 401; not enrolled NOTES_NOT_ENROLLED (403); PAGE_NOT_FOUND (404), NOTE_EMPTY, NOTE_TOO_LONG and NOTE_BAD_TIME (400); another learner’s note is NOTE_NOT_FOUND (404) and stays as it was. |
| Latest result | Pass (127 ms) |
| Automated in | tests/e2e/58-lecture-notes.test.mjs |

## API-CVR: Course versions: the list of a course’s versions and comparing two of them, for its instructor and reviewers (API)

### API-CVR-01 A course’s instructor sees its published versions, newest first, with their change in progress; reviewers see changes submitted for review

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009 |
| Level / type | API / Positive |
| Steps | Publish a course, publish a change to its price, title and pages, and start another change. List the versions as the instructor, a moderator, another instructor, a learner and signed out; submit the change and list them as the moderator. |
| Expected | The instructor sees the change in progress, Version 2 (live, approved by the moderator, at its new price) and Version 1, each with its title, price and pages. The moderator sees Versions 2 and 1 until the change is submitted, then it too. Another instructor and a learner get VERSIONS_COURSE_NOT_FOUND (404), signed out 401. |
| Latest result | Pass (2823 ms) |
| Automated in | tests/e2e/57-course-versions.test.mjs |

### API-CVR-02 Comparing two versions gives what changed between them, the newest and the one before by default; wrong choices are refused

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009 |
| Level / type | API / Positive |
| Steps | Compare Version 1 with Version 2, then ask with no versions chosen, with the same version twice, with an unknown version and with a version of another course. |
| Expected | From Version 1 to Version 2: the title and the price (Free to the tier chosen), a page renamed with its old title, a page whose text changed with the changed lines, and a new lesson. With none chosen: Version 2 to the change in progress. The same version twice is VERSIONS_SAME_VERSION (400); an unknown one and another course’s are VERSIONS_UNKNOWN_VERSION (404). |
| Latest result | Pass (77 ms) |
| Automated in | tests/e2e/57-course-versions.test.mjs |

## API-FLT: Catalog filters and sorts (API)

### API-FLT-01 The catalog filters by price, rating, duration and language, with topic, level and search, and counts each choice with the other filters applied

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-003 |
| Level / type | API / Positive |
| Steps | With two courses rated (4.7 and 3.6), one free and one in Hindi: read the catalog; filter by each duration, free, paid, 4.5 & up, 3.5 & up, Hindi and French; combine Python, beginner and paid; search for pyhton with 4.5 & up; filter 3.5 & up and read the counts. |
| Expected | The counts match the catalog (1 free, 1 at 4.5 & up, 2 at 3.5 & up, English first then Hindi, each duration as the study times give). Each filter keeps exactly its courses (French none). Combined filters all apply; the free count ignores only the price filter. With 3.5 & up, the language counts follow it while the rating counts don't. Each course says its language. |
| Latest result | Pass (496 ms) |
| Automated in | tests/e2e/28-catalog-filters.test.mjs |

### API-FLT-02 The catalog sorts by highest rated, price low to high and high to low, and relevance, keeping filters; wrong values are refused

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-003, FR-DSC-002 |
| Level / type | API / Positive |
| Steps | Sort by rating, price-low and price-high; search "file procesing" sorted by relevance and by default; sort by relevance without a search; C courses sorted by price-high. Send price=cheap, rating=5, rating=4.0, duration=2-4, duration=17, language=English, language=en_US and sort=cheapest. |
| Expected | Highest rated puts the 4.7 then the 3.6 course first, then the rest. Prices come in order, the free course first from low to high. Relevance is the search's best match first, the same as the default, and the catalog order without a search. The C filter is kept. Each wrong value gets 400. |
| Latest result | Pass (65 ms) |
| Automated in | tests/e2e/28-catalog-filters.test.mjs |

## API-SRC: Course search: typo tolerance, descriptions and syllabus (API)

### API-SRC-01 Search forgives typos: "pyhton", "javscript", "file procesing" and "data analytcs" find the right courses, best first

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002 |
| Level / type | API / Positive |
| Steps | Search for pyhton, javscript, file procesing, data analytcs, zzzz, zzzz-no-match and object-oriented; search for C; search for pyhton with the beginner level. |
| Expected | pyhton finds every Python course, a Python course first; javscript only the JavaScript courses; file procesing finds Python File Processing first and data analytcs Python for Data Analytics first; zzzz and zzzz-no-match find nothing, while object-oriented finds courses. C still means the C category, and the level filter still applies. |
| Latest result | Pass (305 ms) |
| Automated in | tests/e2e/27-search.test.mjs |

### API-SRC-02 Search finds courses by words in their description or syllabus, ranks title matches first, keeps other sorts, and follows the catalog at once

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002, FR-DSC-003 |
| Level / type | API / Positive |
| Steps | Search for a word only one course's description uses, and for a page title only one syllabus has. Search for oop; for pyhton sorted by title. Unpublish Python File Processing and search for it; publish it again and search. |
| Expected | Each finds its course (the page title finds it first). oop finds Advanced OOP in Python first; the title sort is kept. The unpublished course is not found, and is found again once published. |
| Latest result | Pass (280 ms) |
| Automated in | tests/e2e/27-search.test.mjs |

### API-SRC-03 Without Meilisearch, search uses the database over the same fields, without typo tolerance

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002 |
| Level / type | API / Positive |
| Steps | Run the database search the API falls back to for a description word in capitals, a syllabus page title, Python, pyhton, and a description word with a word that matches nothing. Build the search document of Python File Processing. |
| Expected | The description word finds only its course and the page title finds its course; Python finds at least the Python courses; pyhton and the two words find nothing. The document has the course's id, its category path, syllabus lines (none repeated), description and instructor. |
| Latest result | Pass (407 ms) |
| Automated in | tests/e2e/27-search.test.mjs |

### API-SRC-04 Searches are plain text: pattern characters, quotes, injection attempts and markup never break or widen the search; over 100 characters is refused

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002 |
| Level / type | API / Security |
| Steps | Search for \, %, _, python\, C\, 50%, python' OR '1'='1, python" OR title = "x, '; DROP TABLE "Course"; --, <script>alert(1)</script>, {"$ne":null}, 🐍 python and ../../etc/passwd. Search for C. Run the database search (used without Meilisearch) for python%, %, _ and \. Search with 100 and 101 characters. |
| Expected | Every search answers 200 with published courses only. %, _ and \ are not wildcards: not the C category, and with Meilisearch every course, as punctuation alone is no search; C still means the C category. The quoted condition finds nothing, OR does not widen the search, and no course is lost. The database search finds nothing for python% and, for %, _ and \, only courses whose text has that character. 100 characters are searched; 101 get 400. |
| Latest result | Pass (259 ms) |
| Automated in | tests/e2e/27-search.test.mjs |

## API-VER: Instructor verification: giving, checking and deciding identity and tax details (API)

### API-VER-01 An instructor gives their PAN details and PAN card; a finance admin sees the full PAN and the card, approves, and the card is deleted

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-009, FR-ADM-012, FR-NOT-001, NFR-005 |
| Level / type | API / Positive |
| Steps | A new instructor POSTs /instructor/verification (name, PAN, GSTIN and a PNG of the card) and reads it back; read the database row and the uploads folder; check the email. The finance admin lists /admin/verifications, opens the instructor's details and the card, then approves. Read the instructor's status, notifications, email, the uploads folder, the card again and the audit log; the instructor sends details again. |
| Expected | Waiting for review, the PAN shown as ABCPE••••F and the GSTIN masked the same way (it contains the PAN); the row holds the PAN only encrypted (no column has it in the clear) and the PAN check MATCH; the card is stored under a random name; an email says the details arrived. The list shows the instructor (one waiting); the details show the full PAN, and opening them is audit-logged; the card comes as image/png, not cached, with nosniff. After approval: Verified, verifiedAt set, the card file gone and its address 404, a notification and email saying they are verified, and audit entries for each step with only the masked PAN. Sending again gets 409. |
| Latest result | Pass (3458 ms) |
| Automated in | tests/e2e/30-instructor-verification.test.mjs |

### API-VER-02 Giving details is refused when signed out, for learners, with bad details or a bad file; only finance and super admins reach the review

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-009 |
| Level / type | API / Negative |
| Steps | POST /instructor/verification signed out and as a learner; as an instructor with nothing, with a bad PAN and GSTIN, with no card, with a GIF and with a 6 MB file. GET /admin/verifications as a visitor, the learner, an instructor, the content moderator and support; as the finance admin and the super admin; open an account that gave no details, and approve and send back the account the finance admin is signed in as. |
| Expected | 401 signed out; 403 for the learner; 400 listing every problem, with nothing saved and no file left behind. The review is 401 for the visitor and 403 for the others; 200 for finance and the super admin. An account with no details is 404; nobody decides on their own details (403). |
| Latest result | Pass (1282 ms) |
| Automated in | tests/e2e/30-instructor-verification.test.mjs |

### API-VER-03 Sending back needs a reason and deletes the card; the instructor corrects and sends again; mismatches need a note, and a PAN not in the register is never approved

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-009, FR-NOT-001 |
| Level / type | API / Positive |
| Steps | An instructor gives a PAN the register doesn't know (digits 0000). The finance admin tries to approve it, sends it back with a 5-character reason, then with a real one. The instructor reads the reason and sends a PAN registered to another name (9999); the finance admin approves without a note, then with one. A second instructor gives the same PAN; the list and details flag it. Approve the first instructor's again. |
| Expected | Approving the unknown PAN is 400; the short reason is 400; the real one sends it back: the card is deleted, the instructor sees the reason, and gets a notification and an email with it. Sent again, the status is waiting with a new card. Approving the mismatch is 400 without a note and verifies with one, keeping the note. The shared PAN is marked on both lists and names the other account. Deciding a second time is 409. |
| Latest result | Pass (1446 ms) |
| Automated in | tests/e2e/30-instructor-verification.test.mjs |

### API-VER-04 The PAN stays private: masked in the data download, Admin › Users and the audit log; deleting the account deletes the details and the card

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-009, FR-ACC-008, FR-ADM-001, NFR-005 |
| Level / type | API / Security |
| Steps | An instructor gives details and downloads their data; support opens their account in Admin › Users; read every audit entry about them. The instructor deletes their account while the card waits for review; read the database and the uploads folder. |
| Expected | The data download has the name, the masked PAN, the GSTIN and the status, never the full PAN; support sees the status and the masked PAN; no audit entry contains the full PAN. After the account is deleted, its verification row and the waiting card are gone. |
| Latest result | Pass (915 ms) |
| Automated in | tests/e2e/30-instructor-verification.test.mjs |

## API-PREF: Preferences: time zone and course languages (API)

### API-PREF-01 A person sets their time zone and course languages; the session and the data download carry them

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-007, FR-ACC-008 |
| Level / type | API / Positive |
| Steps | A new account reads GET /account/preferences, then PUTs Europe/London with Hindi, English and Hindi again; reads the database and /auth/me; PUTs only Asia/Calcutta, then only an empty language list; sets New York and Tamil and downloads its data. |
| Expected | New accounts have India time and every language. The saved values are Europe/London and Hindi, English (repeat dropped, order kept), in the database and the session. Changing one leaves the other; Asia/Calcutta is saved as Asia/Kolkata; an empty list means every language. The data download has America/New_York and Tamil. |
| Latest result | Pass (1136 ms) |
| Automated in | tests/e2e/31-preferences.test.mjs |

### API-PREF-02 Preferences are refused signed out and with made-up time zones or language lists, listing every problem; nothing changes

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-007 |
| Level / type | API / Negative |
| Steps | Signed out, GET and PUT /account/preferences. Signed in with Paris and French, PUT time zones IST, GMT, +05:30, Mars/Base, empty and one with SQL in it; language lists with names, wrong case and 11 languages; a string and a number instead of a list and a zone; a bad zone and a bad list together. Read the preferences again. |
| Expected | 401 signed out. Each bad value gets 400 saying to choose from the list; the two bad values together list two problems. The preferences are still Paris and French. |
| Latest result | Pass (649 ms) |
| Automated in | tests/e2e/31-preferences.test.mjs |

### API-PREF-03 The catalog and search start with the person's course languages; a language chosen in the filter wins, and the counts still show every language

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-007, FR-DSC-002, FR-DSC-003 |
| Level / type | API / Positive |
| Steps | With one course marked Hindi, GET /catalog/courses with languages=hi, en, hi,en and ta; read the language counts; add language=en; search c++ and python with languages=hi; send badly formed lists. |
| Expected | hi gives only the Hindi course, en all the others, hi,en every course, ta none. The language counts still show English and Hindi. language=en wins over languages=hi. The c++ search finds the Hindi course; python finds none in Hindi. Badly formed lists get 400. |
| Latest result | Pass (58 ms) |
| Automated in | tests/e2e/31-preferences.test.mjs |

### API-PREF-04 The purchase email and Purchases show the date in the buyer's time zone; the tax invoice stays in India time

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-007, FR-NOT-001, FR-DSH-003 |
| Level / type | API / Positive |
| Steps | A new account picks Kiritimati or Pago Pago, whichever is on another day than India now, and buys a course in the test checkout. Read the receipt email and the Purchases page. |
| Expected | The email gives the payment date in the buyer's time zone and not India's date; Purchases shows the same day; the invoice is issued as before. |
| Latest result | Pass (928 ms) |
| Automated in | tests/e2e/31-preferences.test.mjs |

## API-TWO: Two-step sign-in: emailed codes, backup codes, staff and support (API)

### API-TWO-01 A person turns on two-step sign-in with an emailed code and gets 10 backup codes once; after that, the password alone gives no session and the emailed code does

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-006 |
| Level / type | API / Positive |
| Steps | A new account signed in on two devices reads its settings, asks for a code to turn it on, sends a wrong code and then the right one, and the right one again. Read the database, both sessions and the email. Log in with the password, read the pending sign-in, the sign-in email and the cookie, send the code with spaces, then again. Download the data. |
| Expected | It starts off, with the address masked. The wrong code is refused with 4 tries left; the right one turns it on and returns 10 different codes like k7q2m-x9pab, stored only as hashes; the code works once. The other device is signed out, this one is not, and an email says it is on. The password step answers with the masked email and a 10-minute code, sets an httpOnly, SameSite=Lax cookie and no session; the email gives the code in its subject and warns that someone may know the password. The code starts the session and clears the cookie, and works once. The data download says it is on with 10 backup codes left, and holds no codes or hashes. |
| Latest result | Pass (2382 ms) |
| Automated in | tests/e2e/32-two-step.test.mjs |

### API-TWO-02 Sign-in codes: wrong, expired, resent, replaced and five wrong tries are refused, and a suspended account stops at the code

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-006 |
| Level / type | API / Negative |
| Steps | With two-step sign-in on: read and finish without a sign-in and with a forged cookie; send a 5-digit code and none; resend at once and after a minute, then use the first code; send five wrong codes and then the right one; start two sign-ins and use the first; let a code expire; read the stored codes; suspend the account during a sign-in. |
| Expected | Without a genuine sign-in it has expired (401); badly formed codes get 400. Resending within a minute gets 429 with the seconds to wait; after it, a new code is sent and only it works. Five wrong codes end the sign-in (429, log in again), so even the right code no longer works. A newer sign-in ends the older; one sign-in's code doesn't finish another; an expired code is refused. Codes are kept as HMACs. A suspended account's sign-in is refused at the code. |
| Latest result | Pass (3635 ms) |
| Automated in | tests/e2e/32-two-step.test.mjs |

### API-TWO-03 Backup codes log in once each, new ones replace the old, and turning two-step sign-in off needs an emailed code

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-006 |
| Level / type | API / Positive |
| Steps | Log in with a backup code typed in capitals with a space; read the email; use it again, a made-up one and another account's; make new backup codes with an emailed code; use an old and a new one; turn it off without and with a code; log in; ask for codes for SIGN_IN and to turn it off again; read settings signed out. |
| Expected | The backup code logs in once; an email says 9 are left, as do the settings. Used, made-up and other accounts' codes are refused. New codes come with an email, and the old ones stop working. Turning off without a code sent for it is refused; with one it is off, an email says so, backup codes are deleted and the password alone logs in. SIGN_IN is not a purpose here (400); turning off again is refused as not on; signed out gets 401. |
| Latest result | Pass (5443 ms) |
| Automated in | tests/e2e/32-two-step.test.mjs |

### API-TWO-04 Staff must use two-step sign-in: they can't turn it off, and without it every admin screen is refused until they turn it on

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-006, FR-ADM-001 |
| Level / type | API / Negative |
| Steps | Log in as the seeded moderator, read its settings and ask for a code to turn it off. Make a new account a super admin without two-step sign-in; read /auth/me, Users, the audit log, Verifications and the review queue, and its settings; turn it on and read them again. Read /auth/me as a learner. |
| Expected | The moderator's password alone gives no session; the code does. Their settings say it is required, and turning off is refused (403 TWO_STEP_CANT_TURN_OFF). The new staff member must turn it on: each admin screen gives 403 TWO_STEP_REQUIRED while their settings stay open; once on, the admin screens open. Learners are not asked to. |
| Latest result | Pass (2456 ms) |
| Automated in | tests/e2e/32-two-step.test.mjs |

### API-TWO-05 Support turns off two-step sign-in for someone locked out, with a reason kept in the audit log and emailed; staff only by a super admin

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-006, FR-ADM-001, FR-ADM-012 |
| Level / type | API / Positive |
| Steps | As support, open a learner with two-step sign-in on while a sign-in waits for its code; turn it off with a short reason and then a proper one; read the history, the audit log, the email, the backup codes and the waiting sign-in; log in; turn it off again. Make another account a finance admin with it on: support and then a super admin turn it off; that person logs in. Support tries their own account; signed out and a learner try. |
| Expected | The view shows it on and offers the action. A reason under 10 characters is refused. Then it is off: the history and audit log say Two-step sign-in turned off by support with the reason, the person is emailed the reason, backup codes are gone, the waiting sign-in has expired and the password alone logs in; again gets 409. Support is refused for staff (USER_STAFF); a super admin may, and the staff member must then turn it on again. Their own account is refused (USER_SELF); signed out 401, a learner 403. |
| Latest result | Pass (4684 ms) |
| Automated in | tests/e2e/32-two-step.test.mjs |

### API-TWO-06 Signing in with Google when two-step sign-in is on goes to the code page, and the code finishes it where the person was going

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-006, FR-ACC-002 |
| Level / type | API / Positive |
| Steps | For an account with two-step sign-in on, sign in with Google (the local test provider) on the way to Courses; read where the callback sends the browser and its cookies; send the emailed code. |
| Expected | The callback sends the browser to /login/two-step?next=/courses with the two-step cookie and no session. The code starts the session and says to go to /courses. |
| Latest result | Pass (1364 ms) |
| Automated in | tests/e2e/32-two-step.test.mjs |

## E2E: End-to-end journeys across features and roles (browser)

### E2E-01 A course from instructor to learner: built, submitted, approved, found, bought, completed, certified and receipted

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-005, FR-INS-006, FR-INS-010, FR-ADM-004, FR-ADM-011, FR-DSC-001, FR-DSC-002, FR-DSC-004, FR-PAY-001, FR-PAY-002, FR-PAY-004, FR-LRN-006, FR-DSH-001, FR-DSH-003, FR-CRT-001, FR-CRT-002, FR-NOT-001 |
| Level / type | Browser / Positive |
| Steps | In Chrome, all through the site: the instructor logs in, starts a course, fills in its details (₹49, one outcome), writes the lesson and submits it; the moderator logs in, opens it from Course review, files it in a subcategory and approves it; a learner logs in, finds it with the header search, opens its page, buys it with UPI (Google Pay) in the test checkout, reads the lesson, opens My learning and the certificate, and downloads the receipt from Purchases. |
| Expected | The builder says it is ready and then submitted; approval publishes it in the chosen subcategory at ₹49; search finds it and its page shows the subtitle and outcome; paying opens the lesson in the player; the course completes and a certificate is issued, linked from My learning, shown on its public page and emailed; the receipt email has the PDF; Purchases shows the order paid by UPI (Google Pay) and its PDF names the course, ₹49.00, the payment details and the watermark. |
| Latest result | Pass (24335 ms) |
| Automated in | tests/e2e/17-end-to-end.test.mjs |
| Addresses visited | `/login` → `/my-learning` → `/instructor` → `/instructor/courses/cmy5plcr504fkr4qa3cnbmomm` → `/login` → `/login/two-step` → `/my-learning` → `/admin/review` → `/admin/review/cmy5plcr504fkr4qa3cnbmomm` → `/login` → `/my-learning` → `/` → `/courses?q=TB+E2E+Testing+Basics` → `/courses/tb-e2e-testing-basics-syq37r` → `/learn/tb-e2e-testing-basics-syq37r` → `/learn/tb-e2e-testing-basics-syq37r?page=kn60c4kob0ec` → `/my-learning` → `/certificates/CZMX-QWSN-Z5SD` → `/purchases` |
| Evidence | 11 steps, each with a screenshot: [Test_Report.md](Test_Report.md#e2e-01-a-course-from-instructor-to-learner-built-submitted-approved-found-bought-completed-certified-and-receipted) |

### E2E-02 A learner's account from sign-up to deletion: profile, purchase, receipt and their data on the way

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-003, FR-ACC-005, FR-ACC-008, FR-PAY-001, FR-PAY-002, FR-DSH-003, FR-NOT-001, NFR-005 |
| Level / type | Browser / Positive |
| Steps | In Chrome: sign up with the emailed code; add a headline and bio on Account; buy Python Essentials 1 by card; download the receipt from Purchases; download my data; delete the account with the password; try to log in again. |
| Expected | Signed in and welcomed on My learning and by email; the profile is saved; the course opens in the player; the receipt PDF shows ₹750.00; the data file has the profile and the purchase and no secrets; the account is deleted, signed out and emailed; logging in again is refused, and the order is kept with the buyer shown as Deleted user. |
| Latest result | Pass (16410 ms) |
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
| Latest result | Pass (18382 ms) |
| Automated in | tests/e2e/17-end-to-end.test.mjs |
| Addresses visited | `/login` → `/login/two-step` → `/my-learning` → `/admin/courses` → `/courses?q=TB%20E2E%20Testing%20Basics` → `/courses/tb-e2e-testing-basics-syq37r` → `/login` → `/my-learning` → `/learn/tb-e2e-testing-basics-syq37r` → `/learn/tb-e2e-testing-basics-syq37r?page=kn60c4kob0ec` → `/login` → `/my-learning` → `/instructor` → `/instructor/courses/cmy5pm7el04gbr4qake1g6jxb` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#e2e-03-unpublishing-the-course-it-leaves-the-catalog-the-learner-keeps-it-and-the-instructor-gets-it-back-with-the-reason) |

## WEB: Web pages (server-rendered)

### WEB-01 The home page is rendered on the server with its main sections

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007, NFR-011 |
| Level / type | Web / Positive |
| Steps | GET / and read the HTML. |
| Expected | 200; the hero heading, "Trending courses" and "Popular skills" sections are in the HTML. |
| Latest result | Pass (1190 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-02 The header offers Log in and Sign up to visitors, and an account menu once signed in

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Web / Positive |
| Steps | GET / without a cookie, then with a session cookie. |
| Expected | Visitors see links to /login and /signup; a signed-in person sees their initials and name, and no Log in link. |
| Latest result | Pass (451 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-03 The sign-up, log-in and forgot-password pages render their forms

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004, NFR-011 |
| Level / type | Web / Positive |
| Steps | GET /signup, /login and /forgot-password. |
| Expected | 200 each, with the page heading and an email field. |
| Latest result | Pass (533 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-04 The reset page does not leak the link to other sites

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-004, NFR-003 |
| Level / type | Web / Security |
| Steps | GET /reset-password?token=… and read the head. |
| Expected | 200 with <meta name="referrer" content="no-referrer">. |
| Latest result | Pass (165 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-05 My learning sends visitors to log in first

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001 |
| Level / type | Web / Negative |
| Steps | GET /my-learning without a cookie. |
| Expected | 307 to /login?next=/my-learning. |
| Latest result | Pass (187 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-06 My learning greets a signed-in learner

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001 |
| Level / type | Web / Positive |
| Steps | GET /my-learning with a session cookie for a new account; enrol it in a free course; GET /my-learning again. |
| Expected | 200 with "Welcome, <first name>" (not "Welcome back") before enrolling, and "Welcome back, <first name>" after. |
| Latest result | Pass (443 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-07 Signed-in people skip the log-in and sign-up pages

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001 |
| Level / type | Web / Positive |
| Steps | GET /login and /signup with a session cookie. |
| Expected | Each redirects to /my-learning. |
| Latest result | Pass (291 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-08 Pages declare their language and title, and form fields have labels

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Web / Positive |
| Steps | GET /, /login, /signup and /forgot-password; check <html lang>, <title>, and that each visible input has a name for screen readers (a <label for>, a wrapping <label>, aria-label or aria-labelledby). |
| Expected | lang="en", a non-empty title, and a name for every visible input. |
| Latest result | Pass (615 ms) |
| Automated in | tests/e2e/4-web-pages.test.mjs |

### WEB-09 The catalog page lists every published course and its subcategory filter narrows the list

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001 |
| Level / type | Web / Positive |
| Steps | GET /courses and /courses?category=programming-languages&sub=c. |
| Expected | /courses links to every published course and shows the course count; the C page is titled "C courses" and links only to C courses. |
| Latest result | Pass (409 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### WEB-10 A course page shows the FR-DSC-004 content and no made-up ratings

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | Web / Positive |
| Steps | GET /courses/<slug> for a course with no ratings. |
| Expected | The title (also in <title>), subtitle, What you’ll learn, every module in Course content, Requirements, Instructor, the price, "Last updated", and "No ratings yet" instead of stars. |
| Latest result | Pass (245 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### WEB-11 An unknown course address shows the not-found page

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | Web / Negative |
| Steps | GET /courses/no-such-course. |
| Expected | 404. |
| Latest result | Pass (130 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### WEB-12 A search from the header shows its results, or a clear empty state

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002 |
| Level / type | Web / Positive |
| Steps | GET /courses?q=testing and /courses?q=zzzz-no-match. |
| Expected | The first is headed with the search and links to both Python for Testing courses; the second says no courses match and links back to all courses. |
| Latest result | Pass (357 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### WEB-23 A skill link in the footer shows that topic's courses, or "Coming soon" when there are none yet

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-009, FR-DSC-002 |
| Level / type | Web / Positive |
| Steps | Read the home page's "Explore top skills and certifications" links; open /courses?topic=Cloud engineer and /courses?topic=Python; ask the catalog for the topics Java, JavaScript and Data analytics, and for a 101-character topic. |
| Expected | The links ask for their topic; Cloud engineer shows "Coming soon" with a link to all courses and no course; Python lists every Python course; Java finds no JavaScript course; JavaScript finds courses; Data analytics finds only titles with those words; the long topic is refused (400). |
| Latest result | Pass (583 ms) |
| Automated in | tests/e2e/5-catalog.test.mjs |

### WEB-24 A course published into a new category appears in the Explore menu straight away

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-001, FR-ADM-002 |
| Level / type | Web / Positive |
| Steps | Publish a course into a new category and subcategory (API-INS-23); open the home page, then the new category's course list. |
| Expected | The Explore menu lists the new category, linking to /courses?category=tb-qa-topic, without a rebuild; its course list offers the new subcategory and lists the course. |
| Latest result | Pass (437 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |

### WEB-13 A course page offers the right action to guests, and links its preview pages

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005 |
| Level / type | Web / Positive |
| Steps | GET a free and a paid course page without a session. |
| Expected | Free: "Log in to enrol for free" with ?next back to the course; paid: "Log in to buy for ₹…" with ?next back to the course; both: "Preview the course" and Preview links to /learn/<slug>?page=<id> for the 5 preview pages. |
| Latest result | Pass (524 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### WEB-14 An enrolled learner sees Continue on the course page and the course in My learning

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-001, FR-DSH-002 |
| Level / type | Web / Positive |
| Steps | Enrol a test account, open a page, then GET the course page and /my-learning with its session. |
| Expected | The course page shows the progress and "Continue learning"; My learning lists the course with its progress and a Continue link to /learn/<slug>?page=<last page>. |
| Latest result | Pass (559 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### WEB-15 The learn page frames the course player and opens the page asked for

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-006 |
| Level / type | Web / Positive |
| Steps | GET /learn/<slug>, /learn/<slug>?page=<id>, /learn/<slug>?page=<bad id> and /learn/no-such-course. |
| Expected | A frame with src /learn-player/<slug>/index.html (with #<id> when a valid page is asked for, none for a bad one) under a bar with the course title; 404 for the unknown course. |
| Latest result | Pass (578 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### WEB-16 Log-in and sign-up keep a same-site ?next= and ignore other sites

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-ACC-004 |
| Level / type | Web / Security |
| Steps | GET /login?next=/courses/c-essentials-1, /signup?next=/courses/c-essentials-1 and /login?next=//evil.example. |
| Expected | The link to the other page carries the same next; a next that leads to another site is dropped. |
| Latest result | Pass (451 ms) |
| Automated in | tests/e2e/6-learning.test.mjs |

### WEB-17 A paid course page offers Buy and Add to cart to learners, and to guests after logging in

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | Web / Positive |
| Steps | GET a paid course page without a session and as a signed-in learner. |
| Expected | Guest: "Log in to buy for ₹750" linking to log-in with ?next back to the course; learner: an enabled "Buy for ₹750" button and Add to cart; both say how payment works. |
| Latest result | Pass (1030 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### WEB-18 Purchases lists a bought course with its receipt number, and needs a session

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001 |
| Level / type | Web / Positive |
| Steps | GET /purchases as the learner who bought a course, and without a session. |
| Expected | The course, ₹750, how it was paid (UPI (PhonePe)), its receipt number and Paid; without a session, a redirect to /login?next=/purchases. |
| Latest result | Pass (347 ms) |
| Automated in | tests/e2e/7-payments.test.mjs |

### WEB-19 The instructor dashboard lists an instructor's courses and explains teaching to other learners

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006, FR-ADM-011, FR-INS-001 |
| Level / type | Web / Positive |
| Steps | Open /instructor as the instructor and as a learner. |
| Expected | The instructor sees "My courses" with the test course, its status and its category; the learner sees "Teach on Qademy" and a "Become an instructor" panel that links to Apply to teach. |
| Latest result | Pass (523 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### WEB-20 The course builder opens only for the course's author

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-006 |
| Level / type | Web / Security |
| Steps | Open /instructor/courses/<draft> as the author, a learner, a guest, and for an unknown id. |
| Expected | The author gets the builder (200) with the course title; a learner is sent to /instructor; a guest to log in and back; an unknown id is not found (404). |
| Latest result | Pass (657 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### WEB-21 The review queue is only for reviewers, and shows the courses waiting and decided

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-ADM-011 |
| Level / type | Web / Security |
| Steps | Open /admin/review as the moderator and the instructor; open /admin/review/<draft> for an unsubmitted draft. |
| Expected | The moderator sees "Course review" with the decided test course; the instructor is sent to /admin; an unsubmitted draft is not found (404). |
| Latest result | Pass (1070 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### WEB-22 Courses and instructors is only for reviewers; an assigned course shows in My courses

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-011 |
| Level / type | Web / Security |
| Steps | Open /admin/courses as the moderator, the instructor and a guest; open /instructor as the instructor after the course was assigned. |
| Expected | The moderator sees "Courses and instructors" with the test course; the instructor is sent to /admin and a guest to the login page; My courses shows its groups in order (Building under progress, Awaiting moderator’s response, Moderator waiting for my response, Published), with the course under Published with Edit course. |
| Latest result | Pass (593 ms) |
| Automated in | tests/e2e/9-course-builder.test.mjs |

### WEB-25 An unpublished course opens only for learners enrolled in it, and waits for its instructor in the course builder

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-INS-006, FR-DSH-001, FR-ADM-013, FR-INS-022 |
| Level / type | Web / Security |
| Steps | Open /learn/<course> as the enrolled learner, another learner and a guest; open its course page; open My learning as the learner, /admin/courses as the moderator, and /instructor and the sent-back course in the builder as the instructor. |
| Expected | The enrolled learner gets the player with the course title; others and guests get 404, as does the course page; My learning lists it as no longer in the catalog; Admin › Courses shows it as Unpublished with Publish again; My courses shows it waiting for the instructor, marked unpublished, with the reason; the builder says a reviewer unpublished it and sent it back. |
| Latest result | Pass (1303 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### WEB-26 Every instructor and moderator screen has a Refresh button

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006, FR-ADM-003, FR-ADM-014 |
| Level / type | Web / Positive |
| Steps | Open Admin, Admin › Courses, the review page and a review screen as the moderator; My courses, the course builder and its preview as the instructor; the home page and My learning as a learner. |
| Expected | Each instructor and moderator screen has a Refresh button (which reloads the screen with the latest, saving the builder first); the learner's pages have none. |
| Latest result | Pass (2057 ms) |
| Automated in | tests/e2e/11-course-status.test.mjs |

### WEB-27 A certificate has a public page with a PDF download, linked from My learning

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-002, FR-CRT-001, FR-DSH-001 |
| Level / type | Web / Positive |
| Steps | Open /certificates/<code> as a guest and download the PDF from the site; open an unknown and a malformed code; open My learning as the learner. |
| Expected | The page says the certificate is valid, with the learner, course and code, and a Download PDF link that serves the PDF; unknown codes are 404; My learning links to the certificate. |
| Latest result | Pass (794 ms) |
| Automated in | tests/e2e/12-certificates.test.mjs |

### WEB-30 Pages carry security headers

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | Web / Negative |
| Steps | GET the home page, catalog, log-in, account, a missing page and the course player; and the API. |
| Expected | nosniff, same-origin framing, Referrer-Policy and a content policy allowing scripts only from the site and Razorpay; no X-Powered-By. |
| Latest result | Pass (816 ms) |
| Automated in | tests/e2e/79-security.test.mjs |

### WEB-28 The sitemap and robots.txt are served, and every kind of page in the sitemap opens

| Field | Value |
| --- | --- |
| Requirements | NFR-011 |
| Level / type | Web / Positive |
| Steps | GET /sitemap.xml and /robots.txt; open the home page, catalog, a category, a subcategory, a landing page, a learning path and courses from the sitemap. |
| Expected | XML and plain text; no address twice; each page answers 200, may be indexed and names the same address as its own. |
| Latest result | Pass (1891 ms) |
| Automated in | tests/e2e/78-search-engines.test.mjs |

### WEB-29 Course and category pages are made on the server with structured data

| Field | Value |
| --- | --- |
| Requirements | NFR-011, FR-DSC-001, FR-DSC-004 |
| Level / type | Web / Positive |
| Steps | Read the HTML of a course with a coupon in its address, a filtered category, the home page, a landing page and a learning path, searches, an empty category, a draft and unpublished pages. |
| Expected | A description, one address without coupon or filters, a share card, and schema.org Course, BreadcrumbList and ItemList data; searches and empty categories are noindex; drafts and unpublished pages are 404. |
| Latest result | Pass (2493 ms) |
| Automated in | tests/e2e/78-search-engines.test.mjs |

## UI: Browser journeys in Chrome (with screenshots)

### UI-01 A visitor finds their way around from the home page

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007, NFR-011 |
| Level / type | Browser / Positive |
| Steps | Open / as a visitor; hover Explore; scroll the whole page; click Explore; click the Qademy logo. |
| Expected | The home page shows the header (search, Log in, Sign up), hero and course sections; Explore opens the category menu and then the catalog; the logo returns home. |
| Latest result | Pass (5363 ms) |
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
| Latest result | Pass (3585 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/courses` → `/courses?category=programming-languages&sub=python` → `/courses?category=programming-languages&sub=python&level=BEGINNER` → `/courses?category=programming-languages&sub=python&level=BEGINNER&sort=rating` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-02-the-catalog-lists-the-courses-and-topic-level-and-sort-narrow-and-order-the-list) |

### UI-03 A course page shows what the course is and costs, and an unknown course is not found

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-004 |
| Level / type | Browser / Positive |
| Steps | From /courses?sub=python open Python Essentials 1; read the whole page; open /courses/no-such-course. |
| Expected | Title, subtitle, ₹750, "Log in to buy for ₹750", what the course includes and the syllabus, with no made-up ratings; the unknown address shows the not-found page. |
| Latest result | Pass (4181 ms) |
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
| Latest result | Pass (4722 ms) |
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
| Latest result | Pass (7153 ms) |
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
| Latest result | Pass (7376 ms) |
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
| Latest result | Pass (8228 ms) |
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
| Latest result | Pass (7458 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/login` → `/forgot-password` → `/reset-password?token=CPpl7u5X11d_354_waLvFF1MvRLlE8WjeUy7Q0NUitM` → `/login` → `/my-learning` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-08-a-learner-resets-a-forgotten-password-from-the-emailed-link-and-a-recent-password-is-refused) |

### UI-09 Account pages send visitors to log in and bring them back afterwards

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, FR-DSH-001 |
| Level / type | Browser / Positive |
| Steps | Open /purchases as a visitor and log in; open /my-learning; open /login while signed in. |
| Expected | Log in returns to /purchases (empty for a new account); My learning says "Welcome" with no courses; the log-in page is skipped when signed in. |
| Latest result | Pass (7228 ms) |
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
| Latest result | Pass (19746 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/courses/c-essentials-1` → `/learn/c-essentials-1` → `/learn/c-essentials-1?page=c1-welcome` → `/learn/c-essentials-1?page=c1-m1-languages` → `/learn/c-essentials-1?page=c1-m1-compile` → `/learn/c-essentials-1?page=c1-m1-first` → `/learn/c-essentials-1?page=c1-m1-errors` → `/my-learning` → `/learn/c-essentials-1?page=c1-m1-errors` → `/courses/c-essentials-1` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-10-a-learner-enrols-in-a-free-course-reads-pages-and-continues-where-they-stopped) |

### UI-65 The contents list in the player shows how long each page, lesson and module takes, with the completion ticks

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-004 |
| Level / type | Browser / Positive |
| Steps | As an enrolled learner, open the first page of /learn/c-essentials-1, then a quiz page, and look at the contents list. |
| Expected | Every page shows the same time as on the course page, every lesson and module its total; the open page has its tick; the times stay on one line inside the list; a quiz shows its kind and its time. |
| Latest result | Pass (5167 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/learn/c-essentials-1?page=c1-welcome` → `/learn/c-essentials-1?page=c1-m1-quiz` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-65-the-contents-list-in-the-player-shows-how-long-each-page-lesson-and-module-takes-with-the-completion-ticks) |

### UI-11 A learner takes a quiz in the player and the score is kept

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007 |
| Level / type | Browser / Positive |
| Steps | As the learner from UI-10, open the Module 1 Quiz of C Essentials 1, start it, answer every question and submit; open the quiz again. |
| Expected | The quiz shows its questions, time limit and pass mark; after submitting a score is shown and saved, and the quiz page then shows a best score. |
| Latest result | Pass (11979 ms) |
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
| Latest result | Pass (11954 ms) |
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
| Latest result | Pass (6599 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/courses/cpp-essentials-1` → `/learn/cpp-essentials-1` → `/learn/cpp-essentials-1?page=cpp1-welcome` → `/purchases` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-13-the-test-checkout-offers-card-types-and-banks-can-be-cancelled-and-pays-by-net-banking) |

### UI-14 The cart and staff pages ask a guest to log in, and an unknown certificate is not found

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-CRT-002 |
| Level / type | Browser / Positive |
| Steps | Click the cart in the header; as a guest open /instructor and /admin; open /certificates/ZZZZ-ZZZZ-ZZZZ. |
| Expected | The cart asks the guest to log in, and returns to it afterwards; /instructor and /admin send a guest to the log-in page and back afterwards; a certificate code that does not exist shows the not-found page. |
| Latest result | Pass (7336 ms) |
| Automated in | tests/e2e/8-browser-journeys.test.mjs |
| Addresses visited | `/` → `/cart` → `/login?next=/instructor` → `/login?next=/admin` → `/certificates/ZZZZ-ZZZZ-ZZZZ` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-14-the-cart-and-staff-pages-ask-a-guest-to-log-in-and-an-unknown-certificate-is-not-found) |

### UI-15 The main pages fit a 360 px phone screen without sideways scrolling

| Field | Value |
| --- | --- |
| Requirements | NFR-013 |
| Level / type | Browser / Positive |
| Steps | In a 360 x 760 window open /, /courses, /courses/python-essentials-1, /login and /signup. |
| Expected | Each page is no wider than the screen. |
| Latest result | Pass (7696 ms) |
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
| Latest result | Pass (5253 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pigqy0494r4qadcsezv99` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-16-an-instructor-composes-quiz-questions-kinds-code-in-any-language-a-blank-in-the-code-accepted-answers-no-time-limit-and-an-explanation-with-examples) |

### UI-17 A learner takes a quiz with every question kind and no time limit, then reviews the answers and runs the examples

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007, FR-LRN-014, FR-LRN-006 |
| Level / type | Browser / Positive |
| Steps | Preview a course whose lesson has JSON, JavaScript and C examples and whose quiz has no time limit and four kinds of question. In the lesson, check a JSON part and run the JavaScript example; take the quiz (picking the blank, typing "Input" where the case must match); submit; review each answer: run the JavaScript example, check the broken JSON and use the data in JavaScript, open Try it yourself, and run an endless loop. |
| Expected | The lesson examples have Run and Check buttons (the JSON part is valid inside { }, the JavaScript prints its result, C says it runs in C and C++ courses only); the quiz says No time limit and shows no Run buttons while it is taken; the picked and typed answers fill the blanks; the score is 3 of 4 (Input is wrong); the review shows each explanation under Why:, runs the JavaScript, locates the JSON mistake (line and column), runs JavaScript on the data, offers Try it yourself in Python, and stops the endless loop after 10 seconds. |
| Latest result | Pass (22017 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pikli0495r4qa83j1jbxj/preview` → `/instructor/courses/cmy5pikli0495r4qa83j1jbxj/preview?page=71rzg0m1c7tq` |
| Evidence | 11 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-17-a-learner-takes-a-quiz-with-every-question-kind-and-no-time-limit-then-reviews-the-answers-and-runs-the-examples) |

### UI-18 In a C course a learner runs a C example from a quiz explanation, giving it input

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-014 |
| Level / type | Browser / Positive |
| Steps | Preview a C course whose quiz explanation has a program that reads a number with scanf; take the quiz, review it, open the example, type 7 as input and run it; then break the code and run it again. |
| Expected | The example waits for input instead of running; with 7 it prints "7 squared is 49"; the broken code shows a compile error with its line and column. |
| Latest result | Pass (3493 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pj1mj0496r4qa6mmyqvpu/preview` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-18-in-a-c-course-a-learner-runs-a-c-example-from-a-quiz-explanation-giving-it-input) |

### UI-19 A moderator finds courses in ordered groups that open and close, and cannot approve a course with no pages

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-INS-021, FR-ADM-011 |
| Level / type | Browser / Negative |
| Steps | As the moderator open Course review; collapse and expand all groups; open a submitted course whose pages were taken away while it waited. |
| Expected | The groups are Review under progress, Awaiting review, Awaiting instructor's response and Published courses, in that order; Collapse all closes them and Expand all opens them; the course's panel says "A course needs at least one page." and Approve and publish is disabled. |
| Latest result | Pass (4343 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/admin/review` → `/admin/review/cmy5pj4ap0497r4qajrllfz2q` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-19-a-moderator-finds-courses-in-ordered-groups-that-open-and-close-and-cannot-approve-a-course-with-no-pages) |

### UI-20 An instructor's courses are grouped in order, and each group opens and closes with + and −

| Field | Value |
| --- | --- |
| Requirements | FR-INS-006 |
| Level / type | Browser / Positive |
| Steps | As the instructor open My courses with a course being built and a course waiting for review; close and open a group with its − and + signs. |
| Expected | The groups are Building under progress, Awaiting moderator's response, Moderator waiting for my response and Published, in that order; the courses are in their groups; − closes a group and + opens it. |
| Latest result | Pass (2502 ms) |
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
| Latest result | Pass (4180 ms) |
| Automated in | tests/e2e/10-quiz-authoring.test.mjs |
| Addresses visited | `/` → `/courses?topic=Cloud%20engineer` → `/` → `/courses?topic=Python` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-21-a-visitor-clicks-a-skill-in-the-footer-a-topic-with-no-courses-says-coming-soon-a-topic-with-courses-lists-them) |

### UI-22 Quiz scores kept only in the browser don’t count; passing the quizzes, marked on the server, completes the course and issues the certificate

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-001, FR-LRN-007, FR-DSH-001 |
| Level / type | Browser / Positive |
| Steps | Enrol a learner in Python Essentials 1 with every lesson done and 90% kept in the browser for each quiz; open My learning, then the last quiz. Pass the other quizzes, then take the last one in the player with every answer right. Open the course as another learner in the same browser. |
| Expected | My learning says how many quizzes and tests are left; opening the course sends none of the browser’s scores and the quiz shows no best score. Passing the last quiz in the player completes the course, issues the certificate and emails it; the player’s own progress bar says 100% and every page is ticked at once, without a reload. The other learner gets none of those scores and no certificate; opening a page ticks only it. |
| Latest result | Pass (22639 ms) |
| Automated in | tests/e2e/12-certificates.test.mjs |
| Addresses visited | `/my-learning` → `/learn/python-essentials-1?page=p1-final-test` → `/my-learning` → `/certificates/FPYM-1K52-093C` → `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/learn/python-essentials-1?page=p1-m1-quiz` → `/my-learning` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-22-quiz-scores-kept-only-in-the-browser-dont-count-passing-the-quizzes-marked-on-the-server-completes-the-course-and-issues-the-certificate) |

### UI-23 Sign up with LinkedIn, accept the Terms, and log in with LinkedIn again

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-002, FR-ACC-001 |
| Level / type | Browser / Positive |
| Steps | Open Sign up and choose LinkedIn; fill in the test sign-in page; on the finish page create the account without and then with the Terms; sign out, open Log in after a cancelled sign-in and continue with LinkedIn. |
| Expected | Three provider buttons; the finish page shows the LinkedIn email and name and requires the Terms; the account opens on My learning; Log in explains the cancelled sign-in, and LinkedIn signs straight in. |
| Latest result | Pass (8128 ms) |
| Automated in | tests/e2e/13-social-login.test.mjs |
| Addresses visited | `/signup` → `/auth/oauth/test/authorize?provider=linkedin&state=EhkQYYAUkk5kgMUGcSaNjZf1JnRocUT8&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Foauth%2Flinkedin%2Fcallback` → `/signup/social` → `/my-learning` → `/login?oauth_error=CANCELLED` → `/auth/oauth/test/authorize?provider=linkedin&state=Q5QcXmkALBhArxhdWobrEgnFDTWYu0Pu&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Foauth%2Flinkedin%2Fcallback` → `/my-learning` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-23-sign-up-with-linkedin-accept-the-terms-and-log-in-with-linkedin-again) |

### UI-24 Open Account, download your data, and delete the account

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-008 |
| Level / type | Browser / Positive |
| Steps | Signed in with some learning: open Account from the account menu; Download my data; Delete my account without ticking the box, then with a wrong password, then with the password; open Account again. |
| Expected | The page shows the details; the download is a JSON file with the account and course; the unticked box and the wrong password are refused; the right password lands on "Your account has been deleted" signed out; Account then asks to log in. |
| Latest result | Pass (8051 ms) |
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
| Latest result | Pass (7553 ms) |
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
| Latest result | Pass (3193 ms) |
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
| Latest result | Pass (6723 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/learn/tb-vid-player?page=re0jknawzvvv` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-27-watch-an-hls-lesson-video-play-pause-quality-1080p-and-360p-speed-05x-to-2x-captions-in-two-languages-keyboard-seeking-and-volume-full-screen) |

### UI-28 An MP4 lesson video plays in the same player and carries on where the learner stopped; YouTube keeps its own player

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-001, FR-LRN-002 |
| Level / type | Browser / Positive |
| Steps | Open the MP4 lesson, play it, stop at 0:03 and reload the page; open the YouTube lesson. |
| Expected | No quality or captions menu for a single file without captions; it plays; after reloading it is back at 0:03; the YouTube lesson shows YouTube's embedded player, allowed to go full screen. |
| Latest result | Pass (10999 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/learn/tb-vid-player?page=6b9a4su2xulv` → `/learn/tb-vid-player?page=sbuzdvgj078v` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-28-an-mp4-lesson-video-plays-in-the-same-player-and-carries-on-where-the-learner-stopped-youtube-keeps-its-own-player) |

### UI-60 A guest watches the video on a free preview page; the videos on other pages are locked

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-005, FR-LRN-001 |
| Level / type | Browser / Positive |
| Steps | Signed out, open the free preview page of a published course whose pages have videos, and play its video; open the next page, which is not a free preview; read content.js. |
| Expected | The stream plays in Qademy's player without an account; the next page shows the locked notice and no video; content.js carries only the free page's video address. |
| Latest result | Pass (4283 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/learn/tb-vid-player?page=re0jknawzvvv` → `/learn/tb-vid-player?page=6b9a4su2xulv` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-60-a-guest-watches-the-video-on-a-free-preview-page-the-videos-on-other-pages-are-locked) |

### UI-61 A video carries on where the learner stopped it on another device, also after a lost connection, and starts again once finished

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-002 |
| Level / type | Browser / Positive |
| Steps | Stop the MP4 lesson at 0:03 in one browser; open the course in a second browser signed in as the same learner; stop at 0:02 there with the position requests failing, then reload with them working; play to the end and open the lesson in a third browser. |
| Expected | The second browser opens the same lesson with its video at 0:03; the place that could not be sent is sent at the next visit and is where the video starts; after the end the video starts from the beginning. |
| Latest result | Pass (13666 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/learn/tb-vid-player?page=6b9a4su2xulv` → `/learn/tb-vid-player` → `/learn/tb-vid-player?page=6b9a4su2xulv` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-61-a-video-carries-on-where-the-learner-stopped-it-on-another-device-also-after-a-lost-connection-and-starts-again-once-finished) |

### UI-62 YouTube and Vimeo lessons carry on where the learner stopped

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-002 |
| Level / type | Browser / Positive |
| Steps | With stand-ins for YouTube's and Vimeo's embedded players that post the same messages, play a YouTube lesson to 0:42, pause, and open it in a second browser; do the same with a Vimeo video at 0:37. |
| Expected | The place reaches the server; the second browser starts YouTube's player with start=42 and Vimeo's with #t=37s. |
| Latest result | Pass (11159 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/learn/tb-vid-player?page=sbuzdvgj078v` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-62-youtube-and-vimeo-lessons-carry-on-where-the-learner-stopped) |

### UI-63 Watching a video to 90% completes its page; skipping to the end does not

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-003, FR-LRN-004, FR-DSH-001 |
| Level / type | Browser / Positive |
| Steps | As a new learner, open the MP4 lesson; play a second and skip to the end; reload and play the video through; open My learning. |
| Expected | No tick when opened; the row under the video shows only what really played, also after the reload; at 90% it says Completed, the contents list has the tick and the course shows 33%; My learning says two videos are still open. |
| Latest result | Pass (15346 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/learn/tb-vid-player?page=6b9a4su2xulv` → `/my-learning` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-63-watching-a-video-to-90-completes-its-page-skipping-to-the-end-does-not) |

### UI-64 A learner marks a video page complete by hand, and a YouTube video completes its page when played

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-003, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Press Mark as complete with the progress requests failing, then again from the keyboard with them working; with a stand-in for YouTube's player, jump to 1:35 of a YouTube lesson, then play 90% of it. |
| Expected | The first press says the page was not saved; the second completes it, with its tick, and keyboard focus stays on the row; the jump does not count; playing completes the page and the course. |
| Latest result | Pass (6541 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/learn/tb-vid-player?page=re0jknawzvvv` → `/learn/tb-vid-player?page=sbuzdvgj078v` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-64-a-learner-marks-a-video-page-complete-by-hand-and-a-youtube-video-completes-its-page-when-played) |

### UI-29 An instructor adds a hosted video and its captions to a page in the course builder

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004, FR-LRN-001 |
| Level / type | Browser / Positive |
| Steps | As the instructor, start a course; type a plain-http .mov address as the video; type an HLS stream address; add captions with a language code and file address but no name; add the name; change the video to a YouTube link. |
| Expected | The .mov address is flagged and no Captions section shows; the stream shows the Captions section; the half-filled row says the name is missing; once complete the draft is saved with the video and its English captions; with YouTube the Captions section goes. |
| Latest result | Pass (6917 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/instructor` → `/instructor/courses/cmy5po3ij04ilr4qamws6isiq` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-29-an-instructor-adds-a-hosted-video-and-its-captions-to-a-page-in-the-course-builder) |

### UI-30 A support admin finds an account, suspends it with a reason, reactivates it and deletes it in Admin › Users

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001 |
| Level / type | Browser / Positive |
| Steps | As support, open Admin and then Users; search for a throwaway learner; open the account; suspend with a short reason, then a proper one; reactivate; start deleting without typing DELETE, then type it; open the deleted list. |
| Expected | The admin home shows the Users card; the search finds the learner; the account page shows its details and actions; the short reason is flagged; the account shows Suspended with the reason and a history entry; reactivating shows Active; deleting asks for DELETE and then shows Deleted, "Deleted user" and its history; the Deleted filter lists it. |
| Latest result | Pass (8512 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |
| Addresses visited | `/admin` → `/admin/users` → `/admin/users?q=tb-usr-ui-my5pohrg-a411%40qademy.test&status=current&role=any` → `/admin/users/cmy5poov604jqr4qa6bvhq6zn` → `/admin/users?status=deleted&q=cmy5poov604jqr4qa6bvhq6zn` |
| Evidence | 9 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-30-a-support-admin-finds-an-account-suspends-it-with-a-reason-reactivates-it-and-deletes-it-in-admin--users) |

### UI-31 A suspended learner is told at log-in that the account is suspended; a staff account cannot be changed by support

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ACC-001, FR-ADM-011 |
| Level / type | Browser / Negative |
| Steps | Suspend a throwaway learner through the API, then log in as them in the browser. As support, open the content moderator test account. |
| Expected | The log-in page shows "This account is suspended…" under the password. The moderator's page shows the account but no actions, only "Only a super admin can change, suspend or delete a staff account." |
| Latest result | Pass (4023 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |
| Addresses visited | `/login` → `/admin/users/cmxnw6c180006kkqah8pyep0m` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-31-a-suspended-learner-is-told-at-log-in-that-the-account-is-suspended-a-staff-account-cannot-be-changed-by-support) |

### UI-32 Support edits an account's name and instructor role; a super admin gives it an admin role

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ADM-011 |
| Level / type | Browser / Positive |
| Steps | As support, open an account and Edit details and roles; save a blank name; rename it, tick Instructor and add a note. As a super admin, choose Content moderator as the admin role and save. |
| Expected | Support sees no admin role field, only that a super admin gives roles; the blank name is flagged; the save shows the new name, "Learner, Instructor" and the note in the history. The super admin's save shows "Learner, Instructor, Content moderator". |
| Latest result | Pass (4413 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |
| Addresses visited | `/admin/users/cmy5pp2tl04lhr4qanng2awv1` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-32-support-edits-an-accounts-name-and-instructor-role-a-super-admin-gives-it-an-admin-role) |

### UI-33 Support ticks accounts in the list and suspends or deletes them together

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001 |
| Level / type | Browser / Positive |
| Steps | As support, search for three throwaway accounts (one of them staff); tick all; suspend without a reason, then with one; tick two and delete them, first without typing DELETE. |
| Expected | The bar shows "3 chosen"; a missing reason is flagged; the result says 2 of 3 changed and the staff account was skipped with why; the rows show Suspended. Deleting asks for DELETE, then says 2 of 2 changed and the list has 1 account. |
| Latest result | Pass (4665 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |
| Addresses visited | `/admin/users?q=Bulk9751fa` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-33-support-ticks-accounts-in-the-list-and-suspends-or-deletes-them-together) |

### UI-34 A super admin filters the audit log, opens an entry and downloads it as CSV; support cannot open it

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-012, FR-ADM-011 |
| Level / type | Browser / Positive |
| Steps | Suspend a throwaway account. As a super admin, open Admin › Audit log; filter by "Account suspended" and the account id; open the entry; download the CSV. As support, open /admin/audit. |
| Expected | One entry; opening it shows the reason and the values before and after; the download is qademy-audit-log-<date>.csv. Support is sent to Admin, which has no Audit log card. |
| Latest result | Pass (5999 ms) |
| Automated in | tests/e2e/19-user-admin.test.mjs |
| Addresses visited | `/admin` → `/admin/audit` → `/admin/audit?action=user.suspend&actor=&target=cmy5pp9u404m3r4qan598c6ue&from=&to=` → `/admin` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-34-a-super-admin-filters-the-audit-log-opens-an-entry-and-downloads-it-as-csv-support-cannot-open-it) |

### UI-35 A learner opens Teach on Qademy, applies with the Instructor Terms and a bank account, and lands in the course builder

| Field | Value |
| --- | --- |
| Requirements | FR-INS-001 |
| Level / type | Browser / Positive |
| Steps | As a new learner, open /instructor; follow Apply to teach; submit the empty form; tick the terms and give a bank account with the second number mistyped; correct it and submit. |
| Expected | Teach on Qademy offers Apply to teach and the terms; the empty form lists the terms, name, account number and IFSC; the mistyped number is flagged; then My courses opens with a welcome and a Payout details link. |
| Latest result | Pass (4663 ms) |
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
| Latest result | Pass (4649 ms) |
| Automated in | tests/e2e/20-instructor-apply.test.mjs |
| Addresses visited | `/instructor/payout` → `/instructor/payout?saved=1` → `/instructor` → `/instructor/payout` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-36-an-instructor-sees-where-payouts-go-and-changes-them-to-a-upi-id-an-instructor-made-by-an-admin-is-asked-for-payout-details) |

### UI-37 An instructor opens and closes the modules and lessons of the course outline, one at a time or all at once

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-024 |
| Level / type | Browser / Positive |
| Steps | As the instructor open a course with two modules (Module One: lessons of 1 and 2 pages; Module Two: one lesson) in the builder. Close lesson 1.2, then Module One, and open Module One again; close Module Two and open it from its summary line; use Collapse all, then Expand all; close lesson 1.1, then select a page of lesson 1.1 by adding a page to it after Expand all. |
| Expected | Every module and lesson starts open, with Expand all disabled. A closed lesson shows "2 pages" in place of its pages, and a closed module "2 lessons · 3 pages"; each toggle says whether it is open (aria-expanded). Lesson 1.2 stays closed when its module is closed and opened again. Clicking a summary opens it. Collapse all closes every module and lesson and is then disabled; Expand all opens them all. Adding a page selects it and its lesson opens. |
| Latest result | Pass (6193 ms) |
| Automated in | tests/e2e/21-builder-outline.test.mjs |
| Addresses visited | `/instructor/courses/cmy5ppqbx04n8r4qa9w3xa93j` |
| Evidence | 8 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-37-an-instructor-opens-and-closes-the-modules-and-lessons-of-the-course-outline-one-at-a-time-or-all-at-once) |

### UI-38 Locking a module hides its lessons: closed when locked, open when unlocked, also by undo and redo and after a reload

| Field | Value |
| --- | --- |
| Requirements | FR-INS-024 |
| Level / type | Browser / Positive |
| Steps | As the instructor, in the same course: lock Module One with its padlock; open it with + and look at lesson 1.1's title; unlock it; undo, then redo; lock it again, save and reload the builder. Lock lesson 2.1 on its own. |
| Expected | Locking Module One closes it and its summary reads "Locked · 2 lessons · 3 pages"; + opens it read-only (the lesson titles are disabled); unlocking opens it; undo locks and closes it again, redo unlocks and opens it. After saving, the draft has Module One locked, and after the reload it starts closed while Module Two is open. A lesson locked on its own stays open, with its title disabled. |
| Latest result | Pass (6369 ms) |
| Automated in | tests/e2e/21-builder-outline.test.mjs |
| Addresses visited | `/instructor/courses/cmy5ppu2r04n9r4qa823bdw9e` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-38-locking-a-module-hides-its-lessons-closed-when-locked-open-when-unlocked-also-by-undo-and-redo-and-after-a-reload) |

### UI-66 An instructor drags pages, lessons and modules to a new place in the outline

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002 |
| Level / type | Browser / Positive |
| Steps | In the builder, drag a page above another, then to a lesson of another module; undo twice; hold a lesson over a closed module and drop it there; drag a module to the top; drop a page outside the outline; reload. |
| Expected | A line shows where the item will land. Each drop is saved and is one undo step; the closed module opens under the pointer; a lesson takes its pages along; dropped outside, nothing moves; the order is the same after a reload. |
| Latest result | Pass (13570 ms) |
| Automated in | tests/e2e/21-builder-outline.test.mjs |
| Addresses visited | `/instructor/courses/cmy5ppyzl04nar4qa3znugnib` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-66-an-instructor-drags-pages-lessons-and-modules-to-a-new-place-in-the-outline) |

### UI-67 The arrow keys move outline items from their handles, and locked modules stay where they are

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002, FR-INS-024, NFR-011 |
| Level / type | Browser / Positive |
| Steps | Focus the handle of a page and press the down arrow twice. Lock the last module, drag a lesson over it, and press the down arrow on the handle of the module above. |
| Expected | The page moves past its neighbour and then into the next module; its handle keeps the keyboard and the move is announced. Nothing moves into or past the locked module, and a note says why. |
| Latest result | Pass (5094 ms) |
| Automated in | tests/e2e/21-builder-outline.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pq9gp04nbr4qat6dd5xxp` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-67-the-arrow-keys-move-outline-items-from-their-handles-and-locked-modules-stay-where-they-are) |

### UI-68 An instructor adds, renames, moves and deletes modules, lessons and pages with the buttons of the outline

| Field | Value |
| --- | --- |
| Requirements | FR-INS-002 |
| Level / type | Browser / Positive |
| Steps | In the builder, add a module, a page and a lesson, name them and rename the first module; move a module, a lesson and a page with the up and down buttons; delete a page, a lesson and a module; reload. |
| Expected | A new module comes with a lesson and a page. Every name, every new place and every deletion is saved, and the outline is the same after the reload. |
| Latest result | Pass (8521 ms) |
| Automated in | tests/e2e/21-builder-outline.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pqddp04ncr4qabksfzrgg` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-68-an-instructor-adds-renames-moves-and-deletes-modules-lessons-and-pages-with-the-buttons-of-the-outline) |

### UI-69 An instructor adds a thumbnail, a promo video and the course language in the course details

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005 |
| Level / type | Browser / Positive |
| Steps | In the builder's Course details, choose a 300 × 200 picture, then one of 1600 × 1200; type a wrong promo video address, then a stream's; choose Hindi; save; remove the thumbnail and undo. |
| Expected | The drawn picture shows until there is a thumbnail. The small picture is refused with the size it needs; the other is shown cropped to 16:9. The wrong address is explained and the stream plays there. All three are saved, and removing the thumbnail is one undo step. |
| Latest result | Pass (6924 ms) |
| Automated in | tests/e2e/33-course-media.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pxb700533r4qa7vh21yd6` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-69-an-instructor-adds-a-thumbnail-a-promo-video-and-the-course-language-in-the-course-details) |

### UI-70 A reviewer and visitors see the thumbnail, and a visitor watches the promo video on the course page

| Field | Value |
| --- | --- |
| Requirements | FR-INS-005, FR-DSC-004, FR-ADM-004 |
| Level / type | Browser / Positive |
| Steps | As the moderator open the submitted course of UI-69 and approve it. Signed out, find it in the catalog, open it, click the picture, press Esc, open it again and click ×. Repeat with a YouTube promo video. |
| Expected | The review page shows the picture, the video and Hindi. The catalog card and the course page show the picture. The promo video opens in a dialog and plays without signing in, and stops when the dialog closes; nothing is loaded from the video's site before it is opened. |
| Latest result | Pass (6875 ms) |
| Automated in | tests/e2e/33-course-media.test.mjs |
| Addresses visited | `/admin/review/cmy5pxb700533r4qa7vh21yd6` → `/courses?category=tb-med-topic` → `/courses/tb-med-ui` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-70-a-reviewer-and-visitors-see-the-thumbnail-and-a-visitor-watches-the-promo-video-on-the-course-page) |

### UI-71 An instructor marks pages as free previews one by one in the course builder

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Browser / Positive |
| Steps | In a course with one free page, open page 3 and tick Free preview; untick it on page 1; undo and redo; look at Course details; lock the lesson; press Clear these choices; tick All pages. |
| Expected | The outline marks the free pages "Free". Each tick is one undo step and is saved. Course details says how many pages were chosen and how many are free. The box can't be changed in a locked lesson. Clear goes back to the first page, and All pages makes every page free. |
| Latest result | Pass (5281 ms) |
| Automated in | tests/e2e/34-free-previews.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pxo2l054lr4qa3u875et0` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-71-an-instructor-marks-pages-as-free-previews-one-by-one-in-the-course-builder) |

### UI-72 A reviewer sees which pages are free, and a guest opens them from the course page and the player

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004, FR-DSC-005, FR-ADM-004 |
| Level / type | Browser / Positive |
| Steps | Submit a paid course with pages 2 and 4 free, and open its review page. Approve it. Signed out, open the course page and look at its course content, press Preview the course, then open page 4 and page 3 in the player. |
| Expected | The reviewer sees "2 of 5 pages" with their titles. The course page says two pages can be read for free; only those two are marked Preview and link to the player. The player opens on page 2, page 4 can be read, and page 3 shows the locked notice. |
| Latest result | Pass (10355 ms) |
| Automated in | tests/e2e/34-free-previews.test.mjs |
| Addresses visited | `/admin/review/cmy5pxs5f054mr4qat0f0btuj` → `/courses/tb-fre-guest` → `/learn/tb-fre-guest` → `/learn/tb-fre-guest?page=kizk49cq3lbf` → `/learn/tb-fre-guest?page=qcsxql6xo3pf` → `/learn/tb-fre-guest?page=rctpxgnnwaff` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-72-a-reviewer-sees-which-pages-are-free-and-a-guest-opens-them-from-the-course-page-and-the-player) |

### UI-73 A moderator edits a course from Courses and instructors and publishes it

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003 |
| Level / type | Browser / Positive |
| Steps | As the moderator, open Courses and instructors, press Edit on a course, change its title in the course builder, preview it, publish it without a note and then with one, and go back to the list. |
| Expected | The builder says whose course it is and offers Publish instead of Submit for review, with no way to propose a new category; the preview opens and returns; publishing asks what was changed; the list shows the new title and the same instructor. |
| Latest result | Pass (12021 ms) |
| Automated in | tests/e2e/35-direct-edit.test.mjs |
| Addresses visited | `/admin/courses` → `/instructor/courses/cmy5py5os057ir4qa6reoo6tw` → `/instructor/courses/cmy5py5os057ir4qa6reoo6tw/preview?page=jyyzkuy82zrf` → `/instructor/courses/cmy5py5os057ir4qa6reoo6tw?page=jyyzkuy82zrf` → `/admin/courses` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-73-a-moderator-edits-a-course-from-courses-and-instructors-and-publishes-it) |

### UI-74 An edit in progress is shown and can be taken over, and older changes are warned about

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-003, FR-ADM-004 |
| Level / type | Browser / Positive |
| Steps | With an instructor's change and a moderator's edit of the same course open, open Courses and instructors as a super admin, press Edit and accept taking it over; publish it; open the instructor's change as the instructor, submit it, and open it as the reviewer. |
| Expected | The list shows who is editing and that the instructor has a change open; the edit opens with the moderator's changes; the instructor and the reviewer are both warned that the published course changed after the change was started. |
| Latest result | Pass (5760 ms) |
| Automated in | tests/e2e/35-direct-edit.test.mjs |
| Addresses visited | `/admin/courses` → `/instructor/courses/cmy5pyd9m057wr4qa7hvkf8vf` → `/instructor/courses/cmy5pyd91057vr4qatvuvcds3` → `/admin/review/cmy5pyd91057vr4qatvuvcds3` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-74-an-edit-in-progress-is-shown-and-can-be-taken-over-and-older-changes-are-warned-about) |

### UI-75 A moderator manages the categories on Admin › Categories

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-002 |
| Level / type | Browser / Positive |
| Steps | From Admin, open Categories; add a category with three subcategories; move one to the top with the keyboard; rename one, first to a name in use; move it under another new category; reload. |
| Expected | Each change is saved at once and confirmed; the arrow keeps the focus and stops at the top; a name in use is refused with the reason; after reloading, the order, names and places are as left. |
| Latest result | Pass (6157 ms) |
| Automated in | tests/e2e/36-categories.test.mjs |
| Addresses visited | `/admin` → `/admin/categories` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-75-a-moderator-manages-the-categories-on-admin--categories) |

### UI-124 Each category on Admin › Categories opens and closes, one at a time or all at once

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-002 |
| Level / type | Browser / Positive |
| Steps | Open Categories with two test categories; close and open one with the keyboard; Collapse all; run axe-core; move a subcategory under a closed category; Expand all at 360 px wide. |
| Expected | All are open to start with. A closed category hides its subcategories and says how many it has; the others stay as they are, and the button keeps the focus. Collapse all and Expand all do every category. The category moved to opens. No accessibility problems and no sideways scrolling. |
| Latest result | Pass (3674 ms) |
| Automated in | tests/e2e/36-categories.test.mjs |
| Addresses visited | `/admin/categories` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-124-each-category-on-admin--categories-opens-and-closes-one-at-a-time-or-all-at-once) |

### UI-76 The Explore menu follows the admins' category names and order

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-002, FR-DSC-001 |
| Level / type | Browser / Positive |
| Steps | As a visitor, open a category in the Explore menu; as a moderator, rename one of its subcategories, reorder them and put the category first; open the menu again and choose the renamed one. |
| Expected | The menu shows the new name and order; the renamed subcategory opens its courses at the same address as before. |
| Latest result | Pass (4891 ms) |
| Automated in | tests/e2e/36-categories.test.mjs |
| Addresses visited | `/` → `/courses?category=tb-cat-menu&sub=tb-cat-menu-x` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-76-the-explore-menu-follows-the-admins-category-names-and-order) |

### UI-77 A moderator reviews a course against the quality checklist: sends it back, then approves it

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004 |
| Level / type | Browser / Positive |
| Steps | Open a submitted course; mark one point OK and one as needing changes; send it back without saying what, then say it; leave the page, go back and reload; send it back. After it is submitted again, mark every point OK and approve. |
| Expected | Approve is disabled, with the reason, until every point is OK; a point without an explanation is refused; the checklist is as it was after leaving and reloading; the second review shows what was asked for last time; the course is published and the checklist stays on record. |
| Latest result | Pass (8729 ms) |
| Automated in | tests/e2e/37-review-checklist.test.mjs |
| Addresses visited | `/admin/review/cmy5pyyp105ctr4qa9sbjasox` → `/admin/review` → `/admin/review/cmy5pyyp105ctr4qa9sbjasox` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-77-a-moderator-reviews-a-course-against-the-quality-checklist-sends-it-back-then-approves-it) |

### UI-78 An instructor sees which points need changes, and what reviewers check

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-004, FR-INS-006 |
| Level / type | Browser / Positive |
| Steps | As the instructor, open a course that was sent back for one point in the builder; open "What reviewers check". |
| Expected | The reviewer's note and the point to change are shown; the list gives the points that apply to this course. |
| Latest result | Pass (2249 ms) |
| Automated in | tests/e2e/37-review-checklist.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pz5fl05d6r4qauvcamfti` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-78-an-instructor-sees-which-points-need-changes-and-what-reviewers-check) |

### UI-79 A learner puts courses in the cart and buys them in one payment

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-PAY-002, NFR-013 |
| Level / type | Browser / Positive |
| Steps | Add three courses from their pages; open the cart from the header menu; check it for accessibility in both themes; remove one; check out, fail the payment, then pay; open a course and the purchases. |
| Expected | The header counts the courses and lists them with the total; removing one updates the total; the checkout names both courses; a failed payment keeps the cart; after paying, both courses can be started, the cart is empty and Purchases has one order for both. No WCAG problems. |
| Latest result | Pass (12557 ms) |
| Automated in | tests/e2e/38-cart.test.mjs |
| Addresses visited | `/courses/python-essentials-1` → `/courses/cpp-essentials-1` → `/courses/advanced-oop-in-python` → `/cart` → `/learn/cpp-essentials-1` → `/learn/cpp-essentials-1?page=cpp1-welcome` → `/purchases` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-79-a-learner-puts-courses-in-the-cart-and-buys-them-in-one-payment) |

### UI-80 A visitor's choice survives logging in, and changes are shown before paying (phone)

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, NFR-013 |
| Level / type | Browser / Positive |
| Steps | On a phone, signed out, choose Add to cart and log in; change the price of another course in the cart while the page is open and buy; unpublish that course; remove everything. |
| Expected | The course is in the cart after logging in; the new price and total are shown and nothing is charged; the unpublished course is marked and left out of the total; the empty cart links to the courses. |
| Latest result | Pass (7298 ms) |
| Automated in | tests/e2e/38-cart.test.mjs |
| Addresses visited | `/courses/python-essentials-1` → `/login?next=%2Fcart%3Fadd%3Dpython-essentials-1` → `/cart?add=python-essentials-1` → `/cart` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-80-a-visitors-choice-survives-logging-in-and-changes-are-shown-before-paying-phone) |

### UI-81 A finance admin sets the shares, agrees one with an instructor, and sees how sales are split

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007, NFR-013 |
| Level / type | Browser / Positive |
| Steps | Open Admin, then Revenue share; try 150, then save 60; agree 75% with one instructor; after a learner buys two courses, reload; put the instructor back on the standard share. |
| Expected | 150 is refused; 60 is saved and the example follows; the instructor shows 75% (agreed); the sales show 75% and 60% with the amounts for the instructor and Qademy. The page has no accessibility problems. |
| Latest result | Pass (6249 ms) |
| Automated in | tests/e2e/39-revenue-share.test.mjs |
| Addresses visited | `/admin` → `/admin/revenue-share` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-81-a-finance-admin-sets-the-shares-agrees-one-with-an-instructor-and-sees-how-sales-are-split) |

### UI-82 An instructor sees their share of each sale

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-007, FR-INS-001 |
| Level / type | Browser / Positive |
| Steps | As an instructor with an agreed share of 65%, open Payout details, then the admin's Revenue share. |
| Expected | Payout details shows 65% with an example (₹650 of a course sold at ₹1,180); the admin page sends them to Admin, which doesn't offer it. |
| Latest result | Pass (3383 ms) |
| Automated in | tests/e2e/39-revenue-share.test.mjs |
| Addresses visited | `/instructor/payout` → `/admin` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-82-an-instructor-sees-their-share-of-each-sale) |

### UI-83 An instructor sees their earnings and downloads a statement

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019, NFR-013 |
| Level / type | Browser / Positive |
| Steps | From My courses open Earnings; download the November statement as PDF and CSV; look at the payouts and sales. |
| Expected | The pending balance, total earned and paid out are shown, with what is still being processed; both files download; payouts show their status and sales their share. The page has no accessibility problems. |
| Latest result | Pass (3828 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |
| Addresses visited | `/instructor` → `/instructor/earnings` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-83-an-instructor-sees-their-earnings-and-downloads-a-statement) |

### UI-84 Earnings on a phone, for a new instructor, and for a learner

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019, NFR-013 |
| Level / type | Browser / Positive |
| Steps | Open Earnings on a 360 px screen and go to the older sales; open it as an instructor without sales, and as a learner. |
| Expected | Nothing sticks out of the screen; the second page shows the older sales; a new instructor is told what will appear; a learner goes to Apply to teach. |
| Latest result | Pass (5151 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |
| Addresses visited | `/instructor/earnings` → `/instructor/earnings?page=2#sales` → `/instructor/earnings` → `/instructor/apply` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-84-earnings-on-a-phone-for-a-new-instructor-and-for-a-learner) |

### UI-85 Earnings asks for what Qademy needs before it can pay

| Field | Value |
| --- | --- |
| Requirements | FR-INS-019, FR-INS-001, FR-ADM-009 |
| Level / type | Browser / Positive |
| Steps | Open Earnings signed out; then as an instructor without sales, after a first sale, after giving payout details, and with the identity details in review. |
| Expected | Log-in comes first. Nothing is asked before there is something to pay; then the payout details are asked for, then the identity and tax details, then nothing. The current month says "so far". |
| Latest result | Pass (7297 ms) |
| Automated in | tests/e2e/40-earnings.test.mjs |
| Addresses visited | `/login?next=/instructor/earnings` → `/instructor/earnings` → `/instructor/payout` → `/instructor/earnings` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-85-earnings-asks-for-what-qademy-needs-before-it-can-pay) |

### UI-86 A finance admin sees the payouts, holds and releases an instructor, and reads a run

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-006, FR-INS-020 |
| Level / type | Browser / Positive |
| Steps | From Admin open Payouts; look at the instructors; hold one with a short reason, then a good one; release them; show paid payouts; open the June 2019 run. |
| Expected | The next run, the rules (₹1,000 and 0.1%) and the totals show, with no accessibility problems. Each instructor shows why the next run would not pay them. The short reason is refused; the hold shows with its reason, and goes on release. Paid payouts show; the run lists who was not paid and why. |
| Latest result | Pass (4308 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |
| Addresses visited | `/admin` → `/admin/payouts` → `/admin/payouts?status=PAID#payouts` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-86-a-finance-admin-sees-the-payouts-holds-and-releases-an-instructor-and-reads-a-run) |

### UI-87 A finance admin filters transactions and downloads them, also on a phone

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-006, NFR-013 |
| Level / type | Browser / Positive |
| Steps | From Payouts open the transactions; search for a buyer's paid orders; download the CSV; open them on a 360 px screen. |
| Expected | Every order shows with totals and no accessibility problems; the filter shows 9 paid transactions with each course; the CSV downloads; on a phone nothing sticks out of the screen. |
| Latest result | Pass (5297 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |
| Addresses visited | `/admin/payouts` → `/admin/transactions` → `/admin/transactions?status=PAID&q=TB+Pay+Buyer&from=&to=` → `/admin/transactions?q=TB+Pay+Buyer` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-87-a-finance-admin-filters-transactions-and-downloads-them-also-on-a-phone) |

### UI-88 An instructor sees the next payout date, the minimum and TDS, and what each payout sent

| Field | Value |
| --- | --- |
| Requirements | FR-INS-020, FR-INS-019 |
| Level / type | Browser / Positive |
| Steps | As the instructor paid in June 2019, open Earnings. |
| Expected | It says when the next payout is, up to which day, the ₹1,000 minimum and 0.1% TDS; the paid payout shows ₹1,650, ₹1.65 TDS and ₹1,648.35 received. No accessibility problems. |
| Latest result | Pass (2033 ms) |
| Automated in | tests/e2e/41-payouts.test.mjs |
| Addresses visited | `/instructor/earnings` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-88-an-instructor-sees-the-next-payout-date-the-minimum-and-tds-and-what-each-payout-sent) |

### UI-89 A finance admin adds and removes a price tier, also on a phone

| Field | Value |
| --- | --- |
| Requirements | FR-INS-010, NFR-013 |
| Level / type | Browser / Positive |
| Steps | From Admin open Price tiers; add ₹99, then ₹3,500; remove ₹3,500; look at it on a phone. |
| Expected | The twelve tiers show with their courses, with no accessibility problems. ₹99 is refused with the range; ₹3,500 is added and listed, then removed. Nothing runs off a phone screen. |
| Latest result | Pass (3650 ms) |
| Automated in | tests/e2e/42-price-tiers.test.mjs |
| Addresses visited | `/admin` → `/admin/price-tiers` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-89-a-finance-admin-adds-and-removes-a-price-tier-also-on-a-phone) |

### UI-90 An instructor chooses the price from the tiers, and leaves a price that is no longer one

| Field | Value |
| --- | --- |
| Requirements | FR-INS-010, FR-INS-005 |
| Level / type | Browser / Positive |
| Steps | Open a draft priced at ₹3,500, a tier since removed, in the course builder; look at the price list; choose ₹750; open the draft again. |
| Expected | The list is Free, each tier and "₹3,500 (its price now; no longer a tier)", with ₹3,500 chosen. ₹750 is saved, and ₹3,500 is no longer offered. |
| Latest result | Pass (5175 ms) |
| Automated in | tests/e2e/42-price-tiers.test.mjs |
| Addresses visited | `/instructor/courses/cmy5q1gql05mcr4qakhh0cufk` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-90-an-instructor-chooses-the-price-from-the-tiers-and-leaves-a-price-that-is-no-longer-one) |

### UI-91 An instructor reads their dashboard for chosen dates, a chart, the table view and one course, also on a phone

| Field | Value |
| --- | --- |
| Requirements | FR-INS-017, NFR-013 |
| Level / type | Browser / Positive |
| Steps | From My courses open Dashboard; choose 1 to 31 March 2025; read the figures; focus the enrolments chart and step to 5 March; open the table view; choose a course; look at it on a phone. |
| Expected | The last 30 days first; for March, 4 enrolments, ₹660 from 2 sales and 4.0 stars, with no accessibility problems. The chart reads "5 Mar 2025: 3 enrolments"; the table has every day; the course narrows the figures. Nothing runs off a phone screen. |
| Latest result | Pass (4789 ms) |
| Automated in | tests/e2e/43-dashboard.test.mjs |
| Addresses visited | `/instructor` → `/instructor/dashboard` → `/instructor/dashboard?period=custom&from=2025-03-01&to=2025-03-31&course=` → `/instructor/dashboard?period=custom&from=2025-03-01&to=2025-03-31&course=tb-dsh-a-u50ggz` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-91-an-instructor-reads-their-dashboard-for-chosen-dates-a-chart-the-table-view-and-one-course-also-on-a-phone) |

### UI-39 An instructor adds a file to a page in the builder; an enrolled learner sees it under Downloads in the player and downloads it

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-005, FR-INS-004 |
| Level / type | Browser / Positive |
| Steps | As the instructor, open a draft in the builder; in the page's Downloads section choose tool.exe, then "Lesson notes.pdf"; rename it "Lesson 1 notes.pdf" and save. As the learner enrolled in API-RES-03, open its code page in the player and click its download. |
| Expected | The .exe is refused in the page, naming the kinds of file that can be added. The PDF is listed with its name, type and size; after saving, the draft has it under its new name. The player shows a Downloads box under the page with greet.py ("PY, … B"); clicking it downloads greet.py with the uploaded contents. |
| Latest result | Pass (6927 ms) |
| Automated in | tests/e2e/22-lecture-resources.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pqqez04osr4qaiu30iakp` → `/learn/tb-res-course?page=36oknyx1ef2r` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-39-an-instructor-adds-a-file-to-a-page-in-the-builder-an-enrolled-learner-sees-it-under-downloads-in-the-player-and-downloads-it) |

### UI-40 A visitor chooses System, Light or Dark, also from the course player page; the choice is kept, applied before the page shows, and followed by the player at once

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-013 |
| Level / type | Browser / Positive |
| Steps | With the device in light mode open the home page, then switch the device to dark. Open the theme menu, choose Light, then Dark, and reload with the device light. On a 360 px screen choose System in the footer. As the learner open a course in the player with the site dark; choose Light in the player page's top bar; open the player's own theme menu and choose Dark; save Sepia as the player's theme the old way and reload; choose System in the player's menu and switch the device between light and dark. |
| Expected | System follows the device as it changes, with no cookie. Light and Dark are saved in the qademy-theme cookie and change the colours at once; after a reload the page is dark from the first paint (the script in <head> sets it; the server sends light) and shows the light logo. On a phone the theme menu is in the footer; System forgets the choice. The player is Midnight with the site dark. The player page's top bar has the theme menu, and choosing Light there turns the player light at once, without reloading it. The player's own theme menu offers System, Light and Dark (not the package's five themes), opens on the current choice, and choosing Dark there turns the player, the page around it and the top-bar menu dark, saved as the site theme; the menu closes and focus returns to its button. An old player theme (Sepia) is replaced by the site theme, and System in the player follows the device. |
| Latest result | Pass (16659 ms) |
| Automated in | tests/e2e/23-accessibility.test.mjs |
| Addresses visited | `/` → `/learn/working-with-restful-apis-in-python` → `/learn/working-with-restful-apis-in-python?page=api-welcome` |
| Evidence | 9 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-40-a-visitor-chooses-system-light-or-dark-also-from-the-course-player-page-the-choice-is-kept-applied-before-the-page-shows-and-followed-by-the-player-at-once) |

### UI-41 Keyboard users skip to the content, use the theme menu with the arrows and Escape, and Tab past the player's Prev on the first page

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-013 |
| Level / type | Browser / Positive |
| Steps | As the learner open My learning and press Tab, then Enter, then Tab. Focus the theme button: Down, Down, End, Down, Escape; then Enter, Up, Enter. Open a course in the player on its first page and go to the next. |
| Expected | The first Tab shows "Skip to main content" at the top; Enter moves focus to the main content and the next Tab stays there. Down opens the menu on the checked item (System); arrows and End move and wrap; Escape closes it and focus returns to the button; Enter chooses Dark. The focus ring is light teal in the dark theme. Prev on the first page is aria-disabled and out of the Tab order; on the second page it works again. |
| Latest result | Pass (6029 ms) |
| Automated in | tests/e2e/23-accessibility.test.mjs |
| Addresses visited | `/my-learning` → `/my-learning#main` → `/learn/working-with-restful-apis-in-python` → `/learn/working-with-restful-apis-in-python?page=api-welcome` → `/learn/working-with-restful-apis-in-python?page=api-m1-layers` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-41-keyboard-users-skip-to-the-content-use-the-theme-menu-with-the-arrows-and-escape-and-tab-past-the-players-prev-on-the-first-page) |

### UI-42 No WCAG 2.1 A or AA problems (axe-core) on the main pages of every role in both themes, and no sideways scrolling at 320 px

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-013, NFR-013, FR-ACC-007 |
| Level / type | Browser / Positive |
| Steps | In the light and the dark theme, run axe-core (WCAG 2.0 and 2.1, A and AA) on 18 pages: the home, catalog, course, log-in, sign-up and forgot-password pages; the learner's My learning, account, purchases and cart; the instructor's dashboard, payout details and a draft in the builder; the moderator's review, courses, users and a user's account; with the theme, Explore and account menus and the checkout open; and inside the course player. Then open the 18 pages 320 px wide, less the 15 px of a desktop scrollbar. |
| Expected | axe-core finds no problem anywhere, in either theme (contrast, names and labels, roles, landmarks and the rest). At 320 px, also with a scrollbar, no page scrolls sideways; wide tables scroll in their own box. |
| Latest result | Pass (85028 ms) |
| Automated in | tests/e2e/23-accessibility.test.mjs |
| Addresses visited | `/` → `/courses` → `/courses/working-with-restful-apis-in-python` → `/login` → `/signup` → `/forgot-password` → `/my-learning` → `/account` → `/purchases` → `/cart` → `/instructor` → `/instructor/payout` → `/instructor/courses/cmy5pr10v04oyr4qad51lap74` → `/admin/review` → `/admin/courses` → `/admin/categories` → `/admin` → `/` → `/courses/working-with-restful-apis-in-python` → `/learn/working-with-restful-apis-in-python` → `/learn/working-with-restful-apis-in-python?page=api-welcome` → `/` → `/courses` → `/courses/working-with-restful-apis-in-python` → `/login` → `/signup` → `/forgot-password` → `/my-learning` → `/account` → `/purchases` → `/cart` → `/instructor` → `/instructor/payout` → `/instructor/courses/cmy5pr10v04oyr4qad51lap74` → `/admin/review` → `/admin/courses` → `/admin/categories` → `/admin` → `/` → `/courses/working-with-restful-apis-in-python` → `/learn/working-with-restful-apis-in-python` → `/learn/working-with-restful-apis-in-python?page=api-welcome` → `/` → `/courses` → `/courses/working-with-restful-apis-in-python` → `/login` → `/signup` → `/forgot-password` → `/my-learning` → `/account` → `/purchases` → `/cart` → `/instructor` → `/instructor/payout` → `/instructor/courses/cmy5pr10v04oyr4qad51lap74` → `/admin/review` → `/admin/courses` → `/admin/categories` → `/admin` → `/purchases` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-42-no-wcag-21-a-or-aa-problems-axe-core-on-the-main-pages-of-every-role-in-both-themes-and-no-sideways-scrolling-at-320-px) |

### UI-43 An instructor uploads a video file to a page in the course builder; it uploads in pieces and its status shows, and a failed one can be removed

| Field | Value |
| --- | --- |
| Requirements | FR-INS-003 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the instructor, create a course; on its reading page choose "Upload a video file" and pick "Week 1 lecture.mp4" (9 MB, not a real video). Wait for its status; then click Remove video. |
| Expected | The page offers the upload under its video address. The file uploads in two pieces and the page is saved with /media/videos/<id>/master.m3u8 in place of the address field; the status says the video could not be processed, with the reason. Remove video brings the address field and the upload button back, saves the page without a video and removes the failed video. |
| Latest result | Pass (8951 ms) |
| Automated in | tests/e2e/24-video-upload.test.mjs |
| Addresses visited | `/instructor` → `/instructor/courses/cmy5ptg8p04par4qafd8g75os` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-43-an-instructor-uploads-a-video-file-to-a-page-in-the-course-builder-it-uploads-in-pieces-and-its-status-shows-and-a-failed-one-can-be-removed) |

### UI-44 A person chooses their notifications on the Account page, and unsubscribes from an email's link in one click, with undo

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-007 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the instructor, open Account › Notifications; untick "Your courses" by email, reload, tick it again. Send a course back, then, logged out, open the unsubscribe link from its email; click Undo. Open a broken unsubscribe link. |
| Expected | The table shows each topic with a box per channel and what is always sent. Each change saves at once and says so, and is still there after reloading. The link alone unsubscribes, naming the topic and the hidden address; Undo resubscribes. The broken link says it couldn't unsubscribe and points to Account › Notifications. |
| Latest result | Pass (6826 ms) |
| Automated in | tests/e2e/25-notification-prefs.test.mjs |
| Addresses visited | `/account#notifications` → `/unsubscribe?token=eyJ1IjoiY214bnc2YnpuMDAwNWtrcWEwOXUwcHh2byIsInQiOiJjb3Vyc2UtdXBkYXRlcyIsImV4cCI6MjExMzcyNzkzMzUzNn0.apFM6Bhcevk1h0LqQ8d5nByCnnFPcpYEJPmtw84uumk` → `/unsubscribe?token=broken` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-44-a-person-chooses-their-notifications-on-the-account-page-and-unsubscribes-from-an-emails-link-in-one-click-with-undo) |

### UI-92 An enrolled learner opens Q&A beside the player, asks a question about the page, and another learner answers and upvotes it

| Field | Value |
| --- | --- |
| Requirements | FR-COM-001 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as learner A, open the course in the player and press Q&A; ask a question with too short a title, then a proper one. As learner B, open the player with the question's link; upvote it and post an answer. As A, open Q&A again, switch to All pages and open the question. |
| Expected | The panel says there are no questions on the page yet. The short title is refused with the reason; the question is posted and shown. B's link opens the question in the panel; the upvote shows 1 and is pressed; the answer appears under it. A sees 1 upvote and 1 answer in the list, and the answer when the question is opened. No accessibility problems. |
| Latest result | Pass (8359 ms) |
| Automated in | tests/e2e/44-lecture-qa.test.mjs |
| Addresses visited | `/learn/tb-qa-course?page=tbqacoursep1` → `/learn/tb-qa-course?page=tbqacoursep1&question=cmy5q25dj05phr4qaf2dwty3j` → `/learn/tb-qa-course?page=tbqacoursep1` → `/learn/tb-qa-course?page=tbqacoursep2` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-92-an-enrolled-learner-opens-qa-beside-the-player-asks-a-question-about-the-page-and-another-learner-answers-and-upvotes-it) |

### UI-97 In Instructor › Q&A the instructor finds a question waiting, answers it and accepts a learner’s answer; the learner sees the accepted answer in the player

| Field | Value |
| --- | --- |
| Requirements | FR-INS-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the test instructor, open My courses › Questions to answer; open the question from UI-92; post an answer and accept B’s; go back to the list and open Answered. As learner A, open the page in the player and its Q&A. |
| Expected | The question is listed as Waiting for you with its course and page. It opens with B’s answer and a hint to accept one; after answering and accepting, B’s answer says Accepted answer, comes first and offers Remove accepted mark. Back in Q&A nothing is waiting, and under Answered the question has an accepted answer. A sees “✓ Accepted answer” on the question and first under it, with no Accept button. No accessibility problems. |
| Latest result | Pass (6704 ms) |
| Automated in | tests/e2e/44-lecture-qa.test.mjs |
| Addresses visited | `/instructor` → `/instructor/questions` → `/instructor/questions/cmy5q25dj05phr4qaf2dwty3j` → `/instructor/questions` → `/instructor/questions?filter=answered` → `/learn/tb-qa-course?page=tbqacoursep1` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-97-in-instructor--qa-the-instructor-finds-a-question-waiting-answers-it-and-accepts-a-learners-answer-the-learner-sees-the-accepted-answer-in-the-player) |

### UI-98 In Instructor › Coupons an instructor makes a coupon; a discount out of range is refused by the field

| Field | Value |
| --- | --- |
| Requirements | FR-INS-011, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as instructor Ann, open My courses › Coupons; choose a ₹499 course, a code, 95% and a last day; make it; change it to 25%; make it. |
| Expected | 95% is refused with "A percentage from 1 to 90."; 25% shows "Learners pay ₹375 instead of ₹499.", is saved and listed as running with 0 of 100 uses. No accessibility problems. |
| Latest result | Pass (3713 ms) |
| Automated in | tests/e2e/47-coupons.test.mjs |
| Addresses visited | `/instructor` → `/instructor/coupons` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-98-in-instructor--coupons-an-instructor-makes-a-coupon-a-discount-out-of-range-is-refused-by-the-field) |

### UI-99 A learner opens a coupon link, sees the lower price, and pays it; Purchases shows the coupon

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-005, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a new learner, open the course with ?coupon= the code from UI-98; remove it; apply another course's coupon; apply the code again and buy in the test checkout; open Purchases. |
| Expected | The coupon is applied: Buy for ₹375 instead of ₹499; removing it gives ₹499; the other coupon is refused with the reason; the checkout asks for ₹375 and the course opens; Purchases shows ₹375 and ₹124 off with the code. No accessibility problems. |
| Latest result | Pass (6286 ms) |
| Automated in | tests/e2e/47-coupons.test.mjs |
| Addresses visited | `/courses/tb-coupon-ann2?coupon=TB375M-UI` → `/learn/tb-coupon-ann2` → `/purchases` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-99-a-learner-opens-a-coupon-link-sees-the-lower-price-and-pays-it-purchases-shows-the-coupon) |

### UI-100 In Admin › Coupons and sales a finance admin sets up a sale for some categories and a platform coupon

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-007, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the finance admin, open Admin › Coupons and sales; fill in a sale with a last day before its first; correct it, choose one category and set it up; make a 15% platform coupon. |
| Expected | The last day is refused with its reason; the sale is listed as Running with its days and category; the coupon is listed as Running. No accessibility problems. |
| Latest result | Pass (4226 ms) |
| Automated in | tests/e2e/48-sales.test.mjs |
| Addresses visited | `/admin` → `/admin/coupons` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-100-in-admin--coupons-and-sales-a-finance-admin-sets-up-a-sale-for-some-categories-and-a-platform-coupon) |

### UI-101 A learner sees a sale price on a course card and the course page, and buys the course at it

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-007, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a learner, search for the course on sale from UI-100; open it; buy it in the test checkout. |
| Expected | The card and the course page show the sale price, the full price struck through, the percentage off and the sale's name and end; Buy for shows the sale price; the checkout asks for it and the course opens. No accessibility problems. |
| Latest result | Pass (4552 ms) |
| Automated in | tests/e2e/48-sales.test.mjs |
| Addresses visited | `/courses?category=tb-sal-topic` → `/courses/tb-sal-ui` → `/learn/tb-sal-ui` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-101-a-learner-sees-a-sale-price-on-a-course-card-and-the-course-page-and-buys-the-course-at-it) |

### UI-102 A learner reports someone's review from the course page

| Field | Value |
| --- | --- |
| Requirements | FR-COM-006, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a learner not enrolled, open the course's reviews; press Report on a review; send it without a reason; choose Spam or advertising, add details and send. |
| Expected | A reason is asked for; the report is sent and the page thanks them; it is kept with its details. No accessibility problems. |
| Latest result | Pass (3116 ms) |
| Automated in | tests/e2e/49-moderation.test.mjs |
| Addresses visited | `/courses/tb-mod-course#reviews` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-102-a-learner-reports-someones-review-from-the-course-page) |

### UI-103 A moderator hides a reported review in Admin › Reported content, and its author sees why

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-005, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the content moderator, open Admin › Reported content; hide the review from UI-102 with a reason and a note; open Hidden; then, as the review's author, open the course's reviews. |
| Expected | The review is shown with its report and details; once hidden it is listed under Hidden with Restore; its author sees that a moderator hid it, and why. No accessibility problems. |
| Latest result | Pass (5753 ms) |
| Automated in | tests/e2e/49-moderation.test.mjs |
| Addresses visited | `/admin` → `/admin/moderation` → `/courses/tb-mod-course#reviews` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-103-a-moderator-hides-a-reported-review-in-admin--reported-content-and-its-author-sees-why) |

### UI-104 An instructor sends an announcement in Instructor › Announcements

| Field | Value |
| --- | --- |
| Requirements | FR-INS-015, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the instructor, open Instructor › Announcements; send a too-short one; then a real one to the course's 3 learners. |
| Expected | The course, its learners and the week's count are shown; the short title and message are refused, saying why; the announcement is sent, listed, and the week's limit is shown. No accessibility problems. |
| Latest result | Pass (3967 ms) |
| Automated in | tests/e2e/50-announcements.test.mjs |
| Addresses visited | `/instructor` → `/instructor/announcements` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-104-an-instructor-sends-an-announcement-in-instructor--announcements) |

### UI-125 An instructor reads a long announcement in full and deletes it in Instructor › Announcements

| Field | Value |
| --- | --- |
| Requirements | FR-INS-015, NFR-013 |
| Level / type | Browser / Positive |
| Steps | As the instructor, open the course's announcements with a 12-line one among them; Read all; Delete, Keep it, then Delete and confirm; reload. |
| Expected | The long one shows 4 lines and Read all, which shows every line; short ones have no such button. Deleting asks first, says it is done, and the announcement is gone, also after a reload; the others stay. No accessibility problems. |
| Latest result | Pass (4245 ms) |
| Automated in | tests/e2e/50-announcements.test.mjs |
| Addresses visited | `/instructor/announcements?course=tb-ann-course` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-125-an-instructor-reads-a-long-announcement-in-full-and-deletes-it-in-instructor--announcements) |

### UI-105 A learner reads the course's announcements on its page

| Field | Value |
| --- | --- |
| Requirements | FR-COM-003, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as an enrolled learner, open the course page at #announcements. |
| Expected | The announcements are shown newest first, each with its title, the instructor's name, the date and the message. No accessibility problems. |
| Latest result | Pass (2344 ms) |
| Automated in | tests/e2e/50-announcements.test.mjs |
| Addresses visited | `/courses/tb-ann-course#announcements` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-105-a-learner-reads-the-courses-announcements-on-its-page) |

### UI-106 The bell in the header shows the unread count and the latest notifications; opening one goes to it and reads it

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-003, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a learner with 3 unread notifications, open a page; hover the bell; open one. |
| Expected | The bell says 3 unread; its panel lists the latest, the unread ones marked, with See all notifications; the notification's page opens and the bell says 2 unread. No accessibility problems. |
| Latest result | Pass (4104 ms) |
| Automated in | tests/e2e/51-notifications.test.mjs |
| Addresses visited | `/courses` → `/purchases` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-106-the-bell-in-the-header-shows-the-unread-count-and-the-latest-notifications-opening-one-goes-to-it-and-reads-it) |

### UI-107 The Notifications page lists them, newest first, and marks them read or deletes them

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-003, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open Notifications; mark one as read; delete another; mark all as read; show the unread ones. |
| Expected | The unread ones are marked New; the Unread count and the bell follow each change; after Mark all as read nothing is unread. No accessibility problems. |
| Latest result | Pass (3714 ms) |
| Automated in | tests/e2e/51-notifications.test.mjs |
| Addresses visited | `/notifications` → `/notifications?show=unread` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-107-the-notifications-page-lists-them-newest-first-and-marks-them-read-or-deletes-them) |

### UI-108 An instructor replies to a review in Instructor › Reviews

| Field | Value |
| --- | --- |
| Requirements | FR-INS-014, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the instructor, open Reviews from My courses; reply to a review with nothing, then with a message. |
| Expected | The reviews without a reply come first, with how many; an empty reply is refused, saying why; the reply shows under the review and the count drops. No accessibility problems. |
| Latest result | Pass (4202 ms) |
| Automated in | tests/e2e/52-review-replies.test.mjs |
| Addresses visited | `/instructor` → `/instructor/reviews` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-108-an-instructor-replies-to-a-review-in-instructor--reviews) |

### UI-109 A learner sees the instructor's reply under a review on the course page, and can report it

| Field | Value |
| --- | --- |
| Requirements | FR-INS-014, FR-COM-006, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a learner, open the course page at a review the instructor replied to; press Report on the reply. |
| Expected | The reply shows under the review with the instructor's name; Report opens the form with the reasons. No accessibility problems. |
| Latest result | Pass (3100 ms) |
| Automated in | tests/e2e/52-review-replies.test.mjs |
| Addresses visited | `/courses/tb-rpl-course#review-cmy5q52dp000568qal49k53qf` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-109-a-learner-sees-the-instructors-reply-under-a-review-on-the-course-page-and-can-report-it) |

### UI-110 A learner saves courses with the heart and on the course page, then buys or removes them from the Wishlist page

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-006, FR-DSC-007, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a learner, press the heart on a catalog card; open a bestselling course and press Add to wishlist; open Wishlist from the header; add one to the cart and remove the other. |
| Expected | The heart is pressed and the change is announced; the course page shows the Bestseller badge and On your wishlist; the Wishlist page lists both, newest first; one is In your cart and the other is gone. No accessibility problems. |
| Latest result | Pass (6264 ms) |
| Automated in | tests/e2e/53-wishlist-home.test.mjs |
| Addresses visited | `/courses?category=tb-hom-category` → `/courses/tb-hom-paid` → `/wishlist` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-110-a-learner-saves-courses-with-the-heart-and-on-the-course-page-then-buys-or-removes-them-from-the-wishlist-page) |

### UI-111 The home page shows rows of real courses, and a guest's heart goes to Log in

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-007, FR-DSC-006, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a guest, open the home page; press the heart on a course card. |
| Expected | Trending courses, Bestsellers and New courses show real courses, with the category tabs; the heart goes to Log in, coming back to the home page. No accessibility problems. |
| Latest result | Pass (3462 ms) |
| Automated in | tests/e2e/53-wishlist-home.test.mjs |
| Addresses visited | `/` → `/login?next=%2F` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-111-the-home-page-shows-rows-of-real-courses-and-a-guests-heart-goes-to-log-in) |

### UI-112 A learner archives a course in My learning and moves it back

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-005, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a learner, press Archive on a course in My learning; open Archived; press Move back. |
| Expected | It says the course is archived, the card leaves and Archived (1) appears; Archived lists it; Move back empties Archived. No accessibility problems. |
| Latest result | Pass (4504 ms) |
| Automated in | tests/e2e/54-archive-linkedin.test.mjs |
| Addresses visited | `/my-learning` → `/my-learning?view=archived` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-112-a-learner-archives-a-course-in-my-learning-and-moves-it-back) |

### UI-113 A learner shares their certificate on LinkedIn from My learning; others don't see the buttons

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-003, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the learner, press Share on LinkedIn on a completed course in My learning; then open the certificate as a visitor. |
| Expected | The certificate page opens at Share it on LinkedIn, with Add to LinkedIn profile and Share in a post, opening in a new tab, and a preview title for LinkedIn; a visitor sees the certificate without them. No accessibility problems. |
| Latest result | Pass (4339 ms) |
| Automated in | tests/e2e/54-archive-linkedin.test.mjs |
| Addresses visited | `/my-learning` → `/certificates/8FJ0-5Z3W-31H9#share` → `/certificates/8FJ0-5Z3W-31H9` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-113-a-learner-shares-their-certificate-on-linkedin-from-my-learning-others-dont-see-the-buttons) |

### UI-114 An instructor reads a course's analytics: completion, where learners stop and quiz results

| Field | Value |
| --- | --- |
| Requirements | FR-INS-018, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the instructor, open Analytics and choose the course. |
| Expected | Each course's learners and completion; for the course, each page's reach with the biggest drops marked and named, and the quiz's results with question 2 hardest. No accessibility problems. |
| Latest result | Pass (3515 ms) |
| Automated in | tests/e2e/55-analytics.test.mjs |
| Addresses visited | `/instructor/analytics` → `/instructor/analytics?period=30d&course=tb-anl-course` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-114-an-instructor-reads-a-courses-analytics-completion-where-learners-stop-and-quiz-results) |

### UI-115 A finance admin reads the admin dashboard for a month they choose; a moderator sees it without the money

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-008, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a finance admin, open Admin › Dashboard and show May 2018; then open it as a content moderator. |
| Expected | The month's tiles, charts (revenue included) and top courses; the moderator sees the counts, told revenue is for finance and super admins, and no revenue chart. No accessibility problems. |
| Latest result | Pass (5812 ms) |
| Automated in | tests/e2e/55-analytics.test.mjs |
| Addresses visited | `/admin` → `/admin/dashboard` → `/admin/dashboard?period=custom&from=2018-05-01&to=2018-05-31` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-115-a-finance-admin-reads-the-admin-dashboard-for-a-month-they-choose-a-moderator-sees-it-without-the-money) |

### UI-126 A learner sets a weekly goal in My learning, sees the week, changes it and removes it

| Field | Value |
| --- | --- |
| Requirements | FR-DSH-004, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, press Set a weekly goal, choose Every day and save; change it to 1 day; reload; at 320 px, open it again and remove it. |
| Expected | The keyboard goes to the choice, which suggests 3 days. The card shows the days learned of 7, then that the goal is reached, also after a reload; removing it brings back Set a weekly goal. No sideways scroll at 320 px and no accessibility problems. |
| Latest result | Pass (5890 ms) |
| Automated in | tests/e2e/64-learning-goals.test.mjs |
| Addresses visited | `/my-learning` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-126-a-learner-sets-a-weekly-goal-in-my-learning-sees-the-week-changes-it-and-removes-it) |

### UI-127 A learner subscribes, starts a course, cancels, and sees it close when the paid time ends

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008, FR-PAY-009, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, go from a course to the subscription, pay for a month with the test checkout, start the course, cancel at 320 px, let the period end, and open My learning and Purchases. |
| Expected | Each page says until when the courses are open and that nothing renews by itself. After the end the course says Subscribe again. No sideways scroll and no accessibility problems. |
| Latest result | Pass (12602 ms) |
| Automated in | tests/e2e/65-subscriptions.test.mjs |
| Addresses visited | `/courses/tb-sub-a` → `/subscribe` → `/courses/tb-sub-a` → `/learn/tb-sub-a` → `/courses/tb-sub-a` → `/subscribe` → `/my-learning` → `/purchases` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-127-a-learner-subscribes-starts-a-course-cancels-and-sees-it-close-when-the-paid-time-ends) |

### UI-128 An instructor opts a course in and sees what learning earned; finance sets the prices

| Field | Value |
| --- | --- |
| Requirements | FR-INS-012, FR-PAY-008, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, tick In the subscription for a course, reload, open Earnings; as finance, give an annual price that is too high, correct it and save. |
| Expected | The choice is saved at once and after a reload. Earnings lists month, course, learning days and amount. The wrong price is refused with a reason. No sideways scroll at 320 px and no accessibility problems. |
| Latest result | Pass (9707 ms) |
| Automated in | tests/e2e/65-subscriptions.test.mjs |
| Addresses visited | `/instructor/programs` → `/instructor/earnings` → `/admin/subscriptions` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-128-an-instructor-opts-a-course-in-and-sees-what-learning-earned-finance-sets-the-prices) |

### UI-129 A learner buys a course as a gift, corrects the address and finds it in Purchases

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-010, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, choose Buy as a gift, send the empty form, one’s own address, then a right one; pay with the test checkout; send it again to another address from Gifts; open Purchases. |
| Expected | Each mistake is shown at its field. The checkout and Purchases say it is a gift. No sideways scroll at 320 px and no accessibility problems. |
| Latest result | Pass (8633 ms) |
| Automated in | tests/e2e/66-gifts.test.mjs |
| Addresses visited | `/courses/tb-gift-a` → `/courses/tb-gift-a/gift` → `/gifts` → `/purchases` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-129-a-learner-buys-a-course-as-a-gift-corrects-the-address-and-finds-it-in-purchases) |

### UI-130 The person given a course opens the link, accepts the gift and starts learning

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-010, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open the link signed out at 320 px, then signed in; accept it; open the link again, and a wrong one. |
| Expected | Signed out, it offers an account or log-in and comes back to the gift. Opening the page accepts nothing; the button does and opens the course. No sideways scroll and no accessibility problems. |
| Latest result | Pass (9210 ms) |
| Automated in | tests/e2e/66-gifts.test.mjs |
| Addresses visited | `/gifts/428hCtU8WT7GNoIULGwJOIZXM1djRV6K09Ul-k09qMU` → `/learn/tb-gift-b` → `/gifts/428hCtU8WT7GNoIULGwJOIZXM1djRV6K09Ul-k09qMU` → `/gifts/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-130-the-person-given-a-course-opens-the-link-accepts-the-gift-and-starts-learning) |

### UI-131 Finance adds a region, corrects a price and removes it

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-013, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, save an empty region, choose a country, lower every price by 60%, give one that isn’t lower, correct it and save; change and remove it at 320 px. |
| Expected | Each mistake is shown at its part. The region is listed with its prices. No sideways scroll and no accessibility problems. |
| Latest result | Pass (5067 ms) |
| Automated in | tests/e2e/67-regional-prices.test.mjs |
| Addresses visited | `/admin` → `/admin/regional-prices` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-131-finance-adds-a-region-corrects-a-price-and-removes-it) |

### UI-132 A learner sees and pays the price of their country

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-013, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a learner in a region, open a course, buy it with the test checkout and open Purchases; as finance, open Transactions. |
| Expected | The course page has the regional price only and says whose it is; the same amount is paid. Transactions has the country and the usual price. |
| Latest result | Pass (6992 ms) |
| Automated in | tests/e2e/67-regional-prices.test.mjs |
| Addresses visited | `/courses/tb-rgn-a` → `/learn/tb-rgn-a` → `/purchases` → `/admin/transactions?q=tb-rgn-viewer-my5qcc2f-cdf4%40qademy.test` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-132-a-learner-sees-and-pays-the-price-of-their-country) |

### UI-133 A manager sets up a company, buys seats and invites someone

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-012, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, choose Buy for a team on a course page, give the company’s name, choose seats in two courses, pay with the test checkout, invite someone, give a course and take it back; also at 320 px. |
| Expected | Mistakes are shown at their field, the total follows the seats, and the team page shows seats and people. No sideways scroll and no accessibility problems. |
| Latest result | Pass (7858 ms) |
| Automated in | tests/e2e/68-team-seats.test.mjs |
| Addresses visited | `/courses/tb-team-a` → `/business/buy?course=tb-team-a` → `/business` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-133-a-manager-sets-up-a-company-buys-seats-and-invites-someone) |

### UI-134 An employee joins from the invitation, and the manager sees their progress

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-012, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open the invitation, join, start the course, and open the team page as the manager. |
| Expected | The invitation says what the company sees. The course is in My learning, and the manager sees 50% and can’t take the seat back. |
| Latest result | Pass (9203 ms) |
| Automated in | tests/e2e/68-team-seats.test.mjs |
| Addresses visited | `/business/join/NQKtGkxznfkfNEEuyZNupFHz3QnZAi1hS6JK28bo4TQ` → `/my-learning` → `/business` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-134-an-employee-joins-from-the-invitation-and-the-manager-sees-their-progress) |

### UI-135 An instructor uploads subtitles in three languages

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, choose a wrong file, two files named for their language and one that isn’t, give it a language that isn’t listed, download one and remove one; look at 320 px. |
| Expected | The language is read from the file name, the problems are said, and the draft keeps the three. No accessibility problems. |
| Latest result | Pass (6975 ms) |
| Automated in | tests/e2e/69-subtitles.test.mjs |
| Addresses visited | `/instructor/courses/cmy5qddi206kmr4qa5ykiy3jh` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-135-an-instructor-uploads-subtitles-in-three-languages) |

### UI-136 A learner finds a course by its subtitles and watches with them

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, FR-LRN-001, FR-LRN-010, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, filter the catalog by Hindi subtitles, open the course, choose Hindi in the player and open the transcript; open a video without Hindi and come back. |
| Expected | The course page lists the languages. The subtitles and the transcript are in Hindi, and the choice is kept from video to video. |
| Latest result | Pass (14229 ms) |
| Automated in | tests/e2e/69-subtitles.test.mjs |
| Addresses visited | `/courses?sub=tb-sub-courses&languages=all` → `/courses?sub=tb-sub-courses&subtitles=hi&languages=all` → `/courses/tb-sub-course` → `/learn/tb-sub-course?page=tbsubpageopn` → `/learn/tb-sub-course?page=tbsubpagecls` → `/learn/tb-sub-course?page=tbsubpageopn` → `/learn/tb-sub-course?page=tbsubpagecls` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-136-a-learner-finds-a-course-by-its-subtitles-and-watches-with-them) |

### UI-137 A super admin lands on Admin after logging in, and opens it from the account menu

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-001, FR-ACC-002, FR-ACC-006, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, log in as a super admin; open Log in again; open the account menu and choose Admin. Log in on the way to Courses, as a support admin, and with LinkedIn as a new super admin. |
| Expected | The super admin lands on the Admin page with all its options, and Admin in the menu, in place of Admin dashboard, opens it. The page someone was going to still wins, and other staff land on My learning. A new super admin must turn on two-step sign-in first. |
| Latest result | Pass (16771 ms) |
| Automated in | tests/e2e/70-admin-landing.test.mjs |
| Addresses visited | `/login` → `/login/two-step` → `/admin` → `/` → `/admin` → `/login?next=/courses` → `/login/two-step?next=%2Fcourses` → `/courses` → `/login` → `/login/two-step` → `/my-learning` → `/login` → `/auth/oauth/test/authorize?provider=linkedin&state=L7Y0TQMVx2nP0vhEk01yD0QHXnZkGlz4&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Foauth%2Flinkedin%2Fcallback` → `/account?two-step=required#two-step` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-137-a-super-admin-lands-on-admin-after-logging-in-and-opens-it-from-the-account-menu) |

### UI-138 Delete all on the Notifications page asks first, then empties the list

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-003, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome at 360 px, as a super admin with 22 notifications, choose Delete all, then Keep them; choose it again and confirm; reload. |
| Expected | It says how many are unread and that they can’t be got back. Keep them deletes nothing. Confirming empties the list and the bell. No accessibility problems. |
| Latest result | Pass (3284 ms) |
| Automated in | tests/e2e/51-notifications.test.mjs |
| Addresses visited | `/notifications` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-138-delete-all-on-the-notifications-page-asks-first-then-empties-the-list) |

### UI-139 A learner sees recommended courses on My learning and the home page

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-008, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open My learning as a new learner; with an interest and a course begun, open it again, Archived and the home page, also at 360 px; open a suggestion; look as a guest. |
| Expected | The new learner is asked for interests. Then each suggestion says why, on both pages but not under Archived or for guests. It fits a phone, with no accessibility problems. |
| Latest result | Pass (9713 ms) |
| Automated in | tests/e2e/71-recommendations.test.mjs |
| Addresses visited | `/my-learning` → `/account#profile` → `/my-learning` → `/my-learning?view=archived` → `/` → `/courses/tb-rec-weave-2` → `/` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-139-a-learner-sees-recommended-courses-on-my-learning-and-the-home-page) |

### UI-140 A learner sees their streak, points and badges, and joins and leaves the leaderboard

| Field | Value |
| --- | --- |
| Requirements | FR-COM-005, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open My learning, then Achievements; join the leaderboard with the keyboard; look at 320 px; leave; open Notifications. |
| Expected | The card and page agree; badges show the day earned or how far along; joining lists the learner; it fits a phone, with no accessibility problems. |
| Latest result | Pass (6310 ms) |
| Automated in | tests/e2e/72-achievements.test.mjs |
| Addresses visited | `/my-learning` → `/achievements` → `/notifications` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-140-a-learner-sees-their-streak-points-and-badges-and-joins-and-leaves-the-leaderboard) |

### UI-141 A content moderator makes a learning path, puts its courses in order and deletes it

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-004, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open Admin, then Learning paths; add a path, saving first without courses; move a course up; save; look at 320 px; open it; delete it; as a super admin, open the audit log. |
| Expected | The address follows the title; the missing courses are explained; the page has the courses in order; the audit log shows it; no accessibility problems. |
| Latest result | Pass (8186 ms) |
| Automated in | tests/e2e/73-learning-paths.test.mjs |
| Addresses visited | `/admin` → `/admin/learning-paths` → `/paths/tb-lpa-web-developer` → `/admin/learning-paths` → `/admin/audit` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-141-a-content-moderator-makes-a-learning-path-puts-its-courses-in-order-and-deletes-it) |

### UI-142 A learner follows a path and earns its combined certificate

| Field | Value |
| --- | --- |
| Requirements | FR-CRT-004, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open Learning paths with one course completed, then the path, also at 320 px; open its other course and complete it; open My learning and the certificate. |
| Expected | Progress shows 1 of 2; the course page links to the path; My learning has the certificate, whose page lists both courses; no accessibility problems. |
| Latest result | Pass (7042 ms) |
| Automated in | tests/e2e/73-learning-paths.test.mjs |
| Addresses visited | `/paths` → `/paths/tb-lpa-ui` → `/courses/tb-lpa-a` → `/my-learning` → `/certificates/1EHB-V0KW-4B6V` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-142-a-learner-follows-a-path-and-earns-its-combined-certificate) |

### UI-143 A support admin writes a newsletter, tests it and sends it

| Field | Value |
| --- | --- |
| Requirements | FR-NOT-005, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open Admin, then Newsletters; write one, saving first without text; choose a subject and a country; send a test; send it, also looking at 320 px. |
| Expected | The number of people follows the choices; it asks once more; it is then listed as sent and arrives; no accessibility problems. |
| Latest result | Pass (8332 ms) |
| Automated in | tests/e2e/74-newsletters.test.mjs |
| Addresses visited | `/admin` → `/admin/newsletters` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-143-a-support-admin-writes-a-newsletter-tests-it-and-sends-it) |

### UI-144 Two learners start, join and use a study group

| Field | Value |
| --- | --- |
| Requirements | FR-COM-004, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, start a group from the course page with a plan, write in it; join as a second learner, answer, report a message, look at 320 px and My learning; remove the second learner and leave. |
| Expected | Each sees the other’s messages without reloading, and everyone’s progress; the last one out ends the group; no accessibility problems. |
| Latest result | Pass (28740 ms) |
| Automated in | tests/e2e/75-study-groups.test.mjs |
| Addresses visited | `/courses/tb-sgr-course` → `/courses/tb-sgr-course/study-groups` → `/study-groups/cmy5qgkyd06t5r4qa5jmplpfn` → `/courses/tb-sgr-course/study-groups` → `/study-groups/cmy5qgkyd06t5r4qa5jmplpfn` → `/my-learning` → `/study-groups/cmy5qgkyd06t5r4qa5jmplpfn` → `/courses/tb-sgr-course/study-groups` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-144-two-learners-start-join-and-use-a-study-group) |

### UI-145 Someone joins, shares a link, earns a commission and is suspended

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-011, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, join from the footer, make a link and copy one from a course page, also at 320 px; follow it as a learner and buy; see the commission and payout details; suspend as finance. |
| Expected | The link opens the course and the sale is in the affiliate’s earnings; finance sees it; the affiliate sees why the links are suspended; no accessibility problems. |
| Latest result | Pass (17865 ms) |
| Automated in | tests/e2e/76-affiliates.test.mjs |
| Addresses visited | `/` → `/affiliate` → `/courses/tb-aff-ann` → `/affiliate` → `/instructor/earnings#commissions` → `/instructor/payout` → `/admin` → `/admin/affiliates` → `/affiliate` |
| Evidence | 10 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-145-someone-joins-shares-a-link-earns-a-commission-and-is-suspended) |

### UI-146 A visitor chooses their cookies, and changes them later

| Field | Value |
| --- | --- |
| Requirements | NFR-005, NFR-012, FR-PAY-011 |
| Level / type | Browser / Positive |
| Steps | In Chrome, come by a partner’s link, use the banner and Cookie settings, also at 320 px and by keyboard; open a promo video on YouTube; turn the cookies off again from the footer. |
| Expected | Nothing optional is kept or loaded before a choice; accepting and refusing take one click each; the banner covers nothing for good; no accessibility problems. |
| Latest result | Pass (16312 ms) |
| Automated in | tests/e2e/77-cookie-consent.test.mjs |
| Addresses visited | `/courses/tb-ckc-course?ref=cmy5qhvna06y1r4qai1g0xzz0` → `/courses/tb-ckc-course` → `/cookies` → `/courses/tb-ckc-course` → `/cookies` → `/login` → `/` → `/courses/tb-ckc-course` → `/` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-146-a-visitor-chooses-their-cookies-and-changes-them-later) |

### UI-147 A lesson with a YouTube video asks before it loads

| Field | Value |
| --- | --- |
| Requirements | NFR-005, FR-LRN-001 |
| Level / type | Browser / Positive |
| Steps | In the course player, open the lesson with YouTube off, show the video once, open it again, and allow YouTube. |
| Expected | Nothing goes to YouTube until the learner shows the video or allows such videos; Qademy’s own videos never ask. |
| Latest result | Pass (12352 ms) |
| Automated in | tests/e2e/18-video-player.test.mjs |
| Addresses visited | `/learn/tb-vid-player?page=sbuzdvgj078v` → `/learn/tb-vid-player?page=6b9a4su2xulv` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-147-a-lesson-with-a-youtube-video-asks-before-it-loads) |

### UI-149 Code in a lesson runs as before, but can’t reach the learner’s account

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | Browser / Negative |
| Steps | In a Python lesson run ordinary programs (output, an error, input, packages), then one that asks the API for the learner’s account and looks at the page, storage and cookies; do the same in Try it boxes; run SQL and C examples. |
| Expected | Ordinary programs work; every attempt to reach Qademy is refused. |
| Latest result | Pass (44262 ms) |
| Automated in | tests/e2e/79-security.test.mjs |
| Addresses visited | `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/learn/python-essentials-1?page=p1-m1-interpreter` → `/learn/python-for-testing-2` → `/learn/python-for-testing-2?page=pt2-welcome` → `/learn/python-for-testing-2?page=pt2-m5-first` → `/learn/python-for-testing-2?page=pt2-m2-first` → `/learn/c-essentials-2` → `/learn/c-essentials-2?page=c2-welcome` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-149-code-in-a-lesson-runs-as-before-but-cant-reach-the-learners-account) |

### UI-150 A log-in link can’t send someone to another site

| Field | Value |
| --- | --- |
| Requirements | NFR-004 |
| Level / type | Browser / Negative |
| Steps | Open /login?next= with a tab hidden before another site’s address, signed in, and then logging in. |
| Expected | The browser stays on Qademy and never asks for the other site. |
| Latest result | Pass (4873 ms) |
| Automated in | tests/e2e/79-security.test.mjs |
| Addresses visited | `/my-learning` → `/login?next=%2F%09%2Fevil.example%2Fx` → `/my-learning` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-150-a-log-in-link-cant-send-someone-to-another-site) |

### UI-153 The other pages of visitors and learners meet WCAG 2.1 A and AA

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Browser / Positive |
| Steps | On 15 more pages, in both themes, run axe-core, count main headings and compare titles; then narrow to 320 px and widen the text spacing. |
| Expected | No problem anywhere; one main heading and an own title on each page; nothing scrolls sideways. |
| Latest result | Pass (52902 ms) |
| Automated in | tests/e2e/82-wcag.test.mjs |
| Addresses visited | `/paths` → `/subscribe` → `/sitemap` → `/cookies` → `/privacy` → `/terms` → `/currency` → `/business` → `/affiliate/terms` → `/no-such-page` → `/paths` → `/subscribe` → `/sitemap` → `/cookies` → `/privacy` → `/terms` → `/currency` → `/business` → `/affiliate/terms` → `/no-such-page` → `/` → `/wishlist` → `/cart` → `/notifications` → `/achievements` → `/affiliate` → `/gifts` → `/` → `/wishlist` → `/cart` → `/notifications` → `/achievements` → `/affiliate` → `/gifts` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-153-the-other-pages-of-visitors-and-learners-meet-wcag-21-a-and-aa) |

### UI-154 The other pages of instructors and Admin meet WCAG 2.1 A and AA

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Browser / Positive |
| Steps | The same checks on 11 pages of Instructor and Admin. |
| Expected | No problem anywhere; one main heading and an own title on each page; nothing scrolls sideways. |
| Latest result | Pass (29883 ms) |
| Automated in | tests/e2e/82-wcag.test.mjs |
| Addresses visited | `/instructor/questions` → `/instructor/submissions` → `/instructor/announcements` → `/instructor/coupons` → `/instructor/verification` → `/instructor/questions` → `/instructor/submissions` → `/instructor/announcements` → `/instructor/coupons` → `/instructor/verification` → `/admin` → `/admin/audit` → `/admin/transactions` → `/admin/learning-paths` → `/admin/payouts` → `/admin/coupons` → `/admin` → `/admin/audit` → `/admin/transactions` → `/admin/learning-paths` → `/admin/payouts` → `/admin/coupons` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-154-the-other-pages-of-instructors-and-admin-meet-wcag-21-a-and-aa) |

### UI-155 A wrong address shows the site’s own page

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Browser / Positive |
| Steps | Open an address that does not exist, and a course that does not exist. |
| Expected | Status 404; the title and heading say the page was not found; the header, a main part and links to go on are there. |
| Latest result | Pass (3045 ms) |
| Automated in | tests/e2e/82-wcag.test.mjs |
| Addresses visited | `/no-such-page` → `/courses/no-such-course` → `/courses` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-155-a-wrong-address-shows-the-sites-own-page) |

### UI-156 The suggestions on the log-in page can be paused

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Browser / Positive |
| Steps | Watch the suggestions change, pause them with the keyboard, and wait; then ask the device for less motion. |
| Expected | They stay still while paused, and start paused when less motion is asked for. |
| Latest result | Pass (10224 ms) |
| Automated in | tests/e2e/82-wcag.test.mjs |
| Addresses visited | `/login` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-156-the-suggestions-on-the-log-in-page-can-be-paused) |

### UI-157 The course player’s quiz and code work by keyboard and screen reader

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Browser / Positive |
| Steps | Start a quiz, go to the next question and back; put a long line of code on the page. |
| Expected | Prev is disabled on the first question only; the question has a main heading; code that scrolls is a Tab stop, short code is not. |
| Latest result | Pass (3662 ms) |
| Automated in | tests/e2e/82-wcag.test.mjs |
| Addresses visited | `/learn/c-essentials-1?page=c1-final-test` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-157-the-course-players-quiz-and-code-work-by-keyboard-and-screen-reader) |

### UI-158 The course builder’s errors and scrolling boxes work by keyboard and screen reader

| Field | Value |
| --- | --- |
| Requirements | NFR-012 |
| Level / type | Browser / Positive |
| Steps | Type a video address that can’t be used; look at the preview; open a course in review. |
| Expected | The error belongs to its field and goes with it; the preview and the course details are Tab stops; no accessibility problems. |
| Latest result | Pass (3883 ms) |
| Automated in | tests/e2e/82-wcag.test.mjs |
| Addresses visited | `/instructor/courses/cmy5qk4kp070or4qa0r30qisz` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-158-the-course-builders-errors-and-scrolling-boxes-work-by-keyboard-and-screen-reader) |

### UI-166 An instructor writes a course’s title and description in Hindi

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, FR-INS-005, NFR-012 |
| Level / type | Browser / Positive |
| Steps | In the course builder open “Details in हिन्दी”; write a subtitle, then the title, the description and an outcome; reload; check for accessibility. |
| Expected | Without a title the checklist asks for one; the details are saved without blank lines; no accessibility problems. |
| Latest result | Pass (6697 ms) |
| Automated in | tests/e2e/85-course-translations.test.mjs |
| Addresses visited | `/instructor/courses/cmy5qplx00723r4qavvkb4waa` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-166-an-instructor-writes-a-courses-title-and-description-in-hindi) |

### UI-167 The course player is in the reader’s language, the course in its own

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Preview a course whose titles, questions and options are words the player uses too (Output, Next, Run); choose Hindi; read a page with code and checks; take the quiz, leaving a question, and review it. |
| Expected | Every button, label and message of the player is in Hindi and nothing of the course is changed; the clock and the question about unanswered questions too; the page settles; no accessibility problems. |
| Latest result | Pass (4332 ms) |
| Automated in | tests/e2e/85-course-translations.test.mjs |
| Addresses visited | `/course-preview/cmy5qpunh072jr4qafi61rnyi/index.html` → `/course-preview/cmy5qpunh072jr4qafi61rnyi/index.html#tbctrplay001` → `/course-preview/cmy5qpunh072jr4qafi61rnyi/index.html#tbctrplay002` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-167-the-course-player-is-in-the-readers-language-the-course-in-its-own) |

### UI-168 An instructor adds automatic captions and corrects them

| Field | Value |
| --- | --- |
| Requirements | FR-INS-008, FR-ADV-008, NFR-012 |
| Level / type | Browser / Positive |
| Steps | In the course builder press “Add these captions”, then “Correct the lines”; change a line, add one with a wrong time, correct it and save; open the preview. |
| Expected | The wrong time is named; the corrected lines are saved as the page’s subtitles and show in the player; no accessibility problems. |
| Latest result | Pass (7788 ms) |
| Automated in | tests/e2e/86-auto-captions.test.mjs |
| Addresses visited | `/instructor/courses/cmy5qpzf9072pr4qa3w4dhopi` → `/course-preview/cmy5qpzf9072pr4qa3w4dhopi/index.html` → `/course-preview/cmy5qpzf9072pr4qa3w4dhopi/index.html#tbcappage001` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-168-an-instructor-adds-automatic-captions-and-corrects-them) |

### UI-171 An instructor reviews practice and approves it

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-003, NFR-012 |
| Level / type | Browser / Positive |
| Steps | On “Summaries and practice” have practice written, correct a flashcard, and approve all. |
| Expected | Each item says whether learners see it; no accessibility problems. |
| Latest result | Pass (6538 ms) |
| Automated in | tests/e2e/88-ai-study.test.mjs |
| Addresses visited | `/instructor/study-aids/tb-ais-course` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-171-an-instructor-reviews-practice-and-approves-it) |

### UI-172 A learner practises, asks the tutor, and opens the source

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-001, FR-ADV-002, FR-ADV-003, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Beside a lesson answer a question and turn a card; ask the tutor; press the source. |
| Expected | The answer names the lecture and time; pressing it opens the video there with its summary below; no accessibility problems. |
| Latest result | Pass (4647 ms) |
| Automated in | tests/e2e/88-ai-study.test.mjs |
| Addresses visited | `/learn/tb-ais-course?page=tbaispage002` → `/learn/tb-ais-course?page=tbaispage001` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-172-a-learner-practises-asks-the-tutor-and-opens-the-source) |

### UI-173 An instructor schedules a webinar and changes it

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-004, NFR-012 |
| Level / type | Browser / Positive |
| Steps | On “Live classes” send the form empty, then filled; change how long it lasts. |
| Expected | What is missing is named; the webinar is listed; no accessibility problems. |
| Latest result | Pass (3304 ms) |
| Automated in | tests/e2e/89-live-classes.test.mjs |
| Addresses visited | `/instructor/live` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-173-an-instructor-schedules-a-webinar-and-changes-it) |

### UI-174 Someone takes a place in a webinar and goes in

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-004, NFR-012 |
| Level / type | Browser / Positive |
| Steps | From the course page open the webinar, take a place, and go in when it opens; look at My learning. |
| Expected | The meeting opens in a new tab; My learning lists it; no accessibility problems. |
| Latest result | Pass (5571 ms) |
| Automated in | tests/e2e/89-live-classes.test.mjs |
| Addresses visited | `/courses/tb-live-course` → `/courses/tb-live-course/live` → `/my-learning` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-174-someone-takes-a-place-in-a-webinar-and-goes-in) |

### UI-175 A learner takes a proctored exam

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-005, NFR-012 |
| Level / type | Browser / Positive |
| Steps | From the course open the exam, turn on the camera, agree and start; leave full screen and come back; reload; hand in. |
| Expected | The questions hide while away; the answers survive; photos are taken; the result says the instructor reviews it; no accessibility problems. |
| Latest result | Pass (7968 ms) |
| Automated in | tests/e2e/90-exams.test.mjs |
| Addresses visited | `/learn/tb-exam-course?page=tbexampage02` → `/learn/tb-exam-course/exam/tbexampage02` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-175-a-learner-takes-a-proctored-exam) |

### UI-176 An instructor reviews a proctored exam

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-005, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Open “Exams to review”, look at the photos and events, press Don’t accept without a reason, then accept. |
| Expected | The reason is asked for; the exam is accepted; no accessibility problems. |
| Latest result | Pass (4265 ms) |
| Automated in | tests/e2e/90-exams.test.mjs |
| Addresses visited | `/instructor` → `/instructor/exams` → `/instructor/exams/cmy5qsb93077hr4qa4r0jorpk` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-176-an-instructor-reviews-a-proctored-exam) |

### UI-177 A learner takes a placement test

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-006, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Answer some questions, ask for the result twice; look at it on a small phone and in My learning. |
| Expected | Open questions are named first; the level and courses show; no accessibility problems. |
| Latest result | Pass (5721 ms) |
| Automated in | tests/e2e/91-careers.test.mjs |
| Addresses visited | `/skill-tests` → `/skill-tests/tb-car-place` → `/my-learning` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-177-a-learner-takes-a-placement-test) |

### UI-178 A learner works through a career track

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-007, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Open a track, tick a project with a bad and a good link, and an interview question. |
| Expected | The bad link is explained; the progress grows; no accessibility problems. |
| Latest result | Pass (3959 ms) |
| Automated in | tests/e2e/91-careers.test.mjs |
| Addresses visited | `/career-tracks` → `/career-tracks/tb-car-track` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-178-a-learner-works-through-a-career-track) |

### UI-179 A content moderator writes a skill test and a career track

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-006, FR-ADV-007, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Write a test with a mistake, correct it and publish; build a track with it; delete the track. |
| Expected | The mistake is named with its line; both are published; no accessibility problems. |
| Latest result | Pass (5476 ms) |
| Automated in | tests/e2e/91-careers.test.mjs |
| Addresses visited | `/admin` → `/admin/skill-tests` → `/admin/career-tracks` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-179-a-content-moderator-writes-a-skill-test-and-a-career-track) |

### UI-180 A learner tests a small app in the browser

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-009, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Use the app by hand, run the first test, a failing one and the sample tests; reload; look at it on a small phone. |
| Expected | Failures say why; the sample tests find all three bugs and complete the page; the tests are kept. |
| Latest result | Pass (15930 ms) |
| Automated in | tests/e2e/92-hands-on-labs.test.mjs |
| Addresses visited | `/learn/tb-hlab-course?page=tbhlabpage02` → `/learn/tb-hlab-course/lab/tbhlabpage02` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-180-a-learner-tests-a-small-app-in-the-browser) |

### UI-181 Code in a lab can’t get out, and is stopped when it never ends

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-009, NFR-004 |
| Level / type | Browser / Security |
| Steps | Run tests that try the network, the site and an endless loop; try the same from the app’s pages. |
| Expected | Everything is refused; the loop is stopped after 20 seconds. |
| Latest result | Pass (27434 ms) |
| Automated in | tests/e2e/92-hands-on-labs.test.mjs |
| Addresses visited | `/learn/tb-hlab-course/lab/tbhlabpage02` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-181-code-in-a-lab-cant-get-out-and-is-stopped-when-it-never-ends) |

### UI-182 An instructor builds and tries a hands-on lab

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-009, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Choose the page kind, start with the example, break and mend a bug, run the sample tests. |
| Expected | The broken bug is named; the sample tests find all three; no accessibility problems. |
| Latest result | Pass (12682 ms) |
| Automated in | tests/e2e/92-hands-on-labs.test.mjs |
| Addresses visited | `/instructor/courses/cmy5qu6gg079vr4qawu6jbfw1` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-182-an-instructor-builds-and-tries-a-hands-on-lab) |

### UI-169 Signing in to the mobile app on the site

| Field | Value |
| --- | --- |
| Requirements | NFR-014, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Open the app’s sign-in address signed out, log in, and press Continue in the app; open the page without what the app sends, and with an address of another site to go back to. |
| Expected | After logging in the page names the account and hands a code back to the app; without a proper request it says to open it from the app; no accessibility problems. |
| Latest result | Pass (6172 ms) |
| Automated in | tests/e2e/87-mobile-app.test.mjs |
| Addresses visited | `/app/sign-in?challenge=7-BJ2AEtdEgi4D_LKbrSI8q3_fsIN5_wiW3_ytKXOTw&state=state-1234&back=qademy%3A%2F%2Fsigned-in` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-169-signing-in-to-the-mobile-app-on-the-site) |

### UI-170 The mobile app’s screens: courses, downloads without a connection, and logging out

| Field | Value |
| --- | --- |
| Requirements | NFR-014, FR-LRN-012, FR-ADV-008 |
| Level / type | Browser / Positive |
| Steps | Open the app built for a browser, at the size of a phone; open a course, download the lecture, cut the connection, open it from Downloads and mark it complete; connect again; read notifications; change to Hindi; log out. |
| Expected | The lecture opens without a connection, and its completion reaches Qademy once there is one; quizzes say that they need a connection; the texts are in Hindi; logging out warns about the downloads and removes them; no accessibility problems. |
| Latest result | Pass (13062 ms) |
| Automated in | tests/e2e/87-mobile-app.test.mjs |
| Addresses visited | `http://127.0.0.1:51406/` → `http://127.0.0.1:51406/welcome` → `http://127.0.0.1:51406/` → `http://127.0.0.1:51406/course/tb-app-course` → `http://127.0.0.1:51406/` → `http://127.0.0.1:51406/downloads` → `http://127.0.0.1:51406/lecture/tb-app-course/0de0eb94f7ce` → `http://127.0.0.1:51406/downloads` → `http://127.0.0.1:51406/notifications` → `http://127.0.0.1:51406/account` → `http://127.0.0.1:51406/` → `http://127.0.0.1:51406/welcome` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-170-the-mobile-apps-screens-courses-downloads-without-a-connection-and-logging-out) |

### UI-162 A visitor reads Qademy in Hindi, and goes back to English

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, NFR-012 |
| Level / type | Browser / Positive |
| Steps | On the home page choose हिन्दी in the footer; look at the header, headings and course cards; reload; on a phone-sized screen; choose English in the footer. |
| Expected | The page is in Hindi and says so (lang), also after a reload; nothing scrolls sideways; no accessibility problems; English comes back. |
| Latest result | Pass (6211 ms) |
| Automated in | tests/e2e/84-site-language.test.mjs |
| Addresses visited | `/` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-162-a-visitor-reads-qademy-in-hindi-and-goes-back-to-english) |

### UI-163 Finding, viewing and buying a course in Hindi

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, NFR-012 |
| Level / type | Browser / Positive |
| Steps | With Hindi chosen, open the catalog, a course, log-in, sign-up, the cart, the subscription, learning paths and cookies; press Continue on sign-up with a wrong email; check each for accessibility and at 320 px. |
| Expected | Every page’s heading and the error are in Hindi; nothing scrolls sideways; no accessibility problems. |
| Latest result | Pass (20366 ms) |
| Automated in | tests/e2e/84-site-language.test.mjs |
| Addresses visited | `/courses` → `/courses/c-essentials-1` → `/login` → `/signup` → `/cart` → `/subscribe` → `/paths` → `/cookies` → `/forgot-password` → `/signup` |
| Evidence | 10 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-163-finding-viewing-and-buying-a-course-in-hindi) |

### UI-164 Learning in Hindi: my courses, account, notifications, achievements and errors

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, NFR-012 |
| Level / type | Browser / Positive |
| Steps | As a learner with Hindi chosen, open My learning, the account, notifications, achievements, purchases, a course’s study groups and the player with its notes; log in with a wrong password; check each for accessibility and at 320 px. |
| Expected | Headings, the badge names, the player’s buttons and the server’s error are in Hindi; nothing scrolls sideways; no accessibility problems. |
| Latest result | Pass (18436 ms) |
| Automated in | tests/e2e/84-site-language.test.mjs |
| Addresses visited | `/my-learning` → `/account` → `/notifications` → `/achievements` → `/purchases` → `/courses/c-essentials-1/study-groups` → `/account` → `/learn/c-essentials-1` → `/learn/c-essentials-1?page=c1-welcome` → `/login` |
| Evidence | 8 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-164-learning-in-hindi-my-courses-account-notifications-achievements-and-errors) |

### UI-165 Teaching and buying for a team in Hindi, with the course builder

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, NFR-012 |
| Level / type | Browser / Positive |
| Steps | As an instructor with Hindi chosen, open each instructor page, Qademy Business and the affiliate program; start a course, read what is left to finish, and add a page; check each for accessibility and at 320 px. |
| Expected | Headings, table headings, the builder’s buttons and its list of things to finish are in Hindi; nothing scrolls sideways; no accessibility problems. |
| Latest result | Pass (28710 ms) |
| Automated in | tests/e2e/84-site-language.test.mjs |
| Addresses visited | `/instructor/dashboard` → `/instructor/analytics` → `/instructor/earnings` → `/instructor/payout` → `/instructor/verification` → `/instructor/questions` → `/instructor/submissions` → `/instructor/reviews` → `/instructor/coupons` → `/instructor/announcements` → `/business/buy` → `/affiliate` → `/instructor` → `/instructor/courses/cmy5qpjbg071zr4qa8nmxeg54` |
| Evidence | 14 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-165-teaching-and-buying-for-a-team-in-hindi-with-the-course-builder) |

### UI-159 A learner solves a Python lab with checks

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-011 |
| Level / type | Browser / Positive |
| Steps | In the player, check the starting code, then a right program; reload. |
| Expected | The checks say what was printed and expected; a hidden check only says it failed; when all pass, the page is ticked and stays solved; no accessibility problems. |
| Latest result | Pass (10826 ms) |
| Automated in | tests/e2e/83-code-checks.test.mjs |
| Addresses visited | `/learn/tb-cck-course?page=tbccklab0001` → `/learn/tb-cck-course?page=tbccklab0003` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-159-a-learner-solves-a-python-lab-with-checks) |

### UI-160 Checks run Python, JavaScript, C and C++, and stop endless programs

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-011, NFR-004 |
| Level / type | Browser / Positive |
| Steps | In the preview of a draft in each language, check the sample solution, a program with a mistake, one that breaks and one that never ends; in Python also a main guard, leftovers of the check before and an attempt to reach the site. |
| Expected | The solution passes; the others fail and say why; an endless program is stopped after 10 seconds; each check starts afresh and can’t reach the site. |
| Latest result | Pass (48207 ms) |
| Automated in | tests/e2e/83-code-checks.test.mjs |
| Addresses visited | `/course-preview/cmy5qmmkw071lr4qa5ds0wxus/index.html` → `/course-preview/cmy5qmmkw071lr4qa5ds0wxus/index.html#tbcckpython` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-160-checks-run-python-javascript-c-and-c-and-stop-endless-programs) |

### UI-161 An instructor adds checks to a lab

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-011, FR-INS-004 |
| Level / type | Browser / Positive |
| Steps | In the course builder add two checks to a lab, one hidden and one that only has to contain its text; remove a third; reload. |
| Expected | The checks are saved as given; no accessibility problems. |
| Latest result | Pass (14670 ms) |
| Automated in | tests/e2e/83-code-checks.test.mjs |
| Addresses visited | `/instructor/courses/cmy5qnnpd071pr4qa2x4w89p2` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-161-an-instructor-adds-checks-to-a-lab) |

### UI-151 A visitor goes through the pages of courses

| Field | Value |
| --- | --- |
| Requirements | NFR-007, NFR-008, FR-DSC-003 |
| Level / type | Browser / Positive |
| Steps | Open a category of 50 courses sorted by title, press Next, choose a level, and open a page past the end. |
| Expected | 24 a page; the sort stays and a filter starts at its first page; the page says which it is, in its title and address for search engines; no accessibility problems. |
| Latest result | Pass (6144 ms) |
| Automated in | tests/e2e/80-speed.test.mjs |
| Addresses visited | `/courses?category=tb-spd-courses&sort=title` → `/courses?category=tb-spd-courses&sort=title&page=2` → `/courses?category=tb-spd-courses&level=BEGINNER&sort=title` → `/courses?category=tb-spd-courses&page=99` → `/courses?q=zzzz-no-match` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-151-a-visitor-goes-through-the-pages-of-courses) |

### UI-152 Course pictures fit the screen and wait until needed

| Field | Value |
| --- | --- |
| Requirements | NFR-007, FR-INS-005 |
| Level / type | Browser / Positive |
| Steps | On a phone, open a course with an uploaded picture and a catalog of 24 such courses. |
| Expected | The course’s picture loads first; the cards’ load as they are reached; each is smaller than the uploaded file. |
| Latest result | Pass (3529 ms) |
| Automated in | tests/e2e/80-speed.test.mjs |
| Addresses visited | `/courses/tb-spd-01` → `/courses?category=tb-spd-courses` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-152-course-pictures-fit-the-screen-and-wait-until-needed) |

### UI-148 A visitor finds every category and course on the sitemap page

| Field | Value |
| --- | --- |
| Requirements | NFR-011, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Open Sitemap in the footer, on a computer and a phone, and open a category from it. |
| Expected | Categories with their subcategories, topics, learning paths and courses, only published ones; no accessibility problems; nothing wider than the phone. |
| Latest result | Pass (4048 ms) |
| Automated in | tests/e2e/78-search-engines.test.mjs |
| Addresses visited | `/` → `/sitemap` → `/courses?category=tb-seo-top&sub=tb-seo-sub` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-148-a-visitor-finds-every-category-and-course-on-the-sitemap-page) |

### UI-116 An instructor opens a course’s versions from My courses and sees what changed; a moderator compares the change waiting for review

| Field | Value |
| --- | --- |
| Requirements | FR-INS-009, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the instructor, open My courses and the course’s Versions; open what changed from Version 1 to Version 2 and show the text changes. As the moderator, open Admin › Courses, the course’s Versions, and compare Version 2 with the change waiting for review. |
| Expected | The versions, newest first, Version 2 marked Live; the price and title before and after, the curriculum changes and the changed lines. The moderator sees the change waiting for review and what it changes. No accessibility problems. |
| Latest result | Pass (8338 ms) |
| Automated in | tests/e2e/57-course-versions.test.mjs |
| Addresses visited | `/instructor` → `/instructor/versions/tb-cvr-course` → `/instructor/versions/tb-cvr-course?from=cmy5q6rvm065rr4qa3grfsu8t&to=cmy5q6ryv0660r4qajixyri5r` → `/admin/courses` → `/admin/courses/tb-cvr-course/versions` → `/admin/courses/tb-cvr-course/versions?from=cmy5q6ryv0660r4qajixyri5r&to=cmy5q6s310669r4qat0w70l5m` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-116-an-instructor-opens-a-courses-versions-from-my-courses-and-sees-what-changed-a-moderator-compares-the-change-waiting-for-review) |

### UI-117 A learner writes a note at a moment of a lesson video, bookmarks another, and jumps back to them, also from another page

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-009, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as an enrolled learner, open the video page of a course and its Notes; play the video, start a note (the video pauses) and save it; bookmark the time now. Open the next page, write a note there, choose All pages and press the first note’s time. |
| Expected | The note is kept at the time the video was at when writing began, the bookmark at its own time. On the page without a video the note is on the page. From All pages, pressing the time opens the video page and the video is at that time. No accessibility problems. |
| Latest result | Pass (4793 ms) |
| Automated in | tests/e2e/58-lecture-notes.test.mjs |
| Addresses visited | `/learn/tb-nte-course?page=tbntepagevid` → `/learn/tb-nte-course?page=tbntepageaft` → `/learn/tb-nte-course?page=tbntepagevid` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-117-a-learner-writes-a-note-at-a-moment-of-a-lesson-video-bookmarks-another-and-jumps-back-to-them-also-from-another-page) |

### UI-118 A learner opens a lesson video’s transcript, plays from a line, searches it, and finds no transcript on a page without captions

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-010, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as an enrolled learner, open a page whose video has captions and its Transcript; press the line at 0:03; search for “cafe”; clear the search; open a page without a video. |
| Expected | The four lines with their times; pressing 0:03 puts the video at 0:03 and marks that line as the one spoken; the search finds 1 line with “Café” marked; the Transcript button is not on the page without a video. No accessibility problems. |
| Latest result | Pass (6561 ms) |
| Automated in | tests/e2e/59-transcripts.test.mjs |
| Addresses visited | `/learn/tb-trn-course?page=tbtrnpagevid` → `/learn/tb-trn-course?page=tbtrnpagerd1` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-118-a-learner-opens-a-lesson-videos-transcript-plays-from-a-line-searches-it-and-finds-no-transcript-on-a-page-without-captions) |

### UI-93 An enrolled learner hands in work in the Assignment panel beside the player

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-008 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as learner B, open a text page of the course, then the assignment page, and press Assignment. Press Hand in with nothing; write an answer, add a PDF and hand it in. |
| Expected | The text page has no Assignment button. The panel shows 100 points, the pass mark and who grades. Handing in nothing is refused saying why. The work is handed in: "Waiting for a grade", with a link to the file. No accessibility problems. |
| Latest result | Pass (5417 ms) |
| Automated in | tests/e2e/45-assignments.test.mjs |
| Addresses visited | `/learn/tb-asg-course?page=tbasgintro01` → `/learn/tb-asg-course?page=tbasggraded1` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-93-an-enrolled-learner-hands-in-work-in-the-assignment-panel-beside-the-player) |

### UI-94 The instructor grades work in Instructor › Assignments, and the learner sees the grade and feedback in the player

| Field | Value |
| --- | --- |
| Requirements | FR-INS-016, FR-LRN-008 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the test instructor, open Instructor › Assignments and B’s report; give 85 points with feedback. As B, open the link from the grade notification. |
| Expected | The report is listed as waiting for a grade. It opens with the text and the grading guide; 85 shows as passing. After grading: "Graded. The learner has been told." No accessibility problems. B’s Assignment panel opens by itself, showing Passed and the feedback. |
| Latest result | Pass (5995 ms) |
| Automated in | tests/e2e/45-assignments.test.mjs |
| Addresses visited | `/instructor/submissions` → `/instructor/submissions/cmy5q2q5305rjr4qa6cwykjnv` → `/learn/tb-asg-course?page=tbasggraded1&assignment=1` → `/learn/tb-asg-course?page=tbasggraded1` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-94-the-instructor-grades-work-in-instructor--assignments-and-the-learner-sees-the-grade-and-feedback-in-the-player) |

### UI-95 In the course builder, an instructor makes a page an assignment, sets its points, pass mark, what learners hand in and who grades it, and makes a quiz question true or false

| Field | Value |
| --- | --- |
| Requirements | FR-INS-007 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the test instructor, open a draft in the builder; change a text page to Assignment. Give 20 points and a pass mark of 50%; untick written answer and files, then tick a link; choose other learners, 3 grades each. Open the quiz page, make its question true or false and choose False. |
| Expected | The page text becomes the brief and the assignment settings appear. The pass mark shows "10 of 20 points passes"; with nothing ticked it says to choose at least one. The changes save by themselves, and the draft holds the assignment as set and a true-or-false question with False right. No accessibility problems. |
| Latest result | Pass (4707 ms) |
| Automated in | tests/e2e/45-assignments.test.mjs |
| Addresses visited | `/instructor/courses/cmy5q2vwk05rmr4qa0p87oxjc` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-95-in-the-course-builder-an-instructor-makes-a-page-an-assignment-sets-its-points-pass-mark-what-learners-hand-in-and-who-grades-it-and-makes-a-quiz-question-true-or-false) |

### UI-96 A learner takes a quiz in the player: the server marks it, and the answer review shows the right answers and explanations it sent back

| Field | Value |
| --- | --- |
| Requirements | FR-LRN-007 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a learner enrolled in C Essentials 1, open its last quiz; start it and answer every question, the first one wrong, and submit; review the answers; try again with every answer right. |
| Expected | The player has the questions without their answers. The result says one fewer than all correct, with the score, and the server recorded that score; the review marks one question wrong and the rest right, with the right answer and explanation. Trying again with every answer right says Passed and 100%, and ticks the page in the contents list. |
| Latest result | Pass (6961 ms) |
| Automated in | tests/e2e/46-quiz-marking.test.mjs |

### UI-45 An enrolled learner rates and reviews a course on its page, changes the review and deletes it

| Field | Value |
| --- | --- |
| Requirements | FR-COM-002, FR-DSC-004 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as an enrolled learner, open the course page's reviews (one review there already). Post without stars; choose 5 stars, write a review and post it. Edit it to 3 stars and save. Delete it and confirm. |
| Expected | The page shows the other review and a "Rate this course" form. Posting without stars asks for them. The posted review shows as yours and the rating becomes 4.5 from 2. Editing marks it edited and the rating becomes 3.5. Deleting (after confirming) brings the form back, with only the other review counted (4.0 from 1). |
| Latest result | Pass (3869 ms) |
| Automated in | tests/e2e/26-course-reviews.test.mjs |
| Addresses visited | `/courses/tb-rv-course#reviews` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-45-an-enrolled-learner-rates-and-reviews-a-course-on-its-page-changes-the-review-and-deletes-it) |

### UI-46 A visitor searches from the header with a typo and still finds the courses

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-002 |
| Level / type | Browser / Positive |
| Steps | In Chrome, type "pyhton" in the header search and press Enter; then search for "data analytcs". |
| Expected | The results page, "Results for “pyhton”", lists every Python course; "data analytcs" lists Python for Data Analytics. |
| Latest result | Pass (4438 ms) |
| Automated in | tests/e2e/27-search.test.mjs |
| Addresses visited | `/` → `/courses?q=pyhton` → `/courses?q=data+analytcs` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-46-a-visitor-searches-from-the-header-with-a-typo-and-still-finds-the-courses) |

### UI-47 A visitor filters the catalog by rating and duration, sorts by price and clears the filters; choices with no courses can't be picked

| Field | Value |
| --- | --- |
| Requirements | FR-DSC-003 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open the catalog; choose 4.5 & up; then Any rating and 6–17 hours; sort by Price: low to high. Look at the Free price choice; click Clear filters. |
| Expected | The filter panel has Rating, Duration, Level, Price and Language, each choice with its count. 4.5 & up shows one course. 6–17 hours shows only courses of that length, cheapest first. Free, with no courses of that length, is shown but is not a link. Clear filters shows every course, still sorted by price. |
| Latest result | Pass (3797 ms) |
| Automated in | tests/e2e/28-catalog-filters.test.mjs |
| Addresses visited | `/courses` → `/courses?rating=4.5` → `/courses` → `/courses?duration=6-17` → `/courses?sort=price-low&duration=6-17` → `/courses?sort=price-low` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-47-a-visitor-filters-the-catalog-by-rating-and-duration-sorts-by-price-and-clears-the-filters-choices-with-no-courses-cant-be-picked) |

### UI-48 An instructor inserts a Markdown file into a page, with the Insert file button or by dropping it on the text box

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the test instructor, open a draft whose page says "Intro paragraph.". Put the cursor at the end and choose hierarchical-agents.md (front matter, Windows line endings, a <sup>, a table, a Mermaid diagram, a local image and <details>) with Insert file; wait for the save; click Undo. Choose tiers.png, then a .md file of 100,000 characters. Put the cursor at the start and drop dropped.md on the text box; close the message. |
| Expected | The file goes in after the paragraph and a blank line, tidied (no front matter, ^1^ for the <sup>), and the preview shows its heading, superscript and table, and draws the Mermaid diagram as a picture (its code hidden). A message says it was inserted, with two notes: the image has a file path, and <details> and <summary> show as text. The page is saved with it. Undo takes it all out. The .png is refused as not a Markdown, text, Word or PDF file, and the large file because the page would have over 1,00,000 characters, its limit; the text is unchanged. The dropped file goes in before the paragraph. The message closes. |
| Latest result | Pass (5143 ms) |
| Automated in | tests/e2e/29-markdown-file.test.mjs |
| Addresses visited | `/instructor/courses/cmy5puwox04tur4qaodtqo4jh` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-48-an-instructor-inserts-a-markdown-file-into-a-page-with-the-insert-file-button-or-by-dropping-it-on-the-text-box) |

### UI-49 The course player draws a Mermaid diagram as a picture, shows one with a mistake as code with a note, and redraws in a dark theme

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the test instructor, preview a draft whose page has a Mermaid flowchart (User input, Planner, Workers) and a Mermaid block with a mistake. Then switch the player to the Midnight theme. |
| Expected | The player draws the flowchart as a picture with the three labelled boxes, its code hidden and not in a code box. The broken block shows its code exactly as written, with "This diagram has a mistake (Parse error on line 2), so it is shown as code." In the Midnight theme the diagram is drawn again. |
| Latest result | Pass (2642 ms) |
| Automated in | tests/e2e/29-markdown-file.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pv08u04tvr4qak339m9qv/preview` → `/instructor/courses/cmy5pv08u04tvr4qak339m9qv/preview?page=3vnoc2h20muo` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-49-the-course-player-draws-a-mermaid-diagram-as-a-picture-shows-one-with-a-mistake-as-code-with-a-note-and-redraws-in-a-dark-theme) |

### UI-50 An instructor inserts a Word file and a PDF into a page; an old .doc file and a PDF with no text are refused

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as the test instructor, open a draft whose page says "Intro paragraph.". With Insert file choose the Word file of UT-MDI-02, then (after Undo) the PDF of UT-MDI-03. Then choose notes.doc, and a PDF whose page has no text. |
| Expected | The Word file goes in as the Markdown of UT-MDI-02 after the paragraph, the message says "from Word" with notes to check the result and that 1 picture was left out, and the preview shows its table. The PDF goes in as the Markdown of UT-MDI-03, with a note that its structure was guessed. The .doc is refused, saying to save it as .docx; the PDF with no text is refused as probably a scan. The text is unchanged by both. |
| Latest result | Pass (3106 ms) |
| Automated in | tests/e2e/29-markdown-file.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pv2aa04twr4qafqbprzlh` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-50-an-instructor-inserts-a-word-file-and-a-pdf-into-a-page-an-old-doc-file-and-a-pdf-with-no-text-are-refused) |

### UI-51 A tampered Mermaid diagram (HTML and script in its labels, javascript: click actions) is drawn with its words, and nothing in it runs, in the builder and the player

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Browser / Security |
| Steps | In Chrome, as the test instructor, open a draft whose page has a Mermaid diagram with the labels <img src=x onerror=…> Start and <script>…</script> End, and click actions to javascript: addresses. Look at the drawn diagram in the builder's preview and click both boxes; then open Preview and do the same in the course player. |
| Expected | In both places the diagram is drawn and shows Start and End; its picture has no script, no on… attribute and no javascript: link; clicking the boxes runs nothing and opens no dialog. |
| Latest result | Pass (6061 ms) |
| Automated in | tests/e2e/29-markdown-file.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pv4om04txr4qaum6m8j8d` → `/instructor/courses/cmy5pv4om04txr4qaum6m8j8d/preview` → `/instructor/courses/cmy5pv4om04txr4qaum6m8j8d/preview?page=72pdh0qgioho` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-51-a-tampered-mermaid-diagram-html-and-script-in-its-labels-javascript-click-actions-is-drawn-with-its-words-and-nothing-in-it-runs-in-the-builder-and-the-player) |

### UI-52 Insert file refuses a damaged Word file, a damaged PDF and Word or PDF files over 25 MB, saying why; a 25 MB file is read

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004 |
| Level / type | Browser / Negative |
| Steps | In Chrome, as the test instructor, open a draft whose page says "Intro paragraph.". With Insert file choose broken.docx and broken.pdf (not real files of their kind), exactly-25mb.docx (25 MB) and too-large.docx and too-large.pdf (25 MB and 1 byte). |
| Expected | broken.docx: "The Word file could not be read. Check it opens in Word, and save it again as .docx."; broken.pdf: "The PDF could not be read. Check it opens in a PDF reader."; the 25 MB file is read and found damaged; the two larger files: "The file is too large: Word and PDF files of up to 25 MB can be inserted." The text is unchanged after each. |
| Latest result | Pass (9531 ms) |
| Automated in | tests/e2e/29-markdown-file.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pv9de04tyr4qaa0h11exd` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-52-insert-file-refuses-a-damaged-word-file-a-damaged-pdf-and-word-or-pdf-files-over-25-mb-saying-why-a-25-mb-file-is-read) |

### UI-53 The Course details box and the page text box each scroll inside themselves: no taller than the window, and the page does not move

| Field | Value |
| --- | --- |
| Requirements | FR-INS-004, FR-INS-005 |
| Level / type | Browser / Boundary |
| Steps | In Chrome, as the test instructor, open a draft whose page has 200 lines, and open Course details. Over each box, turn the mouse wheel; scroll each box to its end and turn the wheel again. |
| Expected | Each box has its own scroll bar and holds more than it shows: Course details at most the window's height, the text box at most 60% of it. The wheel scrolls the box, not the page, even when the box is at its end. |
| Latest result | Pass (3422 ms) |
| Automated in | tests/e2e/29-markdown-file.test.mjs |
| Addresses visited | `/instructor/courses/cmy5pvgpr04tzr4qawyn9kkp4` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-53-the-course-details-box-and-the-page-text-box-each-scroll-inside-themselves-no-taller-than-the-window-and-the-page-does-not-move) |

### UI-54 An instructor follows the prompt on My courses, gives their PAN details and PAN card, and sees them waiting with the PAN masked

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-009 |
| Level / type | Browser / Positive |
| Steps | As a new instructor, open My courses and follow Give your PAN details; submit the empty form; give a name, a PAN in lower case, a GSTIN with a wrong last character and the card; correct the GSTIN and send. |
| Expected | My courses asks for the details before the first payout. The empty form lists the name, the PAN and the card; the GSTIN is refused as not matching; once corrected the page says the details were sent and shows Waiting for review, the name, the PAN as ABCPE••••F and the GSTIN masked the same way. My courses no longer asks. |
| Latest result | Pass (5649 ms) |
| Automated in | tests/e2e/30-instructor-verification.test.mjs |
| Addresses visited | `/instructor` → `/instructor/verification` → `/instructor/verification?sent=1` → `/instructor` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-54-an-instructor-follows-the-prompt-on-my-courses-gives-their-pan-details-and-pan-card-and-sees-them-waiting-with-the-pan-masked) |

### UI-55 A finance admin opens Instructor verification from Admin, compares the details with the PAN card and approves them; the instructor sees Verified

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-009 |
| Level / type | Browser / Positive |
| Steps | As the test finance admin, open Admin and the Instructor verification card; open the instructor from UI-54; approve. Then as the instructor open Identity and tax details. |
| Expected | Admin shows only the Instructor verification card to finance, with the number waiting. The list shows the instructor with the masked PAN and "PAN registered to this name"; the details show the full PAN beside the picture of the card. After approval the page says Verified by Test Finance and that the card was deleted. The instructor sees Verified and no form. |
| Latest result | Pass (5114 ms) |
| Automated in | tests/e2e/30-instructor-verification.test.mjs |
| Addresses visited | `/admin` → `/admin/verifications` → `/admin/verifications/cmy5pvps504vur4qanhfg6doc` → `/instructor/verification` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-55-a-finance-admin-opens-instructor-verification-from-admin-compares-the-details-with-the-pan-card-and-approves-them-the-instructor-sees-verified) |

### UI-56 In Account › Preferences a person uses their device's time zone, picks another, and chooses English and Hindi; dates and Courses follow

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-007 |
| Level / type | Browser / Positive |
| Steps | As a new account, in a browser set to London time, open Account; use the device's time zone; pick a zone where today is another day than India's and save; tick Hindi and English and save; open Courses. |
| Expected | Preferences shows Asia/Kolkata and offers Europe/London (GMT+0); using it saves it and the offer goes. After picking the other zone, Member since shows the day in that zone. The languages save in the listed order, English and Hindi; Courses says it is showing courses in English and Hindi, your course languages, with every course. |
| Latest result | Pass (5780 ms) |
| Automated in | tests/e2e/31-preferences.test.mjs |
| Addresses visited | `/account` → `/courses` |
| Evidence | 5 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-56-in-account--preferences-a-person-uses-their-devices-time-zone-picks-another-and-chooses-english-and-hindi-dates-and-courses-follow) |

### UI-57 With Hindi as course language, Courses and search show Hindi courses, with Show all languages and Any language to see every course; there is no Languages page

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-007, FR-DSC-003, FR-ADV-008 |
| Level / type | Browser / Positive |
| Steps | As a guest, look at the header and footer and open the address of the earlier Languages page; open Courses. As a learner with Hindi as course language, open Courses, follow Change, search python, follow Show all languages; open Courses and pick Any language. |
| Expected | The footer offers English and Hindi only, nothing links to a Languages page and its address is not found. The guest sees every course. The learner sees only the Hindi course, and Change opens Account › Preferences. The python search says no Hindi courses match and offers every language, which finds the English Python courses. Any language shows every course. |
| Latest result | Pass (10161 ms) |
| Automated in | tests/e2e/31-preferences.test.mjs |
| Addresses visited | `/` → `/courses` → `/account#preferences` → `/courses?q=python` → `/courses?q=python&languages=all` → `/courses` → `/courses?languages=all` |
| Evidence | 7 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-57-with-hindi-as-course-language-courses-and-search-show-hindi-courses-with-show-all-languages-and-any-language-to-see-every-course-there-is-no-languages-page) |

### UI-58 In Account a person turns on two-step sign-in, downloads the backup codes, and logs in with the code page using a backup code

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-006 |
| Level / type | Browser / Positive |
| Steps | As a new account, open Account; Turn on two-step sign-in; enter a wrong code, then the emailed one; download the codes. Log out and log in with the password; on the code page, choose Use a backup code and enter the first one. Open Account. |
| Expected | Signing in shows two-step sign-in Off. A wrong code says it isn't right; the right one shows 10 backup codes, saying this is the only time they are shown, and downloads qademy-backup-codes.txt. After the password comes Check your email with a countdown to send a new code; the backup code logs in to My learning, and Account shows 9 backup codes left. |
| Latest result | Pass (9849 ms) |
| Automated in | tests/e2e/32-two-step.test.mjs |
| Addresses visited | `/account` → `/login` → `/login/two-step` → `/my-learning` → `/account` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-58-in-account-a-person-turns-on-two-step-sign-in-downloads-the-backup-codes-and-logs-in-with-the-code-page-using-a-backup-code) |

### UI-59 A new staff member is sent from the admin screens to turn on two-step sign-in, can't turn it off, and logs in with the emailed code back to where they were going

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-006, FR-ADM-001 |
| Level / type | Browser / Positive |
| Steps | As a new support admin without two-step sign-in, open Users; turn it on with the emailed code; open Users. Log out; open the code page; log in on the way to Users; enter a wrong code and then the emailed one. |
| Expected | Users sends them to Account, which says staff must turn it on first. Once on, it says staff accounts must keep it on, with no Turn off, and Users opens. The code page without a sign-in says it has expired with Log in again. After the password the code page refuses the wrong code and the right one goes to Users. |
| Latest result | Pass (10375 ms) |
| Automated in | tests/e2e/32-two-step.test.mjs |
| Addresses visited | `/account?two-step=required#two-step` → `/admin/users` → `/login/two-step` → `/login?next=/admin/users` → `/login/two-step?next=%2Fadmin%2Fusers` → `/admin/users` |
| Evidence | 6 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-59-a-new-staff-member-is-sent-from-the-admin-screens-to-turn-on-two-step-sign-in-cant-turn-it-off-and-logs-in-with-the-emailed-code-back-to-where-they-were-going) |

### UI-119 A content moderator adds a banner and features courses, and the home page shows them at once

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-010, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a moderator, open Admin › Site content; add a banner with a link to another site and then a good one; move it first; find and feature two courses and swap them; open the home page and follow the banner; delete the banner. |
| Expected | The other site’s link is refused. The home page starts with the banner and has the Featured courses row in the order chosen; its button goes to its page. Deleting asks once more. No accessibility problems. |
| Latest result | Pass (8578 ms) |
| Automated in | tests/e2e/60-site-content.test.mjs |
| Addresses visited | `/admin` → `/admin/site-content` → `/` → `/courses?category=tb-stc-category` → `/admin/site-content` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-119-a-content-moderator-adds-a-banner-and-features-courses-and-the-home-page-shows-them-at-once) |

### UI-120 A content moderator writes a landing page, previews it and publishes it for everyone

| Field | Value |
| --- | --- |
| Requirements | FR-ADM-010, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a moderator, add a landing page for a category; open its preview; publish it; open it as a guest. |
| Expected | The address follows the heading. The preview says it is not published. The guest sees the page with its courses, and the title for search engines in the tab. No accessibility problems. |
| Latest result | Pass (6030 ms) |
| Automated in | tests/e2e/60-site-content.test.mjs |
| Addresses visited | `/admin/site-content` → `/topics/tb-stc-learn-topics` → `/admin/site-content` → `/topics/tb-stc-learn-topics` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-120-a-content-moderator-writes-a-landing-page-previews-it-and-publishes-it-for-everyone) |

### UI-121 A guest chooses US dollars from the footer, and courses show about how much they cost

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-003, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open a course; open Currency from the footer; choose US dollar; open the course, the catalog and the course again at 320 px wide. |
| Expected | The course page, with a note that payment is in rupees, and the cards show the dollar price beside the rupee price; the buy button stays in rupees; free courses are just Free. It fits a small phone. No accessibility problems. |
| Latest result | Pass (11404 ms) |
| Automated in | tests/e2e/61-local-prices.test.mjs |
| Addresses visited | `/courses/python-essentials-2` → `/currency` → `/courses/python-essentials-2` → `/courses?q=python` → `/courses/python-essentials-2` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-121-a-guest-chooses-us-dollars-from-the-footer-and-courses-show-about-how-much-they-cost) |

### UI-122 A learner from the UAE sees the cart’s total in dirhams too, and chooses rupees only in Account

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-003, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as a learner who signed up from the UAE with a course in the cart, open the cart; follow Change currency to Account; choose Indian rupee; open the cart. |
| Expected | The cart shows the total in rupees and about how much it is in dirhams. Account says Automatic, by country. After choosing the rupee, the cart is in rupees only. No accessibility problems. |
| Latest result | Pass (8372 ms) |
| Automated in | tests/e2e/61-local-prices.test.mjs |
| Addresses visited | `/cart` → `/currency` → `/account#preferences` → `/cart` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-122-a-learner-from-the-uae-sees-the-carts-total-in-dirhams-too-and-chooses-rupees-only-in-account) |

### UI-123 A learner’s video plays on when its address ends, and a visitor plays the promo video

| Field | Value |
| --- | --- |
| Requirements | NFR-002, FR-LRN-001, FR-LRN-002, FR-INS-005 |
| Level / type | Browser / Positive |
| Steps | In Chrome, as an enrolled learner, play an uploaded lesson video whose first address ends within seconds; skip ahead. Signed out, play the promo video on the course page. |
| Expected | The player asks for a new address and the video plays on. Only signed addresses are loaded, and the learner’s place is kept. The promo video plays. |
| Latest result | Pass (8888 ms) |
| Automated in | tests/e2e/63-signed-videos.test.mjs |
| Addresses visited | `/learn/tb-sig-course?page=bb463827b023` → `/courses/tb-sig-course` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-123-a-learners-video-plays-on-when-its-address-ends-and-a-visitor-plays-the-promo-video) |

### UI-183 An error in a page is reported once, without personal data

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Browser / Positive |
| Steps | In Chrome, let a script on the home page fail twice with an email address in its message, and once with a browser extension’s error. |
| Expected | One report is sent, to Qademy’s own address, without the email address or cookies. The page goes on working. |
| Latest result | Pass (2715 ms) |
| Automated in | tests/e2e/93-error-reports.test.mjs |
| Addresses visited | `/courses?q=python` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-183-an-error-in-a-page-is-reported-once-without-personal-data) |

### UI-184 A page that fails says so, in the reader’s language, with ways on

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Browser / Negative |
| Steps | In Chrome, make a page fail while it opens, in English and in Hindi and on a phone; try again once it is repaired. |
| Expected | The page says that something went wrong and has no accessibility problems. The error is reported, and “Try again” brings the page back. |
| Latest result | Pass (4444 ms) |
| Automated in | tests/e2e/93-error-reports.test.mjs |
| Addresses visited | `/courses` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-184-a-page-that-fails-says-so-in-the-readers-language-with-ways-on) |

### UI-185 Super admins see how Qademy is doing

| Field | Value |
| --- | --- |
| Requirements | NFR-016 |
| Level / type | Browser / Positive |
| Steps | In Chrome, open Admin › System as a super admin, on a phone too; open it as a moderator. |
| Expected | It shows the parts, the requests, the background jobs and the backup, with no accessibility problems. The moderator is sent to Admin and refused by the API. |
| Latest result | Pass (3010 ms) |
| Automated in | tests/e2e/94-system-status.test.mjs |
| Addresses visited | `/admin` → `/admin/system` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-185-super-admins-see-how-qademy-is-doing) |

### UI-186 Cards are typed in Razorpay’s window only

| Field | Value |
| --- | --- |
| Requirements | NFR-006 |
| Level / type | Browser / Security |
| Steps | In Chrome, with a made-up Razorpay, open the cart, Purchases, Subscription and Account, then buy a course. |
| Expected | No Qademy page has a field for a card. The script comes from checkout.razorpay.com, gets no secret, and Qademy’s page can’t see into its window. |
| Latest result | Pass (18067 ms) |
| Automated in | tests/e2e/95-card-data.test.mjs |
| Addresses visited | `/cart` → `/purchases` → `/subscription` → `/account` → `/courses/python-essentials-1` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-186-cards-are-typed-in-razorpays-window-only) |

### UI-187 The main journeys work in Edge

| Field | Value |
| --- | --- |
| Requirements | NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Edge, on a computer and at 360 px: choose cookies, search, log in, enrol in a free course, turn a page, buy a course with the test checkout, and open Purchases. |
| Expected | Everything works, no page is wider than the screen, and no page has an error in its code. |
| Latest result | Pass (31435 ms) |
| Automated in | tests/scripts/tc.mjs |
| Addresses visited | `/` → `/courses?q=pyhton` → `/login` → `/my-learning` → `/courses/c-essentials-1` → `/learn/c-essentials-1` → `/learn/c-essentials-1?page=c1-welcome` → `/learn/c-essentials-1?page=c1-m1-languages` → `/courses/python-essentials-1` → `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/purchases` → `/` → `/courses?q=pyhton` → `/login` → `/my-learning` → `/courses/c-essentials-1` → `/learn/c-essentials-1` → `/learn/c-essentials-1?page=c1-welcome` → `/learn/c-essentials-1?page=c1-m1-languages` → `/courses/python-essentials-1` → `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/purchases` |
| Evidence | 10 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-187-the-main-journeys-work-in-edge) |

### UI-188 The main journeys work in Firefox

| Field | Value |
| --- | --- |
| Requirements | NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Firefox, on a computer and at 360 px: choose cookies, search, log in, enrol in a free course, turn a page, buy a course with the test checkout, and open Purchases. |
| Expected | Everything works, no page is wider than the screen, and no page has an error in its code. |
| Latest result | Pass (36412 ms) |
| Automated in | tests/scripts/tc.mjs |
| Addresses visited | `/` → `/courses?q=pyhton` → `/login` → `/my-learning` → `/courses/c-essentials-1` → `/learn/c-essentials-1` → `/learn/c-essentials-1?page=c1-welcome` → `/learn/c-essentials-1?page=c1-m1-languages` → `/courses/python-essentials-1` → `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/purchases` → `/` → `/courses?q=pyhton` → `/login` → `/my-learning` → `/courses/c-essentials-1` → `/learn/c-essentials-1` → `/learn/c-essentials-1?page=c1-welcome` → `/learn/c-essentials-1?page=c1-m1-languages` → `/courses/python-essentials-1` → `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/purchases` |
| Evidence | 10 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-188-the-main-journeys-work-in-firefox) |

### UI-189 The main journeys work in WebKit, Safari’s engine

| Field | Value |
| --- | --- |
| Requirements | NFR-013 |
| Level / type | Browser / Positive |
| Steps | In WebKit, Safari’s engine, on a computer and at 360 px: choose cookies, search, log in, enrol in a free course, turn a page, buy a course with the test checkout, and open Purchases. |
| Expected | Everything works, no page is wider than the screen, and no page has an error in its code. |
| Latest result | Pass (33924 ms) |
| Automated in | tests/scripts/tc.mjs |
| Addresses visited | `/` → `/courses?q=pyhton` → `/login` → `/my-learning` → `/courses/c-essentials-1` → `/learn/c-essentials-1` → `/learn/c-essentials-1?page=c1-welcome` → `/learn/c-essentials-1?page=c1-m1-languages` → `/courses/python-essentials-1` → `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/purchases` → `/` → `/courses?q=pyhton` → `/login` → `/my-learning` → `/courses/c-essentials-1` → `/learn/c-essentials-1` → `/learn/c-essentials-1?page=c1-welcome` → `/learn/c-essentials-1?page=c1-m1-languages` → `/courses/python-essentials-1` → `/learn/python-essentials-1` → `/learn/python-essentials-1?page=p1-welcome` → `/purchases` |
| Evidence | 10 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-189-the-main-journeys-work-in-webkit-safaris-engine) |

### UI-190 A video starts within 3 seconds at 10 Mbit/s

| Field | Value |
| --- | --- |
| Requirements | NFR-001 |
| Level / type | Browser / Positive |
| Steps | In Chrome, on a connection of 10 Mbit/s with 40 ms each way, open a lesson with an uploaded 1080p video five times and press Play. |
| Expected | Each time the picture moves within 3 seconds. |
| Latest result | Pass (30964 ms) |
| Automated in | tests/e2e/63-signed-videos.test.mjs |
| Addresses visited | `/learn/tb-sig-course?page=bb463827b023` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-190-a-video-starts-within-3-seconds-at-10-mbits) |

### UI-191 An uploaded video plays in Edge

| Field | Value |
| --- | --- |
| Requirements | NFR-013, FR-LRN-001 |
| Level / type | Browser / Positive |
| Steps | In Edge, open a lesson with an uploaded video and press Play. |
| Expected | It plays. |
| Latest result | Pass (4287 ms) |
| Automated in | tests/scripts/tc.mjs |
| Addresses visited | `/learn/tb-sig-course?page=bb463827b023` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-191-an-uploaded-video-plays-in-edge) |

### UI-192 An uploaded video plays in Firefox

| Field | Value |
| --- | --- |
| Requirements | NFR-013, FR-LRN-001 |
| Level / type | Browser / Positive |
| Steps | In Firefox, open a lesson with an uploaded video and press Play. |
| Expected | It plays. |
| Latest result | Pass (5243 ms) |
| Automated in | tests/scripts/tc.mjs |
| Addresses visited | `/learn/tb-sig-course?page=bb463827b023` |
| Evidence | 1 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-192-an-uploaded-video-plays-in-firefox) |

### UI-193 An uploaded video plays in WebKit, Safari’s engine

| Field | Value |
| --- | --- |
| Requirements | NFR-013, FR-LRN-001 |
| Level / type | Browser / Positive |
| Steps | In WebKit, Safari’s engine, open a lesson with an uploaded video and press Play. |
| Expected | It plays. |
| Latest result | Skipped (1175 ms) |
| Automated in | tests/scripts/tc.mjs |
| Addresses visited | `/learn/tb-sig-course?page=bb463827b023` |
| Evidence | 0 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-193-an-uploaded-video-plays-in-webkit-safaris-engine) |

### UI-194 The privacy policy can be read and is linked where people need it

| Field | Value |
| --- | --- |
| Requirements | NFR-005, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Open the privacy policy from the footer, the log-in page, both sign-up forms’ notice and Cookie settings; read it on a computer and a phone, in the light and dark theme. |
| Expected | Each link opens it, at sign-up in a new tab. While it is a draft it says so, marks its blanks and stays out of search engines. The list of parts leads to each part, tables can be scrolled on a phone, and no accessibility problems are found. |
| Latest result | Pass (7699 ms) |
| Automated in | tests/e2e/99-privacy.test.mjs |
| Addresses visited | `/` → `/privacy` → `/privacy#your-rights` → `/privacy` → `/login` → `/cookies` → `/privacy` |
| Evidence | 3 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-194-the-privacy-policy-can-be-read-and-is-linked-where-people-need-it) |

### UI-195 The Terms of Use can be read and are linked where people accept them

| Field | Value |
| --- | --- |
| Requirements | FR-ACC-001, NFR-012 |
| Level / type | Browser / Positive |
| Steps | Open the Terms of Use from the footer; read them on a computer and a phone, in the light and dark theme; follow their links to the other terms and the privacy policy. |
| Expected | The page opens. While it is a draft it says so, marks its blanks and stays out of search engines. The other terms and the policy open from it, and no accessibility problems are found. |
| Latest result | Pass (8774 ms) |
| Automated in | tests/e2e/100-terms.test.mjs |
| Addresses visited | `/` → `/terms` → `/terms#refunds` → `/terms` → `/instructor/terms` → `/terms` → `/affiliate/terms` → `/terms` → `/privacy` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-195-the-terms-of-use-can-be-read-and-are-linked-where-people-accept-them) |

### UI-196 Buyers are told that payments are not refunded before they pay

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-001, FR-PAY-002 |
| Level / type | Browser / Positive |
| Steps | Logged in, open every place with a button that takes a payment: a paid course’s page, its player, the cart, a gift, company seats and the subscription. Do it on a computer and at 360 px, in English and in Hindi. |
| Expected | Beside each button it says that payments are not refunded, with a link that opens the refund part of the Terms of Use in a new tab; screen readers hear it with the button. Nothing overflows, and no accessibility problems are found. |
| Latest result | Pass (18308 ms) |
| Automated in | tests/e2e/101-no-refunds.test.mjs |
| Addresses visited | `/courses/tb-nrf-course` → `/learn/advanced-oop-in-python` → `/learn/advanced-oop-in-python?page=ao-m1-intro` → `/cart?add=tb-nrf-course` → `/cart` → `/courses/tb-nrf-course/gift` → `/business/buy?course=tb-nrf-course` → `/subscribe` → `/courses/tb-nrf-course` |
| Evidence | 12 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-196-buyers-are-told-that-payments-are-not-refunded-before-they-pay) |

### UI-198 A promo video gets subtitles, and a visitor watches with them

| Field | Value |
| --- | --- |
| Requirements | FR-ADV-008, FR-INS-005, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, replace a YouTube promo video with a video file, upload English and Hindi subtitles; as a visitor, open the promo video of a published course and choose Hindi. |
| Expected | YouTube videos have no subtitles field. The player offers both languages and shows the Hindi lines. No accessibility problems. |
| Latest result | Pass (9488 ms) |
| Automated in | tests/e2e/69-subtitles.test.mjs |
| Addresses visited | `/instructor/courses/cmy5qdtve06knr4qa0xhnpo8i` → `/courses/tb-sub-course` |
| Evidence | 2 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-198-a-promo-video-gets-subtitles-and-a-visitor-watches-with-them) |

### UI-197 A learner chooses automatic renewal, cancels it and turns it on again

| Field | Value |
| --- | --- |
| Requirements | FR-PAY-008, FR-PAY-009, NFR-013 |
| Level / type | Browser / Positive |
| Steps | In Chrome, tick Renew automatically and pay for a month; cancel at 320 px and turn automatic renewal on again. |
| Expected | The box starts empty. The checkout and the page say how much is charged and when. Turning it on again costs nothing now. No sideways scroll and no accessibility problems. |
| Latest result | Pass (4586 ms) |
| Automated in | tests/e2e/102-auto-renewal.test.mjs |
| Addresses visited | `/subscribe` |
| Evidence | 4 steps, each with a screenshot: [Test_Report.md](Test_Report.md#ui-197-a-learner-chooses-automatic-renewal-cancels-it-and-turns-it-on-again) |
