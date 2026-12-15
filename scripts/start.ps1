$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (!(Test-Path .venv\Scripts\python.exe)) { throw 'Run scripts/setup.ps1 first.' }
$api = Start-Process -FilePath (Resolve-Path .venv\Scripts\python.exe) -ArgumentList '-m','uvicorn','backend.main:app','--host','127.0.0.1','--port','8000' -WindowStyle Hidden -PassThru
$worker = Start-Process -FilePath (Resolve-Path .venv\Scripts\python.exe) -ArgumentList '-m','backend.worker' -WindowStyle Hidden -PassThru
$npm = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c','npm run dev -- --host 127.0.0.1' -WorkingDirectory (Join-Path (Get-Location) 'frontend') -WindowStyle Hidden -PassThru
@{api=$api.Id;worker=$worker.Id;frontend=$npm.Id} | ConvertTo-Json | Set-Content runtime\processes.json
Write-Host 'AeroTwin: http://127.0.0.1:5173/  API docs: http://127.0.0.1:8000/docs'
