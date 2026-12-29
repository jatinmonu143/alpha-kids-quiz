import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { databaseIdentity, databaseTarget, environment, siteOrigin } from "../src/lib/deployment.mjs";
import { monitor } from "../scripts/monitor.mjs";

const stage = "postgresql://qa:fixture@127.0.0.1:5433/akq_stage";
const settings = {
  APP_ENV: "staging", STAGING_DATABASE_URL: stage,
  DATABASE_TARGET_ID: databaseIdentity(stage).id,
  NEXT_PUBLIC_SITE_URL: "https://qa.example.test",
  MONITORING_TOKEN: "bc".repeat(24),
};

test("a preview cannot inherit the production URL, database, or hostname", () => {
  assert.throws(() => environment({ VERCEL_ENV: "preview", APP_ENV: "production" }));
  assert.throws(() => environment({ VERCEL_ENV: "production", APP_ENV: "staging" }));
  assert.throws(() => databaseTarget({ APP_ENV: "staging", PRISMA_DATABASE_URL: stage }));
  assert.throws(() => databaseTarget({ ...settings, PRISMA_DATABASE_URL: stage }));
  assert.throws(() => databaseTarget({ ...settings, STAGING_DATABASE_URL: stage + "_changed" }));
  assert.throws(() => siteOrigin("https://alpha-kids-quiz.vercel.app", "staging"));
  assert.throws(() => siteOrigin("https://qa.example.test", "production"));
  assert.throws(() => siteOrigin("https://qa.example.test/account", "staging"));
  assert.throws(() => siteOrigin("http://qa.example.test", "staging"));
  assert.equal(databaseTarget(settings).target, "staging");
});

test("connection pin supports password changes, separates users and rejects ambiguous targets", () => {
  const id = databaseIdentity(stage).id;
  assert.equal(databaseIdentity(stage.replace("fixture", "changed")).id, id);
  assert.notEqual(databaseIdentity(stage.replace("qa:", "other:")).id, id);
  for (const url of [stage.replace("127.0.0.1", "db.example.test"), stage + "?schema=elsewhere",
    stage + "?sslmode=require&sslmode=disable", stage + "?host=/tmp", stage + "?options=other"]) {
    assert.throws(() => databaseIdentity(url));
  }
});

test("unconfirmed migrations and incomplete builds stop before opening a connection", () => {
  for (const mode of ["migrate", "build"]) {
    const run = spawnSync(process.execPath, ["scripts/ops.mjs", mode], {
      env: { ...settings, PATH: process.env.PATH }, encoding: "utf8",
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, mode === "migrate" ? /Confirm the target/ : /Preflight failed/);
    assert.doesNotMatch(run.stderr + run.stdout, /fixture|postgresql:\/\//);
  }
});

test("production preflight checks independent secrets and a custom sender offline", () => {
  const url = "postgresql://app:fixture@db.example.test/quiz?sslmode=require";
  const env = {
    PATH: process.env.PATH, APP_ENV: "production", VERCEL_ENV: "production",
    PRISMA_DATABASE_URL: url, DATABASE_TARGET_ID: databaseIdentity(url).id,
    NEXT_PUBLIC_SITE_URL: "https://alpha-kids-quiz.vercel.app",
    NEXT_PUBLIC_PRIVACY_EMAIL: "support@example.test", ADMIN_USERNAME: "fixture",
    ADMIN_PASSWORD: "example-test-only", ADMIN_SESSION_SECRET: "a".repeat(48),
    EDUCATOR_SESSION_SECRET: "b".repeat(48), RATE_LIMIT_SECRET: "c".repeat(48),
    MONITORING_TOKEN: "d".repeat(48), AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: "fixture",
    GOOGLE_CLIENT_ID: "web", GOOGLE_CLIENT_SECRET: "fixture",
    RESEND_API_KEY: "re_fixture", AUTH_EMAIL_FROM: "Sender <sender@example.test>",
  };
  const check = values => spawnSync(process.execPath, ["scripts/ops.mjs", "check"], {
    encoding: "utf8", env: { ...env, ...values },
  });
  assert.equal(check({}).status, 0);
  for (const override of [
    { ADMIN_PASSWORD: "short" }, { RATE_LIMIT_SECRET: env.MONITORING_TOKEN },
    { AUTH_EMAIL_FROM: "onboarding@resend.dev" }, { NEXT_PUBLIC_PRIVACY_EMAIL: "" },
    { OPENROUTER_API_KEY: "" }, { VERCEL_ENV: "preview" },
  ]) {
    const result = check(override);
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stdout + result.stderr, /postgresql:|fixture|example-test-only/);
  }
});

test("external probes reject redirects and send no tokens or records in alerts", async t => {
  const original = process.exitCode;
  t.after(() => { process.exitCode = original; });
  const requests = [];
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push([String(url),options]);
    assert.equal(options.redirect, "error");
    if (requests.length === 1) return Response.json({ ok: true }, { headers: { "x-akq-environment": "staging" } });
    if (requests.length === 2) return Response.json({ environment: "staging", alerts: ["email_unavailable"] });
    return new Response();
  });
  await monitor({ ...settings, ALERT_WEBHOOK_URL: "https://hook.example.test/alerts" });
  assert.equal(process.exitCode, 1);
  assert.equal(requests.length, 3);
  assert.deepEqual(requests[0][1].headers, {});
  assert.equal(requests[1][1].headers.authorization, "Bearer " + settings.MONITORING_TOKEN);
  assert.deepEqual(JSON.parse(requests[2][1].body), { text: "AlphaKidsQuiz staging alert: email_unavailable" });
  assert.equal(requests[2][1].headers.authorization, undefined);
});
