-- FR-PAY-008: automatic renewal of subscriptions.
CREATE TYPE "MandateStatus" AS ENUM ('PENDING', 'ACTIVE', 'ENDED');

CREATE TABLE "SubscriptionMandate" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "plan" "SubscriptionPlan" NOT NULL,
    "priceMinor" INTEGER NOT NULL,
    "gateway" "PaymentGateway" NOT NULL,
    "gatewayRef" TEXT,
    "gatewayPlanRef" TEXT,
    "status" "MandateStatus" NOT NULL DEFAULT 'PENDING',
    "startsAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "endReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SubscriptionMandate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SubscriptionMandate_gatewayRef_key" ON "SubscriptionMandate"("gatewayRef");
CREATE INDEX "SubscriptionMandate_userId_status_idx" ON "SubscriptionMandate"("userId", "status");
CREATE INDEX "SubscriptionMandate_status_idx" ON "SubscriptionMandate"("status");
ALTER TABLE "SubscriptionMandate" ADD CONSTRAINT "SubscriptionMandate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Subscription" ADD COLUMN "graceUntil" TIMESTAMP(3);
ALTER TABLE "SubscriptionPeriod" ADD COLUMN "mandateId" TEXT;
CREATE INDEX "SubscriptionPeriod_mandateId_idx" ON "SubscriptionPeriod"("mandateId");
ALTER TABLE "SubscriptionPeriod" ADD CONSTRAINT "SubscriptionPeriod_mandateId_fkey" FOREIGN KEY ("mandateId") REFERENCES "SubscriptionMandate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
