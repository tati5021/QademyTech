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
