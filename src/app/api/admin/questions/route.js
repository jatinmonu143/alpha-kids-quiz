import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";
import { normalizeQuestionFieldModes } from "@/lib/question-fields";

async function requireAdmin() {
  if (!(await isAdminRequest())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

export async function GET() {
  try {
    const denied = await requireAdmin();
    if (denied) return denied;
    const questions = await prisma.question.findMany({
      orderBy: { createdAt: "desc" },
      include: { topic: true },
    });
    return NextResponse.json({ questions });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Server error loading questions." },
      { status: 500 }
    );
  }
}

export async function POST(req) {
  try {
    const denied = await requireAdmin();
    if (denied) return denied;
    const body = await req.json().catch(() => ({}));
    const fieldModes = normalizeQuestionFieldModes(body);

    const created = await prisma.question.create({
      data: {
        subject: body.subject || "Math",
        grade: Math.max(1, Math.min(12, Number(body.grade || 4))),
        difficulty: body.difficulty || "Easy",
        question: body.question || "",
        optionA: body.optionA || "",
        optionB: body.optionB || "",
        optionC: body.optionC || "",
        optionD: body.optionD || "",
        correctAnswer: (body.correctAnswer || "A").toUpperCase(),
        explanation: body.explanation ? String(body.explanation) : null,
        topicId: body.topicId ? String(body.topicId) : null,
        ...fieldModes,
      },
    });
    return NextResponse.json({ ok: true, question: created });
  } catch (e) {
    const msg = String(e?.message || "Save failed.");
    const lower = msg.toLowerCase();
    const migrationHint =
      (lower.includes("explanation") ||
        lower.includes("questionmode") ||
        lower.includes("optionamode") ||
        lower.includes("optionbmode") ||
        lower.includes("optioncmode") ||
        lower.includes("optiondmode") ||
        lower.includes("explanationmode")) &&
      (lower.includes("does not exist") ||
        lower.includes("unknown column") ||
        lower.includes("no such column"));
    return NextResponse.json(
      {
        error: migrationHint
          ? 'Database is missing one or more question field columns. Run `npx prisma migrate dev` (local) or `npx prisma migrate deploy` (prod).'
          : msg,
      },
      { status: 500 }
    );
  }
}

export async function PUT(req) {
  try {
    const denied = await requireAdmin();
    if (denied) return denied;
    const body = await req.json().catch(() => ({}));
    if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const fieldModes = normalizeQuestionFieldModes(body);

    const updated = await prisma.question.update({
      where: { id: body.id },
      data: {
        subject: body.subject || "Math",
        grade: Math.max(1, Math.min(12, Number(body.grade || 4))),
        difficulty: body.difficulty || "Easy",
        question: body.question || "",
        optionA: body.optionA || "",
        optionB: body.optionB || "",
        optionC: body.optionC || "",
        optionD: body.optionD || "",
        correctAnswer: (body.correctAnswer || "A").toUpperCase(),
        explanation: body.explanation ? String(body.explanation) : null,
        topicId: body.topicId ? String(body.topicId) : null,
        ...fieldModes,
      },
    });
    return NextResponse.json({ ok: true, question: updated });
  } catch (e) {
    const msg = String(e?.message || "Save failed.");
    const lower = msg.toLowerCase();
    const migrationHint =
      (lower.includes("explanation") ||
        lower.includes("questionmode") ||
        lower.includes("optionamode") ||
        lower.includes("optionbmode") ||
        lower.includes("optioncmode") ||
        lower.includes("optiondmode") ||
        lower.includes("explanationmode")) &&
      (lower.includes("does not exist") ||
        lower.includes("unknown column") ||
        lower.includes("no such column"));
    return NextResponse.json(
      {
        error: migrationHint
          ? 'Database is missing one or more question field columns. Run `npx prisma migrate dev` (local) or `npx prisma migrate deploy` (prod).'
          : msg,
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req) {
  try {
    const denied = await requireAdmin();
    if (denied) return denied;
    const body = await req.json().catch(() => ({}));
    if (!body.id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    await prisma.question.delete({ where: { id: body.id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Delete failed." },
      { status: 500 }
    );
  }
}
