import { getEducatorRoleForEmail, setStudentSession, verifyPassword, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { consentPolicy, guardianVerified, readJson, reply } from "@/lib/family";

const denied = () => reply({ code: "PROFILE_LOGIN" }, 401);

export async function POST(req) {
  const body = await readJson(req);
  if (typeof body?.profileCode !== "string" || !/^\d{10}$/.test(body.profileCode) ||
      typeof body.pin !== "string" || !/^\d{6}$/.test(body.pin)) return denied();
  const child = await prisma.student.findUnique({ where: { profileCode: body.profileCode } });
  if (!child?.parentEmail || !child.consentAt || child.consentPolicy !== consentPolicy ||
      !child.password || child.lockedUntil > new Date()) {
    await hashPassword(body.pin);
    return denied();
  }
  // Serialize updates on the student row. A concurrent reset or lockout
  // invalidates pending attempts, including attempts with the old PIN.
  const where = {
    id: child.id, password: child.password,
    OR: [{ lockedUntil: null }, { lockedUntil: { lte: new Date() } }],
  };
  if (!await verifyPassword(body.pin, child.password)) {
    await prisma.$transaction(async db => {
      const updated = await db.student.updateMany({ where, data: { pinFailures: { increment: 1 } } });
      if (updated.count) await db.student.updateMany({
        where: { id: child.id, pinFailures: { gte: 5 } },
        data: { pinFailures: 0, lockedUntil: new Date(Date.now() + 15 * 60_000) },
      });
    });
    return denied();
  }
  if (await getEducatorRoleForEmail(child.parentEmail) !== "parent") return denied();
  const signedIn = await prisma.$transaction(async db => {
    const changed = await db.student.updateMany({ where, data: { pinFailures: 0, lockedUntil: null } });
    if (!changed.count || !await guardianVerified(child.parentEmail, db)) return false;
    await setStudentSession(child.id, db);
    return true;
  });
  if (!signedIn) return denied();
  const { id, name, stars, level } = child;
  return reply({ student: { id, name, stars, level, managed: true } });
}
