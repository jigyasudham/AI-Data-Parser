/**
 * Frontend logger — mirrors every log entry to:
 *   1. Browser DevTools console (immediate, always available)
 *   2. Server /api/log endpoint → written to logs/app.log + logs/error.log
 *
 * Fire-and-forget: logging failures are silently swallowed so they never
 * interrupt the application flow.
 */

type LogLevel = "info" | "warn" | "error" | "debug";

function serializeData(data: unknown): unknown {
  if (data instanceof Error) {
    return { name: data.name, message: data.message, stack: data.stack };
  }
  return data;
}

function sendToServer(level: LogLevel, message: string, data?: unknown): void {
  fetch("/api/log", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      level,
      message,
      data: data !== undefined ? serializeData(data) : undefined,
      timestamp: new Date().toISOString(),
    }),
  }).catch(() => {
    // Server may not be running (e.g., standalone Tauri build) — ignore silently
  });
}

function log(level: LogLevel, message: string, data?: unknown): void {
  // Console output
  const consoleMethod = level === "debug" ? "log" : level;
  if (data !== undefined) {
    console[consoleMethod](`[${level.toUpperCase()}] ${message}`, data);
  } else {
    console[consoleMethod](`[${level.toUpperCase()}] ${message}`);
  }

  sendToServer(level, message, data);
}

export const logger = {
  info:  (message: string, data?: unknown) => log("info",  message, data),
  warn:  (message: string, data?: unknown) => log("warn",  message, data),
  error: (message: string, data?: unknown) => log("error", message, data),
  debug: (message: string, data?: unknown) => log("debug", message, data),
};
