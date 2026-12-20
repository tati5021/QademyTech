-- FR-INS-019: payouts belong to the account, not the instructor profile (which is deleted when an account is erased).
ALTER TABLE "Payout" DROP CONSTRAINT "Payout_instructorId_fkey";
UPDATE "Payout" p SET "instructorId" = i."userId" FROM "InstructorProfile" i WHERE i."id" = p."instructorId";
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payout" ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "destination" TEXT;
CREATE INDEX "Payout_instructorId_idx" ON "Payout"("instructorId");
