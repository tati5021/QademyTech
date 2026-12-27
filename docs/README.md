# Qademy documentation

- **Functional Requirements Document (FRD):** `../Qademy_Functional_Requirements_Document.docx`
  (editable online copy: https://claude.ai/artifact/A4W69G4YHtqQQfGqewVRjd)
- **Roles and responsibilities:** `Roles_and_Responsibilities.md` (guest, learner, instructor, content moderator, support admin, finance admin, super admin, company manager: what each is responsible for and may do, a permission table, and the safeguards between roles; FRD section 2.3)
- **Requirements and implementation history:** `Requirements.md` (every feature by commit with its requirement IDs, and the build status of all 128 requirements)

## Where requirements live in the code

| FRD area | API module (`apps/api/src/modules`) | Web route (`apps/web/src/app`) |
| --- | --- | --- |
| Accounts (FR-ACC) | `auth`, `users` | `(auth)/login`, `(auth)/signup` |
| Discovery (FR-DSC) | `catalog`, `commerce` (wishlist) | `/`, `courses`, `courses/[slug]`, `wishlist` |
| Learning (FR-LRN, FR-DSH) | `learning` | `learn/[courseSlug]`, `my-learning` |
| Community (FR-COM) | `community`, `achievements`, `study-groups` | inside course and learn pages, `achievements`, `courses/[slug]/study-groups`, `study-groups/[id]` |
| Certificates (FR-CRT) | `certificates`, `learning-paths` | `certificates/[code]`, `paths`, `admin/learning-paths` |
| Instructor (FR-INS) | `courses`, `analytics` | `instructor`, `instructor/analytics` |
| Admin (FR-ADM) | `admin`, `analytics` (the dashboard) | `admin`, `admin/dashboard` |
| Payments (FR-PAY) | `commerce` | `cart`, `purchases`, `subscribe`, `gifts`, `courses/[slug]/gift`, `business`, `affiliate`, `instructor/programs`, `admin/subscriptions`, `admin/affiliates` |
| Notifications (FR-NOT) | `notifications`, `users`, `reminders` (learning reminders and weekly goals), `newsletters` | `account` (Notifications), `notifications`, `unsubscribe`, `admin/newsletters`; the bell in the header |

Background jobs (video transcoding, email, certificates) run in `apps/worker`.

Course search (FR-DSC-002) uses Meilisearch, which forgives typos ("pyhton" finds Python) and looks through each
course's title, subtitle, category, outcomes, syllabus, description and instructor, best matches first. The API keeps
the index in step with the published catalog, and brings it up to date whenever a course is published, changed,
unpublished or imported: only the courses that changed are read and sent again. If Meilisearch is down, search falls back to the database (title, subtitle, category, syllabus and description),
without typo tolerance.

## Home page rows

The home page's course rows and skill tabs (FR-DSC-007) come from `GET /api/catalog/home` (`CatalogService.home()` in
`apps/api/src/modules/catalog/catalog.service.ts`; the rules and limits in `packages/shared/src/home.ts`, `HOME_LIMITS`,
`pickBestsellers`, `isNewCourse`). Only published courses, up to 10 a row; the page leaves out a row with no courses, and
shows the rest of the page if the API is down.

- **Trending courses:** the most new enrolments in the last 30 days, then the most learners.
- **Bestsellers:** the courses with the most paid purchases (order items of `PAID` orders, refunds not counted), each with
  at least 3, at most 10, then the most learners. `bestsellerIds()` counts them afresh on each catalog request, and every
  course card (`CourseSummary.bestseller`) and course page shows the Bestseller badge for them.
- **New courses:** first published (`publishedAt`) in the last 90 days, newest first.
- **Skill tabs:** the 6 top-level categories with the most published courses (in them or their subcategories), each with
  its courses, most learners first, and a link to the category. The tabs follow the ARIA tabs pattern (arrow keys, Home,
  End).
- `apps/web/src/content/home.ts` keeps only the hand-written bands (skills, certifications, popular skills, AI) and
  the placeholder partner names (finding F-17).

## Site content

Admin › Site content (`/admin/site-content`, FR-ADM-010) changes the home page and landing pages without a code release,
for super admins and content moderators (`requireReviewer`). The rules, limits and types are in
`packages/shared/src/site-content.ts`; the API is `/api/admin/site-content` (`site-content.service.ts` in the `catalog`
module), where every change replies with all of it as it is now and is in the audit log with the values before. Migration
`20261227090000_site_content` adds the tables and the three banners the page had before; run it before the new API starts.

- **Banners** (`HomeBanner`): at most 8, each with a title, text, a button and one of three drawn pictures. A button goes
  only to a page of the site (`isSitePath`). The last banner showing can be neither hidden nor deleted, since it carries the
  page's main heading; changes run one at a time (an advisory lock), so that holds for two people at once. The built-in
  banner in `apps/web/src/content/home.ts` shows only when the API is down.
- **Featured courses** (`FeaturedCourse`): at most 10 published courses in order, the first row of the home page. One
  unpublished later keeps its place but isn't shown.
