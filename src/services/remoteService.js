const { spawn } = require('child_process');
const os = require('os');
const net = require('net');
const dgram = require('dgram');

function escapePowerShellSingleQuotedString(value) {
  return String(value).replace(/'/g, "''");
}

// Logs outcome only; the script itself can embed credential passwords.
function runPowerShell(script, label = 'powershell') {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy', 'Bypass',
      '-Command', script,
    ], {
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', reject);

    child.on('close', (code) => {
      const trimmedStdout = stdout.trim();
      const trimmedStderr = stderr.trim();
      const output = [trimmedStdout, trimmedStderr].filter(Boolean).join('\n');
      console.log(`[ps] ${label} exited ${code} in ${Date.now() - start}ms${trimmedStderr ? `, stderr: ${trimmedStderr}` : ''}`);
      resolve({
        code,
        stdout: trimmedStdout,
        stderr: trimmedStderr,
        output,
      });
    });
  });
}

async function pingHost(address) {
  const escapedAddress = escapePowerShellSingleQuotedString(address);
  const script = `$result = Test-Connection -ComputerName '${escapedAddress}' -Count 1 -Quiet; if ($result) { Write-Output 'Online' } else { Write-Output 'Offline'; exit 1 }`;
  const result = await runPowerShell(script, `ping ${address}`);
  return {
    ok: result.code === 0,
    message: result.output || 'No response',
  };
}

function isPrivateIpv4Address(value) {
  const parts = String(value || '').trim().split('.').map(Number);

  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }

  const [first, second] = parts;
  return first === 10
    || (first === 192 && second === 168)
    || (first === 172 && second >= 16 && second <= 31);
}

function normalizeDiscoveryPayload(value) {
  if (!value) {
    return [];
  }

  if (Array.isArray(value)) {
    return value;
  }

  return [value];
}

function ipv4ToInt(ip) {
  return ip.split('.').reduce((acc, part) => ((acc << 8) | Number(part)) >>> 0, 0);
}

// Host address ranges [first, last] (as uint32) of this machine's private IPv4 subnets.
function subnetSweepRanges(interfaces = os.networkInterfaces(), maxHostsPerSubnet = 1024) {
  const ranges = new Map();
  const entries = Object.values(interfaces).flat()
    .filter((item) => item && item.family === 'IPv4' && !item.internal && isPrivateIpv4Address(item.address));

  for (const { address, netmask } of entries) {
    let mask = ipv4ToInt(netmask);
    // shortcut: subnets larger than maxHostsPerSubnet are narrowed to the local /24, raise the cap if hosts are missed.
    if ((~mask >>> 0) + 1 > maxHostsPerSubnet) {
      mask = 0xffffff00;
    }
    const network = (ipv4ToInt(address) & mask) >>> 0;
    const broadcast = (network | (~mask >>> 0)) >>> 0;
    if (broadcast - network >= 2) {
      ranges.set(network, [network + 1, broadcast - 1]);
    }
  }

  return [...ranges.values()];
}

