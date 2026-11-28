const { randomUUID } = require('crypto');
const { readJson, writeJson } = require('../lib/storage');

const HOSTS_FILE = 'hosts.json';
const DEFAULT_HOSTS = [];

function normalizeHost(host) {
  return {
    credentialId: null,
    discoverySource: null,
    macAddress: null,
    lastStatus: 'unknown',
    lastSeenAt: null,
    notes: '',
    ...host,
    credentialId: host.credentialId ?? null,
    discoverySource: host.discoverySource ?? null,
  };
}

function listHosts() {
  return readJson(HOSTS_FILE, DEFAULT_HOSTS).map(normalizeHost);
}

function getHostById(id) {
  return listHosts().find((host) => host.id === id) || null;
}

function createHost(payload) {
  const hosts = listHosts();
  const timestamp = new Date().toISOString();
  const host = {
    id: randomUUID(),
    name: payload.name,
    address: payload.address,
    notes: payload.notes || '',
    discoverySource: payload.discoverySource ?? null,
    macAddress: payload.macAddress ?? null,
    credentialId: payload.credentialId ?? null,
    lastStatus: 'unknown',
    lastSeenAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  hosts.push(host);
  writeJson(HOSTS_FILE, hosts);
  return host;
}

function updateHost(id, payload) {
  const hosts = listHosts();
  const index = hosts.findIndex((host) => host.id === id);

  if (index === -1) {
    return null;
  }

  hosts[index] = {
    ...hosts[index],
    name: payload.name,
    address: payload.address,
    notes: payload.notes || '',
    discoverySource: payload.discoverySource ?? hosts[index].discoverySource ?? null,
    macAddress: payload.macAddress ?? hosts[index].macAddress ?? null,
    credentialId: payload.credentialId ?? null,
    updatedAt: new Date().toISOString(),
  };

  writeJson(HOSTS_FILE, hosts);
  return hosts[index];
}

function updateHostStatus(id, statusPatch) {
  const hosts = listHosts();
  const index = hosts.findIndex((host) => host.id === id);

  if (index === -1) {
    return null;
  }

  hosts[index] = {
    ...hosts[index],
    ...statusPatch,
    updatedAt: new Date().toISOString(),
  };

  writeJson(HOSTS_FILE, hosts);
  return hosts[index];
}

function deleteHost(id) {
  const hosts = listHosts();
  const nextHosts = hosts.filter((host) => host.id !== id);

  if (nextHosts.length === hosts.length) {
    return false;
  }

  writeJson(HOSTS_FILE, nextHosts);
  return true;
}

function findHostByAddress(address) {
  const normalizedAddress = String(address || '').trim().toLowerCase();
  if (!normalizedAddress) {
    return null;
  }

  return listHosts().find((host) => String(host.address || '').trim().toLowerCase() === normalizedAddress) || null;
}

module.exports = {
  listHosts,
  getHostById,
  createHost,
  updateHost,
  updateHostStatus,
  deleteHost,
  findHostByAddress,
};
