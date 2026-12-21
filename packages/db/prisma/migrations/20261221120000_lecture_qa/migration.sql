-- FR-COM-001: lecture Q&A. When a question or answer was changed, one upvote per person on each, and lists by page and date.

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "editedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Answer" ADD COLUMN     "editedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "QaVote" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questionId" TEXT,
    "answerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaVote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QaVote_userId_questionId_key" ON "QaVote"("userId", "questionId");

-- CreateIndex
CREATE UNIQUE INDEX "QaVote_userId_answerId_key" ON "QaVote"("userId", "answerId");

-- CreateIndex
CREATE INDEX "Question_lectureId_createdAt_idx" ON "Question"("lectureId", "createdAt");

-- CreateIndex
CREATE INDEX "Question_userId_idx" ON "Question"("userId");

-- CreateIndex
CREATE INDEX "Answer_questionId_createdAt_idx" ON "Answer"("questionId", "createdAt");

-- AddForeignKey
ALTER TABLE "QaVote" ADD CONSTRAINT "QaVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaVote" ADD CONSTRAINT "QaVote_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaVote" ADD CONSTRAINT "QaVote_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "Answer"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A vote is for a question or for an answer, never both or neither.
ALTER TABLE "QaVote" ADD CONSTRAINT "QaVote_one_target" CHECK (("questionId" IS NULL) <> ("answerId" IS NULL));
