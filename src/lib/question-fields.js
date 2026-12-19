export const QUESTION_FIELD_MODES = {
  TEXT: "text",
  INLINE: "inline",
  BLOCK: "block",
  MIXED: "mixed",
};

export const QUESTION_FIELD_MODE_LABELS = {
  [QUESTION_FIELD_MODES.TEXT]: "Text",
  [QUESTION_FIELD_MODES.INLINE]: "Inline Formula",
  [QUESTION_FIELD_MODES.BLOCK]: "Block Formula",
  [QUESTION_FIELD_MODES.MIXED]: "Mixed",
};

const QUESTION_FIELD_MODE_ALIASES = {
  text: QUESTION_FIELD_MODES.TEXT,
  "plain text": QUESTION_FIELD_MODES.TEXT,
  plain: QUESTION_FIELD_MODES.TEXT,
  inline: QUESTION_FIELD_MODES.INLINE,
  "inline formula": QUESTION_FIELD_MODES.INLINE,
  "inline math": QUESTION_FIELD_MODES.INLINE,
  formula: QUESTION_FIELD_MODES.INLINE,
  math: QUESTION_FIELD_MODES.INLINE,
  block: QUESTION_FIELD_MODES.BLOCK,
  "block formula": QUESTION_FIELD_MODES.BLOCK,
  "block math": QUESTION_FIELD_MODES.BLOCK,
  display: QUESTION_FIELD_MODES.BLOCK,
  "display formula": QUESTION_FIELD_MODES.BLOCK,
  "display math": QUESTION_FIELD_MODES.BLOCK,
  mixed: QUESTION_FIELD_MODES.MIXED,
};

export const QUESTION_FIELD_NAMES = [
  "question",
  "explanation",
  "optionA",
  "optionB",
  "optionC",
  "optionD",
];

export function normalizeQuestionFieldMode(mode) {
  const normalized = String(mode || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  return QUESTION_FIELD_MODE_ALIASES[normalized] || QUESTION_FIELD_MODES.TEXT;
}

export function questionFieldModeLabel(mode, labels = QUESTION_FIELD_MODE_LABELS) {
  const normalized = normalizeQuestionFieldMode(mode);
  return labels?.[normalized] || QUESTION_FIELD_MODE_LABELS[normalized] || "Text";
}

export function getQuestionFieldMode(record, field) {
  return normalizeQuestionFieldMode(record?.[`${field}Mode`]);
}

export function getQuestionOption(record, key) {
  const field = `option${key}`;
  return {
    value: record?.[field] ?? "",
    mode: getQuestionFieldMode(record, field),
  };
}

export function normalizeQuestionFieldModes(source = {}) {
  return QUESTION_FIELD_NAMES.reduce((acc, field) => {
    acc[`${field}Mode`] = normalizeQuestionFieldMode(source?.[`${field}Mode`]);
    return acc;
  }, {});
}
