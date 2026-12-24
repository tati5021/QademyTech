-- FR-COM-005: badges learners earned, and who joined the weekly leaderboard.
ALTER TABLE "User" ADD COLUMN "leaderboardJoinedAt" TIMESTAMP(3);

CREATE TABLE "LearnerBadge" (
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LearnerBadge_pkey" PRIMARY KEY ("userId", "key")
);
ALTER TABLE "LearnerBadge" ADD CONSTRAINT "LearnerBadge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
