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
