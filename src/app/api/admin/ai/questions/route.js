import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";
import { generateJsonArrayWithAI, parseJsonFromAIText } from "@/lib/ai";
import { fallbackQuizQuestions } from "@/lib/fallback-content";
import { normalizeAndShuffleMcq } from "@/lib/mcq";

export async function POST(req) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const subject = (body.subject || "Math").trim();
    const difficulty = (body.difficulty || "Easy").trim();
    const count = Math.max(1, Math.min(100, Number(body.count || 5)));
    const grade = Math.max(1, Math.min(12, Number(body.grade || 4)));
    const age = Math.max(5, Math.min(18, Number(body.age || 9)));
    const aiModel = body.aiModel ? String(body.aiModel).trim() : "";

    // Default to fallback enabled unless explicitly disabled.
    const allowFallback = body.allowFallback !== undefined ? Boolean(body.allowFallback) : true;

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
      `Generate exactly ${count} high-quality multiple-choice questions (MCQs)\n\n` +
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
      `}\n\n` +
      `Important: Our app will ignore extra keys, but still include "explanation" in the JSON output.`;

    let aiText = "";
    try {
      const out = await generateJsonArrayWithAI({ prompt, model: aiModel || undefined, temperature: 0.7 });
      aiText = out.text || "";
      if (!aiText)
        throw new Error(
          "Missing AI API key in env vars (OPENAI_API_KEY or GEMINI_API_KEY or OPENROUTER_API_KEY)."
        );
    } catch (err) {
      const status = err?.status || err?.response?.status;
      const message = err?.message || "AI error";
      if (allowFallback && (status === 429 || String(message).toLowerCase().includes("quota"))) {
        const rows = fallbackQuizQuestions({ subject, difficulty, count }).map((q) => ({
          ...q,
          grade,
        }));
        const created = await prisma.question.createMany({ data: rows });
        return NextResponse.json({
          ok: true,
          created: created.count,
          fallbackUsed: true,
          note: "AI quota exceeded; saved fallback questions instead.",
        });
      }
      if (allowFallback && String(message).toLowerCase().includes("missing ai api key")) {
        const rows = fallbackQuizQuestions({ subject, difficulty, count }).map((q) => ({
          ...q,
          grade,
        }));
        const created = await prisma.question.createMany({ data: rows });
        return NextResponse.json({
          ok: true,
          created: created.count,
          fallbackUsed: true,
          note: "Missing AI key; saved fallback questions instead.",
        });
      }
      return NextResponse.json({ error: message }, { status: status || 502 });
    }

    const json = parseJsonFromAIText(aiText);
    if (!Array.isArray(json)) {
      return NextResponse.json(
        { error: "AI did not return JSON array. Try again." },
        { status: 502 }
      );
    }

    const rows = json
      .slice(0, count)
      .map((q) => normalizeAndShuffleMcq(q))
      .map((q) => ({ subject, grade, difficulty, ...q }))
      .filter((q) => q.question && q.optionA && q.optionB && q.optionC && q.optionD);

    if (!rows.length) {
      return NextResponse.json({ error: "AI output was empty/invalid." }, { status: 502 });
    }

    const created = await prisma.question.createMany({ data: rows });
    return NextResponse.json({ ok: true, created: created.count });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Server error generating questions." },
      { status: 500 }
    );
  }
}
