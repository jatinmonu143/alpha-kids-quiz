import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudent, todayYMD } from "@/lib/auth";
import { recordAttempt, dailyProgress } from "@/lib/gamification";
import { gradeAnswers, validRound } from "@/lib/mobile-quiz";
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
    const student = await getCurrentStudent();
    const date = todayYMD();

    const body = await req.json().catch(() => ({}));
    const mobile = body.attemptId !== undefined || body.answers !== undefined;
    const grade = Number(body.grade);
    let score = Number(body.score ?? 0);
    let total = Number(body.total ?? 5);
    if (mobile) {
      if (!student) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
      if (body.date !== date) {
        return NextResponse.json({ error: "Challenge expired." }, { status: 409 });
      }
      if (!validRound(body)) return NextResponse.json({ error: "Invalid round." }, { status: 400 });
      const challenge = await prisma.dailyChallenge.findUnique({ where: { date } });
      const ids = challenge?.questionIds;
      const rows = Array.isArray(ids) ? await prisma.question.findMany({
        where: { reviewState: "approved", id: { in: ids }, grade }, select: { id: true, correctAnswer: true },
      }) : [];
      const graded = gradeAnswers(body.answers, rows);
      if (!graded) return NextResponse.json({ error: "Invalid daily answers." }, { status: 400 });
      ({ score, total } = graded);
    }
    if (!Number.isInteger(score) || !Number.isInteger(total) || total < 1 || total > 5 || score < 0 || score > total) {
      return NextResponse.json({ error: "Invalid score." }, { status: 400 });
    }
    if (!student) {
      const store = await getCookieStore();
      if (store.get(`daily_done_${date}`)?.value) {
        return NextResponse.json({ error: "Already attempted today." }, { status: 409 });
      }
    }
    const name = student?.name || String(body.name || "Player").trim().slice(0, 60) || "Player";
    const saved = await recordAttempt({
      student, name, subject: "Mixed", score, total, mode: "daily", date, attemptId: body.attemptId,
    });
    if (saved.conflict) return NextResponse.json({ error: "Already attempted today." }, { status: 409 });
    if (!saved.replay) {
      await trackServerEvent(ANALYTICS_EVENTS.DAILY_CHALLENGE_COMPLETED, {
        score, total, percent: saved.percent, grade, is_guest: !student, stars_earned: saved.starsEarned,
      });
    }
    if (!student) {
      const res = NextResponse.json({ ok: true, ...saved, guest: true });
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

      return res;
    }
    return NextResponse.json({ ok: true, ...saved, ...await dailyProgress(student.id, date) });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Server error submitting daily challenge." },
      { status: 500 }
    );
  }
}
