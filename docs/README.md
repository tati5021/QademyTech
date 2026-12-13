# Qademy documentation

- **Functional Requirements Document (FRD):** `../Qademy_Functional_Requirements_Document.docx`
  (editable online copy: https://claude.ai/artifact/A4W69G4YHtqQQfGqewVRjd)
- **Requirements and implementation history:** `Requirements.md` (every feature by commit with its requirement IDs, and the build status of all 127 requirements)

## Where requirements live in the code

| FRD area | API module (`apps/api/src/modules`) | Web route (`apps/web/src/app`) |
| --- | --- | --- |
| Accounts (FR-ACC) | `auth`, `users` | `(auth)/login`, `(auth)/signup` |
| Discovery (FR-DSC) | `catalog` | `/`, `courses`, `courses/[slug]` |
| Learning (FR-LRN, FR-DSH) | `learning` | `learn/[courseSlug]`, `my-learning` |
| Community (FR-COM) | `community` | inside course and learn pages |
| Certificates (FR-CRT) | `certificates` | `certificates/[code]` |
| Instructor (FR-INS) | `courses`, `analytics` | `instructor` |
| Admin (FR-ADM) | `admin` | `admin` |
| Payments (FR-PAY) | `commerce` | `cart` |
| Notifications (FR-NOT) | `notifications` | (header bell, later) |

Background jobs (video transcoding, email, certificates, search indexing) run in `apps/worker`.

## Testing

- **Test bed:** `../tests/` (how to run it and add cases: `../tests/README.md`)
- **Latest test report:** `testing/Test_Report.md` (Word: `testing/Qademy_Test_Report.docx`)
- **Test cases with steps and results:** `testing/Test_Cases.md`

## Course builder and course review

Instructors build courses at `/instructor`. A draft is stored in the `CourseDraft` table, never in the course folders,
and is submitted for review as a whole course. Admins and content moderators review it at `/admin/review`: they try
it in the course player, choose (or create) its category and subcategory, and approve it or send it back with a note.

Approving writes the course as a package to `COURSES_DIR/<category>/<subcategory>/<course>/`, with the player files
for its code language from `COURSE_TEMPLATES_DIR/<language>/`, and creates or updates its catalog rows from that package.
The player then serves it like any other course. Changing a published course starts a new draft; learners keep the
approved version until the change is approved. Drafts are previewed from `COURSE_PREVIEWS_DIR` (see `.env.example`).

### Unpublishing and deleting courses

At `/admin/courses`, admins and content moderators can:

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

### Editing the imported courses

The courses imported from lesson packages (Python, C, C++, JavaScript) belong to the Qademy team account until an
admin or content moderator hands one to an instructor at `/admin/courses`. That instructor then sees it in My courses
and can open it in the builder. Its pages come in as they are: their HTML (edited as HTML, with an HTML toolbar),
their ids (so learners' progress stays attached), and player settings the builder doesn't edit (hints, input, extra
files, quiz gaps, course-wide values), shown as "Kept from the original course". The change is reviewed as usual.

When it is approved, the course stays in its folder (unless the reviewer moves it to another subcategory), keeps its own
player files instead of the templates', and its HTML is sanitized to an allowlist of tags and attributes. The
hand-made package it replaces is moved to `COURSE_ARCHIVE_DIR` (default: `archive/` next to `COURSES_DIR`). From then on
`npm run import:courses` leaves that course alone: it is looked after in the course builder.

Test accounts (local only, from `npm run seed -w @qademy/db`): `instructor@qademy.test` and `moderator@qademy.test`;
the passwords are in `packages/db/src/test-fixtures.ts`.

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

- **Download my data** (`/account/download-data`, served by `GET /api/account/export`) gives a JSON file with everything Qademy keeps about the person: account details, signed-in devices, courses, page progress, quiz scores, certificates, notes, purchases, wishlist, notifications, reviews, questions and answers, and, for instructors, their courses and drafts. It never includes password hashes, tokens or 2FA secrets.
- **Delete my account** (`POST /api/account/delete`) asks for the password, or for the email address when the account signs in only with Google, LinkedIn or GitHub. It removes sessions, linked sign-ins, password history, learning (enrolments, certificates, progress, quiz scores, notes), wishlist, notifications, reviews, answers, reports and the instructor profile, then sends a confirmation email (`account-deleted`).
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
- **GST:** prices include GST at `GST_RATE_PCT` (18%), so each price is split into the taxable value plus CGST and SGST (`gstFromInclusive`). Learners give no state at checkout, so the place of supply is the seller's state. Finding F-16 lists what an accountant should confirm.
- **Seller details:** `SELLER_LEGAL_NAME`, `SELLER_ADDRESS` (lines separated by `|`), `SELLER_STATE_NAME`, `SELLER_GSTIN` and `INVOICE_SAC` (999293) go in `.env`.
- **Look:** the PDF () uses the brand colours: a mint header band with the Qademy mark, the title and a green PAID badge, a teal table header, the total in a tinted box, a faint qademy.tech watermark repeated in staggered diagonal rows across the page, and a thank-you footer.
- **Payment details:** each PDF has a Payment details section: status, when it was paid (India time), amount, method, payment ID, the gateway's order ID, and who processed it. These are read from the order when the PDF is drawn; they never change once it is paid. The PDF is dated when the invoice was issued, so the same invoice always gives the same file.
- **Where learners get it:** the PDF is attached to the receipt email, and **Purchases** has an Invoice (PDF) or Receipt (PDF) link for each paid order (`/purchases/<order id>/invoice`, served by `GET /api/payments/orders/:id/invoice`, buyer only). Orders paid before invoices existed get theirs on first download.
- **Deleted accounts:** deleting an account keeps its invoices for tax but replaces the buyer with "Deleted user".
