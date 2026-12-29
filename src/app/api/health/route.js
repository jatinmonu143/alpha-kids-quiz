import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export async function GET() {
  let timeout;
  const reply = (ok) => Response.json({ ok }, {
    status: ok ? 200 : 503, headers: { "Cache-Control": "no-store", "X-AKQ-Environment": process.env.APP_ENV || "development" },
  });
  try {
    await Promise.race([
      // Resolve required columns without loading user rows. SELECT 1 alone
      // would report success before the child-safety migration is applied.
      prisma.$queryRaw`SELECT s."consentPolicy", q."reviewState", p."revision",
        g."guardianVerifiedAt", m."count", b."expiresAt", a."digest"
        FROM "Student" s, "Question" q, "ReadingPassage" p, "EducatorAllowlist" g,
        "OperationalMetric" m, "RateLimitBucket" b, "AccountToken" a LIMIT 0`,
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error()), 3000); }),
    ]);
    return reply(true);
  } catch {
    return reply(false);
  } finally {
    clearTimeout(timeout);
  }
}
