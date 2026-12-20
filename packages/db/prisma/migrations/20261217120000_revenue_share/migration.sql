-- FR-PAY-007: the revenue share, and how each sale was split.
CREATE TYPE "SaleKind" AS ENUM ('STANDARD', 'INSTRUCTOR_COUPON', 'AFFILIATE');

CREATE TABLE "RevenueShareRate" (
    "kind" "SaleKind" NOT NULL,
    "instructorPct" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RevenueShareRate_pkey" PRIMARY KEY ("kind"),
    CONSTRAINT "RevenueShareRate_instructorPct_check" CHECK ("instructorPct" BETWEEN 0 AND 100)
);

-- The column was never used: 50 was only its default, not a share agreed with anyone. Empty now means the standard share.
ALTER TABLE "InstructorProfile" ALTER COLUMN "revenueSharePct" DROP NOT NULL, ALTER COLUMN "revenueSharePct" DROP DEFAULT;
UPDATE "InstructorProfile" SET "revenueSharePct" = NULL;

ALTER TABLE "OrderItem" ADD COLUMN "saleKind" "SaleKind" NOT NULL DEFAULT 'STANDARD',
    ADD COLUMN "instructorId" TEXT,
    ADD COLUMN "sharePct" INTEGER,
    ADD COLUMN "taxMinor" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "OrderItem_instructorId_idx" ON "OrderItem"("instructorId");
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
