import { issueAccountToken, tokenDigest, tokenEmail } from "@/lib/account-tokens";
import { guardianVerified, consentPolicy } from "@/lib/family";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

const STUDENT_COOKIE = "kid_session";
const ADMIN_COOKIE = "admin_session";
const EDUCATOR_COOKIE = "educator_session";

function todayYMD() {
  return new Date().toISOString().slice(0, 10);
}

async function getCookieStore() {
  const store = cookies();
  // Next.js 16+ may return an async cookies store.
  if (store && typeof store.then === "function") return await store;
  return store;
}

export async function hashPassword(password) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export function isAdminEnvValid() {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_SESSION_SECRET, EDUCATOR_SESSION_SECRET } = process.env;
  return Boolean(ADMIN_USERNAME && ADMIN_PASSWORD && ADMIN_SESSION_SECRET?.trim() &&
    ADMIN_SESSION_SECRET !== ADMIN_PASSWORD && ADMIN_SESSION_SECRET !== EDUCATOR_SESSION_SECRET);
}

function emailDomain(email) {
  const at = String(email || "").toLowerCase().split("@");
  return at.length === 2 ? at[1] : "";
}

export function roleFromEntries(entries) {
  if (!entries?.length) return null;
  const teacher = entries.find((e) => e.role === "teacher");
  if (teacher) return "teacher";
  const parent = entries.find((e) => e.role === "parent");
  return parent ? "parent" : null;
}

export async function getEducatorRoleForEmail(email) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized || !normalized.includes("@")) return null;
  if (!prisma?.educatorAllowlist) {
    throw new Error("Educator allowlist model missing. Run Prisma migrations.");
  }

  const domain = emailDomain(normalized);
  const entries = await prisma.educatorAllowlist.findMany({
    where: {
      active: true,
      OR: [
        { kind: "email", value: normalized },
        ...(domain ? [{ kind: "domain", value: domain }] : []),
      ],
    },
  });

  const emailMatches = entries.filter((e) => e.kind === "email");
  if (emailMatches.length) return roleFromEntries(emailMatches);

  const domainMatches = entries.filter((e) => e.kind === "domain");
  return roleFromEntries(domainMatches);
}

export async function isEducatorAllowlistConfigured() {
  if (!prisma?.educatorAllowlist) return false;
  const count = await prisma.educatorAllowlist.count({ where: { active: true } });
  return count > 0;
}

const ADMIN_TTL = 12 * 60 * 60;

function adminSignature(payload) {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_SESSION_SECRET } = process.env;
  return crypto.createHmac("sha256", ADMIN_SESSION_SECRET)
    .update(JSON.stringify(["admin", ADMIN_USERNAME, ADMIN_PASSWORD, payload]))
    .digest("hex");
}

export async function isAdminRequest() {
  if (!isAdminEnvValid()) return false;
  const token = (await getCookieStore()).get(ADMIN_COOKIE)?.value;
  const match = /^(\d+)\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(token || "");
  if (!match || Number(match[1]) * 1000 <= Date.now()) return false;
  const expected = adminSignature(`${match[1]}.${match[2]}`);
  return crypto.timingSafeEqual(Buffer.from(match[3]), Buffer.from(expected));
}

