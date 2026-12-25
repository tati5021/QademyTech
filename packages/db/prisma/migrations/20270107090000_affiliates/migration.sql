-- The affiliate program (FR-PAY-011).
CREATE TABLE "Affiliate" (
    "userId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "termsVersion" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "suspendedAt" TIMESTAMP(3),
    "suspendedReason" TEXT,
    CONSTRAINT "Affiliate_pkey" PRIMARY KEY ("userId")
);
CREATE UNIQUE INDEX "Affiliate_code_key" ON "Affiliate"("code");

CREATE TABLE "AffiliateClick" (
    "id" TEXT NOT NULL,
    "affiliateId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AffiliateClick_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AffiliateClick_affiliateId_createdAt_idx" ON "AffiliateClick"("affiliateId", "createdAt");
CREATE INDEX "AffiliateClick_createdAt_idx" ON "AffiliateClick"("createdAt");

CREATE TABLE "AffiliateSettings" (
    "id" TEXT NOT NULL DEFAULT 'affiliates',
    "commissionPct" INTEGER NOT NULL,
    "windowDays" INTEGER NOT NULL,
    "tdsBasisPoints" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AffiliateSettings_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "OrderItem" ADD COLUMN "affiliateId" TEXT, ADD COLUMN "commissionPct" INTEGER, ADD COLUMN "commissionMinor" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "OrderItem_affiliateId_idx" ON "OrderItem"("affiliateId");
ALTER TABLE "Payout" ADD COLUMN "commissionMinor" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "commissionTdsBasisPoints" INTEGER NOT NULL DEFAULT 0;
-- An affiliate who doesn't teach has payout details without accepting the Instructor Terms.
ALTER TABLE "InstructorProfile" ALTER COLUMN "termsAcceptedAt" DROP NOT NULL;

ALTER TABLE "Affiliate" ADD CONSTRAINT "Affiliate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AffiliateClick" ADD CONSTRAINT "AffiliateClick_affiliateId_fkey" FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_affiliateId_fkey" FOREIGN KEY ("affiliateId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
