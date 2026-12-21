-- CreateTable
CREATE TABLE "LearnerActivity" (
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "day" DATE NOT NULL,

    CONSTRAINT "LearnerActivity_pkey" PRIMARY KEY ("userId","courseId","day")
);

-- CreateIndex
CREATE INDEX "LearnerActivity_day_idx" ON "LearnerActivity"("day");

-- CreateIndex
CREATE INDEX "LearnerActivity_courseId_day_idx" ON "LearnerActivity"("courseId", "day");

-- AddForeignKey
ALTER TABLE "LearnerActivity" ADD CONSTRAINT "LearnerActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearnerActivity" ADD CONSTRAINT "LearnerActivity_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
