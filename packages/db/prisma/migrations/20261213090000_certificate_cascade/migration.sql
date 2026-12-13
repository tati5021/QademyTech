-- A certificate goes with its enrolment (FR-CRT-001).
ALTER TABLE "Certificate" DROP CONSTRAINT "Certificate_enrollmentId_fkey";
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
