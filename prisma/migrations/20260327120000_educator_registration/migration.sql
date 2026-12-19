-- CreateTable
CREATE TABLE "EducatorRegistration" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EducatorRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EducatorRegistration_createdAt_idx" ON "EducatorRegistration"("createdAt");

-- CreateIndex
CREATE INDEX "EducatorRegistration_status_idx" ON "EducatorRegistration"("status");

-- CreateIndex
CREATE INDEX "EducatorRegistration_role_idx" ON "EducatorRegistration"("role");

-- CreateIndex
CREATE UNIQUE INDEX "EducatorRegistration_email_key" ON "EducatorRegistration"("email");
