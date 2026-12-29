CREATE TABLE "OperationalMetric" (
    "day" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "OperationalMetric_pkey" PRIMARY KEY ("day", "event", "platform", "area")
);
CREATE TABLE "RateLimitBucket" (
    "id" TEXT PRIMARY KEY,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "RateLimitBucket_expiresAt_idx" ON "RateLimitBucket"("expiresAt");
