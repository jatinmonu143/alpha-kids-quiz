import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import { registrationAccess } from "@/lib/admin-access";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  if (!(await isAdminRequest())) return NextResponse.json({ admin: false }, { headers });
  const [questions, topics, tests, passages, allowed, requests] = await Promise.all([
    prisma.question.count(), prisma.topic.count(), prisma.test.count(), prisma.readingPassage.count(),
    prisma.educatorAllowlist.findMany({
      where: { active: true }, select: { kind: true, value: true, role: true, active: true },
    }),
    prisma.educatorRegistration.findMany({ select: { email: true, role: true } }),
  ]);
  const access = registrationAccess(allowed);
  const pending = requests.filter((request) => access(request) !== request.role).length;
  return NextResponse.json({
    admin: true, questions, topics, tests, passages, pending, allowed: allowed.length,
  }, { headers });
}
