-- Live classes and webinars (FR-ADV-004).
CREATE TYPE "LiveClassKind" AS ENUM ('CLASS', 'WEBINAR');
CREATE TYPE "MeetingProvider" AS ENUM ('ZOOM', 'LINK');
CREATE TABLE "LiveClass" (
  "id" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "hostId" TEXT NOT NULL,
  "kind" "LiveClassKind" NOT NULL,
  "title" TEXT NOT NULL,
  "about" TEXT NOT NULL DEFAULT '',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "minutes" INTEGER NOT NULL,
  "provider" "MeetingProvider" NOT NULL,
  "meetingUrl" TEXT,
  "meetingId" TEXT,
  "meetingHost" TEXT,
  "canceledAt" TIMESTAMP(3),
  "remindedAt" TIMESTAMP(3),
  "recordingUrl" TEXT,
  "recordingToldAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LiveClass_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LiveClass_meetingId_key" ON "LiveClass"("meetingId");
CREATE INDEX "LiveClass_courseId_startsAt_idx" ON "LiveClass"("courseId", "startsAt");
CREATE INDEX "LiveClass_startsAt_idx" ON "LiveClass"("startsAt");
CREATE INDEX "LiveClass_hostId_idx" ON "LiveClass"("hostId");
CREATE TABLE "LiveClassPlace" (
  "liveClassId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LiveClassPlace_pkey" PRIMARY KEY ("liveClassId", "userId")
);
CREATE INDEX "LiveClassPlace_userId_idx" ON "LiveClassPlace"("userId");
ALTER TABLE "LiveClass" ADD CONSTRAINT "LiveClass_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LiveClass" ADD CONSTRAINT "LiveClass_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LiveClassPlace" ADD CONSTRAINT "LiveClassPlace_liveClassId_fkey" FOREIGN KEY ("liveClassId") REFERENCES "LiveClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LiveClassPlace" ADD CONSTRAINT "LiveClassPlace_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
