import { parseJsonContent, validateSchema } from "./openai-compatible.js";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

async function callOpenRouter(body) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not configured.");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25_000);

  try {
    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://wajeehcodes.com",
        "X-Title": "WajeehCodes Storybook Generator"
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    const raw = await response.text();
    if (!raw.trim()) {
      throw new Error(`OpenRouter returned an empty HTTP response (status ${response.status}).`);
    }

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`OpenRouter returned a non-JSON HTTP response (status ${response.status}): ${raw.slice(0, 300)}`);
    }

    if (!response.ok) {
      const detail = data?.error?.message || data?.message || "Unknown provider error";
      const code = data?.error?.code || data?.error?.metadata?.provider_name || data?.code;
      throw new Error(`OpenRouter request failed with HTTP ${response.status}${code ? ` [${code}]` : ""}: ${String(detail).slice(0, 500)}`);
    }

    return data;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("OpenRouter request timed out after 25 seconds.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

function getMessageContent(message) {
  const content = message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content.map((part) => part?.text || "").join("\n").trim();
  }
  return "";
}

export async function generateStory(prompt) {
  const data = await callOpenRouter({
    model: "openrouter/free",
    messages: [{ role: "user", content: prompt }]
  });

  const content = getMessageContent(data.choices?.[0]?.message);
  if (!content) throw new Error("OpenRouter returned no usable story content.");
  return content;
}

export async function generateStructured(prompt, schema) {
  const data = await callOpenRouter({
    model: "openrouter/free",
    provider: { require_parameters: true },
    messages: [
      {
        role: "system",
        content: "Return exactly one valid JSON object matching the supplied schema. Do not include Markdown or commentary. Schema: " + JSON.stringify(schema)
      },
      { role: "user", content: prompt }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "structured_response",
        strict: true,
        schema
      }
    }
  });

  const content = getMessageContent(data.choices?.[0]?.message);
  const parsed = parseJsonContent(content, "OpenRouter");
  validateSchema(parsed, schema);
  return parsed;
}
