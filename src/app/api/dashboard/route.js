import { NextResponse } from "next/server";
import { getCurrentStudent } from "@/lib/auth";
import { quizCertificate, studentRewards } from "@/lib/gamification";
import { submissionFields, testFields } from "@/lib/tests";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const student = await getCurrentStudent();
  if (!student) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const [rewards, attempts, tests] = await Promise.all([
    studentRewards(student),
    prisma.quizAttempt.findMany({
      where: { studentId: student.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        name: true, subject: true, mode: true, score: true, total: true,
        date: true, createdAt: true,
      },
    }),
    prisma.testSubmission.findMany({
      where: { studentId: student.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { ...submissionFields, test: { select: testFields } },
    }),
  ]);
  return NextResponse.json({
    name: student.name,
    ...rewards,
    tests,
    attempts: attempts.map((a) => ({
      subject: a.subject, mode: a.mode, score: a.score, total: a.total,
      createdAt: a.createdAt, certificate: quizCertificate(a),
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
