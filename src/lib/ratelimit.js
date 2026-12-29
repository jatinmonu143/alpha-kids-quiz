import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { prisma } from "@/lib/prisma";

// Use stable groups. Changing a test code or an ID must not create a new budget.
export function policyFor(path, method) {
  const rule = (group, limit, windowSeconds, area = "other") => ({ group, limit, windowSeconds, area });
  if (method === "GET") {
    if (/^\/api\/tests\/[^/]+\/?$/.test(path)) return rule("join", 60, 60, "tests");
    if (path.endsWith("/google/start")) return rule("oauth", 30, 60, "auth");
    return null;
  }
  if (!["POST", "DELETE", "PUT", "PATCH"].includes(method)) return null;
  if (path === "/api/auth/profile") return rule("child-login", 15, 600, "auth");
  if (path === "/api/auth/email") return rule("email-login", 20, 600, "auth");
  if (path === "/api/content-report") return rule("content-report", 12, 600, "questions");
  if (path.startsWith("/api/admin/login")) return rule("admin-login", 10, 600, "admin");
  if (path.includes("/google/mobile")) return rule("login", 30, 300, "auth");
  if (path.startsWith("/api/account")) return rule("account", 20, 600, "auth");
  if (path.startsWith("/api/educator/register")) return rule("register", 10, 600, "educator");
  if (path.startsWith("/api/diagnostics")) return rule("diagnostics", 30, 60);
  if (path.startsWith("/api/admin/ai/")) return rule("admin-ai", 30, 600, "admin");
  if (method === "POST" && /^\/api\/(admin|educator)\/tests\/?$/.test(path)) {
    return rule("create-tests", 30, 600, "tests");
  }
  if (path.endsWith("/submit")) {
    const group = path.split("/")[2];
    return rule("submit-" + group, 20, 300, group === "tests" ? "tests" : "quiz");
  }
  return rule("writes", 60, 60);
}

export function getClientIp(req) {
  const headers = req.headers;
  // Vercel overwrites its own forwarding headers. Other deployments must opt
  // in only behind a proxy that replaces incoming client-provided headers.
  if (process.env.VERCEL !== "1" && process.env.TRUST_PROXY !== "true") return "local";
  const ip = (process.env.VERCEL === "1" && headers.get("x-vercel-forwarded-for")) ||
    headers.get("x-real-ip") || headers.get("x-forwarded-for") || "";
  const first = ip.split(",")[0].trim();
  return isIP(first) ? first : "unknown";
}

const limiters = new Map();
const buckets = new Map();
let nextCleanup = 0;

function memory(id, reset, now) {
  if (buckets.size >= 10000) {
    for (const [key, item] of buckets) if (item.reset <= now) buckets.delete(key);
    if (buckets.size >= 10000 && !buckets.has(id)) return Infinity;
  }
  const bucket = buckets.get(id) ?? { count: 0, reset };
  buckets.set(id, bucket);
  return ++bucket.count;
}

async function database(id, reset, now) {
  if (now >= nextCleanup) {
    nextCleanup = now + 60000;
    await prisma.rateLimitBucket.deleteMany({ where: { expiresAt: { lte: new Date(now) } } });
  }
  const bucket = await prisma.rateLimitBucket.upsert({
    where: { id }, create: { id, count: 1, expiresAt: new Date(reset) },
    update: { count: { increment: 1 } }, select: { count: true },
  });
  return bucket.count;
}

export async function checkRateLimit({ key, limit, windowSeconds }) {
  const now = Date.now();
  const ms = windowSeconds * 1000;
  const reset = (Math.floor(now / ms) + 1) * ms;
  const secret = process.env.RATE_LIMIT_SECRET || process.env.ADMIN_SESSION_SECRET || "development";
  const hash = createHmac("sha256", secret).update(key).digest("hex");
  const id = hash + ":" + reset;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  let degraded = false;
  if (url && token) {
    try {
      const group = limit + ":" + windowSeconds;
      if (!limiters.has(group)) {
        limiters.set(group, new Ratelimit({
          redis: new Redis({ url, token, retry: false }),
          limiter: Ratelimit.fixedWindow(limit, `${windowSeconds} s`),
          prefix: "akq:" + group, analytics: false, timeout: 1500,
        }));
      }
      const result = await limiters.get(group).limit(hash);
      if (result.reason !== "timeout") {
        return { allowed: result.success, remaining: result.remaining, reset: result.reset };
      }
    } catch { /* Fall back to the shared database. */ }
    degraded = true;
  }
  let count;
  if (process.env.NODE_ENV === "production") {
    try {
      count = await database(id, reset, now);
    } catch {
      degraded = true;
    }
  }
  count ??= memory(id, reset, now);
  return { allowed: count <= limit, remaining: Math.max(0, limit - count), reset, degraded };
}
