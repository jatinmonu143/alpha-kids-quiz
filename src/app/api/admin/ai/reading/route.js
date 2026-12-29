import { unsafeText } from "@/lib/content-safety";
import { aiFailure, aiProblem, trackBatch } from "@/lib/ai-errors";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";
import { generateJsonArrayWithAI, parseJsonFromAIText } from "@/lib/ai";
import { fallbackReadingPassages } from "@/lib/fallback-content";
import { normalizeAndShuffleMcq } from "@/lib/mcq";

import { readingQuestion } from "@/lib/admin-reading";

const unavailable = () => aiFailure(aiProblem({ code: "AI_INVALID" }), "reading");

function itemsFrom(text) {
  try {
    const data = parseJsonFromAIText(text);
    if (Array.isArray(data)) return data;
    return [data?.items, data?.passages, data?.results, data?.data, data?.output].find(Array.isArray);
  } catch {
    return null;
  }
}

export async function POST(req) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const topic = String(body?.topic || "").trim() || "The Little Cat";
  const grade = Number(body?.grade ?? 4);
  const age = Number(body?.age ?? 9);
  const count = Number(body?.count ?? 1);
  const questionCount = Number(body?.questionCount ?? 3);
  if (!body || ![age, grade, count, questionCount].every(Number.isInteger) ||
      age < 5 || age > 18 || grade < 1 || grade > 12 || count < 1 || count > 5 ||
      questionCount < 3 || questionCount > 5 || topic.length > 200) {
    return NextResponse.json({ error: "Invalid reading settings." }, { status: 400 });
  }
  if (unsafeText(topic)) return aiFailure(aiProblem({ code: "AI_UNSAFE" }), "reading");
  const subject = "Reading";
  const model = typeof body.aiModel === "string" ? body.aiModel.trim() || undefined : undefined;
  const save = async (items, fallbackUsed) => {
    if (unsafeText(items)) return aiFailure(aiProblem({ code: "AI_UNSAFE" }), "reading");
    const data = items.map((item) => ({ ...item, subject, grade, age, reviewState: "pending" }));
    const result = await prisma.readingPassage.createMany({ data });
    await trackBatch(fallbackUsed, "reading");
    return NextResponse.json({ ok: true, created: result.count, fallbackUsed });
  };
  const options = { allowFallback: body.allowFallback !== false, deadline: Date.now() + 120000 };
  const fallback = () => body.allowFallback === false ? unavailable()
    : save(fallbackReadingPassages({ topic, count, questionCount }), true);

  try {
    const prompt =
      `You create short reading passages and comprehension questions for kids.\n` +
      `STUDENT PROFILE:\n` +
      `- Age: ${age}\n` +
      `- Grade: ${grade}\n\n` +
      `- Subject: ${subject}\n\n` +
      `TOPIC: "${topic}" (match the subject when possible)\n` +
      `Create exactly ${count} items.\n\n` +
      `RULES:\n` +
      `- Title: short (2-6 words)\n` +
      `- Passage: 80-150 words, simple vocabulary for Grade ${grade}\n` +
      `- Questions: exactly ${questionCount} comprehension MCQs per passage, each with 4 options (A-D) and exactly 1 correct answer\n` +
      `- Questions must be answerable ONLY from the passage\n` +
      `- Avoid tricky negatives and ambiguity\n\n` +
      `OUTPUT FORMAT (STRICT):\n` +
      `Return ONLY a valid JSON array. No markdown. No code fences. No extra text.\n` +
      `[{"title":"...","passage":"...","questions":[{"question":"...","optionA":"...","optionB":"...","optionC":"...","optionD":"...","correctAnswer":"D"}]}]`;

    const out = await generateJsonArrayWithAI({ prompt, model, temperature: 0.2, ...options });
    const aiText = out.text || "";
    if (!aiText) return fallback();
    let items = itemsFrom(aiText);
    if (!items) {
      const repairPrompt =
        `Convert the following content into STRICT valid JSON ONLY.\n` +
        `Return ONLY a JSON array (start with [ and end with ]). No markdown, no code fences, no comments.\n` +
        `Schema:\n` +
        `[{"title":"string","passage":"string","questions":[{"question":"string","optionA":"string","optionB":"string","optionC":"string","optionD":"string","correctAnswer":"A|B|C|D"}]}]\n\n` +
        `CONTENT TO CONVERT:\n` +
        aiText;
      const repaired = await generateJsonArrayWithAI({ prompt: repairPrompt, model, temperature: 0, ...options });
      items = itemsFrom(repaired.text);
    }
    if (!items) return fallback();

    const rows = [];
    for (const item of items.slice(0, count)) {
      const title = String(item?.title || "").trim();
      const passage = String(item?.passage || "").trim();
      const words = passage.split(/\s+/).length;
      if (!title || words < 80 || words > 150 || !Array.isArray(item?.questions)) return unavailable();
      const questions = item.questions.slice(0, questionCount).map(readingQuestion);
      if (questions.length !== questionCount || questions.some((q) => !q)) return unavailable();
      rows.push({ title, passage, questions: questions.map(normalizeAndShuffleMcq) });
    }
    if (rows.length !== count) return unavailable();
    return save(rows, false);
  } catch (e) {
    const problem = aiProblem(e);
    if (options.allowFallback && ["AI_BUSY", "AI_CONFIGURATION"].includes(problem.code)) return fallback();
    return aiFailure(problem, "reading");
  }
}
