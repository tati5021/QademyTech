-- Indexes for what is looked up on every learner's visit, and for the big tables' links (NFR-009). They change no data.

CREATE INDEX "QuizAttempt_userId_quizId_idx" ON "QuizAttempt"("userId", "quizId");
CREATE INDEX "QuizAttempt_quizId_idx" ON "QuizAttempt"("quizId");
CREATE INDEX "Answer_userId_idx" ON "Answer"("userId");
CREATE INDEX "Enrollment_courseId_createdAt_idx" ON "Enrollment"("courseId", "createdAt");
CREATE INDEX "LectureProgress_lectureId_idx" ON "LectureProgress"("lectureId");
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX "OrderItem_courseId_idx" ON "OrderItem"("courseId");
CREATE INDEX "Refund_orderId_idx" ON "Refund"("orderId");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Submission_userId_idx" ON "Submission"("userId");
CREATE INDEX "SubmissionFile_submissionId_idx" ON "SubmissionFile"("submissionId");
CREATE INDEX "QaVote_questionId_idx" ON "QaVote"("questionId");
CREATE INDEX "QaVote_answerId_idx" ON "QaVote"("answerId");
