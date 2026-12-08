import http from "node:http";
import { generateStructured } from "./gemini.js";
import {
  createBook,
  getBook,
  listBooks,
  updateBook,
  deleteBook
} from "./books.js";
import { generateImage } from "./images.js";

const PORT = Number(process.env.PORT) || 3001;
const ALLOWED_ORIGINS = new Set(
  (process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

let databaseUnavailableLogged = false;

function writeJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json"
  });
  res.end(JSON.stringify(payload));
}

function isDatabaseConnectionError(error) {
  if (!error) return false;

  if (
    ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "PROTOCOL_CONNECTION_LOST"]
      .includes(error.code)
  ) {
    return true;
  }

  return Array.isArray(error.errors) &&
    error.errors.some(isDatabaseConnectionError);
}

async function runDatabaseOperation(operation) {
  const result = await operation();
  // A successful query means a previous database outage has recovered.
  databaseUnavailableLogged = false;
  return result;
}

const server = http.createServer(async (req, res) => {
  const requestOrigin = req.headers.origin;
  if (requestOrigin && ALLOWED_ORIGINS.has(requestOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", requestOrigin);
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method !== "POST") {
    writeJson(res, 404, { error: "Not found" });
    return;
  }

  try {
    let body = "";
    for await (const chunk of req) body += chunk;
    const data = body ? JSON.parse(body) : {};

    if (req.url === "/api/gemini") {
      const { prompt, schema } = data;

      if (!prompt || !schema) {
        writeJson(res, 400, {
          error: "prompt and schema are required"
        });
        return;
      }

      writeJson(res, 200, await generateStructured(prompt, schema));
      return;
    }

    if (req.url === "/api/images") {
      if (!data.prompt) {
        writeJson(res, 400, { error: "prompt is required" });
        return;
      }

      writeJson(res, 200, await generateImage(data.prompt));
      return;
    }

    if (req.url === "/api/books") {
      if (typeof data.title !== "string" || !data.title.trim()) {
        writeJson(res, 400, { error: "A generated or custom title is required" });
        return;
      }

      writeJson(
        res,
        201,
        await runDatabaseOperation(() => createBook(data))
      );
      return;
    }

    if (req.url.startsWith("/api/books/query")) {
      writeJson(
        res,
        200,
        await runDatabaseOperation(() => listBooks(data.limit))
      );
      return;
    }

    const getBookMatch = req.url.match(/^\/api\/books\/(\d+)\/get$/);

    if (getBookMatch) {
      const book = await runDatabaseOperation(() => getBook(getBookMatch[1]));

      if (!book) {
        writeJson(res, 404, { error: "Book not found" });
        return;
      }

      writeJson(res, 200, book);
      return;
    }

    const updateBookMatch = req.url.match(/^\/api\/books\/(\d+)$/);

    if (updateBookMatch) {
      const book = await runDatabaseOperation(() =>
        updateBook(updateBookMatch[1], data)
      );

      if (!book) {
        writeJson(res, 404, { error: "Book not found" });
        return;
      }

      writeJson(res, 200, book);
      return;
    }

    const deleteBookMatch = req.url.match(/^\/api\/books\/(\d+)\/delete$/);

    if (deleteBookMatch) {
      const deleted = await runDatabaseOperation(() =>
        deleteBook(deleteBookMatch[1])
      );

      if (!deleted) {
        writeJson(res, 404, { error: "Book not found" });
        return;
      }

      writeJson(res, 200, { success: true });
      return;
    }

    writeJson(res, 404, { error: "Not found" });
  } catch (error) {
    if (isDatabaseConnectionError(error)) {
      if (!databaseUnavailableLogged) {
        console.error(
          "MySQL is unavailable. Start the MySQL service and verify MYSQL_HOST, MYSQL_PORT, and MYSQL_DATABASE in .env.",
          error
        );
        databaseUnavailableLogged = true;
      }

      writeJson(res, 503, {
        code: "DATABASE_UNAVAILABLE",
        error: "The Storybook database is unavailable. Make sure MySQL Server is running and check MYSQL_HOST, MYSQL_PORT, and MYSQL_DATABASE in your .env file."
      });
      return;
    }

    console.error("API error:", error);
    writeJson(res, 500, { error: error?.message || "Server error" });
  }
});

server.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});
