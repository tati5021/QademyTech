-- FR-PAY-013: lower prices for chosen countries, and what an order at one was bought for.

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "priceCountry" TEXT;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "standardPriceMinor" INTEGER;

-- CreateTable
CREATE TABLE "PriceRegion" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "countries" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PriceRegion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegionalPrice" (
    "regionId" TEXT NOT NULL,
    "standardMinor" INTEGER NOT NULL,
    "priceMinor" INTEGER NOT NULL,

    CONSTRAINT "RegionalPrice_pkey" PRIMARY KEY ("regionId","standardMinor")
);

-- AddForeignKey
ALTER TABLE "RegionalPrice" ADD CONSTRAINT "RegionalPrice_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "PriceRegion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
