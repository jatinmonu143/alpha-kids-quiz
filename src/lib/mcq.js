function shuffle(array) {
  // Fisher-Yates (in-place)
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = array[i];
    array[i] = array[j];
    array[j] = tmp;
  }
  return array;
}

/**
 * Normalizes a MCQ payload and shuffles options so the correct answer
 * is not always the same letter. Recomputes correctAnswer accordingly.
 *
 * Input shape: { question, optionA, optionB, optionC, optionD, correctAnswer }
 * Output shape: same keys, with correctAnswer in A/B/C/D.
 */
export function normalizeAndShuffleMcq(raw) {
  const question = String(raw?.question || "").trim();

  const optionA = String(raw?.optionA || "").trim();
  const optionB = String(raw?.optionB || "").trim();
  const optionC = String(raw?.optionC || "").trim();
  const optionD = String(raw?.optionD || "").trim();

  let correctAnswer = String(raw?.correctAnswer || "A")
    .trim()
    .toUpperCase()
    .slice(0, 1);
  if (!["A", "B", "C", "D"].includes(correctAnswer)) correctAnswer = "A";

  const base = [
    { key: "A", text: optionA, isCorrect: correctAnswer === "A" },
    { key: "B", text: optionB, isCorrect: correctAnswer === "B" },
    { key: "C", text: optionC, isCorrect: correctAnswer === "C" },
    { key: "D", text: optionD, isCorrect: correctAnswer === "D" },
  ];

  // If correctAnswer was missing/invalid, treat optionA as correct.
  if (!base.some((o) => o.isCorrect)) base[0].isCorrect = true;

  shuffle(base);

  const correctIdx = base.findIndex((o) => o.isCorrect);
  const correctKey = ["A", "B", "C", "D"][Math.max(0, correctIdx)] || "A";

  return {
    question,
    optionA: base[0]?.text || "",
    optionB: base[1]?.text || "",
    optionC: base[2]?.text || "",
    optionD: base[3]?.text || "",
    correctAnswer: correctKey,
  };
}

