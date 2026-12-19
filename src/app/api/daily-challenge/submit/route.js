import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudent, todayYMD } from "@/lib/auth";
import { computeLevel } from "@/lib/game";
import { awardBadgesForStudent } from "@/lib/gamification";
import { pruneLeaderboard } from "@/lib/leaderboard";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";
import { cookies } from "next/headers";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

async function getCookieStore() {
  const store = cookies();
  if (store && typeof store.then === "function") return await store;
  return store;
}

export async function POST(req) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit({
      key: `rl:daily_submit:${ip}`,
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

    const student = await getCurrentStudent();
    const date = todayYMD();

    const body = await req.json().catch(() => ({}));
    const score = Math.max(0, Number(body.score || 0));
    const total = Math.max(1, Number(body.total || 5));
    const parsedGrade = Number(body.grade);
    const grade = Number.isFinite(parsedGrade) && parsedGrade >= 1 && parsedGrade <= 12
      ? parsedGrade
      : undefined;
    const percent = Math.round((score / total) * 100);

    const store = await getCookieStore();
    if (!student) {
      const already = store.get(`daily_done_${date}`)?.value;
      if (already) {
        return NextResponse.json({ error: "Already attempted today." }, { status: 409 });
      }
      const name = String(body.name || "Player").trim().slice(0, 60) || "Player";

      await prisma.quizAttempt.create({
        data: {
          studentId: null,
          name,
          subject: "Mixed",
          score,
          total,
          mode: "daily",
          date,
        },
      });

      await prisma.leaderboard.create({
        data: { studentName: name, score: percent, subject: "Daily Challenge" },
      });
      await pruneLeaderboard({ subject: "Daily Challenge", keep: 20 });

      const res = NextResponse.json({ ok: true, percent, starsEarned: 0, guest: true });
      // One attempt per browser per day.
      res.cookies.set(`daily_done_${date}`, "1", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 2,
      });
      res.cookies.set(`daily_score_${date}`, String(score), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 2,
      });

      await trackServerEvent(ANALYTICS_EVENTS.DAILY_CHALLENGE_COMPLETED, {
        score,
        total,
        percent,
        grade,
        is_guest: true,
        stars_earned: 0,
      });
      return res;
    }

    const existingAttempt = await prisma.quizAttempt.findFirst({
      where: { studentId: student.id, mode: "daily", date },
    });
    if (existingAttempt) {
      return NextResponse.json({ error: "Already attempted today." }, { status: 409 });
    }

    await prisma.quizAttempt.create({
      data: {
        studentId: student.id,
        name: student.name,
        subject: "Mixed",
        score,
        total,
        mode: "daily",
        date,
      },
    });

    await prisma.leaderboard.create({
      data: { studentName: student.name, score: percent, subject: "Daily Challenge" },
    });
    await pruneLeaderboard({ subject: "Daily Challenge", keep: 20 });

    // Stars + level.
    const starsEarned = score * 10;
    const newStars = student.stars + starsEarned;
    const newLevel = computeLevel(newStars);
    await prisma.student.update({
      where: { id: student.id },
      data: { stars: newStars, level: newLevel },
    });

    await awardBadgesForStudent({ studentId: student.id, subject: "Daily Challenge", percent });

    await trackServerEvent(ANALYTICS_EVENTS.DAILY_CHALLENGE_COMPLETED, {
      score,
      total,
      percent,
      grade,
      is_guest: false,
      stars_earned: starsEarned,
    });

    return NextResponse.json({ ok: true, percent, starsEarned });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Server error submitting daily challenge." },
      { status: 500 }
    );
  }
}
