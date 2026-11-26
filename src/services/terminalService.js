const { WebSocketServer } = require('ws');
const { Client } = require('ssh2');
const { getHostById, updateHostStatus } = require('./hostsService');
const { getCredentialById } = require('./credentialsService');
const { addHistoryEntry } = require('./historyService');
const remoteService = require('./remoteService');

// Runs on the target over WinRM: installs/enables OpenSSH Server and makes PowerShell the SSH shell.
const SSH_SETUP_SCRIPT = `
$ErrorActionPreference = 'Stop'
$cap = Get-WindowsCapability -Online -Name 'OpenSSH.Server*' | Select-Object -First 1
if ($cap.State -ne 'Installed') { Add-WindowsCapability -Online -Name $cap.Name | Out-Null }
Set-Service -Name sshd -StartupType Automatic
Start-Service -Name sshd
if (-not (Get-NetFirewallRule -Name 'OpenSSH-Server-In-TCP' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -Name 'OpenSSH-Server-In-TCP' -DisplayName 'OpenSSH Server (sshd)' -Enabled True -Direction Inbound -Protocol TCP -Action Allow -LocalPort 22 | Out-Null
}
New-ItemProperty -Path 'HKLM:\\SOFTWARE\\OpenSSH' -Name DefaultShell -Value "$env:WINDIR\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -PropertyType String -Force | Out-Null
'OpenSSH Server is installed and running.'
`;

function sshUsername(credential) {
  const username = String(credential.username || '').trim();
  const domain = String(credential.domain || '').trim();
  return domain && !username.includes('\\') && !username.includes('@') ? `${domain}\\${username}` : username;
}

function openShell(address, credential, size) {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    conn.on('ready', () => {
      conn.shell({ term: 'xterm-256color', cols: size.cols, rows: size.rows }, (error, stream) => {
        if (error) {
          conn.end();
          return reject(error);
        }
        return resolve({ conn, stream });
      });
    });
    conn.on('error', reject);
    // shortcut: host keys are not verified (LAN-only tool), pin keys if this is ever exposed beyond the LAN.
    conn.connect({
      host: address,
      port: 22,
      username: sshUsername(credential),
      password: String(credential.password || ''),
      readyTimeout: 10000,
    });
  });
}

// Browsers send cross-site WebSocket requests without CORS checks, so only accept pages from this host.
// Hostname (not port) is compared so the Vite dev proxy on another port still works.
function isSameOrigin(req) {
  const { origin } = req.headers;
  if (!origin) {
    return true;
  }
  try {
    return new URL(origin).hostname === new URL(`http://${req.headers.host}`).hostname;
  } catch {
    return false;
  }
}

function attachTerminalServer(server) {
  const wss = new WebSocketServer({
    server,
    path: '/api/terminal/ws',
    verifyClient: ({ req }) => isSameOrigin(req),
  });

  wss.on('connection', async (ws, req) => {
    const params = new URL(req.url, 'http://localhost').searchParams;
    const host = getHostById(params.get('hostId'));
    const credentialId = params.get('credentialId') || host?.credentialId || null;
    const credential = credentialId ? getCredentialById(credentialId) : null;
    const size = {
      cols: Number(params.get('cols')) || 80,
      rows: Number(params.get('rows')) || 24,
    };

    const say = (message) => {
      if (ws.readyState === ws.OPEN) {
        ws.send(`\x1b[90m${String(message).replace(/\r?\n/g, '\r\n')}\x1b[0m\r\n`);
      }
    };
    const fail = (message) => {
      say(`\x1b[31m${message}`);
      ws.close();
    };

    if (!host) {
      return fail('Host not found.');
    }
    if (!credential) {
      return fail('SSH needs a credential profile. Pick one or assign a default to the host.');
    }

    let session;
    try {
      say(`Connecting to ${host.address} over SSH...`);
      session = await openShell(host.address, credential, size);
    } catch (error) {
      if (error.level === 'client-authentication') {
        return fail(`SSH authentication failed for ${sshUsername(credential)}.`);
      }

      say(`SSH unavailable (${error.message}). Setting up OpenSSH Server via WinRM, first install can take a few minutes...`);
      const setup = await remoteService.executeScriptOnHost(host.address, SSH_SETUP_SCRIPT, credential);
      if (!setup.ok) {
        return fail(`WinRM setup failed: ${setup.stderr || setup.output || 'unknown error'}`);
      }
      say(setup.stdout);

      try {
        session = await openShell(host.address, credential, size);
      } catch (retryError) {
        return fail(`SSH failed after setup: ${retryError.message}`);
      }
    }

    const { conn, stream } = session;
    if (ws.readyState !== ws.OPEN) {
      return conn.end();
    }

    updateHostStatus(host.id, { lastStatus: 'terminal-ok', lastSeenAt: new Date().toISOString() });
    addHistoryEntry({
      type: 'terminal',
      targetHostIds: [host.id],
      credentialId,
      status: 'success',
      summary: `SSH terminal opened on ${host.name}`,
      details: { hostId: host.id, address: host.address },
    });

    stream.setEncoding('utf8');
    stream.stderr.setEncoding('utf8');
    const forward = (data) => ws.readyState === ws.OPEN && ws.send(data);
    stream.on('data', forward);
    stream.stderr.on('data', forward);
    stream.on('close', () => {
      say('\r\nSession closed.');
      ws.close();
      conn.end();
    });
    conn.on('error', (error) => fail(error.message));

    ws.on('message', (raw) => {
      let message;
      try {
        message = JSON.parse(raw);
      } catch {
        return;
      }
      if (message.type === 'data' && typeof message.data === 'string') {
        stream.write(message.data);
      } else if (message.type === 'resize' && message.cols > 0 && message.rows > 0) {
        stream.setWindow(message.rows, message.cols, 0, 0);
      }
    });
    ws.on('close', () => conn.end());
    return undefined;
  });

  return wss;
}

module.exports = {
  attachTerminalServer,
  isSameOrigin,
};
