const { spawn } = require('child_process');

function escapePowerShellSingleQuotedString(value) {
  return String(value).replace(/'/g, "''");
}

function runPowerShell(script) {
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
  const result = await runPowerShell(script);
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

async function discoverHostsOnLan() {
  const script = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    "$states = @('Reachable', 'Stale', 'Permanent', 'Delay', 'Probe')",
    "$neighbors = Get-NetNeighbor -AddressFamily IPv4 | Where-Object {",
    "  $_.IPAddress -and $_.LinkLayerAddress -and",
    "  $states -contains $_.State -and",
    "  $_.IPAddress -notlike '127.*' -and",
    "  $_.IPAddress -notlike '169.254.*' -and",
    "  ($_.IPAddress -like '10.*' -or $_.IPAddress -like '192.168.*' -or $_.IPAddress -match '^172\\.(1[6-9]|2[0-9]|3[0-1])\\.')",
    "} | Sort-Object IPAddress -Unique",
    "$items = foreach ($neighbor in $neighbors) {",
    "  $resolvedName = $null",
    "  try {",
    "    $entry = [System.Net.Dns]::GetHostEntry($neighbor.IPAddress)",
    "    if ($entry -and $entry.HostName) {",
    "      $resolvedName = $entry.HostName.Split('.')[0]",
    "    }",
    "  } catch { }",
    "",
    "  [PSCustomObject]@{",
    "    name = if ($resolvedName) { $resolvedName } else { $neighbor.IPAddress }",
    "    hostname = $resolvedName",
    "    address = $neighbor.IPAddress",
    "    discoverySource = 'neighbor-cache'",
    "    lastStatus = if ($neighbor.State -eq 'Reachable') { 'online' } else { 'detected' }",
    "    macAddress = $neighbor.LinkLayerAddress",
    "  }",
    "}",
    "if ($items) { $items | ConvertTo-Json -Depth 3 -Compress } else { '[]' }",
  ].join('\n');

  const result = await runPowerShell(script);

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

  return dedupedHosts;
}

async function launchRdp(address) {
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

async function executeScriptOnHost(address, scriptBlock, credentialProfile) {
  const escapedAddress = escapePowerShellSingleQuotedString(address);
  const encodedScript = Buffer.from(String(scriptBlock), 'utf16le').toString('base64');

  // Build a clean, multi-line PowerShell script
  let ps = `$ErrorActionPreference = 'Stop';\n`;
  ps += `try {\n`;
  ps += `  $target = '${escapedAddress}';\n`;
  ps += `  $bytes = [Convert]::FromBase64String('${encodedScript}');\n`;
  ps += `  $decoded = [Text.Encoding]::Unicode.GetString($bytes);\n`;
  ps += `  $sb = [ScriptBlock]::Create($decoded);\n`;

  if (credentialProfile) {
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
    ps += `  $pw = New-Object System.Security.SecureString;\n`;
    ps += `  '${escapePowerShellSingleQuotedString(password)}'.ToCharArray() | ForEach-Object { $pw.AppendChar($_) };\n`;
    ps += `  $pw.MakeReadOnly();\n`;
    
    ps += `  $cred = New-Object System.Management.Automation.PSCredential('${escapePowerShellSingleQuotedString(username)}', $pw);\n`;

    const authArg = (authMode && authMode !== 'Default') ? `-Authentication ${authMode}` : '';
    ps += `  Invoke-Command -ComputerName $target -Credential $cred ${authArg} -ScriptBlock $sb *>&1 | Out-String;\n`;
  } else {
    ps += `  Invoke-Command -ComputerName $target -ScriptBlock $sb *>&1 | Out-String;\n`;
  }

  // Catch only the exact exception message cleanly
  ps += `} catch {\n`;
  ps += `  [Console]::Error.WriteLine($_.Exception.Message);\n`;
  ps += `  exit 1;\n`;
  ps += `}\n`;

  const result = await runPowerShell(ps);

  return {
    ok: result.code === 0,
    stdout: result.stdout,
    stderr: result.stderr,
    output: result.output,
  };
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
  launchRdp,
  executePresetOnHost,
  executeScriptOnHost,
  executeTerminalOnHost,
  restartHost,
  shutdownHost,
};