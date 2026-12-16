-- FR-INS-005: a draft's thumbnail, promo video and the language the course is taught in.
ALTER TABLE "CourseDraft" ADD COLUMN "thumbnailUrl" TEXT,
ADD COLUMN "promoVideoUrl" TEXT,
ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';

-- The promo video is an address (YouTube, Vimeo, a hosted file or an uploaded video). The old column was never used.
ALTER TABLE "Course" RENAME COLUMN "promoVideoId" TO "promoVideoUrl";

-- Drafts of published courses start from what their course has.
UPDATE "CourseDraft" d SET "language" = c."language", "thumbnailUrl" = c."thumbnailUrl" FROM "Course" c WHERE d."courseId" = c."id";
