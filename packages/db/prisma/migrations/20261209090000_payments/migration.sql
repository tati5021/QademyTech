-- AlterEnum
ALTER TYPE "PaymentGateway" ADD VALUE 'SANDBOX';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "gatewayPaymentRef" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Order_gatewayPaymentRef_key" ON "Order"("gatewayPaymentRef");

-- CreateIndex
CREATE INDEX "Order_userId_createdAt_idx" ON "Order"("userId", "createdAt");