async function discoverHostsOnLan() {
  const ranges = subnetSweepRanges();
  const script = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    // Ping sweep fills the neighbor cache: ARP resolves even when the target firewall drops ICMP.
    `$ranges = @(${ranges.map(([first, last]) => `'${first}-${last}'`).join(',')})`,
    "$alive = @{}",
    "$pings = foreach ($r in $ranges) {",
    "  $first, $last = $r.Split('-') | ForEach-Object { [int64]$_ }",
    "  for ($n = $first; $n -le $last; $n++) {",
    "    $b = [BitConverter]::GetBytes([uint32]$n); [Array]::Reverse($b)",
    "    $ip = ([System.Net.IPAddress]::new($b)).ToString()",
    "    [PSCustomObject]@{ ip = $ip; task = (New-Object System.Net.NetworkInformation.Ping).SendPingAsync($ip, 750) }",
    "  }",
    "}",
    "if ($pings) {",
    "  try { [void][System.Threading.Tasks.Task]::WaitAll([System.Threading.Tasks.Task[]]@($pings.task), 5000) } catch { }",
    "  foreach ($p in $pings) { if ($p.task.Status -eq 'RanToCompletion' -and $p.task.Result.Status -eq 'Success') { $alive[$p.ip] = $true } }",
    "}",
    "$states = @('Reachable', 'Stale', 'Permanent', 'Delay', 'Probe')",
    "$neighbors = Get-NetNeighbor -AddressFamily IPv4 | Where-Object {",
    "  $_.IPAddress -and $_.LinkLayerAddress -and",
    // Skip broadcast and multicast MACs (subnet broadcast entries, 01-00-5E-* multicast).
    "  $_.LinkLayerAddress -ne 'FF-FF-FF-FF-FF-FF' -and $_.LinkLayerAddress -notlike '01-00-5E-*' -and $_.LinkLayerAddress -ne '00-00-00-00-00-00' -and",
    "  $states -contains $_.State -and",
    "  $_.IPAddress -notlike '127.*' -and",
    "  $_.IPAddress -notlike '169.254.*' -and",
    "  ($_.IPAddress -like '10.*' -or $_.IPAddress -like '192.168.*' -or $_.IPAddress -match '^172\\.(1[6-9]|2[0-9]|3[0-1])\\.')",
    "} | Sort-Object IPAddress -Unique",
    // Resolve names in parallel; sequential lookups stall on hosts without reverse DNS.
    "$lookups = @{}",
    "foreach ($neighbor in $neighbors) { $lookups[$neighbor.IPAddress] = [System.Net.Dns]::GetHostEntryAsync($neighbor.IPAddress) }",
    "if ($lookups.Count) { try { [void][System.Threading.Tasks.Task]::WaitAll([System.Threading.Tasks.Task[]]@($lookups.Values), 5000) } catch { } }",
    "$items = foreach ($neighbor in $neighbors) {",
    "  $resolvedName = $null",
    "  $task = $lookups[$neighbor.IPAddress]",
    "  if ($task.Status -eq 'RanToCompletion' -and $task.Result.HostName -and $task.Result.HostName -ne $neighbor.IPAddress) {",
    "    $resolvedName = $task.Result.HostName.Split('.')[0]",
    "  }",
    "",
    "  [PSCustomObject]@{",
    "    name = if ($resolvedName) { $resolvedName } else { $neighbor.IPAddress }",
    "    hostname = $resolvedName",
    "    address = $neighbor.IPAddress",
    "    discoverySource = if ($alive[$neighbor.IPAddress]) { 'ping-sweep' } else { 'neighbor-cache' }",
    "    lastStatus = if ($alive[$neighbor.IPAddress] -or $neighbor.State -eq 'Reachable') { 'online' } else { 'detected' }",
    "    macAddress = $neighbor.LinkLayerAddress",
    "  }",
    "}",
    "if ($items) { $items | ConvertTo-Json -Depth 3 -Compress } else { '[]' }",
  ].join('\n');

  console.log(`[discover] sweeping ${ranges.length} subnet range(s)`);
  const result = await runPowerShell(script, 'lan discovery');

  if (result.code !== 0) {
    throw new Error(result.stderr || result.stdout || 'LAN discovery failed.');
  }

  let parsed;
  try {
    parsed = JSON.parse(result.stdout || '[]');
  } catch (error) {
    throw new Error('LAN discovery returned invalid data.');
  }

  const discoveredHosts = normalizeDiscoveryPayload(parsed)
    .filter((item) => item && item.address && isPrivateIpv4Address(item.address))
    .map((item) => ({
      name: String(item.name || item.address).trim(),
      address: String(item.address).trim(),
      hostname: item.hostname ? String(item.hostname).trim() : null,
      discoverySource: String(item.discoverySource || 'neighbor-cache').trim(),
      lastStatus: String(item.lastStatus || 'detected').trim(),
      macAddress: item.macAddress ? String(item.macAddress).trim() : null,
    }));

  const dedupedHosts = [];
  const seenAddresses = new Set();

  for (const host of discoveredHosts) {
    const key = host.address.toLowerCase();
    if (seenAddresses.has(key)) {
      continue;
    }

    seenAddresses.add(key);
    dedupedHosts.push(host);
  }

  const winrmOpen = await Promise.all(dedupedHosts.map((host) => isTcpPortOpen(host.address, WINRM_HTTP_PORT)));
  const reachable = dedupedHosts.filter((_host, index) => winrmOpen[index]);
  console.log(`[discover] ${dedupedHosts.length} neighbor(s) found, ${reachable.length} with WinRM open`);
  return reachable;
}

