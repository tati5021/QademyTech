-- FR-INS-003: VideoAsset now holds videos instructors upload in the course builder (owner, draft, size, transcoding
-- status and progress, length, qualities). It had no rows before this: nothing wrote to it.


-- DropForeignKey
ALTER TABLE "VideoAsset" DROP CONSTRAINT "VideoAsset_lectureId_fkey";

-- AlterTable
ALTER TABLE "VideoAsset" DROP COLUMN "captionsKey",
DROP COLUMN "hlsManifestKey",
DROP COLUMN "sourceKey",
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "draftId" TEXT,
ADD COLUMN     "durationSeconds" INTEGER,
ADD COLUMN     "error" TEXT,
ADD COLUMN     "originalName" TEXT NOT NULL,
ADD COLUMN     "ownerId" TEXT NOT NULL,
ADD COLUMN     "progress" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "readyAt" TIMESTAMP(3),
ADD COLUMN     "receivedBytes" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "renditions" INTEGER[],
ADD COLUMN     "sizeBytes" BIGINT NOT NULL,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "lectureId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "VideoAsset_ownerId_createdAt_idx" ON "VideoAsset"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "VideoAsset_draftId_idx" ON "VideoAsset"("draftId");

-- AddForeignKey
ALTER TABLE "VideoAsset" ADD CONSTRAINT "VideoAsset_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoAsset" ADD CONSTRAINT "VideoAsset_lectureId_fkey" FOREIGN KEY ("lectureId") REFERENCES "Lecture"("id") ON DELETE SET NULL ON UPDATE CASCADE;

