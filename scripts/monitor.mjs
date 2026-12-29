import { environment, siteOrigin } from "../src/lib/deployment.mjs";

async function get(url, token, target) {
  const result = await fetch(url, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
    headers: token ? { authorization: "Bearer " + token } : {},
  });
  if (!result.ok) throw new Error("Probe failed.");
  if (target && result.headers.get("x-akq-environment") !== target) throw new Error("Environment mismatch.");
  return result.json();
}

// Run externally so it can detect an outage of the application itself.
export async function monitor(env) {
  const target = environment(env);
  if (target === "development" || !(env.MONITORING_TOKEN?.length >= 32)) throw new Error("Check monitoring settings.");
  const url = siteOrigin(env.NEXT_PUBLIC_SITE_URL, target);
  const issues = [];
  try {
    const health = await get(new URL("/api/health", url), null, target);
    if (health.ok !== true) throw new Error();
    const counters = await get(new URL("/api/ops/status", url), env.MONITORING_TOKEN);
    if (counters.environment !== target || !Array.isArray(counters.alerts)) throw new Error();
    for (const code of counters.alerts) {
      if (!/^[a-z_]{1,32}$/.test(code)) throw new Error();
      issues.push(code);
    }
  } catch { issues.push("service_unavailable"); }
  if (!issues.length) return console.log(target, "service healthy.");
  const text = "AlphaKidsQuiz " + target + " alert: " + issues.join(", ");
  console.error(text);
  process.exitCode = 1;
  if (env.ALERT_WEBHOOK_URL) {
    const endpoint = new URL(env.ALERT_WEBHOOK_URL);
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) throw new Error("Use a private HTTPS webhook.");
    const response = await fetch(endpoint, {
      method: "POST", redirect: "error", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }), signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Alert delivery failed.");
  }
}
