-- Notes and bookmarks on course pages (FR-LRN-009): a kind, a time that may be left out, and when it last changed.
CREATE TYPE "NoteKind" AS ENUM ('NOTE', 'BOOKMARK');

ALTER TABLE "Note" ADD COLUMN "kind" "NoteKind" NOT NULL DEFAULT 'NOTE',
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "timestampSeconds" DROP NOT NULL;

CREATE INDEX "Note_userId_lectureId_idx" ON "Note"("userId", "lectureId");
