import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { submissionFields, testFields, testQuestions } from "@/lib/tests";

export async function testReport(id, scope) {
  if (!scope) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const report = await prisma.testSubmission.findFirst({
    where: { id, ...scope },
    select: {
      ...submissionFields,
      test: { select: testFields },
      answers: true,
      review: true,
    },
  });
  if (!report) return NextResponse.json({ error: "Report not found." }, { status: 404 });
  return NextResponse.json(report, { headers: { "Cache-Control": "private, no-store" } });
}

export async function testResults(where) {
  const test = await prisma.test.findFirst({
    where,
    select: {
      ...testFields, accessCode: true, questionIds: true,
      submissions: {
        select: submissionFields, orderBy: { createdAt: "desc" }, take: 200,
      },
      _count: { select: { submissions: true } },
    },
  });
  if (!test) return NextResponse.json({ error: "Test not found." }, { status: 404 });
  const { questionIds, submissions, _count, ...details } = test;
  const questions = await testQuestions({ questionIds }, { preview: true });
  return NextResponse.json({
    test: details, questions, pendingReview: questions.some(q => q.reviewState !== "approved") || questions.length !== questionIds.length,
    submissions, totalSubmissions: _count.submissions,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
