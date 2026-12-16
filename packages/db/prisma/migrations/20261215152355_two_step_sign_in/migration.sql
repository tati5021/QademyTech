/*
  Warnings:

  - You are about to drop the column `twoFactorSecret` on the `User` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "TwoStepPurpose" AS ENUM ('SIGN_IN', 'TURN_ON', 'TURN_OFF', 'NEW_BACKUP_CODES');

-- AlterTable
ALTER TABLE "User" DROP COLUMN "twoFactorSecret",
ADD COLUMN     "twoStepEnabledAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "TwoStepChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" "TwoStepPurpose" NOT NULL,
    "codeHash" TEXT NOT NULL,
    "tokenHash" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sends" INTEGER NOT NULL DEFAULT 1,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TwoStepChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TwoStepBackupCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TwoStepBackupCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TwoStepChallenge_tokenHash_key" ON "TwoStepChallenge"("tokenHash");

-- CreateIndex
CREATE INDEX "TwoStepChallenge_userId_purpose_createdAt_idx" ON "TwoStepChallenge"("userId", "purpose", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TwoStepBackupCode_codeHash_key" ON "TwoStepBackupCode"("codeHash");

-- CreateIndex
CREATE INDEX "TwoStepBackupCode_userId_idx" ON "TwoStepBackupCode"("userId");

-- AddForeignKey
ALTER TABLE "TwoStepChallenge" ADD CONSTRAINT "TwoStepChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TwoStepBackupCode" ADD CONSTRAINT "TwoStepBackupCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
