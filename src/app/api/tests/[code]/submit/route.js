import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/ratelimit";
import { trackServerEvent } from "@/lib/analytics-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics-events";

export async function POST(req, { params }) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit({
      key: `rl:test_submit:${ip}`,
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

    const resolvedParams = params && typeof params.then === "function" ? await params : params;
    const raw = resolvedParams?.code;
    const code = decodeURIComponent(
      Array.isArray(raw) ? raw.join("") : String(raw || "")
    ).trim();
    const digits = code.replace(/\D/g, "");
    if (!/^\d{8}$/.test(digits)) {
      return NextResponse.json({ error: "Invalid test code." }, { status: 400 });
    }

    const test = await prisma.test.findUnique({ where: { accessCode: digits } });
    if (!test) return NextResponse.json({ error: "Test not found." }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const name = String(body.name || "Student").trim().slice(0, 60) || "Student";
    const answers = body.answers && typeof body.answers === "object" ? body.answers : {};

    // Server-side scoring (prevents cheating and avoids client state staleness).
    const ids = Array.isArray(test.questionIds) ? test.questionIds : [];
    const questions = ids.length
      ? await prisma.question.findMany({
          where: { id: { in: ids.map((x) => String(x)) } },
          select: { id: true, correctAnswer: true },
        })
      : [];
    const byId = new Map(questions.map((q) => [q.id, (q.correctAnswer || "").toUpperCase()]));
    let score = 0;
    for (const id of ids) {
      const qid = String(id);
      const expected = byId.get(qid) || "";
      const got = String(answers[qid] || "").toUpperCase();
      if (expected && got && expected === got) score += 1;
    }
    const total = Math.max(1, ids.length || questions.length || 1);

    const submission = await prisma.testSubmission.create({
      data: {
        testId: test.id,
        name,
        score,
        total,
        answers,
      },
    });

    await trackServerEvent(ANALYTICS_EVENTS.TEST_COMPLETED, {
      score,
      total,
      percent: Math.round((score / total) * 100),
      question_count: ids.length,
    });

    return NextResponse.json({ ok: true, id: submission.id });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Submit failed." }, { status: 500 });
  }
}
