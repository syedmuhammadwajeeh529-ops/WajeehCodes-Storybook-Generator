import test from "node:test";
import assert from "node:assert/strict";
import { validateSchema, parseJsonContent } from "./openai-compatible.js";

test("parses JSON wrapped in a Markdown fence", () => {
  assert.deepEqual(
    parseJsonContent('```json\n{"ideas":[]}\n```', "Test provider"),
    { ideas: [] }
  );
});

test("extracts a JSON object surrounded by explanatory text", () => {
  assert.deepEqual(
    parseJsonContent('Here is the result:\n{"ok":true}\nDone.', "Test provider"),
    { ok: true }
  );
});

test("rejects incomplete JSON", () => {
  assert.throws(
    () => parseJsonContent('{"ideas":[', "Test provider"),
    /invalid or incomplete JSON/
  );
});

test("validates required nested fields and enum values", () => {
  const schema = {
    type: "object",
    required: ["ideas"],
    properties: {
      ideas: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          required: ["title"],
          properties: {
            title: { type: "string" },
            genre: { type: "string", enum: ["Fantasy", "Mystery"] }
          }
        }
      }
    }
  };

  assert.doesNotThrow(() => validateSchema(
    { ideas: [{ title: "A story", genre: "Fantasy" }] },
    schema
  ));
  assert.throws(() => validateSchema({ ideas: [] }, schema), /at least 1 items/);
  assert.throws(() => validateSchema(
    { ideas: [{ title: "A story", genre: "Romance" }] },
    schema
  ), /allowed options/);
});
