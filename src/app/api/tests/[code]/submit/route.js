import { NextResponse } from "next/server";
import { getCurrentStudent } from "@/lib/auth";
import { testQuestions } from "@/lib/tests";
import { prisma } from "@/lib/prisma";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

// Guests receive only their score. A signed-in student's own saved answers
// can be reviewed after a complete submission, including on a network retry.
function gradedResult({ id, studentId, score, total, review }, complete) {
  return NextResponse.json({
    ok: true, id, score, total, ...(studentId && complete && { review }),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req, { params }) {
  try {
    const resolvedParams = params && typeof params.then === "function" ? await params : params;
    const raw = resolvedParams?.code;
    const code = decodeURIComponent(
      Array.isArray(raw) ? raw.join("") : String(raw || "")
    ).trim();
    const digits = code.replace(/\D/g, "");
    if (!/^\d{8}$/.test(digits)) {
      return NextResponse.json({ error: "Invalid test code." }, { status: 400 });
    }

    const test = await prisma.test.findUnique({ where: { accessCode: digits } });
    if (!test) return NextResponse.json({ error: "Test not found." }, { status: 404 });

    const body = await req.json().catch(() => null);
    if (!body?.answers || typeof body.answers !== "object" || Array.isArray(body.answers) ||
        (body.attemptId !== undefined && (typeof body.attemptId !== "string" || !/^[a-f0-9]{32}$/.test(body.attemptId)))) {
      return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
    }
    const student = await getCurrentStudent();
    if (body.studentId && body.studentId !== student?.id) {
      return NextResponse.json({ error: "Sign in again." }, { status: 401 });
    }
    const name = String(student?.parentEmail ? student.name : body.name || student?.name || "Student").trim().slice(0, 60) || "Student";
    const questions = await testQuestions(test);
    const total = questions.length;
    const ids = new Set(questions.map((q) => q.id));
    const keys = Object.keys(body.answers);
    // Older web clients omit skipped questions. New attempts send null for timeouts.
    if (!total || total !== test.questionIds.length || keys.some((key) => !ids.has(key)) ||
        (body.attemptId && keys.length !== total)) {
      return NextResponse.json({ error: "Test changed. Please rejoin." }, { status: 409 });
    }
    const answers = {};
    let score = 0;
    for (const q of questions) {
      const answer = body.answers[q.id] ?? null;
      if (answer !== null && (typeof answer !== "string" || !/^[a-d]$/i.test(answer))) {
        return NextResponse.json({ error: "Invalid answer." }, { status: 400 });
      }
      answers[q.id] = answer?.toUpperCase() ?? null;
      if (answers[q.id] === q.correctAnswer) score++;
    }

    // Snapshot questions so later question bank edits do not change a graded review.
    const data = { testId: test.id, studentId: student?.id ?? null, name, score, total, answers, review: questions };
    let id;
    if (body.attemptId) {
      id = `mobile-test-${test.id}-${body.attemptId}`;
      const result = await prisma.testSubmission.createMany({ data: [{ ...data, id }], skipDuplicates: true });
      if (!result.count) {
        const saved = await prisma.testSubmission.findUniqueOrThrow({ where: { id } });
        if (saved.studentId !== data.studentId || saved.name !== name || saved.total !== total ||
            questions.some((q) => saved.answers[q.id] !== answers[q.id])) {
          return NextResponse.json({ error: "Different submission already saved." }, { status: 409 });
        }
        return gradedResult(saved, true);
      }
    } else {
      ({ id } = await prisma.testSubmission.create({ data }));
    }
    await trackServerEvent(ANALYTICS_EVENTS.TEST_COMPLETED, {
      score, total, percent: Math.round((score / total) * 100), question_count: total,
    });
    return gradedResult({ id, ...data }, keys.length === total);
  } catch {
    return NextResponse.json({ error: "Submit failed." }, { status: 500 });
  }
}
