ALTER TABLE "Student"
    ADD COLUMN "parentEmail" TEXT,
    ADD COLUMN "profileCode" TEXT,
    ADD COLUMN "consentAt" TIMESTAMP(3),
    ADD COLUMN "consentPolicy" TEXT,
    ADD COLUMN "pinFailures" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "lockedUntil" TIMESTAMP(3);
CREATE UNIQUE INDEX "Student_profileCode_key" ON "Student"("profileCode");
CREATE INDEX "Student_parentEmail_idx" ON "Student"("parentEmail");
ALTER TABLE "EducatorAllowlist" ADD COLUMN "guardianVerifiedAt" TIMESTAMP(3);

ALTER TABLE "Question"
    ADD COLUMN "reviewState" TEXT NOT NULL DEFAULT 'approved' CHECK ("reviewState" IN ('approved','pending','blocked')),
    ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "reports" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE INDEX "Question_reviewState_createdAt_idx" ON "Question"("reviewState","createdAt");

ALTER TABLE "ReadingPassage"
    ADD COLUMN "reviewState" TEXT NOT NULL DEFAULT 'approved' CHECK ("reviewState" IN ('approved','pending','blocked')),
    ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "reports" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE INDEX "ReadingPassage_reviewState_createdAt_idx" ON "ReadingPassage"("reviewState","createdAt");
