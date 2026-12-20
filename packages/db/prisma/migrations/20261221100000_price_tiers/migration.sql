-- FR-INS-010: the price tiers a paid course chooses from, in paise, GST included.
CREATE TABLE "PriceTier" (
    "amountMinor" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "PriceTier_pkey" PRIMARY KEY ("amountMinor"),
    -- Whole rupees, from ₹100 to ₹1,00,000.
    CONSTRAINT "PriceTier_amount_check" CHECK ("amountMinor" BETWEEN 10000 AND 10000000 AND "amountMinor" % 100 = 0)
);

-- The tiers to start with: ₹250 to ₹5,000. Every course on Qademy now costs one of them.
INSERT INTO "PriceTier" ("amountMinor") VALUES
    (25000), (50000), (60000), (75000), (100000), (125000), (150000), (200000), (250000), (300000), (400000), (500000);
