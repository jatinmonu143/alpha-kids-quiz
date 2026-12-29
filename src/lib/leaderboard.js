import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

const mascots = ["Panda", "Tiger", "Koala", "Otter", "Dolphin", "Fox", "Falcon", "Rabbit"];
const subjects = new Set(["Math", "Science", "Social Science", "Grammar", "Reading Comprehension", "Daily Challenge"]);

// Free text from legacy submissions must never become a public label.
export function publicSubject(subject) {
  return subjects.has(subject) ? subject : "Quiz";
}

export async function topScores() {
  const rows = await prisma.leaderboard.findMany({
    orderBy: [{ score: "desc" }, { createdAt: "desc" }],
    take: 20,
    select: { id: true, subject: true, score: true, createdAt: true },
  });
  return rows.map(({ id, subject, score, createdAt }) => {
    // Each score has a different alias, even for the same student.
    const bytes = createHash("sha256").update(id).digest();
    const studentName = `${mascots[bytes[0] % mascots.length]} ${100 + bytes.readUInt16BE(1) % 900}`;
    return { id, studentName, subject: publicSubject(subject), score, createdAt };
  });
}

export async function pruneLeaderboard({ subject, keep = 20 }, db = prisma) {
  const safeKeep = Math.max(1, Math.min(100, Number(keep || 20)));
  const safeSubject = String(subject || "").trim();
  if (!safeSubject) return;

  const keepRows = await db.leaderboard.findMany({
    where: { subject: safeSubject },
    select: { id: true },
    orderBy: [{ score: "desc" }, { createdAt: "desc" }],
    take: safeKeep,
  });

  const keepIds = keepRows.map((r) => r.id);
  if (!keepIds.length) return;

  await db.leaderboard.deleteMany({
    where: { subject: safeSubject, id: { notIn: keepIds } },
  });
}

