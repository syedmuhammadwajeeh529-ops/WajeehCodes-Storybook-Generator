const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

async function callOpenRouter(body) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured.");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25_000);
  let response;

  try {
    response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("OpenRouter request timed out after 25 seconds.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data?.error?.message || `OpenRouter request failed with status ${response.status}`
    );
  }

  return data;
}

export async function generateStory(prompt) {
  const data = await callOpenRouter({
    model: "openrouter/free",
    messages: [
      {
        role: "user",
        content: prompt
      }
    ]
  });

  return data.choices?.[0]?.message?.content || "";
}

export async function generateStructured(prompt, schema) {
  const data = await callOpenRouter({
    model: "openrouter/free",
    provider: {
      require_parameters: true
    },
    messages: [
      {
        role: "user",
        content: prompt
      }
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

  const content = data.choices?.[0]?.message?.content;

  console.log("OpenRouter structured content:", content);

  if (!content) {
    throw new Error("OpenRouter returned an empty response.");
  }

  try {
    return JSON.parse(content);
  } catch {
    throw new Error(
      "OpenRouter returned a non-JSON response for a structured request."
    );
  }
}