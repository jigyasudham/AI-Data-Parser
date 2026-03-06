// CommonJS version of server.js for use inside the Electron main process.
// Uses require() instead of import so Electron can load it without ESM restrictions.

const path = require("path");
const fs = require("fs");

// In the packaged Electron app, files live under resources/app/
// __dirname here is the electron/ subdirectory, so app root is one level up.
const appRoot = path.join(__dirname, "..");

// Load third-party packages by absolute path so Electron's module resolution
// quirks cannot interfere. __dirname = resources/app/electron/, appRoot = resources/app/
const express = require(path.join(appRoot, "node_modules", "express"));
const { createLogger, format, transports } = require(path.join(appRoot, "node_modules", "winston"));

// ─── Logger setup ────────────────────────────────────────────────────────────
const logsDir = path.join(appRoot, "logs");
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

const logFormat = format.printf(({ timestamp, level, message, ...meta }) => {
  const metaStr = Object.keys(meta).length ? " | " + JSON.stringify(meta) : "";
  return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
});

const logger = createLogger({
  level: "debug",
  format: format.combine(format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }), logFormat),
  transports: [
    new transports.Console({ format: format.combine(format.colorize(), format.timestamp({ format: "HH:mm:ss" }), logFormat) }),
    new transports.File({ filename: path.join(logsDir, "error.log"), level: "error" }),
    new transports.File({ filename: path.join(logsDir, "app.log") }),
  ],
});

// ─── Express app ─────────────────────────────────────────────────────────────
const app = express();
app.use(express.json({ limit: "50mb" }));

// ─── Frontend log receiver ───────────────────────────────────────────────────
app.post("/api/log", (req, res) => {
  const { level, message, data, timestamp } = req.body;
  const validLevels = ["info", "warn", "error", "debug"];
  const logLevel = validLevels.includes(level) ? level : "info";

  const meta = {};
  if (timestamp) meta.clientTime = timestamp;
  if (data !== undefined && data !== null) {
    if (data && typeof data === "object" && data.message) {
      meta.errorMessage = data.message;
      if (data.stack) meta.stack = data.stack;
    } else {
      meta.data = data;
    }
  }

  logger[logLevel](`[CLIENT] ${message}`, meta);
  res.status(204).end();
});

// ─── Anthropic Claude proxy ──────────────────────────────────────────────────
app.post("/api/anthropic", async (req, res) => {
  const { apiKey, ...messageBody } = req.body;

  if (!apiKey) {
    return res.status(400).json({ error: "Missing required field: apiKey" });
  }

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(messageBody),
    });

    const data = await response.json();

    if (!response.ok) {
      logger.error("Anthropic proxy: API returned error", { status: response.status, error: data?.error?.message || JSON.stringify(data) });
      return res.status(response.status).json(data);
    }

    logger.info("Anthropic proxy: request forwarded", { status: response.status, model: messageBody.model });
    res.json(data);
  } catch (error) {
    logger.error("Anthropic proxy error", { error: error.message });
    res.status(502).json({ error: `Proxy error: ${error.message}` });
  }
});

// ─── PDF proxy ───────────────────────────────────────────────────────────────
app.post("/api/fetch-pdf", async (req, res) => {
  const { url } = req.body;

  if (!url || typeof url !== "string") {
    return res.status(400).json({ error: "Missing required field: url" });
  }

  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return res.status(400).json({ error: "Invalid URL: must start with http:// or https://" });
  }

  logger.info("PDF proxy: fetching", { url });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      logger.error("PDF proxy: remote server error", { url, status: response.status, statusText: response.statusText });
      return res.status(response.status).json({ error: `Remote server returned ${response.status}: ${response.statusText}` });
    }

    const contentType = response.headers.get("content-type") || "application/pdf";
    const buffer = await response.arrayBuffer();

    logger.info("PDF proxy: fetch success", { url, contentType, bytes: buffer.byteLength });
    res.set("Content-Type", contentType);
    res.set("Content-Length", buffer.byteLength);
    res.send(Buffer.from(buffer));
  } catch (error) {
    if (error.name === "AbortError") {
      logger.error("PDF proxy: request timed out", { url });
      return res.status(504).json({ error: "Request timed out after 60 seconds" });
    }
    logger.error("PDF proxy error", { url, error: error.message });
    res.status(502).json({ error: `Proxy fetch failed: ${error.message}` });
  }
});

// ─── Serve built frontend ─────────────────────────────────────────────────────
const distDir = path.join(appRoot, "dist");
app.use(express.static(distDir));

app.get("/{*splat}", (req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});

// ─── Start ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  logger.info(`Server running on http://localhost:${PORT}`);
  logger.info(`Log files: ${logsDir}`);
});
