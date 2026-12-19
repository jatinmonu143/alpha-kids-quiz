-- CreateTable
CREATE TABLE "EducatorAllowlist" (
    "id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EducatorAllowlist_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EducatorAllowlist_role_kind_value_idx" ON "EducatorAllowlist"("role", "kind", "value");

-- CreateIndex
CREATE UNIQUE INDEX "EducatorAllowlist_kind_value_role_key" ON "EducatorAllowlist"("kind", "value", "role");
