const fs = require('fs');
const path = require('path');

const dataDir = path.join(process.cwd(), 'data');

function ensureDir() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

function resolveFile(fileName) {
  ensureDir();
  return path.join(dataDir, fileName);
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
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
}

module.exports = {
  readJson,
  writeJson,
};