export async function setAdminSession() {
  if (!isAdminEnvValid()) throw new Error("Admin login is unavailable.");
  const store = await getCookieStore();
  const expires = Math.floor(Date.now() / 1000) + ADMIN_TTL;
  const payload = `${expires}.${crypto.randomBytes(16).toString("hex")}`;
  store.set(ADMIN_COOKIE, `${payload}.${adminSignature(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_TTL,
  });
}

export async function clearAdminSession() {
  const store = await getCookieStore();
  store.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
}

export function isEducatorEnvValid() {
  const { EDUCATOR_SESSION_SECRET, ADMIN_PASSWORD, ADMIN_SESSION_SECRET } = process.env;
  return Boolean(EDUCATOR_SESSION_SECRET?.trim() && EDUCATOR_SESSION_SECRET !== ADMIN_PASSWORD &&
    EDUCATOR_SESSION_SECRET !== ADMIN_SESSION_SECRET);
}

const EDUCATOR_TTL = 12 * 60 * 60;

function signEducatorToken({ role, emailToken, expires }) {
  const secret = process.env.EDUCATOR_SESSION_SECRET;
  return crypto
    .createHmac("sha256", secret)
    .update(`${role}.${emailToken}.${expires}`)
    .digest("hex");
}

export async function isEducatorRequest() {
  const session = await getEducatorSession();
  return Boolean(session);
}

export async function setEducatorSession({ role, email }) {
  if (role !== "teacher" && role !== "parent") {
    throw new Error("Invalid educator role.");
  }
  if (!isEducatorEnvValid()) throw new Error("Educator authentication is unavailable.");
  if (!email?.trim()) {
    throw new Error("Educator email is missing.");
  }
  const store = await getCookieStore();
  // Opaque per-device handle keeps email out of the cookie and enables
  // immediate revocation even for accounts approved by a domain rule.
  const emailToken = await issueAccountToken(email, role, EDUCATOR_TTL);
  const expires = Math.floor(Date.now() / 1000) + EDUCATOR_TTL;
  const sig = signEducatorToken({ role, emailToken, expires });
  store.set(EDUCATOR_COOKIE, `${role}.${emailToken}.${expires}.${sig}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: EDUCATOR_TTL,
  });
}

export async function getEducatorSession() {
  if (!isEducatorEnvValid()) return null;
  const store = await getCookieStore();
  const c = store.get(EDUCATOR_COOKIE)?.value;
  if (!c) return null;
  const [role, emailToken, expires, sig, extra] = c.split(".");
  if (extra !== undefined || !/^\d+$/.test(expires) || Number(expires) * 1000 <= Date.now()) return null;
  if (!role || !emailToken || !sig) return null;
  if (role !== "teacher" && role !== "parent") return null;
  const expected = signEducatorToken({ role, emailToken, expires });
  if (!/^[a-f0-9]{64}$/.test(sig) || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const email = await tokenEmail(emailToken, role);
  if (!email || !email.includes("@")) return null;
  if (await getEducatorRoleForEmail(email) !== role) return null;
  return { role, email };
}

export async function clearEducatorSession() {
  const store = await getCookieStore();
  const [role, token] = (store.get(EDUCATOR_COOKIE)?.value || "").split(".");
  if ((role === "teacher" || role === "parent") && /^[a-f0-9]{64}$/.test(token)) {
    await prisma.accountToken.deleteMany({ where: { digest: tokenDigest(token), purpose: role } });
  }
  store.set(EDUCATOR_COOKIE, "", { path: "/", maxAge: 0 });
}

export async function setStudentSession(studentId, db = prisma) {
  const store = await getCookieStore();
  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14);

  await db.session.create({
    data: {
      token,
      studentId,
      expiresAt,
    },
  });

  store.set(STUDENT_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearStudentSession() {
  const store = await getCookieStore();
  const token = store.get(STUDENT_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { token } });
  }
  store.set(STUDENT_COOKIE, "", { path: "/", maxAge: 0 });
}

export async function getCurrentStudent() {
  const store = await getCookieStore();
  const token = store.get(STUDENT_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { token },
    include: { student: true },
  });
  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await prisma.session.delete({ where: { token } });
    return null;
  }
  const student = session.student;
  if (student.parentEmail && (!student.consentAt || student.consentPolicy !== consentPolicy ||
      !await guardianVerified(student.parentEmail) ||
      await getEducatorRoleForEmail(student.parentEmail) !== "parent")) {
    await prisma.session.deleteMany({ where: { token } });
    return null;
  }
  return student;
}

export { todayYMD };
