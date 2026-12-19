import OpenAI from "openai";

export function getOpenAI() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === "your_openai_key") return null;
  return new OpenAI({ apiKey });
}

export function extractJson(text) {
  if (!text) return null;
  const trimmed = String(text).trim();
  try {
    return JSON.parse(trimmed);
  } catch (_) {}

  // Try fenced code blocks.
  const m = trimmed.match(/```json\\s*([\\s\\S]*?)\\s*```/i) || trimmed.match(/```\\s*([\\s\\S]*?)\\s*```/i);
  if (m?.[1]) {
    try {
      return JSON.parse(m[1]);
    } catch (_) {}
  }

  // Try to extract the first JSON array/object from a larger response.
  // Some models add a short explanation before/after the JSON.
  const firstBracket = trimmed.indexOf("[");
  const firstBrace = trimmed.indexOf("{");
  let start = -1;
  let open = "";
  let close = "";
  if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
    start = firstBracket;
    open = "[";
    close = "]";
  } else if (firstBrace !== -1) {
    start = firstBrace;
    open = "{";
    close = "}";
  }

  if (start !== -1) {
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < trimmed.length; i += 1) {
      const ch = trimmed[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\\\") esc = true;
        else if (ch === "\"") inStr = false;
        continue;
      }
      if (ch === "\"") {
        inStr = true;
        continue;
      }
      if (ch === open) depth += 1;
      if (ch === close) depth -= 1;
      if (depth === 0 && i > start) {
        const candidate = trimmed.slice(start, i + 1);
        try {
          return JSON.parse(candidate);
        } catch (_) {
          break;
        }
      }
    }
  }
  return null;
}
