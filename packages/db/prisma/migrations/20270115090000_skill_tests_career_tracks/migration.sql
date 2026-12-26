-- CreateTable
CREATE TABLE "SkillTest" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "questions" JSONB NOT NULL,
    "levels" JSONB NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkillTest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SkillTestResult" (
    "testId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scorePct" INTEGER NOT NULL,
    "level" TEXT NOT NULL,
    "topics" JSONB NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkillTestResult_pkey" PRIMARY KEY ("testId","userId")
);

-- CreateTable
CREATE TABLE "CareerTrack" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "projects" JSONB NOT NULL,
    "interview" JSONB NOT NULL,
    "testId" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CareerTrack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CareerTrackPath" (
    "trackId" TEXT NOT NULL,
    "pathId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "CareerTrackPath_pkey" PRIMARY KEY ("trackId","pathId")
);

-- CreateTable
CREATE TABLE "CareerProgress" (
    "trackId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CareerProgress_pkey" PRIMARY KEY ("trackId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "SkillTest_slug_key" ON "SkillTest"("slug");

-- CreateIndex
CREATE INDEX "SkillTestResult_userId_idx" ON "SkillTestResult"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CareerTrack_slug_key" ON "CareerTrack"("slug");

-- CreateIndex
CREATE INDEX "CareerTrack_testId_idx" ON "CareerTrack"("testId");

-- CreateIndex
CREATE INDEX "CareerTrackPath_pathId_idx" ON "CareerTrackPath"("pathId");

-- CreateIndex
CREATE INDEX "CareerProgress_userId_idx" ON "CareerProgress"("userId");

-- AddForeignKey
ALTER TABLE "SkillTestResult" ADD CONSTRAINT "SkillTestResult_testId_fkey" FOREIGN KEY ("testId") REFERENCES "SkillTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillTestResult" ADD CONSTRAINT "SkillTestResult_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareerTrack" ADD CONSTRAINT "CareerTrack_testId_fkey" FOREIGN KEY ("testId") REFERENCES "SkillTest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareerTrackPath" ADD CONSTRAINT "CareerTrackPath_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "CareerTrack"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareerTrackPath" ADD CONSTRAINT "CareerTrackPath_pathId_fkey" FOREIGN KEY ("pathId") REFERENCES "LearningPath"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareerProgress" ADD CONSTRAINT "CareerProgress_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "CareerTrack"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareerProgress" ADD CONSTRAINT "CareerProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

