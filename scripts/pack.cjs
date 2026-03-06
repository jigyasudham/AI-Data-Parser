/**
 * Manual Electron packager — bypasses electron-builder entirely.
 * Copies the electron binary + app files into release/win-unpacked/
 * without any code signing or winCodeSign download.
 *
 * Usage: node scripts/pack.cjs
 */

const fs   = require("fs");
const path = require("path");

const ROOT    = path.join(__dirname, "..");
const DIST    = path.join(ROOT, "release", "win-unpacked");
const APP_DIR = path.join(DIST, "resources", "app");
const ELECTRON_SRC = path.join(ROOT, "node_modules", "electron", "dist");

// ─── Helpers ─────────────────────────────────────────────────────────────────
function log(msg) { process.stdout.write(msg + "\n"); }

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath  = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isSymbolicLink()) {
      // Skip symlinks — not needed on Windows
      continue;
    } else if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function copyItem(src, destDir) {
  const name     = path.basename(src);
  const destPath = path.join(destDir, name);
  const stat     = fs.statSync(src);
  if (stat.isDirectory()) {
    copyDir(src, destPath);
  } else {
    fs.copyFileSync(src, destPath);
  }
}

// ─── 1. Clean output dir ─────────────────────────────────────────────────────
log("Cleaning release/win-unpacked ...");
if (fs.existsSync(DIST)) fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// ─── 2. Copy Electron dist (binary + DLLs) ───────────────────────────────────
log("Copying Electron runtime ...");
copyDir(ELECTRON_SRC, DIST);

// ─── 3. Rename electron.exe → app name ───────────────────────────────────────
const exeSrc  = path.join(DIST, "electron.exe");
const exeDest = path.join(DIST, "LLM Data Extractor.exe");
if (fs.existsSync(exeSrc)) {
  fs.renameSync(exeSrc, exeDest);
  log("Renamed electron.exe -> LLM Data Extractor.exe");
}

// ─── 4. Create resources/app directory ───────────────────────────────────────
fs.mkdirSync(APP_DIR, { recursive: true });

// ─── 5. Copy app files into resources/app ────────────────────────────────────
const filesToCopy = ["dist", "server.js", "electron", "package.json"];
for (const item of filesToCopy) {
  const src = path.join(ROOT, item);
  if (fs.existsSync(src)) {
    log(`Copying ${item} ...`);
    copyItem(src, APP_DIR);
  } else {
    log(`WARNING: ${item} not found, skipping`);
  }
}

// ─── 6. Copy node_modules (production deps only via filtering) ────────────────
log("Copying node_modules (this may take a minute) ...");
const NODE_SRC  = path.join(ROOT, "node_modules");
const NODE_DEST = path.join(APP_DIR, "node_modules");

// Skip devDependency-only packages and build tools to reduce size
const SKIP_PACKAGES = new Set([
  "electron", "electron-builder", "@tauri-apps", "typescript",
  "typescript-eslint", "@eslint", "eslint", "eslint-plugin-react-hooks",
  "eslint-plugin-react-refresh", "globals", "vite", "@vitejs",
  "autoprefixer", "tailwindcss", "postcss", "concurrently",
  "@types", "7zip-bin", "app-builder-bin", "app-builder-lib",
  "builder-util", "builder-util-runtime", "dmg-builder", "electron-publish",
]);

fs.mkdirSync(NODE_DEST, { recursive: true });
for (const pkg of fs.readdirSync(NODE_SRC)) {
  if (SKIP_PACKAGES.has(pkg)) continue;
  // Skip scoped packages if the scope itself is in the skip set
  if (pkg.startsWith("@")) {
    const scope = pkg; // e.g. "@tauri-apps"
    if ([...SKIP_PACKAGES].some(s => scope.startsWith(s))) continue;
  }
  const src = path.join(NODE_SRC, pkg);
  try {
    copyItem(src, NODE_DEST); // copyItem appends basename(src) internally — pass parent dir
  } catch (e) {
    log(`  WARN: skipped ${pkg}: ${e.message}`);
  }
}

log("\nDone! Output: release/win-unpacked/LLM Data Extractor.exe");
log("Run that exe to launch the app.");
