/*
  Warnings:

  - You are about to drop the `AppSetting` table. If the table is not empty, all the data it contains will be lost.

*/
-- AlterTable
ALTER TABLE "ReadingPassage" ADD COLUMN     "age" INTEGER NOT NULL DEFAULT 9,
ADD COLUMN     "grade" INTEGER NOT NULL DEFAULT 4,
ADD COLUMN     "subject" TEXT NOT NULL DEFAULT 'Reading';

-- DropTable
DROP TABLE "AppSetting";
