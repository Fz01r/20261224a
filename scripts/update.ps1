<#
.SYNOPSIS
Refresh the CS Pro DB snapshot from NER0 Positions Database and HLTV.

.DESCRIPTION
1. Fetches the current NER0 "Roles" data from Tableau Public.
2. Opens Microsoft Edge with a dedicated temporary profile and waits for
   Cloudflare's HLTV verification to pass.
3. Fetches HLTV Active / Retired player profiles.
4. Fetches the HLTV Hall of Fame supplement.
5. Extracts HLTV Majors / Big events participants.
6. Fetches supplemental profiles for Major/Big-event players outside the main lists.
7. Fetches team pages and the discoverable coach profiles.
8. Fetches portraits and flags.
9. Rebuilds players.json / players.js / metadata.json / CSV / SQLite.

REQUIREMENTS
- Python 3.10+ with lxml and Pillow
- Node.js 22+ (for the built-in WebSocket client)
- Microsoft Edge (Windows)

The Edge window must stay visible while the verification and scrapes run.
If the DSH runtime is present, its bundled Python and Node are used
automatically when Python / Node are not on PATH.

.EXAMPLE
powershell -ExecutionPolicy Bypass -File scripts\update.ps1

.EXAMPLE
powershell -ExecutionPolicy Bypass -File scripts\update.ps1 -RefreshAssets
#>
[CmdletBinding()]
param(
    [string]$Python = "",
    [string]$Node = "",
    [int]$Port = 9337,
    [switch]$RefreshAssets,
    [switch]$UseCache
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $Root

function Resolve-Python {
    param([string]$Given)
    if ($Given) {
        if (-not (Test-Path -LiteralPath $Given)) { throw "Python executable not found: $Given" }
        return $Given
    }
    $bundled = Join-Path $env:USERPROFILE ".dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
    if (Test-Path -LiteralPath $bundled) { return $bundled }
    $command = Get-Command python -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    throw "Python was not found. Install Python 3.10+ or pass -Python <path>."
}

function Resolve-Node {
    param([string]$Given)
    if ($Given) {
        if (-not (Test-Path -LiteralPath $Given)) { throw "Node executable not found: $Given" }
        return $Given
    }
    $bundled = Join-Path $env:USERPROFILE ".dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
    if (Test-Path -LiteralPath $bundled) { return $bundled }
    $command = Get-Command node -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    throw "Node.js was not found. Install Node.js 22+ or pass -Node <path>."
}

function Resolve-Edge {
    $candidates = @(
        (Join-Path ${env:ProgramFiles(x86)} "Microsoft\Edge\Application\msedge.exe"),
        (Join-Path $env:ProgramFiles "Microsoft\Edge\Application\msedge.exe")
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate }
    }
    throw "Microsoft Edge was not found. Install Edge or run the individual scripts manually."
}

function Invoke-Python {
    param([string[]]$Arguments)
    & $Python @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Python command failed (exit $LASTEXITCODE): $($Arguments -join ' ')" }
}

$Python = Resolve-Python $Python
$Node = Resolve-Node $Node
$Edge = Resolve-Edge

& $Python -c "import lxml, PIL" 2>$null
if ($LASTEXITCODE -ne 0) {
    throw "The selected Python is missing lxml or Pillow. Install them with: python -m pip install -r scripts\requirements.txt (or pass -Python <path> to a Python that has them)."
}

$CacheDir = Join-Path $Root ".cache"
$EdgeProfile = Join-Path $CacheDir "edge-profile"
New-Item -ItemType Directory -Force -Path $CacheDir, $EdgeProfile | Out-Null

Write-Host "[1/9] Fetching NER0 Positions Database roles..." -ForegroundColor Cyan
Invoke-Python @((Join-Path $Root "scripts\fetch_ner0.py"))

