const { spawn } = require('child_process');

function runPowerShell(script) {
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      script,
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
      resolve({
        code,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      });
    });
  });
}

async function pingHost(address) {
  const escapedAddress = address.replace(/'/g, "''");
  const script = `$result = Test-Connection -ComputerName '${escapedAddress}' -Count 1 -Quiet; if ($result) { Write-Output 'Online' } else { Write-Output 'Offline'; exit 1 }`;
  const result = await runPowerShell(script);
  return {
    ok: result.code === 0,
    message: result.stdout || result.stderr || 'No response',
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

async function executePresetOnHost(address, scriptBlock) {
  const escapedAddress = address.replace(/'/g, "''");
  const encodedScript = Buffer.from(scriptBlock, 'utf16le').toString('base64');
  const script = `Invoke-Command -ComputerName '${escapedAddress}' -ScriptBlock ([ScriptBlock]::Create([Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('${encodedScript}')))) | Out-String`;
  const result = await runPowerShell(script);

  return {
    ok: result.code === 0,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

module.exports = {
  runPowerShell,
  pingHost,
  launchRdp,
  executePresetOnHost,
};
