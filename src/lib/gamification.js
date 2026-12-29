import { prisma } from "@/lib/prisma";
import { computeLevel, LEVELS } from "@/lib/game";
import { todayYMD } from "@/lib/auth";
import { pruneLeaderboard, publicSubject } from "@/lib/leaderboard";

export function levelProgress(stars) {
  const level = computeLevel(stars);
  return {
    level,
    levelStart: LEVELS.find((t) => t.level === level).minStars,
    nextLevel: LEVELS.find((t) => t.level > level)?.minStars ?? null,
  };
}

export function dailyStats(attempts, today) {
  const dates = new Set();
  let best = null;
  for (const { date, score, total } of attempts) {
    dates.add(date);
    if (total > 0) best = Math.max(best ?? 0, Math.round(score * 100 / total));
  }
  const day = new Date(today);
  if (!dates.has(today)) day.setUTCDate(day.getUTCDate() - 1);
  let streak = 0;
  while (dates.has(day.toISOString().slice(0, 10))) {
    streak++;
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return { streak, best };
}

export async function dailyProgress(studentId, date) {
  const attempts = await prisma.quizAttempt.findMany({
    where: { studentId, mode: "daily" },
    select: { date: true, score: true, total: true },
  });
  return dailyStats(attempts, date);
}

export async function studentRewards(student) {
  const [daily, badges] = await Promise.all([
    dailyProgress(student.id, todayYMD()),
    prisma.badge.findMany({
      orderBy: { name: "asc" },
      select: {
        name: true, icon: true, rule: true,
        students: { where: { studentId: student.id }, select: { createdAt: true } },
      },
    }),
  ]);
  return {
    stars: student.stars, ...levelProgress(student.stars), ...daily,
    badges: badges.map(({ students, ...badge }) => ({
      ...badge, earned: students.length > 0, earnedAt: students[0]?.createdAt ?? null,
    })),
  };
}

// Both the results screen and history use the saved participant, score and UTC
// date. A retried submission must reproduce the original certificate.
export function quizCertificate({ mode, name, subject, score, total, date }) {
  if (mode !== "quiz" || total <= 0 || score < 0 || score > total) return null;
  const percent = Math.round(score * 100 / total);
  if (percent < 80) return null;
  return { name, subject, percent, date };
}

async function creditStudent(db, studentId, subject, score, percent) {
  const starsEarned = score * 10;
  const { stars, level } = await db.student.update({
    where: { id: studentId }, data: { stars: { increment: starsEarned } },
  });
  const progress = levelProgress(stars);
  if (progress.level !== level) {
    await db.student.update({ where: { id: studentId }, data: { level: progress.level } });
  }

  const eligible = [];
  if (stars >= 100) eligible.push("Star Learner");
  if (percent >= 80 && subject === "Reading") eligible.push("Reading Hero");
  if (percent >= 80 && subject === "Math") eligible.push("Math Wizard");
  if (percent >= 80 && subject === "Science") eligible.push("Science Explorer");
  const badges = eligible.length ? await db.badge.findMany({ where: { name: { in: eligible } } }) : [];
  const newBadges = [];
  for (const badge of badges) {
    const { count } = await db.studentBadge.createMany({
      data: [{ studentId, badgeId: badge.id }], skipDuplicates: true,
    });
    if (count) newBadges.push({ name: badge.name, icon: badge.icon });
  }
  return { starsEarned, stars, ...progress, newBadges };
}

// The attempt, leaderboard and rewards commit together. Retrying the same
// mobile round returns its saved score without crediting the account again.
export async function recordAttempt({ student, name, subject, mode, date, score, total, attemptId }) {
  const studentId = student?.id || null;
  const id = attemptId && `${mode === "quiz" ? "mobile" : mode}-${studentId}-${attemptId}`;
  const percent = Math.round(score * 100 / total);
  const board = mode === "daily" ? "Daily Challenge" : subject;
  return prisma.$transaction(async (db) => {
    const data = { studentId, name, subject, score, total, mode, date };
    if (mode === "daily" && studentId) {
      // Serialize first attempts from two devices on this student row. This
      // also covers web attempts and existing rows with generated IDs.
      await db.student.update({ where: { id: studentId }, data: { stars: { increment: 0 } } });
      const existing = await db.quizAttempt.findFirst({ where: { studentId, mode, date } });
      if (existing && existing.id !== id) return { conflict: true };
    }
    if (id) {
      const { count } = await db.quizAttempt.createMany({
        data: [{ ...data, id }], skipDuplicates: true,
      });
      if (!count) {
        const saved = await db.quizAttempt.findUniqueOrThrow({ where: { id } });
        if (mode === "daily" && saved.date !== date) return { conflict: true };
        return {
          replay: true, score: saved.score, total: saved.total,
          certificate: quizCertificate(saved),
          percent: Math.round(saved.score * 100 / saved.total), starsEarned: saved.score * 10,
        };
      }
    } else {
      await db.quizAttempt.create({ data });
    }
    if (mode !== "quiz" || percent >= 70) {
      const label = publicSubject(board);
      await db.leaderboard.create({ data: { studentId, score: percent, subject: label } });
      await pruneLeaderboard({ subject: label, keep: 20 }, db);
    }
    const rewards = studentId
      ? await creditStudent(db, studentId, mode === "comprehension" ? "Reading" : board, score, percent)
      : { starsEarned: 0 };
    return {
      score, total, percent, ...rewards,
      certificate: studentId ? quizCertificate(data) : null,
    };
  });
}
