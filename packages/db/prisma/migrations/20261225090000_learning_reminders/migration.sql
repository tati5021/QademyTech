-- CreateEnum
CREATE TYPE "LearningReminderKind" AS ENUM ('REMINDER', 'COMEBACK');

-- CreateTable
CREATE TABLE "LearningReminder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "LearningReminderKind" NOT NULL,
    "lastActiveDay" DATE NOT NULL,
    "courseId" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LearningReminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LearningReminder_userId_kind_lastActiveDay_key" ON "LearningReminder"("userId", "kind", "lastActiveDay");

-- CreateIndex
CREATE INDEX "LearningReminder_sentAt_idx" ON "LearningReminder"("sentAt");

-- AddForeignKey
ALTER TABLE "LearningReminder" ADD CONSTRAINT "LearningReminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
