-- Initial schema for Vercel Postgres

CREATE TABLE IF NOT EXISTS "Student" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "password" TEXT NOT NULL,
  "stars" INTEGER NOT NULL DEFAULT 0,
  "level" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Student_email_key" ON "Student"("email");

CREATE TABLE IF NOT EXISTS "Question" (
  "id" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "difficulty" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "optionA" TEXT NOT NULL,
  "optionB" TEXT NOT NULL,
  "optionC" TEXT NOT NULL,
  "optionD" TEXT NOT NULL,
  "correctAnswer" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ReadingPassage" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "passage" TEXT NOT NULL,
  "questions" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReadingPassage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Leaderboard" (
  "id" TEXT NOT NULL,
  "studentName" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "subject" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Leaderboard_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "DailyChallenge" (
  "id" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "questionIds" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DailyChallenge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DailyChallenge_date_key" ON "DailyChallenge"("date");

CREATE TABLE IF NOT EXISTS "Badge" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "icon" TEXT NOT NULL,
  "rule" TEXT NOT NULL,
  CONSTRAINT "Badge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Badge_name_key" ON "Badge"("name");

CREATE TABLE IF NOT EXISTS "StudentBadge" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "badgeId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudentBadge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StudentBadge_studentId_badgeId_key" ON "StudentBadge"("studentId", "badgeId");

ALTER TABLE "StudentBadge"
  ADD CONSTRAINT "StudentBadge_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StudentBadge"
  ADD CONSTRAINT "StudentBadge_badgeId_fkey"
  FOREIGN KEY ("badgeId") REFERENCES "Badge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "QuizAttempt" (
  "id" TEXT NOT NULL,
  "studentId" TEXT,
  "name" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "total" INTEGER NOT NULL,
  "mode" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QuizAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "QuizAttempt_date_mode_studentId_idx" ON "QuizAttempt"("date", "mode", "studentId");

ALTER TABLE "QuizAttempt"
  ADD CONSTRAINT "QuizAttempt_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "Session" (
  "token" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("token")
);

CREATE INDEX IF NOT EXISTS "Session_studentId_idx" ON "Session"("studentId");

ALTER TABLE "Session"
  ADD CONSTRAINT "Session_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

