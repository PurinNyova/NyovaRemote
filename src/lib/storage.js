const fs = require('fs');
const path = require('path');

// Anchored to the repo root (not cwd) so starting the server from another folder still finds the same data.
// NYOVA_DATA_DIR lets tests use a throwaway folder instead of the real one.
function getDataDir() {
  return process.env.NYOVA_DATA_DIR || path.join(__dirname, '..', '..', 'data');
}

function ensureDir() {
  const dataDir = getDataDir();
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

function resolveFile(fileName) {
  ensureDir();
  return path.join(getDataDir(), fileName);
}

function readJson(fileName, fallback) {
  const filePath = resolveFile(fileName);

  if (!fs.existsSync(filePath)) {
    writeJson(fileName, fallback);
    return structuredClone(fallback);
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  return raw.trim() ? JSON.parse(raw) : structuredClone(fallback);
}

function writeJson(fileName, value) {
  const filePath = resolveFile(fileName);
  // Write-then-rename so a crash mid-write can't leave a truncated file behind.
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(value, null, 2));
  fs.renameSync(tempPath, filePath);
}

module.exports = {
  getDataDir,
  readJson,
  writeJson,
};
