-- CreateEnum
CREATE TYPE "ExamStatus" AS ENUM ('OPEN', 'FAILED', 'REVIEW', 'ACCEPTED', 'REJECTED');

-- CreateTable
CREATE TABLE "ExamSitting" (
    "id" TEXT NOT NULL,
    "lectureId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "ExamStatus" NOT NULL DEFAULT 'OPEN',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "paper" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "endedBy" TEXT,
    "answers" JSONB,
    "scorePct" INTEGER,
    "correct" INTEGER,
    "total" INTEGER,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "note" TEXT,
    "photosDeletedAt" TIMESTAMP(3),

    CONSTRAINT "ExamSitting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamEvent" (
    "id" TEXT NOT NULL,
    "sittingId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamPhoto" (
    "id" TEXT NOT NULL,
    "sittingId" TEXT NOT NULL,
    "file" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExamSitting_userId_lectureId_startedAt_idx" ON "ExamSitting"("userId", "lectureId", "startedAt");

-- CreateIndex
CREATE INDEX "ExamSitting_lectureId_status_startedAt_idx" ON "ExamSitting"("lectureId", "status", "startedAt");

-- CreateIndex
CREATE INDEX "ExamSitting_photosDeletedAt_startedAt_idx" ON "ExamSitting"("photosDeletedAt", "startedAt");

-- CreateIndex
CREATE INDEX "ExamEvent_sittingId_at_idx" ON "ExamEvent"("sittingId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "ExamPhoto_file_key" ON "ExamPhoto"("file");

-- CreateIndex
CREATE INDEX "ExamPhoto_sittingId_at_idx" ON "ExamPhoto"("sittingId", "at");

-- AddForeignKey
ALTER TABLE "ExamSitting" ADD CONSTRAINT "ExamSitting_lectureId_fkey" FOREIGN KEY ("lectureId") REFERENCES "Lecture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSitting" ADD CONSTRAINT "ExamSitting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSitting" ADD CONSTRAINT "ExamSitting_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamEvent" ADD CONSTRAINT "ExamEvent_sittingId_fkey" FOREIGN KEY ("sittingId") REFERENCES "ExamSitting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamPhoto" ADD CONSTRAINT "ExamPhoto_sittingId_fkey" FOREIGN KEY ("sittingId") REFERENCES "ExamSitting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

