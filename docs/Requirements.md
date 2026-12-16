# Qademy requirements and implementation history

The requirements come from the FRD, `../Qademy_Functional_Requirements_Document.docx` (version 1.11 (draft), 15 December 2026), whose section 11 carries this history too. Build status is kept in `../tests/requirements.json`, which the test bed checks. This page was built from it and the commit history on 16 December 2026, up to commit 9f9cbaa; add a row to the history table with each new feature. Who does what on the site is in [Roles_and_Responsibilities.md](Roles_and_Responsibilities.md) (FRD section 2.3).

## Summary

| | Functional (FR) | Non-functional (NFR) | All |
| --- | ---: | ---: | ---: |
| Built | 52 | 0 | 52 |
| Partly built | 7 | 5 | 12 |
| Not started | 53 | 11 | 64 |
| **Total** | **112** | **16** | **128** |

Phase 1 (launch): 46 of 53 functional requirements built, 2 partly built, 5 not started.

## Features by commit

Every commit on `main` from the first to the latest (216 commits, merges left out), oldest first, with the requirement IDs it builds, tests or documents.

| # | Date | Commit | Kind | Feature | Requirement IDs |
| ---: | --- | --- | --- | --- | --- |
| 1 | 2026-12-08 | `8512db6` | Maintenance | Project set up: Next.js web app, NestJS API, background worker (BullMQ), Prisma database package, shared types, local services in Docker, CI | NFR-009 |
| 2 | 2026-12-08 | `62ef2cd` | Maintenance | CI moved to the current GitHub Actions versions | — |
| 3 | 2026-12-08 | `1e702a0` | Feature | Brand identity: teal and amber colours, fonts, logos, components; every text colour meets WCAG AA contrast | NFR-012 |
| 4 | 2026-12-08 | `5362f38` | Feature | Web app in the Qademy brand: header with logo and navigation, brand colours and type | NFR-012 |
| 5 | 2026-12-08 | `00cd50f` | Feature | Home page (hero, skills, trending courses), footer, and header menus for Explore, Business, Teach and the cart | FR-DSC-007, FR-DSC-001 |
| 6 | 2026-12-08 | `bbe4702` | Feature | Sign-up page in four steps (account, verify email, personal details, account notice) | FR-ACC-001 |
| 7 | 2026-12-08 | `03000da` | Feature | Log-in page with email and password steps, Remember my email, and Forgot password link | FR-ACC-001, FR-ACC-004 |
| 8 | 2026-12-08 | `0a63185` | Feature | Sign-up with emailed 6-digit code, log-in with lockout after 5 failures, sessions, forgot and reset password by emailed link, password rules and history, emails sent by the worker | FR-ACC-001, FR-ACC-003, FR-ACC-004, FR-NOT-001, NFR-003 |
| 9 | 2026-12-08 | `b98f8f1` | Documentation | Developer manual: features built so far and architecture diagrams | — |
| 10 | 2026-12-08 | `1c63f8d` | Tests | Test bed: 59 test cases mapped to FRD requirements, with Markdown and Word test reports | FR-ACC-001, FR-ACC-003, FR-ACC-004, FR-NOT-001, NFR-003, NFR-005, NFR-011, NFR-012 |
| 11 | 2026-12-08 | `1a7c960` | Tests | Test report: 59 of 59 pass | — |
| 12 | 2026-12-08 | `3720a07` | Feature | Course catalog and course pages, imported from the course packages: categories, keyword search, level and topic filters, sorting, outcomes, syllabus, requirements, instructor, price | FR-DSC-001, FR-DSC-002, FR-DSC-003, FR-DSC-004, NFR-011 |
| 13 | 2026-12-08 | `148a8ac` | Feature | Course player and enrolment: free preview pages, progress, quiz scores and resume point saved on the server, My learning with progress and Continue | FR-DSC-005, FR-LRN-002, FR-LRN-003, FR-LRN-004, FR-LRN-006, FR-LRN-007, FR-LRN-011, FR-DSH-001, FR-DSH-002 |
| 14 | 2026-12-08 | `be9eee0` | Feature | Payments: buy a course through Razorpay (or the local test checkout), signed payment confirmation, receipt email with receipt number, Purchases page | FR-PAY-001, FR-PAY-002, FR-PAY-004, FR-DSH-003 |
| 15 | 2026-12-08 | `04011fc` | Feature | UPI apps, cards and net banking at checkout; each order records how it was paid | FR-PAY-002, FR-PAY-004 |
| 16 | 2026-12-09 | `ed525de` | Feature | Prices for the C and C++ courses, and a Welcome greeting on My learning | FR-INS-010, FR-DSH-001 |
| 17 | 2026-12-09 | `bd936fb` | Tests | Browser journeys in Chrome with a screenshot of every step, including a 360 px phone screen | NFR-013 |
| 18 | 2026-12-10 | `d4d0eee` | Feature | Course builder and course review: drafts, curriculum editing, course details, price, quizzes, submit for review, approve or send back, review roles and audit log | FR-INS-002, FR-INS-004, FR-INS-005, FR-INS-006, FR-INS-007, FR-INS-009, FR-INS-010, FR-ADM-002, FR-ADM-004, FR-ADM-011, FR-ADM-012 |
| 19 | 2026-12-10 | `89b6627` | Tests | Course builder test cases and the course builder traceability report | FR-INS-002, FR-INS-005, FR-INS-006, FR-ADM-004, NFR-004 |
| 20 | 2026-12-11 | `bfe464c` | Feature | Edit published courses in the builder, instructors propose new categories, review board grouped by stage, live categories in the Explore menu | FR-INS-009, FR-INS-005, FR-ADM-002, FR-ADM-003, FR-ADM-004, FR-DSC-001 |
| 21 | 2026-12-11 | `32dd9a1` | Feature | Quiz question kinds (multiple choice, fill in the blank), runnable code examples, any number of free preview pages, courses of one page, grouped course lists | FR-INS-007, FR-LRN-007, FR-LRN-014, FR-INS-021, FR-DSC-005, FR-ADM-004 |
| 22 | 2026-12-11 | `1c377ba` | Feature | Footer skill links open the courses on that topic, or say Coming soon | FR-DSC-009, FR-DSC-002 |
| 23 | 2026-12-12 | `67c28b4` | Maintenance | Prisma 7 command-line tool; search engine upgrades its data on a new version | — |
| 24 | 2026-12-12 | `621a40d` | Feature | Propose a new top-level category from the course builder; quiz authoring tests; requirements from FRD 1.1 | FR-ADM-002, FR-DSC-001, FR-INS-007, FR-INS-021, FR-LRN-014, FR-DSC-009 |
| 25 | 2026-12-12 | `7158f7b` | Feature | The player shows a builder module’s own title in its breadcrumb and progress label | FR-INS-023 |
| 26 | 2026-12-12 | `7308574` | Tests | Test report: 164 of 165 pass | — |
| 27 | 2026-12-13 | `fd7f54a` | Maintenance | Development servers no longer restart during test runs; the test instructor gets a headline and bio | FR-DSC-004 |
| 28 | 2026-12-13 | `edbbb2a` | Feature | Unpublish a course with a reason (back to its instructor), publish it again, delete unused unpublished courses; every module titled in the player; Refresh on instructor and admin screens | FR-ADM-003, FR-ADM-013, FR-INS-022, FR-INS-023, FR-ADM-014, FR-ADM-012 |
| 29 | 2026-12-13 | `67c7a46` | Tests | Test report: 172 of 172 pass | — |
| 30 | 2026-12-13 | `21bcb17` | Documentation | FRD 1.2: new requirements for unpublishing, module titles and Refresh | FR-INS-022, FR-INS-023, FR-ADM-013, FR-ADM-014 |
| 31 | 2026-12-13 | `1356739` | Tests | Test report against FRD 1.2: 172 of 172 pass | — |
| 32 | 2026-12-13 | `549be04` | Feature | Certificates of completion (PDF, public verification page, email); welcome email; quiz scores kept in the browser now count; FRD 1.3 withdraws refunds (FR-PAY-006) | FR-CRT-001, FR-CRT-002, FR-NOT-001, FR-LRN-007, FR-DSH-001 |
| 33 | 2026-12-13 | `2447729` | Feature | Sign up and log in with Google, LinkedIn or GitHub; profile editing (photo, name, headline, bio, interests); download your data and delete your account | FR-ACC-002, FR-ACC-005, FR-ACC-008, NFR-005 |
| 34 | 2026-12-13 | `08593ac` | Feature | Invoices: GST tax invoices (or receipts without a GSTIN) issued at payment, emailed as PDF and downloadable from Purchases, with payment details and a qademy.tech watermark | FR-DSH-003, FR-PAY-004 |
| 35 | 2026-12-13 | `077cd47` | Documentation | Requirements page (docs/Requirements.md): every feature by commit, with its requirement IDs, and the build status of every requirement | — |
| 36 | 2026-12-13 | `7c222fe` | Documentation | FRD 1.4: section 11, implementation history | — |
| 37 | 2026-12-13 | `690267e` | Documentation | The docs index links the requirements page | — |
| 38 | 2026-12-13 | `fbba83e` | Tests | More invoice tests; a blank GST rate no longer means 0% GST | FR-PAY-004, FR-DSH-003 |
| 39 | 2026-12-13 | `9b422ff` | Tests | Test report: 201 of 201 pass | — |
| 40 | 2026-12-13 | `3c1e3fc` | Tests | End-to-end journeys across features and roles (suite E2E): instructor to moderator to learner, purchases, certificates, account deletion, unpublishing | FR-ACC-001, FR-ACC-003, FR-ACC-005, FR-ACC-008, FR-DSC-001, FR-DSC-002, FR-DSC-004, FR-PAY-001, FR-PAY-002, FR-PAY-004, FR-LRN-006, FR-DSH-001, FR-DSH-003, FR-CRT-001, FR-CRT-002, FR-NOT-001, FR-INS-002, FR-INS-005, FR-INS-006, FR-INS-010, FR-INS-022, FR-ADM-003, FR-ADM-004, FR-ADM-011, FR-ADM-013, NFR-005 |
| 41 | 2026-12-13 | `5e8119b` | Tests | Test report: 204 of 204 pass | — |
| 42 | 2026-12-13 | `8e08a4b` | Feature | Lesson videos in Qademy’s own player (hosted videos, HLS streams, MP4 or WebM; speed, quality, captions, volume, full screen, all from the keyboard); Admin › Users for super admins and support admins: search, view, suspend, reactivate and delete accounts with a reason the person is emailed, edit names, emails and roles (staff roles by super admins only), and act on up to 100 accounts at once; Admin › Audit log with filters, before and after values and CSV export | FR-LRN-001, FR-ADM-001, FR-ADM-011, FR-ADM-012, FR-ACC-001, FR-ACC-008, FR-NOT-001 |
| 43 | 2026-12-13 | `03c1c69` | Documentation | Roles and responsibilities of everyone on the site (docs/Roles_and_Responsibilities.md, FRD 1.5 section 2.3); requirements page and FRD section 11 brought up to date (FRD 1.5) | FR-ADM-011 |
| 44 | 2026-12-13 | `da5cd62` | Tests | Test report: 225 of 225 pass (video player, user management, editing, bulk actions and audit log) | FR-LRN-001, FR-ADM-001, FR-ADM-011, FR-ADM-012 |
| 45 | 2026-12-13 | `e54f456` | Documentation | Implementation history: the commit IDs for the video player, user management and FRD 1.5 (rows that said "not committed" or "pending" now name their commits) | — |
| 46 | 2026-12-13 | `b6ceafc` | Feature | Apply to teach: learners with a verified email accept the Instructor Terms and give an Indian bank account or UPI ID (kept by the payout provider; Qademy stores a token and a masked label), and become instructors at once; instructors see and change their payout details; emails, audit entries, the admin account page and the data download show them masked | FR-INS-001, FR-ADM-012, FR-NOT-001, FR-ACC-008 |
| 47 | 2026-12-13 | `d9b6330` | Tests | Test report: 232 of 232 pass (applying to teach: Instructor Terms and payout details) | FR-INS-001 |
| 48 | 2026-12-13 | `ebf4082` | Documentation | FRD 1.6: applying to teach is built; section 2.3, the requirements page and section 11 brought up to date | FR-INS-001 |
| 49 | 2026-12-14 | `35def75` | Feature | Course builder outline: each module and lesson opens and closes, with Expand all and Collapse all; locking a module hides its lessons | FR-INS-024 |
| 50 | 2026-12-14 | `b044217` | Maintenance | The course builder’s Before you submit checklist gives each item its own key, so two pages with the same problem no longer cause an error | FR-INS-006 |
| 51 | 2026-12-14 | `d999605` | Tests | Test evidence from a full end-to-end run: 191 of 191 pass | — |
| 52 | 2026-12-14 | `ce8bcda` | Documentation | Roles and responsibilities of the five players ([Qademy_Five_Players_Roles.md](Qademy_Five_Players_Roles.md) and .docx) | — |
| 53 | 2026-12-14 | `c2c181e` | Maintenance | CI fails fast when the Prisma packages are on different major versions (`npm run check:deps`) | — |
| 54 | 2026-12-14 | `f9f2024` | Feature | Course builder outline: the lesson of a selected page that comes back (undo after deleting it) opens again | FR-INS-024 |
| 55 | 2026-12-14 | `c954324` | Tests | Tests for the course builder outline: UI-37 (opening and closing) and UI-38 (locking hides a module’s lessons) | FR-INS-024 |
| 56 | 2026-12-14 | `f15333f` | Documentation | FRD 1.7: FR-INS-024, the course builder outline; history up to c2c181e | FR-INS-024 |
| 57 | 2026-12-14 | `c7c8691` | Tests | Test report: 234 of 234 pass | FR-INS-024 |
| 58 | 2026-12-14 | `2f426ac` | Feature | Lecture downloads: instructors attach PDFs, code, slides and other files to pages in the course builder; the player lists them under the page, for enrolled learners on every page and for others on the free preview pages only | FR-LRN-005, FR-INS-004 |
| 59 | 2026-12-14 | `38e9160` | Tests | Tests for lecture downloads: API-RES-01 to 03 and UI-39 | FR-LRN-005, FR-INS-004 |
| 60 | 2026-12-14 | `37af440` | Documentation | FRD 1.8: FR-LRN-005, lecture downloads, is built; history up to 38e9160 | FR-LRN-005, FR-INS-004 |
| 61 | 2026-12-14 | `99919ba` | Tests | Test report: 238 of 238 pass | FR-LRN-005 |
| 62 | 2026-12-14 | `e207cac` | Feature | Dark mode (System, Light or Dark, also in the course player), a skip link and keyboard-friendly menus, and the screen-reader, contrast and reflow fixes axe-core found | FR-LRN-013 |
| 63 | 2026-12-14 | `56aa9f4` | Tests | Tests for dark mode, keyboard use and screen readers: UI-40 to UI-42 (axe-core, WCAG 2.1 AA, both themes) | FR-LRN-013 |
| 64 | 2026-12-14 | `71437b8` | Maintenance | The page around the course player follows a theme chosen in the player | FR-LRN-013 |
| 65 | 2026-12-14 | `c1b75d2` | Documentation | FRD 1.9: FR-LRN-013, dark mode, keyboard use and screen readers, is built; history up to 56aa9f4 | FR-LRN-013 |
| 66 | 2026-12-14 | `1297a59` | Tests | Test report: 241 of 241 pass | FR-LRN-013 |
| 67 | 2026-12-15 | `d28df10` | Feature | Video upload in the course builder (up to 4 GB, in 8 MB pieces) and transcoding by the worker with ffmpeg to HLS at 360p, 720p and 1080p, played in Qademy's player; a course can't be submitted until its videos are ready | FR-INS-003, FR-INS-006, FR-LRN-001 |
| 68 | 2026-12-15 | `fa29b43` | Tests | Tests for video upload and transcoding: UT-UPL-01 and 02, API-UPL-01 to 04 and UI-43 | FR-INS-003 |
| 69 | 2026-12-15 | `afb67d6` | Documentation | Requirements page: FR-INS-003, video upload and transcoding, is built | FR-INS-003 |
| 70 | 2026-12-15 | `4f26a3e` | Documentation | FRD 1.10: FR-INS-003, video upload and transcoding, is built; history up to afb67d6 | FR-INS-003 |
| 71 | 2026-12-15 | `d8b8400` | Tests | Test evidence from the 15 December runs, including UI-43 (video upload in the course builder) | FR-INS-003 |
| 72 | 2026-12-15 | `4c75104` | Feature | Notification choices per channel and one-click unsubscribe in marketing emails; course reviews (1 to 5 stars and a written review) by enrolled learners, shown on the course page, with an email to the instructor for each new review | FR-NOT-007, FR-COM-002, FR-NOT-002, FR-DSC-004 |
| 73 | 2026-12-15 | `f9d6685` | Tests | Tests for notification choices and course reviews: UT-NOT-01, API-NPF-01 to 03, UI-44, UT-REV-01, API-REV-01 to 03 and UI-45 | FR-NOT-007, FR-COM-002, FR-NOT-002 |
| 74 | 2026-12-15 | `3517b1d` | Documentation | Requirements page: FR-NOT-007, FR-COM-002 and FR-DSC-004 are built; FR-NOT-002 is partly built (no payouts yet) | FR-NOT-007, FR-COM-002, FR-DSC-004, FR-NOT-002 |
| 75 | 2026-12-15 | `2008f13` | Tests | Test evidence from the later 15 December runs, including UI-44 (notification choices and unsubscribing) and UI-45 (course reviews) | FR-NOT-007, FR-COM-002 |
| 76 | 2026-12-15 | `b3b3c89` | Feature | Course search with typo tolerance (for example “pyhton” finds Python) across titles, descriptions and syllabus, through Meilisearch with a database fallback; catalog filters by price, rating, duration and language, and sorting by relevance, rating and price | FR-DSC-002, FR-DSC-003 |
| 77 | 2026-12-15 | `a672a2b` | Tests | Tests for course search and catalog filters: UT-SRC-01, API-SRC-01 to 03, UI-46, UT-FLT-01, API-FLT-01 and 02, and UI-47 | FR-DSC-002, FR-DSC-003 |
| 78 | 2026-12-15 | `8602c46` | Documentation | Requirements page: FR-DSC-002 and FR-DSC-003 are built; the commits for FR-DSC-004, FR-COM-002, FR-NOT-002 and FR-NOT-007 | FR-DSC-002, FR-DSC-003 |
| 79 | 2026-12-15 | `7769ac6` | Maintenance | Course builder: the Course details box and the page text box scroll on their own | FR-INS-004, FR-INS-005 |
| 80 | 2026-12-15 | `0f48143` | Tests | Test evidence from the 15 December afternoon runs, including UI-46 (search with typos) and UI-47 (catalog filters and sorts) | FR-DSC-002, FR-DSC-003 |
| 81 | 2026-12-15 | `7d5e18e` | Maintenance | next-env.d.ts imports the route types as written by next build | — |
| 82 | 2026-12-15 | `844271a` | Feature | Course builder: insert a Markdown, Word (.docx) or PDF file into a page with Insert file or by dropping it, converted to the page’s formatting in the browser; diagrams written as Mermaid code are drawn as pictures in the builder’s preview and the course player | FR-INS-004 |
| 83 | 2026-12-15 | `41d3217` | Tests | Tests for inserting files and drawing diagrams: UT-MDI-01 to 03, UT-DGM-01, UI-48, UI-49 and UI-50 | FR-INS-004 |
| 84 | 2026-12-15 | `09f7a56` | Tests | Test evidence from the 15 December evening runs, including UI-48, UI-49 and UI-50 | FR-INS-004 |
| 85 | 2026-12-15 | `dc0005c` | Maintenance | CI runs on Node 24: pdf.js 6 and Mermaid need Node 22.13 or later | — |
| 86 | 2026-12-15 | `5021f0f` | Documentation | FRD 1.11: search with typos, catalog filters, course reviews and notification choices are built; inserting files and diagrams; history up to dc0005c | FR-DSC-002, FR-DSC-003, FR-DSC-004, FR-COM-002, FR-NOT-007, FR-NOT-002, FR-INS-004 |
| 87 | 2026-12-15 | `4a277df` | Tests | API-INV-04 and API-PRF-03 use a course from the imported catalog, there after every reseed | FR-DSH-003, FR-ACC-005 |
| 88 | 2026-12-15 | `237863a` | Feature | Search: \ % and _ in a search match only themselves | FR-DSC-002 |
| 89 | 2026-12-15 | `b77e6d9` | Tests | Tests for the FRD 1.11 features: UT-MDI-04, API-SRC-04, API-REV-04, API-NPF-04, UI-51, UI-52 and UI-53 | FR-INS-004, FR-DSC-002, FR-COM-002, FR-NOT-007 |
| 90 | 2026-12-15 | `c07dcc5` | Documentation | Requirements page: the notes of FR-DSC-002, FR-COM-002, FR-NOT-002, FR-NOT-007 and FR-INS-004 name their new test cases | FR-DSC-002, FR-COM-002, FR-NOT-002, FR-NOT-007, FR-INS-004 |
| 91 | 2026-12-15 | `39ea087` | Tests | Test evidence from the 15 December full run: 279 of 281 pass, including UI-51, UI-52 and UI-53 | FR-INS-004 |
| 92 | 2026-12-15 | `e0110d2` | Tests | Test report: 281 of 281 pass | — |
| 93 | 2026-12-15 | `2cdba72` | Tests | Test evidence from the 281-of-281 run: screenshots and browser evidence | — |
| 94 | 2026-12-15 | `6877a2e` | Tests | Word test report: 281 of 281 pass | — |
| 95 | 2026-12-15 | `5078547` | Feature | Instructor verification: instructors give the name on their PAN card, their PAN, a GSTIN and a copy of the PAN card; the PAN is checked against the PAN register, and a finance or super admin approves or sends the details back; the PAN kept encrypted and shown masked, the card deleted once decided | FR-ADM-009, FR-ADM-011, FR-ADM-012, NFR-005 |
| 96 | 2026-12-15 | `b5ca6c1` | Tests | Tests for instructor verification: UT-VER-01 to 03, API-VER-01 to 04, UI-54 and UI-55 | FR-ADM-009 |
| 97 | 2026-12-15 | `5bd2c95` | Documentation | Requirements page: FR-ADM-009 is built; the finance admin’s role; F-25 (no PAN verification provider yet) | FR-ADM-009 |
| 98 | 2026-12-15 | `73133d1` | Documentation | FRD 1.11: instructor verification is built, with its functional details in a new section 5.1 | FR-ADM-009 |
| 99 | 2026-12-15 | `56dc040` | Documentation | Requirements: FR-ADM-009’s build status is “implemented”, the value the reports read | FR-ADM-009 |
| 100 | 2026-12-15 | `a54a494` | Tests | Test report: 290 of 290 pass, including the 9 FR-ADM-009 cases | FR-ADM-009 |
| 101 | 2026-12-15 | `e744943` | Tests | Test evidence from the 290-of-290 run, including UI-54 and UI-55 | FR-ADM-009 |
| 102 | 2026-12-15 | `6eb9719` | Tests | Word test report: 290 of 290 pass | — |
| 103 | 2026-12-15 | `0d175ca` | Feature | Preferences: people set their time zone, used for every date and time on the site and in the purchase email (tax invoices and certificates stay in India time), and the languages they learn in, which the catalog and search start with; guests choose course languages from the globe in the header or footer | FR-ACC-007 |
| 104 | 2026-12-15 | `340d7d8` | Tests | Tests for preferences: UT-PREF-01 and 02, API-PREF-01 to 04, UI-56 and UI-57 | FR-ACC-007 |
| 105 | 2026-12-15 | `452c942` | Documentation | Requirements page: FR-ACC-007 is built; history up to 6eb9719; the guest’s and learner’s preferences | FR-ACC-007 |
| 106 | 2026-12-15 | `119d833` | Documentation | FRD 1.11: preferences are built, with their functional details in a new section 3.7; history up to 6eb9719 | FR-ACC-007 |
| 107 | 2026-12-15 | `83b563a` | Tests | Test evidence from the 298-of-298 run, including UI-56 and UI-57 | FR-ACC-007 |
| 108 | 2026-12-15 | `c1e97d8` | Documentation | FRD 1.11 and the requirements page name FR-ACC-007’s commit, 0d175ca | FR-ACC-007 |
| 109 | 2026-12-16 | `4f2fe96` | Feature | Two-step sign-in: a 6-digit code by email after the password, or Google, LinkedIn or GitHub, with 10 one-time backup codes; staff must use it before the admin screens open to them, and support can turn it off for someone locked out, with a reason that is logged and emailed | FR-ACC-006, FR-ACC-002, FR-ADM-001, FR-ADM-012 |
| 110 | 2026-12-16 | `123ecee` | Tests | Tests for two-step sign-in: UT-TWO-01, API-TWO-01 to 06, UI-58 and UI-59 | FR-ACC-006 |
| 111 | 2026-12-16 | `a5b621d` | Documentation | Requirements page: FR-ACC-006 is built; who can turn two-step sign-in on and off | FR-ACC-006 |
| 112 | 2026-12-16 | `60fc7b5` | Documentation | FRD 1.11: two-step sign-in is built, with its functional details in a new section 3.8 | FR-ACC-006 |
| 113 | 2026-12-16 | `726e3f3` | Tests | Test report: 307 of 307 pass, including the 9 FR-ACC-006 cases | FR-ACC-006 |
| 114 | 2026-12-16 | `b7e4abb` | Tests | Test evidence from the 307-of-307 run, including UI-58 and UI-59 | FR-ACC-006 |
| 115 | 2026-12-16 | `a86d61d` | Documentation | FRD 1.11 and the requirements page: history up to b7e4abb, 114 commits | — |
| 116 | 2026-12-16 | `fc00bb0` | Tests | Test catalogue: names the 6 suites for instructor verification, preferences and two-step sign-in, so the test documents include their 20 cases | FR-ADM-009, FR-ACC-007, FR-ACC-006 |
| 117 | 2026-12-16 | `2466fdc` | Tests | Test results: the 6 added suites | FR-ADM-009, FR-ACC-007, FR-ACC-006 |
| 118 | 2026-12-16 | `ef6d2df` | Tests | Test cases document: the 20 missing cases added, 307 in all | FR-ADM-009, FR-ACC-007, FR-ACC-006 |
| 119 | 2026-12-16 | `dbe83b7` | Tests | Test report: results by suite include the 6 added suites | FR-ADM-009, FR-ACC-007, FR-ACC-006 |
| 120 | 2026-12-16 | `3222637` | Tests | Word test report: the 20 missing cases and their 6 suites added | FR-ADM-009, FR-ACC-007, FR-ACC-006 |
| 121 | 2026-12-16 | `ac63ae5` | Tests | Test reports count requirements with and without tests by how much is built, and name the exceptions | NFR-001, NFR-004, NFR-013, FR-LRN-003, FR-LRN-011 |
| 122 | 2026-12-16 | `c20ba84` | Tests | Test report: 307 of 307 pass, with the corrected requirement counts | — |
| 123 | 2026-12-16 | `b284a8b` | Tests | Test evidence from the same 307-of-307 run | — |
| 124 | 2026-12-16 | `f08b93e` | Tests | UI-22 (quiz scores kept in the browser count) records its steps and screenshots like the other browser tests | FR-CRT-001, FR-LRN-007, FR-DSH-001 |
| 125 | 2026-12-16 | `9d75170` | Documentation | Requirements page: the FR-LRN-003 note no longer says there are no videos; a page with a video is complete when opened | FR-LRN-003 |
| 126 | 2026-12-16 | `140f833` | Tests | Test report: 307 of 307 pass, with UI-22’s screenshots | FR-CRT-001, FR-LRN-007, FR-DSH-001 |
| 127 | 2026-12-16 | `c22cd98` | Tests | Test evidence from the same 307-of-307 run, including UI-22 | FR-CRT-001, FR-LRN-007, FR-DSH-001 |
| 128 | 2026-12-16 | `b711ee2` | Feature | Course player: its progress bar and completion ticks follow the pages the server has recorded as complete, so a passed quiz counts at once and a quiz that was only opened is not ticked | FR-LRN-004, FR-LRN-007 |
| 129 | 2026-12-16 | `08ffc5a` | Tests | FR-DSC-005 is built: guests can watch the videos on free preview pages, tested by UI-60; both FRDs updated | FR-DSC-005 |
| 130 | 2026-12-16 | `6cae31f` | Tests | Test report: 308 of 308 pass, including UI-60 | FR-DSC-005 |
| 131 | 2026-12-16 | `ff5dc52` | Tests | Test evidence from the 308-of-308 run, including UI-60 | FR-DSC-005 |
| 132 | 2026-12-16 | `6a8dfcd` | Documentation | FRD 1.11 and the requirements page: history up to ff5dc52, 131 commits | — |
| 133 | 2026-12-16 | `970fa64` | Feature | The video on each page carries on where the learner stopped it, on any device: the place is kept on the server, for uploaded and hosted videos, YouTube and Vimeo, and sent later when the connection is lost | FR-LRN-002 |
| 134 | 2026-12-16 | `bf3e673` | Tests | Tests for the place in each video: API-VID-02, UI-61 and UI-62 | FR-LRN-002 |
| 135 | 2026-12-16 | `c58c6c5` | Documentation | FRD 1.11 and the requirements page: FR-LRN-002 is built | FR-LRN-002 |
| 136 | 2026-12-16 | `082a3ed` | Tests | Test report: 311 of 311 pass, including the 3 FR-LRN-002 cases | FR-LRN-002 |
| 137 | 2026-12-16 | `017ee99` | Tests | Test evidence from the 311-of-311 run, including UI-61 and UI-62 | FR-LRN-002 |
| 138 | 2026-12-16 | `f379847` | Documentation | FRD 1.11 and the requirements page: history up to 017ee99, 137 commits | — |
| 139 | 2026-12-16 | `510032e` | Tests | UI-61 and UI-62 keep the screenshots of every device they open | FR-LRN-002 |
| 140 | 2026-12-16 | `07f5b2b` | Tests | Test report: 311 of 311 pass, with all the screenshots of UI-61 and UI-62 | FR-LRN-002 |
| 141 | 2026-12-16 | `ecd4ff7` | Tests | Test evidence from the same 311-of-311 run, with all the screenshots of UI-61 and UI-62 | FR-LRN-002 |
| 142 | 2026-12-16 | `cc72d4a` | Documentation | FRD 1.11 and the requirements page: history up to ecd4ff7, 141 commits | — |
| 143 | 2026-12-16 | `ba711f7` | Maintenance | Invoices: the unused Stripe gateway name is gone; checkout uses Razorpay only | FR-PAY-002 |
| 144 | 2026-12-16 | `fbf4969` | Maintenance | .env.example: the unused Stripe settings are gone | FR-PAY-002 |
| 145 | 2026-12-16 | `9a5904e` | Documentation | FR-PAY-002 is built: Stripe is withdrawn, checkout uses Razorpay only | FR-PAY-002 |
| 146 | 2026-12-16 | `4d1b01b` | Documentation | Finding F-23 (payouts within India only) no longer names Stripe | FR-INS-001, FR-INS-020 |
| 147 | 2026-12-16 | `f45e659` | Documentation | Requirements page: FR-PAY-002 is built without Stripe; 43 built, 21 partly built | FR-PAY-002 |
| 148 | 2026-12-16 | `e6a3282` | Documentation | FRD 1.11: Stripe is withdrawn from FR-PAY-002, which is built; Phase 1 is 37 of 53 | FR-PAY-002 |
| 149 | 2026-12-16 | `48f7e69` | Documentation | Developer manual: payments through Razorpay only, without the Stripe settings | FR-PAY-002 |
| 150 | 2026-12-16 | `e9da009` | Documentation | FRD 1.11: history up to 48f7e69, 149 commits | — |
| 151 | 2026-12-16 | `74262c7` | Documentation | Requirements page: history up to 48f7e69, 149 commits | — |
| 152 | 2026-12-16 | `0370968` | Documentation | Test bed document: all 32 end-to-end files, 128 requirements and what to do if a run fails | — |
| 153 | 2026-12-16 | `41c14c2` | Tests | Test documents from a new full run: 311 of 311 pass, with FR-PAY-002 built without Stripe | FR-PAY-002 |
| 154 | 2026-12-16 | `1e31c10` | Tests | Test evidence from the same 311-of-311 run | FR-PAY-002 |
| 155 | 2026-12-16 | `88a2ca6` | Tests | Requirement traceability: all 128 requirements mapped to the 311 test cases, and back | — |
| 156 | 2026-12-16 | `3c7aa6a` | Tests | Test reports: every full run writes Requirement_Traceability.md | — |
| 157 | 2026-12-16 | `d4d3822` | Tests | Test runner: its closing message lists Requirement_Traceability.md | — |
| 158 | 2026-12-16 | `f213831` | Documentation | Test bed document: describes Requirement_Traceability.md | — |
| 159 | 2026-12-16 | `f4639ec` | Documentation | Docs index: links Requirement_Traceability.md | — |
| 160 | 2026-12-16 | `1a5c583` | Feature | Course player: a page with a video completes at 90% watched, or when the learner marks it complete | FR-LRN-003 |
| 161 | 2026-12-16 | `fc104d2` | Tests | Tests: completing a video page by watching or by hand (UT-VID-03, API-VID-03, UI-63, UI-64) | FR-LRN-003 |
| 162 | 2026-12-16 | `8b85b02` | Documentation | Documents: FR-LRN-003 is built; 44 built, 20 partly built, Phase 1 is 38 of 53 | FR-LRN-003 |
| 163 | 2026-12-16 | `764d939` | Tests | Test reports and screenshots: 315 of 315 pass, with FR-LRN-003 built | FR-LRN-003 |
| 164 | 2026-12-16 | `04b7c61` | Documentation | FRD 1.11: history up to 764d939, 163 commits | — |
| 165 | 2026-12-16 | `8636c1d` | Documentation | Requirements page: history up to 764d939, 163 commits | — |
| 166 | 2026-12-16 | `5f61371` | Documentation | Developer manual: release steps done by hand, and the current status and next steps as of 16 December | — |
| 167 | 2026-12-16 | `e4bd714` | Feature | Course player: the contents list shows how long each page, lesson and module takes, and uploaded videos count in the time | FR-LRN-004, FR-DSC-004 |
| 168 | 2026-12-16 | `ee88977` | Tests | Tests: page times in the player's contents list (UT-VID-04, API-LRN-13, API-VID-04, UI-65) | FR-LRN-004 |
| 169 | 2026-12-16 | `70c21b9` | Documentation | Documents: FR-LRN-004 is built; 45 built, 19 partly built, Phase 1 is 39 of 53 | FR-LRN-004 |
| 170 | 2026-12-16 | `c99b3fb` | Tests | Test reports and screenshots: 319 of 319 pass, with FR-LRN-004 built | FR-LRN-004 |
| 171 | 2026-12-16 | `9f539a3` | Documentation | FRD 1.11: history up to c99b3fb, 170 commits | — |
| 172 | 2026-12-16 | `c6d9a9f` | Documentation | Requirements page: history up to c99b3fb, 170 commits | — |
| 173 | 2026-12-16 | `50a34bf` | Feature | Course builder: drag modules, lessons and pages to a new place in the outline, or move them with the arrow keys | FR-INS-002 |
| 174 | 2026-12-16 | `46cc4ed` | Tests | Tests: moving, adding, renaming and deleting in the outline (UT-BLD-11, UT-BLD-12, API-INS-25, UI-66 to UI-68) | FR-INS-002 |
| 175 | 2026-12-16 | `d0829b6` | Documentation | Documents: FR-INS-002 is built; 46 built, 18 partly built, Phase 1 is 40 of 53 | FR-INS-002 |
| 176 | 2026-12-16 | `9f9cbaa` | Tests | Test reports and screenshots: 325 of 325 pass, with FR-INS-002 built | FR-INS-002 |
| 177 | 2026-12-16 | `19fcbee` | Documentation | FRD 1.11: history up to 9f9cbaa, 176 commits | — |
| 178 | 2026-12-16 | `ddc6065` | Documentation | Requirements page: history up to 9f9cbaa, 176 commits | — |
| 179 | 2026-12-16 | `c9b039a` | Feature | Course details: a thumbnail, a promo video and the language the course is taught in | FR-INS-005 |
| 180 | 2026-12-16 | `d7f23e2` | Tests | Tests: thumbnail, promo video and course language (UT-BLD-13, API-INS-26, API-INS-27, UI-69, UI-70) | FR-INS-005 |
| 181 | 2026-12-16 | `ac739b3` | Documentation | Documents: FR-INS-005 is built; 47 built, 17 partly built, Phase 1 is 41 of 53 | FR-INS-005 |
| 182 | 2026-12-16 | `cc963a2` | Tests | Test reports and screenshots: 330 of 330 pass, with FR-INS-005 built | FR-INS-005 |
| 183 | 2026-12-16 | `495511c` | Documentation | FRD 1.11: history up to cc963a2, 182 commits | — |
| 184 | 2026-12-16 | `b8e1074` | Documentation | Requirements page: history up to cc963a2, 182 commits | — |
| 185 | 2026-12-16 | `feca40a` | Feature | Course builder: mark any page as a free preview | FR-INS-004 |
| 186 | 2026-12-16 | `bab7aa6` | Tests | Tests: free previews chosen page by page (UT-BLD-14, API-INS-28, UI-71, UI-72) | FR-INS-004 |
| 187 | 2026-12-16 | `62a0584` | Documentation | Documents: FR-INS-004 is built; 48 built, 16 partly built, Phase 1 is 42 of 53 | FR-INS-004 |
| 188 | 2026-12-16 | `e9372a8` | Tests | Test reports and screenshots: 334 of 334 pass, with FR-INS-004 built | FR-INS-004 |
| 189 | 2026-12-16 | `39d4aa2` | Tests | Tests: UI-72 checks the Preview label and link of each free page on the course page | FR-INS-004 |
| 190 | 2026-12-16 | `89e16ee` | Documentation | FRD 1.11: history up to e9372a8, 188 commits | — |
| 191 | 2026-12-16 | `33d407b` | Documentation | Requirements page: history up to e9372a8, 188 commits | — |
| 192 | 2026-12-16 | `b2d954f` | Tests | Test reports and screenshots: 334 of 334 pass, with the Preview label check in UI-72 | FR-INS-004 |
| 193 | 2026-12-16 | `5f6c10c` | Documentation | FRD 1.11: history up to b2d954f, 192 commits | — |
| 194 | 2026-12-16 | `67d7ec4` | Documentation | Requirements page: history up to b2d954f, 192 commits | — |
| 195 | 2026-12-16 | `ac66cd6` | Feature | Admins and content moderators edit any course directly and publish it with a note to its instructor | FR-ADM-003 |
| 196 | 2026-12-16 | `cfbb8ab` | Tests | Tests: editing a course directly (API-ADM-06 to 09, UI-73, UI-74) | FR-ADM-003 |
| 197 | 2026-12-16 | `e541130` | Documentation | Documents: FR-ADM-003 is built; 49 built, 15 partly built, Phase 1 is 43 of 53 | FR-ADM-003 |
| 198 | 2026-12-16 | `665e300` | Tests | Test reports and screenshots: 340 of 340 pass, with FR-ADM-003 built | FR-ADM-003 |
| 199 | 2026-12-16 | `207cd59` | Documentation | FRD 1.11: history up to 665e300, 198 commits | — |
| 200 | 2026-12-16 | `3ec0dc1` | Documentation | Requirements page: history up to 665e300, 198 commits | — |
| 201 | 2026-12-16 | `eeb1ba0` | Feature | Admins and content moderators add, rename, move and reorder categories on Admin › Categories | FR-ADM-002 |
| 202 | 2026-12-16 | `559d0d4` | Tests | Tests: managing categories (API-ADM-10 to 13, UI-75, UI-76) | FR-ADM-002 |
| 203 | 2026-12-16 | `f12c8c7` | Documentation | Documents: FR-ADM-002 is built; 50 built, 14 partly built, Phase 1 is 44 of 53 | FR-ADM-002 |
| 204 | 2026-12-16 | `4fb9796` | Tests | Test reports and screenshots: 346 of 346 pass, with FR-ADM-002 built | FR-ADM-002 |
| 205 | 2026-12-16 | `a5ac719` | Documentation | FRD 1.11: history up to 4fb9796, 204 commits | — |
| 206 | 2026-12-16 | `8e8cb2f` | Documentation | Requirements page: history up to 4fb9796, 204 commits | — |
| 207 | 2026-12-16 | `a6e323d` | Feature | Reviewers go through a quality checklist before approving a course or sending it back | FR-ADM-004 |
| 208 | 2026-12-16 | `289fbe4` | Tests | Tests: the quality checklist (API-ADM-14 to 17, UI-77, UI-78, UT-CHK-01, UT-CHK-02) | FR-ADM-004 |
| 209 | 2026-12-16 | `1303300` | Documentation | Documents: FR-ADM-004 is built; 51 built, 13 partly built, Phase 1 is 45 of 53 | FR-ADM-004 |
| 210 | 2026-12-16 | `6431af8` | Tests | Test reports and screenshots: 354 of 354 pass, with FR-ADM-004 built | FR-ADM-004 |
| 211 | 2026-12-17 | `4b033da` | Documentation | FRD 1.11: history up to 6431af8, 210 commits | — |
| 212 | 2026-12-17 | `2981582` | Documentation | Requirements page: history up to 6431af8, 210 commits | — |
| 213 | 2026-12-17 | `d936d07` | Feature | Learners put several courses in a cart and buy them in one payment | FR-PAY-001 |
| 214 | 2026-12-17 | `ab4e0ac` | Tests | Tests: the cart (API-PAY-10 to 13, UI-79, UI-80, UT-INV-05) | FR-PAY-001 |
| 215 | 2026-12-17 | `dec2b58` | Documentation | Documents: FR-PAY-001 is built; 52 built, 12 partly built, Phase 1 is 46 of 53 | FR-PAY-001 |
| 216 | 2026-12-17 | `ca59ab1` | Tests | Test reports and screenshots: 361 of 361 pass, with FR-PAY-001 built | FR-PAY-001 |

