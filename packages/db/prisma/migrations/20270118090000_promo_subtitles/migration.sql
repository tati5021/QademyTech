-- FR-ADV-008: subtitles of a course's promo video, as a page keeps its own: [{ lang, label, url }].
ALTER TABLE "Course" ADD COLUMN "promoCaptions" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "CourseDraft" ADD COLUMN "promoCaptions" JSONB NOT NULL DEFAULT '[]';
