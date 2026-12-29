import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { link, mkdir, mkdtemp, open, readdir, realpath, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { databaseIdentity, environment } from "../src/lib/deployment.mjs";

// Never put passwords in command arguments. Ignore inherited PGHOST, PGSERVICE,
// .pgpass and PGOPTIONS. Use the same endpoint as the pinned Prisma connection.
export function pgEnv(db) {
  return {
    PATH: process.env.PATH, LC_ALL: "C", PGCONNECT_TIMEOUT: "10",
    PGHOST: (db.host || "").replace(/^\[|\]$/g, ""), PGPORT: db.port, PGUSER: db.user,
    PGPASSWORD: db.password, PGDATABASE: db.database, PGSSLMODE: db.ssl,
    PGPASSFILE: "/dev/null", PGAPPNAME: "akq-operations",
  };
}

function pg(program, args, db, write) {
  const child = spawn(program, args, { env: pgEnv(db), stdio: ["ignore", "pipe", "pipe"] });
  child.stderr.resume(); // libpq errors can include URLs, usernames and row values.
  const complete = new Promise((ok, fail) => {
    child.on("error", () => fail(new Error("Cannot start " + program + ". Check PostgreSQL tools on PATH.")));
    child.on("close", status => status === 0 ? ok() : fail(new Error(program + " failed. Check connection, privileges and client version.")));
  });
  const read = write ? write(child.stdout) : child.stdout.resume();
  return Promise.all([complete, read]).catch(error => { child.kill(); throw error; });
}

async function sql(db, query) {
  let result = "";
  await pg("psql", ["-XAtw", "-v", "ON_ERROR_STOP=1", "-c", query], db, async stdout => {
    for await (const chunk of stdout) result += chunk;
  });
  return result.trim();
}

const magic = Buffer.from("AKQDUMP1");
const headerLength = magic.length + 12;
const tagLength = 16;

function key(env) {
  if (!/^[a-f0-9]{64}$/i.test(env.BACKUP_KEY || "")) throw new Error("BACKUP_KEY requires 32 random bytes in hex.");
  return Buffer.from(env.BACKUP_KEY, "hex");
}

async function privateDirectory(path) {
  if (!path || !isAbsolute(path)) throw new Error("Set an absolute BACKUP_DIR outside the project.");
  await mkdir(path, { recursive: true, mode: 0o700 });
  const root = await realpath(path);
  const info = await stat(root);
  if (!relative(await realpath("."), root).startsWith(".." + sep) ||
      info.uid !== process.getuid() || (info.mode & 0o077)) {
    throw new Error("BACKUP_DIR must be private (0700), owned by this user and outside the project.");
  }
  return root;
}

// The authenticated archive is checked and listed before publication. A
// temporary plaintext file is confined to a private directory for pg_restore.
// No SQL is executed until the complete authentication tag has been checked.
async function withDump(file, secret, operation) {
  const temp = await mkdtemp(join(tmpdir(), "akq-restore-"));
  const path = join(temp, "database.dump");
  try {
    const handle = await open(file, "r");
    try {
      const { size } = await handle.stat();
      if (size <= headerLength + tagLength) throw new Error("Truncated backup.");
      const header = Buffer.alloc(headerLength);
      const tag = Buffer.alloc(tagLength);
      await handle.read(header, 0, header.length, 0);
      await handle.read(tag, 0, tag.length, size - tag.length);
      if (!header.subarray(0, magic.length).equals(magic)) throw new Error("Wrong backup format.");
      const decrypt = createDecipheriv("aes-256-gcm", secret, header.subarray(magic.length));
      decrypt.setAAD(header);
      decrypt.setAuthTag(tag);
      await pipeline(handle.createReadStream({ start: headerLength, end: size - tagLength - 1, autoClose: false }),
        decrypt, createWriteStream(path, { mode: 0o600, flags: "wx" }));
    } finally { await handle.close(); }
    await pg("pg_restore", ["--list", path], {});
    return await operation(path);
  } finally { await rm(temp, { recursive: true, force: true }); }
}

export async function backup(db, env) {
  const secret = key(env);
  if ([env.ADMIN_SESSION_SECRET, env.EDUCATOR_SESSION_SECRET, env.RATE_LIMIT_SECRET, env.MONITORING_TOKEN].includes(env.BACKUP_KEY)) {
    throw new Error("Keep BACKUP_KEY separate from application secrets.");
  }
  const folder = await privateDirectory(env.BACKUP_DIR);
  const nonce = randomBytes(12);
  const name = db.target + "-" + new Date().toISOString().replaceAll(":", "-") + "-" + nonce.toString("hex") + ".akq";
  const final = join(folder, name);
  const partial = final + ".partial";
  const cipher = createCipheriv("aes-256-gcm", secret, nonce);
  const header = Buffer.concat([magic, nonce]);
  cipher.setAAD(header);
  const handle = await open(partial, "wx", 0o600);
  try {
    try {
      await handle.writeFile(header);
      await pg("pg_dump", ["--no-password", "--format=custom", "--lock-wait-timeout=10s"], db, stdout =>
        pipeline(stdout, cipher, createWriteStream(partial, { flags: "a" })));
      await handle.write(cipher.getAuthTag(), 0, tagLength, (await handle.stat()).size);
      await handle.sync();
    } finally { await handle.close(); }
    await withDump(partial, secret, async () => {});
    await link(partial, final); // Never replace an earlier backup.
    console.log("Encrypted backup verified:", name);
    return final;
  } finally { await rm(partial, { force: true }); }
}

// A successful job from yesterday cannot prove that today's schedule ran.
// Check only completed archives, then authenticate the newest one.
export async function verifyLatest(env) {
  const target = environment(env);
  const hours = Number(env.BACKUP_MAX_AGE_HOURS ?? 26);
  if (target === "development" || !Number.isFinite(hours) || hours <= 0) {
    throw new Error("Select a deployment environment and a positive backup age limit.");
  }
  const root = await privateDirectory(env.BACKUP_DIR);
  const name = (await readdir(root, { withFileTypes: true }))
    .filter(entry => entry.isFile() && entry.name.startsWith(target + "-") &&
      /-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z-[0-9a-f]{24}\.akq$/.test(entry.name))
    .map(entry => entry.name).sort().at(-1);
  if (!name) throw new Error("No completed backup found.");
  const filename = join(root, name);
  const age = Date.now() - (await stat(filename)).mtimeMs;
  if (age < 0 || age > hours * 3600000) throw new Error("Backup timestamp is stale or in the future.");
  await inspect(env, filename, false);
  console.log(target, "backup within age limit.");
}

export async function inspect(env, filename, restore) {
  if (!filename || !filename.endsWith(".akq")) throw new Error("Supply an encrypted .akq file.");
  const file = await realpath(resolve(filename));
  await withDump(file, key(env), async path => {
    if (!restore) return;
    const db = databaseIdentity(env.RESTORE_DATABASE_URL);
    if (!db.local || !/^akq_restore_[a-z0-9_]+$/.test(db.database) ||
        [env.PRISMA_DATABASE_URL, env.STAGING_DATABASE_URL].some(value => value && databaseIdentity(value).id === db.id)) {
      throw new Error("Restore is restricted to a separate local akq_restore_* database.");
    }
    const count = await sql(db, "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'");
    if (count !== "0") throw new Error("Refusing to restore into a nonempty database.");
    await pg("pg_restore", ["--no-password", "--dbname", db.database, "--no-owner", "--no-privileges",
      "--exit-on-error", "--single-transaction", path], db);
    console.log("Local recovery completed.");
  });
  console.log("Authentication and archive catalog verified.");
}
