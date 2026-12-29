import { countEvent } from "@/lib/monitoring";
import { createHmac, randomInt } from "node:crypto";
import { getEducatorRoleForEmail, isEducatorEnvValid, setEducatorSession } from "@/lib/auth";
import { DELETE_TTL, issueAccountToken } from "@/lib/account-tokens";
import { educatorProfile } from "@/lib/educator";
import { prisma } from "@/lib/prisma";
import { reply, readJson } from "@/lib/family";
import { checkRateLimit } from "@/lib/ratelimit";

async function unavailable() {
  await countEvent("mail_failure", "auth");
  return reply({ code: "MAIL_UNAVAILABLE" }, 503);
}
const invalid = () => reply({ code: "EMAIL_CODE" }, 401);

function digest(email, purpose, code) {
  return createHmac("sha256", process.env.EDUCATOR_SESSION_SECRET)
    .update(JSON.stringify(["email-code-v1", email, purpose, code])).digest("hex");
}

async function deliver(email, code, purpose) {
  const action = purpose === "email-login" ? "sign in to the adult portal" : "start account deletion";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.AUTH_EMAIL_FROM, to: [email],
      subject: "AlphaKidsQuiz verification",
      text: "Use " + code + " to " + action + ". It expires in 5 minutes. Never share this code. Ignore this email if you did not make this request.",
    }),
  });
  if (!res.ok) throw new Error("Email unavailable");
}

export async function POST(req) {
  const body = await readJson(req);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ||
      email.endsWith(".invalid") || !["login", "delete"].includes(body?.purpose)) return reply({ code: "CHECK_EMAIL" }, 400);
  if (!isEducatorEnvValid() || !process.env.AUTH_EMAIL_FROM || !process.env.RESEND_API_KEY) return unavailable();
  const purpose = "email-" + body.purpose;
  const sending = body.code === undefined;
  const limit = await checkRateLimit({ key: (sending ? "mail-send:" : "mail-verify:") + email,
    limit: sending ? 3 : 8, windowSeconds: 600 });
  if (!limit.allowed) return reply({ code: "RATE_LIMIT", retryAfterSeconds: Math.max(1, Math.ceil((limit.reset - Date.now()) / 1000)) }, 429);
  if (sending) {
    // Send the same response whether or not this address has portal access.
    // Only a verified mailbox holder can learn their approval status.
    const code = String(randomInt(10_000_000, 100_000_000));
    const value = digest(email, purpose, code);
    await prisma.$transaction(async db => {
      await db.accountToken.deleteMany({ where: { OR: [{ email, purpose }, { expiresAt: { lte: new Date() } }] } });
      await db.accountToken.create({ data: { email, purpose, digest: value, expiresAt: new Date(Date.now() + 300000) } });
    });
    try {
      await deliver(email, code, purpose);
    } catch {
      await prisma.accountToken.deleteMany({ where: { digest: value } });
      return unavailable();
    }
    return reply({ ok: true });
  }
  if (typeof body.code !== "string" || !/^\d{8}$/.test(body.code)) return invalid();
  const grant = await prisma.accountToken.deleteMany({
    where: { email, purpose, digest: digest(email, purpose, body.code), expiresAt: { gt: new Date() } },
  });
  if (grant.count !== 1) return invalid();
  if (body.purpose === "delete") {
    const token = await issueAccountToken(email, "delete", DELETE_TTL);
    return reply({ email, token });
  }
  const role = await getEducatorRoleForEmail(email);
  if (!role) return reply({ code: "NOT_APPROVED" }, 403);
  const educator = await educatorProfile({ role, email });
  await setEducatorSession({ email, role });
  return reply({ educator });
}
