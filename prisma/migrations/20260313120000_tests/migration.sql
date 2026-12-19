-- Test management system

CREATE TABLE IF NOT EXISTS "Test" (
  "id" TEXT NOT NULL,
  "term" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "grade" INTEGER NOT NULL DEFAULT 4,
  "difficulty" TEXT NOT NULL DEFAULT 'Mixed',
  "accessCode" TEXT NOT NULL,
  "questionIds" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Test_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Test_accessCode_key" ON "Test"("accessCode");

CREATE TABLE IF NOT EXISTS "TestSubmission" (
  "id" TEXT NOT NULL,
  "testId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "total" INTEGER NOT NULL,
  "answers" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TestSubmission_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TestSubmission_testId_createdAt_idx" ON "TestSubmission"("testId", "createdAt");

ALTER TABLE "TestSubmission"
  ADD CONSTRAINT "TestSubmission_testId_fkey"
  FOREIGN KEY ("testId") REFERENCES "Test"("id") ON DELETE CASCADE ON UPDATE CASCADE;

