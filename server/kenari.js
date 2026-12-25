import { generateCompatibleText } from "./openai-compatible.js";

const KENARI_BASE_URL = "https://kenari.id/v1";
const KENARI_DEFAULT_MODEL = "kenari-free";

export function isKenariConfigured() {
  return Boolean(process.env.KENARI_API_KEY);
}

export function generateKenariStory(prompt) {
  return generateCompatibleText({
    providerName: "Kenari",
    baseUrl: KENARI_BASE_URL,
    apiKey: process.env.KENARI_API_KEY,
    model: process.env.KENARI_MODEL || KENARI_DEFAULT_MODEL,
    prompt
  });
}

export function generateKenariStructured(prompt, schema) {
  return generateCompatibleText({
    providerName: "Kenari",
    baseUrl: KENARI_BASE_URL,
    apiKey: process.env.KENARI_API_KEY,
    model: process.env.KENARI_MODEL || KENARI_DEFAULT_MODEL,
    prompt,
    schema
  });
}
