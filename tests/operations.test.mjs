import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { androidLinks, appleLinks } from "../src/lib/app-links.js";
import { generationResponse } from "../src/lib/generation-response.js";

// Use no environment files, network calls or real database for these checks.
const db = globalThis.operationsTestDb = {};
const hooks = registerHooks({
  resolve(name, context, next) {
    if (name === "@/lib/prisma") {
      return { url: "data:text/javascript,export const prisma=globalThis.operationsTestDb", shortCircuit: true };
    }
    if (name === "next/server") return next("next/server.js", context);
    if (name.startsWith("@/")) return next(new URL("../src/" + name.slice(2) + ".js", import.meta.url).href, context);
    return next(name, context);
  },
});
const { aiFailure, aiProblem } = await import("../src/lib/ai-errors.js");
const { policyFor, checkRateLimit, getClientIp } = await import("../src/lib/ratelimit.js");
const { operationsSummary } = await import("../src/lib/monitoring.js");
const { proxy } = await import("../src/proxy.js");
const { POST: report } = await import("../src/app/api/diagnostics/route.js");
const { GET: monitorStatus } = await import("../src/app/api/ops/status/route.js");
const { GET: health } = await import("../src/app/api/health/route.js");
hooks.deregister();

test("web generation requires a confirmed save even on HTTP 200", async () => {
  await assert.rejects(generationResponse(new Response("<html>gateway</html>")), /Could not confirm/);
  await assert.rejects(generationResponse(Response.json({ ok: true }), "test"), /confirm test creation/);
  await assert.rejects(generationResponse(Response.json({ error: "Try again in 10 seconds." }, { status: 429 })), /10 seconds/);
  const saved = { ok: true, accessCode: "00112233", id: "test" };
  assert.deepEqual(await generationResponse(Response.json(saved), "test"), saved);
  assert.equal((await generationResponse(Response.json({ ok: true, created: 5 }))).created, 5);
});

test("association records require valid identifiers and target only the app", () => {
  const hash = Array(32).fill("AF").join(":");
  assert.deepEqual(androidLinks(), []);
  assert.deepEqual(androidLinks(hash + ",invalid"), []);
  const [link] = androidLinks(hash + "," + hash.toLowerCase());
  assert.deepEqual(link.target.sha256_cert_fingerprints, [hash]);
  assert.equal(link.target.package_name, "com.alphakidsquiz.mobile");
  assert.deepEqual(appleLinks("unknown").applinks.details, []);
  const [apple] = appleLinks("EXAMPLE123").applinks.details;
  assert.deepEqual(apple.appIDs, ["EXAMPLE123.com.alphakidsquiz.mobile"]);
  assert.deepEqual(apple.components.map(c => c["/"]), [
    "/test", "/test/????????", "/questions", "/questions/*", "/leaderboard",
  ]);
});

test("AI failures preserve app sessions and never return provider details", async () => {
  for (const [status, expected, code] of [
    [401, 502, "AI_CREDENTIALS"], [403, 502, "AI_CREDENTIALS"],
    [402, 502, "AI_BILLING"], [404, 502, "AI_MODEL"], [400, 502, "AI_REQUEST"],
    [429, 429, "AI_BUSY"], [504, 504, "AI_TIMEOUT"], [500, 503, "AI_UNAVAILABLE"],
  ]) {
    const problem = aiProblem({ status, message: "sensitive prompt", headers: new Headers({ "Retry-After": "17" }) });
    const response = await aiFailure(problem, "admin");
    assert.equal(response.status, expected);
    assert.equal(response.headers.get("retry-after"), status === 429 ? "17" : null);
    const body = await response.json();
    assert.equal(body.code, code);
    assert.doesNotMatch(JSON.stringify(body), /sensitive/);
  }
  assert.equal(aiProblem(new SyntaxError()).code, "AI_INVALID");
  assert.equal(aiProblem({ name: "AbortError" }).code, "AI_TIMEOUT");
  assert.equal(aiProblem({ status: 429 }).retryAfterSeconds, 60);
});

test("budgets group test codes and forwarded IPs require a trusted proxy", t => {
  const request = { headers: new Headers({ "x-forwarded-for": "192.0.2.7, 192.0.2.4" }) };
  t.mock.property(process, "env", {});
  assert.equal(getClientIp(request), "local");
  process.env.TRUST_PROXY = "true";
  assert.equal(getClientIp(request), "192.0.2.7");
  process.env.VERCEL = "1";
  request.headers.set("x-vercel-forwarded-for", "192.0.2.8");
  assert.equal(getClientIp(request), "192.0.2.8");
  assert.equal(policyFor("/api/health", "GET"), null);
  assert.equal(policyFor("/api/admin/ai/math", "POST").group, "admin-ai");
  assert.equal(policyFor("/api/educator/tests", "POST").group, "create-tests");
  assert.deepEqual(policyFor("/api/tests/12345678/submit", "POST"), policyFor("/api/tests/87654321/submit", "POST"));
});

