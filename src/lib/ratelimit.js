import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

function getRedis() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

// Edge/serverless-friendly: in-memory fallback for local dev only.
const memoryStore = globalThis.__KIDS_RL__ || new Map();
globalThis.__KIDS_RL__ = memoryStore;

function memoryFixedWindow(key, limit, windowSeconds) {
  const now = Date.now();
  const windowMs = Math.max(1, windowSeconds) * 1000;
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const bucketKey = `${key}:${windowStart}`;

  let current = memoryStore.get(bucketKey);
  if (!current) {
    current = 0;
    memoryStore.set(bucketKey, current);
  }

  current += 1;
  memoryStore.set(bucketKey, current);

  const allowed = current <= limit;
  const remaining = Math.max(0, limit - current);
  const reset = windowStart + windowMs;
  return { allowed, remaining, reset, pending: Promise.resolve() };
}

let cachedUpstash = null;
function getUpstashLimiter(limit, windowSeconds) {
  const redis = getRedis();
  if (!redis) return null;
  // Cache by "limit/window" so we don't create many instances.
  const key = `${limit}:${windowSeconds}`;
  if (!cachedUpstash) cachedUpstash = new Map();
  if (cachedUpstash.has(key)) return cachedUpstash.get(key);
  const rl = new Ratelimit({
    redis,
    limiter: Ratelimit.fixedWindow(limit, `${windowSeconds} s`),
    analytics: true,
  });
  cachedUpstash.set(key, rl);
  return rl;
}

export function getClientIp(reqOrHeaders) {
  const headers =
    reqOrHeaders?.headers && typeof reqOrHeaders.headers.get === "function"
      ? reqOrHeaders.headers
      : reqOrHeaders;

  const xff = headers?.get?.("x-forwarded-for") || "";
  const first = String(xff).split(",")[0]?.trim();
  const real =
    first ||
    headers?.get?.("x-real-ip") ||
    headers?.get?.("cf-connecting-ip") ||
    headers?.get?.("true-client-ip") ||
    "";
  return String(real || "unknown").slice(0, 80);
}

export async function checkRateLimit({ key, limit, windowSeconds }) {
  const safeKey = String(key || "").trim();
  const safeLimit = Math.max(1, Math.min(1000, Number(limit || 60)));
  const safeWindow = Math.max(1, Math.min(60 * 60, Number(windowSeconds || 60)));
  if (!safeKey) return { allowed: true, remaining: safeLimit, reset: Date.now() + safeWindow * 1000 };

  const upstash = getUpstashLimiter(safeLimit, safeWindow);
  if (!upstash) {
    const res = memoryFixedWindow(safeKey, safeLimit, safeWindow);
    await res.pending;
    return { allowed: res.allowed, remaining: res.remaining, reset: res.reset };
  }

  const { success, remaining, reset } = await upstash.limit(safeKey);
  return { allowed: !!success, remaining: Number(remaining ?? 0), reset: Number(reset ?? 0) };
}

