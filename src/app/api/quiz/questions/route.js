import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeQuestionFieldModes } from "@/lib/question-fields";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const subject = (searchParams.get("subject") || "Math").trim();
    const gradeParam = searchParams.get("grade");
    const grade = gradeParam ? Math.max(1, Math.min(12, Number(gradeParam))) : null;
    const limit = Math.max(1, Math.min(25, Number(searchParams.get("limit") || 5)));

    const questions = await prisma.question.findMany({
      where: grade ? { subject, grade } : { subject },
      take: limit,
      orderBy: { createdAt: "desc" },
    });

    if (!questions.length) {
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
