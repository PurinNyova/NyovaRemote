const { randomUUID } = require('crypto');
const { readJson, writeJson } = require('../lib/storage');

const PRESETS_FILE = 'presets.json';
const DEFAULT_PRESETS = [
  {
    id: randomUUID(),
    name: 'Restart Spooler',
    description: 'Restart the Print Spooler service on a remote host.',
    scriptBlock: 'Restart-Service -Name Spooler -Force',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: randomUUID(),
    name: 'Get Top Processes',
    description: 'List the top 5 processes by CPU usage.',
    scriptBlock: 'Get-Process | Sort-Object CPU -Descending | Select-Object -First 5 Name, CPU, Id',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
];

function listPresets() {
  return readJson(PRESETS_FILE, DEFAULT_PRESETS);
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
