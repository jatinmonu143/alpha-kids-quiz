-- CreateTable
CREATE TABLE "EducatorDailyUsage" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "aiQuestions" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EducatorDailyUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EducatorDailyUsage_date_email_idx" ON "EducatorDailyUsage"("date", "email");

-- CreateIndex
CREATE UNIQUE INDEX "EducatorDailyUsage_email_date_key" ON "EducatorDailyUsage"("email", "date");
