import { createHash } from "node:crypto";

export const productionHost = "alpha-kids-quiz.vercel.app";
export const isLoopback = host => ["localhost", "127.0.0.1", "[::1]"].includes(host);

export function environment(env = process.env) {
  const target = env.APP_ENV || "development";
  if (!["development", "staging", "production"].includes(target)) throw new Error("Invalid APP_ENV.");
  if (env.VERCEL_ENV === "preview" && target !== "staging") throw new Error("Preview requires staging.");
  if (env.VERCEL_ENV === "production" && target !== "production") throw new Error("Production requires APP_ENV=production.");
  return target;
}

export function siteOrigin(value, target) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Set NEXT_PUBLIC_SITE_URL."); }
  const local = isLoopback(url.hostname);
  if (url.origin !== value || url.username || url.password ||
      !(url.protocol === "https:" || (target === "staging" && local && url.protocol === "http:")) ||
      (target === "production" && (local || url.hostname !== productionHost)) ||
      (target === "staging" && url.hostname.replace(/\.$/, "") === productionHost)) {
    throw new Error("NEXT_PUBLIC_SITE_URL does not match the selected environment.");
  }
  return url;
}

// The username distinguishes different databases behind a shared provider host.
// Password rotation does not change the pin. Never print the connection URL.
export function databaseIdentity(value) {
  let url, user, password, database;
  try {
    url = new URL(value);
    user = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
    database = decodeURIComponent(url.pathname.slice(1));
  } catch { throw new Error("Invalid database URL."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || !user || !database ||
      url.hash || /[\0\r\n]/.test(user + password + database) || /[=/:]/.test(database) ||
      [...url.searchParams.keys()].some(key => !["sslmode", "connection_limit", "pool_timeout",
        "connect_timeout", "pgbouncer", "statement_cache_size", "schema"].includes(key) ||
        url.searchParams.getAll(key).length !== 1) ||
      (url.searchParams.get("schema") ?? "public") !== "public") {
    throw new Error("Use a direct PostgreSQL URL for the public schema with supported parameters.");
  }
  const host = url.hostname.toLowerCase();
  const port = url.port || "5432";
  const local = isLoopback(host);
  const ssl = url.searchParams.get("sslmode") || (local ? "disable" : "");
  if (local && !["require", "disable", "prefer"].includes(ssl)) throw new Error("Invalid database TLS setting.");
  if (!local && (ssl !== "require" || !password)) throw new Error("Remote database requires TLS and credentials.");
  const id = createHash("sha256").update(JSON.stringify([host, port, user, database])).digest("hex");
  return { host, port, user, database, password, ssl, local, id };
}

export function databaseTarget(env = process.env, checkPin = true) {
  const target = environment(env);
  if (target === "development") throw new Error("Select staging or production explicitly.");
  const url = target === "staging" ? env.STAGING_DATABASE_URL : env.PRISMA_DATABASE_URL;
  const db = databaseIdentity(url);
  if (target === "production" && db.local) throw new Error("Production cannot use a local database.");
  if (target === "staging" && env.PRISMA_DATABASE_URL &&
      databaseIdentity(env.PRISMA_DATABASE_URL).id === db.id) {
    throw new Error("Staging and production database settings overlap.");
  }
  if (checkPin && env.DATABASE_TARGET_ID !== db.id) throw new Error("DATABASE_TARGET_ID mismatch. Check the database before proceeding.");
  return { ...db, url, target };
}