// Resolves the address, pings it to fill the ARP cache, then reads its MAC from the neighbor table.
// Returns null when unknown; ARP only sees hosts on this machine's own subnets.
async function lookupMacAddress(address) {
  const script = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    `$ip = [System.Net.Dns]::GetHostAddresses('${escapePowerShellSingleQuotedString(address)}') | Where-Object { $_.AddressFamily -eq 'InterNetwork' } | Select-Object -First 1`,
    'if (-not $ip) { exit 0 }',
    '[void](New-Object System.Net.NetworkInformation.Ping).Send($ip, 1000)',
    "$n = Get-NetNeighbor -AddressFamily IPv4 -IPAddress $ip.ToString() | Where-Object { $_.LinkLayerAddress -and $_.LinkLayerAddress -ne '00-00-00-00-00-00' } | Select-Object -First 1",
    'if ($n) { $n.LinkLayerAddress }',
  ].join('\n');
  const result = await runPowerShell(script, `mac lookup ${address}`);
  return normalizeMacAddress(result.stdout);
}

function normalizeMacAddress(value) {
  const hex = String(value || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  return hex.length === 12 ? hex.match(/../g).join('-') : null;
}

// Magic packet: 6 x 0xFF followed by the MAC repeated 16 times.
function buildMagicPacket(macAddress) {
  const mac = normalizeMacAddress(macAddress);
  if (!mac) {
    throw new Error(`Invalid MAC address: ${macAddress}`);
  }
  const macBytes = Buffer.from(mac.replace(/-/g, ''), 'hex');
  return Buffer.concat([Buffer.alloc(6, 0xff), ...Array(16).fill(macBytes)]);
}

// Sends to 255.255.255.255 plus each local subnet's broadcast, since Windows only sends the
// limited broadcast out of one NIC on multi-homed machines.
function wakeOnLan(macAddress, interfaces = os.networkInterfaces()) {
  const packet = buildMagicPacket(macAddress);
  const targets = ['255.255.255.255', ...subnetSweepRanges(interfaces).map(([, last]) => {
    const n = last + 1;
    return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  })];

  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    socket.once('error', (error) => {
      socket.close();
      resolve({ ok: false, stdout: '', stderr: error.message });
    });
    socket.bind(() => {
      socket.setBroadcast(true);
      Promise.allSettled(targets.map((target) => new Promise((done, fail) => {
        socket.send(packet, 9, target, (error) => (error ? fail(error) : done()));
      }))).then((results) => {
        socket.close();
        const sent = results.filter((r) => r.status === 'fulfilled').length;
        console.log(`[wol] ${normalizeMacAddress(macAddress)} -> ${sent}/${targets.length} broadcast address(es)`);
        resolve(sent
          ? { ok: true, stdout: `Magic packet sent to ${normalizeMacAddress(macAddress)}`, stderr: '' }
          : { ok: false, stdout: '', stderr: results[0].reason.message });
      });
    });
  });
}

// Default WinRM HTTP listener; Invoke-Command without -UseSSL connects here.
const WINRM_HTTP_PORT = 5985;

function isTcpPortOpen(address, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: address, port });
    const done = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

async function launchRdp(address) {
  console.log(`[rdp] launching mstsc for ${address}`);
  return new Promise((resolve, reject) => {
    const child = spawn('mstsc.exe', [`/v:${address}`], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });

    child.on('error', reject);
    child.unref();

    resolve({
      ok: true,
      message: `RDP launch requested for ${address}`,
    });
  });
}

// PowerShell lines that define $cred, plus the remoting args that use it ('' when no credential).
function credentialPreamble(address, credentialProfile) {
  if (!credentialProfile) {
    return { script: '', args: '' };
  }

  const domain = (credentialProfile.domain || '').trim();
  const rawUsername = String(credentialProfile.username || '').trim();
  const password = String(credentialProfile.password || '');
  const authMode = String(credentialProfile.authMode || 'Default').trim();

  // Automatically prefix local accounts with the target address to satisfy WinRM/Kerberos rules
  let username = rawUsername;
  if (username && !username.includes('\\') && !username.includes('@')) {
    username = domain ? `${domain}\\${username}` : `${address}\\${username}`;
  }

  // Pure .NET SecureString generation (avoids Microsoft.PowerShell.Security module dependency)
  let script = `  $pw = New-Object System.Security.SecureString;\n`;
  script += `  '${escapePowerShellSingleQuotedString(password)}'.ToCharArray() | ForEach-Object { $pw.AppendChar($_) };\n`;
  script += `  $pw.MakeReadOnly();\n`;
  script += `  $cred = New-Object System.Management.Automation.PSCredential('${escapePowerShellSingleQuotedString(username)}', $pw);\n`;

  const authArg = (authMode && authMode !== 'Default') ? ` -Authentication ${authMode}` : '';
  return { script, args: `-Credential $cred${authArg}` };
}

