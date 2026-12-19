import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";

async function unwrapParams(params) {
  return params && typeof params.then === "function" ? await params : params;
}

function ensureModel() {
  if (!prisma?.test || !prisma?.question) {
    return NextResponse.json(
      {
        error:
          "Prisma Client is out of date (Test models missing). Run `npx prisma generate` and apply migrations (`npx prisma migrate deploy`).",
      },
      { status: 500 }
    );
  }
  return null;
}

export async function GET(req, { params }) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;

    const resolvedParams = await unwrapParams(params);
    const id = resolvedParams?.id;
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const test = await prisma.test.findUnique({ where: { id } });
    if (!test) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { searchParams } = new URL(req.url);
    const includeQuestions = searchParams.get("includeQuestions") === "1";

    if (!includeQuestions) return NextResponse.json({ test });

    const ids = Array.isArray(test.questionIds) ? test.questionIds : [];
    const questions = await prisma.question.findMany({ where: { id: { in: ids } } });
    const byId = new Map(questions.map((q) => [q.id, q]));
    const ordered = ids.map((qid) => byId.get(qid)).filter(Boolean);

    // Provide a pool of questions for picking/replacing.
    const where =
      test.difficulty === "Mixed"
        ? { subject: test.subject, grade: test.grade }
        : { subject: test.subject, grade: test.grade, difficulty: test.difficulty };
    const pool = await prisma.question.findMany({
      where,
      take: 200,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ test, questions: ordered, pool });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error." }, { status: 500 });
  }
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
    const term = String(body.term || "").trim();
    const title = String(body.title || "").trim();
    const subject = String(body.subject || "").trim();
    const grade = Math.max(1, Math.min(12, Number(body.grade || 4)));
    const difficulty = String(body.difficulty || "Mixed").trim();

    const questionIds = Array.isArray(body.questionIds) ? body.questionIds : null;
    const cleanedIds = questionIds
      ? questionIds.map((x) => String(x).trim()).filter(Boolean)
      : null;

    const updated = await prisma.test.update({
      where: { id },
      data: {
        ...(term ? { term } : {}),
        ...(title ? { title } : {}),
        ...(subject ? { subject } : {}),
        grade,
        difficulty,
        ...(cleanedIds ? { questionIds: cleanedIds } : {}),
      },
    });

    return NextResponse.json({ ok: true, test: updated });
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
    // Idempotent delete: avoid Prisma P2025 ("record not found") if already deleted.
    const deleted = await prisma.test.deleteMany({ where: { id } });
    return NextResponse.json({ ok: true, deleted: deleted.count });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Delete failed." }, { status: 500 });
  }
}
