import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export async function GET() {
  let timeout;
  const reply = (ok) => Response.json({ ok }, {
    status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" },
  });
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error()), 3000); }),
    ]);
    return reply(true);
  } catch {
    return reply(false);
  } finally {
    clearTimeout(timeout);
  }
}
