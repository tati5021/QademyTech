-- Lecture summaries (FR-ADV-002), and practice questions and flashcards that the instructor approves (FR-ADV-003).
CREATE TYPE "StudyAidKind" AS ENUM ('SUMMARY', 'QUESTION', 'CARD');
CREATE TYPE "StudyAidStatus" AS ENUM ('PROPOSED', 'APPROVED', 'HIDDEN');
CREATE TYPE "StudyAidRunState" AS ENUM ('QUEUED', 'RUNNING', 'READY', 'FAILED');
CREATE TABLE "StudyAid" (
  "id" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "pageId" TEXT NOT NULL,
  "kind" "StudyAidKind" NOT NULL,
  "status" "StudyAidStatus" NOT NULL,
  "data" JSONB NOT NULL,
  "position" INTEGER NOT NULL DEFAULT 0,
  "sourceHash" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "edited" BOOLEAN NOT NULL DEFAULT false,
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudyAid_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StudyAid_courseId_pageId_kind_idx" ON "StudyAid"("courseId", "pageId", "kind");
CREATE TABLE "StudyAidRun" (
  "courseId" TEXT NOT NULL,
  "pageId" TEXT NOT NULL,
  "what" TEXT NOT NULL,
  "state" "StudyAidRunState" NOT NULL,
  "sourceHash" TEXT,
  "model" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudyAidRun_pkey" PRIMARY KEY ("courseId", "pageId", "what")
);
ALTER TABLE "StudyAid" ADD CONSTRAINT "StudyAid_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudyAidRun" ADD CONSTRAINT "StudyAidRun_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
