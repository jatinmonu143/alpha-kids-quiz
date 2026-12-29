import { normalizeQuestionFieldModes } from "@/lib/question-fields";

// A timeout is an explicit null. Require exactly one answer for each question
// in the selected passage or today's grade, even when the device reports 100%.
export function gradeAnswers(answers, rows) {
  if (!Array.isArray(answers) || !rows.length || answers.length !== rows.length) return null;
  const keys = new Map(rows.map((row) => [row.id, String(row.correctAnswer).trim().toUpperCase()]));
  let score = 0;
  for (const answer of answers) {
    if (!keys.has(answer?.id) || ![null, "A", "B", "C", "D"].includes(answer.selected)) return null;
    if (keys.get(answer.id) === answer.selected) score++;
    keys.delete(answer.id);
  }
  return { score, total: rows.length };
}

export function validRound({ grade, attemptId, answers }) {
  return typeof attemptId === "string" && /^[a-f0-9]{32}$/.test(attemptId) &&
    Number.isInteger(grade) && grade >= 1 && grade <= 12 &&
    Array.isArray(answers) && answers.length > 0 &&
    answers.every((a) => typeof a?.id === "string" && a.id);
}

export async function gradeMobileQuiz(body, questionModel) {
  const { subject, grade, answers } = body;
  if (!validRound(body) || answers.length > 25 || typeof subject !== "string" || !subject.trim()) return null;
  const rows = await questionModel.findMany({
    where: { reviewState: "approved", id: { in: answers.map((a) => a.id) }, subject, grade },
    select: { id: true, correctAnswer: true },
  });
  return gradeAnswers(answers, rows);
}

// Reading questions are embedded JSON. Use the same synthetic IDs at load and submit.
export function passageQuestions(row) {
  const questions = Array.isArray(row.questions) ? row.questions : [];
  return questions.map((q, i) => ({
    id: String(q.id || `${row.id}_${i}`),
    question: String(q.question || "").trim(),
    optionA: String(q.optionA || "").trim(),
    optionB: String(q.optionB || "").trim(),
    optionC: String(q.optionC || "").trim(),
    optionD: String(q.optionD || "").trim(),
    correctAnswer: String(q.correctAnswer || "A").trim().toUpperCase(),
    explanation: String(q.explanation || "").trim(),
    ...normalizeQuestionFieldModes(q),
  }));
}
