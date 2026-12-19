PRAGMA foreign_keys = ON;

-- Prisma migrate is failing in this environment (schema engine error).
-- This SQL initializes the SQLite schema to match prisma/schema.prisma.

CREATE TABLE IF NOT EXISTS "Student" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "password" TEXT NOT NULL,
  "stars" INTEGER NOT NULL DEFAULT 0,
  "level" INTEGER NOT NULL DEFAULT 1,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Topic" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "subject" TEXT NOT NULL,
  "grade" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "intro" TEXT,
  "metaTitle" TEXT,
  "metaDescription" TEXT,
  "published" INTEGER NOT NULL DEFAULT 0,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);

CREATE INDEX IF NOT EXISTS "Topic_subject_grade_idx" ON "Topic"("subject", "grade");
CREATE INDEX IF NOT EXISTS "Topic_published_idx" ON "Topic"("published");
CREATE UNIQUE INDEX IF NOT EXISTS "Topic_subject_grade_slug_key" ON "Topic"("subject", "grade", "slug");

CREATE TABLE IF NOT EXISTS "Question" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "subject" TEXT NOT NULL,
  "grade" INTEGER NOT NULL DEFAULT 4,
  "difficulty" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "optionA" TEXT NOT NULL,
  "optionB" TEXT NOT NULL,
  "optionC" TEXT NOT NULL,
  "optionD" TEXT NOT NULL,
  "correctAnswer" TEXT NOT NULL,
  "explanation" TEXT,
  "topicId" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY("topicId") REFERENCES "Topic"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Question_topicId_idx" ON "Question"("topicId");

CREATE TABLE IF NOT EXISTS "ReadingPassage" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "title" TEXT NOT NULL,
  "passage" TEXT NOT NULL,
  "questions" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Leaderboard" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "studentName" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "subject" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "DailyChallenge" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "date" TEXT NOT NULL UNIQUE,
  "subject" TEXT NOT NULL,
  "questionIds" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Badge" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL UNIQUE,
  "icon" TEXT NOT NULL,
  "rule" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "StudentBadge" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "studentId" TEXT NOT NULL,
  "badgeId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("studentId", "badgeId"),
  FOREIGN KEY("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY("badgeId") REFERENCES "Badge"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "QuizAttempt" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "studentId" TEXT,
  "name" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "total" INTEGER NOT NULL,
  "mode" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY("studentId") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "QuizAttempt_date_mode_studentId_idx" ON "QuizAttempt"("date", "mode", "studentId");

CREATE TABLE IF NOT EXISTS "Session" (
  "token" TEXT PRIMARY KEY NOT NULL,
  "studentId" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Session_studentId_idx" ON "Session"("studentId");

CREATE TABLE IF NOT EXISTS "EducatorRegistration" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "fullName" TEXT NOT NULL,
  "mobile" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "role" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "approvedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);

CREATE INDEX IF NOT EXISTS "EducatorRegistration_createdAt_idx" ON "EducatorRegistration"("createdAt");
CREATE INDEX IF NOT EXISTS "EducatorRegistration_status_idx" ON "EducatorRegistration"("status");
