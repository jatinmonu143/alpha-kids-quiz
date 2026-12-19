import { SUBJECTS } from "@/lib/game";

export function subjectToSlug(subject) {
  return String(subject || "")
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

const subjectSlugMap = new Map(SUBJECTS.map((s) => [subjectToSlug(s.id), s.id]));

export function slugToSubject(slug) {
  return subjectSlugMap.get(String(slug || "").trim().toLowerCase()) || "";
}

export function parseGradeSegment(segment) {
  const match = String(segment || "").match(/grade-(\d+)/i);
  if (!match) return null;
  const num = Number(match[1]);
  if (Number.isNaN(num)) return null;
  return Math.max(1, Math.min(12, Math.round(num)));
}

export function topicPath(subject, grade, slug) {
  return `/questions/${subjectToSlug(subject)}/grade-${grade}/${slug}`;
}
