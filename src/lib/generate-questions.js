import { unsafeText } from "@/lib/content-safety";
import { aiProblem } from "@/lib/ai-errors";
import { generateJsonArrayWithAI, parseJsonFromAIText } from "@/lib/ai";
import { fallbackQuizQuestions } from "@/lib/fallback-content";
import { normalizeAndShuffleMcq } from "@/lib/mcq";

const mathRules = {
  Easy: "Use addition and subtraction only.",
  Medium: "Use multiplication and division only.",
  Hard: "Use short word problems with 1-2 steps.",
};

// Build the entire batch before saving so failed generation never leaves partial rows.
export async function generateQuestionRows({ age, grade, subject, difficulty, count, allowFallback, model, mathPractice = false }) {
  const generated = [];
  const deadline = Date.now() + 120000;
  let fallbackUsed = false;
  // Keep each provider response small, including for 21–100 question tests.
  for (let offset = 0; offset < count; offset += 20) {
    const missing = Math.min(20, count - offset);
    const prompt =
      `STUDENT PROFILE:\n\n` +
      `* Age: ${age}\n` +
      `* Grade: ${grade}\n` +
      `* Subject: ${subject}\n` +
      `* Difficulty Level: ${difficulty}\n\n` +
      (mathPractice ? `Difficulty rules: ${mathRules[difficulty]} Use age-appropriate numbers and avoid trick questions.\n\n` : "") +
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
      `Do not include markdown or any text outside the JSON array.\n\n` +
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

    let rows;
    try {
      const out = await generateJsonArrayWithAI({ prompt, model, temperature: 0.7, allowFallback, deadline });
      if (out.text) {
        const json = parseJsonFromAIText(out.text);
        if (!Array.isArray(json)) return aiProblem({ code: "AI_INVALID" });
        rows = json.slice(0, missing)
          .filter((q) => /^[a-d]$/i.test(q?.correctAnswer))
          .map((q) => ({
            ...normalizeAndShuffleMcq(q),
            explanation: String(q.explanation || "").trim(),
          }))
          .filter((q) => q.question && q.optionA && q.optionB && q.optionC && q.optionD);
      }
    } catch (err) {
      const problem = aiProblem(err);
      if (!allowFallback || !["AI_BUSY", "AI_CONFIGURATION"].includes(problem.code)) return problem;
    }
    const level = difficulty === "Mixed" ? "Easy" : difficulty;
    if (!rows && allowFallback) {
      rows = fallbackQuizQuestions({ subject, difficulty: level, count: missing });
      fallbackUsed = true;
    }
    if (rows?.length !== missing) {
      return aiProblem({ code: "AI_INVALID" });
    }
    if (unsafeText(rows)) return aiProblem({ code: "AI_UNSAFE" });
    generated.push(...rows.map((q) => ({ ...q, reviewState: "pending", subject, grade, difficulty: level })));
  }
  return { rows: generated, fallbackUsed };
}
