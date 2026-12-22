# Sets up what is missing, then runs the portfolio at http://localhost:8002
# Options:  -Password  set or change the admin password first    -Port 8003  use another port
param([switch]$Password, [int]$Port = 8002)
$ErrorActionPreference = 'Stop'
function Confirm-Step($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed. See the message above." } }

$backend = Join-Path $PSScriptRoot 'backend'
$frontend = Join-Path $PSScriptRoot 'frontend'
$python = Join-Path $backend '.venv\Scripts\python.exe'

if (-not (Test-Path $python)) {
    if (-not (Get-Command uv -ErrorAction SilentlyContinue)) { throw 'Install uv first: https://docs.astral.sh/uv/' }
    Write-Host 'Installing the backend...'
    uv venv --python '>=3.11' (Join-Path $backend '.venv'); Confirm-Step 'Creating the Python environment'
    uv pip install --python $python -r (Join-Path $backend 'requirements.txt'); Confirm-Step 'Installing Python packages'
}

Push-Location $frontend
try {
    if (-not (Test-Path 'node_modules')) { Write-Host 'Installing the frontend...'; npm ci; Confirm-Step 'Installing frontend packages' }
    Write-Host 'Building the website...'
    npm run build; Confirm-Step 'Building the website'
} finally { Pop-Location }

Push-Location $backend
try {
    if ($Password) { & $python -m app.set_password; Confirm-Step 'Setting the password' }
    Write-Host "`nSite:  http://localhost:$Port`nAdmin: http://localhost:$Port/admin`nPress Ctrl+C to stop.`n"
    & $python -m uvicorn app.main:app --port $Port
} finally { Pop-Location }
