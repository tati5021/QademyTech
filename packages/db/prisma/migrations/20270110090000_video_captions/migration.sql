-- Automatic captions of an uploaded video (FR-INS-008).
CREATE TYPE "CaptionsStatus" AS ENUM ('NONE', 'QUEUED', 'RUNNING', 'READY', 'FAILED');

ALTER TABLE "VideoAsset"
  ADD COLUMN "captionsStatus" "CaptionsStatus" NOT NULL DEFAULT 'NONE',
  ADD COLUMN "captionsProgress" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "captionsLanguage" TEXT,
  ADD COLUMN "captionsUrl" TEXT,
  ADD COLUMN "captionsError" TEXT;
