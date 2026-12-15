-- FR-ADM-009: instructor verification. An instructor's identity and tax details (legal name, PAN kept encrypted, GSTIN),
-- the automatic PAN check, the PAN card until a decision, and the finance or super admin's decision.

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('IN_REVIEW', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PanCheckResult" AS ENUM ('MATCH', 'MISMATCH', 'NOT_FOUND', 'UNCHECKED');

-- CreateTable
CREATE TABLE "InstructorVerification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "VerificationStatus" NOT NULL DEFAULT 'IN_REVIEW',
    "legalName" TEXT NOT NULL,
    "panEncrypted" TEXT NOT NULL,
    "panMasked" TEXT NOT NULL,
    "panHash" TEXT NOT NULL,
    "gstin" TEXT,
    "panCheck" "PanCheckResult" NOT NULL DEFAULT 'UNCHECKED',
    "panCheckName" TEXT,
    "panCheckProvider" TEXT,
    "panCheckedAt" TIMESTAMP(3),
    "documentFile" TEXT,
    "documentType" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "decisionNote" TEXT,

    CONSTRAINT "InstructorVerification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InstructorVerification_userId_key" ON "InstructorVerification"("userId");

-- CreateIndex
CREATE INDEX "InstructorVerification_status_submittedAt_idx" ON "InstructorVerification"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "InstructorVerification_panHash_idx" ON "InstructorVerification"("panHash");

-- AddForeignKey
ALTER TABLE "InstructorVerification" ADD CONSTRAINT "InstructorVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
