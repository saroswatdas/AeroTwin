$path = Join-Path (Split-Path $PSScriptRoot -Parent) 'runtime\processes.json'
if (!(Test-Path $path)) { Write-Host 'No recorded processes.'; return }
$ids = Get-Content $path -Raw | ConvertFrom-Json
foreach ($id in @($ids.api,$ids.worker,$ids.frontend)) {
    $process = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($process) { Stop-Process -Id $id -Force }
}
Remove-Item -LiteralPath $path
foreach ($name in @('worker.lock','worker.heartbeat')) {
    $marker = Join-Path (Split-Path $PSScriptRoot -Parent) (Join-Path 'runtime' $name)
    if (Test-Path $marker) { Remove-Item -LiteralPath $marker }
}
