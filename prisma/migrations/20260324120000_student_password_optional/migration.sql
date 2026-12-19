-- Allow Google OAuth students without password

ALTER TABLE "Student" ALTER COLUMN "password" DROP NOT NULL;

