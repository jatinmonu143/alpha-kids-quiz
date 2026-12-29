import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const subject = String(searchParams.get("subject") || "Math").trim();
    const gradeRaw = searchParams.get("grade");
    const grade = gradeRaw ? Math.max(1, Math.min(12, Number(gradeRaw))) : null;
    const count = Math.max(1, Math.min(25, Number(searchParams.get("count") || 10)));

    const where = { subject, reviewState: "approved" };
    if (grade) where.grade = grade;

    // DB-agnostic random pick: take recent pool, then shuffle in memory.
    const pool = await prisma.question.findMany({
      where,
      take: 250,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        question: true,
        optionA: true,
        optionB: true,
        optionC: true,
        optionD: true,
        correctAnswer: true,
      },
    });

    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, count);
    if (shuffled.length < Math.min(5, count)) {
      return NextResponse.json(
        { error: `Not enough questions found for ${subject}${grade ? ` Grade ${grade}` : ""}.` },
        { status: 404 }
      );
    }

    return NextResponse.json({ questions: shuffled });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}

