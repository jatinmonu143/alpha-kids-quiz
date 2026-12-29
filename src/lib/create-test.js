import { unsafeText } from "@/lib/content-safety";
import { aiFailure, trackBatch } from "@/lib/ai-errors";
import { NextResponse } from "next/server";
import { todayYMD } from "@/lib/auth";
import { generateUniqueTestCode } from "@/lib/tests";
import { generateQuestionRows } from "@/lib/generate-questions";
import { prisma } from "@/lib/prisma";

const DAILY_AI_LIMIT = 100;

export async function getDailyUsage({ email, date }) {
  const usage = await prisma.educatorDailyUsage.findUnique({
    where: { email_date: { email, date } },
  });
  const used = usage?.aiQuestions || 0;
  return { used, remaining: Math.max(0, DAILY_AI_LIMIT - used) };
}

class DailyLimitError extends Error {}

export function testSettings(body) {
  const term = String(body.term ?? "1st Term").trim();
  const title = String(body.title ?? "Term Test").trim();
  const subject = String(body.subject ?? "Math").trim();
  const grade = Number(body.grade ?? 4);
  const difficulty = String(body.difficulty ?? "Mixed").trim();
  if (!title || title.length > 80 || unsafeText(title) || !Number.isInteger(grade) || grade < 1 || grade > 12 ||
      !["1st Term", "2nd Term", "3rd Term", "Final Term"].includes(term) ||
      !["Math", "Science", "Social Science", "Grammar"].includes(subject) ||
      !["Mixed", "Easy", "Medium", "Hard"].includes(difficulty)) return null;
  return { term, title, subject, grade, difficulty };
}

function filters({ subject, grade, difficulty }) {
  return { subject, grade, ...(difficulty === "Mixed" ? {} : { difficulty }) };
}

export async function validateSelection(ids, settings) {
  if (!Array.isArray(ids) || ids.length < 5 || ids.length > 100 ||
      new Set(ids).size !== ids.length || ids.some((id) => typeof id !== "string" || !id.trim())) {
    return "Select 5 to 100 distinct questions.";
  }
  const questions = await prisma.question.findMany({
    where: { ...filters(settings), reviewState: "approved", id: { in: ids } }, select: { id: true },
  });
  return questions.length === ids.length ? null : "Some questions are missing or do not match the test settings.";
}

const failure = (error, status = 400) => NextResponse.json({ error }, { status });

// The route authenticates the caller. Ownership and quotas only come from the verified session.
export async function createTest(req, educator) {
  try {
    const body = await req.json().catch(() => null);
    if (unsafeText(body?.title)) return NextResponse.json({ code: "CONTENT_SAFETY", error: "Remove contact details or unsafe text from the title." }, { status: 400 });
    const settings = body && testSettings(body);
    if (!settings) return failure("Check the test settings.");
    const base = { ...settings, creatorEmail: educator?.email ?? null };
    if (body.questionIds !== undefined) {
      const error = await validateSelection(body.questionIds, settings);
      if (error) return failure(error);
      const accessCode = await generateUniqueTestCode();
      const test = await prisma.test.create({ data: { ...base, accessCode, questionIds: body.questionIds } });
      return NextResponse.json({ ok: true, id: test.id, accessCode: test.accessCode });
    }

    const count = Number(body.count ?? 10);
    const age = Number(body.age ?? 9);
    if (!Number.isInteger(count) || count < 5 || count > 100 ||
        !Number.isInteger(age) || age < 5 || age > 18) return failure("Check the question count and age.");

    const pool = body.forceGenerate ? [] : await prisma.question.findMany({
      where: { ...filters(settings), reviewState: "approved" }, select: { id: true }, take: 200, orderBy: { createdAt: "desc" },
    });
    const need = count - pool.length;
    const dailyDate = todayYMD();
    let batch = { rows: [], fallbackUsed: false };
    if (need > 0) {
      if (!body.autoGenerate && !body.forceGenerate) return failure(`Need ${count} questions, found ${pool.length}.`);
      if (educator) {
        const daily = await getDailyUsage({ email: educator.email, date: dailyDate });
        if (daily.remaining < need) return failure(`Daily AI question limit reached. Remaining today: ${daily.remaining}.`, 429);
      }
      batch = await generateQuestionRows({
        ...settings, age, count: need, allowFallback: body.allowFallback !== false,
        model: !educator && typeof body.aiModel === "string" ? body.aiModel.trim() || undefined : undefined,
      });
      if (batch.error) return aiFailure(batch, educator ? "educator" : "admin");
    }

    const accessCode = await generateUniqueTestCode();
    const test = await prisma.$transaction(async (tx) => {
      if (batch.rows.length && educator) {
        const { email, role } = educator;
        const usage = await tx.educatorDailyUsage.upsert({
          where: { email_date: { email, date: dailyDate } },
          update: { aiQuestions: { increment: batch.rows.length }, role },
          create: { email, role, date: dailyDate, aiQuestions: batch.rows.length },
        });
        if (usage.aiQuestions > DAILY_AI_LIMIT) throw new DailyLimitError();
      }
      if (batch.rows.length) {
        const created = await tx.question.createManyAndReturn({ data: batch.rows, select: { id: true } });
        pool.push(...created);
      }
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return tx.test.create({
        data: { ...base, accessCode, questionIds: pool.slice(0, count).map((q) => q.id) },
      });
    });
    if (batch.rows.length) await trackBatch(batch.fallbackUsed, educator ? "educator" : "admin");
    return NextResponse.json({ ok: true, id: test.id, accessCode: test.accessCode, pendingReview: batch.rows.length > 0, fallbackUsed: batch.fallbackUsed });
  } catch (e) {
    if (e instanceof DailyLimitError) return failure("Daily AI question limit reached.", 429);
    return failure("Unable to create the test.", 500);
  }
}