$edgeProcess = $null
try {
    Write-Host "[2/9] Launching Microsoft Edge for the HLTV verification..." -ForegroundColor Cyan
    $edgeArgs = @(
        "--remote-debugging-port=$Port",
        "--user-data-dir=`"$EdgeProfile`"",
        "--no-first-run",
        "--no-default-browser-check",
        "--window-size=1280,900",
        "about:blank"
    )
    $edgeProcess = Start-Process -FilePath $Edge -ArgumentList $edgeArgs -PassThru

    $ready = $false
    for ($i = 0; $i -lt 80; $i++) {
        try {
            $null = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/json/version" -TimeoutSec 2
            $ready = $true
            break
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    if (-not $ready) {
        throw "Edge did not open its remote debugging port $Port. Close any stale Edge instance using this port and try again."
    }
    Start-Sleep -Seconds 2

    $sessionPath = Join-Path $CacheDir "hltv_session.json"
    & $Node (Join-Path $Root "scripts\hltv_session.mjs") --port $Port --out $sessionPath
    if ($LASTEXITCODE -ne 0) { throw "Could not obtain HLTV browser cookies." }

    $fetchArgs = @((Join-Path $Root "scripts\fetch_hltv.py"), "--session", $sessionPath)
    if (-not $UseCache) { $fetchArgs += "--refresh" }

    Write-Host "[3/9] Fetching HLTV Active / Retired player profiles (this can take several minutes)..." -ForegroundColor Cyan
    & $Python @fetchArgs
    $fetchCode = $LASTEXITCODE

    if ($fetchCode -eq 2) {
        Write-Host "      HLTV verification expired mid-run; refreshing cookies and resuming..." -ForegroundColor Yellow
        & $Node (Join-Path $Root "scripts\hltv_session.mjs") --port $Port --out $sessionPath
        if ($LASTEXITCODE -ne 0) { throw "Could not refresh HLTV browser cookies." }
        & $Python (Join-Path $Root "scripts\fetch_hltv.py") --session $sessionPath
        $fetchCode = $LASTEXITCODE
    }
    if ($fetchCode -ne 0) { throw "HLTV fetch failed (exit $fetchCode)." }

    $hofArgs = @((Join-Path $Root "scripts\fetch_hof.py"), "--session", $sessionPath)
    if (-not $UseCache) { $hofArgs += "--refresh" }
    Write-Host "[4/9] Fetching the HLTV Hall of Fame supplement..." -ForegroundColor Cyan
    & $Python @hofArgs
    $hofCode = $LASTEXITCODE
    if ($hofCode -eq 2) {
        Write-Host "      HLTV verification expired while fetching Hall of Fame; refreshing cookies and resuming..." -ForegroundColor Yellow
        & $Node (Join-Path $Root "scripts\hltv_session.mjs") --port $Port --out $sessionPath
        if ($LASTEXITCODE -ne 0) { throw "Could not refresh HLTV browser cookies." }
        & $Python @hofArgs
        $hofCode = $LASTEXITCODE
    }
    if ($hofCode -ne 0) { throw "HLTV Hall of Fame fetch failed (exit $hofCode)." }

    Write-Host "[5/9] Extracting HLTV Majors / Big events participant list in Edge..." -ForegroundColor Cyan
    & $Node (Join-Path $Root "scripts\fetch_hltv_events.mjs") --port $Port --out (Join-Path $CacheDir "hltv_event_participants.json")
    if ($LASTEXITCODE -ne 0) { throw "Could not extract the HLTV Majors/Big events participant list." }

    $eventArgs = @((Join-Path $Root "scripts\fetch_hltv_event_players.py"), "--session", $sessionPath)
    if (-not $UseCache) { $eventArgs += "--refresh" }
    Write-Host "[6/9] Fetching Majors / Big events supplemental player profiles..." -ForegroundColor Cyan
    & $Python @eventArgs
    $eventCode = $LASTEXITCODE
    if ($eventCode -eq 2) {
        Write-Host "      HLTV verification expired while fetching event players; refreshing cookies and resuming..." -ForegroundColor Yellow
        & $Node (Join-Path $Root "scripts\hltv_session.mjs") --port $Port --out $sessionPath
        if ($LASTEXITCODE -ne 0) { throw "Could not refresh HLTV browser cookies." }
        & $Python @eventArgs
        $eventCode = $LASTEXITCODE
    }
    if ($eventCode -ne 0) { throw "HLTV event-player fetch failed (exit $eventCode)." }

    Write-Host "[7/9] Fetching HLTV team and coach metadata (resumable; this is the slowest step)..." -ForegroundColor Cyan
    $env:HLTV_EXTRA_REFRESH = if ($UseCache) { "0" } else { "1" }
    $extraArgs = @((Join-Path $Root "scripts\fetch_hltv_extra.py"))
    & $Python @extraArgs
    $extraCode = $LASTEXITCODE
    if ($extraCode -eq 2) {
        Write-Host "      HLTV verification expired while fetching teams/coaches; refreshing cookies and resuming..." -ForegroundColor Yellow
        & $Node (Join-Path $Root "scripts\hltv_session.mjs") --port $Port --out $sessionPath
        if ($LASTEXITCODE -ne 0) { throw "Could not refresh HLTV browser cookies." }
        & $Python @extraArgs
        $extraCode = $LASTEXITCODE
    }
    if ($extraCode -ne 0) { throw "HLTV team/coach fetch failed (exit $extraCode)." }

    Write-Host "[8/9] Refreshing local portraits and flags..." -ForegroundColor Cyan
    $assetArgs = @((Join-Path $Root "scripts\download_assets.py"), "--session", $sessionPath)
    if ($RefreshAssets) { $assetArgs += "--force" }
    Invoke-Python $assetArgs

    Write-Host "[9/9] Rebuilding the dataset..." -ForegroundColor Cyan
    Invoke-Python @((Join-Path $Root "scripts\build_data.py"))

    Write-Host ""
    Write-Host "Update complete. Open index.html in Edge to view the new snapshot." -ForegroundColor Green
} finally {
    if ($edgeProcess) {
        try {
            & taskkill.exe /PID $edgeProcess.Id /T /F 2>$null | Out-Null
        } catch {
            # The browser may already have exited.
        }
    }
}
