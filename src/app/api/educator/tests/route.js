import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getEducatorSession, todayYMD } from "@/lib/auth";
import { generateUniqueTestCode } from "@/lib/tests";
import { generateJsonArrayWithAI, parseJsonFromAIText } from "@/lib/ai";
import { fallbackQuizQuestions } from "@/lib/fallback-content";
import { normalizeAndShuffleMcq } from "@/lib/mcq";

const DAILY_AI_LIMIT = 100;

function ensureModel() {
  if (!prisma?.test || !prisma?.question || !prisma?.testSubmission || !prisma?.educatorDailyUsage) {
    return NextResponse.json(
      {
        error:
          "Prisma Client is out of date (missing Test or EducatorDailyUsage models). Run `npx prisma generate` and apply migrations (`npx prisma migrate deploy`).",
      },
      { status: 500 }
    );
  }
  return null;
}

async function getDailyUsage({ email, date }) {
  const usage = await prisma.educatorDailyUsage.findUnique({
    where: { email_date: { email, date } },
  });
  const used = usage?.aiQuestions || 0;
  return { used, remaining: Math.max(0, DAILY_AI_LIMIT - used) };
}

async function recordDailyUsage({ email, role, date, count }) {
  if (!count) return;
  await prisma.educatorDailyUsage.upsert({
    where: { email_date: { email, date } },
    update: { aiQuestions: { increment: count }, role },
    create: { email, role, date, aiQuestions: count },
  });
}

