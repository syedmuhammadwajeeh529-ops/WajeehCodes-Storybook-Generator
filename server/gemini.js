import { GoogleGenAI } from "@google/genai";
import { parseJsonContent, validateSchema } from "./openai-compatible.js";
import {
  generateStory as openRouterGenerateStory,
  generateStructured as openRouterGenerateStructured,
} from "./openrouter.js";
import {
  generateKenariStory,
  generateKenariStructured,
  isKenariConfigured,
} from "./kenari.js";
import {
  generateSpekaStory,
  generateSpekaStructured,
  isSpekaFallbackEnabled,
} from "./speka.js";

const GEMINI_MODEL = "gemini-3.8-flash";
const GEMINI_TIMEOUT_MS = 25_000;
let geminiQuotaCooldownUntil = 0;

function withTimeout(promise, timeoutMs, provider) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(
      () => reject(new Error(`${provider} request timed out after ${Math.round(timeoutMs / 1000)} seconds.`)),
      timeoutMs
    );
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  return new GoogleGenAI({ apiKey });
}

function extractResponseText(response) {
  let text = response?.text;

  if (typeof text !== "string" || !text.trim()) {
    const parts = response?.candidates?.flatMap(
      (candidate) => candidate.content?.parts ?? []
    );
    text = parts
      ?.filter((part) => typeof part.text === "string" && !part.thought)
      .map((part) => part.text)
      .join("\n");
  }

  if (typeof text !== "string" || !text.trim()) {
    const reason =
      response?.promptFeedback?.blockReason ||
      response?.candidates?.[0]?.finishReason ||
      "empty response";
    throw new Error(`Gemini returned no usable text: ${reason}`);
  }

  return text.trim();
}

function getGeminiQuotaRetryMs(error) {
  const message = String(error?.message || error || "");
  if (!/429|RESOURCE_EXHAUSTED|quota exceeded|free_tier_requests/i.test(message)) {
    return 0;
  }

  const secondsMatch = message.match(/retryDelay["']?\s*:\s*["']?(\d+(?:\.\d+)?)s/i);
  if (secondsMatch) return Math.max(30_000, Number(secondsMatch[1]) * 1000);

  const retryMatch = message.match(/retry in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i);
  if (retryMatch) {
    const seconds =
      Number(retryMatch[1] || 0) * 3600 +
      Number(retryMatch[2] || 0) * 60 +
      Number(retryMatch[3] || 0);
    if (seconds > 0) return seconds * 1000;
  }

  return 60 * 60 * 1000;
}

async function generateWithGemini(prompt, schema) {
  if (Date.now() < geminiQuotaCooldownUntil) {
    const minutes = Math.ceil((geminiQuotaCooldownUntil - Date.now()) / 60_000);
    throw new Error(`Gemini quota cooldown is active. Skipping Gemini for approximately ${minutes} more minute(s).`);
  }

  try {
    const ai = getGeminiClient();
    const response = await withTimeout(
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        ...(schema ? {
          config: {
            responseMimeType: "application/json",
            responseJsonSchema: schema,
          },
        } : {}),
      }),
      GEMINI_TIMEOUT_MS,
      schema ? "Gemini structured generation" : "Gemini text generation"
    );
    const text = extractResponseText(response);
    if (schema) {
      const parsed = parseJsonContent(text, "Gemini");
      validateSchema(parsed, schema);
      return parsed;
    }
    return text;
  } catch (error) {
    const cooldownMs = getGeminiQuotaRetryMs(error);
    if (cooldownMs) {
      geminiQuotaCooldownUntil = Date.now() + cooldownMs;
      console.warn(
        `Gemini quota exhausted. Skipping Gemini for ${Math.ceil(cooldownMs / 60_000)} minute(s) before retrying.`
      );
    }
    throw error;
  }
}

async function runProviderFallbacks(prompt, schema) {
  const failures = [];
  const providers = [];

  if (process.env.GEMINI_API_KEY) {
    providers.push({
      name: "Gemini",
      run: () => generateWithGemini(prompt, schema),
    });
  }
  if (process.env.OPENROUTER_API_KEY) {
    providers.push({
      name: "OpenRouter",
      run: () => schema
        ? openRouterGenerateStructured(prompt, schema)
        : openRouterGenerateStory(prompt),
    });
  }
  if (isKenariConfigured()) {
    providers.push({
      name: "Kenari",
      run: () => schema
        ? generateKenariStructured(prompt, schema)
        : generateKenariStory(prompt),
    });
  }
  if (isSpekaFallbackEnabled()) {
    providers.push({
      name: "Speka",
      run: () => schema
        ? generateSpekaStructured(prompt, schema)
        : generateSpekaStory(prompt),
    });
  }

  if (!providers.length) {
    throw new Error(
      "No AI providers are configured. Add GEMINI_API_KEY, OPENROUTER_API_KEY or KENARI_API_KEY. Speka is optional and requires explicit paid-fallback opt-in."
    );
  }

  for (const provider of providers) {
    try {
      const result = await provider.run();
      if (schema && (!result || typeof result !== "object" || Array.isArray(result))) {
        throw new Error(`${provider.name} did not return a JSON object.`);
      }
      return result;
    } catch (error) {
      failures.push(`${provider.name}: ${error?.message || "Unknown error"}`);
      console.warn(`${provider.name} generation failed. Trying the next configured provider:`, error?.message);
    }
  }

  const operation = schema ? "Structured generation" : "Story generation";
  throw new Error(`${operation} failed with all configured providers. ${failures.join(" | ")}`);
}

export async function generateStory(prompt) {
  if (typeof prompt !== "string" || !prompt.trim()) {
    throw new Error("A non-empty prompt is required.");
  }
  return runProviderFallbacks(prompt, null);
}

export async function generateStructured(prompt, schema) {
  if (typeof prompt !== "string" || !prompt.trim()) {
    throw new Error("A non-empty prompt is required.");
  }
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
    throw new Error("A valid JSON schema is required.");
  }
  return runProviderFallbacks(prompt, schema);
}
