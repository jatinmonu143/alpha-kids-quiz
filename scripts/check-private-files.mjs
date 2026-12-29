import { execFileSync, spawnSync } from "node:child_process";

// Check the index, including force-added files. Never print matching lines.
const tracked = execFileSync("git", ["ls-files", "--cached", "-z"], { encoding: "utf8" });
const privateFiles = tracked.split("\0").filter((path) => {
  const name = path.split("/").at(-1);
  if (!name || name === ".env.example") return false;
  return /^\.env|^client_secret.*\.json$|^client_.*\.apps\.googleusercontent\.com\.plist$|^key\.properties$|\.(?:db(?:-.*)?|sqlite.*|akq(?:\.partial)?|dump|backup|sql\.gz|pgpass|pgdump|ops\.env|pem|key|p8|p12|jks|keystore|mobileprovision)$/i.test(name);
});

const signatures = [
  "-----BEGIN (RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----",
  "sk-(or-v1-|proj-)[A-Za-z0-9_-]{32,}",
  "GOCSPX-[A-Za-z0-9_-]{16,}",
  "re_[A-Za-z0-9]{8}_[A-Za-z0-9]{18,}",
  "postgres(ql)?://[^/[:space:]]+:[^/@[:space:]]{12,}@",
];
const scan = spawnSync("git", ["grep", "--cached", "-I", "-l", "-z", "-E", "-e", signatures.join("|"), "--", ".", ":(exclude)scripts/check-private-files.mjs"], { encoding: "utf8" });
if (![0, 1].includes(scan.status)) throw new Error("Could not check the index for credentials.");
privateFiles.push(...scan.stdout.split("\0").filter(Boolean));
if (privateFiles.length) {
  console.error("Remove private files or potential credentials from the Git index before committing.");
  for (const path of privateFiles) console.error(JSON.stringify(path));
  process.exitCode = 1;
} else {
  console.log("No private filenames or recognized credential patterns in the Git index.");
}
