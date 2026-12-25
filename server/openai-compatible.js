const DEFAULT_TIMEOUT_MS = 45_000;

function getContent(message) {
  const content = message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => typeof part?.text === "string" ? part.text : "")
      .join("\n")
      .trim();
  }
  return "";
}

function parseResponseBody(raw, providerName, status) {
  if (!raw.trim()) {
    throw new Error(`${providerName} returned an empty HTTP response (status ${status}).`);
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(
      `${providerName} returned a non-JSON HTTP response (status ${status}): ${raw.slice(0, 300)}`
    );
  }
}

function formatProviderError(providerName, response, data) {
  const detail = data?.error?.message || data?.message || data?.error || "Unknown provider error";
  const code = data?.error?.code || data?.code;
  const suffix = code ? ` [${code}]` : "";
  return new Error(`${providerName} request failed with HTTP ${response.status}${suffix}: ${String(detail).slice(0, 500)}`);
}

export function parseJsonContent(content, providerName) {
  if (!content) {
    throw new Error(`${providerName} returned an empty structured response.`);
  }

  const cleaned = content
    .replace(/^\s*```(?:json|jsonc)?\s*/i, "")
    .replace(/\s*```\s*$/, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        // Preserve the provider-specific parse error below.
      }
    }
    throw new Error(`${providerName} returned invalid or incomplete JSON.`);
  }
}

export function validateSchema(value, schema, path = "$") {
  if (!schema || typeof schema !== "object") return;

  const fail = (reason) => {
    throw new Error(`Structured response schema validation failed at ${path}: ${reason}`);
  };

  if (schema.enum && !schema.enum.some((entry) => Object.is(entry, value))) {
    fail(`value is not one of the allowed options`);
  }

  if (schema.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) fail("expected an object");
    for (const key of schema.required ?? []) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) fail(`missing required field "${key}"`);
    }
    if (schema.additionalProperties === false && schema.properties) {
      for (const key of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(schema.properties, key)) {
          fail(`unexpected field "${key}"`);
        }
      }
    }
    for (const [key, childSchema] of Object.entries(schema.properties ?? {})) {
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        validateSchema(value[key], childSchema, `${path}.${key}`);
      }
    }
  } else if (schema.type === "array") {
    if (!Array.isArray(value)) fail("expected an array");
    if (Number.isInteger(schema.minItems) && value.length < schema.minItems) fail(`expected at least ${schema.minItems} items`);
    if (Number.isInteger(schema.maxItems) && value.length > schema.maxItems) fail(`expected no more than ${schema.maxItems} items`);
    if (schema.items) value.forEach((item, index) => validateSchema(item, schema.items, `${path}[${index}]`));
  } else if (schema.type === "string") {
    if (typeof value !== "string") fail("expected a string");
    if (Number.isInteger(schema.minLength) && value.length < schema.minLength) fail(`expected at least ${schema.minLength} characters`);
  } else if (schema.type === "integer") {
    if (!Number.isInteger(value)) fail("expected an integer");
  } else if (schema.type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) fail("expected a number");
  } else if (schema.type === "boolean" && typeof value !== "boolean") {
    fail("expected a boolean");
  }
}

export async function generateCompatibleText({
  providerName,
  baseUrl,
  apiKey,
  model,
  prompt,
  schema,
  timeoutMs = DEFAULT_TIMEOUT_MS
}) {
  if (!apiKey) throw new Error(`${providerName} API key is not configured.`);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const messages = [];
  if (schema) {
    messages.push({
      role: "system",
      content: "Return exactly one valid JSON object and no Markdown or commentary. Follow this JSON Schema exactly: " + JSON.stringify(schema)
    });
  }
  messages.push({ role: "user", content: prompt });

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages,
        ...(schema ? { response_format: { type: "json_object" } } : {})
      }),
      signal: controller.signal
    });

    const raw = await response.text();
    const data = parseResponseBody(raw, providerName, response.status);

    if (!response.ok) throw formatProviderError(providerName, response, data);

    const choice = data?.choices?.[0];
    const content = getContent(choice?.message);

    if (!content) {
      const reason = choice?.finish_reason ? ` (finish reason: ${choice.finish_reason})` : "";
      throw new Error(`${providerName} returned no usable content${reason}.`);
    }

    if (!schema) return content;

    const parsed = parseJsonContent(content, providerName);
    validateSchema(parsed, schema);
    return parsed;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(`${providerName} request timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}