test("the proxy enforces one fixed window, reports 429 and resets", async t => {
  t.mock.property(process, "env", { RATE_LIMIT_SECRET: "test" });
  let time = 900000;
  t.mock.method(Date, "now", () => time);
  const req = { nextUrl: { pathname: "/api/admin/login" }, headers: new Headers(), method: "POST" };
  const pending = [];
  const attempt = () => proxy(req, { waitUntil: promise => pending.push(promise) });
  for (let i = 0; i < 10; i++) {
    const res = await attempt();
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-ratelimit-remaining"), String(9 - i));
  }
  const blocked = await attempt();
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "300");
  assert.equal((await blocked.json()).code, "RATE_LIMIT");
  await Promise.all(pending);
  time += 300000;
  assert.equal((await attempt()).status, 200);
});

test("production buckets use opaque keys and fall back to bounded local counters on database failure", async t => {
  t.mock.property(process, "env", { NODE_ENV: "production", RATE_LIMIT_SECRET: "test" });
  t.mock.method(Date, "now", () => 920000);
  let entry;
  db.rateLimitBucket = {
    deleteMany: async () => {},
    upsert: async ({ create }) => { entry = create; return { count: 2 }; },
  };
  const rule = { key: "join:192.0.2.1", limit: 1, windowSeconds: 60 };
  const shared = await checkRateLimit(rule);
  assert.equal(shared.allowed, false);
  assert.equal(shared.degraded, false);
  assert.match(entry.id, /^[a-f0-9]{64}:960000$/);
  assert.equal(entry.expiresAt.getTime(), 960000);
  db.rateLimitBucket.upsert = async () => { throw new Error("test outage"); };
  assert.equal((await checkRateLimit(rule)).degraded, true);
  assert.equal((await checkRateLimit(rule)).allowed, false);
});

test("optional app reports reject arbitrary content and store only daily counters", async t => {
  t.mock.property(process, "env", {});
  const input = { platform: "ios", event: "hang", area: "quiz" };
  const send = body => report(new Request("https://example.test/api/diagnostics", {
    method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" },
  }));
  assert.equal((await send(input)).status, 404);
  process.env.ENABLE_CRASH_REPORTS = "true";
  const rows = [];
  let cutoff;
  db.operationalMetric = {
    upsert: async ({ create }) => rows.push(create),
    deleteMany: async ({ where }) => { cutoff = where.day.lt; },
    groupBy: async () => rows.map(r => ({ ...r, _sum: { count: r.count } })),
  };
  assert.equal((await send({ ...input, email: "private" })).status, 400);
  assert.equal((await send({ ...input, area: "private" })).status, 400);
  assert.equal((await send({ ...input, event: "server_error" })).status, 400);
  assert.equal((await send("x".repeat(300))).status, 413);
  assert.equal((await send(input)).status, 204);
  const summary = await operationsSummary();
  assert.deepEqual(rows, [{ ...input, day: summary.through, count: 1 }]);
  assert.equal(Date.parse(summary.through) - Date.parse(cutoff), 29 * 86400000);
  assert.equal(Object.fromEntries(summary.stats)["App reports"], 1);
});

test("health exposes only database readiness", async () => {
  db.$queryRaw = async () => [1];
  assert.equal((await health()).status, 200);
  db.$queryRaw = async () => { throw new Error("private"); };
  const unavailable = await health();
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { ok: false });
});

test("private monitoring denies anonymous clients and reports only current UTC signals", async t => {
  const token = "ab".repeat(28);
  t.mock.property(process, "env", { MONITORING_TOKEN: token, APP_ENV: "staging" });
  const probe = value => monitorStatus(new Request("https://staging.example.test/api/ops/status", {
    headers: { authorization: "Bearer " + value },
  }));
  assert.equal((await probe("")).status, 401);
  assert.equal((await probe("cd".repeat(28))).status, 401);
  const today = new Date().toISOString().slice(0, 10);
  db.operationalMetric = { groupBy: async ({ where }) => {
    assert.equal(where.day.gte, today);
    return ["server_error", "AI_BUSY", "mail_failure", "limiter_degraded", "uncaught"].map(event =>
      ({ event, area: "private", platform: "ios", _sum: { count: 5 } }));
  } };
  const res = await probe(token);
  assert.equal(res.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await res.json(), { environment: "staging", day: today,
    alerts: ["email_unavailable", "limiter_degraded", "server_errors", "ai_errors", "app_reports"] });
  db.operationalMetric.groupBy = async () => { throw new Error("sensitive"); };
  assert.equal((await probe(token)).status, 503);
});

test("wrong environment and cross-origin API writes stop before database access", async t => {
  t.mock.property(process, "env", { APP_ENV: "staging" });
  const post = headers => proxy({ method: "POST", headers: new Headers(headers),
    nextUrl: new URL("https://staging.example.test/api/admin/login") });
  assert.equal((await post({ origin: "https://other.example.test" })).status, 403);
  assert.equal((await post({ "x-akq-environment": "production" })).status, 409);
});
