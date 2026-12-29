import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

export const DELETE_COOKIE = "account_delete";
export const DELETE_TTL = 300;

export function tokenDigest(value) {
  return createHash("sha256").update(value).digest("hex");
}

// Store only digests so a database read cannot be used to replay a grant.
export async function issueAccountToken(email, purpose, ttl) {
  const token = randomBytes(32).toString("hex");
  await prisma.accountToken.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await prisma.accountToken.create({
    data: {
      digest: tokenDigest(token), purpose, email: email.trim().toLowerCase(),
      expiresAt: new Date(Date.now() + ttl * 1000),
    },
  });
  return token;
}

export async function tokenEmail(token, purpose, db = prisma) {
  if (!/^[a-f0-9]{64}$/.test(token || "")) return null;
  const record = await db.accountToken.findUnique({ where: { digest: tokenDigest(token) } });
  if (!record || record.purpose !== purpose || record.expiresAt.getTime() <= Date.now()) return null;
  return record.email;
}
