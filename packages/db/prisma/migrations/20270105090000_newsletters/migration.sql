-- FR-NOT-005: newsletters, and who each one was sent to.
CREATE TYPE "NewsletterStatus" AS ENUM ('DRAFT', 'SENDING', 'SENT', 'STOPPED');

CREATE TABLE "Newsletter" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "buttonLabel" TEXT NOT NULL DEFAULT '',
    "link" TEXT NOT NULL DEFAULT '',
    "audience" JSONB NOT NULL,
    "status" "NewsletterStatus" NOT NULL DEFAULT 'DRAFT',
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Newsletter_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Newsletter_status_idx" ON "Newsletter"("status");

CREATE TABLE "NewsletterDelivery" (
    "newsletterId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "queuedAt" TIMESTAMP(3),
    CONSTRAINT "NewsletterDelivery_pkey" PRIMARY KEY ("newsletterId", "userId")
);
CREATE INDEX "NewsletterDelivery_userId_idx" ON "NewsletterDelivery"("userId");
CREATE INDEX "NewsletterDelivery_newsletterId_queuedAt_idx" ON "NewsletterDelivery"("newsletterId", "queuedAt");

ALTER TABLE "NewsletterDelivery" ADD CONSTRAINT "NewsletterDelivery_newsletterId_fkey" FOREIGN KEY ("newsletterId") REFERENCES "Newsletter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NewsletterDelivery" ADD CONSTRAINT "NewsletterDelivery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
