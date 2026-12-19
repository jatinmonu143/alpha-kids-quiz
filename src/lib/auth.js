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
  return Boolean(process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD);
}

function emailDomain(email) {
  const at = String(email || "").toLowerCase().split("@");
  return at.length === 2 ? at[1] : "";
}

function roleFromEntries(entries) {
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

export async function isAdminRequest() {
  const store = await getCookieStore();
  const c = store.get(ADMIN_COOKIE)?.value;
  if (!c) return false;
  // Simple signed token: "<username>.<sig>"
  const [u, sig] = c.split(".");
  if (!u || !sig) return false;
  const secret = process.env.ADMIN_PASSWORD || "dev";
  const expected = crypto.createHmac("sha256", secret).update(u).digest("hex");
  return u === process.env.ADMIN_USERNAME && sig === expected;
}

export async function setAdminSession() {
  const store = await getCookieStore();
  const username = process.env.ADMIN_USERNAME;
  const secret = process.env.ADMIN_PASSWORD || "dev";
  const sig = crypto.createHmac("sha256", secret).update(username).digest("hex");
  store.set(ADMIN_COOKIE, `${username}.${sig}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearAdminSession() {
  const store = await getCookieStore();
  store.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
}

function base64UrlEncode(input) {
  return Buffer.from(String(input || ""))
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input) {
  let value = String(input || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const pad = value.length % 4;
  if (pad) value += "=".repeat(4 - pad);
  try {
    return Buffer.from(value, "base64").toString("utf8");
  } catch (_) {
    return "";
  }
}

function getEducatorSessionSecret() {
  return process.env.EDUCATOR_SESSION_SECRET || process.env.ADMIN_PASSWORD || "dev";
}

function signEducatorToken({ role, emailToken }) {
  const secret = getEducatorSessionSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(`${role}.${emailToken}`)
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
  const emailToken = base64UrlEncode(String(email || "").trim().toLowerCase());
  if (!emailToken) {
    throw new Error("Educator email is missing.");
  }
  const store = await getCookieStore();
  const sig = signEducatorToken({ role, emailToken });
  store.set(EDUCATOR_COOKIE, `${role}.${emailToken}.${sig}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function getEducatorSession() {
  const store = await getCookieStore();
  const c = store.get(EDUCATOR_COOKIE)?.value;
  if (!c) return null;
  const [role, emailToken, sig] = c.split(".");
  if (!role || !emailToken || !sig) return null;
  if (role !== "teacher" && role !== "parent") return null;
  const expected = signEducatorToken({ role, emailToken });
  if (sig !== expected) return null;
  const email = base64UrlDecode(emailToken).trim().toLowerCase();
  if (!email || !email.includes("@")) return null;
  return { role, email };
}

export async function clearEducatorSession() {
  const store = await getCookieStore();
  store.set(EDUCATOR_COOKIE, "", { path: "/", maxAge: 0 });
}

export async function setStudentSession(studentId) {
  const store = await getCookieStore();
  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14);

  await prisma.session.create({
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
  return session.student;
}

export { todayYMD };
