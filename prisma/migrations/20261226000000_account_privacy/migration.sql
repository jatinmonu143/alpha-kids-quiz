BEGIN;
-- Old scores have no reliable owner. Keep the scores without names and never
-- infer an identity by matching two children with the same display name.
ALTER TABLE "Leaderboard" DROP COLUMN "studentName", ADD COLUMN "studentId" TEXT;
ALTER TABLE "Leaderboard" ADD CONSTRAINT "Leaderboard_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "Leaderboard_studentId_idx" ON "Leaderboard"("studentId");

-- Both of these rows contain names. A null foreign key alone would leave
-- identifiable results behind when the student deletes their account.
ALTER TABLE "QuizAttempt" DROP CONSTRAINT "QuizAttempt_studentId_fkey",
  ADD CONSTRAINT "QuizAttempt_studentId_fkey" FOREIGN KEY ("studentId")
  REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TestSubmission" DROP CONSTRAINT "TestSubmission_studentId_fkey",
  ADD CONSTRAINT "TestSubmission_studentId_fkey" FOREIGN KEY ("studentId")
  REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AccountToken" (
  "digest" TEXT PRIMARY KEY,
  "email" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "AccountToken_email_idx" ON "AccountToken"("email");
CREATE INDEX "AccountToken_expiresAt_idx" ON "AccountToken"("expiresAt");
COMMIT;
