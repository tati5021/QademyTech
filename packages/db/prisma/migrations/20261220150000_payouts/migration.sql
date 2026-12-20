-- FR-INS-020 and FR-ADM-006: the monthly payout run, TDS, and holding payouts.
CREATE TABLE "PayoutRun" (
    "month" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "startedById" TEXT,
    "summary" JSONB,

    CONSTRAINT "PayoutRun_pkey" PRIMARY KEY ("month")
);

CREATE TABLE "PayoutSettings" (
    "id" TEXT NOT NULL DEFAULT 'payouts',
    "minimumMinor" INTEGER NOT NULL,
    "tdsBasisPoints" INTEGER NOT NULL,
    "payoutDay" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayoutSettings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PayoutSettings_minimumMinor_check" CHECK ("minimumMinor" >= 100),
    CONSTRAINT "PayoutSettings_tdsBasisPoints_check" CHECK ("tdsBasisPoints" BETWEEN 0 AND 3000),
    CONSTRAINT "PayoutSettings_payoutDay_check" CHECK ("payoutDay" BETWEEN 1 AND 28)
);

ALTER TABLE "InstructorProfile" ADD COLUMN "payoutsHeldAt" TIMESTAMP(3),
    ADD COLUMN "payoutsHeldById" TEXT,
    ADD COLUMN "payoutsHoldReason" TEXT;

ALTER TABLE "Payout" ADD COLUMN "tdsMinor" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "tdsBasisPoints" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "runMonth" TEXT,
    ADD COLUMN "provider" TEXT,
    ADD COLUMN "providerRef" TEXT,
    ADD COLUMN "sentAt" TIMESTAMP(3),
    ADD COLUMN "failureReason" TEXT,
    ADD COLUMN "holdReason" TEXT,
    ADD COLUMN "heldById" TEXT,
    ADD COLUMN "heldAt" TIMESTAMP(3),
    ADD COLUMN "releasedById" TEXT,
    ADD COLUMN "releasedAt" TIMESTAMP(3),
    ADD COLUMN "createdById" TEXT,
    ADD CONSTRAINT "Payout_tds_check" CHECK ("tdsMinor" BETWEEN 0 AND "amountMinor");
CREATE UNIQUE INDEX "Payout_providerRef_key" ON "Payout"("providerRef");
CREATE INDEX "Payout_status_createdAt_idx" ON "Payout"("status", "createdAt");
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_runMonth_fkey" FOREIGN KEY ("runMonth") REFERENCES "PayoutRun"("month") ON DELETE SET NULL ON UPDATE CASCADE;