- **Landing pages** (`LandingPage`) at `/topics/<address>`: `GET /api/catalog/pages/:slug` gives a published page, its
  chosen courses and then its category's, most learners first, 24 in all. The text is plain (`landingBlocks`: blank lines
  part paragraphs, `## ` makes a heading), never HTML. An unpublished page is a 404, except to the staff who can edit it, who
  see it with a notice and `noindex`. The address can't be changed. The canonical address uses the web app's `APP_URL`, and is
  left out without it. Published pages are in the sitemap (see [Search engines](#search-engines)).

## Wishlist

Signed-in people keep a wishlist of courses (FR-DSC-006), in the `WishlistItem` table (no migration was needed). The
rules are in `packages/shared/src/wishlist.ts` (`WISHLIST_LIMITS`, `WishlistErrorCode`); the API in
`apps/api/src/modules/commerce/wishlist.service.ts` and `wishlist.controller.ts`; the hearts and the course page button
in `apps/web/src/components/catalog/wishlist.tsx`; the page in `apps/web/src/app/(site)/wishlist` and
`components/catalog/wishlist-list.tsx`.

- **Routes**, for the signed-in person only (`NOT_SIGNED_IN`, 401, for guests): `GET /api/wishlist` (the courses' cards,
  newest first, with `addedAt` and `inCart`), `GET /api/wishlist/slugs`, `PUT /api/wishlist/:slug` and `DELETE
  /api/wishlist/:slug`, which both reply with the slugs. Adding twice or removing a course that isn't there changes
  nothing.
- **Rules:** only a published course (`COURSE_NOT_FOUND`), not one they're enrolled in (`ALREADY_ENROLLED`, 409), at most
  200 (`WISHLIST_FULL`, 409). An unpublished course stays on it, out of sight, until it is published again; a course
  deleted for good leaves every wishlist.
- **Leaving it:** enrolling in a free course (`LearningService.enroll`) and paying for an order (`CommerceService`) take
  the courses off the buyer's wishlist.
- **The hearts:** the site layout reads the slugs (`getWishlistSlugs`) for `WishlistProvider`, which every heart uses; one
  live region announces each change, and the `qademy:wishlist` window event tells the Wishlist page. A guest's heart is a
  link to log in. The course card's title is its link, stretched over the card, so the heart can be a button on it.
- The wishlist was already in the data download and in account deletion.

## Archiving courses

Learners archive courses in My learning (FR-DSH-005), with the `archivedAt` field `Enrollment` already had (no
migration was needed). The API is in `apps/api/src/modules/learning/learning.service.ts` (`myCourses`, `archive`,
`archivedCount`) and `learning.controller.ts`; the buttons in `apps/web/src/components/learning/archive-button.tsx`; the
page in `apps/web/src/app/(site)/my-learning/page.tsx`.

- **Routes**, for the signed-in learner: `GET /api/learning/my-courses?archived=1` (the archived courses, last archived
  first; without it, the others), `GET /api/learning/my-courses/archived-count`, `POST /api/learning/courses/:slug/archive`
  and `DELETE /api/learning/courses/:slug/archive`, which reply `{ archived, archivedCount }`. A course they aren't
  enrolled in, or a draft, is `NOT_ENROLLED` (403). Archiving twice keeps the first date.
- **What stays:** progress, the certificate, the player and the course's announcements. Enrolling or buying again
  (`LearningService.enroll`, `CommerceService`) clears `archivedAt`, as it already did.
- **The page:** Courses and Archived (n) appear once something is archived; `?view=archived` shows the archived ones. A
  status line says what Archive or Move back did, as the card leaves the list.

## Sharing a certificate on LinkedIn

The learner who earned a certificate can add it to their LinkedIn profile or share it in a post (FR-CRT-003), with
LinkedIn's public links, so no LinkedIn keys are needed. `linkedInLinks` in `packages/shared/src/certificates.ts` builds
them: `https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&…` with the course as the name, Qademy as the
issuer, the issue year and month (India time), the certificate ID and its page; and
`https://www.linkedin.com/sharing/share-offsite/?url=<page>`.

- `GET /api/certificates/:code` now reads the session: it adds `mine`, and `linkedIn` (the two links) for the owner only;
  for anyone else `linkedIn` is null. The page address comes from `APP_URL`, which must be the public site address in
  production so the links point there.
- The certificate page (`apps/web/src/app/(site)/certificates/[code]/page.tsx`) shows the owner a Share it on LinkedIn
  section (`#share`) with both links, opening in a new tab, and gives every visitor Open Graph tags, which LinkedIn uses
  for the post's preview. My learning links to it with Share on LinkedIn beside View certificate.

## Testing

- **Test bed:** `../tests/` (how to run it and add cases: `../tests/README.md`)
- **Latest test report:** `testing/Test_Report.md` (Word: `testing/Qademy_Test_Report.docx`)
- **Test cases with steps and results:** `testing/Test_Cases.md`
- **Requirements mapped to their test cases and back:** `testing/Requirement_Traceability.md`
- **Traceability matrix (Word), with the commits that built each requirement:** `testing/Qademy_Requirements_Traceability_Matrix.docx`

## Rate limits

Requests are limited by the visitor's address (NFR-003), in `apps/api/src/modules/limits`. `RATE_LIMITS` in
`rate-limit.ts` holds the limits: 100 emails asked for in 15 minutes, and each minute 120 log-in and sign-up requests, 600
other changes, 3,000 reads and 6,000 player files. They are set for many people behind one address, such as a college, and
have not been load-tested. Over a limit the reply is 429 `RATE_LIMITED` with `Retry-After`. Health checks and the payment
providers' webhooks have no limit, and private addresses are not counted.

- **Log-in** (`auth.service.ts`): 5 failures for an email, or 100 from one address, in 15 minutes. A right password, or
  setting a new one from the emailed link, clears the email's count.
- **Counts** (`attempt-store.ts`) are in Redis under `qademy:limit:*`, shared by every API process; emails are hashed. While
  Redis can't be reached each process counts in its own memory, so nothing waits and the limits stay on.
- **Whose address:** the web server passes the visitor's on with every request (`apiFetch` in `apps/web/src/lib/api-server.ts`;
  use it for new server-side calls). The API believes `X-Forwarded-For` only from proxies on its own network, or those named
  in `TRUST_PROXY`. The web app must be behind a proxy that adds the visitor's address, or visitors could make one up.
- `RATE_LIMIT=off` turns the limits by address off, for a load test; the lockout by email stays on.

## Speed

The home page, catalog and course pages must show their main content within 2.5 seconds for three visits in four (NFR-007), and
95% of searches must answer within 300 ms (NFR-008).

- **Pages of courses:** `GET /api/catalog/courses` gives 24 courses at a time (`COURSES_PER_PAGE` in `@qademy/shared`), with
  `total`, `page` and `pages`. `page` starts at 1, and one past the end gives the last. The filters' counts are of all pages.
  A search or filter starts at the first page; the page links are `Pages` in `apps/web/src/app/(site)/courses/page.tsx`.
- **The search index** (`course-search.ts`) is brought up to date by the first search after a change. An enrolment or a rating
  changes a course but not its text, so nothing is sent. The whole index is built when the API starts and when a category changes.
- **Course pictures** (`CourseImage`) go through Next's image service, sized for the screen. Give `sizes` for how wide the picture
  shows, and `first` for the one that shows as the page opens; the others load as they are reached.
- **Measuring:** `node tests/tools/page-speed.mjs` against a production build (its first lines say how). It plays a slow phone
  and a laptop, and fails when a limit is passed. The tests run against the development server, so they only time the search.

With 1,008 courses on a local machine (25 December 2026), a slow phone showed the main content in 1.1 to 1.7 seconds, and 95% of
results pages answered within 105 ms (777 ms before). Measure again on the live site.

## Load

Qademy should carry 10,000 learners at once (NFR-009). It runs as several processes behind a load balancer: log-in and rate limit
counts are in Redis, sessions in the database, and every job on a timer claims or locks its row before it sends or pays.

- **Opening a page** is what learners do most, so `updateCourse` (`learning.service.ts`) uses one write and one count, and
  `award` (`achievements.service.ts`) one question, only when a page is completed for the first time.
- **Recommendations** look at each course's 2,000 newest learners (`RECOMMENDATION_LIMITS.sample`).
- **Kept in memory:** a course's list of files, its video pages and the player's changed scripts, until the files change.
- **Indexes:** migration `20270108090000_load_indexes`. A column looked up on a visit must lead an index (API-LOD-03).
- **Connections:** each process opens at most 10 to the database, or `DATABASE_POOL_SIZE`. Together they must stay under the
  database's `max_connections` (100 unless changed).

**Measuring:** `node tests/tools/load.mjs` plays learners who each do something every 30 seconds. It writes, so use it only on
a copy of the database. The first lines of `tests/tools/load-data.sql` say how to make the copy, start an API on it and clean up
afterwards; it adds 10,000 learners, and refuses a database whose name doesn't end in `_load`. For the website, build it with
`API_INTERNAL_URL` set to that API, start it on another port, and add `web` to the command.

Measured on one laptop (25 December 2026) that also ran the database and the test itself, in single runs of 8 to 14 seconds:

| Servers | Learners | 95% within | Failed |
|---|---|---|---|
| 4 API processes, before the changes | 10,000 | 10 s (the limit) | 463 of 3,449 |
| 4 API processes | 10,000 | 43 ms | 0 |
| 4 API processes | 20,000 | 1.2 s | 0 |
| 3 website and 4 API processes | 8,000 | 258 ms | 0 |
| 4 website and 5 API processes | 10,000 | about 1 s | 0 |

Measure again on the live hosting before launch, with the database on a server of its own. Video delivery and transcoding were
not part of this.

**Videos** must start within 3 seconds on a 10 Mbit/s connection (NFR-001). UI-190 plays a 1080p lesson five times on such a line:
1.3 to 2.0 seconds on a local machine. Measure again on the live site, with a CDN in front of `/media/videos`.

## Security

Qademy was tested against the OWASP Top 10 (NFR-004) on 25 December 2026. The attacks are kept as tests (`UT-SEC`, `API-SEC`,
WEB-30, UI-149, UI-150), so each full run repeats them. Before launch, someone independent should test the live site too.

- **Code in lessons** is written by instructors, so it never runs in the site's own origin, where it could use the account of
  whoever presses Run. `apps/api/src/modules/learning/player-sealed.ts` changes the package's `js/player.js` and
  `js/try-it.js` as they are served: Python and the "Try it" boxes run in a frame with `sandbox="allow-scripts allow-modals"`,
  which has no cookies, storage or way to the page around it. Never add `allow-same-origin`. A player it doesn't recognise
  can't run Python at all.
- **Other sites** can't change anything for a visitor: a `POST`, `PUT`, `PATCH` or `DELETE` whose `Origin` isn't `APP_URL` or
  `CORS_ORIGIN` gets 403 `OTHER_SITE` (`sameSiteOnly` in `apps/api/src/security.ts`). Requests without an `Origin`, such as
  payment webhooks, go on.
- **Headers:** `securityHeaders` for the API and `apps/web/next.config.mjs` for pages. `PAGE_POLICY` lists the outside
  addresses a page may load scripts, frames and forms from; add a new one there, or the browser blocks it. Videos from
  `http://localhost` are allowed while developing only.
- **Addresses to go on to** (`?next=`): `safePath` in `@qademy/shared`, for paths on this site only.
- **Codes by email:** a try is counted in the database before it is compared (`countTry` in `two-step.service.ts`), so many
  guesses at once still get five.
- **Secrets:** in production the API doesn't start without an `AUTH_SECRET` of 32 characters or more, or with the example
  passwords of the database, search or storage (`secretProblems`).
- **Uploaded videos** are read by ffmpeg as video files only (`SOURCE_ONLY` in the worker's `video-transcode.ts`).
- **Packages:** run `npm audit` before a release. `overrides` in the root `package.json` hold fixed versions of two packages
  the Prisma command line uses; remove them once Prisma asks for fixed ones itself.
- **Local services** in `infra/docker-compose.yml` answer this computer only (`127.0.0.1`).

## The cart

A learner's cart (FR-PAY-001) is kept in `CartItem`, one row per paid course, at most `CART_LIMIT` (20). The code is in
`apps/api/src/modules/commerce/cart.service.ts` and, for the page, `apps/web/src/components/learning/cart-view.tsx`.

- `GET /api/cart`, `POST /api/cart { slug }`, `DELETE /api/cart/:slug` and
  `POST /api/cart/checkout { slugs, totalMinor, coupon? }`. With a coupon, `totalMinor` is the total after it (see
  [Coupons](#coupons)).
- Courses are sold at their current price. The checkout sends the courses and total the learner saw; when they no longer
  match, the API answers `CART_CHANGED`, starts no order, and the page shows the cart as it is now.
- Courses that became free or were unpublished stay listed, marked, and are left out of the total.
- The checkout makes one order for all the courses; payment, enrolment, receipt and invoice then work as for one course
  (`CommerceService.start` and `fulfil`). An open order for the same courses and prices is reused.
- A course leaves the cart when it is bought or enrolled in. If a learner pays twice for one (two windows at once), the API
  logs a warning with the order's id, so the second payment can be refunded in Razorpay.
- A visitor's Add to cart goes through log-in to `/cart?add=<course>`, which adds it.

## The revenue share

When an order is paid, `recordSplits` (`apps/api/src/modules/commerce/revenue-share.service.ts`, FR-PAY-007) splits each
course's price in the same transaction. The arithmetic is `splitSale` in `packages/shared/src/revenue-share.ts`.

- GST comes off the price first (from the invoice); the instructor gets their percentage of the rest, rounded to the
  paisa, and Qademy keeps what remains and pays the payment gateway's fee out of it.
- `OrderItem` keeps `taxMinor`, `sharePct`, `instructorShareMinor`, `platformShareMinor`, `saleKind` and `instructorId`
  (who earned it). They never change afterwards. Orders paid before this was built have no `sharePct`.
- The share in force when the order is paid counts. `RevenueShareRate` holds the share of each kind of sale; without a
  row it is `DEFAULT_SHARE_RATES` (standard 33%, instructor's coupon 70%, affiliate 50%). `InstructorProfile.revenueSharePct`
  is a share agreed with one instructor and replaces the standard one only.
- Courses of `courses@qademy.tech` are Qademy's own: all Qademy's share, with no instructor.
- A course bought with its instructor's coupon is an `INSTRUCTOR_COUPON` sale, set at checkout (see [Coupons](#coupons)).
  A course bought after following an affiliate's link is an `AFFILIATE` sale, also set at checkout, and the affiliate's
  commission comes out of Qademy's part (see [The affiliate program](#the-affiliate-program)).
- Finance and super admins keep the shares at **Admin › Revenue share**. Nobody sets their own. Changes are in the audit
  log (`revenue-share.update`, `instructor.revenue-share`), and the instructor gets the `revenue-share-changed` email.

API: `GET` and `PUT /api/admin/revenue-share`, `PUT /api/admin/revenue-share/instructors/:id { pct }` (null: the standard share).

## Instructor earnings

**Instructor › Earnings** (`/instructor/earnings`, FR-INS-019) is worked out each time from the sales (`OrderItem`, split as
above), the subscription earnings (`SubscriptionEarning`, see Subscriptions) and the payouts (`Payout`); no balance is stored. The code is in
`apps/api/src/modules/commerce/earnings.service.ts` and `statement.ts`, the rules in `packages/shared/src/earnings.ts`.

- Total earned = paid out + pending balance. Only a payout that is `PAID`, with its `paidAt`, lowers the balance. `PENDING`
  and `ON_HOLD` payouts are shown as part of it, and a `FAILED` one leaves it as it was.
- Months are India's, for everyone, like invoices. A statement runs from the opening balance through the month's sales and
  payouts to the closing balance; the current month's says "so far".
- Instructors and affiliates never see who bought a course. People whose instructor role was taken away still see what they earned.
- `Payout` belongs to the account, not to `InstructorProfile`, so the record stays when the account is deleted.
- Payouts are made by the monthly run (FR-INS-020, below); each `Payout` keeps the masked `destination`, its TDS, and
  what was sent (`amountMinor - tdsMinor`).

API: `GET /api/instructor/earnings?page=1`, `GET /api/instructor/earnings/statements/<2026-12>/pdf` and `/csv`
(on the site: `/instructor/statements/<2026-12>/pdf`).

## Payouts and transactions

The monthly payout run (FR-INS-020) and **Admin › Payouts** and **Admin › Transactions** (FR-ADM-006), for finance and
super admins. The code is in `apps/api/src/modules/commerce/payouts.service.ts` and `payouts.controller.ts`, the rules in
`packages/shared/src/payouts.ts`, and sending in `apps/api/src/modules/instructors/payout-provider.ts`.

- **The run** for a month first splits the subscription income up to it, then pays each instructor what they earned before the month's end in India (`runCutoff`), less every
  payout that is `PAID`, `PENDING` or `ON_HOLD`, once that is at least the minimum. It needs payout details
  (`payoutAccountRef`) and `verifiedAt` (FR-ADM-009); otherwise the money stays and the run's `summary` says why. A held
  instructor (`InstructorProfile.payoutsHeldAt`) gets a payout `ON_HOLD`.
- **Rules** (`PayoutSettings`, one row; the defaults until finance saves): minimum ₹1,000, TDS 10 basis points (0.1%,
  section 194-O, to be confirmed with the accountant), payout day 15. `amountMinor` comes off the balance; `tdsMinor` of it
  is withheld and the rest sent.
- **Commission** (FR-PAY-011) is in the same balance and payout. `Payout.commissionMinor` is the part that is commission,
  with its own TDS rate from `AffiliateSettings`, kept in `commissionTdsBasisPoints`.
- **Once only:** `PayoutRun.month` is the key, so a month is paid once; each instructor's payout is made under a Postgres
  advisory lock on them; a payout is claimed (`sentAt`) before it is sent, and its id is RazorpayX's idempotency key.
- **When:** with `PAYOUTS_AUTO_RUN=on` (the default in production, off elsewhere) the API checks every 30 minutes and runs
  last month's from the payout day. Finance can also start it at Admin › Payouts for a month that is over.
- **Sending:** `PAYOUTS_PROVIDER` as for payout details. RazorpayX needs `RAZORPAYX_ACCOUNT_NUMBER` (the account paid
  from) and sends IMPS (NEFT above ₹5 lakh) or UPI; its webhook `POST /api/payouts/webhooks/razorpayx`, signed with
  `RAZORPAYX_WEBHOOK_SECRET` (or `RAZORPAY_WEBHOOK_SECRET`), says how each ended (`payout.processed`, `payout.failed`,
  `payout.reversed`, `payout.rejected`). The sandbox pays at once, and refuses accounts whose token has `fail` in it.
  Without a provider, payouts are made and wait unsent; Send at Admin › Payouts sends them later.
- **A refused payout** is `FAILED` with the bank's reason; it no longer counts, so the money is paid by the next run (or
  Pay now).
- **Holding:** a payout made and not yet sent can be held with a reason, and released, which sends it. Holding an
  instructor holds their unsent payouts; releasing them sends those on hold. Nobody acts on their own payouts.
- **Telling the instructor:** emails `payout-sent`, `payout-held` (never the reason) and `payout-failed`, always sent, and
  a notification on Qademy.
- **Transactions:** every `Order` with its buyer, items and split, filtered by status, search and dates, with totals of
  the paid ones; CSV one line per course (at most 10,000 orders).

API (finance and super admins): `GET /api/admin/payouts?status=&page=`, `PUT /api/admin/payouts/settings
{ minimumMinor, tdsBasisPoints, payoutDay }`, `POST /api/admin/payouts/runs { month }`, `POST /api/admin/payouts/:id/hold
{ reason }`, `POST /api/admin/payouts/:id/release`, `PUT /api/admin/payouts/instructors/:id/hold { held, reason }`,
`POST /api/admin/payouts/instructors/:id/pay`, `GET /api/admin/transactions?status=&q=&from=&to=&page=` and
`/export` (on the site: `/admin/transactions/export`).

## The affiliate program

People share links to Qademy and earn a commission on what is bought through them (FR-PAY-011). The rules, limits, terms
and types are in `packages/shared/src/affiliates.ts`; the API is `affiliates.controller.ts`, `affiliates.service.ts` and
`affiliate-rules.ts` in the `commerce` module; the pages are `/affiliate`, `/affiliate/terms` and `/admin/affiliates`.
Migration `20270107090000_affiliates` adds `Affiliate`, `AffiliateClick` and `AffiliateSettings`, and the commission to
`OrderItem` and `Payout`; run it before the new API starts, and restart the worker with it.

- **Joining:** anyone with a verified email who isn't staff accepts the Affiliate Terms (`AFFILIATE_TERMS_VERSION`; new
  terms are accepted again) and gets a code of 8 letters and digits.
- **Links:** `/r/<code>`, `/r/<code>/courses` and `/r/<code>/courses/<slug>` are rewritten by the web app to
  `GET /api/affiliate/go/…`, which saves a click, sets the httpOnly cookie `qademy_ref` (the click's id, for the window) if the visitor allows it
  and leads to the page, never to another site. Robots, chat previews and requests that aren't for a page don't count.
  Clicks hold nothing about the visitor and are deleted after 90 days. See
  [Cookie consent](#cookie-consent).
- **Which sales count:** courses bought alone, in a cart, as a gift or as team seats within the window; the last link
  followed counts. Not the affiliate's own purchases, courses they teach, sales with an instructor's own coupon,
  subscriptions, or links that are suspended when the order is paid.
- **The money:** the instructor gets the affiliate share (50%). The commission is a percentage of the price without GST, at
  the rate in force when the order is paid, out of Qademy's part. `OrderItem` keeps `affiliateId`, `commissionPct` and
  `commissionMinor`, so later changes never alter a sale.
- **Being paid:** commission is in the balance at `/instructor/earnings` and in the monthly run. Affiliates who don't teach
  use the same payout, identity and earnings pages, without the Instructor Terms.
- **Admin › Affiliates** (finance and super admins): the rules (`AffiliateSettings`, one row; until it is saved 10%, 30 days
  and 2% TDS, to be confirmed with the accountant), what each affiliate sold, and suspending links with a reason. The
  affiliate is told by the `affiliate-status` email and on Qademy. Nobody decides on their own links. Changes are in the
  audit log.
- **Deleting the account** removes the code and its clicks; the commissions stay with the records of the sales.

API: `GET /api/affiliate`, `GET /api/affiliate/link`, `POST /api/affiliate/join { acceptTerms, termsVersion }`,
`GET /api/affiliate/go/:code`, and for finance and super admins `GET /api/admin/affiliates`,
`PUT /api/admin/affiliates/settings { commissionPct, windowDays, tdsBasisPoints }` and
`PUT /api/admin/affiliates/:id/suspended { suspended, reason }`.

## Cookie consent

Cookies Qademy needs, or that keep something the person asked for (theme, currency, site language), are always on. Three
kinds stay off until the visitor allows them (NFR-005): `partners`, the affiliate link they came by, `videos`, from YouTube
and Vimeo, and `statistics`, which keeps nothing on the device (see Product statistics). There are no advertising cookies. The kinds, their words and the list of everything kept on
a device are in `packages/shared/src/cookie-consent.ts`.

- **Asking:** the banner (`components/cookies`) is on the site and log-in pages until a choice is made, with Only necessary
  and Accept all as equals. `/cookies`, Cookie settings in the footer, changes the choice at any time.
- **Keeping it:** `PUT /api/consent { partners, videos, statistics, ref? }`, on the site as `/cookies/choice`, sets `qademy_consent` for
  180 days: `v2`, then `.partners`, `.videos` and `.statistics` when allowed. Page scripts read it, so it isn't httpOnly. There is no
  record on the server; whether one is needed is a question for the legal review.
- **Affiliate links:** followed before a choice, the click's id goes in the address as `?ref=`. The banner takes it out,
  holds it in memory and sends it with the choice, so it counts from when the link was followed. Refusing deletes
  `qademy_ref`.
- **YouTube and Vimeo:** the API gives lesson pages their frames without an address (`data-outside-src`), and
  `qademy-video.js` fills it in once they are allowed or the learner presses Show the video. `VideoView` does the same for
  promo videos.
- **A new cookie** needs a row in `STORED_ON_DEVICE` (UT-CKC-02 checks it). For a new optional kind, or a new purpose, raise
  `CONSENT_VERSION`: everyone is asked again.

## Product statistics

Sign-ups, enrolments, lectures and courses completed, and purchases are counted in [PostHog](https://posthog.com) (NFR-015).
Off until `POSTHOG_KEY` is set; `POSTHOG_HOST` is PostHog's EU address unless changed, for example to a server of your own.

- **Who:** only people who allow Statistics in Cookie settings. The API reads their choice from the request itself, so what
  isn't part of a visit, such as a payment only Razorpay's own message tells about, isn't counted.
- **What is sent:** the event, its course, and for a purchase the kind, number of items and amount. A person is a code made
  from their id and `AUTH_SECRET`. No name, email address or network address is sent, and the browser loads nothing.
- **Adding one:** `track()` in `apps/api/src/product-events.ts`, after the change is saved. Events are sent every 5 seconds,
  and wait in memory (2,000 at most) while PostHog can't be reached.

## How long data is kept

The worker's daily clean-up (`apps/worker/src/jobs/housekeeping.ts`) deletes sign-ins, emailed codes and password links 30
days after they end, read notifications after 90 days, exam photos 30 days after the review, and old clicks on affiliate
links. Somebody's newest sign-in stays as a date only. Error reports go after 90 days and backups after the newest 14. How
long the rest may be kept, such as orders and the audit log, is for the legal review.

## Privacy policy

The text is in `packages/shared/src/privacy.ts` and shown at `/privacy`, in English only. It is a **draft**: no lawyer has
checked it, and what stands in `[square brackets]` is still to be filled in. While `PRIVACY_POLICY_DRAFT` is true the page
says so and search engines leave it out. The copy for the lawyer, with questions, is `docs/legal/Qademy_Privacy_Policy_Draft.docx`.

- **When the site changes** what it collects, how long it keeps it or which outside service it uses, change the policy too.
- **To publish the checked version:** fill every blank, set `PRIVACY_POLICY_DRAFT` to false and `PRIVACY_POLICY_VERSION` to its
  date. `UT-PRV-01` fails while a published policy has a blank.
- **Still open:** sign-up doesn't ask for age, and the audit log keeps an old name or email address after an account is
  deleted.

## Terms of Use

Everyone accepts them at sign-up. The text is in `packages/shared/src/terms.ts` and shown at `/terms`, with the same page
layout (`components/legal/legal-page.tsx`) and the same draft rules as the privacy policy: `TERMS_DRAFT`, `TERMS_VERSION`,
`UT-TRM-01`. The copy for the lawyer, with questions, is `docs/legal/Qademy_Terms_of_Use_Draft.docx`.

- **Refunds:** none, as the company decided on 27 December 2026. The lawyer still has to say when the law requires money back
  all the same, such as for a double charge; those are made by hand in Razorpay.
  Every button that takes a payment has the `NoRefunds` line beside it (UI-196); a new one needs it too.
- **Not built:** asking people to accept a new version, and for buyers in the EU the consent and the withdrawal button that
  their law may require at checkout.

## Card data

Cards are typed in Razorpay's own window (NFR-006), so Qademy stays within PCI DSS SAQ-A. Never add a field for a card number,
security code or expiry date to a page, an API or the database. `describePayment` (`razorpay.ts`) is the only reader of
Razorpay's card details: it keeps the network, the type and the last 4 digits. `API-CRD` and UI-186 check all of this.

## Browsers

The site is for the latest two versions of Chrome, Edge, Firefox and Safari, from 360 px wide (NFR-013). Browser tests run in
Chrome. `tests/e2e/97-other-browsers.test.mjs` repeats the main journeys in Edge, Firefox and WebKit, Safari's engine, and
`63-signed-videos` plays a video in them. Install the last two with `npx playwright-core install firefox webkit`; without
them their tests are skipped. WebKit for Windows can't play streams, so try videos in Safari on a Mac and an iPhone.

## Search engines

What Google and others get (NFR-011). The words and shapes are in `packages/shared/src/seo.ts`.

- **Sitemap:** `GET /api/catalog/sitemap` gives every published course, category with courses, landing page and learning
  path, with when it changed. The web app makes `/sitemap.xml` and the page `/sitemap` (in the footer) from it on each
  request. If the API is down, `/sitemap.xml` answers 503 and search engines keep the last one. One file holds 50,000
  addresses.
- **robots.txt** names the sitemap and the pages for one person only. Pages marked `noindex` aren't in it: search engines
  have to open a page to read that.
- **One address per page:** `canonical` in `src/lib/site-url.ts`. Coupons, filters and sorting are left out. Searches, empty
  categories and pages that can't load are `noindex`.
- **Structured data:** the `JsonLd` component writes schema.org `Course` and `BreadcrumbList` on course pages, `ItemList` on
  categories, landing pages and learning paths, and `Organization` and `WebSite` on the home page. It only says what the page
  shows: a rating only once there are reviews, and the price the visitor sees.
- **`APP_URL`** has to be the live address for the web app. Without it a live site gives no sitemap, canonical addresses or
  structured data, rather than wrong ones. Locally it is `http://localhost:3000`.
- **A new kind of public page** needs `canonical` in its metadata and a line in `sitemapEntries`.
- **At launch:** submit `/sitemap.xml` in Google Search Console and try a course page in the Rich Results Test.

## Price tiers

A paid course costs one of Qademy's price tiers, GST included (FR-INS-010). The tiers are rows of the `PriceTier` table,
which the migration `20261221100000_price_tiers` fills with ₹250, 500, 600, 750, 1,000, 1,250, 1,500, 2,000, 2,500, 3,000,
4,000 and 5,000. The rules are in `packages/shared/src/price-tiers.ts`, used by the builder, the admin screen and the API.

- **The course builder** gets the tiers from `GET /api/studio/price-tiers` and shows Price as a list: Free, each tier,
  and the draft's own price or its published course's price when either is no longer a tier.
- **Saving a draft** (`PUT /api/studio/drafts/:id`) refuses a new price that is not Free or a tier
  (`PRICE_NOT_A_TIER`). A price the draft or its published course already has is kept, so removing a tier never forces a
  course to change; its next change must pick Free or a tier.
- **Admin › Price tiers** (`/admin/price-tiers`, finance and super admins, `GET`, `POST` and
  `DELETE /api/admin/price-tiers`): add a tier (whole rupees from ₹100 to ₹1,00,000, at most 40) or remove one (not the
  last), each recorded in the audit log; each tier shows its published courses and drafts, and the courses not on a tier are
  listed.
- Courses imported from packages take their price from `packages/db/catalog/*.json`, which the importer doesn't check
  against the tiers.

## Local prices

Course cards, course pages and the cart show about how much a price is in the learner's currency beside the rupee price
(FR-PAY-003). It is for information only: checkout, orders, invoices, refunds and payouts are in rupees, and so are the buy
buttons. The currencies, countries and arithmetic are in `packages/shared/src/local-prices.ts` (`LOCAL_CURRENCIES`,
`localPrice`); migration `20261228090000_local_prices` adds the tables; run it before the new API starts.

- **Rates:** `ExchangeRatesService` (in the `catalog` module) fetches the European Central Bank's free daily feed, no key
  needed, when its rates are 6 hours old, and keeps the latest in `ExchangeRate`. `EXCHANGE_RATES_URL` names another address
  with the same XML, or `off`. The bank doesn't list the UAE dirham, the Saudi and Qatari riyals or the Nepalese rupee; they
  follow their fixed rates to the dollar or the rupee (`PEGGED`), to be changed there if a central bank changes one.
- **Old rates:** `GET /api/catalog/currencies` leaves out rates over 10 days old (`MAX_RATE_AGE_DAYS`), and pages then show
  rupees only. A failed fetch is logged as a warning by the API.
- **Which currency** (`apps/web/src/lib/currency.ts`): the one chosen in Account › Preferences (`User.currency`), then the one
  chosen on this device at `/currency`, from the footer (the `qademy_currency` cookie), then that of the sign-up country. For
  guests, the country is the one a content network reports (`cf-ipcountry`, `cloudfront-viewer-country` or
  `x-vercel-ip-country`); without one they see rupees until they choose.
- **Showing a price:** `<LocalPrice priceMinor={…} />` beside the rupee price, and `<LocalPriceNote>` where people decide to
  buy, in `apps/web/src/components/local-price.tsx`. The course player's bar shows rupees only.

## Regional prices

Lower prices for learners in chosen countries (FR-PAY-013), kept by finance and super admins at Admin › Regional prices
(`/admin/regional-prices`). The rules and types are in `packages/shared/src/regional-prices.ts`; the API in
`regional-prices.ts`, `regional-prices.service.ts` and `regional-prices.controller.ts` in the `commerce` module. Migration
`20270101090000_regional_prices` adds `PriceRegion` and `RegionalPrice`; run it before the new API starts. There are no
regions to start with.

- **A region** has a name, countries from the sign-up list and a price for any usual price: whole rupees, from ₹100 and under
  the usual one. A country is in one region only and India in none (`regionProblems`; saves run one at a time). Usual prices
  without a regional one stay as they are. Changes show at once and are in the audit log.
- **Who gets it** (`priceCountryOf`): the country chosen at sign-up, which people can't change. When the content network's
  header (`COUNTRY_HEADERS`: `cf-ipcountry`, `cloudfront-viewer-country` or `x-vercel-ip-country`) names another country, they
  get the usual price. Guests get the prices of the country it names. `SessionUser.priceCountry` has the answer.
- **On the live site** only the header named in `COUNTRY_HEADER` is believed (`countryHeaders`), and an account must be seen in
  its own country. Until it is named, for the API and the web app, everyone gets the usual prices. Both must be reachable only
  through that network, which replaces the header if a visitor sends one. A VPN still gets round the check.
- **Showing and selling:** `atRegionalPrice` replaces `priceMinor` wherever a course is read to show or sell, before sales
  and coupons. A percentage comes off the regional price; an amount-off coupon takes the same part of it as of the usual
  price, in whole rupees. A new place that shows or sells a course must call it too.
- **Paying** is in rupees. If the price changes after the cart was shown, the checkout stops with `CART_CHANGED`. A gift is at
  its buyer's price. The instructor's share is of what was paid.
- **Kept with the sale:** `Order.priceCountry` and `OrderItem.standardPriceMinor`, shown at Admin › Transactions and in the
  last two columns of its CSV. Removing a region changes nothing sold.
- **Not built:** regional prices for subscriptions, paying in other currencies, and changing an account's country.

API (finance): `GET` and `POST /api/admin/regional-prices`, `PUT` and `DELETE /api/admin/regional-prices/:id`; each change
replies with all the regions.

## Coupons

Instructors make coupon codes for their own published paid courses (FR-INS-011), and a learner applies one at checkout
(FR-PAY-005). The rules are in `packages/shared/src/coupons.ts`; the checks at checkout in
`apps/api/src/modules/commerce/coupon-rules.ts`; Instructor › Coupons in `coupons.service.ts` beside it and
`apps/web/src/components/instructor/coupons-manager.tsx`; the learner's field in
`apps/web/src/components/learning/coupon-field.tsx`. The migration `20261222090000_coupons` adds `Coupon.createdById` and
`endedAt`, and `OrderItem.discountMinor`, to the `Coupon` table the first migration made.

- **Instructor › Coupons** (`/instructor/coupons`; `GET` and `POST /api/studio/coupons`,
  `POST /api/studio/coupons/:id/end`): a code of 4 to 20 letters, digits and hyphens, unique across Qademy and kept in
  capitals; a percentage (1 to 90%) or an amount off in whole rupees; the last day, kept as the end of that day India
  time (`expiresAt`), at most 365 days ahead; and a usage limit (1 to 10,000). `couponProblems` checks a new coupon field
  by field, in the form and in the API. Up to 100 running coupons each. A coupon is never deleted, since orders keep it;
  End now sets `endedAt`. A coupon on a course handed to another instructor goes with the course.
- **Discount:** `couponDiscountMinor`. A percentage is rounded down to whole rupees, and at least ₹1 is always paid.
  It comes off its own course only.
- **Checking a code** (`applyCoupon`): it must exist, not be ended or expired, be for a course being bought (a platform
  coupon, with no course, is for every paid course but those the learner teaches), not for one the learner teaches, not
  used by them before in a paid order, and have a use left. Each refusal has its own code (`COUPON_NOT_FOUND`, `COUPON_EXPIRED`,
  `COUPON_USED_UP` and so on) and message. `POST /api/payments/coupon { code, slugs }` answers what it takes off each
  course; the course page and the cart call it when the learner presses Apply. A link `/courses/<slug>?coupon=CODE`
  applies it on the course page.
- **Checkout:** `POST /api/payments/checkout { slug, coupon? }` and the cart's checkout check the code again, inside a
  transaction holding an advisory lock on the code, and make the order there. The order keeps `subtotalMinor`,
  `discountMinor`, `totalMinor` and `couponId`; the course's item keeps the price paid (`priceMinor`), its
  `discountMinor` and `saleKind: INSTRUCTOR_COUPON`. The payment, GST and the split all follow the price paid.
- **Uses:** `usedCount` goes up when the order is paid (in `fulfil`). An open checkout of another learner, under 30
  minutes old, holds a use, so the last one can't be sold twice. A payment already taken is never refused, so a checkout
  older than that can take a coupon past its limit.
- **Shown:** the invoice line says "(with coupon CODE)" and keeps `discountMinor`; the receipt email has a coupon line;
  Purchases, the data download and Admin › Transactions (with Coupon, Discount and Sale columns in the CSV) show it.

## Platform coupons and sales

Finance and super admins make platform coupons and timed sales (FR-ADM-007) in Admin › Coupons and sales
(`/admin/coupons`). The rules are in `packages/shared/src/coupons.ts` (`saleProblems`, `saleFor`, `bestOffer`); the
admin side in `apps/api/src/modules/commerce/promotions.service.ts` and `promotions.controller.ts`; the running sales in
`sales.ts` beside them; the page in `apps/web/src/components/admin/coupons-and-sales.tsx`. The migration
`20261222120000_sales` adds the `Sale` table and `OrderItem.saleId` and `qademyFundedMinor`.

- **Routes** (finance and super admins): `GET /api/admin/coupons` (coupons, sales and the top-level categories),
  `POST /api/admin/coupons`, `POST /api/admin/coupons/:id/end`, `POST /api/admin/sales`, `POST /api/admin/sales/:id/end`.
  Each replies with the whole page and writes `coupon.create`, `coupon.end`, `sale.create` or `sale.end` to the audit log.
- **Platform coupon:** a coupon with no course, made with the same checks as an instructor's (`couponProblems`); its
  discount comes off every paid course in the order but those the learner teaches. Up to 100 running.
- **Sale:** a name (3 to 60 characters), a whole percentage from 1 to 90, a first day from today to a year ahead and a
  last day at most 90 days on, from midnight to midnight India time (`startsAt`, `endsAt`), and up to 20 top-level
  categories, or none for every course in sales. Only courses with `Course.inSales` are in sales: Qademy's own, and those
  their instructors opted in (FR-INS-012; see Subscriptions). A course is in a category's sale through its subcategory too. Up to 50 not
  yet over. End now sets `endedAt`; an upcoming sale can be called off the same way.
- **Price:** `activeSales` loads the running sales; a course gets the biggest that covers it (`saleFor`). The catalog's
  `CourseSummary.sale`, the cart's `CartItem.sale` and the player's `salePriceMinor` carry the sale price. At checkout
  `bestOffer` gives each course the lower of its sale and coupon prices, never both; a tie goes to the sale. A coupon
  lower on no course is refused with `COUPON_NOT_BETTER`.
- **Who pays:** Qademy. An item bought in a sale, or with a platform coupon, keeps the discount in `qademyFundedMinor`
  and is split by `splitFundedSale`: the instructor's share is of the full price (after its GST), and Qademy's part is
  what is left of the price paid, which can be below nothing. An instructor's own coupon is split as before.
- **Shown:** the invoice line says "(in the <sale>)"; the receipt email has a line per sale; Admin › Transactions and
  its CSV name the sale.

## Subscriptions

A month or a year of every course in the subscription (FR-PAY-008, FR-PAY-009), which instructors join course by course
(FR-INS-012). The rules, prices and types are in `packages/shared/src/subscriptions.ts`; the API in `subscriptions.service.ts`,
`subscriptions.controller.ts`, `subscription-rules.ts` and `subscription-income.service.ts` in the `commerce` module; the
pages are `/subscribe`, `/instructor/programs` and `/admin/subscriptions`. Migration `20261230090000_subscriptions` adds the
tables; run it before the new API starts.

- **Off until finance turns it on:** without a saved `SubscriptionSettings` row the values are placeholders (₹499 a month,
  ₹4,990 a year, 50% to instructors) and nothing is on sale. It also needs a payment gateway and at least one course.
- **Paying:** an `Order` without items and with one `SubscriptionPeriod`, through the same checkout, invoice and receipt as
  a course. A period starts when the paid time ends, or now, and ends on the same day a month or
  a year later in India (or the month's last day). The next one can be paid when at most 31 days are left. Taking
  subscriptions off sale never closes one that is paid for.
- **Access:** `POST /api/learning/enrollments` enrols a subscriber in a course of the subscription with
  `Enrollment.viaSubscription`. It is open while `Subscription.accessUntil` is ahead. Whatever opens course content must ask
  `openEnrolment` or `openNow` in `apps/api/src/modules/learning/access.ts`, not look for an enrolment itself. Afterwards the
  progress is kept; buying the course clears the flag and makes it the learner's own.
- **Cancelling:** sets `cancelledAt`, which stops the reminders; the courses stay open until the paid period ends. Resuming
  or paying again clears it.
- **Reminders:** 3 days before a month ends and 14 before a year does, by email (`subscription-ending`) and on Qademy, once
  for each end (`remindedFor`), and a notice on Qademy when it has ended. Checked hourly by the API;
  `POST /api/admin/subscriptions/reminders` checks now.
- **Opting in:** `Course.inSubscription` and `Course.inSales`, both off for an instructor's course until they choose, and off
  again when the course is handed to someone else. Finance chooses for Qademy's own courses. A course taken out of the
  subscription stays open to subscribers who had started it, and still earns from them. Audit-logged as `course.programs`.
- **Pay by learning:** each payment keeps its amount after GST and the instructors' part at the share in force
  (`netMinor`, `poolPct`, `poolMinor`), spread over the months it covers by time. When a month is over in India, its pool is
  split between courses by learning days (`LearnerActivity.viaSubscription`): one for each subscriber and day, without an
  instructor's own learning in their course. Qademy keeps the part of its own courses. A month in which nobody learned hands
  its pool on to the next.
- **Once only:** `SubscriptionMonth.month` is the key, under a Postgres advisory lock. `SubscriptionEarning` keeps each
  course's days and amount, dated the month's last second, so it is in that month's statement and payout. Split hourly, when
  Admin › Subscriptions or Payouts is opened, and before the payout run.
- **Shown:** Instructor › Earnings, statements and dashboard (never who learned); Purchases; Admin › Transactions; the data
  download. Erasing an account deletes its subscription and keeps its orders.
- **Automatic renewal:** only for learners who tick it when they subscribe, or turn it on later at `/subscribe`. Each one's
  permission is a `SubscriptionMandate`, at the price they agreed to; a new price never changes it. With Razorpay it is a
  Razorpay subscription, so Razorpay makes the charges, and its `subscription.*` webhook events make an order, invoice and
  period for each, once per payment. In the test checkout the hourly check makes them. Before each charge the learner gets the
  email `subscription-renewing`. While a failed charge is tried again (`subscription-renewal-failed`), courses stay open until
  `Subscription.graceUntil`, 4 days after the paid time. Cancelling, suspending or deleting the account ends the charges at
  Razorpay first; if Razorpay can't be reached, the learner is told that renewal is still on. Code: `renewals.service.ts`.
- **To switch it on with Razorpay:** ask Razorpay to enable Subscriptions (and Flash Checkout) for the account, set
  `RAZORPAY_SUBSCRIPTIONS=on`, and add `subscription.authenticated`, `.charged`, `.pending`, `.halted`, `.cancelled`, `.paused`
  and `.completed` to the webhook. Until then learners can only pay by hand. It has been tested with a stand-in for Razorpay, not
  with Razorpay itself. Migration `20270117090000_auto_renewal`.
- The Instructor Terms don't mention subscriptions yet.

API: `GET /api/subscription`, `POST /api/subscription/checkout { plan, priceMinor, autoRenew? }`, `/auto-renew { priceMinor }`,
`/auto-renew/confirm`, `/cancel` and `/resume`;
`GET /api/instructor/programs`, `PUT /api/instructor/programs/:slug { inSubscription, inSales }`; for finance and super
admins `GET` and `PUT /api/admin/subscriptions { open, monthlyMinor, annualMinor, poolPct }` and
`PUT /api/admin/subscriptions/courses/:slug`.

## Gifts

A course bought for someone else and sent to an email address (FR-PAY-010). The rules, limits and types are in
`packages/shared/src/gifts.ts`; the API in `gifts.controller.ts`, `gifts.service.ts`, `gift-mailer.ts` and `enrol-paid.ts` in
the `commerce` module; the pages are `/courses/<slug>/gift`, `/gifts` and `/gifts/<token>`. Migration
`20261231090000_gifts` adds the `Gift` table; run it before the new API starts, and restart the worker, which sends the
email.

- **Buying:** an ordinary `Order` with one item and a `Gift` row, so the sale price, revenue share, invoice and receipt are
  as for any purchase. The buyer may have the course already. Free courses can't be given and coupons don't apply. An open
  checkout is used again only for the same kind of purchase, so a gift never serves as a purchase for oneself; trying again
  keeps the newest details.
- **Checks** (`giftProblems`): a full email address that isn't the buyer's own, a name of up to 80 characters and a message
  of up to 300, without links. The API replies `GIFT_INVALID` with what is wrong by field.
- **Paying** doesn't enrol the buyer or touch their wishlist and cart. It emails the `gift` template, once however often the
  payment is confirmed. If that fails, the gift shows as Not sent yet and the buyer can send it from Gifts.
- **The link** holds a random token; `Gift.tokenHash` keeps only its SHA-256 hash. It doesn't expire. Opening the page
  accepts nothing, because mail scanners follow links; the page is `noindex`, sends no referrer and shows no addresses.
- **Accepting:** any signed-in account with the link, once (a second is refused with `GIFT_CLAIMED`). `enrolPaid` enrols
  them, or makes a course they joined through a subscription theirs with its progress. Someone who owns the course, archived
  or not, gets `GIFT_COURSE_OWNED` and the gift stays unopened. The buyer gets a `gift.accepted` notice on Qademy.
- **Sending again:** until it is accepted, by its buyer only, to the same address or a corrected one. Each email has a new
  link and the one before stops working. Five emails in all (`GIFT_LIMITS.sends`), so gifts can't be used to send mail to
  many people.
- **Shown:** Purchases, the receipt and Admin › Transactions with its CSV say it is a gift; the invoice line does too, never
  for whom. The data download has the gifts bought (under purchases) and `giftsReceived`.
- **Deleting an account** clears the address, name and message of the gifts the person bought or accepted. A gift not
  accepted yet still can be, from "Someone".
- **Not built:** sending on a chosen date, coupons on gifts, and giving a subscription.

API: `POST /api/gifts/checkout { slug, priceMinor, email, name?, message? }`, `GET /api/gifts`,
`POST /api/gifts/:id/send { email, name?, message? }`, and `GET` and `POST /api/gifts/open/:token` to see and accept one.

## Seats for teams

A company buys seats, each one course for one person, and its manager gives them to employees (FR-PAY-012). The rules, limits
and types are in `packages/shared/src/business.ts`; the API in `business.controller.ts`, `business.service.ts` and
`team-seats.ts` in the `commerce` module; the pages are `/business`, `/business/buy` and `/business/join/<token>`. Migration
`20270102090000_team_seats` adds `Company`, `CompanyMember` and `CompanySeat`; run it before the new API starts, and restart
the worker, which sends the `team-invite` email.

- **The company** belongs to the account that set it up (`Company.ownerId`), one each. A GSTIN needs an address. Its details
  go on invoices from then on. The `BUSINESS_ADMIN` role isn't used.
- **Buying:** an ordinary `Order` with `companyId`, and `seats` on each item, whose `priceMinor` is for all its seats. So
  sales, the revenue share, the receipt and Transactions work as for any purchase, and dashboards count each seat as a sale.
  The usual price or a sale; never regional prices or coupons. The buyer isn't enrolled. Limits are in `BUSINESS_LIMITS`.
- **Seats left** are the seats of paid orders less the `CompanySeat` rows. Every change locks the `Company` row first.
- **Inviting:** addresses one per line, with names if wanted; all are invited or nobody. The link holds a random token, of
  which only the SHA-256 hash is kept. Opening the page joins nothing, because mail scanners follow links. Five emails for
  each invitation and 200 new people a day, so it can't be used to send mail to many.
- **Joining:** once, with any account. The page says first what the company sees: their name, and when they start and finish
  its courses and how far they are. The manager sees the address invited, never the account's.
- **`CompanySeat.had`** is what the person had of the course before: `none`, `subscription`, or `own`, when the seat isn't
  needed and their progress isn't shown. Taking a seat back restores it.
- **Used:** once a course is started (`seatProgress`), its seat can't be taken back and the course is the learner's for good,
  also after they leave, are removed or the company's manager deletes their account.
- **Deleting an account** (`leaveCompanies`): an employee's unused seats go back and nothing says who they were. A manager's
  company stays without one: names and addresses go, invitations sent still work, and invoices keep the company's details.
- **Not built:** more than one manager, volume discounts, company log-in (SSO), refunds of seats, and plans for all courses.

API (`/api/business`): `GET` the company, seats, people and teams joined; `PUT company`; `POST quote` and `checkout`;
`GET report` (CSV); `POST people`, `POST people/:id/send`, `POST people/:id/courses`, `DELETE people/:id/courses/:slug`,
`DELETE people/:id`; `DELETE memberships/:id` to leave; `GET` and `POST join/:token`.

## Instructor dashboard

Instructor › Dashboard (`/instructor/dashboard`, FR-INS-017) shows an instructor's enrolments, earnings and ratings for a
period, from `GET /api/instructor/dashboard?period=&from=&to=&course=`. The periods and buckets are in
`packages/shared/src/instructor-dashboard.ts`; the figures come from one SQL query in
`apps/api/src/modules/commerce/dashboard.service.ts`.

- **Periods:** the last 7, 30 (the default) or 90 days, the last 12 months, all time (from the first day with anything) or
  chosen dates (at most 10 years, never past today). Days are the instructor's own time zone's (FR-ACC-007): times are
  stored in UTC and turned into local days in SQL. Up to 92 days are shown day by day, longer periods month by month.
- **Figures:** enrolments in the courses they teach (not their own); sales they earned from, with their share and what
  learners paid (the Earnings page's rules, FR-INS-019); new reviews that aren't hidden, with their average. Each course
  also shows its learners and rating over its whole life. `course=<slug>` narrows the figures to one course.
- **The page:** a period and course form that works without scripts, three totals, a bar chart of each measure (each has
  its own scale; hover, or focus and use the arrow keys, to read a bar), a table view of every day or month, and the
  course table.

## Learning analytics and the admin dashboard

Instructor › Analytics (`/instructor/analytics`, FR-INS-018) and Admin › Dashboard (`/admin/dashboard`, FR-ADM-008) use
the instructor dashboard's periods and buckets, in the viewer's time zone. The rules and types are in
`packages/shared/src/analytics.ts`; the figures come from `apps/api/src/modules/analytics/analytics.service.ts`, served by
`analytics.controller.ts`.

- **Learning activity:** the `LearnerActivity` table (migration `20261224090000_learner_activity`; run it before the new
  API starts) keeps one row per learner, course and day, the day in India time. `recordActivity` in
  `apps/api/src/modules/analytics/activity.ts` writes it, at most once a day per learner and course in each API process,
  from every page action of an enrolled learner (`LearningService.enrolledPage`: opening or completing a page, video
  positions, quizzes) and from assignments (`AssignmentsService.enrolledAssignment`: handing in and grading work). It never
  fails the request. Days before the table's first row are estimated from each page's latest progress, quiz tries and work
  handed in, which undercounts them; the replies give `estimatedBefore` and the pages say so. The rows are in the data
  download (`learningDays`) and are deleted with the account.
- **Instructor analytics** (`GET /api/instructor/analytics?period=&from=&to=`, and `/api/instructor/analytics/:slug`), for
  instructors only (`NOT_INSTRUCTOR`, 403), and only their own courses (`ANALYTICS_UNKNOWN_COURSE`, 404): the learners are
  those who enrolled in the period (not the instructor). Each course has its learners, how many completed it, their average
  progress and its active learners. One course adds each page's reach (learners with a progress row for it, which opening
  the page makes) and completions, the drop since the page before with the three biggest marked (`markDrops`), and each
  quiz's learners, tries, pass rate from each learner's best try, average first and best scores, and the three questions
  fewest got right on the first try (`hardestQuestions`, from each attempt's `answers.right`; the text from the course
  package's `q`, as plain text).
- **Admin dashboard** (`GET /api/admin/dashboard?period=&from=&to=`), for any staff role with two-step sign-in on
  (`requireStaff`; `NOT_STAFF`, 403): new users (not deleted), active learners (each counted once per day or month, and
  once over the period), enrolments, reviews written with the sum of their stars (not those moderators have hidden), and
  the 10 courses with the most enrolments, then the most revenue. Finance and super
  admins (`canVerifyInstructors`) also get paid orders, revenue (`totalMinor`, GST included), GST, Qademy's share and
  processed refunds, by the day paid, as on Admin › Transactions; for other staff these are null.
- **The pages:** the period form (`DashboardFilters`, with `action` and an optional course list), totals, a bar chart per
  measure (`DashboardChart`), a table view, and the course tables. The admin home links to the
  dashboard, and the account menu to the admin home (Admin), for every staff role; My courses and the account menu link
  to Analytics.
- **After logging in**, super admins land on the admin home and everyone else on My learning (`homePathFor` in
  `packages/shared/src/admin-users.ts`), unless `?next=` names a page. The password form, the two-step code page and
  Google, LinkedIn and GitHub all follow it.

## Notes and bookmarks

The **Notes** button in the course player's bar (`apps/web/src/components/learning/notes-panel.tsx`, FR-LRN-009) opens a
panel beside the page for learners enrolled in the course. The API is `apps/api/src/modules/learning/notes.service.ts`,
under `/api/learning/courses/:slug/notes`; the rules are in `packages/shared/src/notes.ts`.

- **What is kept:** a `Note` row per note or bookmark (`kind` NOTE or BOOKMARK), on a page of the course
  (`Note.lectureId`, found from the player's page id), at a time in its video in whole seconds (`timestampSeconds`), or
  none on a page without a video. A note has 1 to 2,000 characters of plain text; a bookmark an optional label of up to
  120. A learner keeps up to 1,000 in a course (409 NOTES_FULL). Only their author sees them: anyone else gets 404
  NOTE_NOT_FOUND, a learner not enrolled 403 NOTES_NOT_ENROLLED, a guest 401. Changing a note changes its text only.
- **The time:** the video script (`player-video.ts`) posts `qademy:video` to the `/learn` page (same origin only) about once
  a second while a video plays and at once when it pauses or jumps, for Qademy's player, YouTube and Vimeo alike. A note
  takes the time from when the learner starts writing it, and the video pauses (`qademy:pause`); a bookmark takes the
  time now. Pressing a note's time posts `qademy:seek`: the video jumps there, or the player opens the note's page and
  starts its video there.
- **The list** is for the page shown or the whole course, page by page in the course's order, then by time. **Download**
  saves it as Markdown (`notesMarkdown`). Notes are in the learner's data download and are erased with the account; a
  page removed from the course takes its notes with it.

## Transcripts

A page whose video has captions has a **Transcript** button in the course player's bar
(`apps/web/src/components/learning/transcript-panel.tsx`, FR-LRN-010), for anyone who can open the page. There is no API:
when the video script (`player-video.ts`) sets up a video file, it posts `qademy:captions` to the `/learn` page with the
page's WebVTT files (none when it has no captions), and the panel fetches the file itself, with the same CORS the
player's `<track>` already needs. It opens in the language chosen in the player. The page sends `qademy:hello` once it listens and whenever the frame loads, and the
player answers again, so a player that loaded first is not missed.

- **Reading the file:** `parseVtt` in `packages/shared/src/transcript.ts` keeps each cue's start, end and plain text
  (tags and entities taken out), skips notes, styles and regions, keeps a line repeated by the next cue once, and reads
  at most 2 MB and 10,000 lines. A file that is not WebVTT shows a message instead.
- **Following and searching:** the line being spoken is marked (`activeLine`, from the times `qademy:video` sends about
  every 0.4 seconds) and kept in view while "Follow the video" is on. The search shows the lines with every word typed,
  ignoring case and accents (`searchTranscript`), with the words marked. Vowel signs of Indian scripts count: “की” is not “का”. A line posts `qademy:seek` to play from it.
- **Limits:** only hosted video files and streams with captions have a transcript; YouTube and Vimeo show their own.
  Captions made automatically (FR-INS-008) count once their instructor has published them.

## Subtitles

Lesson videos can have subtitles in several languages (FR-ADV-008, the part of it that is built). The rules are in
`packages/shared/src/subtitles.ts` and `video.ts`; the builder's field is
`apps/web/src/components/builder/subtitles-field.tsx`, on reading pages whose video plays in Qademy's player.

- **Uploading:** `POST /api/studio/drafts/:id/subtitles` (multipart, field `file`) takes a WebVTT or SubRip file of up to
  2 MB from whoever may change the draft, and not during a review. `readSubtitles` turns SubRip into WebVTT; a file it
  can't read is refused with the reason (`SUBTITLES_UNREADABLE`). UTF-8 and UTF-16 are read, other encodings refused.
  `languageOfFile` finds the language in names such as `loops.hi.srt` or `Loops Hindi.vtt`.
- **Where they are:** `UPLOADS_DIR/subtitles/<24 hex>.vtt`, so back that folder up with the other uploads. A page keeps
  `/media/subtitles/<name>.vtt` in `captions`, beside addresses on other sites. Replaced and removed files stay, because
  the published course, an older version or an undo may still use them.
- **Who can read them:** the kept address opens nothing. The page's `<track>` loads `subtitles/<name>.vtt` from the
  player's own address (`/learn-player/<slug>/…` or `/course-preview/<draft>/…`), and the API checks each time that the
  person may open a page they are on: enrolled learners, anyone on a free preview page, and the draft's instructor and
  reviewers. Submitting a course checks that the files are there.
- **Choosing:** the language is kept in the browser only when the learner chooses it, so a video without it doesn't make
  them choose again. `ta` serves `ta-IN` and the other way round (`inLanguage`).
- **Finding courses:** publishing counts a course's videos, and those with subtitles in each language, into `Course.stats`
  (`subtitleCounts` in `packages/db/src/course-sync.ts`). The course page lists them, and the catalog filters with
  `?subtitles=hi`. A course published before this shows them once it is published again. No migration is needed.
- **Promo videos** can have subtitles too, under the promo video in Course details: `promoCaptions` on the draft and the course,
  in the form a page keeps them. They go through the review and show in a comparison of versions. Anyone can read those of a
  published course at `GET /api/catalog/courses/:slug/promo-subtitles/:file`, which serves only the files the promo video lists.
  Migration `20270118090000_promo_subtitles`.
- YouTube and Vimeo videos show their own subtitles.

## Automatic captions

The worker writes captions for uploaded videos with Whisper on Qademy's own server (FR-INS-008,
`apps/worker/src/jobs/video-captions.ts`), so no video leaves it. `WHISPER_MODEL` turns it on. Instructors correct the lines
and times in the course builder, and learners see them only once published. The rules are in `packages/shared/src/captions.ts`.

## Languages of the site

The pages of visitors, learners and instructors are in English and Hindi (FR-ADV-008), chosen in the footer. Admin,
the legal terms and emails are in English. Hindi is the only translation: every other language is put off with no date (decided
27 December 2026).

- **A text** is written in English in the page, through `getT()` on the server (`apps/web/src/lib/i18n.ts`) or `useT()` in a
  client component (`components/language.tsx`). The English is the key of its Hindi in `apps/web/src/messages/hi.ts`.
  UT-LNG-01 fails when one is missing. Someone who reads Hindi well should review the texts before launch.
- **A course's** title, subtitle and description are translated by its instructor in the course builder
  (`packages/shared/src/course-translation.ts`).

## AI study help

The tutor (FR-ADV-001), lecture summaries (FR-ADV-002), practice questions and flashcards (FR-ADV-003) use the Claude API
through `packages/ai`, with `ANTHROPIC_API_KEY`. `AI_STAND_IN` answers on the computer instead, for tests and development. They
have not been tried with the real API yet.

- **The tutor** (`apps/api/src/modules/study/tutor.service.ts`) answers from the course's own text and subtitles, names the
  lecture and time it used, and says when the course doesn't cover the question. `AI_DAILY_QUESTIONS` limits each learner.
- **Summaries, questions and flashcards** are written by the worker (`jobs/study-aids.ts`). Learners see questions and
  flashcards only after the instructor approves them; a summary shows unless the instructor hides or changes it.

## Live classes

Instructors plan classes for a course and webinars for everyone (FR-ADV-004, `apps/api/src/modules/live`), in Zoom (`ZOOM_*`) or
at a link of their own. Learners join from the course and My learning and get reminders. The worker adds a Zoom recording to
the course (`jobs/live-recording.ts`). Tried only against a stand-in: a real Zoom account must confirm how its messages are signed.

## Proctored exams

An instructor can make a quiz with a time limit a proctored exam (FR-ADV-005, `apps/api/src/modules/exams`,
`packages/shared/src/exams.ts`). It is taken in full screen at `/learn/<course>/exam/<page>`, the only address where the camera
is allowed. Every 30 seconds a photo is taken, and leaving is noted and limited, not prevented: a web page can't lock a
computer. A pass counts once the instructor has accepted it. Photos go 30 days after the review, 90 days at most.

## Skill tests and career tracks

`/skill-tests` are free and need no account (FR-ADV-006): the server marks them, and the result recommends up to 3 courses.
`/career-tracks` bring together learning paths, projects and interview questions for a job (FR-ADV-007). Staff write both in
Admin. The API is `apps/api/src/modules/careers`; the rules are in `packages/shared/src/careers.ts`.

## Hands-on labs

A "Hands-on lab" page gives learners a small web app to write browser tests for, as with Playwright (FR-ADV-009). It completes
when their tests pass on the app and find every bug planted in copies of it. The code runs in `apps/web/public/lab/runner.html`,
which has an origin of its own and no network (`LAB_POLICY` in `next.config.mjs`): never loosen it. The run is on the
learner's computer, so a pass is no proof against cheating. Projects: `packages/shared/src/lab-projects.ts`.

## Mobile app

React Native with Expo, in `../mobile` (NFR-014, FR-LRN-012, FR-NOT-006); `../mobile/README.md` says how to run it. Its API is
`apps/api/src/modules/app`, the worker makes the downloads (`jobs/video-offline.ts`) and sends push notifications (`jobs/push.ts`).
Not tried on a real phone yet.

## Lecture Q&A

The **Q&A** button in the course player's bar (`apps/web/src/components/learning/qa-panel.tsx`, FR-COM-001) opens a panel
beside the page. The API is `apps/api/src/modules/community/qa.service.ts`, under `/api/learning/courses/:slug/questions`
(and `/answers/:id`); the text rules are in `packages/shared/src/qa.ts`.

- **Who:** learners enrolled in the course ask, answer and upvote; its instructor answers (marked Instructor) and upvotes
  but doesn't ask; admins and content moderators only read. Anyone else gets 403 NOT_ENROLLED, and a guest 401.
- **Questions** belong to a page (`Question.lectureId`, found from the player's page id): a title of 5 to 150 characters on
  one line and optional details of up to 5,000. **Answers** have up to 5,000 characters. Both are plain text, shown with
  `white-space: pre-wrap`, never as HTML. The list is per page or for the course, most upvoted or newest first, 20 at a
  time, searched with `?q=` in titles and details.
- **Upvotes:** one `QaVote` row per person and question or answer (a check constraint allows exactly one of the two);
  `Question.upvotes` and `Answer.upvotes` are kept equal to the rows in the same transaction. Not on your own post.
- **Changing and deleting:** only the author. A question someone else has answered can't be deleted (409
  QUESTION_HAS_ANSWERS); deleting a question takes its answers and votes with it. Posts a moderator hid (`hiddenAt`, see
  Reporting and moderation) are left out everywhere.
- **Notifications:** each new answer by someone else is sent to the asker as `qa.answer`, topic `qa-replies` ("Answers to
  your questions", FR-NOT-007), linking to `/learn/<course>?page=<page>&question=<id>`, which opens the panel on it.
- **Deleting an account** removes the person's answers and upvotes (taking the votes off the counts); their questions stay
  as "Deleted user", because others' answers belong to them.
- **Accepted answers (FR-INS-013):** the course's instructor marks one answer to a question as accepted
  (`PUT /api/learning/courses/:slug/answers/:id/accept`, and `DELETE` to take the mark back; anyone else gets 403
  NOT_INSTRUCTOR). Accepting another answer moves the mark, so a question has at most one (`Answer.isAccepted`). The
  accepted answer is listed first, marked Accepted answer, and the question shows "✓ Accepted answer" in the list
  (`hasAccepted`). Its author is told (`qa.accepted`, topic `qa-replies`), once and never for the instructor's own answer.
  The data download says which answers were accepted.
- **Instructor › Q&A (FR-INS-013):** `/instructor/questions` (`apps/web/src/app/(site)/instructor/questions/`) lists the
  questions on all the instructor's courses from `GET /api/studio/questions?filter=open|answered|all&course=&cursor=`
  (`QaService.inbox`). A question waits for the instructor (`open`, oldest first) until they answer it or accept an
  answer; `answered` and `all` are newest first, 20 at a time, with the count in each. `/instructor/questions/:id` shows
  one (`GET /api/studio/questions/:id`, 404 for others' courses) in the player's own question view (`QuestionView`), where
  the instructor answers and accepts through the routes above. Each new question tells the instructor (`qa.question`,
  topic `qa-questions`, "Questions on your courses", for instructors), linking there.

## Reporting and moderation

People report reviews, instructors' replies to them, questions, answers, study groups and the messages in them (FR-COM-006), and content moderators and super admins act on the reports
(FR-ADM-005). The rules are in `packages/shared/src/moderation.ts` (`checkReport`, `checkModeration`); the API in
`apps/api/src/modules/community/moderation.service.ts` and `moderation.controller.ts`; the Report button in
`apps/web/src/components/community/report-button.tsx`; the admin page in
`apps/web/src/components/admin/moderation-board.tsx`. The migration `20261222150000_moderation` adds `hiddenReason` to
`Review`, `Question` and `Answer`, and `details`, `resolvedAt` and `resolvedById` to `Report`, with one report per
person and post.

- **Reporting:** `POST /api/catalog/courses/:slug/reviews/:id/report`, `POST /api/learning/courses/:slug/questions/:id/report`
  and `…/answers/:id/report`, and `…/reviews/:id/reply/report` for an instructor's reply, with `{ reason, details? }`. The reasons are `spam`, `abuse`, `inappropriate`, `off-topic`
  and `other` (which needs at least 10 characters of details); details are up to 500. Anyone signed in may report a
  visible review; questions and answers only those who take part in the course's Q&A (enrolled learners and the
  instructor). Never their own (`REPORT_OWN_POST`), once per post (`ALREADY_REPORTED`). Nothing is hidden by reports.
- **Admin › Reported content** (`/admin/moderation`, content moderators and super admins): `GET /api/admin/moderation`
  lists the visible posts with open reports, most reported first, with the reports by reason and their details (never
  who sent them), and the hidden posts. An answer to a hidden question waits out of the list; reports on posts their
  authors deleted are closed (`DISMISSED`).
- **Acting:** `POST /api/admin/moderation/:type/:id { action, reason?, note? }`, where `action` is `hide`, `restore`,
  `remove` or `dismiss`. Hiding sets `hiddenAt` and `hiddenReason` and closes the open reports as `ACTIONED`; a hidden
  review leaves the course's rating. Restoring clears them. Removing deletes the post (a question with its answers) and
  closes its reports; the audit log's `before` keeps its text. Dismissing closes the open reports as `DISMISSED`.
  Hiding and removing need a reason, and take an optional note of up to 500 characters.
- **The author** is told of a hide, removal or restore, always (it isn't an optional topic): a notification
  `content.hide`, `content.remove` or `content.restore` and the `content-moderated` email, with the reason and the note.
  The author of a hidden review still sees it on the course page (`mine.hidden`), with the reason.
- **Audit log:** `content.hide`, `content.restore`, `content.remove` and `reports.dismiss`, on the `Review`, `Question`
  or `Answer`, or `ReviewReply` for an instructor's reply.

## Replies to reviews

The instructor of a course replies publicly to its reviews (FR-INS-014), one reply per review, kept on the `Review`
itself. The rules are in `packages/shared/src/reviews.ts` (`checkReply`, `REVIEW_LIMITS.reply`); the API in
`apps/api/src/modules/community/community.service.ts` (`reply`, `removeReply`, `forInstructor`) and
`community.controller.ts`; the reply under a review in `apps/web/src/components/community/review-reply.tsx`, used by the
course page (`course-reviews.tsx`) and Instructor › Reviews (`/instructor/reviews`,
`apps/web/src/components/instructor/reviews-list.tsx`). The migration `20261223090000_review_replies` adds
`replyAuthorId`, `repliedAt`, `replyEditedAt`, `replyHiddenAt` and `replyHiddenReason` to `Review` (the text was
already in `instructorReply`).

- **Replying:** `PUT /api/catalog/courses/:slug/reviews/:id/reply { body }` writes or changes the reply, and `DELETE`
  the same path deletes it (`NO_REPLY` if there is none). Only the course's own instructor (`NOT_YOUR_COURSE`, 403), to a
  visible review (`NO_REVIEW`). The reply is plain text of 1 to 2,000 characters, cleaned like a review
  (`REPLY_INVALID`). A change sets `replyEditedAt`; a reply a moderator hid can't be changed (`REPLY_HIDDEN`, 409), only
  deleted. `GET …/reviews` gives each review its `reply` (the text, the author's name, `createdAt`, `editedAt`) and
  `canReply` for the course's instructor.
- **Telling the reviewer:** a new reply sends `review.reply` on the topic `review-replies` ("Replies to your reviews",
  for everyone, on by default for email and Qademy, FR-NOT-007), titled `<instructor> replied to your review of
  “<course>”` and linking to `/courses/<slug>#review-<id>`. Changes don't notify again.
- **Instructor › Reviews:** `GET /api/studio/reviews?course=&cursor=` (instructors) lists the visible reviews of their
  published courses, those without a reply first, then newest, 20 at a time, with `unreplied` and each course's counts.
- **Moderation:** a reply is reported as the `reply` kind (`REPORT_TARGET_LABEL.reply`, "Instructor’s reply") under the
  review's id, and listed in Admin › Reported content with the review it answers. Hiding sets `replyHiddenAt` and
  `replyHiddenReason`: others don't see it, the instructor sees it with `hidden.reason`. Removing clears the reply; a new
  reply clears the closed reports of the old one, so it can be reported again. The instructor is told, as for any post.
- **Your data:** the data download lists the replies a person wrote, under `community.repliesToReviews`.

## Course announcements

Instructors send announcements to the learners of a course (FR-INS-015), who get them and read them on the course page
(FR-COM-003). The rules are in `packages/shared/src/announcements.ts` (`checkAnnouncement`, `nextAnnouncementAt`,
`ANNOUNCEMENT_LIMITS`); the API in `apps/api/src/modules/community/announcements.service.ts` and
`announcements.controller.ts`; the instructor page in `apps/web/src/components/instructor/announcements-manager.tsx`
(`/instructor/announcements`); the course page section in `apps/web/src/components/catalog/course-announcements.tsx`. The
migration `20261222180000_announcements` adds `authorId`, `recipients` and `deletedAt` to `Announcement`, with an index
on the course and date.

- **Sending:** `GET /api/studio/announcements` lists the instructor's published and unpublished courses with their
  learners; `GET /api/studio/announcements/:slug` a course's announcements and `nextAllowedAt`; `POST
  /api/studio/announcements/:slug { title, body }` sends one to every learner enrolled at that moment, and `DELETE
  /api/studio/announcements/:slug/:id` takes one off the course (it sets `deletedAt`). Only the course's own instructor
  (`COURSE_NOT_FOUND` for others). The title is one line of 5 to 120 characters, the message plain text of 10 to 5,000
  (`ANNOUNCEMENT_INVALID`, with `fields`). Announcements are never edited. The page lists those sent, cut to 4 lines;
  "Read all" shows the rest of a longer one.
- **The limit:** 3 per course in any 7 days, deleted ones counted, checked under a Postgres advisory lock on the course
  so two sent at once can't both pass. Past it, `TOO_MANY_ANNOUNCEMENTS` (403) with `nextAllowedAt`: 7 days after the
  oldest of the last three.
- **Delivery:** `course.announcement` notifications to each learner, topic `course-announcements` ("Announcements from
  your courses", for everyone, on by default for email and Qademy, FR-NOT-007), so the email carries the one-click
  unsubscribe. The notice is titled `<course>: <title>` and links to `/courses/<slug>#announcements`.
- **Reading:** `GET /api/learning/courses/:slug/announcements?cursor=`, newest first, 10 at a time, for learners enrolled
  in the course, its instructor and course reviewers (`NOT_ENROLLED` for others). The course page shows the section to
  enrolled learners. Learners who enrol later see the earlier announcements too.

## Course recommendations

"Recommended for you" (FR-DSC-008) on the home page and under the courses on My learning, for signed-in people. The rules
are in `packages/shared/src/recommendations.ts` (`pickRecommendations`, `RECOMMENDATION_LIMITS`, `recommendationText`);
`GET /api/catalog/recommendations` (`recommendations.service.ts` in the `catalog` module) reads what they need, and the row
is `apps/web/src/components/home/recommended-courses.tsx`.

- **How:** plain rules, worked out on each request. Nothing is stored, no outside service or AI is used, and there is no
  migration. Every reason a course has adds to its score, and its card shows the strongest: the next course after ones
  taken (all its `prerequisites` in `Course.stats`), an interest from Account › Profile (a category's name, or whole words
  in the title or subtitle), what learners of the same course also take, the same subcategory as a course they take or
  saved, or the same top-level category. A course not opened for 180 days counts half. Courses below the level completed in
  a subcategory, more than a level above it, or whose earlier courses aren't taken, go down; learners and ratings only settle close calls.
- **How many:** at most 10, with no more than 4 from one subcategory while others have any.
- **Left out:** courses the person takes (archived too), teaches, or has in the wishlist or cart, and those not in their
  course languages.
- **Privacy:** "Learners of X also take this" needs at least 3 other learners of both, so it never tells of one person.
- **Nothing to go on:** no row. An empty My learning then asks for interests.

## In-app notifications

The bell in the site header and the Notifications page (FR-NOT-003) show the notifications kept on Qademy, which
`NotificationsService.notify()` writes for each optional topic its person left on for Qademy (and a few are always sent,
such as moderation notices and payouts). The rules are in `packages/shared/src/inbox.ts` (`INBOX_LIMITS`,
`safeNotificationLink`, `unreadBadge`); the API in `apps/api/src/modules/users/inbox.service.ts` and
`inbox.controller.ts`; the bell in `NotificationsMenu` (`apps/web/src/components/header-menus.tsx`); the page in
`apps/web/src/app/(site)/notifications` and `apps/web/src/components/account/notifications-list.tsx`.

- **Routes**, for the signed-in person's own notifications only: `GET /api/notifications?cursor=&unread=1` (newest
  first, 20 at a time, with `unread`), `GET /api/notifications/unread-count`, `POST /api/notifications/:id/read` (returns
  the count and the link), `POST /api/notifications/read-all`, `DELETE /api/notifications/:id` and `DELETE /api/notifications` (all
  of them, read and unread, with the number `deleted`; the page's Delete all asks first). Another person's is
  `NOTIFICATION_NOT_FOUND` (404).
- **Read:** a notification is read when its person opens it, or with Mark all as read. Listing them reads nothing.
- **The count:** the header renders it, and the bell asks `unread-count` once a minute while the tab is visible and when
  the tab becomes visible again. The page tells the bell of each change with the `qademy:unread` window event. The
  badge shows up to 99, then 99+.
- **Links:** only paths on the site (`/…`, not `//…`) are given to the browser; any other stored link comes back as
  `null`.
- **Keeping them:** the worker's `housekeeping` queue runs daily at 3:30 am India time (a BullMQ job scheduler, so it runs
  once a day however many workers there are) and deletes read notifications, and clicks on affiliate links, over 90 days old
  (`apps/worker/src/jobs/housekeeping.ts`). Unread ones stay. The migration `20261222210000_notification_list` adds an
  index on the person and date.

## Learning reminders

Emails to learners who stopped learning (FR-NOT-004). The rules are in `packages/shared/src/learning-reminders.ts`
(`LEARNING_REMINDER_RULES`, `learningReminderDue`, `pickReminderCourse`, `learningReminderText`); the run in
`apps/api/src/modules/reminders/learning-reminders.service.ts`.

- **Who:** a verified, active account with an unfinished, unarchived enrolment in a published course. Their last
  learning day is the latest of their `LearnerActivity` days, the day they last enrolled, and their last page progress
  (`LectureProgress.updatedAt`, which covers learning from before `LearnerActivity` was kept), in India time.
- **What:** after 7 days away, "Pick up where you left off in …", about the course learned in most recently (then the
  one furthest along), with the progress and a Continue learning button to the player, which opens at the page they were
  on; after 30 days, "Your course is waiting: …", the last one. Then nothing until they learn again, which starts a new
  spell. Nobody away over 90 days is emailed, so turning reminders on doesn't email long-gone accounts.
- **Choice:** the "Learning reminders" topic, email only and on by default, in Account › Notifications. The email
  carries the one-click unsubscribe link and headers, like every optional email (`NotificationsService.notify()`).
  Someone who has it off is skipped and nothing is recorded, so turning it back on works at once.
- **Once only:** each email is a `LearningReminder` row (unique on person, kind and the spell's last learning day),
  written before the email is queued, so runs that overlap or repeat send nothing twice. Erasing an account deletes its
  rows; the data download lists them.
- **When:** with `LEARNING_REMINDERS_AUTO_RUN=on` (the default in production, off elsewhere) the API checks every 30
  minutes and runs once a day from 10 am India time. Super admins and support admins can start today's run with
  `POST /api/admin/learning-reminders/runs`, which replies with how many learners were away and what was sent, and is
  audit-logged (`learning-reminders.run`). The same run then sends the reminders of weekly goals (below).

## Newsletters

Emails with offers and news to chosen people, at Admin › Newsletters (`/admin/newsletters`, FR-NOT-005), for super admins
and support admins. The rules are in `packages/shared/src/newsletters.ts`; the API is the `newsletters` module. Migration
`20270105090000_newsletters` adds `Newsletter` and `NewsletterDelivery`; run it before the new API and worker start.

- **Who gets one:** only people who turned on "Offers and news" (`marketingOptIn`), with a verified and active account.
  Of those, a group, and if wanted a subject (enrolled in it, or among their interests) and countries. They are found
  when it is sent, and each is checked again just before their email is queued.
- **Sending:** `POST /:id/send` lists the people in `NewsletterDelivery` in the transaction that sets `SENDING`, so of
  several clicks one is taken. `deliver()` then queues 100 at a time, marking each before queueing it: nobody gets it
  twice, but a crash at that moment can leave out the batch being queued. If the queue is down, those left wait. A
  timer goes on with them, or with a sending cut short by a restart, within a minute. The emails have a lower priority than all others in the queue.
- **The email:** plain text with `## ` headings and an optional button to a page on Qademy; nothing in it is HTML. It
  has the one-click unsubscribe link and headers, and the sender from `SELLER_LEGAL_NAME` and `SELLER_ADDRESS`. Set both
  before the first real one: many countries require the sender's postal address.
- **Afterwards:** only drafts can be changed or deleted. One sent or stopped stays on record. Every change is in the
  audit log. There is no scheduling, and opens and clicks aren't tracked.
- **API:** `GET` and `POST /api/admin/newsletters`, `PATCH` and `DELETE /:id`, `POST /audience` (how many people),
  `/:id/test`, `/:id/send` and `/:id/stop`.

## Weekly learning goals

A learner's goal to learn on 1 to 7 days a week (FR-DSH-004), in a card on My learning
(`apps/web/src/components/learning/weekly-goal.tsx`) shown once they have a course. The rules, messages and types are in
`packages/shared/src/learning-goals.ts`. Migration `20261229090000_learning_goals` adds the `LearningGoal` table (the goal,
when it was set and the last week reminded); run it before the new API starts.

- **What counts:** a day in `LearnerActivity`, in any course: a page opened or completed, a video played, a quiz tried or
  work handed in. Weeks run from Monday to Sunday and days are in India time; the card says so to people in other time
  zones. Minutes aren't recorded, so a goal can't be in hours.
- **API:** `GET`, `PUT { daysPerWeek }` and `DELETE /api/learning/goal`, each replying with the goal, today, the week's
  Monday and the days learned this week (`goals.controller.ts` in the `learning` module).
- **Reminder:** `goal-reminders.service.ts` in the `reminders` module, after the learning reminders in the same daily run
  (`goalReminders` in its reply). At most one a week, while the goal can still be reached with no more than one day to
  spare: a goal of 3 days with none learned is due from Thursday. None on a day they learned, in a week they got a
  learning reminder, without an unfinished course, or after 28 days without learning or setting the goal.
- **Choice:** the "Weekly goal reminders" topic (`learning-goals`), by email and on Qademy, both on by default.
- **Once only:** `remindedWeek` is set before the reminder is sent, so runs that overlap or repeat send nothing twice.
  Changing the goal keeps it. Erasing an account deletes the goal; the data download includes it.

## Streaks, badges and points

The Achievements page (`/achievements`, FR-COM-005), with a summary card on My learning. The points, badges, messages and
ranking are in `packages/shared/src/achievements.ts`; the API is the `achievements` module. Migration
`20270103090000_achievements` adds `LearnerBadge` and `User.leaderboardJoinedAt`; run it before the new API starts.

- **Streak:** days in a row in `LearnerActivity`, in India time. It lasts until a whole day is missed.
- **Points:** 10 a day learned, 5 a page or video completed (20 a day at most, as opening a text page completes it), 15 a
  quiz or assignment passed, 100 a course completed, 20 an answer the instructor accepted (not their own). They are counted
  on each request and never stored, so earlier learning counts, and they follow the records: a deleted course takes its
  points with it. An accepted answer counts on the day it was written.
- **Badges:** 12, stored once earned and never taken back. `AchievementsService.award()` gives them on the first learning in
  a course each day, when a page is completed and when an answer is accepted; opening My learning or Achievements gives any
  missed. The keys are stored: never change or reuse one. The notification (`badge.earned`, topic `achievements`) is on
  Qademy only, one for all the badges earned at once.
- **Leaderboard:** off until someone joins. Points since Monday, the top 20 and the person's own place, ties sharing a
  place; first names and last initials, no ids. Those not on it see nobody, and suspended accounts are left out.
- **API:** `GET /api/learning/achievements`, `GET /api/learning/leaderboard` and `PUT /api/learning/leaderboard { joined }`.

## Study groups

People learning a course together (FR-COM-004), at `/courses/<course>/study-groups` and `/study-groups/<id>`. The rules are
in `packages/shared/src/study-groups.ts`; the API is the `study-groups` module; the screens are in
`apps/web/src/components/study-groups`. Migration `20270106090000_study_groups` adds `StudyGroup`, `StudyGroupMember` and
`StudyGroupMessage`; run it before the new API starts.

- **Who sees what:** learners enrolled in the course (while it is open to them) see each group's name, description, plan,
  size and organiser. Members, the course's instructor, admins and content moderators also see its people and messages.
  People are shown by first name and last initial. Admins and moderators only read, unless they take the course.
- **Joining:** at most 5, 10, 20 or 50 people in a group and 3 groups for a person in a course. The group's row is locked
  while someone joins, so the last place goes to one person.
- **Running it:** the organiser or the instructor edits, removes people and deletes. Someone removed keeps a row with
  `removedAt` and can't join again. When the organiser leaves or deletes their account, the longest-standing member takes
  over; the last one out deletes the group (`leave.ts`).
- **The plan:** a start and a finish day, or neither. `plannedPct` gives the share of the course due today, in India time.
- **Messages:** plain text up to 2,000 characters, 30 an hour for each person. An open page asks for new ones every 20
  seconds. Each member is told once (topic `study-groups`, by email and on Qademy) until they open the group; not while
  they are looking at it.
- **Moderation:** the `group` and `message` kinds in Admin › Reported content. A hidden group is there only for admins and
  moderators; removing one removes its messages.
- **API:** `GET` and `POST /api/learning/courses/:slug/study-groups`; `GET /api/study-groups` (one's own), and `GET`,
  `PATCH` and `DELETE /:id`, `POST /:id/join`, `/leave` and `/seen`, `DELETE /:id/members/:member`, `GET` and
  `POST /:id/messages`, `DELETE /:id/messages/:message`, and `POST /:id/report` and `/:id/messages/:message/report`.

## Learning paths

Courses grouped in order at Admin › Learning paths (`/admin/learning-paths`, FR-CRT-004), for super admins and content
moderators, and one combined certificate for completing them all. The rules are in `packages/shared/src/learning-paths.ts`;
the API is the `learning-paths` module, and `CertificatesService` issues the certificates. Migration
`20270104090000_learning_paths` adds `LearningPath`, `LearningPathCourse` and `PathCertificate`; run it before the new API
starts.

- **Paths:** 2 to 20 published courses to be published itself, at most 100 paths. The address (`/paths/<address>`) is
  chosen once and stays. Every change is in the audit log, before and after. While one of its courses is unpublished a path
  isn't listed, though its page still opens and says it can't be finished.
- **Certificate:** `issuePaths()` runs when a course is completed (with an email), and when My learning or a path is
  opened (without one, for paths published or changed since). A unique key on path and person keeps it to one. There is
  nothing to join, and courses completed earlier count.
- **What it keeps:** the title and the courses' titles as they were. Changing or deleting the path doesn't change it. It
  has the same page, PDF and LinkedIn links as a course's, says "Awarded on", and names no instructor.
- **Prices:** none for a path; its courses are bought or enrolled in one by one.
- **API:** `GET /api/learning-paths[?course=]`, `/mine` and `/:slug`; staff: `GET` and `POST /api/admin/learning-paths`,
  `PATCH` and `DELETE /:id`, and `GET /:slug/preview`.

## Assignments

An **Assignment** page in the course builder (FR-INS-007; `AssignmentEditor` in
`apps/web/src/components/builder/page-editor.tsx`) has the page text as its brief and `page.assignment`: points (1 to
1,000), a pass mark, what learners hand in (`accepts`: text, link, files; at least one), who grades it (`reviewer`:
`instructor` or `peers`, with `peerReviews` 1 to 5) and an optional grading guide in Markdown. The package page gets the
brief plus a "Hand in your work" box (`assignmentBox` in `course-folders.ts`) and an `assignment` object with the guide
as HTML; `syncCurriculum` keeps it as an `Assignment` row on the lecture (type ASSIGNMENT). The rules are in
`packages/shared/src/assignments.ts`; the API is `apps/api/src/modules/assignments/`.

- **Handing in** (FR-LRN-008), for enrolled learners, from the **Assignment** button in the player's bar
  (`assignment-panel.tsx`), under `/api/learning/courses/:slug/assignments/:pageId`: upload files first
  (`POST …/files`, multipart, 20 MB, the course-download types), then `PUT …/submission { text?, link?, fileIds? }`
  (text up to 20,000 characters, an http(s) link, up to 5 files). One `Submission` per learner and assignment; it can be
  changed while SUBMITTED and not yet peer-graded, or after it is RETURNED. Files are stored under
  `UPLOADS_DIR/submissions/` (`SubmissionFile`) and served at `/submission-files/<file>` (rewritten to the API) only to
  their author, the course's instructor, reviewers and, for peer grading, learners who handed in for the same assignment.
- **Completion:** an assignment page is not completed when opened (`recordProgress`; the player bridge doesn't tick it
  either). `LearningService.completePage` completes it when a grade passes (score × 100 ≥ pass mark × points), which
  updates course progress and can issue the certificate.
- **Grading** (FR-INS-016), for the course's instructor: Instructor › Assignments (`/instructor/submissions`,
  `GET /api/studio/submissions?filter=to-grade|returned|graded|all&course=`) and one piece of work at
  `/instructor/submissions/<id>`: `POST …/grade { score, feedback? }` (a whole number of points, feedback up to 5,000
  characters; a grade can be changed) or `POST …/return { feedback }` (sends it back for changes).
- **Peer grading:** `GET …/peer-review` gives the next piece of work (another learner's, still SUBMITTED, fewest grades
  first, without a name) to a learner who has handed in their own; `POST …/peer-review/:submissionId { score, feedback }`
  adds a `PeerGrade`. With `peerReviews` grades the work is GRADED with their rounded average (`gradedById` null). The
  instructor can grade it instead.
- **Notifications:** `assignment.submitted` to the instructor (topic `assignment-submissions`, instructor-graded work
  only); `assignment.graded` and `assignment.returned` to the learner (topic `assignment-results`), linking to
  `/learn/<course>?page=<page>&assignment=1`, which opens the panel.
- **Accounts:** the data download lists the work handed in and the grades given; deleting an account deletes them and
  the files.
- **True or false** (FR-LRN-007): a quiz question of type `true-false` always has the choices True and False and one
  right answer; the package gets it as a choice question.

## Quizzes

Quizzes and tests (FR-LRN-007) have multiple-choice (one or several right answers), true-or-false and fill-in-the-blank
questions, picked or typed, built in the course builder with a pass mark and a time limit of 1 to 240 minutes, or none.

**Marked on the server.** For an enrolled learner, `content.js` (`PlayerService.contentJs`, `markOnServer`) has each
question without its answers and explanation (`hideQuizAnswers` in `@qademy/shared`): only how many options to choose. The
API serves the package's `js/player.js` with two small changes (`apps/api/src/modules/learning/player-quiz.ts`): starting a
try calls `window.__qademyQuiz.start`, and submitting calls `window.__qademyQuiz.submit` instead of marking in the browser.
The bridge (`player-bridge.ts`) offers `__qademyQuiz` only to enrolled learners, and posts to:

- `POST /api/learning/player/<slug>/quiz/start` (`{ pageId }`): the try starts; its time limit is counted from now
  (`QuizStart`, one per learner and quiz).
- `POST /api/learning/player/<slug>/quiz/submit` (`{ pageId, answers }`, one list per question: the numbers of the options
  chosen, or the typed text): `LearningService.submitQuiz` marks the answers against the course package (`markQuiz`, the
  player's own rules), records the try (`QuizAttempt`, with the answers given) and completes the page at the pass mark. It
  returns the result, the best score and, for the answer review, every right answer and explanation (`quizKey`).

A timed try needs its start, used up by the answers, and no more than the time limit and 30 seconds' grace
(`QUIZ_LIMITS.graceSeconds`) since it; later answers are marked for the review but score 0 (`late`). Answers that don't
fit the quiz are refused (400 `INVALID_ANSWERS`), and a quiz changed since the page opened gives 409 `QUIZ_CHANGED`.
`POST …/progress` no longer takes a score (400 `QUIZ_MARKED_ON_SERVER`), and the best score the player shows is the
server's: one kept only in the browser is never sent. Guests on a free preview quiz, and instructors previewing a draft,
are marked in the browser as before, and nothing is recorded. Every player in the templates and packages takes the change
(test UT-QZM-02); one that didn't would be served as it is.

## Code checks

A lab can have up to 10 automatic checks (FR-LRN-011; `ChecksEditor` in the course builder, `page.checks` in the draft and the
package). Each has a name, the input for the program (one line for each input) and the output to expect; the output has to
match, or with `match: 'contains'` only contain it. Spaces at the ends of lines and empty lines around don't count. Of a
`hidden` check learners see only the name and whether it passed. The rules and limits are in
`packages/shared/src/code-checks.ts`.

The player's Check button (`qademy-checks.js`, from `apps/api/src/modules/learning/player-checks.ts`) runs what is in the
editor once for each check, in a worker inside a sealed frame (`player-sealed.ts`), stopped after 10 seconds: Python in
Pyodide, C and C++ in the package's interpreters, JavaScript in the worker, without a web page. A program that ends with an
error fails the check. The output goes to `POST /api/learning/player/<slug>/checks` (`{ pageId, runs: [{ output, error? }] }`,
one run per check), and `LearningService.submitChecks` compares it with the course package and completes the page when every
check passes. A lab changed since the page opened gives 409 `CHECKS_CHANGED`; marking it complete by hand gives 400
`CHECKS_NOT_PASSED`.

`content.js` leaves out what hidden checks expect for enrolled learners. Visitors on a free preview get only the checks that
aren't hidden, and instructors previewing a draft get all of them; both are compared in the browser and nothing is recorded.
Programs run on the learner's own computer, so someone set on it could send output their program never printed. Labs whose
code comes as several files can't have checks. To try a lab's checks, open the draft's preview, press Solution, then Check.

## Course builder and course review

Instructors build courses at `/instructor`. A draft is stored in the `CourseDraft` table, never in the course folders,
and is submitted for review as a whole course. Admins and content moderators review it at `/admin/review`: they try
it in the course player, go through the quality checklist, choose (or create) its category and subcategory, and approve
it or send it back with what to change.

Approving writes the course as a package to `COURSES_DIR/<category>/<subcategory>/<course>/`, with the player files
for its code language from `COURSE_TEMPLATES_DIR/<language>/`, and creates or updates its catalog rows from that package.
The player then serves it like any other course. Changing a published course starts a new draft; learners keep the
approved version until the change is approved. Drafts are previewed from `COURSE_PREVIEWS_DIR` (see `.env.example`).

**The quality checklist (FR-ADM-004).** The points and rules are in `packages/shared/src/review-checklist.ts`, used by the
review page, the builder ("What reviewers check") and the API. Approving needs every point that applies to the course to be
OK; sending back needs a note, or what to change on each point marked "Needs changes", and the instructor gets both as one
reason. The state is kept in `CourseDraft.reviewChecklist`: it is saved while the reviewer works
(`PUT /api/admin/review/drafts/:id/checklist`), and cleared when the course is submitted again, except for what was asked
for last time. Decisions carry the `submittedAt` the reviewer saw, so a newer version is never approved unseen. What a
computer can check (empty pages, quizzes without answers) stops the submission itself (`draftProblems`).

**Moving things in the outline (FR-INS-002).** The rules are in `packages/shared/src/outline.ts` (where an item may go, why
not, and what one arrow-key step does); `curriculum-tree.tsx` handles the dragging, with the browser's own drag and drop.
A move that would give a locked module or lesson another number is refused. Locks are kept by the builder only: the API
saves the outline it is sent.

**Course versions (FR-INS-009).** Each approved `CourseDraft` is kept as it was published, so a course's versions are its
approved drafts, numbered from the first approval (`apps/api/src/modules/courses/versions.service.ts`). Instructors open
them from My courses (`/instructor/versions/<course>`) and reviewers from Admin › Courses (`/admin/courses/<course>/versions`)
or from a submitted change on the review page. Any two can be compared, and so can a change not yet approved (the
instructor's own; for reviewers, one submitted for review): the course details and price, the outcomes and requirements,
and the modules, lessons and pages added, removed, renamed, moved or changed, with the changed lines of page text
(`compareVersions` in `packages/shared/src/course-versions.ts`, which matches items by the ids they keep from one version
to the next). Routes: `GET /api/studio/courses/:slug/versions` and `GET /api/studio/courses/:slug/versions/compare?from=&to=`
(left out: the newest and the one before it). Courses imported from a package have no versions until their first change
is approved in the builder.

### Editing, unpublishing and deleting courses

At `/admin/courses`, admins and content moderators can:

- **Edit** a course directly, without its instructor (FR-ADM-003). It opens in the course builder as a change of their
  own from the published version, which they publish themselves (`POST /api/admin/drafts/:id/publish`) with a note of
  what they changed. The course stays with its instructor, who gets the note; their next change starts from the new
  version. A course has one such edit at a time: another reviewer can take it over. A reviewer can't edit a course they
  teach this way, since it would skip review. The instructor's own change can be open meanwhile; once the edit is
  published, the instructor and the reviewer see that their change was started from an older version. Publishing an edit
  of an unpublished course puts it back in the catalog. A draft whose author isn't the course's instructor is such an
  edit (`isStaffEdit` in `apps/api/src/modules/auth/staff.ts`).
- **Unpublish** a course, with a reason (status `UNPUBLISHED`): it leaves the catalog, search, Explore and its course
  page, and nobody new can enrol in it or buy it. Learners already enrolled (free or paid) keep it: it stays in My
  learning, and the player and progress go on working for them. The course goes back to its instructor to check: in
  My courses under "Moderator waiting for my response", marked as unpublished, with the reason (and a notification).
  It is their open change if they have one (even one under review), or a new one from the published version. They
  check it, change what is needed and submit it; once a reviewer approves it, it is back in the catalog.
- **Publish again**: put it back in the catalog as it is, without waiting for the instructor. A sent-back change they
  haven't touched is removed; one they already changed stays as their change in progress, without the note.
- **Delete** an unpublished course that nobody ever enrolled in or bought (a test or a mistake). Its catalog rows,
  curriculum, drafts (the sent-back one too) and previews are removed; its folder is moved to `COURSE_ARCHIVE_DIR/deleted/<path>@<time>`. A
  course with learners or orders can only be unpublished, so their access and receipts stay intact.

Each action is written to the audit log and the course's instructor gets a notification.

### Categories

Admins and content moderators manage the catalog's categories at `/admin/categories` (FR-ADM-002): add categories and
subcategories (two levels), rename them, move a subcategory under another category, and put them in order with the
arrows. Each change is saved at once and written to the audit log. Each category collapses and expands (+ / −), and
"Expand all" and "Collapse all" do every one; all are open when the page loads
(`apps/web/src/components/admin/category-manager.tsx`).

- The order is the one learners see in the Explore menu and the catalog. In the menu, categories with published courses
  come first, in this order, and the built-in entries (`apps/web/src/content/navigation.ts`) after them.
- A category's slug is made from its first name and never changes: it is in catalog links (`/courses?category=…`) and in
  the folder names of its courses. A course keeps its folder when its subcategory is renamed or moved.
- Search knows a new name at the next search: the whole index is rebuilt when categories change.
- `npm run import:courses` creates the categories it needs, and leaves the name, place and order of existing ones alone.
- Categories can't be deleted. One without published courses isn't shown to learners.

### Editing the imported courses

The courses imported from lesson packages (Python, C, C++, JavaScript) belong to the Qademy team account until an
admin or content moderator hands one to an instructor at `/admin/courses`. (They can also edit it directly, as above.) That instructor then sees it in My courses
and can open it in the builder. Its pages come in as they are: their HTML (edited as HTML, with an HTML toolbar),
their ids (so learners' progress stays attached), and player settings the builder doesn't edit (hints, input, extra
files, quiz gaps, course-wide values), shown as "Kept from the original course". The change is reviewed as usual.

When it is approved, the course stays in its folder (unless the reviewer moves it to another subcategory), keeps its own
player files instead of the templates', and its HTML is sanitized to an allowlist of tags and attributes. The
hand-made package it replaces is moved to `COURSE_ARCHIVE_DIR` (default: `archive/` next to `COURSES_DIR`). From then on
`npm run import:courses` leaves that course alone: it is looked after in the course builder.

Test accounts (local only, from `npm run seed -w @qademy/db`): `instructor@qademy.test` and `moderator@qademy.test`;
the passwords are in `packages/db/src/test-fixtures.ts`.

## User management

Admin › Users (`/admin/users`, FR-ADM-001) is for super admins and support admins (`canManageUsers` in
`@qademy/shared`); content moderators and finance admins don't see it. Search by name, email or account id, filter by
status (active, suspended, deleted) and role, and open an account to see its details, learning, purchases, courses
taught and history.

- **Suspend** (with a reason): signs the person out everywhere and refuses log-ins with "This account is suspended…",
  shown only after the right password. Social sign-in and password reset are refused too. Nothing else changes.
- **Reactivate**: they can log in again.
- **Delete** (with a reason, and typing DELETE): the same erasure as deleting your own account
  (`apps/api/src/modules/users/erase-account.ts`), plus their unpublished drafts. Refused while they teach a course:
  give it to another instructor in Courses and instructors first.

- **Edit details and roles**: name, email (a new address is unverified unless you tick verified; both addresses are
  told) and the instructor role. Admin roles (super admin, content moderator, finance, support) are given and taken
  away by super admins only, and apply to the person's open sessions at once.
- **Bulk actions**: tick accounts in the list (up to 100) to suspend, reactivate or delete them together. Each goes
  through the same checks as on its own page; the result lists any that were skipped, and why.

The person is emailed each time with the reason (`account-suspended`, `account-reactivated`, `account-closed`,
`account-updated`), and each action goes into the audit log, shown as the account's history.

### Audit log

Admin › Audit log (`/admin/audit`, FR-ADM-012) is for super admins (`canViewAudit`). It lists every admin action on
courses and accounts, newest first, 50 a page. Filter by action (or all course or all account actions), who did it,
the id of what it was done to, and a date range (India time). Each entry opens to show the reason and the values
before and after. **Download CSV** gives the filtered entries (up to 5000) through `/admin/audit/export`; cells that
start like a spreadsheet formula get a leading apostrophe. Code: `apps/api/src/modules/admin/audit.service.ts`; labels
for each action are `AUDIT_ACTION_LABELS` in `@qademy/shared`, so add one there when the API logs a new action. Nobody acts on their own account here, and only a super
admin acts on staff accounts. Local test accounts: `superadmin@qademy.test` and `support@qademy.test` (passwords in
`packages/db/src/test-fixtures.ts`; run `npm run seed -w @qademy/db` to create them).

## Becoming an instructor

Teach on Qademy (`/instructor`) offers **Apply to teach** (`/instructor/apply`, FR-INS-001) to any learner whose email
address is verified. They accept the Instructor Terms (`/instructor/terms`; the text and `INSTRUCTOR_TERMS_VERSION` are
in `packages/shared/src/instructor.ts`) and give payout details, then become an instructor at once. Every course is
still reviewed before it is published, and identity and tax details are checked before the first payout (FR-ADM-009): instructors give them at
**Identity and tax details** (`/instructor/verification`), and finance and super admins decide at **Admin › Verifications**
(`/admin/verifications`).

- **Payout details**: an Indian bank account (name, account number typed twice, IFSC) or a UPI ID. They go to the
  payout provider (`apps/api/src/modules/instructors/payout-provider.ts`): RazorpayX with `PAYOUTS_PROVIDER=razorpayx`
  and the Razorpay keys, or a local sandbox in development. Qademy keeps only the provider's token
  (`InstructorProfile.payoutAccountRef`) and a masked label such as "Bank account ••••6543 (HDFC0001234)".
- **Changing them**: instructors open **Payout details** (`/instructor/payout`) from My courses. Someone an admin made
  an instructor is asked to accept the terms and add payout details there.
- **New terms**: changing the terms means a new `INSTRUCTOR_TERMS_VERSION`; instructors are asked to accept it the next
  time they change their payout details (and see a prompt on My courses). Keep the version in `packages/db/src/seed.ts`
  the same (a unit test checks it).
- **Records**: the `instructor-welcome` and `payout-details-changed` emails; audit entries `instructor.apply` and
  `instructor.payout` (the masked label only); support sees the terms version and payout label in Admin › Users; the
  data download includes them masked.

API: `GET /api/instructor/status`, `POST /api/instructor/apply`, `PUT /api/instructor/payout`.

## Lesson videos

A reading page can show a video above its text (FR-LRN-001). The instructor gives its address in the course builder:

- **YouTube or Vimeo link:** shown in that site's own embedded player.
- **Hosted video:** an `https` address of an HLS stream (`.m3u8`, ideally with several qualities) or an `.mp4` or `.webm`
  file, with optional captions as WebVTT files (`.vtt`), one per language, up to 20: uploaded to
  Qademy (see Subtitles) or at another address. Outside production,
  `http://localhost` and `http://127.0.0.1` addresses work too, for trying videos from a local server.

Hosted videos play in Qademy's own player: `apps/api/src/modules/learning/player-video.ts`, served into every course
player (and the builder's preview) as `qademy-video.js`, next to `qademy-hls.js` (hls.js, Apache-2.0). It gives play and
pause, seeking, speed 0.5x to 2x, quality (Auto or a fixed height, for HLS), captions, volume and full screen, all from
the keyboard too (Space or K, arrows, J and L, 0 to 9, M, F, C, < and >). The speed and the captions language
are remembered in the browser. The page markup comes from `videoFileHtml` in `@qademy/shared`
(`video.ts` has the address and captions rules).

Streams and captions on another site must send CORS headers (`Access-Control-Allow-Origin`); a plain `.mp4` or `.webm`
without captions does not need them. Addresses of videos on another site are not signed (finding F-20).

**The place in each video (FR-LRN-002).** For an enrolled learner it is kept on the server (`LectureProgress.positionSeconds`),
so a video carries on where they stopped on any device. The player sends it to `POST /api/learning/player/<slug>/position`
(`{ pageId, seconds, watched }`) every 10 seconds of playing, on pause and on leaving; a place that can't be sent waits in the
browser and goes when the connection is back or at the next visit, unless another device has opened the page since. A video
watched to the end starts again. YouTube and Vimeo videos are followed through the messages their embedded players post.
Guests, and instructors previewing a draft, have their places kept in the browser only.

**How long a page takes (FR-LRN-004).** `minutesFor` in `packages/db/src/course-sync.ts` estimates it when a course is
published or imported: reading at 180 words a minute, the length of an uploaded video, and time for code, labs and quizzes.
The course page and the contents list of the player show the same time (`Lecture.durationSeconds`). The length of a video on
another site is not known, so the player adds "+ video" to its page and to the totals over it.

**When a page is complete (FR-LRN-003).** Text pages and labs without checks complete when opened, labs with checks when they
all pass (see Code checks), quiz pages at their pass mark (marked on the server: see Quizzes). A page
with a video completes once 90% of it has been watched (`LECTURE_COMPLETE_THRESHOLD`), or when the learner presses Mark as
complete under it (`POST …/progress` with `{ pageId, complete: true }`). The player notes the parts that really play, not
those skipped over, and sends them with the place (`watched: { video, duration, parts }`); the API joins them with the
parts kept before (`LectureProgress.watched`), so watching adds up over visits and devices and a repeat counts once. A video
replaced by the instructor starts from nothing. The API finds the pages with a video in the course package
(`hasLessonVideo` in `@qademy/shared`), so courses need no new import. Pages completed before this rule stay complete.

Instructors can also upload a video (FR-INS-003): the builder sends it in 8 MB pieces to `/api/studio/videos/:id/content`
(`apps/api/src/modules/media/videos.service.ts`), and the worker converts it with ffmpeg (`FFMPEG_PATH`, or `ffmpeg` on
the PATH) to HLS at 360p, 720p and 1080p, never above the source's height (`apps/worker/src/jobs/video-transcode.ts`).
Pages refer to the stream as `/media/videos/<id>/master.m3u8`; files are under `UPLOADS_DIR/videos/<id>/hls/`.

**Signed addresses (NFR-002).** That address only names an uploaded video; asked for, it is a 404. The video plays at
`/media/videos/<id>/<key>/master.m3u8`, where the key holds when it ends and a signature (`AUTH_SECRET`), made in
`apps/api/src/modules/media/video-address.ts`. It works until the end of the next hour, so one to two hours, and then gives 403
`VIDEO_ADDRESS_EXPIRED`. Whoever may watch gets one, checked each time:

- the course player, from `videos/<id>` next to it: for a page the learner may open (enrolled, or a free preview page);
- the builder's preview, and `GET /api/studio/drafts/:id/videos/:videoId/address`: for the draft's author and reviewers;
- `GET /api/catalog/courses/:slug/promo-video`: for anyone, for a published course's promo video.

Players ask again a minute before an address ends (`signedSource` in `player-video.ts`, `signedVideoSource` in
`apps/web/src/lib/signed-video.ts`), so a long lesson plays on. A copied address works for others until it ends.

**Thumbnail, promo video and course language (FR-INS-005).** All three are in the builder's Course details, and are
published with the course when it is approved. `POST /api/studio/drafts/:id/thumbnail` (multipart, field `image`) takes a
JPEG, PNG or WebP of up to 5 MB and at least 640 × 360 pixels, and keeps it as a 1280 × 720 WebP without its metadata at
`/media/courses/<draft id>-<random>.webp` (`UPLOADS_DIR/courses`). Replaced pictures are not deleted, because the
published course, an older version or Undo may still use them. A course without one shows the drawn picture
(`apps/web/src/components/catalog/course-image.tsx`). The promo video takes the same addresses as a page's video and
plays on the course page for anyone; nothing loads from YouTube or Vimeo until a visitor presses play and, unless they allow such videos, Show the video. Importing a course
again keeps its thumbnail and promo video. The migration is `20261216150000_course_media`.

**Free previews (FR-INS-004, FR-DSC-005).** Course details sets how many pages at the start are free (`previewPages`, or
all pages). The Free preview box on a page overrides that for the one page: its choice is kept in the draft's content
(`DraftPage.preview`, true or false) only when it differs, so it moves with the page. `freePageIds` in `@qademy/shared`
works out the free pages; approving a course stores them on its lectures (`Lecture.isFreePreview`). Guests start on the
first free page, and the text of the others is never sent to them.

The tests make their own videos without ffmpeg: Chrome records 360p, 720p and 1080p clips that become an HLS stream
(`tests/scripts/video-fixtures.mjs`), served from 127.0.0.1 while `tests/e2e/18-video-player.test.mjs` runs.

## Certificates

**Certificates (FR-CRT-001, FR-CRT-002).** When a learner first completes every page of a course, the API issues a
certificate (a `Certificate` row with a code such as `7K3M-9P2X-WT4R`) and queues the "certificate issued" email.
Courses completed before certificates existed get theirs, without an email, when the learner opens My learning. Anyone
can check a certificate at `/certificates/<code>`; its PDF is drawn on request (`/certificate-pdf/<code>`, served by
`GET /api/certificates/:code/pdf`), so no files are stored.

## Social sign-in

**Google, LinkedIn and GitHub (FR-ACC-002).** The buttons on Log in and Sign up go to `/auth/oauth/<provider>/start`
on the site (the web app passes `/auth/oauth/*` to the API), then to the provider, and back to
`/auth/oauth/<provider>/callback`. A provider account already linked signs in. A verified provider email that matches
an account links to it; an unverified email is never used. Someone new finishes on `/signup/social`: they confirm their
name and country and accept the Terms, and the account is created with no password (password reset ignores such
accounts). Set each provider's `*_CLIENT_ID` and `*_CLIENT_SECRET` (see `.env.example`) and `AUTH_SECRET`, which
signs the sign-in cookies. Without keys, in development, each provider is a local test sign-in page instead.

## Your data and deleting your account

FR-ACC-008. Signed-in people open **Account** from the account menu (`/account`).

- **Download my data** (`/account/download-data`, served by `GET /api/account/export`) gives a JSON file with everything Qademy keeps about the person: account details, signed-in devices, courses, page progress, quiz scores, certificates (learning paths’ too), badges, notes, purchases, gifts, subscription, wishlist, notifications, newsletters sent to them, reviews, questions and answers, study groups and what they wrote in them, their affiliate code, clicks and commissions, and, for instructors, their courses and drafts. It never includes password hashes, tokens or 2FA secrets.
- **Delete my account** (`POST /api/account/delete`) asks for the password, or for the email address when the account signs in only with Google, LinkedIn or GitHub. It removes sessions, linked sign-ins, password history, learning (enrolments, certificates, progress, quiz scores, notes, badges), wishlist, notifications, reviews, answers, reports, the affiliate code with its clicks, and the instructor profile, then sends a confirmation email (`account-deleted`).
- The account record stays as an anonymous "Deleted user" with `deletedAt`, because orders must be kept for tax and the audit log records who did what. It can no longer sign in, and the email address can sign up again. Questions the person asked stay anonymised, because other people's answers belong to them.
- Staff accounts, and instructors with courses or drafts, are told to contact support instead: their courses have to be handed over or removed first.

## Profile

FR-ACC-005. The **Profile** section at the top of **Account** (`/account#profile`) edits the name, headline (up to 60 characters), bio (up to 1000, line breaks kept) and up to 10 interests, with the catalog's subjects suggested. The rules are in `@qademy/shared` (`profileErrors`), so the form and `PATCH /api/account/profile` check the same things; the API also tidies spaces and control characters.

- **Photo:** `POST /api/account/photo` (multipart, field `photo`) takes a JPEG, PNG or WebP of up to 5 MB. The API reads the file itself, not its name or type, so other files are refused. The photo is turned upright, cropped square around what matters, resized to 400 px and saved as WebP, which drops camera and location details. `DELETE /api/account/photo` removes it, and initials are shown again.
- Photos are files under `UPLOADS_DIR` (default `./uploads` where the API runs, which is git-ignored). Each upload gets a new random name, served at `/media/avatars/<file>` with a one-year cache; the old file is deleted when a photo is replaced or removed, or the account is deleted. In production, point `UPLOADS_DIR` at storage that is kept across deploys.
- The photo shows in the header and the account menu, and an instructor's photo, headline and bio on their course pages.

## Invoices

FR-DSH-003 and FR-PAY-004. When an order is paid, its invoice is issued in the same transaction and stored on the order (`Order.invoice`, the `InvoiceSnapshot` type in `@qademy/shared`). It is never changed afterwards, so later changes to the seller settings don't alter old invoices.

- **Tax invoice or receipt:** with a valid `SELLER_GSTIN`, the order gets a GST tax invoice numbered `QA/<financial year>/<serial>` (for example `QA/26-27/00041`, from the `InvoiceCounter` table). Without it, the order gets a receipt with no GST lines, numbered with its receipt number.
- **GST:** prices include GST at `GST_RATE_PCT` (18%), so each price is split into the taxable value plus CGST and SGST (`gstFromInclusive`). Learners give no state at checkout, so the place of supply is the seller's state. A company's GSTIN gives its state (FR-PAY-012): when it isn't the seller's, the invoice has IGST instead (`igstMinor`; `gstTotal` adds up whichever there is). Finding F-16 lists what an accountant should confirm.
- **Seller details:** `SELLER_LEGAL_NAME`, `SELLER_ADDRESS` (lines separated by `|`), `SELLER_STATE_NAME`, `SELLER_GSTIN` and `INVOICE_SAC` (999293) go in `.env`.
- **Look:** the PDF () uses the brand colours: a mint header band with the Qademy mark, the title and a green PAID badge, a teal table header, the total in a tinted box, a faint qademy.tech watermark repeated in staggered diagonal rows across the page, and a thank-you footer.
- **Payment details:** each PDF has a Payment details section: status, when it was paid (India time), amount, method, payment ID, the gateway's order ID, and who processed it. These are read from the order when the PDF is drawn; they never change once it is paid. The PDF is dated when the invoice was issued, so the same invoice always gives the same file.
- **Where learners get it:** the PDF is attached to the receipt email, and **Purchases** has an Invoice (PDF) or Receipt (PDF) link for each paid order (`/purchases/<order id>/invoice`, served by `GET /api/payments/orders/:id/invoice`, buyer only). Orders paid before invoices existed get theirs on first download.
- **Deleted accounts:** deleting an account keeps its invoices for tax but replaces the buyer with "Deleted user".

## Error reports

Errors of the website, API, worker and mobile app are collected in [GlitchTip](https://glitchtip.com) on Qademy's own server (NFR-016). It emails the team once for each new problem.

**Starting it.** `npm run errors:up` makes `infra/glitchtip/.env` with random passwords (never in git), starts GlitchTip and its own PostgreSQL in Docker, and makes four projects, each with an email alert. It prints the four `ERROR_DSN_…` settings for `.env`; restart the API and worker after adding them. The web server needs `ERROR_DSN_WEBSITE` too: while developing, in `apps/web/.env.local`. Without the settings, errors are only logged. GlitchTip is at http://localhost:8100, and the emails arrive in Mailpit. `npm run errors:down` stops it and keeps its data.

**What is reported.**

| From | What |
|---|---|
| API | Requests that fail with a 500, everything logged with `logger.error`, and crashes. Not answers given on purpose (4xx, 502, 503) and not warnings |
| Worker | Jobs that failed at their last try, videos and captions that failed for another reason than the file itself, and crashes |
| Web server | Pages that fail while they are made |
| Browsers | Errors no page caught, and pages that show "Something went wrong" |
| Mobile app | Errors no screen caught, and screens that failed |

Browsers and the app send theirs to the API (`POST /api/client-errors`; on the site `/client-errors`), which cleans them and passes them on. So GlitchTip needn't be reachable from outside. One visit reports a problem once and five problems at most; one network can send 60 a minute.

**What is never in a report** (`packages/shared/src/error-reports.ts`): who it happened to, cookies, headers, form data, values of variables, and what follows the `?` in an address. Emails, phone and PAN numbers, passwords, tokens and ids in addresses are taken out of the text. A name inside an error's own message can't be recognised, so don't write names in error messages.

**On the live server.** In `infra/glitchtip/.env` set `ADMIN_EMAIL` before the first start, then `GLITCHTIP_DOMAIN` (its https address), `EMAIL_URL` and `FROM_EMAIL`. Put the web server's https in front of port 8100, open to the team only. Set `APP_RELEASE` to the git commit, so a report says which version failed. Reports are deleted after 90 days (`KEEP_DAYS`).

**Not there yet:** the website's code is shortened for browsers, so in production a browser's report names a shortened file and line. GlitchTip can't report that its own server is down: `npm run watch` on another computer does that (below).

## Status, logs and backups

- **Is it alive:** `GET /api/health` answers while the API runs, for a load balancer. `/health` on the site (`GET /api/health/full`) tries every part, and gives 503 when one that Qademy needs is down. With `Authorization: Bearer <HEALTH_TOKEN>` it says which.
- **Admin › System** (super admins) shows the parts, requests and answer times, background jobs, the worker and the last backup, and what needs attention. The limits are `HEALTH_LIMITS` in `packages/shared/src/system-health.ts`.
- **Downtime alerts:** run `npm run watch` on a computer other than the server, with `WATCH_SITE`, `HEALTH_TOKEN` and `ALERT_EMAIL` or `ALERT_WEBHOOK`. It writes at the second failed look, every 6 hours while it lasts, and when it is over. `npm run watch -- --report` gives each month's uptime, for the 99.9% of NFR-010.
- **Logs:** the API and worker send theirs to GlitchTip, without personal data. `LOG_FORMAT=json` also prints them as one line of JSON each. Every answer carries `X-Request-Id`, and so do its log lines and error reports.
- **Backups:** `npm run backup` every day, by the server's own scheduler. Set `BACKUP_COPY_TO` to a folder on another disk or an rclone remote for the second copy, which is compared with the first. Admin › System warns when the last one is too old.
