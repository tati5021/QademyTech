# Qademy documentation

- **Functional Requirements Document (FRD):** `../Qademy_Functional_Requirements_Document.docx`
  (editable online copy: https://claude.ai/artifact/A4W69G4YHtqQQfGqewVRjd)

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
