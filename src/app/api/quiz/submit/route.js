import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudent, todayYMD } from "@/lib/auth";
import { gradeMobileQuiz } from "@/lib/mobile-quiz";
import { recordAttempt } from "@/lib/gamification";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const student = await getCurrentStudent();
    const mobile = body.answers !== undefined || body.attemptId !== undefined;
    if (mobile && !student) {
      return NextResponse.json({ error: "Sign in again to save this quiz." }, { status: 401 });
    }
    const graded = mobile ? await gradeMobileQuiz(body, prisma.question) : null;
    if (mobile && !graded) {
      return NextResponse.json({ error: "Invalid quiz answers." }, { status: 400 });
    }
    const rawName = String(body.name || "").trim();
    const subject = (body.subject || "Math").trim();
    const score = graded?.score ?? Math.max(0, Number(body.score || 0));
    const total = graded?.total ?? Math.max(1, Number(body.total || 1));
    const mode = "quiz";
    if (!Number.isSafeInteger(score) || !Number.isSafeInteger(total) || score > total || total > 25) {
      return NextResponse.json({ error: "Invalid score." }, { status: 400 });
    }
    const parsedGrade = Number(body.grade);
    const grade =
      Number.isFinite(parsedGrade) && parsedGrade >= 1 && parsedGrade <= 12 ? parsedGrade : undefined;
    const parsedGoal = Number(body.goal);
    const goal = Number.isFinite(parsedGoal) && parsedGoal > 0 ? parsedGoal : undefined;
    const date = todayYMD();
    const percent = Math.round((score / total) * 100);

    const name = (student?.name || rawName).trim().slice(0, 60);
    if (!name) {
      return NextResponse.json(
        { error: "Student Name is required." },
        { status: 400 }
      );
    }

    const saved = await recordAttempt({
      student, name, subject, score, total, mode, date, attemptId: body.attemptId,
    });
    if (saved.replay) return NextResponse.json({ ok: true, ...saved });

    await trackServerEvent(ANALYTICS_EVENTS.QUIZ_COMPLETED, {
      subject,
      score,
      total,
      percent,
      grade,
      goal,
      goal_met: goal ? score >= goal : undefined,
      leaderboard_eligible: percent >= 70,
      mode,
    });

    return NextResponse.json({ ok: true, ...saved });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Server error submitting quiz." },
      { status: 500 }
    );
  }
}
