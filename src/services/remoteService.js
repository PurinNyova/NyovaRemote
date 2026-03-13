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
  launchRdp,
  executePresetOnHost,
  executeScriptOnHost,
  executeTerminalOnHost,
  restartHost,
  shutdownHost,
};