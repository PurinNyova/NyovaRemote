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
