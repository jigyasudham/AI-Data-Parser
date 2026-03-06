const { app, BrowserWindow, shell, dialog } = require("electron");
const http = require("http");
const path = require("path");
const Module = require("module");

// Ensure requires in server.cjs can find node_modules at the app root
// (needed when running from the packaged release/win-unpacked folder)
const appRoot = path.join(__dirname, "..");
Module.globalPaths.push(path.join(appRoot, "node_modules"));

let mainWindow = null;

// ─── Wait for Express server to be ready ─────────────────────────────────────
function waitForServer(url, maxAttempts = 40) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const check = () => {
      http
        .get(url, () => resolve())
        .on("error", () => {
          attempts++;
          if (attempts >= maxAttempts) {
            reject(new Error(`Server did not start after ${maxAttempts} attempts`));
          } else {
            setTimeout(check, 500);
          }
        });
    };
    check();
  });
}

// ─── Start Express server ─────────────────────────────────────────────────────
function startServer() {
  require("./server.cjs");
}

// ─── Create the app window ────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: "LLM Data Extractor",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Load the Express server URL
  mainWindow.loadURL("http://localhost:3000");

  // Open external links in the OS browser, not inside the app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// ─── App lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(async () => {
  try {
    startServer();
    await waitForServer("http://localhost:3000");
    createWindow();
  } catch (err) {
    console.error("Failed to start server:", err);
    dialog.showErrorBox(
      "Startup Failed",
      `The server failed to start:\n\n${err?.message || err}\n\nPlease check that port 3000 is not already in use.`
    );
    app.quit();
  }
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("activate", () => {
  if (mainWindow === null) createWindow();
});
