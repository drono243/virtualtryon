$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$venvPython = Join-Path $root '.venv\Scripts\python.exe'
$repo = Join-Path $root 'vendor\fashn-vton-1.5'
$weights = Join-Path $root 'models'

function Test-Python312($exe, $prefixArgs = @()) {
    try {
        & $exe @prefixArgs -c 'import sys; print(sys.version_info[:2])' *> $null
        return $LASTEXITCODE -eq 0
    } catch { return $false }
}

try {
    $pythonExe = $null
    $pythonArgs = @()
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'),
        (Join-Path $env:ProgramFiles 'Python312\python.exe')
    )
    foreach ($candidate in $candidates) {
        if ((Test-Path -LiteralPath $candidate) -and (Test-Python312 $candidate)) { $pythonExe = $candidate; break }
    }
    if (-not $pythonExe) {
        $pyLauncher = Get-Command py.exe -ErrorAction SilentlyContinue
        if ($pyLauncher -and (Test-Python312 $pyLauncher.Source @('-3.12'))) {
            $pythonExe = $pyLauncher.Source
            $pythonArgs = @('-3.12')
        }
    }

    if (-not $pythonExe) {
        Write-Host 'Installing the free Python 3.12 runtime from the Windows package source...' -ForegroundColor Cyan
        $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
        if (-not $winget) { throw 'Python 3.12 is missing and winget is not available. Install Python 3.12 from python.org, then run this setup again.' }
        & $winget.Source install --id Python.Python.3.12 --exact --scope user --silent --accept-package-agreements --accept-source-agreements
        if ($LASTEXITCODE -ne 0) { throw 'Python installation did not finish. Install Python 3.12 and run this setup again.' }
        foreach ($candidate in $candidates) {
            if ((Test-Path -LiteralPath $candidate) -and (Test-Python312 $candidate)) { $pythonExe = $candidate; break }
        }
        if (-not $pythonExe) {
            $pyLauncher = Get-Command py.exe -ErrorAction SilentlyContinue
            if ($pyLauncher -and (Test-Python312 $pyLauncher.Source @('-3.12'))) { $pythonExe = $pyLauncher.Source; $pythonArgs = @('-3.12') }
        }
        if (-not $pythonExe) { throw 'Python was installed, but this window cannot find it yet. Close this window, reopen the setup file, and run it again.' }
    }

    if (-not (Test-Path -LiteralPath $venvPython)) {
        Write-Host 'Creating the local AI environment...' -ForegroundColor Cyan
        & $pythonExe @pythonArgs -m venv (Join-Path $root '.venv')
        if ($LASTEXITCODE -ne 0) { throw 'Could not create the local Python environment.' }
    }

    Write-Host 'Installing the NVIDIA GPU version of PyTorch...' -ForegroundColor Cyan
    & $venvPython -m pip install --upgrade pip
    if ($LASTEXITCODE -ne 0) { throw 'Could not update pip.' }
    & $venvPython -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu130
    if ($LASTEXITCODE -ne 0) { throw 'Could not install PyTorch. Check your internet connection and run setup again.' }

    Write-Host 'Preparing the official open-source try-on model...' -ForegroundColor Cyan
    if (-not (Test-Path -LiteralPath (Join-Path $repo 'pyproject.toml'))) {
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $repo) | Out-Null
        $archive = Join-Path $root 'fashn-vton-source.zip'
        $extract = Join-Path $root 'fashn-vton-1.5-main'
        Invoke-WebRequest -Uri 'https://github.com/fashn-AI/fashn-vton-1.5/archive/refs/heads/main.zip' -OutFile $archive
        Expand-Archive -LiteralPath $archive -DestinationPath $root -Force
        Move-Item -LiteralPath $extract -Destination $repo -Force
        Remove-Item -LiteralPath $archive -Force
    }
    & $venvPython -m pip install fastapi uvicorn python-multipart
    if ($LASTEXITCODE -ne 0) { throw 'Could not install the local web server packages.' }
    & $venvPython -m pip install -e $repo
    if ($LASTEXITCODE -ne 0) { throw 'Could not install the try-on model dependencies.' }

    Write-Host 'Downloading model weights (about 2 GB, plus supporting files)...' -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path $weights | Out-Null
    & $venvPython (Join-Path $repo 'scripts\download_weights.py') --weights-dir $weights
    if ($LASTEXITCODE -ne 0) { throw 'Model download did not finish. Check your internet connection and run setup again.' }

    $cuda = & $venvPython -c 'import torch; print(torch.cuda.is_available())'
    Write-Host "CUDA available: $cuda"
    if ($cuda -ne 'True') { Write-Host 'The model can still run on CPU, but renders will be much slower.' -ForegroundColor Yellow }
    Write-Host 'Setup complete. Double-click Start Live Try-On.bat to launch the local AI mirror.' -ForegroundColor Green
} catch {
    Write-Host "Setup stopped: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

