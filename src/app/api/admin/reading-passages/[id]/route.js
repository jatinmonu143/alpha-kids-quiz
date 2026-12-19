import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";

async function unwrapParams(params) {
  return params && typeof params.then === "function" ? await params : params;
}

function ensureModel() {
  if (!prisma?.readingPassage) {
    return NextResponse.json(
      {
        error:
          "Prisma Client is out of date (ReadingPassage model missing/old). Run `npx prisma generate` and apply migrations (`npx prisma migrate deploy`).",
      },
      { status: 500 }
    );
  }
  return null;
}

function normalizeMcq(q) {
  return {
    question: String(q?.question || "").trim(),
    optionA: String(q?.optionA || "").trim(),
    optionB: String(q?.optionB || "").trim(),
    optionC: String(q?.optionC || "").trim(),
    optionD: String(q?.optionD || "").trim(),
    correctAnswer: String(q?.correctAnswer || "A").trim().toUpperCase(),
  };
}

export async function PUT(req, { params }) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const resolvedParams = await unwrapParams(params);
    const id = resolvedParams?.id;
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const body = await req.json().catch(() => ({}));
    const title = String(body.title || "").trim();
    const passage = String(body.passage || "").trim();
    const subject = String(body.subject || "Reading").trim();
    const grade = Math.max(1, Math.min(12, Number(body.grade || 4)));
    const age = Math.max(5, Math.min(18, Number(body.age || 9)));
    const youtubeVideoId = body.youtubeVideoId ? String(body.youtubeVideoId).trim() : null;
    const youtubeCredit = body.youtubeCredit ? String(body.youtubeCredit).trim() : null;
    const youtubeCreditUrl = body.youtubeCreditUrl ? String(body.youtubeCreditUrl).trim() : null;

    const questionsRaw = Array.isArray(body.questions) ? body.questions : [];
    const questions = questionsRaw.map(normalizeMcq).filter((q) => q.question);

    if (!title || !passage) {
      return NextResponse.json({ error: "Title and passage are required." }, { status: 400 });
    }
    if (questions.length < 3 || questions.length > 5) {
      return NextResponse.json(
        { error: "Questions must be between 3 and 5 items." },
        { status: 400 }
      );
    }
    if (youtubeCreditUrl && !/^https?:\/\//i.test(youtubeCreditUrl)) {
      return NextResponse.json(
        { error: "Video credit URL must start with http:// or https://." },
        { status: 400 }
      );
    }

    const updated = await prisma.readingPassage.update({
      where: { id },
      data: {
        title,
        passage,
        subject,
        grade,
        age,
        youtubeVideoId: youtubeVideoId || null,
        youtubeCredit: youtubeCredit || null,
        youtubeCreditUrl: youtubeCreditUrl || null,
        questions,
      },
    });

    return NextResponse.json({ ok: true, passage: updated });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Update failed." }, { status: 500 });
  }
}

export async function DELETE(_req, { params }) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const resolvedParams = await unwrapParams(params);
    const id = resolvedParams?.id;
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const deleted = await prisma.readingPassage.deleteMany({ where: { id } });
    return NextResponse.json({ ok: true, deleted: deleted.count });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Delete failed." }, { status: 500 });
  }
}
