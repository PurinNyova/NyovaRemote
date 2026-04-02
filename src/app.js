const path = require('path');
const express = require('express');

const {
  listHosts,
  getHostById,
  createHost,
  updateHost,
  updateHostStatus,
  deleteHost,
  findHostByAddress,
} = require('./services/hostsService');
const {
  listPresets,
  getPresetById,
  createPreset,
  updatePreset,
  deletePreset,
} = require('./services/presetsService');
const { listHistory, addHistoryEntry } = require('./services/historyService');
const {
  listCredentials,
  getCredentialById,
  createCredential,
  updateCredential,
  deleteCredential,
} = require('./services/credentialsService');
const {
  pingHost,
  discoverHostsOnLan,
  launchRdp,
  executeScriptOnHost,
  restartHost,
  shutdownHost,
  executeTerminalOnHost,
} = require('./services/remoteService');
const {
  validateHostPayload,
  validateHostImportPayload,
  validatePresetPayload,
  validateCredentialPayload,
  validateTerminalPayload,
} = require('./lib/validation');

function createApp() {
  const app = express();

  app.use(express.json());
  app.use(express.static(path.join(process.cwd(), 'frontend', 'dist')));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'NyovaRemote',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/hosts', (_req, res) => {
    res.json(listHosts());
  });

  app.get('/api/hosts/discover', async (_req, res) => {
    try {
      const existingHosts = listHosts();
      const existingAddresses = new Map(
        existingHosts.map((host) => [String(host.address || '').trim().toLowerCase(), host]),
      );

      const discoveredHosts = await discoverHostsOnLan();
      const response = discoveredHosts.map((host) => {
        const existingHost = existingAddresses.get(host.address.toLowerCase()) || null;

        return {
          ...host,
          isKnown: Boolean(existingHost),
          existingHostId: existingHost ? existingHost.id : null,
        };
      });

      return res.json({ hosts: response });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/hosts', (req, res) => {
    const errors = validateHostPayload(req.body);
    if (errors.length) {
      return res.status(400).json({ errors });
    }

    const credentialId = req.body.credentialId ?? null;
    if (credentialId) {
      const credential = getCredentialById(credentialId);
      if (!credential) {
        return res.status(400).json({ error: 'Credential profile not found.' });
      }
    }

    const host = createHost({
      name: req.body.name.trim(),
      address: req.body.address.trim(),
      notes: (req.body.notes || '').trim(),
      credentialId,
    });

    return res.status(201).json(host);
  });

  app.post('/api/hosts/import', (req, res) => {
    const errors = validateHostImportPayload(req.body);
    if (errors.length) {
      return res.status(400).json({ errors });
    }

    const imported = [];
    const skipped = [];
    const seenAddresses = new Set();

    for (const item of req.body.hosts) {
      const credentialId = item.credentialId ?? null;
      const normalizedAddress = item.address.trim().toLowerCase();

      if (seenAddresses.has(normalizedAddress)) {
        skipped.push({
          name: item.name.trim(),
          address: item.address.trim(),
          reason: 'Duplicate host in import payload.',
        });
        continue;
      }

      seenAddresses.add(normalizedAddress);

      if (credentialId) {
        const credential = getCredentialById(credentialId);
        if (!credential) {
          skipped.push({
            name: item.name.trim(),
            address: item.address.trim(),
            reason: 'Credential profile not found.',
          });
          continue;
        }
      }

      if (findHostByAddress(item.address)) {
        skipped.push({
          name: item.name.trim(),
          address: item.address.trim(),
          reason: 'Host already exists.',
        });
        continue;
      }

      imported.push(createHost({
        name: item.name.trim(),
        address: item.address.trim(),
        notes: (item.notes || '').trim(),
        discoverySource: item.discoverySource ? String(item.discoverySource).trim() : null,
        credentialId,
      }));
    }

    return res.status(201).json({
      imported,
      skipped,
      summary: {
        requested: req.body.hosts.length,
        imported: imported.length,
        skipped: skipped.length,
      },
    });
  });

  app.put('/api/hosts/:id', (req, res) => {
    const errors = validateHostPayload(req.body);
    if (errors.length) {
      return res.status(400).json({ errors });
    }

    const credentialId = req.body.credentialId ?? null;
    if (credentialId) {
      const credential = getCredentialById(credentialId);
      if (!credential) {
        return res.status(400).json({ error: 'Credential profile not found.' });
      }
    }

    const host = updateHost(req.params.id, {
      name: req.body.name.trim(),
      address: req.body.address.trim(),
      notes: (req.body.notes || '').trim(),
      credentialId,
    });

    if (!host) {
      return res.status(404).json({ error: 'Host not found.' });
    }

    return res.json(host);
  });

  app.delete('/api/hosts/:id', (req, res) => {
    const removed = deleteHost(req.params.id);

    if (!removed) {
      return res.status(404).json({ error: 'Host not found.' });
    }

    return res.status(204).send();
  });

  app.post('/api/hosts/:id/ping', async (req, res) => {
    const host = getHostById(req.params.id);

    if (!host) {
      return res.status(404).json({ error: 'Host not found.' });
    }

    try {
      const result = await pingHost(host.address);
      updateHostStatus(host.id, {
        lastStatus: result.ok ? 'online' : 'offline',
        lastSeenAt: new Date().toISOString(),
      });

      addHistoryEntry({
        type: 'ping',
        targetHostIds: [host.id],
        status: result.ok ? 'success' : 'failed',
        summary: `Ping ${result.ok ? 'succeeded' : 'failed'} for ${host.name}`,
        details: result,
      });

      return res.json(result);
    } catch (error) {
      addHistoryEntry({
        type: 'ping',
        targetHostIds: [host.id],
        status: 'failed',
        summary: `Ping failed for ${host.name}`,
        details: { error: error.message },
      });

      return res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/credentials', (_req, res) => {
    res.json(listCredentials());
  });

  app.post('/api/credentials', (req, res) => {
    const errors = validateCredentialPayload(req.body);
    if (errors.length) {
      return res.status(400).json({ errors });
    }

    const credential = createCredential({
      name: req.body.name.trim(),
      username: req.body.username.trim(),
      password: req.body.password,
      domain: (req.body.domain || '').trim(),
      authMode: (req.body.authMode || 'Default').trim(),
    });

    return res.status(201).json(credential);
  });

  app.put('/api/credentials/:id', (req, res) => {
    const errors = validateCredentialPayload(req.body);
    if (errors.length) {
      return res.status(400).json({ errors });
    }

    const credential = updateCredential(req.params.id, {
      name: req.body.name.trim(),
      username: req.body.username.trim(),
      password: req.body.password,
      domain: (req.body.domain || '').trim(),
      authMode: (req.body.authMode || 'Default').trim(),
    });

    if (!credential) {
      return res.status(404).json({ error: 'Credential profile not found.' });
    }

    return res.json(credential);
  });

  app.delete('/api/credentials/:id', (req, res) => {
    const removed = deleteCredential(req.params.id);

    if (!removed) {
      return res.status(404).json({ error: 'Credential profile not found.' });
    }

    return res.status(204).send();
  });

  app.get('/api/presets', (_req, res) => {
    res.json(listPresets());
  });

  app.post('/api/presets', (req, res) => {
    const errors = validatePresetPayload(req.body);
    if (errors.length) {
      return res.status(400).json({ errors });
    }

    const preset = createPreset({
      name: req.body.name.trim(),
      description: (req.body.description || '').trim(),
      scriptBlock: req.body.scriptBlock.trim(),
    });

    return res.status(201).json(preset);
  });

  app.put('/api/presets/:id', (req, res) => {
    const errors = validatePresetPayload(req.body);
    if (errors.length) {
      return res.status(400).json({ errors });
    }

    const preset = updatePreset(req.params.id, {
      name: req.body.name.trim(),
      description: (req.body.description || '').trim(),
      scriptBlock: req.body.scriptBlock.trim(),
    });

    if (!preset) {
      return res.status(404).json({ error: 'Preset not found.' });
    }

    return res.json(preset);
  });

  app.delete('/api/presets/:id', (req, res) => {
    const removed = deletePreset(req.params.id);

    if (!removed) {
      return res.status(404).json({ error: 'Preset not found.' });
    }

    return res.status(204).send();
  });

  app.post('/api/rdp/launch', async (req, res) => {
    const { hostId } = req.body || {};
    const host = getHostById(hostId);

    if (!host) {
      return res.status(404).json({ error: 'Host not found.' });
    }

    try {
      const result = await launchRdp(host.address);
      addHistoryEntry({
        type: 'rdp',
        targetHostIds: [host.id],
        status: 'success',
        summary: `RDP launched for ${host.name}`,
        details: result,
      });

      return res.json(result);
    } catch (error) {
      addHistoryEntry({
        type: 'rdp',
        targetHostIds: [host.id],
        status: 'failed',
        summary: `RDP failed for ${host.name}`,
        details: { error: error.message },
      });

      return res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/actions/restart', async (req, res) => {
    const { hostIds, credentialId } = req.body || {};

    if (!Array.isArray(hostIds) || hostIds.length === 0) {
      return res.status(400).json({ error: 'hostIds must be a non-empty array.' });
    }

    const credentialOverride = credentialId ? getCredentialById(credentialId) : null;
    if (credentialId && !credentialOverride) {
      return res.status(404).json({ error: 'Credential profile not found.' });
    }

    const hosts = hostIds.map((id) => getHostById(id)).filter(Boolean);
    if (hosts.length !== hostIds.length) {
      return res.status(404).json({ error: 'One or more hosts were not found.' });
    }

    const results = [];
    const credentialCache = new Map();

    for (const host of hosts) {
      const hostCredentialId = credentialId ?? host.credentialId ?? null;
      const resolvedCredential = credentialOverride
        || (hostCredentialId ? (credentialCache.get(hostCredentialId) ?? getCredentialById(hostCredentialId)) : null);
      if (hostCredentialId && resolvedCredential) {
        credentialCache.set(hostCredentialId, resolvedCredential);
      }

      if (hostCredentialId && !resolvedCredential && !credentialOverride) {
        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          credentialId: hostCredentialId,
          ok: false,
          stdout: '',
          stderr: 'Credential profile not found.',
        });
        continue;
      }

      try {
        const result = await restartHost(host.address, resolvedCredential);
        updateHostStatus(host.id, {
          lastStatus: result.ok ? 'restart-ok' : 'restart-failed',
          lastSeenAt: new Date().toISOString(),
        });

        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          credentialId: hostCredentialId,
          ...result,
        });
      } catch (error) {
        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          credentialId: hostCredentialId,
          ok: false,
          stdout: '',
          stderr: error.message,
        });
      }
    }

    const ok = results.every((item) => item.ok);
    const summaryCredentialId = credentialId
      || (hosts.every((host) => host.credentialId && host.credentialId === hosts[0].credentialId) ? hosts[0].credentialId : null);

    addHistoryEntry({
      type: 'restart',
      targetHostIds: hosts.map((host) => host.id),
      credentialId: summaryCredentialId,
      status: ok ? 'success' : 'partial',
      summary: `Restart requested for ${hosts.length} host(s)`,
      details: results,
    });

    return res.json({ ok, results });
  });

  app.post('/api/actions/shutdown', async (req, res) => {
    const { hostIds, credentialId } = req.body || {};

    if (!Array.isArray(hostIds) || hostIds.length === 0) {
      return res.status(400).json({ error: 'hostIds must be a non-empty array.' });
    }

    const credentialOverride = credentialId ? getCredentialById(credentialId) : null;
    if (credentialId && !credentialOverride) {
      return res.status(404).json({ error: 'Credential profile not found.' });
    }

    const hosts = hostIds.map((id) => getHostById(id)).filter(Boolean);
    if (hosts.length !== hostIds.length) {
      return res.status(404).json({ error: 'One or more hosts were not found.' });
    }

    const results = [];
    const credentialCache = new Map();

    for (const host of hosts) {
      const hostCredentialId = credentialId ?? host.credentialId ?? null;
      const resolvedCredential = credentialOverride
        || (hostCredentialId ? (credentialCache.get(hostCredentialId) ?? getCredentialById(hostCredentialId)) : null);
      if (hostCredentialId && resolvedCredential) {
        credentialCache.set(hostCredentialId, resolvedCredential);
      }

      if (hostCredentialId && !resolvedCredential && !credentialOverride) {
        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          credentialId: hostCredentialId,
          ok: false,
          stdout: '',
          stderr: 'Credential profile not found.',
        });
        continue;
      }

      try {
        const result = await shutdownHost(host.address, resolvedCredential);
        updateHostStatus(host.id, {
          lastStatus: result.ok ? 'shutdown-ok' : 'shutdown-failed',
          lastSeenAt: new Date().toISOString(),
        });

        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          credentialId: hostCredentialId,
          ...result,
        });
      } catch (error) {
        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          credentialId: hostCredentialId,
          ok: false,
          stdout: '',
          stderr: error.message,
        });
      }
    }

    const ok = results.every((item) => item.ok);
    const summaryCredentialId = credentialId
      || (hosts.every((host) => host.credentialId && host.credentialId === hosts[0].credentialId) ? hosts[0].credentialId : null);

    addHistoryEntry({
      type: 'shutdown',
      targetHostIds: hosts.map((host) => host.id),
      credentialId: summaryCredentialId,
      status: ok ? 'success' : 'partial',
      summary: `Shutdown requested for ${hosts.length} host(s)`,
      details: results,
    });

    return res.json({ ok, results });
  });

  app.post('/api/commands/execute', async (req, res) => {
    const { hostIds, presetId, credentialId } = req.body || {};
    const preset = getPresetById(presetId);

    if (!Array.isArray(hostIds) || hostIds.length === 0) {
      return res.status(400).json({ error: 'hostIds must be a non-empty array.' });
    }

    if (!preset) {
      return res.status(404).json({ error: 'Preset not found.' });
    }

    const credentialOverride = credentialId ? getCredentialById(credentialId) : null;
    if (credentialId && !credentialOverride) {
      return res.status(404).json({ error: 'Credential profile not found.' });
    }

    const hosts = hostIds.map((id) => getHostById(id)).filter(Boolean);
    if (hosts.length !== hostIds.length) {
      return res.status(404).json({ error: 'One or more hosts were not found.' });
    }

    const results = [];
    const credentialCache = new Map();

    for (const host of hosts) {
      const hostCredentialId = credentialId ?? host.credentialId ?? null;
      const resolvedCredential = credentialOverride
        || (hostCredentialId ? (credentialCache.get(hostCredentialId) ?? getCredentialById(hostCredentialId)) : null);
      if (hostCredentialId && resolvedCredential) {
        credentialCache.set(hostCredentialId, resolvedCredential);
      }

      if (hostCredentialId && !resolvedCredential && !credentialOverride) {
        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          credentialId: hostCredentialId,
          ok: false,
          stdout: '',
          stderr: 'Credential profile not found.',
        });
        continue;
      }

      try {
        const result = await executeScriptOnHost(host.address, preset.scriptBlock, resolvedCredential);
        updateHostStatus(host.id, {
          lastStatus: result.ok ? 'command-ok' : 'command-failed',
          lastSeenAt: new Date().toISOString(),
        });

        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          credentialId: hostCredentialId,
          ...result,
        });
      } catch (error) {
        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          credentialId: hostCredentialId,
          ok: false,
          stdout: '',
          stderr: error.message,
        });
      }
    }

    const ok = results.every((item) => item.ok);
    const summaryCredentialId = credentialId
      || (hosts.every((host) => host.credentialId && host.credentialId === hosts[0].credentialId) ? hosts[0].credentialId : null);

    addHistoryEntry({
      type: 'command',
      targetHostIds: hosts.map((host) => host.id),
      presetId: preset.id,
      credentialId: summaryCredentialId,
      status: ok ? 'success' : 'partial',
      summary: `Executed preset ${preset.name} on ${hosts.length} host(s)`,
      details: results,
    });

    return res.json({
      ok,
      preset: {
        id: preset.id,
        name: preset.name,
      },
      results,
    });
  });

  app.post('/api/terminal/execute', async (req, res) => {
    const errors = validateTerminalPayload(req.body);
    if (errors.length) {
      return res.status(400).json({ errors });
    }

    const { hostId, credentialId, command } = req.body;
    const host = getHostById(hostId);

    if (!host) {
      return res.status(404).json({ error: 'Host not found.' });
    }

    const effectiveCredentialId = credentialId ?? host.credentialId ?? null;
    const credential = effectiveCredentialId ? getCredentialById(effectiveCredentialId) : null;
    if (effectiveCredentialId && !credential) {
      return res.status(404).json({ error: 'Credential profile not found.' });
    }

    try {
      const result = await executeTerminalOnHost(host.address, command, credential);
      updateHostStatus(host.id, {
        lastStatus: result.ok ? 'terminal-ok' : 'terminal-failed',
        lastSeenAt: new Date().toISOString(),
      });

      addHistoryEntry({
        type: 'terminal',
        targetHostIds: [host.id],
        credentialId: effectiveCredentialId,
        status: result.ok ? 'success' : 'failed',
        summary: `Terminal executed on ${host.name}`,
        details: { hostId: host.id, address: host.address, ...result },
      });

      return res.json({
        ok: result.ok,
        host: { id: host.id, name: host.name, address: host.address },
        ...result,
      });
    } catch (error) {
      addHistoryEntry({
        type: 'terminal',
        targetHostIds: [host.id],
        credentialId: effectiveCredentialId,
        status: 'failed',
        summary: `Terminal failed on ${host.name}`,
        details: { error: error.message },
      });

      return res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/history', (_req, res) => {
    res.json(listHistory());
  });

  app.get('*', (_req, res) => {
    res.sendFile(path.join(process.cwd(), 'frontend', 'dist', 'index.html'));
  });

  return app;
}

module.exports = {
  createApp,
};
