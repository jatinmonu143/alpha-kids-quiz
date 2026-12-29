import { randomInt, randomUUID } from "node:crypto";
import { getEducatorSession, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { consentPolicy, guardianVerified, readJson, reply } from "@/lib/family";

const fields = { id: true, name: true, profileCode: true, consentAt: true, stars: true, level: true };
const denied = () => reply({ code: "PARENT_ONLY" }, 403);

export async function GET() {
  const parent = await getEducatorSession();
  if (parent?.role !== "parent") return denied();
  const verified = await guardianVerified(parent.email);
  const children = await prisma.student.findMany({
    where: { parentEmail: parent.email }, select: fields, orderBy: { createdAt: "asc" },
  });
  return reply({ verified, children, consentPolicy });
}

export async function POST(req) {
  const parent = await getEducatorSession();
  if (parent?.role !== "parent") return denied();
  const input = await readJson(req);
  const action = input?.action;
  if (!["create", "reset", "remove"].includes(action)) return reply({ code: "BAD_ACTION" }, 400);
  const parentEmail = parent.email;
  if (action !== "create" && (typeof input.id !== "string" || !input.id)) return reply({ code: "BAD_PROFILE" }, 400);
  const where = { id: input.id, parentEmail };
  // Withdrawal stays available even if the guardian verification has lapsed.
  if (action === "remove") {
    if (input.confirmation !== "DELETE") return reply({ code: "CONFIRM_DELETE" }, 400);
    const result = await prisma.student.deleteMany({ where });
    return result.count ? reply({ ok: true }) : reply({ code: "BAD_PROFILE" }, 404);
  }
  if (!await guardianVerified(parentEmail)) return reply({ code: "GUARDIAN_REVIEW" }, 403);
  if (action === "create" && (input.consent !== true || input.policy !== consentPolicy)) {
    return reply({ code: "CONSENT_REQUIRED" }, 400);
  }
  const pin = String(randomInt(100000, 1000000));
  const password = await hashPassword(pin);
  if (action === "reset") {
    const updated = await prisma.$transaction(async db => {
      const changed = await db.student.updateMany({ where, data: { password, pinFailures: 0, lockedUntil: null } });
      if (changed.count) await db.session.deleteMany({ where: { studentId: input.id } });
      return changed.count;
    });
    return updated ? reply({ ok: true, pin }) : reply({ code: "BAD_PROFILE" }, 404);
  }
  if (await prisma.student.count({ where: { parentEmail } }) >= 10) return reply({ code: "FAMILY_FULL" }, 409);
  const animals = ["Otter", "Panda", "Tiger", "Koala", "Dolphin", "Fox", "Owl", "Penguin"];
  const profileCode = String(randomInt(1_000_000_000, 10_000_000_000));
  // Reserve a unique non-deliverable internal value for the legacy email column.
  const child = await prisma.student.create({
    data: {
      email: randomUUID() + "@child.invalid",
      name: animals[randomInt(animals.length)] + " " + String(randomInt(100, 1000)),
      parentEmail, profileCode, password, consentAt: new Date(), consentPolicy,
    },
    select: fields,
  });
  return reply({ ok: true, child, pin });
}
