-- FR-ADM-004: the quality checklist a reviewer goes through for a submitted course.
ALTER TABLE "CourseDraft" ADD COLUMN "reviewChecklist" JSONB;
