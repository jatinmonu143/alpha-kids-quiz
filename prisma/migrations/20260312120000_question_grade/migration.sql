-- Add grade to Question (default Grade 4 ~ age 9)

ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "grade" INTEGER NOT NULL DEFAULT 4;

