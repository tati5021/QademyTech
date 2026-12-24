-- CreateEnum
CREATE TYPE "SubscriptionPlan" AS ENUM ('MONTHLY', 'ANNUAL');

-- AlterTable
ALTER TABLE "Course" ADD COLUMN     "inSales" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "inSubscription" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Enrollment" ADD COLUMN     "viaSubscription" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "LearnerActivity" ADD COLUMN     "viaSubscription" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Subscription" (
    "userId" TEXT NOT NULL,
    "plan" "SubscriptionPlan" NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "accessUntil" TIMESTAMP(3) NOT NULL,
    "cancelledAt" TIMESTAMP(3),
    "remindedFor" TIMESTAMP(3),
    "endedFor" TIMESTAMP(3),

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "SubscriptionPeriod" (
    "orderId" TEXT NOT NULL,
    "plan" "SubscriptionPlan" NOT NULL,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "netMinor" INTEGER NOT NULL DEFAULT 0,
    "poolPct" INTEGER,
    "poolMinor" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SubscriptionPeriod_pkey" PRIMARY KEY ("orderId")
);

-- CreateTable
CREATE TABLE "SubscriptionMonth" (
    "month" TEXT NOT NULL,
    "incomeMinor" INTEGER NOT NULL,
    "poolMinor" INTEGER NOT NULL,
    "carriedInMinor" INTEGER NOT NULL,
    "carriedOutMinor" INTEGER NOT NULL,
    "learningDays" INTEGER NOT NULL,
    "settledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionMonth_pkey" PRIMARY KEY ("month")
);

-- CreateTable
CREATE TABLE "SubscriptionEarning" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "instructorId" TEXT,
    "learningDays" INTEGER NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "earnedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionEarning_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionSettings" (
    "id" TEXT NOT NULL DEFAULT 'subscriptions',
    "open" BOOLEAN NOT NULL,
    "monthlyMinor" INTEGER NOT NULL,
    "annualMinor" INTEGER NOT NULL,
    "poolPct" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Subscription_accessUntil_idx" ON "Subscription"("accessUntil");

-- CreateIndex
CREATE INDEX "SubscriptionPeriod_startsAt_endsAt_idx" ON "SubscriptionPeriod"("startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "SubscriptionEarning_instructorId_earnedAt_idx" ON "SubscriptionEarning"("instructorId", "earnedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionEarning_month_courseId_key" ON "SubscriptionEarning"("month", "courseId");

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionPeriod" ADD CONSTRAINT "SubscriptionPeriod_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionEarning" ADD CONSTRAINT "SubscriptionEarning_month_fkey" FOREIGN KEY ("month") REFERENCES "SubscriptionMonth"("month") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionEarning" ADD CONSTRAINT "SubscriptionEarning_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionEarning" ADD CONSTRAINT "SubscriptionEarning_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Qademy's own courses stay in platform-wide sales, as they were. Instructors opt in for theirs, course by course (FR-INS-012).
UPDATE "Course" SET "inSales" = true WHERE "instructorId" IN (SELECT "id" FROM "User" WHERE "email" = 'courses@qademy.tech');
