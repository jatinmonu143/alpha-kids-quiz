-- Existing test codes remain valid. Names are not proof of ownership.
ALTER TABLE "Test" ADD COLUMN "creatorEmail" TEXT;
ALTER TABLE "TestSubmission" ADD COLUMN "studentId" TEXT, ADD COLUMN "review" JSONB;
CREATE INDEX "Test_creatorEmail_createdAt_idx" ON "Test"("creatorEmail", "createdAt");
CREATE INDEX "TestSubmission_studentId_createdAt_idx" ON "TestSubmission"("studentId", "createdAt");
ALTER TABLE "TestSubmission" ADD CONSTRAINT "TestSubmission_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;
