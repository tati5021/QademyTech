-- FR-PAY-012: seats companies buy for their employees.
ALTER TABLE "Order" ADD COLUMN "companyId" TEXT;
ALTER TABLE "OrderItem" ADD COLUMN "seats" INTEGER;

CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "name" TEXT NOT NULL,
    "gstin" TEXT,
    "address" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Company_ownerId_key" ON "Company"("ownerId");

CREATE TABLE "CompanyMember" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT,
    "name" TEXT,
    "tokenHash" TEXT,
    "sends" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "joinedAt" TIMESTAMP(3),
    "removedAt" TIMESTAMP(3),
    CONSTRAINT "CompanyMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CompanyMember_tokenHash_key" ON "CompanyMember"("tokenHash");
CREATE UNIQUE INDEX "CompanyMember_companyId_userId_key" ON "CompanyMember"("companyId", "userId");
CREATE UNIQUE INDEX "CompanyMember_companyId_email_key" ON "CompanyMember"("companyId", "email");
CREATE INDEX "CompanyMember_userId_idx" ON "CompanyMember"("userId");

CREATE TABLE "CompanySeat" (
    "memberId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "had" TEXT,
    "givenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CompanySeat_pkey" PRIMARY KEY ("memberId", "courseId")
);
CREATE INDEX "CompanySeat_courseId_idx" ON "CompanySeat"("courseId");
CREATE INDEX "Order_companyId_idx" ON "Order"("companyId");

ALTER TABLE "Order" ADD CONSTRAINT "Order_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Company" ADD CONSTRAINT "Company_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CompanyMember" ADD CONSTRAINT "CompanyMember_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompanyMember" ADD CONSTRAINT "CompanyMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CompanySeat" ADD CONSTRAINT "CompanySeat_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "CompanyMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompanySeat" ADD CONSTRAINT "CompanySeat_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
