const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const WebSocket = require('ws');

process.env.NYOVA_DATA_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'nyova-test-'));
const { attachTerminalServer, isSameOrigin, createLineEditor } = require('../src/services/terminalService');

test('line editor echoes input, handles backspace, Ctrl+C and arrow keys', () => {
  const edit = createLineEditor();
  assert.deepEqual(edit('dirx'), { echo: 'dirx', lines: [] });
  assert.deepEqual(edit('\x7f\x1b[A'), { echo: '\b \b', lines: [] });
  assert.deepEqual(edit('\r'), { echo: '\r\n', lines: ['dir'] });
  assert.deepEqual(edit('abc\x03'), { echo: 'abc^C\r\n', lines: [''] });
  assert.deepEqual(edit('a\rb\r'), { echo: 'a\r\nb\r\n', lines: ['a', 'b'] });
});

test('isSameOrigin accepts same host and rejects foreign origins', () => {
  assert.equal(isSameOrigin({ headers: { host: 'localhost:3000' } }), true);
  assert.equal(isSameOrigin({ headers: { host: 'localhost:3000', origin: 'http://localhost:5173' } }), true);
  assert.equal(isSameOrigin({ headers: { host: 'localhost:3000', origin: 'http://evil.example' } }), false);
});

test('terminal websocket reports missing host and closes', async () => {
  const server = http.createServer();
  const wss = attachTerminalServer(server);
  await new Promise((resolve) => server.listen(0, resolve));

  try {
    const { port } = server.address();
    const ws = new WebSocket(`ws://localhost:${port}/api/terminal/ws?hostId=missing`);
    const output = await new Promise((resolve, reject) => {
      let text = '';
      ws.on('message', (data) => { text += data.toString(); });
      ws.on('close', () => resolve(text));
      ws.on('error', reject);
    });
    assert.match(output, /Host not found/);
  } finally {
    wss.close();
    server.close();
  }
});
