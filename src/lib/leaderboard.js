import { prisma } from "@/lib/prisma";

export async function pruneLeaderboard({ subject, keep = 20 }) {
  const safeKeep = Math.max(1, Math.min(100, Number(keep || 20)));
  const safeSubject = String(subject || "").trim();
  if (!safeSubject) return;

  const keepRows = await prisma.leaderboard.findMany({
    where: { subject: safeSubject },
    select: { id: true },
    orderBy: [{ score: "desc" }, { createdAt: "desc" }],
    take: safeKeep,
  });

  const keepIds = keepRows.map((r) => r.id);
  if (!keepIds.length) return;

  await prisma.leaderboard.deleteMany({
    where: { subject: safeSubject, id: { notIn: keepIds } },
  });
}

