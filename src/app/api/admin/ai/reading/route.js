import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminRequest } from "@/lib/auth";
import { generateJsonArrayWithAI, parseJsonFromAIText } from "@/lib/ai";
import { fallbackReadingPassages } from "@/lib/fallback-content";
import { normalizeAndShuffleMcq } from "@/lib/mcq";

export async function POST(req) {
  try {
    if (!(await isAdminRequest()))
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const subject = String(body.subject || "Reading").trim();
    const topic = (body.topic || "The Little Cat").trim();
    const count = Math.max(1, Math.min(5, Number(body.count || 1)));
    const grade = Math.max(1, Math.min(12, Number(body.grade || 4)));
    const age = Math.max(5, Math.min(18, Number(body.age || 9)));
    const questionCount = Math.max(3, Math.min(5, Number(body.questionCount || 3)));
    const aiModel = body.aiModel ? String(body.aiModel).trim() : "";

    // Default to fallback enabled unless explicitly disabled.
    const allowFallback = body.allowFallback !== undefined ? Boolean(body.allowFallback) : true;
    const fallbackSave = async (note) => {
      if (!allowFallback) {
        return NextResponse.json(
          { error: "Missing AI API key in env vars (OPENAI_API_KEY or GEMINI_API_KEY or OPENROUTER_API_KEY)." },
          { status: 400 }
        );
      }
      const items = fallbackReadingPassages({ topic, count, questionCount });
      let created = 0;
      for (const item of items) {
        await prisma.readingPassage.create({
          data: {
            ...item,
            subject,
            grade,
            age,
            youtubeVideoId: null,
            youtubeCredit: null,
            youtubeCreditUrl: null,
          },
        });
        created += 1;
      }
      return NextResponse.json({ ok: true, created, fallbackUsed: true, ...(note ? { note } : {}) });
    };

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

    let aiText = "";
    try {
      const out = await generateJsonArrayWithAI({
        prompt,
        model: aiModel || undefined,
        temperature: 0.2,
      });
      aiText = out.text || "";
      if (!aiText) {
        return await fallbackSave("Missing AI key; saved fallback passages instead.");
      }
    } catch (err) {
      const status = err?.status || err?.response?.status;
      const message = err?.message || "AI error";
      if (status === 429 || String(message).toLowerCase().includes("quota")) {
        return await fallbackSave("AI quota exceeded; saved fallback passages instead.");
      }
      return NextResponse.json({ error: message }, { status: status || 502 });
    }

    let json = parseJsonFromAIText(aiText);
    if (!Array.isArray(json) && json && typeof json === "object") {
      // Some models wrap the array in an object like { items: [...] }.
      const wrapped =
        json.items ||
        json.passages ||
        json.results ||
        json.data ||
        json.output;
      if (Array.isArray(wrapped)) json = wrapped;
    }
    if (!Array.isArray(json)) {
      // Attempt a single "repair" pass: ask the model to reformat its own output into strict JSON.
      try {
        const repairPrompt =
          `Convert the following content into STRICT valid JSON ONLY.\n` +
          `Return ONLY a JSON array (start with [ and end with ]). No markdown, no code fences, no comments.\n` +
          `Schema:\n` +
          `[{"title":"string","passage":"string","questions":[{"question":"string","optionA":"string","optionB":"string","optionC":"string","optionD":"string","correctAnswer":"A|B|C|D"}]}]\n\n` +
          `CONTENT TO CONVERT:\n` +
          aiText;
        const repaired = await generateJsonArrayWithAI({
          prompt: repairPrompt,
          temperature: 0,
        });
        const repairedJson = parseJsonFromAIText(repaired.text || "");
        if (Array.isArray(repairedJson)) json = repairedJson;
        if (!Array.isArray(json) && repairedJson && typeof repairedJson === "object") {
          const wrapped =
            repairedJson.items ||
            repairedJson.passages ||
            repairedJson.results ||
            repairedJson.data ||
            repairedJson.output;
          if (Array.isArray(wrapped)) json = wrapped;
        }
      } catch (_) {}

      if (!Array.isArray(json)) {
        if (allowFallback) {
          return await fallbackSave("AI returned invalid JSON; saved fallback passages instead.");
        }
        const preview = String(aiText || "").slice(0, 800);
        return NextResponse.json(
          {
            error: "AI did not return JSON array.",
            ...(process.env.NODE_ENV !== "production" ? { preview } : {}),
          },
          { status: 502 }
        );
      }
    }

    let created = 0;
    for (const item of json.slice(0, count)) {
      const title = String(item.title || "").trim();
      const passage = String(item.passage || "").trim();
      const questions = Array.isArray(item.questions)
        ? item.questions.slice(0, questionCount)
        : [];

      const words = passage ? passage.trim().split(/\s+/).filter(Boolean).length : 0;
      if (!title || !passage) continue;
      if (words < 80 || words > 150) continue;
      if (questions.length !== questionCount) continue;

      const normalizedQuestions = questions
        .map((q) => normalizeAndShuffleMcq(q))
        .filter((q) => q.question && q.optionA && q.optionB && q.optionC && q.optionD);
      if (normalizedQuestions.length !== questionCount) continue;

      await prisma.readingPassage.create({
        data: {
          subject,
          grade,
          age,
          youtubeVideoId: null,
          youtubeCredit: null,
          youtubeCreditUrl: null,
          title,
          passage,
          questions: normalizedQuestions,
        },
      });
      created += 1;
    }

    if (!created) {
      return NextResponse.json({ error: "AI output was invalid. Try again." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, created });
  } catch (e) {
    return NextResponse.json(
      { error: e?.message || "Server error generating reading passages." },
      { status: 500 }
    );
  }
}
