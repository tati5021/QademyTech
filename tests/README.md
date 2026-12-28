# Qademy test bed

Automated test cases, each mapped to the requirements in `Qademy_Functional_Requirements_Document.docx` (the FRD),
and the tools that turn a run into the test report in `docs/testing/`. There are 844 test cases: 210 unit tests in
`unit/`, and 634 API, web page and browser tests in `e2e/`.

## Run it

From the repository root:

| Command | What it does | Needs |
| --- | --- | --- |
| `npm test` | Unit tests (also run by CI on every push) | Nothing |
| `npm run test:e2e` | API, web page and browser tests against the running stack | `npm run infra:up`, `npm run dev`, `DATABASE_URL` in `.env`, Google Chrome |
| `npm run test:report` | All tests, then the reports below | The stack, and Python 3 for the Word report |

`test:report` writes:

- `docs/testing/Test_Report.md`: summary, results by suite, requirement coverage, findings, untested requirements
- `docs/testing/Test_Cases.md`: every test case with steps, expected result and latest result
- `docs/testing/Requirement_Traceability.md`: all the FRD requirements mapped to their test cases and back, by section, with
  what is built, partly built and not tested
- `docs/testing/Course_Builder_Traceability.md`: the course builder and review requirements (FR-INS, FR-ADM) mapped
  to their test cases and back, with a coverage grid
- `docs/testing/Qademy_Test_Report.docx`: the same report in Word, styled like the Developer Manual
- `docs/testing/Qademy_Requirements_Traceability_Matrix.docx`: the traceability matrix in Word: each requirement with its
  build status, the commits that built it (from `docs/Requirements.md`), its test cases by level and their result, then each
  test case with its requirements. It also shows where each requirement is in the Word FRD, in `docs/Requirements.md` and in
  `Test_Cases.md` and whether they agree, and which test cases check each statement of a requirement that has `statements`
  in `requirements.json`. Rebuild it alone with `python tests/tools/build_traceability_matrix.py`
- `docs/testing/results/test-results.json`: the raw results everything else is built from
- `docs/testing/screenshots/<test id>/`: a screenshot of every step of each browser journey, and
  `docs/testing/results/browser-evidence.json`: each journey's steps and the addresses it visited

## How it fits together

