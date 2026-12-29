import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { parseEnv } from "node:util";
import { existsSync, readFileSync, readdirSync, lstatSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { databaseTarget, environment, siteOrigin } from "../src/lib/deployment.mjs";
import { backup, inspect, verifyLatest } from "./database.mjs";
import { monitor } from "./monitor.mjs";

const args = process.argv.slice(2);
const option = name => args.find(item => item.startsWith("--" + name + "="))?.split("=").slice(1).join("=");
const action = args[0];
const file = option("file");
const random = () => randomBytes(32).toString("hex");

function readSettings() {
  if (args.includes("--file") || file === "") throw new Error("Use --file=/path/to/settings.ops.env.");
  if (!file) return process.env;
  if (process.env.VERCEL_ENV) throw new Error("Use scoped deployment variables on Vercel.");
  const info = lstatSync(file);
  if (!info.isFile() || info.uid !== process.getuid() || (info.mode & 0o077)) {
    throw new Error("Use a private settings file owned by this user (0600).");
  }
  return parseEnv(readFileSync(file, "utf8"));
}

function init() {
  const url = process.env.STAGING_DATABASE_URL;
  const db = databaseTarget({ APP_ENV: "staging", STAGING_DATABASE_URL: url }, false);
  if (!db.local || !/^akq_stage[a-z0-9_]*$/.test(db.database) || /["$\s]/.test(url)) {
    throw new Error("Set STAGING_DATABASE_URL to a local akq_stage* database. URL-encode credentials.");
  }
  const settings = {
    APP_ENV: "staging", NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3400",
    STAGING_DATABASE_URL: url, DATABASE_TARGET_ID: db.id,
    ADMIN_USERNAME: "stage-admin", ADMIN_PASSWORD: random(),
    ADMIN_SESSION_SECRET: random(), EDUCATOR_SESSION_SECRET: random(),
    RATE_LIMIT_SECRET: random(), MONITORING_TOKEN: random(),
    BACKUP_DIR: resolve(process.env.HOME, ".akq-backups", "staging"), BACKUP_KEY: random(),
    ENABLE_CRASH_REPORTS: "false", NEXT_PUBLIC_ENABLE_ANALYTICS: "false",
  };
  writeFileSync(".env.staging.local", Object.entries(settings).map(([k,v]) => k + "=" + JSON.stringify(v) + "\n").join(""),
    { flag: "wx", mode: 0o600 });
  console.log("Created private .env.staging.local. Save the backup key separately.");
}

function validate(env, target) {
  siteOrigin(env.NEXT_PUBLIC_SITE_URL, target);
  const problems = [];
  const production = target === "production";
  const secretNames = ["ADMIN_SESSION_SECRET", "EDUCATOR_SESSION_SECRET", "RATE_LIMIT_SECRET", "MONITORING_TOKEN"];
  const secrets = secretNames.map(k => env[k]?.trim());
  for (const name of secretNames) if ((env[name]?.trim().length || 0) < 32) problems.push(name);
  if (!env.ADMIN_USERNAME?.trim() || (env.ADMIN_PASSWORD?.length || 0) < 14) problems.push("admin credentials");
  if (new Set([...secrets, env.ADMIN_PASSWORD]).size !== secrets.length + 1) problems.push("independent secrets");
  if (!!env.UPSTASH_REDIS_REST_URL !== !!env.UPSTASH_REDIS_REST_TOKEN ||
      (env.UPSTASH_REDIS_REST_URL && !env.UPSTASH_REDIS_REST_URL.startsWith("https://"))) problems.push("Redis settings");
  if (target === "staging" && env.NEXT_PUBLIC_ENABLE_ANALYTICS === "true") problems.push("disable staging analytics");
  if (production) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.NEXT_PUBLIC_PRIVACY_EMAIL || "")) problems.push("NEXT_PUBLIC_PRIVACY_EMAIL");
    if (!env.RESEND_API_KEY?.startsWith("re_") || !/@[^<>\s]+\.[a-z]+>?$/i.test(env.AUTH_EMAIL_FROM || "") ||
        /@resend\.dev>?$/i.test(env.AUTH_EMAIL_FROM)) problems.push("Resend key and verified adult sender");
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) problems.push("web OAuth");
    const key = { openai: "OPENAI_API_KEY", openrouter: "OPENROUTER_API_KEY", gemini: "GEMINI_API_KEY" }[env.AI_PROVIDER || "openai"];
    if (!env[key]) problems.push("configured AI provider key");
    if (!env.APPLE_APP_ID_PREFIX || !env.ANDROID_APP_LINK_SHA256) console.warn("Check signed app associations before distributing mobile builds.");
  }
  if (problems.length) throw new Error("Preflight failed. Check " + problems.join(", ") + ".");
}

