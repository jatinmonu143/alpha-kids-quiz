import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeQuestionFieldModes } from "@/lib/question-fields";
import { SUBJECT_PICKER_OPTIONS } from "@/lib/game";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const subject = (searchParams.get("subject") || "Math").trim();
    const gradeParam = searchParams.get("grade");
    const grade = gradeParam ? Math.max(1, Math.min(12, Number(gradeParam))) : null;
    const limit = Math.max(1, Math.min(25, Number(searchParams.get("limit") || 5)));

    const questions = await prisma.question.findMany({
      where: { reviewState: "approved", subject, ...(grade && { grade }) },
      take: limit,
      orderBy: { createdAt: "desc" },
    });

    if (!questions.length) {
      if (searchParams.get("suggest") === "1") {
        const available = await prisma.question.groupBy({
          by: ["subject", "grade"],
          where: { reviewState: "approved", subject: { in: SUBJECT_PICKER_OPTIONS.map((s) => s.id) } },
          orderBy: [{ grade: "asc" }, { subject: "asc" }],
        });
        const distance = (item) => (subject === item.subject ? 0 : 12) +
          Math.abs(item.grade - (grade || 1));
        available.sort((a, b) => distance(a) - distance(b));
        return NextResponse.json({ questions: [], available: available.slice(0, 4) });
      }
      return NextResponse.json(
        { error: `No questions found for ${subject}. Add some in Admin.` },
        { status: 404 }
      );
    }

    // Small shuffle so the first N aren't always newest.
    const shuffled = [...questions].sort(() => Math.random() - 0.5);
    return NextResponse.json({
      questions: shuffled.map((q) => ({
        id: q.id,
        subject: q.subject,
        difficulty: q.difficulty,
        question: q.question,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        ...normalizeQuestionFieldModes(q),
      })),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Server error fetching questions." },
      { status: 500 }
    );
  }
}
