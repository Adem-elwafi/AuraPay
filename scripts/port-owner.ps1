# Determine who listens on a TCP port and optionally kill it, but only if the
# process (or one of its parents) belongs to this project.
# Exit codes: 0 = used by Smart Wallet, 1 = used by another program, 2 = free.
param(
    [Parameter(Mandatory = $true)][int]$Port,
    [ValidateSet('check', 'kill')][string]$Action = 'check',
    [string]$Root = (Split-Path -Parent $PSScriptRoot)
)

$Root = $Root.TrimEnd('\', '"')
$conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if (-not $conns) { exit 2 }

$byId = @{}
foreach ($p in Get-CimInstance Win32_Process) { $byId[[int]$p.ProcessId] = $p }

function Test-Ours([int]$id) {
    for ($i = 0; $i -lt 8 -and $byId.ContainsKey($id); $i++) {
        $p = $byId[$id]
        if ($p.CommandLine -and $p.CommandLine.IndexOf($Root, [StringComparison]::OrdinalIgnoreCase) -ge 0) { return $true }
        if ($p.ParentProcessId -eq $id) { break }
        $id = [int]$p.ParentProcessId
    }
    return $false
}

$pids = @($conns.OwningProcess | Where-Object { $_ -gt 0 } | Sort-Object -Unique)
$ours = @($pids | Where-Object { Test-Ours $_ })
$others = @($pids | Where-Object { $ours -notcontains $_ })

if ($Action -eq 'kill') {
    foreach ($id in $ours) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
}
foreach ($id in $others) {
    $name = if ($byId.ContainsKey([int]$id)) { $byId[[int]$id].Name } else { '?' }
    Write-Host "      Port $Port occupe par un autre programme : $name (PID $id)"
}

if ($ours.Count -gt 0) { exit 0 }
exit 1
