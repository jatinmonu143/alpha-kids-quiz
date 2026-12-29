import { aiFailure, trackBatch } from "@/lib/ai-errors";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";
import { generateQuestionRows } from "@/lib/generate-questions";
import { SUBJECT_PICKER_OPTIONS } from "@/lib/game";

export async function POST(req) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const { subject = "Math", difficulty = "Easy", allowFallback = true } = body ?? {};
  const count = Number(body?.count ?? 5);
  const grade = Number(body?.grade ?? 4);
  const age = Number(body?.age ?? 9);
  if (!body || !SUBJECT_PICKER_OPTIONS.some((s) => s.id === subject) ||
      !["Easy", "Medium", "Hard"].includes(difficulty) || ![count, age, grade].every(Number.isInteger) ||
      count < 1 || count > 100 || age < 5 || age > 18 || grade < 1 || grade > 12) {
    return NextResponse.json({ error: "Invalid question settings." }, { status: 400 });
  }

  const batch = await generateQuestionRows({
    subject, difficulty, count, grade, age, allowFallback: allowFallback === true,
    model: typeof body.aiModel === "string" ? body.aiModel.trim() || undefined : undefined,
  });
  if (batch.error) return aiFailure(batch, "admin");
  const created = await prisma.question.createMany({ data: batch.rows });
  await trackBatch(batch.fallbackUsed, "admin");
  return NextResponse.json({ ok: true, created: created.count, fallbackUsed: batch.fallbackUsed });
}
