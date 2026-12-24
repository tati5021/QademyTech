-- FR-CRT-004: learning paths, their courses, and the combined certificates people earn.
CREATE TABLE "LearningPath" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LearningPath_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LearningPath_slug_key" ON "LearningPath"("slug");

CREATE TABLE "LearningPathCourse" (
    "pathId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    CONSTRAINT "LearningPathCourse_pkey" PRIMARY KEY ("pathId", "courseId")
);
CREATE INDEX "LearningPathCourse_courseId_idx" ON "LearningPathCourse"("courseId");

CREATE TABLE "PathCertificate" (
    "id" TEXT NOT NULL,
    "pathId" TEXT,
    "userId" TEXT NOT NULL,
    "verifyCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "courses" TEXT[],
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PathCertificate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PathCertificate_verifyCode_key" ON "PathCertificate"("verifyCode");
CREATE UNIQUE INDEX "PathCertificate_pathId_userId_key" ON "PathCertificate"("pathId", "userId");
CREATE INDEX "PathCertificate_userId_idx" ON "PathCertificate"("userId");

ALTER TABLE "LearningPathCourse" ADD CONSTRAINT "LearningPathCourse_pathId_fkey" FOREIGN KEY ("pathId") REFERENCES "LearningPath"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LearningPathCourse" ADD CONSTRAINT "LearningPathCourse_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PathCertificate" ADD CONSTRAINT "PathCertificate_pathId_fkey" FOREIGN KEY ("pathId") REFERENCES "LearningPath"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PathCertificate" ADD CONSTRAINT "PathCertificate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