| File | Purpose |
| --- | --- |
| `requirements.json` | All 128 FRD requirements (112 functional, 16 non-functional), from FRD 1.11, each with a build status: implemented, partial or not-started |
| `test-cases.mjs` | The test case catalog: ID, title, requirements, level, type, steps, expected result |
| `unit/*.test.mjs` | Unit tests for shared code (passwords and hashing, two-step sign-in, accounts and admin roles, course builder rules, lesson Markdown, diagrams and inserted files, videos, search and filters, payments and invoices, the revenue share, instructor earnings, payouts, price tiers, coupons, the instructor dashboard, certificates, reviews, lecture Q&A, assignments, marking quizzes and the course players' change for it, notification choices, learning reminders, weekly learning goals, subscriptions, gifts, regional prices, seats for teams, subtitles, preferences, instructor applications and verification) |
| `e2e/*.test.mjs` | API and web tests, run in file-name order (they share the seeded test account) |
| `e2e/1-signup.test.mjs` | Sign-up by email (API-SUP, FR-ACC-001, FR-ACC-003): the 6-digit code, the password rules and creating the account |
| `e2e/2-login-session.test.mjs` | Log-in, lockout and sessions (API-LOG, FR-ACC-001) |
| `e2e/3-password-reset.test.mjs` | Forgotten passwords: the emailed link and the new password (API-PWR, FR-ACC-004) |
| `e2e/4-web-pages.test.mjs` | The main web pages answer and show what they should (WEB-01 to WEB-08) |
| `e2e/5-catalog.test.mjs` | The course catalog and course pages (API-CAT, WEB-09 to WEB-12, WEB-23) |
| `e2e/6-learning.test.mjs` | Enrolment, progress and the course player, with the time of each page (API-LRN, WEB-13 to WEB-16, FR-LRN-004) |
| `e2e/7-payments.test.mjs` | Payments in the test checkout and the purchase history (API-PAY, WEB-17, WEB-18, FR-PAY-002) |
| `e2e/8-browser-journeys.test.mjs` | Journeys through the web app in Chrome (suite UI): sign-up, log-in, reset, catalog, search, preview, enrolment, the player and quizzes, the times in its contents list (UI-65), checkout, and a phone-sized screen |
| `e2e/9-course-builder.test.mjs` | The course builder and review (suite API-INS, and WEB-19 to WEB-21): build, submit, send back, approve into a category folder, edit, move, and who may do each |
| `e2e/10-quiz-authoring.test.mjs` | Quiz authoring and what learners get (API-INS-23/24, WEB-24, UI-16 to UI-21): question kinds, no time limit, code in any language, explanations with runnable examples, grouped course lists, the one-page rule at approval, live categories and the footer's Coming soon topics |
| `e2e/11-course-status.test.mjs` | Unpublishing, publishing again and deleting courses (API-ADM, WEB-25, WEB-26, FR-ADM-013), and API-NPF-04 |
| `e2e/12-certificates.test.mjs` | Certificates: public page, PDF and email; passing the quizzes, marked on the server, completes a course, and scores kept only in the browser don't (API-CRT, WEB-27, UI-22, FR-CRT-001, FR-CRT-002) |
| `e2e/13-social-login.test.mjs` | Sign-up and log-in with Google, LinkedIn or GitHub, through the local test sign-in page (API-OAU, UI-23, FR-ACC-002) |
| `e2e/14-account.test.mjs` | Download your data and delete your account (API-ACC, UI-24, FR-ACC-008) |
| `e2e/15-profile.test.mjs` | Profile editing: photo, name, headline, bio and interests (API-PRF, UI-25, FR-ACC-005) |
| `e2e/16-invoices.test.mjs` | Invoices and receipts for purchases (API-INV, UI-26, FR-PAY-004, FR-DSH-003) |
| `e2e/17-end-to-end.test.mjs` | End-to-end journeys across features and roles, through the site only (E2E-01 to E2E-03): instructor to moderator to learner; sign-up to account deletion; unpublishing |
| `e2e/18-video-player.test.mjs` | Qademy's video player (API-VID-01, UI-27 to UI-29, UI-60, FR-LRN-001), the place in each video, kept on any device (API-VID-02, UI-61, UI-62, FR-LRN-002), and completing a page at 90% watched or by hand (API-VID-03, UI-63, UI-64, FR-LRN-003); the time of pages with a video (API-VID-04) |
| `e2e/19-user-admin.test.mjs` | User management in the admin console (API-USR, UI-30 to UI-33, FR-ADM-001) and the audit log (API-AUD-01, UI-34, FR-ADM-012) |
| `e2e/20-instructor-apply.test.mjs` | Applying to teach: the Instructor Terms and payout details (API-TCH, UI-35, UI-36, FR-INS-001) |
| `e2e/21-builder-outline.test.mjs` | The course builder's outline (UI-37, UI-38, FR-INS-024): modules and lessons open and close, one at a time or all at once, and locking a module hides its lessons, also through undo, redo and a reload. Moving modules, lessons and pages by drag and drop and with the arrow keys, adding, renaming and deleting them, and the new order of a published course (UI-66 to UI-68, API-INS-25, FR-INS-002) |
| `e2e/22-lecture-resources.test.mjs` | Lecture downloads (API-RES-01 to 03, UI-39, FR-LRN-005): instructors upload PDFs, code and slides to pages in the builder; enrolled learners download every page's files from the player, others only the free preview pages' |
| `e2e/23-accessibility.test.mjs` | Dark mode, keyboard use and screen readers (UI-40 to UI-42, FR-LRN-013): the System / Light / Dark theme menu and the course player following it; the skip link, menus and the player by keyboard; axe-core finds no WCAG 2.1 A or AA problem on 17 pages of every role in both themes, with menus and the checkout open and inside the player; no sideways scrolling at 320 px |
| `e2e/24-video-upload.test.mjs` | Video upload and transcoding to HLS (API-UPL, UI-43, FR-INS-003) |
| `e2e/25-notification-prefs.test.mjs` | Notification choices and one-click unsubscribe (API-NPF-01 to 03, UI-44, FR-NOT-007) |
| `e2e/26-course-reviews.test.mjs` | Course reviews, and the instructor's email for each (API-REV, UI-45, FR-COM-002, FR-NOT-002) |
| `e2e/27-search.test.mjs` | Course search with typo tolerance, and without Meilisearch (API-SRC, UI-46, FR-DSC-002) |
| `e2e/28-catalog-filters.test.mjs` | Catalog filters and sorts (API-FLT, UI-47, FR-DSC-003) |
| `e2e/29-markdown-file.test.mjs` | Inserting Markdown, Word and PDF files into a page, and diagrams drawn from code (UI-48 to UI-53, FR-INS-004) |
| `e2e/30-instructor-verification.test.mjs` | Instructor verification: PAN, GSTIN and the PAN card (API-VER, UI-54, UI-55, FR-ADM-009) |
| `e2e/31-preferences.test.mjs` | Preferences: time zone and course languages (API-PREF, UI-56, UI-57, FR-ACC-007) |
| `e2e/32-two-step.test.mjs` | Two-step sign-in and backup codes (API-TWO, UI-58, UI-59, FR-ACC-006) |
| `e2e/33-course-media.test.mjs` | Thumbnail, promo video and course language, from the builder to the course page (API-INS-26, API-INS-27, UI-69, UI-70, FR-INS-005) |
| `e2e/34-free-previews.test.mjs` | Free previews chosen page by page, from the builder to a guest in the player (API-INS-28, UI-71, UI-72, FR-INS-004) |
| `e2e/35-direct-edit.test.mjs` | Editing a course directly, without its instructor: publishing with a note, who may, taking over, next to the instructor's change, uploaded videos (API-ADM-06 to 09, UI-73, UI-74, FR-ADM-003) |
| `e2e/36-categories.test.mjs` | Adding, renaming, moving and ordering categories, and what the catalog, search and the Explore menu then show (API-ADM-10 to 13, UI-75, UI-76, FR-ADM-002); collapsing and expanding them (UI-124) |
| `e2e/37-review-checklist.test.mjs` | The quality checklist: approving, sending back point by point, saved progress and a second round (API-ADM-14 to 17, UI-77, UI-78, FR-ADM-004) |
| `e2e/38-cart.test.mjs` | The cart: adding and removing courses, one payment for all, and prices or courses that change meanwhile (API-PAY-10 to 13, UI-79, UI-80, FR-PAY-001) |
| `e2e/39-revenue-share.test.mjs` | The revenue share: how sales are split, and who sets the shares (API-SHR-01 to 07, UI-81, UI-82, FR-PAY-007) |
| `e2e/40-earnings.test.mjs` | Instructor earnings: the balance, monthly statements, payout history and sales (API-ERN-01 to 08, UI-83 to 85, FR-INS-019) |
| `e2e/41-payouts.test.mjs` | Monthly payouts and Admin › Payouts and Transactions: the run, TDS, the minimum, refused payouts, holding and releasing, RazorpayX webhooks and every transaction (API-POUT-01 to 08, API-TRX-01 to 03, UI-86 to UI-88, FR-INS-020, FR-ADM-006) |
| `e2e/42-price-tiers.test.mjs` | Price tiers: Admin › Price tiers for finance, choosing a price in the course builder, and courses keeping a price that is no longer a tier (API-TIER-01 to 04, UI-89, UI-90, FR-INS-010) |
| `e2e/43-dashboard.test.mjs` | The instructor dashboard: who sees it, periods and dates, figures per day, month and course, time zones, and the page with its charts and table view (API-DSH-01 to 03, UI-91, FR-INS-017) |
| `e2e/44-lecture-qa.test.mjs` | Lecture Q&A: asking on a page, answers from learners and the instructor, upvotes, changing and deleting your own, who may see it, and the email to the asker; the Q&A panel beside the player; the instructor's accepted answers, Instructor › Q&A and the email about new questions (API-QA-01 to 08, UI-92, UI-97, FR-COM-001, FR-INS-013) |
| `e2e/45-assignments.test.mjs` | Assignments: building them (and a true-or-false question) in the course builder, handing in text, links and files in the player, sending work back and grading it with feedback, peer grading, who may hand in and download, and the data download and account deletion (API-ASG-01 to 06, UI-93 to UI-95, FR-INS-007, FR-LRN-008, FR-INS-016) |
| `e2e/46-quiz-marking.test.mjs` | Quizzes marked on the server: an enrolled learner's player gets the questions without their answers, the answers handed in are marked and recorded, the time limit is counted on the server, a score from the browser is refused, and the answer review in the player (API-QZM-01 to 04, UI-96, FR-LRN-007) |
| `e2e/47-coupons.test.mjs` | Coupons: instructors make coupon codes for their published paid courses, every field checked; learners apply one on the course page, in the cart or by its link, and pay the price after it; refusals with their reasons; the last use held by an open checkout; ending a coupon; the instructor-coupon share, invoice, receipt, Purchases and Admin › Transactions (API-CPN-01 to 06, UI-98, UI-99, FR-INS-011, FR-PAY-005) |
| `e2e/48-sales.test.mjs` | Platform coupons and timed sales: only finance and super admins set them up, every field checked, codes unique across all coupons; a running sale lowers prices in the catalog, course page and cart for all courses in sales or chosen categories; Qademy pays the discount and the instructor's share is of the full price; a course gets the lower of its sale and coupon prices; a platform coupon on every course in the order; ending them; the audit log, invoice, receipt and Admin › Transactions (API-SAL-01 to 05, UI-100, UI-101, FR-ADM-007) |
| `e2e/49-moderation.test.mjs` | Reporting and moderation: anyone signed in reports a review, enrolled learners and the instructor report questions and answers, once each and never their own; only content moderators and super admins see Admin › Reported content, most reported first, never who reported; hiding (out of the rating, restorable), removing (a question with its answers) and keeping; the author's notice and email with the reason; the audit log (API-MOD-01 to 05, UI-102, UI-103, FR-COM-006, FR-ADM-005) |
| `e2e/50-announcements.test.mjs` | Course announcements: only a course's own instructor sends them, checked, at most 3 per course in any 7 days, deleted ones counted; every enrolled learner gets each on Qademy and by email as they chose, with an unsubscribe link; enrolled learners, the instructor and course reviewers read them on the course page, newest first; an instructor reads a long one in full and deletes it (API-ANN-01 to 04, UI-104, UI-105, UI-125, FR-INS-015, FR-COM-003) |
| `e2e/51-notifications.test.mjs` | In-app notifications: each person's own, newest first, 20 at a time, with the unread count; opening one reads it, deleting and marking all read, never someone else's; links off the site never followed; an announcement listed unless turned off on Qademy; the worker's 90-day clean-up of read ones; the bell in the header and the Notifications page; deleting all of them at once, in every role (API-INB-01 to 05, UI-106, UI-107, UI-138, FR-NOT-003) |
| `e2e/52-review-replies.test.mjs` | Instructors' public replies to reviews: only the course's own instructor replies, changes (marked edited) or deletes; everyone sees the reply with the instructor's name, and the reviewer is told; Instructor › Reviews lists those without a reply first; anyone signed in reports a reply, and moderators hide, restore or remove it; replies in the data download (API-RPL-01 to 04, UI-108, UI-109, FR-INS-014) |
| `e2e/53-wishlist-home.test.mjs` | The wishlist and the home page's rows of real courses: adding and removing courses, newest first, leaving the wishlist on enrolling or buying, the 200-course limit; Trending, Bestsellers, New courses and the skill tabs, and the Bestseller badge; the hearts, the course page button and the Wishlist page in Chrome (API-WSH-01 to 03, API-HOM-01, API-HOM-02, UI-110, UI-111, FR-DSC-006, FR-DSC-007) |
| `e2e/54-archive-linkedin.test.mjs` | Archiving courses in My learning, and sharing certificates on LinkedIn (API-ARC, API-LNK, UI-112, UI-113, FR-DSH-005, FR-CRT-003) |
| `e2e/55-analytics.test.mjs` | Learning analytics for instructors and the admin dashboard (API-ACT, API-ANL, API-ADB, UI-114, UI-115, FR-INS-018, FR-ADM-008) |
| `e2e/56-learning-reminders.test.mjs` | Learning reminders: who gets them, once each, and turning them off (API-REM-01 to 03, FR-NOT-004) |
| `e2e/57-course-versions.test.mjs` | A course’s published versions and comparing two (API-CVR, UI-116, FR-INS-009) |
| `e2e/58-lecture-notes.test.mjs` | Notes and bookmarks at moments of a video (API-NTE, UI-117, FR-LRN-009) |
| `e2e/59-transcripts.test.mjs` | Transcripts: playing from a line and searching (UI-118, FR-LRN-010) |
| `e2e/60-site-content.test.mjs` | Admin › Site content: who may change it; the home page's banners added, ordered, hidden and deleted, one always showing; the featured courses in order; landing pages previewed, published with their title and description for search engines, and deleted; the audit log; both screens in Chrome. The site's own banners and featured courses are put back afterwards (API-STC-01 to 04, UI-119, UI-120, FR-ADM-010) |
| `e2e/61-local-prices.test.mjs` | Prices in the learner’s currency (API-CUR-01 to 03, UI-121, UI-122, FR-PAY-003) |
| `e2e/62-rate-limits.test.mjs` | Rate limits by address, and the log-in lockout in Redis (API-LIM, NFR-003, NFR-009) |
| `e2e/63-signed-videos.test.mjs` | Signed, expiring addresses of uploaded videos: who gets one, and playing on when one ends (API-SIG, UI-123, NFR-002); needs ffmpeg |
| `e2e/64-learning-goals.test.mjs` | Weekly learning goals: setting, changing and removing one, the week's learning days, and the reminder, at most once a week (API-GOAL-01 to 03, UI-126, FR-DSH-004) |
| `e2e/65-subscriptions.test.mjs` | Subscriptions: the settings, instructors opting in course by course, paying, which courses open and when they close, cancelling, splitting finished months by learning days (dated 2018, before anything real), reminders once, and sales only for courses that opted in. The subscription settings are put back afterwards (API-SUB-01 to 06, UI-127, UI-128, FR-PAY-008, FR-PAY-009, FR-INS-012) |
| `e2e/66-gifts.test.mjs` | Gifts: paying, which emails the gift once and doesn’t enrol the buyer, accepting it once with any account, sending it again or to a corrected address, and deleting the buyer’s account (API-GIFT-01 to 04, UI-129, UI-130, FR-PAY-010) |
| `e2e/67-regional-prices.test.mjs` | Regional prices: regions kept by finance, whose prices someone gets by account and by where they are, buying at a regional price, and sales and coupons off it (API-RGN-01 to 04, UI-131, UI-132, FR-PAY-013) |
| `e2e/68-team-seats.test.mjs` | Seats for teams: buying them, inviting people and joining, giving and taking back seats, progress, leaving, and deleting accounts (API-TEAM-01 to 05, UI-133, UI-134, FR-PAY-012) |
| `e2e/69-subtitles.test.mjs` | Subtitles in several languages: uploading them, who can read them, the course page and catalog filter, and choosing one in the player; those of promo videos (API-SUBT-01 to 03, UI-135, UI-136, UI-198, FR-ADV-008) |
| `e2e/70-admin-landing.test.mjs` | Where people land after logging in, and Admin in the account menu (UI-137, FR-ADM-001) |
| `e2e/71-recommendations.test.mjs` | Course recommendations: by interest, the next course, what other learners take, what is left out, and the rows on the home page and My learning (API-REC-01 and 02, UI-139, FR-DSC-008) |
| `e2e/72-achievements.test.mjs` | Streaks, points and badges: earlier learning, badges at once and once each, the choice of notification, the data download and account deletion; the weekly leaderboard, joined and left; the Achievements page (API-ACH-01 to 04, UI-140, FR-COM-005) |
| `e2e/73-learning-paths.test.mjs` | Learning paths: who manages them, the audit log, earning the combined certificate once and by email, for courses completed earlier too, the data download and account deletion; the admin screen, a path’s page and the certificate (API-LPA-01 to 04, UI-141, UI-142, FR-CRT-004) |
| `e2e/74-newsletters.test.mjs` | Newsletters: who writes them, the audit log, who each audience reaches, one email each, unsubscribing, stopping and going on after an interruption, the data download and account deletion; the admin screen (API-NWS-01 to 04, UI-143, FR-NOT-005) |
| `e2e/75-study-groups.test.mjs` | Study groups: who sees them, the last place, running one, notifications, moderation, the data download and account deletion; two learners using one (API-SGR-01 to 05, UI-144, FR-COM-004) |
| `e2e/76-affiliates.test.mjs` | The affiliate program: joining, links, which sales earn a commission, payouts with TDS, the admin screen, the data download and account deletion; someone joining, selling and being suspended (API-AFF-01 to 07, UI-145, FR-PAY-011) |
| `e2e/77-cookie-consent.test.mjs` | Cookie consent: no cookie before a choice, keeping it, affiliate links with and without it; a visitor using the banner and Cookie settings (API-CKC-01 and 02, UI-146, NFR-005). Other browser tests start with every kind allowed: `journey(id, { consent })` |
| `e2e/78-search-engines.test.mjs` | Search engines: the sitemap and robots.txt, canonical addresses, share cards and structured data in the HTML of public pages, what is kept out; a visitor using the sitemap page (API-SEO-01, WEB-28, WEB-29, UI-148, NFR-011) |
| `e2e/79-security.test.mjs` | Security: other people’s things by their id, staff routes, changes from other sites, guessing codes at once, security headers, lesson code sealed off from the account, and log-in links to other sites (API-SEC-01 to API-SEC-04, WEB-30, UI-149, UI-150, NFR-004) |
| `e2e/80-speed.test.mjs` | Speed: pages of courses, search within 300 ms and in step with every change, and pictures that fit the screen (API-SPD-01 to API-SPD-03, UI-151, UI-152, NFR-007, NFR-008). How fast pages load is measured with `tools/page-speed.mjs` on a production build |
| `e2e/81-load.test.mjs` | Many learners at once: progress and badges stay right when pages are opened at the same moment, and what visits look up has an index (API-LOD-01 to API-LOD-03, NFR-009). How many learners the servers carry is measured with `tools/load.mjs` on a copy of the database |
| `e2e/82-wcag.test.mjs` | WCAG 2.1 AA on the pages `23-accessibility` leaves out, with wide text spacing; the page for a wrong address, pausing the log-in suggestions, and the player’s quiz and the course builder by keyboard (UI-153 to UI-158, NFR-012) |
| `e2e/83-code-checks.test.mjs` | Automatic checks of a lab’s code: hidden checks kept back, a lab completing only when they all pass, the four languages, programs that never end, and adding checks in the course builder (API-CCK-01 to API-CCK-03, UI-159 to UI-161, FR-LRN-011). Python loads from the internet |
| `e2e/84-site-language.test.mjs` | The site in Hindi, for visitors, learners and instructors (UI-162 to UI-165, FR-ADV-008) |
| `e2e/85-course-translations.test.mjs` | Course details translated by the instructor (API-CTR-01, UI-166, UI-167, FR-ADV-008) |
| `e2e/86-auto-captions.test.mjs` | Automatic captions of uploaded videos (API-CAP-01, UI-168, FR-INS-008) |
| `e2e/87-mobile-app.test.mjs` | The mobile app: signing in through the site, lectures to keep, push notifications and its screens (API-APP-01 to 03, UI-169, UI-170, NFR-014, FR-LRN-012, FR-NOT-006) |
| `e2e/88-ai-study.test.mjs` | AI tutor, summaries and practice, with a stand-in for the Claude API (API-AI-01 to 03, UI-171, UI-172, FR-ADV-001 to 003) |
| `e2e/89-live-classes.test.mjs` | Live classes and webinars, with a made-up Zoom (API-LIVE-01 to 03, UI-173, UI-174, FR-ADV-004) |
| `e2e/90-exams.test.mjs` | Proctored exams, their photos and the instructor’s decision (API-EXM-01 to 04, UI-175, UI-176, FR-ADV-005) |
| `e2e/91-careers.test.mjs` | Skill tests and career tracks (API-CAR-01 to 04, UI-177 to UI-179, FR-ADV-006, FR-ADV-007) |
| `e2e/92-hands-on-labs.test.mjs` | Hands-on labs, and code that can’t get out or never ends (API-LAB-01 to 03, UI-180 to UI-182, FR-ADV-009) |
| `e2e/93-error-reports.test.mjs` | Error reports without personal data, and the page for an error (API-ERR-01, UI-183, UI-184, NFR-016) |
| `e2e/94-system-status.test.mjs` | The status check, request numbers, second copies of backups and Admin › System (API-SYS-01 to 03, UI-185, NFR-016, NFR-010) |
| `e2e/95-card-data.test.mjs` | Card data: only the network, type and last 4 digits are kept (API-CRD-01, API-CRD-02, UI-186, NFR-006) |
| `e2e/96-statistics.test.mjs` | Product statistics, only of people who allow them (API-STA-01, NFR-015) |
| `e2e/97-other-browsers.test.mjs` | The main journeys in Edge, Firefox and WebKit, Safari’s engine (UI-187 to UI-189, NFR-013); skipped for a browser that isn’t installed |
| `e2e/98-retention.test.mjs` | Deleting spent sign-ins, codes and links after 30 days (API-RET-01, NFR-005) |
| `e2e/99-privacy.test.mjs` | The privacy policy and the links to it (UI-194, NFR-005) |
| `e2e/100-terms.test.mjs` | The Terms of Use and the links to them (UI-195, FR-ACC-001) |
| `e2e/101-no-refunds.test.mjs` | Buyers are told that payments are not refunded before they pay (UI-196, FR-PAY-001, FR-PAY-002) |
| `e2e/102-auto-renewal.test.mjs` | Automatic renewal of subscriptions, with a made-up Razorpay (API-REN-01 to 03, UI-197, FR-PAY-008) |
| `e2e/quiz.mjs` | A course's quizzes with their answers, read from its package, and taking a quiz in the player |
| `e2e/browser.mjs` | Drives Chrome with `playwright-core` and keeps the evidence: the address and a screenshot of each step (`j.step('what was done and seen')`) |
| `e2e/helpers.mjs` | HTTP calls, the Mailpit inbox, database checks, test data set-up and clean-up |
| `e2e/a11y.mjs` | Runs axe-core on a page for the accessibility tests |
| `fixtures/documents.mjs` | Makes the Word and PDF files the insert-file tests use |
| `findings.mjs` | Reviewed observations that are not test failures (gaps against the FRD, risks) |
| `scripts/run.mjs` | Runs the tests with Node's built-in test runner, records results by test case ID, writes the reports |
| `scripts/report.mjs` | Requirement coverage and the Markdown reports |
| `scripts/tc.mjs` | `tc('<id>', …)`: declares an automated case, with its title from the catalog |
| `scripts/video-fixtures.mjs` | Records the test videos in Chrome and serves them like a CDN; `scripts/pdf-text.mjs` reads the text of PDFs |
| `tools/build_word_report.py` | The Word report (with Pillow installed, its screenshots are made smaller; on Windows with Word it also fills in the contents page numbers) |
| `tools/load.mjs`, `tools/load-data.sql`, `tools/load-pages.sql` | Plays thousands of learners against a copy of the database (docs/README.md, "Load") |

A requirement's result is **Pass** when all its test cases pass and it is fully built, **Pass (partial)** when they pass
but only part of it is built, **Fail** when any of its cases fail, and **Not tested** when it has no cases yet.

## Add a test case

1. Add an entry to `test-cases.mjs` with a new ID in its suite (for example `API-LOG-11`) and the requirement IDs it verifies.
2. Automate it in the matching test file with `tc('API-LOG-11', async () => { … })`. The title comes from the catalog.
3. When a requirement becomes built or partly built, update its `build` and `buildNote` in `requirements.json`.
4. Run `npm run test:report` and commit the updated `docs/testing/`.

A browser case that needs a second device opens another journey with `joins`, the first one
(`journey('UI-61', { session, joins: first })`), so both keep their steps and screenshots together.

## If a run fails

- Run it against `npm run dev`, not a production build: production refuses the local `http://127.0.0.1` video addresses
  that UI-29 and others use.
- No sign-in code arrives within 15 seconds: the worker, which sends the emails, is not running.
- "fetch failed" or "connection refused" on port 4000 in several cases next to each other: the API restarted during the
  run. `npm run dev` restarts it when a built file changes, and on Windows reading a file can count: its last-access time
  is updated about once an hour, and Node's watcher reports that as a change. The first run after an hour's break is the
  likely one to be hit; run the tests again straight away. Don't build or edit code while they run.
  For a full run, start the API and the worker without the watcher instead of `npm run dev`:
  `node --require ../../scripts/dev-env.cjs dist/main.js` in `apps/api` and `dist/index.js` in `apps/worker`, after
  `npm run build`, and `npx next dev -p 3000` in `apps/web`.
- Every `/learn` page answers 500 with "static paths worker exited": restart `npm run dev`.

## Test data

- Accounts created by the tests use emails starting `tb-` at `qademy.test`, with random passwords that meet the rules.
  They, their sign-up codes and their Mailpit emails are deleted at the end of each file.
- Log-in and reset tests use the seeded account from `packages/db/src/test-fixtures.ts`, reset before and after with the seed script.
- Catalog tests (`e2e/5-catalog.test.mjs`) need the imported courses: run `npm run import:courses -w @qademy/db` once.
  API-CAT-03 unpublishes one course for a moment and publishes it again. API-CAT-08 compares each course with its
  package and is skipped when `COURSES_DIR` is not set.
- Learning tests (`e2e/6-learning.test.mjs`) enrol a `tb-` test account in two free C courses and record progress.
  Clean-up deletes its enrolments, page progress and quiz attempts, and resets the courses' learner counts.
- Every imported course has a price, so the files that test free enrolment (4, 6 and 7) make C Essentials 1 (and 2)
  free while they run, with `makeFree`, and put the price back afterwards. If a run is cut short, run
  `npm run import:courses -w @qademy/db` to restore the prices.
- Payment tests (`e2e/7-payments.test.mjs`) buy a course through the local test checkout, which the API uses when no
  Razorpay keys are set; with keys set, the cases that need it are skipped. Clean-up deletes the test accounts' orders.
- Browser journeys use the Chrome installed on the machine (`TEST_BROWSER_CHANNEL=msedge` for Edge; `TEST_HEADED=1` to watch).
  They run with their own `tb-` accounts, make C Essentials 1 free while they run, and buy two courses in the test checkout.
- Course builder tests (`e2e/9-course-builder.test.mjs`) use the seeded test instructor and moderator. Everything they
  create is named `tb-…` (drafts, course, categories) and is deleted afterwards, with the folders published into
  `COURSES_DIR` and the draft previews. API-INS-13 gives the moderator the instructor role for the test and takes it back.
- Outline tests (`e2e/21-builder-outline.test.mjs`) use the seeded test instructor and moderator. Their drafts are named
  `tb-ol-…` and are deleted afterwards, with their previews, and so are the course, category and learner of API-INS-25.
- Download tests (`e2e/22-lecture-resources.test.mjs`) use the seeded test instructor, moderator and learner. They publish
  a course `tb-res-course` into `tb-res-…` categories and remove it afterwards, with its folders, the learner's enrolment
  in it and the files they uploaded (from `UPLOADS_DIR/resources`, by default `apps/api/uploads/resources`).
- Accessibility tests (`e2e/23-accessibility.test.mjs`) use the seeded test learner, instructor and moderator and
  `axe-core` (a dev dependency of the test bed, see `e2e/a11y.mjs`). They make a draft `tb-a11y-…`, deleted afterwards with
  its preview, and need a paid published course the learner has not bought.
- Quiz authoring tests (`e2e/10-quiz-authoring.test.mjs`) use the seeded test instructor and moderator. Everything they
  create is named `tb-qa…` (drafts, courses, categories, the folders under `COURSES_DIR`, draft previews) and is deleted
  afterwards. The player checks use the templates' `js/try-it.js` (in `COURSE_TEMPLATES_DIR`, or next to `COURSES_DIR`)
  and are skipped without them. UI-17 waits 10 seconds for the endless-loop example to be stopped.
- Video player tests (`e2e/18-video-player.test.mjs`) record their videos in Chrome into the system's temp folder and publish
  `tb-vid-player`, removed afterwards. UI-62 uses stand-ins for YouTube's and Vimeo's players, so it needs no internet.
- Video upload tests (`e2e/24-video-upload.test.mjs`) need ffmpeg (`FFMPEG_PATH`, or on the PATH) for API-UPL-03, which is
  skipped without it. Their drafts are named `tb-upl-…` and are removed afterwards, with their video files.
- Search tests (`e2e/27-search.test.mjs`) need Meilisearch for the typo cases, which are skipped without it. Filter tests
  (`e2e/28-catalog-filters.test.mjs`) and preference tests (`e2e/31-preferences.test.mjs`) change a few imported courses while
  they run (ratings, a price, a language) and put them back.
- Social log-in, payouts and the PAN check use local stand-ins in development, so nothing leaves the machine.
- Instead of waiting out time limits (code expiry, the 60-second resend wait), tests move timestamps back in the database.
