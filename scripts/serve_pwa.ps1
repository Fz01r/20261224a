<#
.SYNOPSIS
Serve CS Pro DB locally for PWA installation and testing.

.EXAMPLE
powershell -ExecutionPolicy Bypass -File .\scripts\serve_pwa.ps1

.EXAMPLE
powershell -ExecutionPolicy Bypass -File .\scripts\serve_pwa.ps1 -BindAddress 0.0.0.0 -Port 8080
#>
[CmdletBinding()]
param(
    [string]$Python = "",
    [string]$BindAddress = "127.0.0.1",
    [int]$Port = 8080,
    [string]$Cert = "",
    [string]$Key = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

if (-not $Python) {
    $bundled = Join-Path $env:USERPROFILE ".dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
    if (Test-Path -LiteralPath $bundled) {
        $Python = $bundled
    } else {
        $command = Get-Command python -ErrorAction SilentlyContinue
        if ($command) { $Python = $command.Source }
    }
}
if (-not $Python -or -not (Test-Path -LiteralPath $Python)) {
    throw "Python was not found. Pass -Python <path> or install Python 3.10+."
}

$arguments = @(
    (Join-Path $PSScriptRoot "serve_pwa.py"),
    "--host", $BindAddress,
    "--port", $Port
)
if ($Cert) { $arguments += @("--cert", $Cert) }
if ($Key) { $arguments += @("--key", $Key) }

& $Python @arguments
