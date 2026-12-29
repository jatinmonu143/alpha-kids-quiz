import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { databaseTarget } from "../src/lib/deployment.mjs";
import { monitor } from "./monitor.mjs";

// Invoked only inside the disposable copy made by rehearse.sh --build.
const env = parseEnv(readFileSync(".env.staging.local", "utf8"));
const db = databaseTarget(env);
assert.ok(db.local && db.target === "staging" && db.database === "akq_stage");
assert.equal(db.user, "akq_rehearsal");
assert.equal(env.NEXT_PUBLIC_SITE_URL, "http://127.0.0.1:3400");
assert.ok(!env.ALERT_WEBHOOK_URL && !env.RESEND_API_KEY);
delete env.BACKUP_KEY;
delete env.BACKUP_DIR;
delete env.RESTORE_DATABASE_URL;

const server = spawn("node_modules/.bin/next", ["start", "--hostname", "127.0.0.1", "--port", "3400"], {
  env: { ...env, PATH: process.env.PATH, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
  stdio: ["ignore", "pipe", "inherit"],
});
const stopped = once(server, "exit");
const request = (path, options) => fetch(env.NEXT_PUBLIC_SITE_URL + path, {
  redirect: "error", signal: AbortSignal.timeout(8000), ...options,
});
try {
  // Wait for this process to bind before sending even temporary credentials.
  let ready = false;
  server.stdout.on("data", chunk => { if (/ready in/i.test(chunk.toString())) ready = true; });
  for (let i = 0; i < 150 && server.exitCode === null && !ready; i++) await delay(100);
  assert.ok(ready, "The isolated Next.js server did not start on port 3400.");
  const health = await request("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("x-akq-environment"), "staging");
  assert.deepEqual(await health.json(), { ok: true });
  const privacy = await request("/privacy");
  assert.equal(privacy.status, 200);
  assert.match(privacy.headers.get("x-robots-tag"), /noindex/);
  assert.equal(privacy.headers.get("x-frame-options"), "DENY");
  assert.equal((await request("/api/ops/status")).status, 401);
  const attempt = headers => request("/api/admin/login", { method: "POST", headers, body: "{}" });
  assert.equal((await attempt({ origin: "https://other.example.test" })).status, 403);
  assert.equal((await attempt({ "x-akq-environment": "production" })).status, 409);
  await monitor(env);
  assert.ok(!process.exitCode);
  console.log("Passed readiness, staging headers, origin checks and private monitoring.");
} finally {
  server.kill("SIGTERM");
  const force = setTimeout(() => server.kill("SIGKILL"), 5000);
  await stopped;
  clearTimeout(force);
}
