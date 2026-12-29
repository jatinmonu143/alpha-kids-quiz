import { execFileSync } from "node:child_process";

// Check the index, including force-added files. Never print file contents.
const tracked = execFileSync("git", ["ls-files", "--cached", "-z"], { encoding: "utf8" });
const privateFiles = tracked.split("\0").filter((path) => {
  const name = path.split("/").at(-1);
  if (!name || name === ".env.example") return false;
  return /^\.env|^client_secret.*\.json$|^client_.*\.apps\.googleusercontent\.com\.plist$|^key\.properties$|\.(?:db(?:-.*)?|sqlite.*|pem|key|p8|p12|jks|keystore|mobileprovision)$/i.test(name);
});

if (privateFiles.length) {
  console.error("Remove private files from the Git index before committing.");
  for (const path of privateFiles) console.error(JSON.stringify(path));
  process.exitCode = 1;
} else {
  console.log("No private configuration or local database filenames in the Git index.");
}