async function executeScriptOnHost(address, scriptBlock, credentialProfile) {
  const escapedAddress = escapePowerShellSingleQuotedString(address);
  const encodedScript = Buffer.from(String(scriptBlock), 'utf16le').toString('base64');
  const credential = credentialPreamble(address, credentialProfile);

  // Build a clean, multi-line PowerShell script
  let ps = `$ErrorActionPreference = 'Stop';\n`;
  ps += `try {\n`;
  ps += `  $target = '${escapedAddress}';\n`;
  ps += `  $bytes = [Convert]::FromBase64String('${encodedScript}');\n`;
  ps += `  $decoded = [Text.Encoding]::Unicode.GetString($bytes);\n`;
  ps += `  $sb = [ScriptBlock]::Create($decoded);\n`;
  ps += credential.script;
  ps += `  Invoke-Command -ComputerName $target ${credential.args} -ScriptBlock $sb *>&1 | Out-String;\n`;

  // Catch only the exact exception message cleanly
  ps += `} catch {\n`;
  ps += `  [Console]::Error.WriteLine($_.Exception.Message);\n`;
  ps += `  exit 1;\n`;
  ps += `}\n`;

  const result = await runPowerShell(ps, `invoke-command ${address}`);

  return {
    ok: result.code === 0,
    stdout: result.stdout,
    stderr: result.stderr,
    output: result.output,
  };
}

// Interactive fallback for hosts without OpenSSH (e.g. Windows 7): a local PowerShell REPL that keeps one
// PSSession open. Each stdin line is a base64 UTF-8 command; output and a "PS path> " prompt go to stdout.
// The remote side may be PowerShell 2.0, so only 2.0-compatible syntax is used inside the session.
function openWinRmShell(address, credentialProfile, width = 120) {
  const credential = credentialPreamble(address, credentialProfile);
  const outWidth = Math.max(40, Math.min(Number(width) || 120, 500));

  let ps = `[Console]::OutputEncoding = [Text.Encoding]::UTF8;\n`;
  ps += `$ErrorActionPreference = 'Stop';\n`;
  ps += `try {\n`;
  ps += credential.script;
  ps += `  $s = New-PSSession -ComputerName '${escapePowerShellSingleQuotedString(address)}' ${credential.args};\n`;
  ps += `} catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }\n`;
  ps += `$prompt = { param($s) Invoke-Command -Session $s -ScriptBlock { 'PS ' + (Get-Location).Path + '> ' } }\n`;
  ps += `[Console]::Out.Write((& $prompt $s));\n`;
  ps += `while ($true) {\n`;
  ps += `  $line = [Console]::In.ReadLine();\n`;
  ps += `  if ($line -eq $null) { break }\n`;
  ps += `  try {\n`;
  ps += `    $cmd = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line));\n`;
  ps += `    if ($cmd.Trim()) {\n`;
  ps += `      $out = Invoke-Command -Session $s -ArgumentList $cmd -ScriptBlock { param($c) Invoke-Expression $c 2>&1 | Out-String -Width ${outWidth} };\n`;
  ps += `      [Console]::Out.Write(($out -join ''));\n`;
  ps += `    }\n`;
  ps += `  } catch { [Console]::Out.WriteLine($_.Exception.Message) }\n`;
  ps += `  if ($s.State -ne 'Opened') { [Console]::Out.WriteLine('Remote session closed.'); break }\n`;
  ps += `  [Console]::Out.Write((& $prompt $s));\n`;
  ps += `}\n`;
  ps += `Remove-PSSession $s\n`;

  return spawn('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy', 'Bypass',
    '-Command', ps,
  ], { windowsHide: true });
}

async function executePresetOnHost(address, scriptBlock) {
  return executeScriptOnHost(address, scriptBlock, null);
}

async function executeTerminalOnHost(address, command, credentialProfile) {
  return executeScriptOnHost(address, command, credentialProfile);
}

async function restartHost(address, credentialProfile) {
  return executeScriptOnHost(address, 'shutdown.exe /r /t 0 /f', credentialProfile);
}

async function shutdownHost(address, credentialProfile) {
  return executeScriptOnHost(address, 'shutdown.exe /s /t 0 /f', credentialProfile);
}

module.exports = {
  runPowerShell,
  pingHost,
  discoverHostsOnLan,
  subnetSweepRanges,
  isTcpPortOpen,
  lookupMacAddress,
  normalizeMacAddress,
  buildMagicPacket,
  wakeOnLan,
  openWinRmShell,
  launchRdp,
  executePresetOnHost,
  executeScriptOnHost,
  executeTerminalOnHost,
  restartHost,
  shutdownHost,
};