const { randomUUID } = require('crypto');
const { readJson, writeJson } = require('../lib/storage');

const CREDENTIALS_FILE = 'credentials.json';
const DEFAULT_CREDENTIALS = [];

function listCredentials() {
  return readJson(CREDENTIALS_FILE, DEFAULT_CREDENTIALS);
}

function getCredentialById(id) {
  return listCredentials().find((credential) => credential.id === id) || null;
}

function createCredential(payload) {
  const credentials = listCredentials();
  const timestamp = new Date().toISOString();
  const credential = {
    id: randomUUID(),
    name: payload.name,
    username: payload.username,
    password: payload.password,
    domain: payload.domain || '',
    authMode: payload.authMode || 'Default',
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  credentials.push(credential);
  writeJson(CREDENTIALS_FILE, credentials);
  return credential;
}

function updateCredential(id, payload) {
  const credentials = listCredentials();
  const index = credentials.findIndex((credential) => credential.id === id);

  if (index === -1) {
    return null;
  }

  credentials[index] = {
    ...credentials[index],
    name: payload.name,
    username: payload.username,
    password: payload.password,
    domain: payload.domain || '',
    authMode: payload.authMode || 'Default',
    updatedAt: new Date().toISOString(),
  };

  writeJson(CREDENTIALS_FILE, credentials);
  return credentials[index];
}

function deleteCredential(id) {
  const credentials = listCredentials();
  const nextCredentials = credentials.filter((credential) => credential.id !== id);

  if (nextCredentials.length === credentials.length) {
    return false;
  }

  writeJson(CREDENTIALS_FILE, nextCredentials);
  return true;
}

module.exports = {
  listCredentials,
  getCredentialById,
  createCredential,
  updateCredential,
  deleteCredential,
};
