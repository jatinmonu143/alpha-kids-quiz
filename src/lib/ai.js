import OpenAI from "openai";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { extractJson } from "./openai.js";

const DEFAULT_OPENROUTER_MODEL = "google/gemma-4-26b-a4b-it:free";

function isOpenRouterModelUnavailable(error) {
  const status = error?.status ?? error?.response?.status;
  return (
    status === 404 &&
    /no endpoints found|no longer available on openrouter|no provider serves this model/i.test(error?.message)
  );
}

export function getAIProvider() {
  const p = String(process.env.AI_PROVIDER || "openai").trim().toLowerCase();
  if (p === "openrouter") return "openrouter";
  if (p === "gemini") return "gemini";
  return "openai";
}

function getOpenAIClient() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_openai_key") return null;
  return new OpenAI({ apiKey, maxRetries: 0 });
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_key") return null;
  return new GoogleGenerativeAI(apiKey);
}

function getOpenRouterClient() {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey || apiKey === "your_openrouter_key") return null;
  return new OpenAI({
    apiKey,
    maxRetries: 0,
    baseURL: "https://openrouter.ai/api/v1",
    defaultHeaders: {
      // Recommended by OpenRouter (optional but helpful for analytics).
      "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "http://localhost:3000",
      "X-Title": process.env.OPENROUTER_APP_NAME || "Kids AI Learning",
    },
  });
}

export function getAIClient() {
  const provider = getAIProvider();
  if (provider === "openrouter") return getOpenRouterClient();
  if (provider === "gemini") return getGeminiClient();
  return getOpenAIClient();
}

export async function generateJsonArrayWithAI({
  prompt,
  model,
  openaiModel = "gpt-4o-mini",
  geminiModel = "gemini-1.5-flash",
  openrouterModel = DEFAULT_OPENROUTER_MODEL,
  temperature = 0.7,
  allowFallback = true,
  deadline = Date.now() + 120000,
}) {
  const provider = getAIProvider();
  const client = getAIClient();
  if (!client) throw Object.assign(new Error("AI configuration missing."), { code: "AI_CONFIGURATION" });
  const requestOptions = () => {
    const timeout = Math.min(45000, deadline - Date.now());
    if (timeout <= 0) throw Object.assign(new Error("AI timeout."), { status: 504 });
    return { timeout };
  };

  if (provider === "openrouter") {
    const chosen = model || process.env.OPENROUTER_MODEL?.trim() || openrouterModel;
    async function generate(modelId) {
      const resp = await client.chat.completions.create({
        model: modelId,
        messages: [
          { role: "system", content: "Return JSON only. No markdown." },
          { role: "user", content: prompt },
        ],
        // GPT-5.4's OpenRouter endpoints do not advertise temperature support.
        temperature: modelId === "openai/gpt-5.4" ? undefined : temperature,
      }, requestOptions());
      if (resp.error || resp.choices?.[0]?.error) {
        const error = resp.error || resp.choices[0].error;
        throw Object.assign(new Error("Provider rejected generation."), { status: error.code });
      }
      return { provider, text: resp.choices?.[0]?.message?.content || "" };
    }

    try {
      return await generate(chosen);
    } catch (error) {
      if (!allowFallback || chosen === DEFAULT_OPENROUTER_MODEL || !isOpenRouterModelUnavailable(error)) throw error;
      return generate(DEFAULT_OPENROUTER_MODEL);
    }
  }

  if (provider === "openai") {
    const resp = await client.chat.completions.create({
      model: model || openaiModel,
      messages: [
        { role: "system", content: "Return JSON only. No markdown." },
        { role: "user", content: prompt },
      ],
      temperature,
    }, requestOptions());
    const text = resp.choices?.[0]?.message?.content || "";
    return { provider, text };
  }

  // Gemini: we rely on prompt instructions for strict JSON.
  // OpenRouter's provider/model ids will 404 on the direct Gemini API.
  const requested = String(model || "").trim();
  const chosen = requested && !requested.includes("/") ? requested : geminiModel;
  const m = client.getGenerativeModel({ model: chosen });
  const result = await m.generateContent(prompt + "\n\nReturn JSON only. No markdown.", requestOptions());
  const text = result?.response?.text?.() || "";
  return { provider, text };
}

export function parseJsonFromAIText(text) {
  return extractJson(text);
}
