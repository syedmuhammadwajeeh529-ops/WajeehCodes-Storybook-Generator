import { generateCompatibleText } from "./openai-compatible.js";

const SPEKA_BASE_URL = "https://speka.me/v1";
const SPEKA_DEFAULT_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

export function isSpekaConfigured() {
  return Boolean(process.env.SPEKA_API_KEY);
}

export function isSpekaFallbackEnabled() {
  return process.env.ENABLE_SPEKA_FALLBACK === "true" && isSpekaConfigured();
}

function ensureSpekaFallbackEnabled() {
  if (!isSpekaConfigured()) {
    throw new Error("SPEKA_API_KEY is not configured.");
  }
  if (process.env.ENABLE_SPEKA_FALLBACK !== "true") {
    throw new Error("Speka fallback is disabled to prevent unexpected paid usage. Set ENABLE_SPEKA_FALLBACK=true only after you have intentionally added Speka credit.");
  }
}

export function generateSpekaStory(prompt) {
  ensureSpekaFallbackEnabled();
  return generateCompatibleText({
    providerName: "Speka",
    baseUrl: SPEKA_BASE_URL,
    apiKey: process.env.SPEKA_API_KEY,
    model: process.env.SPEKA_MODEL || SPEKA_DEFAULT_MODEL,
    prompt
  });
}

export function generateSpekaStructured(prompt, schema) {
  ensureSpekaFallbackEnabled();
  return generateCompatibleText({
    providerName: "Speka",
    baseUrl: SPEKA_BASE_URL,
    apiKey: process.env.SPEKA_API_KEY,
    model: process.env.SPEKA_MODEL || SPEKA_DEFAULT_MODEL,
    prompt,
    schema
  });
}