export async function POST(req) {
  try {
    const educator = await getEducatorSession();
    if (!educator)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const modelErr = ensureModel();
    if (modelErr) return modelErr;
    const dailyDate = todayYMD();

    const body = await req.json().catch(() => ({}));
    const term = String(body.term || "1st Term").trim();
    const title = String(body.title || "Term Test").trim();
    const subject = String(body.subject || "Math").trim();
    const grade = Math.max(1, Math.min(12, Number(body.grade || 4)));
    const difficulty = String(body.difficulty || "Mixed").trim();
    const count = Math.max(5, Math.min(100, Number(body.count || 10)));
    const age = Math.max(5, Math.min(18, Number(body.age || 9)));
    const autoGenerate = Boolean(body.autoGenerate);
    const forceGenerate = Boolean(body.forceGenerate);
    const allowFallback = body.allowFallback !== undefined ? Boolean(body.allowFallback) : true;
    const aiModel = body.aiModel ? String(body.aiModel).trim() : "";
    const questionIdsRaw = Array.isArray(body.questionIds) ? body.questionIds : null;
    const questionIds = questionIdsRaw
      ? questionIdsRaw.map((x) => String(x).trim()).filter(Boolean)
      : null;

    const where =
      difficulty === "Mixed"
        ? { subject, grade }
        : { subject, grade, difficulty };

    // Manual mode: if questionIds are provided, create test using exactly those questions (no AI).
    if (questionIds && questionIds.length) {
      const uniqueIds = Array.from(new Set(questionIds));
      if (uniqueIds.length < 5) {
        return NextResponse.json({ error: "Select at least 5 questions." }, { status: 400 });
      }
      if (uniqueIds.length > 100) {
        return NextResponse.json({ error: "You can select at most 100 questions." }, { status: 400 });
      }

      const qs = await prisma.question.findMany({
        where: { id: { in: uniqueIds } },
        select: { id: true, subject: true, grade: true, difficulty: true },
      });
      const byId = new Map(qs.map((q) => [q.id, q]));
      const missingIds = uniqueIds.filter((id) => !byId.has(id));
      if (missingIds.length) {
        return NextResponse.json({ error: "Some selected questions were not found." }, { status: 400 });
      }

      // Validate questions match the selected test filters.
      const expectedDifficulty = difficulty === "Mixed" ? null : difficulty;
      const bad = qs.find(
        (q) =>
          q.subject !== subject ||
          Number(q.grade) !== Number(grade) ||
          (expectedDifficulty && q.difficulty !== expectedDifficulty)
      );
      if (bad) {
        return NextResponse.json(
          {
            error:
              "Selected questions must match the test filters (subject, grade, difficulty). Update the test filters or re-select questions.",
          },
          { status: 400 }
        );
      }

      const accessCode = await generateUniqueTestCode();
      const test = await prisma.test.create({
        data: {
          term,
          title,
          subject,
          grade,
          difficulty,
          accessCode,
          questionIds: uniqueIds,
        },
      });
      return NextResponse.json({ ok: true, id: test.id, accessCode: test.accessCode });
    }

    let pool = await prisma.question.findMany({
      where,
      take: 200,
      orderBy: { createdAt: "desc" },
    });

    // Optional: auto-generate questions (missing only, or full count if forceGenerate).
    if (autoGenerate && (forceGenerate || pool.length < count)) {
      const need = forceGenerate ? count : count - pool.length;
      const missing = Math.max(0, Math.min(20, need));
      if (missing > 0) {
        const daily = await getDailyUsage({ email: educator.email, date: dailyDate });
        if (daily.remaining < missing) {
          return NextResponse.json(
            {
              error: `Daily AI question limit reached. Remaining today: ${daily.remaining}.`,
            },
            { status: 429 }
          );
        }

        const prompt =
          `STUDENT PROFILE:\n\n` +
          `* Age: ${age}\n` +
          `* Grade: ${grade}\n` +
          `* Subject: ${subject}\n` +
          `* Difficulty Level: ${difficulty}\n\n` +
          `LEARNING OBJECTIVE:\n\n` +
          `* Focus on conceptual understanding, not rote memorization\n` +
          `* Align questions with modern school standards (CBSE/ICSE level)\n` +
          `* Encourage thinking, reasoning, and real-life application\n\n` +
          `TASK:\n` +
          `Generate exactly ${missing} high-quality multiple-choice questions (MCQs)\n\n` +
          `Each question must:\n\n` +
          `* Be age-appropriate and grade-aligned\n` +
          `* Be clear, engaging, and easy to understand\n` +
          `* Test understanding, not just recall\n` +
          `* Include real-life or relatable examples where possible\n\n` +
          `OPTIONS RULES:\n\n` +
          `* Each question must have exactly 4 options (A, B, C, D)\n` +
          `* Only ONE correct answer\n` +
          `* Incorrect options must be plausible (based on common mistakes)\n` +
          `* Avoid silly or obviously wrong answers\n\n` +
          `ANSWER DISTRIBUTION RULE (STRICT):\n\n` +
          `* The "correctAnswer" value MUST be one of: "A", "B", "C", "D"\n` +
          `* Answers MUST be well distributed across all questions\n` +
          `* DO NOT keep the same answer repeatedly (e.g., not all "A")\n` +
          `* Avoid predictable patterns (like A, B, C, D in order)\n` +
          `* No option should dominate significantly\n\n` +
          `LANGUAGE RULES:\n\n` +
          `* Use simple, clear, and short sentences\n` +
          `* Avoid complex vocabulary beyond the student's grade level\n` +
          `* Avoid negative phrasing like "NOT" or "EXCEPT"\n` +
          `* Keep tone friendly and engaging\n\n` +
          `QUALITY CHECK:\n\n` +
          `* No repeated questions\n` +
          `* No repeated options\n` +
          `* No ambiguous or multiple-correct answers\n` +
          `* Ensure factual accuracy\n\n` +
          `OUTPUT FORMAT (STRICT):\n` +
          `Return ONLY a valid JSON array.\n` +
          `Do NOT include markdown, explanations, or extra text.\n\n` +
          `Each item must strictly follow this format:\n` +
          `{\n` +
          `"question": "string",\n` +
          `"optionA": "string",\n` +
          `"optionB": "string",\n` +
          `"optionC": "string",\n` +
          `"optionD": "string",\n` +
          `"correctAnswer": "A | B | C | D",\n` +
          `"explanation": "Short and simple reason why the correct answer is right"\n` +
          `}`;

        let aiText = "";
        let createdCount = 0;
        let fallbackUsed = false;
        try {
          const out = await generateJsonArrayWithAI({ prompt, model: aiModel || undefined, temperature: 0.7 });
          aiText = out.text || "";
        } catch (err) {
          const status = err?.status || err?.response?.status;
          const message = err?.message || "AI error";
          if (allowFallback && (status === 429 || String(message).toLowerCase().includes("quota"))) {
            const rows = fallbackQuizQuestions({
              subject,
              difficulty: difficulty === "Mixed" ? "Easy" : difficulty,
              count: missing,
            }).map((q) => ({ ...q, grade }));
            const created = await prisma.question.createMany({ data: rows });
            createdCount = created?.count || rows.length;
            fallbackUsed = true;
            aiText = "";
          } else {
            return NextResponse.json({ error: message }, { status: status || 502 });
          }
        }

        if (!aiText) {
          if (!allowFallback) {
            return NextResponse.json(
              { error: "Missing AI API key in env vars (OPENAI_API_KEY or GEMINI_API_KEY or OPENROUTER_API_KEY)." },
              { status: 400 }
            );
          }
          if (!fallbackUsed) {
            const rows = fallbackQuizQuestions({
              subject,
              difficulty: difficulty === "Mixed" ? "Easy" : difficulty,
              count: missing,
            }).map((q) => ({ ...q, grade }));
            const created = await prisma.question.createMany({ data: rows });
            createdCount = created?.count || rows.length;
          }
        } else {
          const json = parseJsonFromAIText(aiText);
          if (!Array.isArray(json)) {
            return NextResponse.json(
              { error: "AI did not return JSON array. Try again." },
              { status: 502 }
            );
          }

          const rows = json
            .slice(0, missing)
            .map((q) => normalizeAndShuffleMcq(q))
            .map((q) => ({
              subject,
              grade,
              difficulty: difficulty === "Mixed" ? "Easy" : difficulty,
              ...q,
            }))
            .filter((q) => q.question && q.optionA && q.optionB && q.optionC && q.optionD);

          if (rows.length) {
            const created = await prisma.question.createMany({ data: rows });
            createdCount = created?.count || rows.length;
          }
        }

        if (createdCount > 0) {
          await recordDailyUsage({
            email: educator.email,
            role: educator.role,
            date: dailyDate,
            count: createdCount,
          });
        }
      }

      // Reload pool after generation.
      pool = await prisma.question.findMany({
        where,
        take: 200,
        orderBy: { createdAt: "desc" },
      });
    }

    const pick = [...pool].sort(() => Math.random() - 0.5).slice(0, count);
    if (pick.length < count) {
      return NextResponse.json(
        {
          error: `Not enough questions for ${subject} Grade ${grade} (${difficulty}). Need ${count}, found ${pick.length}.`,
        },
        { status: 400 }
      );
    }

    const accessCode = await generateUniqueTestCode();
    const test = await prisma.test.create({
      data: {
        term,
        title,
        subject,
        grade,
        difficulty,
        accessCode,
        questionIds: pick.map((q) => q.id),
      },
    });

    return NextResponse.json({ ok: true, id: test.id, accessCode: test.accessCode });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error creating test." }, { status: 500 });
  }
}
