import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { passageQuestions } from "@/lib/mobile-quiz";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") ? String(searchParams.get("id")).trim() : "";
    const subject = "Reading";
    const grade = Math.max(1, Math.min(12, Number(searchParams.get("grade") || 4)));

    let row;
    if (id) {
      row = await prisma.readingPassage.findUnique({ where: { id, reviewState: "approved" } });
    } else {
      const where = { subject, grade, reviewState: "approved" };
      const total = await prisma.readingPassage.count({ where });
      if (total) {
        row = await prisma.readingPassage.findFirst({
          where, skip: Math.floor(Math.random() * total), orderBy: { createdAt: "desc" },
        });
      }
    }

    if (!row) return NextResponse.json({ error: "Passage not found." }, { status: 404 });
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
      questions: passageQuestions(row),
    });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
}
