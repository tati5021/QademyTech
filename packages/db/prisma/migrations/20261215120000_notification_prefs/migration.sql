-- FR-NOT-007: each person's notification choices that differ from the defaults. Marketing email stays marketingOptIn.


-- AlterTable
ALTER TABLE "User" ADD COLUMN     "notificationPrefs" JSONB NOT NULL DEFAULT '{}';

