const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const request = require('supertest');

const dataDir = path.join(process.cwd(), 'data');

function cleanDataDir() {
  if (fs.existsSync(dataDir)) {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

test.beforeEach(() => {
  cleanDataDir();
  delete require.cache[require.resolve('../src/app')];
});

test.after(() => {
  cleanDataDir();
});

test('GET /api/health returns application status', async () => {
  const { createApp } = require('../src/app');
  const app = createApp();

  const response = await request(app).get('/api/health');

  assert.equal(response.status, 200);
  assert.equal(response.body.ok, true);
  assert.equal(response.body.app, 'NyovaRemote');
});

test('host CRUD endpoints work end-to-end', async () => {
  const { createApp } = require('../src/app');
  const app = createApp();

  const createResponse = await request(app)
    .post('/api/hosts')
    .send({ name: 'Office-01', address: '192.168.1.10', notes: 'Front office' });

  assert.equal(createResponse.status, 201);
  assert.equal(createResponse.body.name, 'Office-01');

  const hostId = createResponse.body.id;

  const listResponse = await request(app).get('/api/hosts');
  assert.equal(listResponse.status, 200);
  assert.equal(listResponse.body.length, 1);

  const updateResponse = await request(app)
    .put(`/api/hosts/${hostId}`)
    .send({ name: 'Office-01A', address: '192.168.1.11', notes: 'Updated' });

  assert.equal(updateResponse.status, 200);
  assert.equal(updateResponse.body.address, '192.168.1.11');

  const deleteResponse = await request(app).delete(`/api/hosts/${hostId}`);
  assert.equal(deleteResponse.status, 204);
});

test('host creation accepts Windows hostnames like PC-01', async () => {
  const { createApp } = require('../src/app');
  const app = createApp();

  const createResponse = await request(app)
    .post('/api/hosts')
    .send({ name: 'Office PC', address: 'PC-01', notes: '' });

  assert.equal(createResponse.status, 201);
  assert.equal(createResponse.body.address, 'PC-01');
});

test('host discovery returns candidates and flags known hosts', async () => {
  const remoteService = require('../src/services/remoteService');
  const originalDiscoverHostsOnLan = remoteService.discoverHostsOnLan;
  remoteService.discoverHostsOnLan = async () => ([
    {
      name: 'PC-01',
      address: '192.168.1.10',
      discoverySource: 'neighbor-cache',
      lastStatus: 'online',
      macAddress: 'AA-BB-CC-DD-EE-FF',
    },
    {
      name: 'PC-02',
      address: '192.168.1.11',
      discoverySource: 'neighbor-cache',
      lastStatus: 'detected',
      macAddress: 'AA-BB-CC-DD-EE-00',
    },
    {
      name: 'PC-03',
      hostname: 'PC-03',
      address: '192.168.1.99',
      discoverySource: 'neighbor-cache',
      lastStatus: 'online',
      macAddress: 'AA-BB-CC-DD-EE-11',
    },
  ]);

  try {
    const { createApp } = require('../src/app');
    const app = createApp();

    await request(app)
      .post('/api/hosts')
      .send({ name: 'Office-01', address: '192.168.1.10', notes: 'Known host' });
    await request(app)
      .post('/api/hosts')
      .send({ name: 'Office-03', address: 'pc-03', notes: 'Known by hostname' });

    const response = await request(app).get('/api/hosts/discover');

    assert.equal(response.status, 200);
    assert.equal(response.body.hosts.length, 3);
    assert.equal(response.body.hosts[0].isKnown, true);
    assert.equal(response.body.hosts[1].isKnown, false);
    assert.equal(response.body.hosts[2].isKnown, true);
  } finally {
    remoteService.discoverHostsOnLan = originalDiscoverHostsOnLan;
  }
});

test('host import creates new hosts and skips duplicates', async () => {
  const { createApp } = require('../src/app');
  const app = createApp();

  await request(app)
    .post('/api/hosts')
    .send({ name: 'Office-01', address: '192.168.1.10', notes: 'Known host' });

  const response = await request(app)
    .post('/api/hosts/import')
    .send({
      hosts: [
        {
          name: 'Office-01 Duplicate',
          address: '192.168.1.10',
          notes: 'Duplicate',
          discoverySource: 'neighbor-cache',
        },
        {
          name: 'Office-02',
          address: '192.168.1.11',
          notes: 'Imported',
          discoverySource: 'neighbor-cache',
        },
      ],
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.summary.requested, 2);
  assert.equal(response.body.summary.imported, 1);
  assert.equal(response.body.summary.skipped, 1);
  assert.equal(response.body.imported[0].address, '192.168.1.11');
  assert.equal(response.body.imported[0].discoverySource, 'neighbor-cache');
  assert.equal(response.body.skipped[0].reason, 'Host already exists.');
});

test('credential CRUD endpoints work end-to-end', async () => {
  const { createApp } = require('../src/app');
  const app = createApp();

  const createResponse = await request(app)
    .post('/api/credentials')
    .send({
      name: 'Helpdesk Admin',
      username: 'administrator',
      password: 'Password123!',
      domain: 'OFFICE',
      authMode: 'Default',
    });

  assert.equal(createResponse.status, 201);
  const credentialId = createResponse.body.id;

  const listResponse = await request(app).get('/api/credentials');
  assert.equal(listResponse.status, 200);
  assert.equal(listResponse.body.length, 1);

  const updateResponse = await request(app)
    .put(`/api/credentials/${credentialId}`)
    .send({
      name: 'Helpdesk Admin Updated',
      username: 'administrator',
      password: 'Password123!',
      domain: 'OFFICE',
      authMode: 'Negotiate',
    });

  assert.equal(updateResponse.status, 200);
  assert.equal(updateResponse.body.name, 'Helpdesk Admin Updated');
  assert.equal(updateResponse.body.authMode, 'Negotiate');

  const deleteResponse = await request(app).delete(`/api/credentials/${credentialId}`);
  assert.equal(deleteResponse.status, 204);
});

test('host credentialId must reference an existing credential profile', async () => {
  const { createApp } = require('../src/app');
  const app = createApp();

  const invalidHostResponse = await request(app)
    .post('/api/hosts')
    .send({ name: 'Office-01', address: '192.168.1.10', notes: '', credentialId: 'missing' });

  assert.equal(invalidHostResponse.status, 400);

  const credentialResponse = await request(app)
    .post('/api/credentials')
    .send({
      name: 'Helpdesk Admin',
      username: 'administrator',
      password: 'Password123!',
      domain: 'OFFICE',
      authMode: 'Default',
    });

  const credentialId = credentialResponse.body.id;

  const validHostResponse = await request(app)
    .post('/api/hosts')
    .send({ name: 'Office-01', address: '192.168.1.10', notes: '', credentialId });

  assert.equal(validHostResponse.status, 201);
  assert.equal(validHostResponse.body.credentialId, credentialId);
});

test('preset CRUD endpoints work end-to-end', async () => {
  const { createApp } = require('../src/app');
  const app = createApp();

  const initialPresets = await request(app).get('/api/presets');
  assert.equal(initialPresets.status, 200);
  assert.ok(initialPresets.body.length >= 2);

  const createResponse = await request(app)
    .post('/api/presets')
    .send({
      name: 'Get Services',
      description: 'Lists running services',
      scriptBlock: 'Get-Service | Where-Object Status -eq "Running"',
    });

  assert.equal(createResponse.status, 201);
  const presetId = createResponse.body.id;

  const updateResponse = await request(app)
    .put(`/api/presets/${presetId}`)
    .send({
      name: 'Get Services Updated',
      description: 'Lists all services',
      scriptBlock: 'Get-Service',
    });

  assert.equal(updateResponse.status, 200);
  assert.equal(updateResponse.body.name, 'Get Services Updated');

  const deleteResponse = await request(app).delete(`/api/presets/${presetId}`);
  assert.equal(deleteResponse.status, 204);
});

test('command execution validates missing resources', async () => {
  const { createApp } = require('../src/app');
  const app = createApp();

  const noHostsResponse = await request(app)
    .post('/api/commands/execute')
    .send({ hostIds: [], presetId: 'missing' });

  assert.equal(noHostsResponse.status, 400);

  const hostResponse = await request(app)
    .post('/api/hosts')
    .send({ name: 'Office-01', address: '192.168.1.10', notes: '' });

  const missingPresetResponse = await request(app)
    .post('/api/commands/execute')
    .send({ hostIds: [hostResponse.body.id], presetId: 'missing' });

  assert.equal(missingPresetResponse.status, 404);
});

test('power actions validate payload without invoking PowerShell', async () => {
  const { createApp } = require('../src/app');
  const app = createApp();

  const restartEmpty = await request(app)
    .post('/api/actions/restart')
    .send({ hostIds: [] });
  assert.equal(restartEmpty.status, 400);

  const shutdownEmpty = await request(app)
    .post('/api/actions/shutdown')
    .send({ hostIds: [] });
  assert.equal(shutdownEmpty.status, 400);
});

test('terminal endpoint validates payload and missing host', async () => {
  const { createApp } = require('../src/app');
  const app = createApp();

  const missingCommand = await request(app)
    .post('/api/terminal/execute')
    .send({ hostId: 'missing', command: '' });
  assert.equal(missingCommand.status, 400);

  const missingHost = await request(app)
    .post('/api/terminal/execute')
    .send({ hostId: 'missing', command: 'Get-Date' });
  assert.equal(missingHost.status, 404);
});
