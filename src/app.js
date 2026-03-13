const path = require('path');
const express = require('express');

const {
  listHosts,
  getHostById,
  createHost,
  updateHost,
  updateHostStatus,
  deleteHost,
} = require('./services/hostsService');
const {
  listPresets,
  getPresetById,
  createPreset,
  updatePreset,
  deletePreset,
} = require('./services/presetsService');
const { listHistory, addHistoryEntry } = require('./services/historyService');
const { pingHost, launchRdp, executePresetOnHost } = require('./services/remoteService');
const { validateHostPayload, validatePresetPayload } = require('./lib/validation');

function createApp() {
  const app = express();

  app.use(express.json());
  app.use(express.static(path.join(process.cwd(), 'public')));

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

  app.post('/api/hosts', (req, res) => {
    const errors = validateHostPayload(req.body);
    if (errors.length) {
      return res.status(400).json({ errors });
    }

    const host = createHost({
      name: req.body.name.trim(),
      address: req.body.address.trim(),
      notes: (req.body.notes || '').trim(),
    });

    return res.status(201).json(host);
  });

  app.put('/api/hosts/:id', (req, res) => {
    const errors = validateHostPayload(req.body);
    if (errors.length) {
      return res.status(400).json({ errors });
    }

    const host = updateHost(req.params.id, {
      name: req.body.name.trim(),
      address: req.body.address.trim(),
      notes: (req.body.notes || '').trim(),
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

  app.post('/api/commands/execute', async (req, res) => {
    const { hostIds, presetId } = req.body || {};
    const preset = getPresetById(presetId);

    if (!Array.isArray(hostIds) || hostIds.length === 0) {
      return res.status(400).json({ error: 'hostIds must be a non-empty array.' });
    }

    if (!preset) {
      return res.status(404).json({ error: 'Preset not found.' });
    }

    const hosts = hostIds.map((id) => getHostById(id)).filter(Boolean);
    if (hosts.length !== hostIds.length) {
      return res.status(404).json({ error: 'One or more hosts were not found.' });
    }

    const results = [];

    for (const host of hosts) {
      try {
        const result = await executePresetOnHost(host.address, preset.scriptBlock);
        updateHostStatus(host.id, {
          lastStatus: result.ok ? 'command-ok' : 'command-failed',
          lastSeenAt: new Date().toISOString(),
        });

        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          ...result,
        });
      } catch (error) {
        results.push({
          hostId: host.id,
          hostName: host.name,
          address: host.address,
          ok: false,
          stdout: '',
          stderr: error.message,
        });
      }
    }

    const ok = results.every((item) => item.ok);

    addHistoryEntry({
      type: 'command',
      targetHostIds: hosts.map((host) => host.id),
      presetId: preset.id,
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

  app.get('/api/history', (_req, res) => {
    res.json(listHistory());
  });

  app.get('*', (_req, res) => {
    res.sendFile(path.join(process.cwd(), 'public', 'index.html'));
  });

  return app;
}

module.exports = {
  createApp,
};
