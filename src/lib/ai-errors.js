import { countEvent } from "@/lib/monitoring";

// Provider errors can include the API key, model prompt or raw response. Only
// send allowlisted codes and fixed messages to a client or monitoring system.
const errors = {
  AI_UNSAFE: [422, "Content failed the safety check. Change the topic and try again."],
  AI_CONFIGURATION: [503, "AI generation is not configured. Ask the administrator to set the provider key."],
  AI_CREDENTIALS: [502, "The AI provider rejected its key or permissions. Ask the administrator to check the provider settings."],
  AI_MODEL: [502, "The selected AI model is unavailable. Ask the administrator to check the model."],
  AI_BILLING: [502, "The AI provider has no available credits. Contact the administrator."],
  AI_BUSY: [429, "The AI provider has reached its request limit."],
  AI_TIMEOUT: [504, "The AI provider timed out. Retry or use the question bank."],
  AI_UNAVAILABLE: [503, "The AI provider is temporarily unavailable. Please try again later."],
  AI_INVALID: [502, "AI returned incomplete or invalid content. Nothing was saved. Retry generation."],
  AI_REQUEST: [502, "The AI provider could not accept these generation settings."],
};

export function aiProblem(err) {
  const status = Number(err?.status ?? err?.response?.status);
  let code = "AI_UNAVAILABLE";
  if (err?.code === "AI_UNSAFE") code = "AI_UNSAFE";
  else if (err?.code === "AI_CONFIGURATION") code = "AI_CONFIGURATION";
  else if (err?.code === "AI_INVALID" || err instanceof SyntaxError) code = "AI_INVALID";
  else if ([401, 403].includes(status)) code = "AI_CREDENTIALS";
  else if (status === 402) code = "AI_BILLING";
  else if (status === 404) code = "AI_MODEL";
  else if ([408, 504].includes(status) || /timeout|timed out|abort/i.test(String(err?.name) + " " + String(err?.message))) code = "AI_TIMEOUT";
  else if (status === 429 || /quota/i.test(err?.message)) code = "AI_BUSY";
  else if (status >= 400 && status < 500) code = "AI_REQUEST";
  const problem = { code, error: errors[code][1] };
  if (code === "AI_BUSY") {
    const header = err?.headers?.get?.("retry-after") ?? err?.headers?.["retry-after"];
    const delay = /^\d+$/.test(header ?? "") ? Number(header) : Math.ceil((Date.parse(header) - Date.now()) / 1000);
    problem.retryAfterSeconds = Number.isFinite(delay) ? Math.max(1, Math.min(delay, 86400)) : 60;
    problem.error += ` Try again in ${problem.retryAfterSeconds} seconds.`;
  }
  return problem;
}

export async function aiFailure(problem, area) {
  const { code, error, retryAfterSeconds } = problem;
  const headers = { "Cache-Control": "no-store" };
  if (retryAfterSeconds) headers["Retry-After"] = String(retryAfterSeconds);
  await countEvent(code, area);
  return Response.json({ code, error, retryAfterSeconds }, { status: errors[code][0], headers });
}

export function trackBatch(fallbackUsed, area) {
  return countEvent(fallbackUsed ? "ai_fallback" : "ai_saved", area);
}
