import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudent, todayYMD } from "@/lib/auth";
import { normalizeQuestionFieldModes } from "@/lib/question-fields";
import { dailyProgress } from "@/lib/gamification";
import { cookies } from "next/headers";

async function getCookieStore() {
  const store = cookies();
  if (store && typeof store.then === "function") return await store;
  return store;
}

export async function GET(req) {
  try {
    const student = await getCurrentStudent();
    if (!student && req?.url && new URL(req.url).searchParams.get("mobile") === "1") {
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    }
    const date = todayYMD();
    const store = await getCookieStore();
    const guestDone = store.get(`daily_done_${date}`)?.value;
    const guestPrev = Number(store.get(`daily_score_${date}`)?.value || 0);

    const existingAttempt = student
      ? await prisma.quizAttempt.findFirst({
          where: { studentId: student.id, mode: "daily", date },
          orderBy: { createdAt: "desc" },
        })
      : null;

    // Create daily challenge if missing.
    let challenge = await prisma.dailyChallenge.findUnique({ where: { date } });
    if (!challenge) {
      const all = await prisma.question.findMany({
        where: { reviewState: "approved" }, take: 50,
        orderBy: { createdAt: "desc" },
      });
      const pick = [...all].sort(() => Math.random() - 0.5).slice(0, 5);
      if (pick.length < 5) {
        return NextResponse.json(
          { error: "Not enough questions in DB. Add at least 5 in Admin." },
          { status: 400 }
        );
      }

      challenge = await prisma.dailyChallenge.upsert({
        where: { date },
        update: { subject: "Mixed" },
        create: {
          date,
          subject: "Mixed",
          questionIds: pick.map((q) => q.id),
        },
      });
    }

    const ids = Array.isArray(challenge.questionIds) ? challenge.questionIds : [];
    const qs = await prisma.question.findMany({ where: { reviewState: "approved", id: { in: ids } } });
    const byId = new Map(qs.map((q) => [q.id, q]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

    return NextResponse.json({
      date,
      prevTotal: existingAttempt?.total ?? null,
      ...(student ? await dailyProgress(student.id, date) : {}),
      attempted: student ? Boolean(existingAttempt) : Boolean(guestDone),
      prevScore: student ? existingAttempt?.score || 0 : guestPrev,
      questions: ordered.map((q) => ({
        id: q.id,
        subject: q.subject,
        grade: q.grade,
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
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Server error loading daily challenge." },
      { status: 500 }
    );
  }
}
