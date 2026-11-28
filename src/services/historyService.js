const { randomUUID } = require('crypto');
const { readJson, writeJson } = require('../lib/storage');

const HISTORY_FILE = 'history.json';
const DEFAULT_HISTORY = [];
const HISTORY_LIMIT = 100;

function listHistory() {
  return readJson(HISTORY_FILE, DEFAULT_HISTORY)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function addHistoryEntry(payload) {
  const history = listHistory();
  const entry = {
    id: randomUUID(),
    type: payload.type,
    targetHostIds: payload.targetHostIds || [],
    presetId: payload.presetId || null,
    credentialId: payload.credentialId || null,
    status: payload.status,
    summary: payload.summary,
    details: payload.details || null,
    createdAt: new Date().toISOString(),
  };

  console.log(`[${entry.type}] ${entry.status}: ${entry.summary}`);
  const nextHistory = [entry, ...history].slice(0, HISTORY_LIMIT);
  writeJson(HISTORY_FILE, nextHistory);
  return entry;
}

module.exports = {
  listHistory,
  addHistoryEntry,
};
