import { prisma } from "@/lib/prisma";
import { tokenDigest, tokenEmail } from "@/lib/account-tokens";

export async function deleteAccount({ token, scope, expectedEmail }) {
  if (scope !== "student" && scope !== "educator") return null;
  return prisma.$transaction(async (db) => {
    const email = await tokenEmail(token, "delete", db);
    // The verified email is the sole authority. The displayed email guards
    // against swapping a browser's verification cookie in another tab.
    if (!email || email !== expectedEmail) return null;
    const grant = await db.accountToken.deleteMany({
      where: { digest: tokenDigest(token), purpose: "delete", expiresAt: { gt: new Date() } },
    });
    if (grant.count !== 1) return null;
    await db.accountToken.deleteMany({ where: { email, purpose: "delete" } });
    if (scope === "student") {
      const student = await db.student.findUnique({ where: { email }, select: { id: true } });
      if (!student) return { found: false };
      // Database cascades remove sessions, attempts, test results, scores and badges.
      await db.student.delete({ where: { id: student.id } });
      return { found: true, studentId: student.id };
    }
    const sessions = await db.accountToken.deleteMany({
      where: { email, purpose: { in: ["teacher", "parent", "email-login", "email-delete"] } },
    });
    const children = await db.student.deleteMany({ where: { parentEmail: email } });
    const registrations = await db.educatorRegistration.deleteMany({ where: { email } });
    const usage = await db.educatorDailyUsage.deleteMany({ where: { email } });
    const rules = await db.educatorAllowlist.deleteMany({ where: { kind: "email", value: email } });
    // A test can hold other students' records. Remove the author's identity
    // and free-text title while keeping the reports available to their owners.
    const tests = await db.test.updateMany({
      where: { creatorEmail: email },
      data: { creatorEmail: null, title: "Class test" },
    });
    return { found: [children, sessions, registrations, usage, rules, tests].some((r) => r.count > 0) };
  });
}