function childEnv(env, db, prisma) {
  // Explicit empty values stop Next and Prisma filling missing staging keys
  // from the developer's production .env or .env.local.
  const keys = file ? Object.keys(parseEnv(readFileSync(".env.example", "utf8"))) : [];
  const safe = Object.fromEntries(keys.map(key => [key, env[key] ?? ""]));
  const base = file ? { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR } : process.env;
  const vars = { ...base, ...safe, NODE_ENV: "production", CHECKPOINT_DISABLE: "1", NEXT_TELEMETRY_DISABLED: "1",
    PRISMA_DATABASE_URL: prisma || db.target === "production" ? db.url : "" };
  for (const k of ["BACKUP_KEY", "BACKUP_DIR", "RESTORE_DATABASE_URL", "ALERT_WEBHOOK_URL"]) delete vars[k];
  return vars;
}

async function migrationPlan(db) {
  const { PrismaClient } = await import("@prisma/client");
  const client = new PrismaClient({ datasourceUrl: db.url });
  try {
    const exists = await client.$queryRaw`SELECT to_regclass('public._prisma_migrations')::text AS name`;
    if (!exists[0].name) {
      const tables = await client.$queryRaw`SELECT 1 FROM pg_tables WHERE schemaname='public' LIMIT 1`;
      if (tables.length) throw new Error("Database contains tables without migration history. Review its baseline.");
    }
    const applied = exists[0].name ? await client.$queryRaw`
      SELECT migration_name, checksum, finished_at FROM public._prisma_migrations WHERE rolled_back_at IS NULL` : [];
    const files = readdirSync("prisma/migrations").filter(name => /^\d+_/.test(name)).sort();
    const checksum = name => createHash("sha256").update(readFileSync("prisma/migrations/" + name + "/migration.sql")).digest("hex");
    const history = new Map(applied.map(row => [row.migration_name, row]));
    if (history.size !== applied.length || applied.length > files.length ||
        files.slice(0, applied.length).some(name => !history.get(name)?.finished_at || history.get(name).checksum !== checksum(name))) {
      throw new Error("Failed, missing or modified migration history. Review manually before release.");
    }
    const pending = files.slice(applied.length);
    console.log(history.size, "applied,", pending.length, "pending");
    for (const name of pending) {
      const sql = readFileSync("prisma/migrations/" + name + "/migration.sql", "utf8");
      console.log(name, /\b(DROP|TRUNCATE|DELETE\s+FROM)\b/i.test(sql) ? "[review destructive SQL]" : "");
    }
    return pending;
  } finally { await client.$disconnect(); }
}

async function run() {
  if (action === "init") return init();
  const env = readSettings();
  if (file && env.APP_ENV === "production" && file.endsWith(".env.staging.local")) throw new Error("Staging settings cannot target production.");
  if (action === "verify" || action === "restore") return inspect(env, option("archive"), action === "restore");
  if (action === "verify-latest") return verifyLatest(env);
  if (action === "monitor") return monitor(env);
  if (action === "target") return console.log("Database identity:", databaseTarget(env, false).id);
  const db = databaseTarget(env);
  console.log("Verified", environment(env), "database identity", db.id.slice(0, 12));
  if (action === "backup") return backup(db, env);
  if (action === "plan") return migrationPlan(db);
  const command = (name, ...params) => {
    const tool = resolve("node_modules/.bin", name);
    if (!existsSync(tool)) throw new Error("Install dependencies first.");
    const prisma = name === "prisma";
    const result = spawnSync(tool, params, { env: childEnv(env, db, prisma), stdio: prisma ? "pipe" : "inherit" });
    if (result.status !== 0) {
      const code = result.stderr?.toString().match(/\bP\d{4}\b/)?.[0] || "";
      throw new Error(name + " " + params.join(" ") + " failed. " + code);
    }
  };
  if (action === "migrate") {
    if (option("confirm") !== db.target || process.env.VERCEL_ENV) throw new Error("Confirm the target with --confirm=<environment> from a private runner.");
    if (db.target === "production") validate(env, db.target);
    if (!(await migrationPlan(db)).length) return;
    await backup(db, env);
    command("prisma", "migrate", "deploy");
    if ((await migrationPlan(db)).length) throw new Error("Migrations remain pending.");
    return;
  }
  validate(env, db.target);
  if (action === "check") return console.log("Configuration preflight passed.");
  if (action === "build") {
    command("prisma", "generate");
    if ((await migrationPlan(db)).length) throw new Error("Deploy migrations separately before building.");
    return command("next", "build", "--webpack");
  }
  if (action === "start" && db.target === "staging" && db.local) {
    const origin = siteOrigin(env.NEXT_PUBLIC_SITE_URL, db.target);
    if (origin.hostname !== "127.0.0.1" || origin.protocol !== "http:") throw new Error("Local start expects http://127.0.0.1:<port>.");
    return command("next", "start", "--hostname", "127.0.0.1", "--port", origin.port || "80");
  }
  throw new Error("Select init, target, check, plan, backup, verify, verify-latest, restore, migrate, build, start or monitor.");
}

run().catch(error => {
  // Database and OS errors may include a URL, credentials or local paths.
  const safe = error.constructor === Error && !error.code && !/(:\/\/|[\r\n])/.test(error.message);
  console.error(safe ? error.message : "Operation failed. Check configuration, database availability, tools and file permissions." + (error.code ? " " + error.code : ""));
  process.exitCode = 1;
});
