// Built-in presets. Every script must run on Windows 7 / PowerShell 2.0:
// WMI (Get-WmiObject) instead of CIM, no ConvertTo-Json, no simplified Where-Object syntax, no -Directory/-File.
// Tables end in Out-String on the remote side; Format-* objects do not survive remoting deserialization.
const BUILTIN_PRESETS = [
  {
    id: 'builtin-system-info',
    name: 'System Info',
    description: 'OS, build, model, serial, RAM, logged-on user, last boot and uptime.',
    scriptBlock: `$os = Get-WmiObject Win32_OperatingSystem
$cs = Get-WmiObject Win32_ComputerSystem
$bios = Get-WmiObject Win32_BIOS
$boot = [Management.ManagementDateTimeConverter]::ToDateTime($os.LastBootUpTime)
$up = (Get-Date) - $boot
New-Object PSObject -Property @{
  Computer = $cs.Name
  OS = "$($os.Caption) $($os.OSArchitecture) SP$($os.ServicePackMajorVersion)"
  Build = $os.Version
  Model = "$($cs.Manufacturer) $($cs.Model)"
  Serial = $bios.SerialNumber
  RAMGB = [math]::Round($cs.TotalPhysicalMemory / 1GB, 1)
  LoggedOnUser = $cs.UserName
  LastBoot = $boot
  Uptime = '{0}d {1}h {2}m' -f $up.Days, $up.Hours, $up.Minutes
} | Format-List Computer, OS, Build, Model, Serial, RAMGB, LoggedOnUser, LastBoot, Uptime | Out-String`,
  },
  {
    id: 'builtin-disk-space',
    name: 'Disk Space',
    description: 'Size and free space of every local fixed drive.',
    scriptBlock: `Get-WmiObject Win32_LogicalDisk -Filter 'DriveType=3' |
  Select-Object DeviceID, VolumeName,
    @{n='SizeGB';e={[math]::Round($_.Size / 1GB, 1)}},
    @{n='FreeGB';e={[math]::Round($_.FreeSpace / 1GB, 1)}},
    @{n='Free%';e={if ($_.Size) { [math]::Round(100 * $_.FreeSpace / $_.Size) } else { 0 }}} |
  Format-Table -AutoSize | Out-String`,
  },
  {
    id: 'builtin-network-config',
    name: 'Network Configuration',
    description: 'IP, MAC, gateway, DNS and DHCP settings of active adapters.',
    scriptBlock: `Get-WmiObject Win32_NetworkAdapterConfiguration -Filter 'IPEnabled=TRUE' |
  Select-Object Description, MACAddress,
    @{n='IPAddress';e={$_.IPAddress -join ', '}},
    @{n='Gateway';e={$_.DefaultIPGateway -join ', '}},
    @{n='DNS';e={$_.DNSServerSearchOrder -join ', '}},
    DHCPEnabled |
  Format-List | Out-String`,
  },
  {
    id: 'builtin-top-processes',
    name: 'Get Top Processes',
    description: 'Top 10 processes by CPU time, with memory usage.',
    scriptBlock: `Get-Process | Sort-Object CPU -Descending | Select-Object -First 10 Name, Id,
  @{n='CPU(s)';e={[math]::Round($_.CPU, 1)}},
  @{n='MemMB';e={[math]::Round($_.WorkingSet64 / 1MB)}} |
  Format-Table -AutoSize | Out-String`,
  },
  {
    id: 'builtin-installed-software',
    name: 'Installed Software',
    description: 'Programs from the Uninstall registry keys (32- and 64-bit). Avoids slow Win32_Product.',
    scriptBlock: `Get-ItemProperty 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\Software\\Wow6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -and -not $_.SystemComponent } |
  Sort-Object DisplayName -Unique |
  Select-Object DisplayName, DisplayVersion, Publisher |
  Format-Table -AutoSize | Out-String -Width 250`,
  },
  {
    id: 'builtin-recent-updates',
    name: 'Recent Updates',
    description: 'The 20 most recently installed Windows updates.',
    scriptBlock: `Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 20 HotFixID, Description, InstalledOn |
  Format-Table -AutoSize | Out-String`,
  },
  {
    id: 'builtin-pending-reboot',
    name: 'Check Pending Reboot',
    description: 'Reports whether Windows Update, servicing or file renames are waiting on a restart.',
    scriptBlock: `$reasons = @()
if (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending') { $reasons += 'Component Based Servicing' }
if (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') { $reasons += 'Windows Update' }
if ((Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager' -ErrorAction SilentlyContinue).PendingFileRenameOperations) { $reasons += 'Pending file rename operations' }
if ($reasons) { 'Reboot pending: ' + ($reasons -join ', ') } else { 'No reboot pending.' }`,
  },
  {
    id: 'builtin-stopped-auto-services',
    name: 'Stopped Automatic Services',
    description: 'Services set to start automatically that are not running.',
    scriptBlock: `Get-WmiObject Win32_Service -Filter "StartMode='Auto' AND State<>'Running'" |
  Select-Object Name, DisplayName, State | Format-Table -AutoSize | Out-String -Width 250`,
  },
  {
    id: 'builtin-system-errors',
    name: 'Recent System Errors',
    description: 'Last 20 errors from the System event log.',
    scriptBlock: `Get-EventLog -LogName System -EntryType Error -Newest 20 -ErrorAction SilentlyContinue |
  Select-Object TimeGenerated, Source, EventID, @{n='Message';e={($_.Message -split "\`n")[0]}} |
  Format-Table -AutoSize -Wrap | Out-String -Width 250`,
  },
  {
    id: 'builtin-local-admins',
    name: 'Local Administrators',
    description: 'Members of the local Administrators group.',
    scriptBlock: 'net localgroup Administrators',
  },
  {
    id: 'builtin-restart-spooler',
    name: 'Restart Spooler',
    description: 'Restart the Print Spooler service.',
    scriptBlock: `Restart-Service -Name Spooler -Force
Get-Service Spooler | Select-Object Name, Status | Format-Table -AutoSize | Out-String`,
  },
  {
    id: 'builtin-clear-print-queue',
    name: 'Clear Print Queue',
    description: 'Stops the spooler, deletes all stuck print jobs, starts it again.',
    scriptBlock: `Stop-Service -Name Spooler -Force
Remove-Item "$env:windir\\System32\\spool\\PRINTERS\\*" -Force -ErrorAction SilentlyContinue
Start-Service -Name Spooler
'Print queue cleared, spooler is ' + (Get-Service Spooler).Status`,
  },
  {
    id: 'builtin-clear-temp',
    name: 'Clear Temp Files',
    description: 'Deletes Windows and per-user temp files. Files in use are skipped.',
    scriptBlock: `$paths = @("$env:windir\\Temp") + (Get-ChildItem "$env:SystemDrive\\Users" -Force -ErrorAction SilentlyContinue |
  Where-Object { $_.PSIsContainer } | ForEach-Object { Join-Path $_.FullName 'AppData\\Local\\Temp' })
$paths = $paths | Where-Object { Test-Path $_ }
function Get-Size($p) { (Get-ChildItem $p -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { -not $_.PSIsContainer } | Measure-Object Length -Sum).Sum }
$before = 0; foreach ($p in $paths) { $before += Get-Size $p }
foreach ($p in $paths) { Get-ChildItem $p -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue }
$after = 0; foreach ($p in $paths) { $after += Get-Size $p }
'Freed {0:N1} MB from {1} temp folder(s).' -f (($before - $after) / 1MB), @($paths).Count`,
  },
  {
    id: 'builtin-flush-dns',
    name: 'Flush DNS Cache',
    description: 'Clears the DNS resolver cache.',
    scriptBlock: 'ipconfig /flushdns',
  },
  {
    id: 'builtin-gpupdate',
    name: 'Force Group Policy Update',
    description: 'Runs gpupdate /force, answering No to any logoff/restart prompt.',
    // Piping N avoids gpupdate hanging on its "OK to log off?" prompt in a non-interactive session.
    scriptBlock: 'cmd /c "echo N | gpupdate /force"',
  },
  {
    id: 'builtin-sync-time',
    name: 'Sync Time',
    description: 'Starts the Windows Time service and resyncs the clock.',
    // Plain /resync: the /force switch does not exist on Windows 7.
    scriptBlock: `Start-Service w32time -ErrorAction SilentlyContinue
w32tm /resync
'Local time: ' + (Get-Date)`,
  },
  {
    id: 'builtin-restart-explorer',
    name: 'Restart Explorer',
    description: 'Kills explorer.exe for all users; Windows restarts the shell automatically. Fixes frozen taskbars.',
    scriptBlock: `Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue
'Explorer restarted.'`,
  },
  {
    id: 'builtin-activation-status',
    name: 'Windows Activation Status',
    description: 'Read-only: edition, activation state, partial product key and remaining grace days.',
    // slmgr is a VBScript: cscript keeps its output on stdout instead of pop-up boxes.
    scriptBlock: `$os = Get-WmiObject Win32_OperatingSystem
"OS:        $($os.Caption) SP$($os.ServicePackMajorVersion)"
''
'--- License ---'
cscript //nologo "$env:windir\\System32\\slmgr.vbs" /dli
''
'--- Expiration ---'
cscript //nologo "$env:windir\\System32\\slmgr.vbs" /xpr`,
  },
  {
    id: 'builtin-activation-rearm',
    name: 'Rearm Activation Grace',
    description: 'Resets the 30-day activation grace with Microsoft\'s built-in slmgr /rearm, quieting the activation reminders. Works up to 3 times on Windows 7, needs a restart, and does NOT activate Windows. Bridge until your volume license arrives.',
    // shortcut: legit grace extension only, max 3 rearms; not a substitute for a real license.
    scriptBlock: `cscript //nologo "$env:windir\\System32\\slmgr.vbs" /rearm
if ($LASTEXITCODE -eq 0) {
  'Rearm succeeded. Restart the PC for it to take effect; activation reminders stay quiet for the new 30-day grace.'
} else {
  'Rearm failed (exit code ' + $LASTEXITCODE + '). The rearm limit may already be used, or the grace period is over. A real product key is needed now.'
}`,
  },
  {
    id: 'builtin-close-foreground-apps',
    name: 'Close All Foreground Apps',
    description: 'Closes every app with a window for each signed-in user (Explorer and the desktop stay). Apps still open after 10 seconds, e.g. on a "Save changes?" prompt, are force-closed and unsaved work is lost.',
    // Remoting runs in session 0 and cannot see user windows, so a temporary task for the Users group
    // (InteractiveToken: no password needed) runs the close script inside each logged-on user's session.
    scriptBlock: `$name = 'NyovaCloseApps'
$logDir = "$env:windir\\Temp"
Remove-Item "$logDir\\nyova-close-*.log" -Force -ErrorAction SilentlyContinue
$inner = @'
$me = [Diagnostics.Process]::GetCurrentProcess()
$keep = 'explorer','ShellExperienceHost','StartMenuExperienceHost','SearchUI','SearchApp','SearchHost','TextInputHost','LockApp'
$apps = @(Get-Process | Where-Object { $_.SessionId -eq $me.SessionId -and $_.Id -ne $PID -and $_.MainWindowHandle -ne 0 -and $keep -notcontains $_.ProcessName })
foreach ($p in $apps) { try { [void]$p.CloseMainWindow() } catch { } }
$deadline = (Get-Date).AddSeconds(10)
while ((Get-Date) -lt $deadline -and @($apps | Where-Object { -not $_.HasExited }).Count) { Start-Sleep -Milliseconds 500 }
$forced = @($apps | Where-Object { -not $_.HasExited })
foreach ($p in $forced) { try { $p.Kill() } catch { } }
$names = ($apps | ForEach-Object { $_.ProcessName } | Sort-Object -Unique) -join ', '
$line = "$env:USERDOMAIN\\$env:USERNAME (session $($me.SessionId)): closed $($apps.Count) app(s)"
if ($names) { $line += ": $names" }
if ($forced.Count) { $line += " | force-closed: " + (($forced | ForEach-Object { $_.ProcessName }) -join ', ') }
Set-Content -Path "$env:windir\\Temp\\nyova-close-$($me.SessionId).log" -Value $line
'@
$encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($inner))
$xml = @"
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <Principals><Principal id="Users"><GroupId>S-1-5-32-545</GroupId><RunLevel>HighestAvailable</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>Parallel</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <ExecutionTimeLimit>PT5M</ExecutionTimeLimit>
  </Settings>
  <Actions Context="Users"><Exec><Command>powershell.exe</Command><Arguments>-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -EncodedCommand $encoded</Arguments></Exec></Actions>
</Task>
"@
$xmlPath = "$logDir\\$name.xml"
[IO.File]::WriteAllText($xmlPath, $xml, [Text.Encoding]::Unicode)
$created = schtasks.exe /Create /TN $name /XML $xmlPath /F 2>&1
Remove-Item $xmlPath -Force -ErrorAction SilentlyContinue
if ($LASTEXITCODE -ne 0) { throw "Could not create the scheduled task: $created" }
[void](schtasks.exe /Run /TN $name 2>&1)
# Wait for the first user's report, then a moment more for any other signed-in sessions.
$deadline = (Get-Date).AddSeconds(30)
while ((Get-Date) -lt $deadline -and -not (Get-ChildItem "$logDir\\nyova-close-*.log" -ErrorAction SilentlyContinue)) { Start-Sleep -Seconds 1 }
Start-Sleep -Seconds 2
[void](schtasks.exe /Delete /TN $name /F 2>&1)
$logs = @(Get-ChildItem "$logDir\\nyova-close-*.log" -ErrorAction SilentlyContinue)
if ($logs.Count) {
  foreach ($log in $logs) { Get-Content $log.FullName; Remove-Item $log.FullName -Force }
} else {
  'No signed-in user session responded within 30 seconds. Is anyone logged in?'
}`,
  },
  {
    id: 'builtin-open-browser',
    name: 'Start Default Browser',
    description: 'Opens the default browser on the signed-in user\'s desktop. Edit $url at the top of the script to open a specific site instead of a blank tab.',
    // Remoting is session 0 and cannot show windows, so a throwaway task runs as the logged-on
    // console user (InteractiveToken: no password needed) and starts the browser in their session.
    scriptBlock: `$url = 'about:blank'
$cs = Get-WmiObject Win32_ComputerSystem
if (-not $cs.UserName) { throw 'No user is currently signed in at the console.' }
$user = $cs.UserName
$inner = "Start-Process '$url'"
$encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($inner))
$xml = @"
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <Principals><Principal id="User"><UserId>$user</UserId><LogonType>InteractiveToken</LogonType></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <ExecutionTimeLimit>PT5M</ExecutionTimeLimit>
  </Settings>
  <Actions Context="User"><Exec><Command>powershell.exe</Command><Arguments>-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -EncodedCommand $encoded</Arguments></Exec></Actions>
</Task>
"@
$name = 'NyovaOpenBrowser'
$xmlPath = "$env:windir\\Temp\\$name.xml"
[IO.File]::WriteAllText($xmlPath, $xml, [Text.Encoding]::Unicode)
$created = schtasks.exe /Create /TN $name /XML $xmlPath /F 2>&1
Remove-Item $xmlPath -Force -ErrorAction SilentlyContinue
if ($LASTEXITCODE -ne 0) { throw "Could not create the scheduled task: $created" }
[void](schtasks.exe /Run /TN $name 2>&1)
$started = $LASTEXITCODE -eq 0
Start-Sleep -Seconds 3
[void](schtasks.exe /Delete /TN $name /F 2>&1)
if ($started) { "Opened the default browser for $user." } else { "Could not start the task for $user. Is that user actually signed in?" }`,
  },
  {
    id: 'builtin-message-users',
    name: 'Message Logged-in Users',
    description: 'Pops up a message to every user on the PC. Edit the text before running. Needs Pro/Enterprise (msg.exe).',
    scriptBlock: 'msg * /TIME:300 "Please save your work. IT maintenance will start shortly."',
  },
  {
    id: 'builtin-restart-in-10',
    name: 'Restart in 10 Minutes',
    description: 'Schedules a restart in 10 minutes with an on-screen warning. Cancel with "Cancel Scheduled Restart".',
    scriptBlock: 'shutdown.exe /r /t 600 /c "This PC will restart in 10 minutes for maintenance. Please save your work."',
  },
  {
    id: 'builtin-cancel-shutdown',
    name: 'Cancel Scheduled Restart',
    description: 'Aborts a pending scheduled restart or shutdown.',
    scriptBlock: `shutdown.exe /a
if ($LASTEXITCODE -eq 0) { 'Scheduled restart/shutdown cancelled.' } else { 'No restart/shutdown was pending.' }`,
  },
];

module.exports = { BUILTIN_PRESETS };