## All requirements

Status: **Built** means the requirement is fully built and tested; **Partly built** means some of it is built and that part is tested; **Not started** means nothing is built yet. "Built in" lists the commits that worked on it.

### 3.1 Account and profile

6 of 8 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-ACC-001 | Users can sign up with email and password. | Must | P1 | Built | Email sign-up in three steps, email log-in, log-out and sessions. | `bbe4702`, `03000da`, `0a63185`, `1c63f8d`, `3c1e3fc`, `8e08a4b` |
| FR-ACC-002 | Users can sign up and log in with Google, LinkedIn or GitHub. | Must | P1 | Built | Sign up and log in with Google, LinkedIn or GitHub (OAuth 2.0 / OpenID Connect, with a signed state cookie, and PKCE for Google). A provider account already linked signs in; a verified provider email that matches an account links to it; someone new confirms their name and country and accepts the Terms before the account is created. Without provider keys (development), each provider is a local test sign-in page. Not yet tried with real provider apps (F-08). | `2447729` |
| FR-ACC-003 | The system sends a verification email; unverified accounts cannot buy courses. | Must | P1 | Built | The email is verified with a 6-digit code before the account is created, so there are no unverified accounts; checkout needs a signed-in (so verified) account. Courses can be bought one at a time (FR-PAY-001). | `0a63185`, `1c63f8d`, `3c1e3fc` |
| FR-ACC-004 | Users can reset a forgotten password through a time-limited email link. | Must | P1 | Built | Reset link by email, valid 30 minutes, one use, newest only; last 3 passwords blocked. | `03000da`, `0a63185`, `1c63f8d` |
| FR-ACC-005 | Users can edit a profile with name, photo, headline, bio and interests. | Must | P1 | Built | Account page > Profile: photo (JPEG, PNG or WebP up to 5 MB, cropped to a 400 px WebP without location or camera details), name, headline (60), bio (1000) and up to 10 interests with catalog subjects suggested. The photo shows in the header, and an instructor's photo, headline and bio on their course pages. | `2447729`, `3c1e3fc` |
| FR-ACC-006 | Users can turn on two-factor authentication. | Should | P2 | Built | Built as two-step sign-in with a code by email (no authenticator app). In Account › Signing in (/account#two-step) a person turns it on with a 6-digit code emailed to them, which proves the address works; they then get 10 one-time backup codes (like k7q2m-x9pab, without look-alike characters), shown once to download or copy and kept only as SHA-256 hashes. Turning it on signs out their other devices. With it on, the right password, or Google, LinkedIn or GitHub, no longer signs in: a 6-digit code is emailed (in the subject, valid 10 minutes, 5 wrong tries, a new one after 60 seconds, at most 5 per sign-in) and a signed, httpOnly cookie carries the sign-in for 15 minutes to the code page (/login/two-step), where the code or a backup code finishes it and returns them where they were going. Codes are kept as HMACs and work once; a newer sign-in ends the older. Making new backup codes and turning it off also need an emailed code; each change, and each backup code used, is emailed. Staff (content moderators, support, finance and super admins) must use it: they can't turn it off, and until it is on every admin screen and API refuses them (403 TWO_STEP_REQUIRED) and the web app sends them to turn it on; the seeded staff accounts have it on. For someone who can reach neither their email nor a backup code, Admin › Users has Turn off two-step sign-in, with a reason of at least 10 characters, kept in the audit log (user.two-step-off) and emailed to them; support admins may do it for learners and instructors, only a super admin for staff. The data download says whether it is on and how many backup codes are left, never the codes. Tested by UT-TWO-01, API-TWO-01 to 06, UI-58 and UI-59 (e2e/32-two-step.test.mjs); the test log-in helper finishes the code step for staff. | `4f2fe96` |
| FR-ACC-007 | Users can set notification, language and time zone preferences. | Should | P2 | Built | Account › Preferences (/account#preferences) sets the three preferences. Notifications: which optional notifications come on each channel, built as FR-NOT-007. Time zone: chosen from every IANA time zone, labelled with its offset ("Asia/Kolkata (GMT+5:30)"), with the device's own time zone offered when it differs; old names such as Asia/Calcutta are saved under their current ones. Every date and time Qademy shows (Account, Purchases, reviews, My courses, the course builder and review, Admin › Users, the audit log, Instructor verification, the Refresh button) and the purchase email use it; guests and new accounts see India time, and tax invoices and certificates always show India time (IST). Language: Qademy's pages are in English (translation is FR-ADV-008), so the preference is the languages someone learns in (up to 10). The catalog and search start filtered to them, saying so, with Show all languages and Any language to see every course; a language picked in the filter wins. The globe in the header and footer opens Course languages (/course-languages) for guests too, whose choice is kept in a cookie on the device; the footer names the chosen languages. The time zone and course languages are kept with the account, carried in the session, and included in the data download. Tested by UT-PREF-01 and 02, API-PREF-01 to 04, UI-56 and UI-57 (e2e/31-preferences.test.mjs); UI-42 checks the Course languages page for accessibility. | `0d175ca` |
| FR-ACC-008 | Users can download their data and delete their account. | Must | P1 | Built | Account page (account menu > Account): Download my data gives a JSON file with everything kept about the person; Delete my account asks for the password (or the email for Google, LinkedIn or GitHub accounts), removes the personal data, signs out everywhere and sends a confirmation email. Orders are kept without name or email for tax; instructors with courses and staff are referred to support. | `2447729`, `3c1e3fc`, `8e08a4b`, `b6ceafc` |

### 3.2 Course discovery

7 of 9 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-DSC-001 | The catalog lists published courses by category and subcategory. A new category or subcategory appears in the catalog and the Explore menu as soon as a course is published into it. | Must | P1 | Built | The catalog (/courses and GET /api/catalog/categories, /catalog/courses) lists published courses by category and subcategory: Programming languages with Python, C, C++ and JavaScript, imported from the course packages. | `00cd50f`, `3720a07`, `bfe464c`, `621a40d`, `3c1e3fc` |
| FR-DSC-002 | Users can search courses by keyword, with typo tolerance. | Must | P1 | Built | Typed searches go to Meilisearch, which forgives typos (one wrong, missing or swapped letter in words of 5 letters or more, two from 9: "pyhton" finds Python, "data analytcs" finds Python for Data Analytics) and looks through each course's title, subtitle, category, outcomes, syllabus (module and page titles), description and instructor, best matches first (a title match above a description match). Hyphenated words are searched whole. A search that names a category shows that category, and the level filter and the other sorts still apply. The API rebuilds the index whenever the published catalog changes (a course published, changed, unpublished or imported). If Meilisearch is down, search falls back to the database over the title, subtitle, category, syllabus and description, without typo tolerance, title matches first. Searches are plain text: \, % and _ match only themselves, quotes and injection attempts are words to find, and a search is at most 100 characters. Tested by UT-SRC-01, API-SRC-01 to 04 and UI-46, in e2e/27-search.test.mjs. | `3720a07`, `1c377ba`, `3c1e3fc`, `b3b3c89`, `237863a` |
| FR-DSC-003 | Search results can be filtered by price, level, rating, duration, language and topic, and sorted by relevance, rating, newest or price. | Must | P1 | Built | Filters by topic (category, subcategory), level, price (free or paid), rating (4.5, 4.0, 3.5 or 3.0 and up; courses not rated yet are left out), study time (0–1, 1–3, 3–6, 6–17 or 17+ hours) and language, alone or together and with a search. Each choice shows how many courses it would give with the other filters applied, and a choice that would give none is shown but can't be picked; Clear filters removes them. Sorts by relevance (a search's best matches first; Recommended without a search), highest rated, newest, price low to high, price high to low and title. The course page shows the course's language. Wrong filter values are refused (400). Tested by UT-FLT-01, API-FLT-01, API-FLT-02 and UI-47, in e2e/28-catalog-filters.test.mjs. | `3720a07`, `b3b3c89` |
| FR-DSC-004 | The course page shows title, subtitle, syllabus, learning outcomes, requirements, instructor bio, rating, enrollment count, price and last-updated date. | Must | P1 | Built | The course page shows title, subtitle, syllabus, learning outcomes, requirements, instructor bio and photo, price, last-updated date, the number of learners enrolled (once there are any), and the rating: the average of the learners' reviews (FR-COM-002) with its stars and count, linking to the reviews, or "New, no ratings yet". | `3720a07`, `fd7f54a`, `3c1e3fc`, `4c75104`, `e4bd714` |
| FR-DSC-005 | Guests can watch preview lectures marked as free by the instructor. | Must | P1 | Built | Anyone, signed in or not, can open a course's free preview pages in the player (/learn/<slug>); the rest of the course is replaced by a locked notice before it leaves the server. Instructors choose in the course builder how many pages at the start are free (any number, or all), and can add or take out single pages (FR-INS-004); imported courses default to the first 5, set in the catalog file. A video on a free preview page plays without an account, and the videos on the other pages are not sent. | `148a8ac`, `32dd9a1`, `8e08a4b` |
| FR-DSC-006 | Users can add courses to a wishlist. | Should | P2 | Not started | — | — |
| FR-DSC-007 | The home page shows trending, bestseller and new-course sections. | Should | P2 | Partly built | The home page shows a Trending courses section and other bands with fixed sample content; bestseller and new-course sections, and real course data, are not built. | `00cd50f` |
| FR-DSC-008 | The system recommends courses based on interests and learning history. | Could | P3 | Not started | — | — |
| FR-DSC-009 | The home page's skill and certification links open the courses on that topic, or say Coming soon when the topic has no course yet. | Should | P2 | Built | Each footer skill link opens /courses?topic=…, which lists the courses whose category is that topic or whose title contains it as a whole word, or shows a Coming soon panel with a link to all courses. | `1c377ba`, `621a40d` |

### 3.3 Learning experience

10 of 14 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-LRN-001 | The video player supports play, pause, seek, speed (0.5x to 2x), quality selection, captions and full screen. | Must | P1 | Built | Lesson pages can show a hosted video, an HLS stream (.m3u8) or an MP4 or WebM file at an https address, in Qademy's own player in the course player: play and pause, seek (bar, 10-second skips, keyboard), speed 0.5x to 2x, quality (Auto or a fixed height, for HLS streams with several qualities, through hls.js), captions from WebVTT files in up to five languages, volume and full screen, all usable from the keyboard. The chosen speed and captions language are remembered. YouTube and Vimeo links keep their own embedded players. Uploading and converting videos (FR-INS-003) is not built, so videos are hosted elsewhere for now. | `8e08a4b`, `da5cd62` |
| FR-LRN-002 | The player resumes each lecture from the last watched position. | Must | P1 | Built | The player reopens the last page the learner viewed, and the video on each page carries on where the learner stopped it, on any device. For enrolled learners the place is kept on the server (LectureProgress.positionSeconds): sent every 10 seconds of playing, on pause and on leaving, and kept in the browser until it can be sent when the connection is lost. This covers uploaded and hosted videos and YouTube and Vimeo links. A video watched to the end starts again. Guests' places are kept in their browser only. Tested by API-VID-02, UI-28, UI-61 and UI-62. | `148a8ac`, `970fa64`, `bf3e673` |
| FR-LRN-003 | A lecture is marked complete automatically at 90% watched, or manually by the learner. | Must | P1 | Built | A page with a video completes when the learner has watched 90% of it, or presses Mark as complete under the video; opening it no longer completes it. Only what really played counts: skipped time does not, a part watched twice counts once, and watching adds up over visits and devices (LectureProgress.watched). The row under the video shows the share watched, and My learning says how many videos are still open. This covers uploaded and hosted videos and YouTube and Vimeo links. Text and lab pages have nothing to watch and are complete when opened; quiz pages complete at the pass mark and can't be marked by hand. Pages completed before this rule stay complete. Tested by UT-VID-03, API-VID-03, API-LRN-07, UI-63 and UI-64. | `148a8ac`, `1a5c583` |
| FR-LRN-004 | The course sidebar shows sections, lectures, durations and completion ticks. | Must | P1 | Built | The contents list in the course player shows modules, lessons and pages with their completion ticks, taken from the server, and how long each page takes, with totals for each lesson and module. The times are the estimates of the course page: reading at 180 words a minute, plus the length of an uploaded video, time for code and labs, and a quiz's time limit. The length of a YouTube, Vimeo or hosted video is not known, so its page says "+ video" after the time. Guests see the times of locked pages too. Tested by UT-VID-04, API-LRN-13, API-VID-04 and UI-65. | `148a8ac`, `b711ee2`, `e4bd714` |
| FR-LRN-005 | Learners can download resources attached to a lecture (PDF, code, slides). | Must | P1 | Built | Reading, code and lab pages carry downloads: in the course builder's Downloads section instructors upload up to 10 files of 50 MB each (PDFs, slides, documents, spreadsheets, code, text, data, ZIP and images; other types are refused), rename and remove them. The player lists a page's downloads under its text. Enrolled learners download every page's files; everyone else only the free preview pages'. Files are served only when listed on a page the learner may open, as attachments under their names (code and text as plain text). Approval records them as Resource rows. Tested by API-RES-01 to 03 and UI-39, in e2e/22-lecture-resources.test.mjs. | `2f426ac`, `38e9160` |
| FR-LRN-006 | Courses can include text articles as lectures. | Must | P1 | Built | Courses are made of text lesson pages (imported from the course packages) shown in the course player. | `148a8ac`, `3c1e3fc` |
| FR-LRN-007 | Courses can include quizzes with multiple choice (one or more right answers), true/false and fill-in-the-blank questions (the learner picks or types the missing part, which can be inside code), with an optional time limit, scores and explanations. Explanations are shown when the learner reviews the answers and can include code examples, program output and tips. | Should | P2 | Partly built | Course quizzes and tests have multiple-choice (one or several right answers) and fill-in-the-blank questions, where the blank is filled by picking a choice or by typing the answer (with accepted answers and an optional letter-case rule), with scores and explanations; each score is recorded (QuizAttempt). Quizzes can have no time limit. The explanations, shown in the answer review, can teach with code, program output and tip boxes (their examples run: FR-LRN-014). There is no separate true/false kind (a two-choice question is used). The score is worked out in the browser, not on the server (see finding F-12). | `148a8ac`, `32dd9a1`, `549be04` |
| FR-LRN-008 | Learners can submit assignments and projects for instructor or peer review. | Should | P2 | Not started | — | — |
| FR-LRN-009 | Learners can take notes and bookmarks linked to video timestamps. | Should | P2 | Not started | — | — |
| FR-LRN-010 | Lectures show a searchable transcript that jumps to the matching time. | Could | P2 | Not started | — | — |
| FR-LRN-011 | Courses can include coding exercises with an in-browser editor and automatic test checks. | Could | P4 | Partly built | Code pages and labs have an in-browser editor that runs Python, C, C++ and JavaScript, with hints and sample solutions. There are no automatic test checks of the learner’s code. | `148a8ac` |
| FR-LRN-012 | The mobile app lets learners download lectures for offline viewing. | Should | P3 | Not started | — | — |
| FR-LRN-013 | The interface supports dark mode, keyboard navigation and screen readers (WCAG 2.1 AA). | Must | P1 | Built | Dark mode: a System / Light / Dark theme menu in the header, the footer (on phones) and the course player's top bar, kept in the qademy-theme cookie and applied before the first paint; System follows the device. The dark palette meets AA contrast (4.5:1 for text). The course player shows the site's theme, switches with it at once, and its colour menu offers the same System, Light and Dark. Keyboard: a Skip to main content link on every page, menus and dialogs by keyboard (arrows, Escape, focus returned), a visible focus ring in both themes, and the player's dead Prev and Next out of the Tab order. Screen readers: names and labels fixed where axe-core found them missing or mismatched. axe-core finds no WCAG 2.1 A or AA problem on 17 pages of every role in both themes, with menus and the checkout open and inside the player, and no page scrolls sideways at 320 px. Tested by UI-40 to UI-42, in e2e/23-accessibility.test.mjs. Not yet checked: a session with a real screen reader (NVDA, VoiceOver), and every lesson page of every course package. | `e207cac`, `56aa9f4` |
| FR-LRN-014 | Code examples in lessons and in quiz explanations can be run in the browser: Python, JavaScript and SQL, and C or C++ in C and C++ courses. JSON examples can be checked, with the mistake located, and HTML can be previewed. A program can read input the learner types, and a run longer than 10 seconds is stopped. | Should | P2 | Built | js/try-it.js in the course player adds Run (or Check) buttons to lesson code boxes and to the examples in quiz explanations once the answers are reviewed, never during the quiz. Python and SQL run in Pyodide, JavaScript in a worker, C and C++ with the player's compiler; JSON is checked with the line and column of a mistake and can be used in a JavaScript program; HTML is previewed. Input goes in a box; a run is stopped after 10 seconds. | `32dd9a1`, `621a40d` |

### 3.4 Engagement and community

1 of 6 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-COM-001 | Learners can post questions on a lecture; others can reply and upvote. | Should | P2 | Not started | — | — |
| FR-COM-002 | Learners who are enrolled can rate a course (1 to 5 stars) and write a review. | Should | P2 | Built | Learners enrolled in a course rate it from 1 to 5 stars on its page (Reviews), with an optional written review of up to 2,000 characters; one each, which they can change (marked edited) or delete. Not the course's own instructor, and only published courses. Reviews show newest first, ten at a time, with the reviewer's first name and last initial and their photo, under the course rating and how many reviews give each number of stars; reviews hidden by an admin don't count (hiding them is FR-ADM-005, not built). A review is kept as written and shown only as text, on the course page and in the instructor's email. Tested by UT-REV-01, API-REV-01 to 04 and UI-45, in e2e/26-course-reviews.test.mjs. | `4c75104` |
| FR-COM-003 | Learners receive announcements posted by the instructor. | Should | P2 | Not started | — | — |
| FR-COM-004 | Learners can join study groups or cohorts for a course. | Could | P3 | Not started | — | — |
| FR-COM-005 | Learners earn streaks, badges and points; an optional leaderboard ranks them. | Could | P3 | Not started | — | — |
| FR-COM-006 | Users can report a review, question or answer as inappropriate. | Should | P2 | Not started | — | — |

### 3.5 Certificates and learning paths

2 of 4 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-CRT-001 | The system issues a PDF certificate when a learner completes 100% of a course. | Must | P1 | Built | Completing all of a course's pages for the first time issues a certificate and emails it ("Your certificate for …"); courses completed earlier get theirs, without an email, when the learner opens My learning. The PDF (A4 landscape, with the learner, course, instructor, date, certificate ID and the address to check it) is drawn when it is downloaded. My learning links to each certificate. | `549be04`, `3c1e3fc` |
| FR-CRT-002 | Each certificate has a unique ID and a public verification URL. | Must | P1 | Built | Each certificate has a unique ID such as 7K3M-9P2X-WT4R (60 random bits, no look-alike letters) and a public page at /certificates/<ID> that anyone can open to check it, with a Download PDF link (/certificate-pdf/<ID>). | `549be04`, `3c1e3fc` |
| FR-CRT-003 | Learners can share a certificate to LinkedIn in one click. | Should | P2 | Not started | — | — |
| FR-CRT-004 | Admins can group courses into learning paths that award one combined credential. | Could | P3 | Not started | — | — |

### 3.6 My Learning dashboard

3 of 5 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-DSH-001 | The dashboard lists enrolled courses with progress percentage. | Must | P1 | Built | My learning lists the courses the learner is enrolled in with their progress percentage and pages completed (GET /api/learning/my-courses). | `148a8ac`, `ed525de`, `549be04`, `3c1e3fc` |
| FR-DSH-002 | A Continue button opens the last lecture the learner watched. | Must | P1 | Built | Continue (My learning) and Continue learning (course page) open the last page the learner viewed. | `148a8ac` |
| FR-DSH-003 | Learners can see purchase history and download invoices. | Must | P1 | Built | Purchases lists every order with its amount (GST included), payment method, receipt number and status, and a PDF download of the tax invoice (or receipt) of each paid order. Orders paid before invoices existed get theirs on first download. | `be9eee0`, `08593ac`, `fbba83e`, `3c1e3fc` |
| FR-DSH-004 | Learners can set weekly learning goals and get reminders. | Could | P3 | Not started | — | — |
| FR-DSH-005 | Learners can archive courses to hide them from the main list. | Could | P2 | Not started | — | — |

### 4.1 Course creation

12 of 13 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-INS-001 | Any verified user can apply to become an instructor by accepting the instructor terms and adding payout details. | Must | P1 | Built | Teach on Qademy (/instructor) offers Apply to teach (/instructor/apply) to any learner whose email address is verified: they accept the Instructor Terms (/instructor/terms, versioned) and give payout details, an Indian bank account (name, account number typed twice, IFSC) or a UPI ID, and become an instructor at once (courses are still reviewed before they are published, and identity and tax details are checked before the first payout, FR-ADM-009). The details go to the payout provider (RazorpayX with PAYOUTS_PROVIDER=razorpayx; a local sandbox in development); Qademy keeps only its token and a masked label such as "Bank account ••••6543 (HDFC0001234)". Instructors see and change them at /instructor/payout; an instructor made by an admin is asked to accept the terms and add them. Each step is emailed and written to the audit log; support sees the terms version and masked details in Admin › Users, and the data download includes them masked. RazorpayX is not yet tried with real keys (F-22); payouts outside India are not supported (F-23). | `b6ceafc`, `d9b6330` |
| FR-INS-002 | The course builder lets instructors add, rename, delete and drag-and-drop reorder sections and lectures. | Must | P1 | Built | The course builder adds, renames, deletes and reorders modules, lessons and pages. Each has a handle to drag it by: a lesson can go to any module and a page to any lesson, a line shows where it will land, and a closed module or lesson opens when the item is held over it. The up and down arrow keys on a handle do the same moves, and the up/down buttons still work. Locked modules and lessons keep their place and take nothing in; a note says why. Each move is one undo step. Tested by UT-BLD-11, UT-BLD-12, API-INS-25 and UI-66 to UI-68. | `d4d0eee`, `89b6627`, `3c1e3fc`, `50a34bf` |
| FR-INS-003 | Instructors can upload videos up to 4 GB each; the system transcodes them to HLS at 360p, 720p and 1080p. | Must | P1 | Built | Instructors upload a video to a reading page in the course builder (MP4, MOV, M4V, WebM, MKV or AVI, up to 4 GB), sent in 8 MB pieces that carry on from the last one received after a dropped connection, with progress and Cancel. The worker transcodes it with ffmpeg to HLS at 360p, 720p and 1080p (never above the source's height; portrait by its width), H.264 and AAC in 6-second segments, and the builder shows its progress, length and qualities. The page plays the stream (/media/videos/<id>/master.m3u8) in Qademy's player with the quality menu. A course can't be submitted while a video is uploading, processing or failed; files that are not videos fail with a reason. ffmpeg comes from FFMPEG_PATH or the PATH. Tested by UT-UPL-01 and 02, API-UPL-01 to 04 and UI-43, in e2e/24-video-upload.test.mjs. Stream addresses are unguessable but not signed (NFR-002). | `d28df10`, `fa29b43` |
| FR-INS-004 | Instructors can attach resources, write article lectures and mark lectures as free previews. Any page can be marked as a free preview, wherever it is in the course: the instructor sets how many pages at the start are free, or all of them, and can add or take out single pages. Anyone can open a free page, with its video and downloads, without enrolling. | Must | P1 | Built | Reading pages in Markdown with an optional video (a YouTube or Vimeo link, or a hosted HLS stream or MP4 or WebM file with captions in up to five languages), code examples in any language, file downloads on reading, code and lab pages (FR-LRN-005), and free previews: the number of pages at the start (any number, or all pages), plus or minus pages chosen one by one with the Free preview box on each page. The choice stays with the page when it moves and in later edits; the outline marks the free pages, and the reviewer sees which they are. Tested by UT-BLD-14, API-INS-28, UI-71 and UI-72. Instructors can also insert a Markdown file (.md, .markdown or .txt) into a page's text: with the text box's Insert file button, or by dropping the file on the text box. It goes in at the cursor, tidied (front matter removed; <sup>, <sub> and <u> turned into the page's own marks), and the builder notes anything the player can't show: diagrams written as PlantUML or Graphviz code, images with a local file path, and other HTML tags. Word (.docx) and PDF files can be inserted too, converted to Markdown in the browser: from Word, headings, bold, italic, ^sup^, ++underline++, ~~strikethrough~~, links, lists and tables are kept and pictures left out (with a note); from a PDF, only the text comes, its headings, paragraphs and lists guessed from the layout, with running headers and page numbers left out. Old .doc files and PDFs with no text (scans) are refused with the reason. Tested by UT-MDI-02, UT-MDI-03, UI-50 and UI-52. Diagrams written as Mermaid code (```mermaid) are drawn as pictures in the course player and the builder's preview, in the colours of the reader's theme; one with a mistake shows its code with a note. Tested by UT-DGM-01, UI-49 and UI-51. A file that isn't Markdown, or that would take the page past 1,00,000 characters, is refused; Undo takes an insert out in one step. Harmful content in a file (script, javascript: links) shows only as text. The page text box and the Course details box scroll on their own. Tested by UT-MDI-01, UT-MDI-04, UI-48 and UI-53. | `d4d0eee`, `2f426ac`, `7769ac6`, `844271a`, `feca40a` |
| FR-INS-005 | Instructors can fill in course details: title, subtitle, description, category, level, language, outcomes, requirements, thumbnail and promo video. The language is the one the course is taught in. The thumbnail is a JPEG, PNG or WebP picture of up to 5 MB, cropped to 16:9 and shown on the course card and the course page; a course without one shows a drawn picture. The promo video is an uploaded video, a YouTube or Vimeo link or a hosted video, which anyone can watch on the course page. The thumbnail and the promo video are optional. | Must | P1 | Built | Title, web address, subtitle, description, category (or a new one proposed by the instructor), level, course language, code language, outcomes (at least one) and requirements. A thumbnail (JPEG, PNG or WebP up to 5 MB, cropped to 16:9) shows on the course card, the course page and My learning; without one the course gets a drawn picture. A promo video (an upload, a YouTube or Vimeo link, or a hosted video) plays on the course page for anyone. Thumbnail and promo video are optional. | `d4d0eee`, `89b6627`, `bfe464c`, `3c1e3fc`, `c9b039a` |
| FR-INS-006 | Courses are saved as drafts and submitted for review; instructors see the review status and any rejection reason. Instructors see their courses grouped by status: being built, awaiting the moderator, waiting for the instructor, and published. | Must | P1 | Built | Drafts are saved as the instructor types and submitted whole for review; the builder shows the status and the reviewer's reason. My courses groups the courses: Building under progress, Awaiting moderator’s response, Moderator waiting for my response and Published. | `d4d0eee`, `89b6627`, `3c1e3fc` |
| FR-INS-007 | Instructors can build quizzes and assignments in the course builder. For each question they choose its kind, can add code in any programming language, set the accepted answers of a typed blank (optionally case-sensitive), and write the explanation with the lesson editor; a quiz has a time limit or none. | Should | P2 | Partly built | Quizzes and tests with multiple-choice questions (one or several right answers) and fill-in-the-blank questions (pick a choice or type the answer, with accepted answers and a letter-case rule), code in any language in the question, a time limit or no limit, a pass mark, and explanations written with the lesson editor (code, output, tip boxes); labs with a sample solution. No graded assignments. | `d4d0eee`, `32dd9a1`, `621a40d` |
| FR-INS-008 | The system generates captions automatically; instructors can edit them. | Could | P3 | Not started | — | — |
| FR-INS-009 | Instructors can update a published course; changes to price or syllabus keep a version history. | Should | P2 | Partly built | Changing a published course opens a new draft; learners keep the approved version until the change is approved. Every approved draft is kept, but there is no screen to compare versions. | `d4d0eee`, `bfe464c` |
| FR-INS-021 | A course needs at least one page to be submitted for review, and admins and content moderators cannot approve a course without one. | Must | P1 | Built | The builder lists "A course needs at least one page." until a page exists; the API refuses to approve a course with no pages (TOO_FEW_PAGES) and the review page says why and disables Approve and publish. | `32dd9a1`, `621a40d` |
| FR-INS-022 | When an admin or content moderator unpublishes a course, it goes back to its instructor with the reason, marked as unpublished, to check, change and submit again. Approving the resubmitted course publishes it again; the review list marks it as an unpublished course coming back. | Must | P1 | Built | Unpublishing sends the course to its instructor as a sent-back change with the reason: My courses (Moderator waiting for my response, marked Unpublished), a notification and a builder banner. On resubmission the review page marks it "Unpublished · resubmitted", Admin › Courses links to the review, and Approve and publish again puts it back in the catalog. A course the builder cannot open is still unpublished, and its instructor is told why. | `edbbb2a`, `21bcb17`, `3c1e3fc` |
| FR-INS-023 | The course player labels each module with the title the instructor gives it in the course builder, for courses built there and for imported ones. | Must | P1 | Built | The module label in the player's breadcrumb and progress bar is always the module's title; an imported package's own short label ("Module 1") is no longer used. Previews are rebuilt (preview format 3). | `7158f7b`, `edbbb2a`, `21bcb17` |
| FR-INS-024 | The course builder’s outline lets instructors lock a module or a lesson so it can’t be changed, moved or deleted by accident, and expand and collapse each module and each lesson, or all of them at once. Locking a module hides its lessons until the instructor opens it; the page being edited is never hidden by a change elsewhere. | Must | P1 | Built | Modules and lessons lock with a padlock (a locked lesson, or everything in a locked module, can’t be changed, moved or deleted, and nothing moves past it). Each module and lesson has a + / − button; a closed one shows how many lessons and pages it holds, and Expand all and Collapse all do every module and lesson. Locking a module (padlock, undo or redo) closes it and unlocking opens it; locked modules start closed. The module and lesson of the selected page open when the selection moves into them, except in a locked module. Tested by UI-37 (opening and closing) and UI-38 (locking hides a module’s lessons), in e2e/21-builder-outline.test.mjs. | `d4d0eee`, `35def75` |

### 4.2 Pricing and promotion

1 of 3 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-INS-010 | Instructors can set a course as free or choose a price from the platform price tiers. | Must | P1 | Partly built | Free or any price in rupees; no platform price tiers. | `ed525de`, `d4d0eee`, `3c1e3fc` |
| FR-INS-011 | Instructors can create coupon codes with a discount, expiry date and usage limit. | Should | P2 | Not started | — | — |
| FR-INS-012 | Instructors can opt in to platform-wide sales and subscription catalogs. | Could | P3 | Not started | — | — |

### 4.3 Student engagement

0 of 4 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-INS-013 | Instructors can answer Q&A threads and mark an answer as the accepted one. | Should | P2 | Not started | — | — |
| FR-INS-014 | Instructors can reply publicly to reviews. | Should | P2 | Not started | — | — |
| FR-INS-015 | Instructors can send announcements and bulk emails to all students in a course. | Should | P2 | Not started | — | — |
| FR-INS-016 | Instructors can grade assignments and give written feedback. | Should | P2 | Not started | — | — |

### 4.4 Analytics and payouts

0 of 4 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-INS-017 | The dashboard shows enrollments, revenue and ratings per course and per period. | Must | P1 | Not started | — | — |
| FR-INS-018 | Analytics show completion rate, lecture drop-off points and quiz results. | Should | P2 | Not started | — | — |
| FR-INS-019 | Instructors can see earnings, pending balance and payout history, and download statements. | Must | P1 | Not started | — | — |
| FR-INS-020 | Payouts run monthly to the instructor's bank or payment account once the balance reaches the minimum threshold. | Must | P1 | Not started | — | — |

### 5. Admin requirements

8 of 14 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-ADM-001 | Admins can search, view, suspend, reactivate and delete user accounts. | Must | P1 | Built | Admin › Users (/admin/users), for super admins and support admins: search accounts by name, email or account id, filter by status (active, suspended, deleted) and role, 25 a page; open an account to see its roles, sign-in methods, last log-in, devices signed in, enrolments, certificates, orders and amount paid, the courses it teaches, and its history. Suspending (with a reason) signs the person out everywhere and refuses log-ins with a message saying the account is suspended; reactivating lets them back in. Deleting (with a reason, typing DELETE to confirm) removes their personal data as deleting their own account does (FR-ACC-008), plus their unpublished drafts, and keeps orders anonymously for tax; it is refused while they teach a course. The person is emailed each time, with the reason. Admins cannot act on their own account, and only super admins act on staff accounts. Admins also edit an account's name and email (a new address is unverified unless they mark it verified; old and new addresses are both told) and give or take away the instructor role; and they can tick several accounts in the list (up to 100) to suspend, reactivate or delete them together, each one checked as on its own and skipped with the reason when it can't be changed. | `8e08a4b`, `da5cd62` |
| FR-ADM-002 | Admins can create, edit and reorder categories and subcategories. Admins and content moderators rename a category, move a subcategory under another category, and choose the order learners see in the Explore menu and the catalog. A category keeps its web address, so links to it and its courses go on working. | Must | P1 | Built | Admin › Categories (/admin/categories) lists every category and subcategory (two levels) with its courses, for admins and content moderators: add one, rename it, move a subcategory under another category, and put them in order with the arrows (API-ADM-10, API-ADM-11, UI-75). Names are unique, and the address is set when a category is added and then stays, so old links and course folders keep working. The Explore menu, the catalog and search follow straight away (API-ADM-13, UI-76), and every change is in the audit log (API-ADM-12). Reviewers can also still add categories while approving a course, including a subcategory the instructor proposed. There is no way to delete a category; one without published courses is not shown to learners. | `d4d0eee`, `bfe464c`, `621a40d`, `eeb1ba0` |
| FR-ADM-003 | Admins can view, edit, unpublish and delete any course. Admins and content moderators can edit any course they don't teach in the course builder, without its instructor, and publish the change themselves with a note that the instructor is sent; the course stays with its instructor. | Must | P1 | Built | Admins and content moderators see every course with its instructor, status, learners and orders at /admin/courses. Edit opens a course in the course builder as a change of their own from the published version, which they publish directly with a note: the instructor is told what changed and keeps the course, and the edit is in the audit log (API-ADM-06, UI-73). A course has one such edit at a time, which another reviewer can take over; nobody edits a course they teach this way (API-ADM-07). It can be open next to the instructor's own change, which is then marked as older than the published version, for the instructor and the reviewer (API-ADM-08, UI-74), and uploaded videos stay usable on both sides (API-ADM-09). They can also hand a course to an instructor, unpublish it with a reason (learners already enrolled keep it, and it goes back to its instructor to check and resubmit; approving their change publishes it again), publish it again directly, and delete an unpublished course nobody enrolled in or bought (its folder is archived). | `bfe464c`, `edbbb2a`, `3c1e3fc`, `ac66cd6` |
| FR-ADM-004 | Admins review submitted courses against a quality checklist and approve or reject them with a reason. A course is approved only when every point of the checklist that applies to it is OK; when it is sent back, the instructor is told what to change on each point. The review list groups courses by status: under review, awaiting review, awaiting the instructor, and published. | Must | P1 | Built | Admins and content moderators preview a submitted course in the player and go through a checklist of nine points: details, content, structure, writing, media, code and quizzes (only when the course has some), price, original work and safety. Approve works once every point is OK (API-ADM-14, UI-77); sending back needs a note or an explanation for each point that needs changes, which the instructor gets in the builder and as a notification (API-ADM-15, UI-78). Progress is saved as the reviewer works (API-ADM-16), and a course submitted again is checked anew, showing what was asked for last time (API-ADM-17). The result is kept with the course and in the audit log. Instructors see the same list in the builder. The review page groups the courses, and a course with no pages cannot be approved. A reviewer's own direct edit (FR-ADM-003) is published without the checklist. | `d4d0eee`, `89b6627`, `bfe464c`, `32dd9a1`, `3c1e3fc`, `a6e323d` |
| FR-ADM-005 | Admins can review reported reviews, questions and answers, and hide or remove them. | Should | P2 | Not started | — | — |
| FR-ADM-006 | Admins can view all transactions and hold or release payouts. | Must | P1 | Not started | — | — |
| FR-ADM-007 | Admins can create platform-wide coupons and timed sales campaigns. | Should | P2 | Not started | — | — |
| FR-ADM-008 | The admin dashboard shows revenue, new users, active learners, enrollments and top courses for a chosen period. | Should | P2 | Not started | — | — |
| FR-ADM-009 | Admins can verify instructors (identity and tax details) before their first payout. | Must | P1 | Built | Instructors give their identity and tax details at /instructor/verification (linked from My courses and Payout details): the name on their PAN card, their PAN, a GSTIN if they have one (its check character and PAN are checked) and a photo or PDF of the PAN card (JPEG, PNG or PDF by its bytes, up to 5 MB). The PAN is checked at once against the PAN register (PAN_CHECK_PROVIDER; a local sandbox in development), then a finance admin or super admin opens Admin › Instructor verification, compares the full PAN and GSTIN with the card, and approves (a name mismatch or an unchecked PAN needs a note; a PAN not in the register can't be approved) or sends the details back with a reason. The decision sets verifiedAt for payouts, deletes the card, and is emailed and notified to the instructor; the same PAN on two accounts is flagged. Qademy keeps the PAN encrypted (AES-256-GCM, DATA_ENCRYPTION_KEY) and shows it masked (ABCPE••••F), as is the GSTIN, in the instructor's pages, Admin › Users, the data download and the audit log; each step and each opening of the details is audit-logged, and deleting the account deletes the details and any card. No real PAN verification provider is connected yet (F-25), and payouts themselves are not built (FR-INS-019, FR-ADM-006). | `5078547` |
| FR-ADM-010 | Admins can edit home-page banners, featured courses and SEO landing pages without a code release. | Should | P2 | Not started | — | — |
| FR-ADM-011 | Admin access uses roles (super admin, content moderator, finance, support) with different permissions. | Must | P1 | Built | Roles decide what each admin sees and does. Course review: admins and content moderators. Accounts (FR-ADM-001): super admins and support admins; only super admins change staff accounts and give or take away admin roles (super admin, content moderator, finance, support), in Admin › Users, and a change takes effect on open sessions at once. The audit log: super admins only. Finance admins have no screens yet, because payouts and refunds are not built. | `d4d0eee`, `3c1e3fc`, `8e08a4b`, `03c1c69`, `da5cd62` |
| FR-ADM-012 | The system keeps an audit log of admin actions: who, what, when and the before and after values. | Must | P1 | Built | Every admin action on courses and accounts is written to the audit log with who did it, when, the reason or note given, and the values before and after: approving a course or a change, sending it back, assigning it to an instructor, unpublishing, publishing again and deleting; suspending, reactivating, editing (name, email, roles) and deleting an account, and people deleting their own. Super admins browse it at /admin/audit, filtered by action, who did it, what it was done to and a date range, open an entry to see before and after, and download the filtered entries as CSV (up to 5000, with spreadsheet formulas defused). Admin actions on payments and categories will be logged when those consoles are built. | `d4d0eee`, `edbbb2a`, `8e08a4b`, `da5cd62`, `b6ceafc` |
| FR-ADM-013 | Unpublishing a course needs a reason. An unpublished course leaves the catalog, search and its course page, and nobody new can enrol in it or buy it; learners already enrolled keep it, with their progress. Admins can publish it again directly. Only an unpublished course that nobody enrolled in or bought can be deleted, and its files are archived, not erased. | Must | P1 | Built | Admin › Courses shows each course's status, learners and orders, with Unpublish (a reason of at least 10 characters), Publish again and Delete. Enrolled learners keep the course in My learning and the player. Delete is refused for a published course or one with learners or orders, and moves the folder to COURSE_ARCHIVE_DIR/deleted/. Every action is audited and the instructor notified. | `edbbb2a`, `21bcb17`, `3c1e3fc` |
| FR-ADM-014 | Every instructor and admin screen has a Refresh button that loads the latest data; in the course builder it saves any pending change first. | Should | P2 | Built | A Refresh button (with the time the screen was loaded) on Admin, Admin › Courses, the review page and review screen, My courses, the course builder and its preview. It reloads the screen; the builder saves pending changes first, so no edit is lost. | `edbbb2a`, `21bcb17` |

### 6. Payments and monetization

3 of 12 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-PAY-001 | Learners can add courses to a cart and check out one or more courses in a single payment. The cart keeps up to 20 paid courses per learner and always sells at the current price: if a price or the cart has changed since the learner saw it, they are shown the new cart before anything is charged. | Must | P1 | Built | Add to cart on a course page puts the course in the learner's cart (/cart), counted in the header (API-PAY-10, UI-79); a visitor logs in first and finds it there (UI-80). Buying the cart is one order and one payment, with one receipt and one invoice listing every course, and enrols the learner in all of them (API-PAY-11); long invoices go on over more pages (UT-INV-05). A cart that changed meanwhile is shown again before paying, and courses that became free or were unpublished are marked and left out of the total (API-PAY-12). A course leaves the cart when the learner gets it in any way (API-PAY-13). A single course can still be bought straight from its page, and orders are listed under Purchases. | `be9eee0`, `3c1e3fc`, `d936d07` |
| FR-PAY-002 | Checkout supports UPI, cards and net banking through Razorpay. | Must | P1 | Built | Checkout uses Razorpay when its keys are set: UPI (Google Pay, PhonePe, Paytm, BHIM and other UPI apps), credit and debit cards, net banking and wallets. The payment is accepted only with a valid Razorpay signature, from the browser or the webhook, and the order records how it was paid. Without keys, development uses a test checkout that offers the same methods. | `be9eee0`, `04011fc`, `3c1e3fc` |
| FR-PAY-003 | Prices show in the learner's local currency where supported. | Should | P2 | Not started | — | — |
| FR-PAY-004 | The system creates a tax invoice (including GST for India) for each purchase and emails it. | Must | P1 | Built | Each paid order is issued a GST tax invoice when it is paid (prices include GST; CGST and SGST in the seller's state; numbered QA/<year>/<serial> per financial year), stored as issued and emailed as a PDF with the receipt. Without the seller's GSTIN set, orders get receipts with no GST. See finding F-16 for the place of supply. | `be9eee0`, `04011fc`, `08593ac`, `fbba83e`, `3c1e3fc` |
| FR-PAY-005 | Learners can apply one coupon code at checkout; the system checks validity, expiry and usage limits. | Should | P2 | Not started | — | — |
| FR-PAY-007 | Each sale is split between instructor and platform by the agreed revenue share; affiliate and instructor-coupon sales can use different shares. | Must | P1 | Not started | — | — |
| FR-PAY-008 | Learners can buy a monthly or annual subscription that unlocks the subscription catalog. | Should | P3 | Not started | — | — |
| FR-PAY-009 | Subscribers can cancel at any time; access continues until the paid period ends. | Should | P3 | Not started | — | — |
| FR-PAY-010 | Users can buy a course as a gift and send it to an email address. | Could | P3 | Not started | — | — |
| FR-PAY-011 | Partners can join an affiliate program and earn a commission on sales from their links. | Could | P3 | Not started | — | — |
| FR-PAY-012 | Business customers can buy seats, assign courses to employees and see team progress reports. | Should | P3 | Not started | — | — |
| FR-PAY-013 | Regional pricing lets admins set lower price tiers for chosen countries. | Could | P3 | Not started | — | — |

### 7. Communication and notifications

3 of 7 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-NOT-001 | The system sends transactional emails: welcome, email verification, password reset, purchase receipt and certificate issued. | Must | P1 | Built | Sign-up code (email verification), welcome, account-exists, password reset, password changed, purchase receipt and certificate issued emails are sent through the worker. | `0a63185`, `1c63f8d`, `549be04`, `3c1e3fc`, `8e08a4b`, `b6ceafc` |
| FR-NOT-002 | Instructors get emails for course approval or rejection, new reviews and payouts sent. | Must | P1 | Partly built | Instructors are emailed and notified on Qademy when a reviewer publishes their course or sends it back with changes (with the reviewer's note); when an admin unpublishes, deletes or hands them a course; and when a learner reviews one of their courses (the stars, the reviewer's name and the review, linking to it; changes to a review are not sent). Each kind of email can be turned off (FR-NOT-007), "Your courses" and "Reviews of your courses" separately. Emails for payouts sent are not built, because payouts (FR-INS-019, FR-INS-020, FR-ADM-006) are not built yet. Tested by API-NPF-02, API-NPF-04, API-REV-03 and API-REV-04. | `4c75104` |
| FR-NOT-003 | Users see in-app notifications for Q&A replies, announcements and grading results, with an unread count. | Should | P2 | Not started | — | — |
| FR-NOT-004 | The system sends learning reminders and re-engagement emails to learners inactive for 7 days. | Should | P2 | Not started | — | — |
| FR-NOT-005 | Admins can send newsletters and marketing emails to chosen user segments. | Could | P3 | Not started | — | — |
| FR-NOT-006 | The mobile app sends push notifications for reminders and replies. | Should | P3 | Not started | — | — |
| FR-NOT-007 | Users can choose which notification types they get on each channel; marketing emails include a one-click unsubscribe link. | Must | P1 | Built | People choose in Account › Notifications which optional notifications they get, by email and on Qademy (in-app), each saved as soon as it changes: "Your courses" for instructors, "Courses waiting for review" for reviewers, and "Offers and news" (email only; it is the sign-up opt-in) for everyone. The page lists what is always sent (sign-up codes and passwords, receipts, certificates, changes an admin makes to the account). Every optional email names why it was sent and carries a signed unsubscribe link that works without logging in: opening it unsubscribes from that one kind, with undo, and mail apps' Unsubscribe button works through the List-Unsubscribe and List-Unsubscribe-Post headers (RFC 8058). Tested by UT-NOT-01, API-NPF-01 to 04 and UI-44, in e2e/25-notification-prefs.test.mjs. Qademy sends no marketing emails yet (FR-NOT-005); when it does, they go through the same choices and links. | `4c75104` |

### 8. Advanced features

0 of 9 built or partly built.

| ID | Requirement | Priority | Phase | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- | --- |
| FR-ADV-001 | An AI tutor answers learner questions using the course content and cites the lecture and timestamp it used. | Could | P4 | Not started | — | — |
| FR-ADV-002 | The system summarizes each lecture with AI and shows the summary under the video. | Could | P4 | Not started | — | — |
| FR-ADV-003 | The system generates practice quizzes and flashcards from lecture content; instructors approve them before learners see them. | Could | P4 | Not started | — | — |
| FR-ADV-004 | Instructors can schedule live classes and webinars through a video-conferencing integration, with recordings added to the course. | Could | P4 | Not started | — | — |
| FR-ADV-005 | Certification exams can be proctored with webcam monitoring and browser lockdown. | Could | P4 | Not started | — | — |
| FR-ADV-006 | Learners can take skill assessments and placement tests that recommend a starting course. | Could | P4 | Not started | — | — |
| FR-ADV-007 | Career tracks bundle learning paths, projects and interview preparation for a job role. | Could | P4 | Not started | — | — |
| FR-ADV-008 | The interface and course metadata can be translated; courses can carry subtitles in several languages. | Should | P3 | Not started | — | — |
| FR-ADV-009 | Hands-on labs give each learner a sandboxed environment, such as a test project to automate, inside the browser. | Could | P4 | Not started | — | — |

### 9. Non-functional requirements

5 of 16 built or partly built.

| ID | Area | Requirement | Status | What is built | Built in |
| --- | --- | --- | --- | --- | --- |
| NFR-001 | Video | Videos stream through a CDN with adaptive bitrate (HLS). Playback starts within 3 seconds on a 10 Mbps connection. | Not started | — | — |
| NFR-002 | Content protection | Video URLs are signed and expire; paid content is served only to enrolled users. DRM is added in Phase 3. | Not started | — | — |
| NFR-003 | Security | All traffic uses HTTPS (TLS 1.2 or later). Passwords are hashed with bcrypt or Argon2. Login and APIs are rate limited. | Partly built | Passwords are hashed with scrypt (the FRD names bcrypt or Argon2). Log-in lockout and sign-up code limits exist; there is no general API rate limit; HTTPS is a deployment item. | `0a63185`, `1c63f8d` |
| NFR-004 | Security | The application is tested against the OWASP Top 10 before each major release. | Not started | — | `89b6627` |
| NFR-005 | Privacy | The platform complies with GDPR and India's DPDP Act: consent, data export and account deletion. | Partly built | Terms consent and marketing opt-in are recorded at sign-up, and people can download their data and delete their account (FR-ACC-008). Not built yet: cookie consent, records of processing, retention rules and a legal review. | `1c63f8d`, `2447729`, `3c1e3fc` |
| NFR-006 | Payments | Card data is handled only by the payment gateway, keeping Qademy within PCI DSS SAQ-A scope. | Not started | — | — |
| NFR-007 | Performance | Catalog and course pages load in under 2.5 seconds (Largest Contentful Paint) at the 75th percentile. | Not started | — | — |
| NFR-008 | Performance | Search returns results in under 300 ms at the 95th percentile. | Not started | — | — |
| NFR-009 | Scalability | The system supports 10,000 concurrent learners at launch and scales horizontally. Transcoding and emails run on background job queues. | Partly built | Emails are sent, and uploaded videos transcoded, through the Redis queue and worker. Load targets are not tested. | `8512db6`, `d28df10` |
| NFR-010 | Availability | Uptime is at least 99.9% per month, with daily backups and a recovery point objective of 24 hours. | Not started | — | — |
| NFR-011 | SEO | Course and category pages are rendered on the server, with a sitemap and structured data (schema.org Course). | Partly built | The home and account pages are rendered on the server. Course and category pages, the sitemap and structured data are not built. | `1c63f8d`, `3720a07` |
| NFR-012 | Accessibility | Pages meet WCAG 2.1 AA. | Partly built | Basic checks only: page language, titles and form labels. A full WCAG 2.1 AA audit is not done. | `1e702a0`, `5362f38`, `1c63f8d` |
| NFR-013 | Compatibility | The web app works on the latest two versions of Chrome, Edge, Firefox and Safari, and on mobile screens from 360 px wide. | Not started | — | `bd936fb` |
| NFR-014 | Mobile | Responsive web ships in Phase 1; a native or React Native app follows in Phase 3. | Not started | — | — |
| NFR-015 | Analytics | Key product events (sign-up, enrollment, lecture complete, purchase) are tracked with a tool such as PostHog, Mixpanel or GA4. | Not started | — | — |
| NFR-016 | Observability | Logs, metrics and error tracking are centralized, with alerts for errors and downtime. | Not started | — | — |
