-- CreateTable
CREATE TABLE "LabWork" (
    "userId" TEXT NOT NULL,
    "lectureId" TEXT NOT NULL,
    "files" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LabWork_pkey" PRIMARY KEY ("userId","lectureId")
);

-- CreateIndex
CREATE INDEX "LabWork_lectureId_idx" ON "LabWork"("lectureId");

-- AddForeignKey
ALTER TABLE "LabWork" ADD CONSTRAINT "LabWork_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabWork" ADD CONSTRAINT "LabWork_lectureId_fkey" FOREIGN KEY ("lectureId") REFERENCES "Lecture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

