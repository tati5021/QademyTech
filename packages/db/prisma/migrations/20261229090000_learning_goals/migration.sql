-- CreateTable
CREATE TABLE "LearningGoal" (
    "userId" TEXT NOT NULL,
    "daysPerWeek" INTEGER NOT NULL,
    "setAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remindedWeek" DATE,

    CONSTRAINT "LearningGoal_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "LearningGoal" ADD CONSTRAINT "LearningGoal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
