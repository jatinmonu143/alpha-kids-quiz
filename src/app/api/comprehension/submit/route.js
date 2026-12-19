import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { todayYMD } from "@/lib/auth";
import { pruneLeaderboard } from "@/lib/leaderboard";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const name = String(body.name || "Player").trim().slice(0, 60) || "Player";
    const subject = String(body.subject || "Reading").trim();
    const parsedGrade = Number(body.grade);
    const grade = Number.isFinite(parsedGrade) && parsedGrade >= 1 && parsedGrade <= 12
      ? parsedGrade
      : undefined;
    const score = Math.max(0, Number(body.score || 0));
    const total = Math.max(1, Number(body.total || 1));
    const percent = Math.round((score / total) * 100);
    const date = todayYMD();

    await prisma.quizAttempt.create({
      data: {
        studentId: null,
        name,
        subject: `${subject} Comprehension`,
        score,
        total,
        mode: "comprehension",
        date,
      },
    });

    await prisma.leaderboard.create({
      data: { studentName: name, score: percent, subject: `${subject} Comprehension` },
    });
    await pruneLeaderboard({ subject: `${subject} Comprehension`, keep: 20 });

    await trackServerEvent(ANALYTICS_EVENTS.COMPREHENSION_COMPLETED, {
      subject,
      grade,
      score,
      total,
      percent,
      passage_id: body.passageId ? String(body.passageId) : undefined,
    });

    return NextResponse.json({ ok: true, percent });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Submit failed." }, { status: 500 });
  }
}
