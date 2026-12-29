import { contentFields, unsafeText } from "@/lib/content-safety";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest, todayYMD } from "@/lib/auth";
import { normalizeQuestionFieldModes } from "@/lib/question-fields";

const error = (message, status) => NextResponse.json({ error: message }, { status });
const unauthorized = () => error("Unauthorized", 401);
const headers = { "Cache-Control": "private, no-store" };

export async function GET(req) {
  if (!(await isAdminRequest())) return unauthorized();
  const params = new URL(req.url).searchParams;
  const options = { orderBy: [{ createdAt: "desc" }, { id: "desc" }], include: { topic: true } };
  // The web editor still requests the complete bank. Mobile requests one page.
  if (!params.has("page")) {
    return NextResponse.json({ questions: await prisma.question.findMany(options) }, { headers });
  }
  const page = Number(params.get("page"));
  const grade = Number(params.get("grade"));
  const subject = params.get("subject");
  const difficulty = params.get("difficulty");
  const search = params.get("search")?.trim().slice(0, 200);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
      !Number.isInteger(grade) || grade < 0 || grade > 12) return error("Invalid filters.", 400);
  const where = {
    ...(subject && { subject }),
    ...(grade && { grade }),
    ...(difficulty && { difficulty }),
    ...(search && { question: { contains: search, mode: "insensitive" } }),
  };
  const pageSize = 15;
  const total = await prisma.question.count({ where });
  const current = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
  const questions = await prisma.question.findMany({
    ...options, where, skip: (current - 1) * pageSize, take: pageSize,
  });
  return NextResponse.json({ questions, total, page: current, pageSize }, { headers });
}

async function save(req, edit) {
  if (!(await isAdminRequest())) return unauthorized();
  const body = await req.json().catch(() => null);
  if (!body || (edit && (typeof body.id !== "string" || !body.id))) return error("Invalid question.", 400);
  const fields = ["question", "optionA", "optionB", "optionC", "optionD"];
  const grade = Number(body.grade ?? 4);
  const subject = String(body.subject || "Math").trim();
  const difficulty = String(body.difficulty || "Easy").trim();
  const correctAnswer = String(body.correctAnswer || "").toUpperCase();
  if (fields.some((key) => typeof body[key] !== "string" || !body[key].trim()) ||
      !/^[A-D]$/.test(correctAnswer) || !Number.isInteger(grade) || grade < 1 || grade > 12 ||
      !subject || !difficulty) return error("Check the question, grade, four options and answer.", 400);
  const topicId = body.topicId ? String(body.topicId) : null;
  if (topicId && !(await prisma.topic.findFirst({ where: { id: topicId, subject, grade }, select: { id: true } }))) {
    return error("The topic must match the subject and grade.", 400);
  }
  // The web test editor only submits the question and options. Keep optional metadata it omitted.
  const fieldModes = normalizeQuestionFieldModes(body);
  const data = {
    ...Object.fromEntries(fields.map((key) => [key, body[key].trim()])),
    subject, grade, difficulty, correctAnswer,
    ...(!edit || "topicId" in body ? { topicId } : {}),
    ...(!edit || "explanation" in body ? { explanation: String(body.explanation || "").trim() || null } : {}),
    ...Object.fromEntries(Object.entries(fieldModes).filter(([key]) => !edit || key in body)),
  };
  if (unsafeText(contentFields(data))) return NextResponse.json({ code: "CONTENT_SAFETY", error: "Remove unsafe text or contact information." }, { status: 400 });
  try {
    const question = edit
      ? await prisma.question.update({ where: { id: body.id }, data: { ...data, revision: { increment: 1 } } })
      : await prisma.question.create({ data });
    return NextResponse.json({ ok: true, question });
  } catch (e) {
    return e.code === "P2025" ? error("Question not found.", 404) : error("Unable to save question.", 500);
  }
}

export const POST = (req) => save(req, false);
export const PUT = (req) => save(req, true);

export async function DELETE(req) {
  if (!(await isAdminRequest())) return unauthorized();
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== "string" || !body.id) return error("Missing id.", 400);
  const questionIds = { array_contains: [body.id] };
  const [test, daily] = await Promise.all([
    prisma.test.findFirst({ where: { questionIds }, select: { id: true } }),
    prisma.dailyChallenge.findFirst({ where: { questionIds, date: { gte: todayYMD() } }, select: { id: true } }),
  ]);
  if (test || daily) return error("This question is in a test or active daily challenge.", 409);
  const result = await prisma.question.deleteMany({ where: { id: body.id } });
  if (!result.count) return error("Question not found.", 404);
  return NextResponse.json({ ok: true });
}
