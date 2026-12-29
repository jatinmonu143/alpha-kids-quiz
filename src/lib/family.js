import { prisma } from "@/lib/prisma";

export const consentPolicy = "family-v1";

export function reply(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function readJson(req) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin && origin !== process.env.NEXT_PUBLIC_SITE_URL) return null;
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return null;
  return req.json().catch(() => null);
}

// A domain allowlist or teacher role alone must never authorize a parent.
export async function guardianVerified(email, db = prisma) {
  const entry = await db.educatorAllowlist.findFirst({
    where: { kind: "email", value: email, active: true, role: "parent", guardianVerifiedAt: { not: null } },
    select: { id: true },
  });
  return Boolean(entry);
}
