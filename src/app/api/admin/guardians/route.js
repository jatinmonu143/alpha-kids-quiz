import { isAdminRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readJson, reply } from "@/lib/family";

export async function POST(req) {
  if (!await isAdminRequest()) return reply({ error: "Unauthorized" }, 401);
  const body = await readJson(req);
  if (typeof body?.id !== "string" || typeof body.email !== "string" ||
      typeof body.verified !== "boolean" || (body.verified && body.confirmation !== "VERIFIED")) {
    return reply({ error: "Confirm the guardian review." }, 400);
  }
  const changed = await prisma.$transaction(async db => {
    const result = await db.educatorAllowlist.updateMany({
      where: { id: body.id, value: body.email, active: true, kind: "email", role: "parent" },
      data: { guardianVerifiedAt: body.verified ? new Date() : null },
    });
    if (result.count && !body.verified) {
      await db.session.deleteMany({ where: { student: { parentEmail: body.email } } });
    }
    return result.count;
  });
  return changed ? reply({ ok: true }) : reply({ error: "Refresh the access list." }, 409);
}
