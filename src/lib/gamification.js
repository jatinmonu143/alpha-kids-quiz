import { prisma } from "@/lib/prisma";

export async function awardBadgesForStudent({ studentId, subject, percent }) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) return;

  const badges = await prisma.badge.findMany();
  const byName = new Map(badges.map((b) => [b.name, b]));

  const toUnlock = [];
  if (student.stars >= 100 && byName.get("Star Learner")) toUnlock.push(byName.get("Star Learner"));
  if (percent >= 80 && subject === "Reading" && byName.get("Reading Hero"))
    toUnlock.push(byName.get("Reading Hero"));
  if (percent >= 80 && subject === "Math" && byName.get("Math Wizard"))
    toUnlock.push(byName.get("Math Wizard"));
  if (percent >= 80 && subject === "Science" && byName.get("Science Explorer"))
    toUnlock.push(byName.get("Science Explorer"));

  for (const b of toUnlock) {
    await prisma.studentBadge.upsert({
      where: { studentId_badgeId: { studentId, badgeId: b.id } },
      update: {},
      create: { studentId, badgeId: b.id },
    });
  }
}

