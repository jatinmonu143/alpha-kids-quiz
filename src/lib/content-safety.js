// A narrow first pass for explicit terms and contact details. Every generated
// item still requires human review, even when this filter finds nothing.
export function unsafeText(value) {
  const text = JSON.stringify(value ?? "").normalize("NFKC").toLowerCase();
  return /(?:https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:porn(?:ography)?|nudes?|sexting|suicide|self[- ]harm|kill yourself|graphic gore|fuck|shit)\b|\b(?:whatsapp|phone|call me|text me|contact me)\D{0,12}\+?\d[\d ()-]{6,})/i.test(text);
}

export function reviewModel(db, kind) {
  if (kind === "question") return db.question;
  if (kind === "passage") return db.readingPassage;
  return null;
}

export function contentFields(item) {
  const { question, optionA, optionB, optionC, optionD, correctAnswer, explanation, title, passage, questions } = item;
  return { question, optionA, optionB, optionC, optionD, correctAnswer, explanation, title, passage, questions };
}

export async function reviewItems(model, state, after) {
  const where = state === "reported" ? { reports: { isEmpty: false } } : { reviewState: state };
  const rows = await model.findMany({ where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 20,
    ...(after ? { cursor: { id: after }, skip: 1 } : {}) });
  return rows.map(row => ({
    id: row.id, subject: row.subject, grade: row.grade, revision: row.revision,
    state: row.reviewState, reports: row.reports, ...contentFields(row),
  }));
}
