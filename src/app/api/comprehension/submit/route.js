import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStudent, todayYMD } from "@/lib/auth";
import { recordAttempt } from "@/lib/gamification";
import { gradeAnswers, passageQuestions, validRound } from "@/lib/mobile-quiz";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const mobile = body.attemptId !== undefined || Array.isArray(body.answers);
    const student = await getCurrentStudent();
    if (mobile && !student) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    if (typeof body.passageId !== "string" || (mobile && !validRound(body))) {
      return NextResponse.json({ error: "Invalid passage attempt." }, { status: 400 });
    }
    const row = await prisma.readingPassage.findUnique({ where: { id: body.passageId, reviewState: "approved" } });
    if (!row) return NextResponse.json({ error: "Passage not found." }, { status: 404 });
    const questions = passageQuestions(row);
    // The web player sends an object keyed by question ID and omits timeouts.
    const answers = mobile ? body.answers : questions.map(({ id }) => ({
      id, selected: body.answers?.[id] || null,
    }));
    const graded = gradeAnswers(answers, questions);
    if (!graded || (mobile && body.grade !== row.grade)) {
      return NextResponse.json({ error: "Invalid passage answers." }, { status: 400 });
    }

    const name = student?.name || String(body.name || "Player").trim().slice(0, 60) || "Player";
    const saved = await recordAttempt({
      student, name, subject: "Reading Comprehension", mode: "comprehension",
      date: todayYMD(), ...graded, attemptId: body.attemptId,
    });
    if (!saved.replay) {
      await trackServerEvent(ANALYTICS_EVENTS.COMPREHENSION_COMPLETED, {
        subject: "Reading", grade: row.grade, ...graded, percent: saved.percent, passage_id: row.id,
      });
    }
    return NextResponse.json({ ok: true, ...saved });
  } catch {
    return NextResponse.json({ error: "Submit failed." }, { status: 500 });
  }
}
