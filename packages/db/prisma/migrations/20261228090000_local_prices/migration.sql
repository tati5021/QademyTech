-- FR-PAY-003: approximate prices in the learner's local currency. Courses are still sold in rupees only.

-- The currency a person chose to see beside rupee prices; null follows their country.
ALTER TABLE "User" ADD COLUMN "currency" TEXT;

-- The latest exchange rates, fetched by the API from the European Central Bank.
CREATE TABLE "ExchangeRate" (
    "currency" TEXT NOT NULL,
    "perRupee" DOUBLE PRECISION NOT NULL,
    "asOf" DATE NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExchangeRate_pkey" PRIMARY KEY ("currency")
);
