-- CreateEnum
CREATE TYPE "PayoutMethod" AS ENUM ('BANK', 'UPI');

-- AlterTable
ALTER TABLE "InstructorProfile" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "payoutHolder" TEXT,
ADD COLUMN     "payoutLabel" TEXT,
ADD COLUMN     "payoutMethod" "PayoutMethod",
ADD COLUMN     "payoutUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "termsVersion" TEXT;
