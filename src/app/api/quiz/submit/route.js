import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudent, todayYMD } from "@/lib/auth";
import { computeLevel } from "@/lib/game";
import { awardBadgesForStudent } from "@/lib/gamification";
import { pruneLeaderboard } from "@/lib/leaderboard";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export async function POST(req) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit({
      key: `rl:quiz_submit:${ip}`,
      limit: 20,
      windowSeconds: 5 * 60,
    });
    if (!rl.allowed) {
      const retryAfter = Math.max(1, Math.ceil((rl.reset - Date.now()) / 1000));
      return NextResponse.json(
        { error: "Too many submissions. Please wait and try again.", retryAfterSeconds: retryAfter },
        { status: 429, headers: { "Retry-After": String(retryAfter) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawName = String(body.name || "").trim();
    const subject = (body.subject || "Math").trim();
    const score = Math.max(0, Number(body.score || 0));
    const total = Math.max(1, Number(body.total || 1));
    const mode = body.mode === "daily" ? "daily" : "quiz";
    const parsedGrade = Number(body.grade);
    const grade =
      Number.isFinite(parsedGrade) && parsedGrade >= 1 && parsedGrade <= 12 ? parsedGrade : undefined;
    const parsedGoal = Number(body.goal);
    const goal = Number.isFinite(parsedGoal) && parsedGoal > 0 ? parsedGoal : undefined;
    const date = todayYMD();
    const percent = Math.round((score / total) * 100);

    const student = await getCurrentStudent();
    const name = (student?.name || rawName).trim().slice(0, 60);
    if (!name) {
      return NextResponse.json(
        { error: "Student Name is required." },
        { status: 400 }
      );
    }

    await prisma.quizAttempt.create({
      data: {
        studentId: student?.id || null,
        name,
        subject,
        score,
        total,
        mode,
        date,
      },
    });

    if (percent >= 70) {
      await prisma.leaderboard.create({
        data: { studentName: name, score: percent, subject },
      });
      await pruneLeaderboard({ subject, keep: 20 });
    }

    if (student) {
      const starsEarned = score * 10;
      const newStars = student.stars + starsEarned;
      const newLevel = computeLevel(newStars);
      await prisma.student.update({
        where: { id: student.id },
        data: { stars: newStars, level: newLevel },
      });
      await awardBadgesForStudent({ studentId: student.id, subject, percent });
    }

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

    return NextResponse.json({ ok: true, percent });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Server error submitting quiz." },
      { status: 500 }
    );
  }
}
