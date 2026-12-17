<#
.SYNOPSIS
    Start/stop/restart/status for the DriftLess API and Web dev servers.

.EXAMPLE
    .\scripts\driftless.ps1 start
    .\scripts\driftless.ps1 stop -Api
    .\scripts\driftless.ps1 restart -Web
    .\scripts\driftless.ps1 status
#>
param(
    [Parameter(Position = 0)]
    [ValidateSet("start", "stop", "restart", "status")]
    [string]$Action = "status",

    [switch]$Api,
    [switch]$Web
)

$Root = "D:\Drift_Less"
$VenvPython = "$Root\.venv\Scripts\python.exe"
$ApiPort = 8095
$WebPort = 5173

# No -Api/-Web given - target both.
if (-not $Api -and -not $Web) {
    $Api = $true
    $Web = $true
}

function Get-ListenPid([int]$Port) {
    (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty OwningProcess)
}

function Stop-OnPort([int]$Port, [string]$Name) {
    $procId = Get-ListenPid $Port
    if (-not $procId) {
        Write-Host "$Name is not running (port $Port free)."
        return
    }
    Write-Host "Stopping $Name (pid $procId, port $Port)..."
    Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 500
    if (Get-ListenPid $Port) {
        Write-Warning "$Name port $Port still shows LISTEN after stop - may need a manual check."
    } else {
        Write-Host "$Name stopped."
    }
}

function Start-Api {
    if (Get-ListenPid $ApiPort) {
        Write-Host "API already running on port $ApiPort."
        return
    }
    Write-Host "Starting API on port $ApiPort..."
    Start-Process powershell -ArgumentList @(
        "-NoExit", "-Command",
        "cd '$Root\api'; & '$VenvPython' -m uvicorn app.main:app --host 0.0.0.0 --port $ApiPort"
    )
}

function Start-Web {
    if (Get-ListenPid $WebPort) {
        Write-Host "Web already running on port $WebPort."
        return
    }
    Write-Host "Starting Web on port $WebPort..."
    Start-Process powershell -ArgumentList @(
        "-NoExit", "-Command",
        "cd '$Root\web'; npm run dev -- --host"
    )
}

function Show-Status {
    foreach ($svc in @(@{Name = "API"; Port = $ApiPort }, @{Name = "Web"; Port = $WebPort })) {
        $procId = Get-ListenPid $svc.Port
        if ($procId) {
            Write-Host "$($svc.Name): RUNNING  (port $($svc.Port), pid $procId)"
        } else {
            Write-Host "$($svc.Name): STOPPED  (port $($svc.Port))"
        }
    }
}

switch ($Action) {
    "start" {
        if ($Api) { Start-Api }
        if ($Web) { Start-Web }
    }
    "stop" {
        if ($Api) { Stop-OnPort $ApiPort "API" }
        if ($Web) { Stop-OnPort $WebPort "Web" }
    }
    "restart" {
        if ($Api) { Stop-OnPort $ApiPort "API"; Start-Sleep -Seconds 1; Start-Api }
        if ($Web) { Stop-OnPort $WebPort "Web"; Start-Sleep -Seconds 1; Start-Web }
    }
    "status" {
        Show-Status
    }
}
