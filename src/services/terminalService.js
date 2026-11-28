const { WebSocketServer } = require('ws');
const { Client } = require('ssh2');
const { getHostById, updateHostStatus } = require('./hostsService');
const { getCredentialById } = require('./credentialsService');
const { addHistoryEntry } = require('./historyService');
const remoteService = require('./remoteService');

// Runs on the target over WinRM: installs/enables OpenSSH Server and makes PowerShell the SSH shell.
const SSH_SETUP_SCRIPT = `
$ErrorActionPreference = 'Stop'
if (-not (Get-Command Get-WindowsCapability -ErrorAction SilentlyContinue)) {
  throw 'OpenSSH Server is not available as a Windows capability on this OS (needs Windows 10 1809+ / Server 2019+).'
}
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

// Minimal line editor for the WinRM fallback, which has no remote PTY: echoes typed keys,
// handles backspace/Ctrl+C, and returns completed lines.
function createLineEditor() {
  let buffer = '';
  return (input) => {
    let echo = '';
    const lines = [];
    // Drop escape sequences (arrow keys etc.); there is no history or cursor movement in line mode.
    for (const ch of input.replace(/\x1b\[[0-9;?]*[A-Za-z~]|\x1bO[A-Za-z]/g, '')) {
      if (ch === '\r' || ch === '\n') {
        echo += '\r\n';
        lines.push(buffer);
        buffer = '';
      } else if (ch === '\x7f' || ch === '\b') {
        if (buffer) {
          buffer = buffer.slice(0, -1);
          echo += '\b \b';
        }
      } else if (ch === '\x03') {
        buffer = '';
        echo += '^C\r\n';
        lines.push('');
      } else if (ch >= ' ') {
        buffer += ch;
        echo += ch;
      }
    }
    return { echo, lines };
  };
}

function runWinRmFallback(ws, host, credential, credentialId, size, say) {
  const child = remoteService.openWinRmShell(host.address, credential, size.cols);
  const edit = createLineEditor();
  let opened = false;
  let stderr = '';

  const send = (text) => ws.readyState === ws.OPEN && ws.send(text.replace(/\r?\n/g, '\r\n'));

  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (data) => {
    if (!opened) {
      opened = true;
      updateHostStatus(host.id, { lastStatus: 'terminal-ok', lastSeenAt: new Date().toISOString() });
      addHistoryEntry({
        type: 'terminal',
        targetHostIds: [host.id],
        credentialId,
        status: 'success',
        summary: `WinRM terminal opened on ${host.name}`,
        details: { hostId: host.id, address: host.address },
      });
    }
    send(data);
  });
  child.stderr.on('data', (data) => {
    stderr += data;
    console.log(`[terminal ${host.name}] winrm stderr: ${String(data).trim()}`);
  });
  child.on('error', (error) => say(`\x1b[31m${error.message}`));
  child.on('close', (code) => {
    console.log(`[terminal ${host.name}] winrm shell exited with code ${code}`);
    say(opened ? '\r\nSession closed.' : `\x1b[31mWinRM session failed: ${stderr.trim() || 'unknown error'}`);
    ws.close();
  });

  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (message.type !== 'data' || typeof message.data !== 'string' || !opened) {
      return;
    }
    const { echo, lines } = edit(message.data);
    send(echo);
    lines.forEach((line) => child.stdin.write(`${Buffer.from(line, 'utf8').toString('base64')}\n`));
  });
  ws.on('close', () => {
    child.stdin.end();
    child.kill();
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

    const tag = `[terminal ${host?.name || params.get('hostId')}]`;
    console.log(`${tag} websocket opened (protocol=${params.get('protocol') || 'ssh'}, credential=${credential?.name || 'none'}, ${size.cols}x${size.rows})`);
    ws.on('close', () => console.log(`${tag} websocket closed`));

    // Status messages also go to the backend console, minus ANSI colors.
    const say = (message) => {
      console.log(`${tag} ${String(message).replace(/\x1b\[[0-9;]*m/g, '').trim()}`);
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
      return fail('The terminal needs a credential profile. Pick one or assign a default to the host.');
    }

    if (params.get('protocol') === 'winrm') {
      say(`Opening a WinRM PowerShell session on ${host.address} (line mode: no tab completion, full-screen or interactive programs).`);
      return runWinRmFallback(ws, host, credential, credentialId, size, say);
    }

    let session;
    try {
      say(`Connecting to ${host.address} over SSH...`);
      session = await openShell(host.address, credential, size);
    } catch (error) {
      console.log(`${tag} SSH error (level=${error.level || 'n/a'}, code=${error.code || 'n/a'}): ${error.message}`);
      if (error.level === 'client-authentication') {
        return fail(`SSH authentication failed for ${sshUsername(credential)}.`);
      }

      say(`SSH unavailable (${error.message}). Setting up OpenSSH Server via WinRM, first install can take a few minutes...`);
      const setup = await remoteService.executeScriptOnHost(host.address, SSH_SETUP_SCRIPT, credential);
      if (setup.ok) {
        say(setup.stdout);
        try {
          session = await openShell(host.address, credential, size);
        } catch (retryError) {
          say(`SSH failed after setup: ${retryError.message}`);
        }
      } else {
        say(`SSH setup failed: ${setup.stderr || setup.output || 'unknown error'}`);
      }
    }

    if (!session) {
      if (ws.readyState !== ws.OPEN) {
        return undefined;
      }
      say('Falling back to a WinRM PowerShell session (line mode: no tab completion, full-screen or interactive programs).');
      return runWinRmFallback(ws, host, credential, credentialId, size, say);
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
  createLineEditor,
};
