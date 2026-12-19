import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeQuestionFieldModes } from "@/lib/question-fields";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") ? String(searchParams.get("id")).trim() : "";
    const subject = "Reading";
    const grade = Math.max(1, Math.min(12, Number(searchParams.get("grade") || 4)));

    if (id) {
      const row = await prisma.readingPassage.findUnique({ where: { id } });
      if (!row) return NextResponse.json({ error: "Passage not found." }, { status: 404 });
      const questions = Array.isArray(row.questions) ? row.questions : [];
      return NextResponse.json({
        passage: {
          id: row.id,
          title: row.title,
          passage: row.passage,
          subject: row.subject,
          grade: row.grade,
          age: row.age,
          youtubeVideoId: row.youtubeVideoId || null,
          youtubeCredit: row.youtubeCredit || null,
          youtubeCreditUrl: row.youtubeCreditUrl || null,
        },
        questions: questions.map((q, i) => ({
          id: q.id || `${row.id}_${i}`,
          question: String(q.question || "").trim(),
          optionA: String(q.optionA || "").trim(),
          optionB: String(q.optionB || "").trim(),
          optionC: String(q.optionC || "").trim(),
          optionD: String(q.optionD || "").trim(),
          correctAnswer: String(q.correctAnswer || "A").trim().toUpperCase(),
          ...normalizeQuestionFieldModes(q),
        })),
      });
    }

    const where = { subject, grade };

    const total = await prisma.readingPassage.count({ where });
    if (!total) {
      return NextResponse.json(
        { error: `No passages found for ${subject} Grade ${grade}. Generate some in Admin → AI Reading.` },
        { status: 404 }
      );
    }

    // Random-ish pick without DB-specific random().
    const skip = Math.floor(Math.random() * total);
    const row = await prisma.readingPassage.findFirst({
      where,
      skip,
      orderBy: { createdAt: "desc" },
    });

    if (!row) return NextResponse.json({ error: "No passage found." }, { status: 404 });
    const questions = Array.isArray(row.questions) ? row.questions : [];

    return NextResponse.json({
      passage: {
        id: row.id,
        title: row.title,
        passage: row.passage,
        subject: row.subject,
        grade: row.grade,
        age: row.age,
        youtubeVideoId: row.youtubeVideoId || null,
        youtubeCredit: row.youtubeCredit || null,
        youtubeCreditUrl: row.youtubeCreditUrl || null,
      },
      questions: questions.map((q, i) => ({
        id: q.id || `${row.id}_${i}`,
        question: String(q.question || "").trim(),
        optionA: String(q.optionA || "").trim(),
        optionB: String(q.optionB || "").trim(),
        optionC: String(q.optionC || "").trim(),
        optionD: String(q.optionD || "").trim(),
        correctAnswer: String(q.correctAnswer || "A").trim().toUpperCase(),
        ...normalizeQuestionFieldModes(q),
      })),
    });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}
