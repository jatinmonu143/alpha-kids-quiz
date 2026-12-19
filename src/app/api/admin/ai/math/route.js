import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";
import { generateJsonArrayWithAI, parseJsonFromAIText } from "@/lib/ai";
import { fallbackMathQuestions } from "@/lib/fallback-content";
import { normalizeAndShuffleMcq } from "@/lib/mcq";

export async function POST(req) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const difficulty = (body.difficulty || "Easy").trim();
    const count = Math.max(1, Math.min(100, Number(body.count || 5)));
    const grade = Math.max(1, Math.min(12, Number(body.grade || 4)));
    const age = Math.max(5, Math.min(18, Number(body.age || 9)));

    // Default to fallback enabled unless explicitly disabled.
    const allowFallback = body.allowFallback !== undefined ? Boolean(body.allowFallback) : true;
    const fallbackSave = async (note) => {
      if (!allowFallback) {
        return NextResponse.json(
          { error: "Missing AI API key in env vars (OPENAI_API_KEY or GEMINI_API_KEY or OPENROUTER_API_KEY)." },
          { status: 400 }
        );
      }
      const rows = fallbackMathQuestions({ difficulty, count }).map((q) => ({ ...q, grade }));
      const created = await prisma.question.createMany({ data: rows });
      return NextResponse.json({ ok: true, created: created.count, fallbackUsed: true, ...(note ? { note } : {}) });
    };

    const rules =
      difficulty === "Easy"
        ? "Use addition and subtraction only."
        : difficulty === "Medium"
          ? "Use multiplication and division."
          : "Use short word problems with 1-2 steps.";

    const prompt =
      `You create math MCQs for kids.\n` +
      `STUDENT PROFILE:\n` +
      `- Age: ${age}\n` +
      `- Grade: ${grade}\n` +
      `- Subject: Math\n` +
      `- Difficulty: ${difficulty}\n\n` +
      `TASK:\n` +
      `Create exactly ${count} multiple-choice math questions.\n` +
      `Difficulty rules: ${rules}\n` +
      `Use age-appropriate numbers and clear wording for Grade ${grade}.\n` +
      `Avoid trick questions and avoid ambiguous answers.\n\n` +
      `OUTPUT FORMAT (STRICT):\n` +
      `Return ONLY valid JSON array. No markdown.\n` +
      `Each item must be:\n` +
      `{ "question": "string", "optionA": "string", "optionB": "string", "optionC": "string", "optionD": "string", "correctAnswer": "C" }.\n` +
      `correctAnswer must be one of: "A","B","C","D" and should be MIXED across questions.`;

    let aiText = "";
    try {
      const out = await generateJsonArrayWithAI({ prompt, temperature: 0.7 });
      aiText = out.text || "";
      if (!aiText) return await fallbackSave("Missing AI key; saved fallback math questions instead.");
    } catch (err) {
      const status = err?.status || err?.response?.status;
      const message = err?.message || "AI error";
      if (allowFallback && (status === 429 || String(message).toLowerCase().includes("quota"))) {
        return await fallbackSave("AI quota exceeded; saved fallback math questions instead.");
      }
      return NextResponse.json({ error: message }, { status: status || 502 });
    }

    const json = parseJsonFromAIText(aiText);
    if (!Array.isArray(json)) {
      return NextResponse.json({ error: "AI did not return JSON array." }, { status: 502 });
    }

    const rows = json
      .slice(0, count)
      .map((q) => normalizeAndShuffleMcq(q))
      .map((q) => ({ subject: "Math", grade, difficulty, ...q }))
      .filter((q) => q.question && q.optionA && q.optionB && q.optionC && q.optionD);

    if (!rows.length) return NextResponse.json({ error: "AI output invalid." }, { status: 502 });
    const created = await prisma.question.createMany({ data: rows });
    return NextResponse.json({ ok: true, created: created.count });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Server error generating math questions." },
      { status: 500 }
    );
  }
}
