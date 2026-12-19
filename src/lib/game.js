export const SUBJECTS = [
  { id: "Math", icon: "/icon/math.svg" },
  { id: "Science", icon: "/icon/science.svg" },
  { id: "Social Science", icon: "/icon/social-science.svg" },
  { id: "Grammar", icon: "/icon/grammar.svg" },
  { id: "Reading", icon: "/icon/reading.svg" },
];

// Reading is handled via the dedicated Comprehension/AI Reading flows, not the general quiz/test pickers.
export const SUBJECT_PICKER_OPTIONS = SUBJECTS.filter((s) => s.id !== "Reading");

export const LEVELS = [
  { level: 1, minStars: 0 },
  { level: 2, minStars: 100 },
  { level: 3, minStars: 300 },
  { level: 4, minStars: 600 },
];

export function computeLevel(stars) {
  let level = 1;
  for (const tier of LEVELS) {
    if (stars >= tier.minStars) level = tier.level;
  }
  return level;
}

export function resultMessage(percent) {
  if (percent >= 90) return "Amazing Genius";
  if (percent >= 70) return "Great Job";
  if (percent >= 50) return "Good Try";
  return "Keep Practicing";
}
