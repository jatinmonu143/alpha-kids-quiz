import { prisma } from "@/lib/prisma";

const day = (offset = 0) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
const mobileEvents = new Set(["framework", "uncaught", "native_crash", "hang"]);
const areas = new Set(["admin", "auth", "educator", "tests", "quiz", "reading", "questions", "other"]);
const serverEvents = new Set([
  "mail_failure", "server_error", "throttled", "limiter_degraded", "ai_fallback", "ai_saved",
  "AI_UNSAFE", "AI_CREDENTIALS", "AI_CONFIGURATION", "AI_MODEL", "AI_BUSY", "AI_BILLING",
  "AI_TIMEOUT", "AI_UNAVAILABLE", "AI_INVALID", "AI_REQUEST",
]);

export function validReport(body) {
  return body && Object.keys(body).length === 3 &&
    ["ios", "android"].includes(body.platform) &&
    mobileEvents.has(body.event) && areas.has(body.area);
}

let lastCleanup;
export async function countEvent(event, area = "other", platform = "server") {
  if (platform === "server" ? !serverEvents.has(event) || !areas.has(area)
    : !validReport({ event, area, platform })) return false;
  const key = { day: day(), event, area, platform };
  if (!prisma.operationalMetric) return false;
  try {
    await prisma.operationalMetric.upsert({
      where: { day_event_platform_area: key },
      create: { ...key, count: 1 }, update: { count: { increment: 1 } },
    });
    if (lastCleanup !== key.day) {
      lastCleanup = key.day;
      await prisma.operationalMetric.deleteMany({ where: { day: { lt: day(29) } } });
    }
    return true;
  } catch {
    // Diagnostics must never turn a successful action into a failed one.
    console.warn(JSON.stringify({ source: "operations", ...key, stored: false }));
    return false;
  }
}

export async function operationsSummary(days = 7) {
  const rows = await prisma.operationalMetric.groupBy({
    by: ["event", "platform", "area"], where: { day: { gte: day(1 - days) } }, _sum: { count: true },
  });
  const events = rows.map(({ event, platform, area, _sum }) => ({
    event, platform, area, count: _sum.count,
  })).sort((a, b) => b.count - a.count);
  const total = (...types) => events.reduce((n, r) => n + (types.includes(r.event) ? r.count : 0), 0);
  return {
    environment: process.env.APP_ENV || "development",
    from: day(1 - days), through: day(), events,
    enabled: process.env.ENABLE_CRASH_REPORTS === "true",
    limiter: process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
      ? "Redis" : process.env.NODE_ENV === "production" ? "PostgreSQL" : "Local memory",
    stats: [
      ["App reports", total(...mobileEvents)],
      ["Backend errors", total("server_error")],
      ["Email failures", total("mail_failure")],
      ["AI failures", total(...[...serverEvents].filter(v => v.startsWith("AI_")))],
      ["AI batches saved", total("ai_saved")],
      ["Fallback batches", total("ai_fallback")],
      ["Requests limited", total("throttled")],
      ["Limiter failovers", total("limiter_degraded")],
    ],
  };
}

// The external monitor receives only fixed signals, never event bodies.
export function alertsFor(events) {
  const sum = predicate => events.reduce((n, row) => n + (predicate(row.event) ? row.count : 0), 0);
  const has = event => sum(name => name === event);
  const alerts = [];
  if (has("mail_failure")) alerts.push("email_unavailable");
  if (has("limiter_degraded")) alerts.push("limiter_degraded");
  if (has("server_error") >= 5) alerts.push("server_errors");
  if (sum(name => name.startsWith("AI_") && name !== "AI_UNSAFE") >= 5) alerts.push("ai_errors");
  if (sum(name => mobileEvents.has(name)) >= 5) alerts.push("app_reports");
  return alerts;
}

export async function serviceError(area) {
  await countEvent("server_error", area);
  return Response.json({ error: "Service temporarily unavailable." }, {
    status: 500, headers: { "Cache-Control": "private, no-store" },
  });
}
