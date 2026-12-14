# Qademy test bed

Automated test cases, each mapped to the requirements in `Qademy_Functional_Requirements_Document.docx` (the FRD),
and the tools that turn a run into the test report in `docs/testing/`.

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
- `docs/testing/Course_Builder_Traceability.md`: the course builder and review requirements (FR-INS, FR-ADM) mapped
  to their test cases and back, with a coverage grid
- `docs/testing/Qademy_Test_Report.docx`: the same report in Word, styled like the Developer Manual
- `docs/testing/results/test-results.json`: the raw results everything else is built from
- `docs/testing/screenshots/<test id>/`: a screenshot of every step of each browser journey, and
  `docs/testing/results/browser-evidence.json`: each journey's steps and the addresses it visited

## How it fits together

| File | Purpose |
| --- | --- |
| `requirements.json` | All 124 FRD requirements (108 functional, 16 non-functional), extracted from FRD 1.1, each with a build status: implemented, partial or not-started |
| `test-cases.mjs` | The test case catalog: ID, title, requirements, level, type, steps, expected result |
| `unit/*.test.mjs` | Unit tests for shared code (password rules, hashing, helpers, lesson Markdown, course builder rules) |
| `e2e/*.test.mjs` | API and web tests, run in file-name order (they share the seeded test account) |
| `e2e/8-browser-journeys.test.mjs` | Journeys through the web app in Chrome (suite UI): sign-up, log-in, reset, catalog, search, preview, enrolment, the player and quizzes, checkout, and a phone-sized screen |
| `e2e/9-course-builder.test.mjs` | The course builder and review (suite API-INS, and WEB-19 to WEB-21): build, submit, send back, approve into a category folder, edit, move, and who may do each |
| `e2e/10-quiz-authoring.test.mjs` | Quiz authoring and what learners get (API-INS-23/24, WEB-24, UI-16 to UI-21): question kinds, no time limit, code in any language, explanations with runnable examples, grouped course lists, the one-page rule at approval, live categories and the footer's Coming soon topics |
| `e2e/21-builder-outline.test.mjs` | The course builder's outline (UI-37, UI-38, FR-INS-024): modules and lessons open and close, one at a time or all at once, and locking a module hides its lessons, also through undo, redo and a reload |
| `e2e/22-lecture-resources.test.mjs` | Lecture downloads (API-RES-01 to 03, UI-39, FR-LRN-005): instructors upload PDFs, code and slides to pages in the builder; enrolled learners download every page's files from the player, others only the free preview pages' |
| `e2e/23-accessibility.test.mjs` | Dark mode, keyboard use and screen readers (UI-40 to UI-42, FR-LRN-013): the System / Light / Dark theme menu and the course player following it; the skip link, menus and the player by keyboard; axe-core finds no WCAG 2.1 A or AA problem on 17 pages of every role in both themes, with menus and the checkout open and inside the player; no sideways scrolling at 320 px |
| `e2e/browser.mjs` | Drives Chrome with `playwright-core` and keeps the evidence: the address and a screenshot of each step (`j.step('what was done and seen')`) |
| `e2e/helpers.mjs` | HTTP calls, the Mailpit inbox, database checks, test data set-up and clean-up |
| `findings.mjs` | Reviewed observations that are not test failures (gaps against the FRD, risks) |
| `scripts/run.mjs` | Runs the tests with Node's built-in test runner, records results by test case ID, writes the reports |
| `scripts/report.mjs` | Requirement coverage and the Markdown reports |
| `tools/build_word_report.py` | The Word report (standard library only; on Windows with Word it also fills in the contents page numbers) |

A requirement's result is **Pass** when all its test cases pass and it is fully built, **Pass (partial)** when they pass
but only part of it is built, **Fail** when any of its cases fail, and **Not tested** when it has no cases yet.

## Add a test case

1. Add an entry to `test-cases.mjs` with a new ID in its suite (for example `API-LOG-11`) and the requirement IDs it verifies.
2. Automate it in the matching test file with `tc('API-LOG-11', async () => { … })`. The title comes from the catalog.
3. When a requirement becomes built or partly built, update its `build` and `buildNote` in `requirements.json`.
4. Run `npm run test:report` and commit the updated `docs/testing/`.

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
- Outline tests (`e2e/21-builder-outline.test.mjs`) use the seeded test instructor. Their drafts are named `tb-ol-…` and are
  deleted afterwards, with their previews.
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
- Instead of waiting out time limits (code expiry, the 60-second resend wait), tests move timestamps back in the database.
