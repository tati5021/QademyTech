-- FR-LRN-003: the parts of a page's video the learner has played, so the page completes at 90% watched.

-- AlterTable
ALTER TABLE "LectureProgress" ADD COLUMN     "watched" JSONB;
