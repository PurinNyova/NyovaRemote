const { randomUUID } = require('crypto');
const { readJson, writeJson } = require('../lib/storage');
const { BUILTIN_PRESETS } = require('./builtinPresets');

const PRESETS_FILE = 'presets.json';
const SEEDED_FILE = 'presets-seeded.json';

// Adds built-ins the user has never had, once each, so deleting or editing one sticks.
function seedBuiltinPresets(presets) {
  const seeded = new Set(readJson(SEEDED_FILE, []));
  const unseeded = BUILTIN_PRESETS.filter((preset) => !seeded.has(preset.id));
  if (!unseeded.length) {
    return presets;
  }

  // Name match covers presets from before built-ins had fixed IDs (e.g. the old "Restart Spooler").
  const existing = new Set(presets.flatMap((preset) => [preset.id, preset.name.toLowerCase()]));
  const timestamp = new Date().toISOString();
  const added = unseeded
    .filter((preset) => !existing.has(preset.id) && !existing.has(preset.name.toLowerCase()))
    .map((preset) => ({ ...preset, createdAt: timestamp, updatedAt: timestamp }));

  const nextPresets = [...presets, ...added];
  writeJson(PRESETS_FILE, nextPresets);
  writeJson(SEEDED_FILE, [...seeded, ...unseeded.map((preset) => preset.id)]);
  return nextPresets;
}

function listPresets() {
  return seedBuiltinPresets(readJson(PRESETS_FILE, []));
}

function getPresetById(id) {
  return listPresets().find((preset) => preset.id === id) || null;
}

function createPreset(payload) {
  const presets = listPresets();
  const timestamp = new Date().toISOString();
  const preset = {
    id: randomUUID(),
    name: payload.name,
    description: payload.description || '',
    scriptBlock: payload.scriptBlock,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  presets.push(preset);
  writeJson(PRESETS_FILE, presets);
  return preset;
}

function updatePreset(id, payload) {
  const presets = listPresets();
  const index = presets.findIndex((preset) => preset.id === id);

  if (index === -1) {
    return null;
  }

  presets[index] = {
    ...presets[index],
    name: payload.name,
    description: payload.description || '',
    scriptBlock: payload.scriptBlock,
    updatedAt: new Date().toISOString(),
  };

  writeJson(PRESETS_FILE, presets);
  return presets[index];
}

function deletePreset(id) {
  const presets = listPresets();
  const nextPresets = presets.filter((preset) => preset.id !== id);

  if (nextPresets.length === presets.length) {
    return false;
  }

  writeJson(PRESETS_FILE, nextPresets);
  return true;
}

module.exports = {
  listPresets,
  getPresetById,
  createPreset,
  updatePreset,
  deletePreset,
};
