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
