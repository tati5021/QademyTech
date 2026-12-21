-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "repliedAt" TIMESTAMP(3),
ADD COLUMN     "replyAuthorId" TEXT,
ADD COLUMN     "replyEditedAt" TIMESTAMP(3),
ADD COLUMN     "replyHiddenAt" TIMESTAMP(3),
ADD COLUMN     "replyHiddenReason" TEXT;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_replyAuthorId_fkey" FOREIGN KEY ("replyAuthorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

