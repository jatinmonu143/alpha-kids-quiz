import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeQuestionFieldModes } from "@/lib/question-fields";

export async function GET(_req, { params }) {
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

    const ids = Array.isArray(test.questionIds) ? test.questionIds : [];
    const questions = await prisma.question.findMany({ where: { id: { in: ids } } });
    const byId = new Map(questions.map((q) => [q.id, q]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

    return NextResponse.json({
      test: {
        title: test.title,
        term: test.term,
        subject: test.subject,
        grade: test.grade,
        difficulty: test.difficulty,
      },
      questions: ordered.map((q) => ({
        id: q.id,
        question: q.question,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctAnswer: q.correctAnswer,
        ...normalizeQuestionFieldModes(q),
      })),
    });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}
