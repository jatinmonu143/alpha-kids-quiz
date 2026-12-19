-- Add optional explanation to Question

ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "explanation" TEXT;

