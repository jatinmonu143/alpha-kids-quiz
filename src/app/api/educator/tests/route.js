import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getEducatorSession, todayYMD } from "@/lib/auth";
import { testFields, testList } from "@/lib/tests";
import { createTest, getDailyUsage } from "@/lib/create-test";

export async function GET() {
  const educator = await getEducatorSession();
  if (!educator) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [tests, daily] = await Promise.all([
    prisma.test.findMany({
      where: { creatorEmail: educator.email },
      orderBy: { createdAt: "desc" }, take: 100,
      select: {
        ...testFields, id: true, createdAt: true, accessCode: true, questionIds: true,
        _count: { select: { submissions: true } },
      },
    }),
    getDailyUsage({ email: educator.email, date: todayYMD() }),
  ]);
  return NextResponse.json({
    tests: await testList(tests),
    remaining: daily.remaining,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req) {
  const educator = await getEducatorSession();
  if (!educator) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return createTest(req, educator);
}
