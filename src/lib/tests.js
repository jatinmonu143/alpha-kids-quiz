import { normalizeQuestionFieldModes } from "@/lib/question-fields";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";

export async function generateUniqueTestCode() {
  // 8-digit numeric code, unpredictable (crypto-backed) and unique (DB constraint).
  for (let i = 0; i < 20; i += 1) {
    const num = crypto.randomInt(0, 100_000_000);
    const code = String(num).padStart(8, "0");
    const existing = await prisma.test.findUnique({ where: { accessCode: code } });
    if (!existing) return code;
  }
  throw new Error("Failed to generate a unique test code. Try again.");
}


export const testFields = {
  title: true, term: true, subject: true, grade: true, difficulty: true,
};

export const submissionFields = {
  id: true, name: true, score: true, total: true, createdAt: true,
};

export async function testQuestions(test, { forPlay = false, preview = false } = {}) {
  const ids = Array.isArray(test.questionIds) ? test.questionIds : [];
  const questions = await prisma.question.findMany({
    where: { id: { in: ids }, ...(!preview && { reviewState: "approved" }) },
    select: {
      ...(preview && { reviewState: true }), id: true, question: true, questionMode: true,
      optionA: true, optionAMode: true, optionB: true, optionBMode: true,
      optionC: true, optionCMode: true, optionD: true, optionDMode: true,
      correctAnswer: !forPlay, explanation: !forPlay, explanationMode: !forPlay,
    },
  });
  const byId = new Map(questions.map((q) => [q.id, q]));
  return ids.map((id) => byId.get(id)).filter(Boolean).map((q) => ({
    id: q.id,
    ...(preview && { reviewState: q.reviewState }),
    question: q.question,
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD,
    ...displayModes(q, forPlay),
    ...(!forPlay && { correctAnswer: q.correctAnswer.toUpperCase(), explanation: q.explanation || "" }),
  }));
}

function displayModes(question, forPlay) {
  const modes = normalizeQuestionFieldModes(question);
  if (forPlay) delete modes.explanationMode;
  return modes;
}

// One lookup for the whole page, including repeated questions across tests.
export async function testList(tests) {
  const ids = [...new Set(tests.flatMap(t => t.questionIds))];
  const questions = ids.length ? await prisma.question.findMany({
    where: { id: { in: ids }, reviewState: "approved" }, select: { id: true },
  }) : [];
  const approved = new Set(questions.map(q => q.id));
  return tests.map(({ questionIds, _count, ...test }) => ({
    ...test, questionCount: questionIds.length, submissions: _count.submissions,
    pendingReview: !questionIds.length || questionIds.some(id => !approved.has(id)),
  }));
}
