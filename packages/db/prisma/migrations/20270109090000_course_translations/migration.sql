-- FR-ADV-008: a course's title and description in the other languages of Qademy's pages.
ALTER TABLE "Course" ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "CourseDraft" ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}';
