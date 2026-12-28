# AeroTwin | Windows quick start

Extract the ZIP into a new folder. Open AeroTwin-Sidebar.html directly to demonstrate thermal controls without installation. See DEMO.md for the review walkthrough.

## Run locally

1. Install 64-bit Python 3.11 or 3.12 and Node.js LTS with npm. The first setup downloads dependencies including PyTorch. No GPU or external data download is needed for the example.
2. Double-click START.cmd or run `.\START.cmd` in the VS Code PowerShell terminal. It prepares the virtual environment and frontend on first launch. Keep its window open. If the browser does not open, visit http://127.0.0.1:5173/ after the readiness message.
3. Choose Set up project, create a project and use Run & save in Simulation.
4. Open Training and choose Train blade PINN. Watch Training monitor and inspect results in Analysis.
5. Choose a saved result in Simulation or download its artifacts in Export.
6. Stop START.cmd with Ctrl+C. To repair a failed install, run `.\scripts\setup.cmd` from the root, then reopen START.cmd. Close any prior AeroTwin services using ports 8000 or 5173 first. The older scripts/start.ps1 route uses scripts/stop.ps1. Use only one launch method at a time.

This is a local single-user research app. The 3D surface displays a 1D field. The notebook environment is separate. Do not install requirements-research.txt into the web environment. Datasets and model checkpoints are generated locally. No prior project database, private credentials or installed packages are bundled.

## Verify before committing

Stop the launcher first. These commands isolate the test database from your local projects.

```powershell
$env:AEROTWIN_DATA = Join-Path $env:TEMP ("aerotwin-test-" + [guid]::NewGuid())
.\.venv\Scripts\python.exe -m pytest -q
Remove-Item Env:AEROTWIN_DATA
Set-Location frontend
npm.cmd test
npm.cmd run build
Set-Location ..
```

For the browser tests run START.cmd in another window. In frontend run `npx.cmd playwright install chromium` and then `npm.cmd run test:e2e`. This creates a guided example and test runs in the active workspace.

## Commit one file at a time

The supplied branch is om at fcdf617. The following edits are unstaged. No changes have been pushed. Start with `git status -sb`, `git remote -v`, then `git fetch origin`. If origin/om has moved, compare with `git log --oneline --left-right HEAD...origin/om` and reconcile the changes before pushing. Never force-push this snapshot.

For the first file run these commands from the root. Repeat with the path and message from each subsequent row. Check that your staged diff contains exactly the intended change.

```powershell
git add -- scripts/preprocess_data.py
git diff --cached --stat
git commit -m "Validate analytical heat data and separate time groups" -- scripts/preprocess_data.py
```

| Order | File | Suggested commit message |
|---|---|---|
| 1 | scripts/preprocess_data.py | Validate analytical heat data and separate time groups |
| 2 | tests/test_preprocessing.py | Test invalid observations and reproducible splits |
| 3 | backend/pinn.py | Select validation checkpoints and stabilize gradient updates |
| 4 | backend/worker.py | Train on interior samples and measure held-out errors |
| 5 | tests/test_api.py | Verify split sizes and replay the selected checkpoint |
| 6 | backend/main.py | Export complete experiment metrics and settings to PDF |
| 7 | frontend/src/pages/Workspace.tsx | Add supervised training controls and guard incompatible inference |
| 8 | frontend/e2e/workflow.spec.ts | Exercise training, inference and simulation in Chromium |
| 9 | scripts/setup.cmd | Install and verify Windows application dependencies |
| 10 | scripts/setup.ps1 | Route PowerShell setup through the shared installer |
| 11 | scripts/launch.py | Monitor local services and open the app when ready |
| 12 | START.cmd | Add the Windows launch shortcut |
| 13 | docs/benchmark-verification.json | Record CPU verification runs and model settings |
| 14 | START-HERE.md | Document local setup and verification |

After reviewing the commits, run `git status -sb` and `git push origin om` if the remote is compatible and you have write access. If a file was already applied in your own checkout, skip that file. No need to create empty commits.

## Reading the results

The worker verifies the original dataset hash and rebuilds the split in memory. To inspect CSV copies, run `.\.venv\Scripts\python.exe scripts\generate_heat_data.py` then `.\.venv\Scripts\python.exe scripts\preprocess_data.py`. These optional exports do not override the worker's source.

The 201 benchmark times are shuffled with seed 42 and grouped into 160 training, 20 validation and 21 test times. Of 40,960 training rows, 40,640 are interior points. Boundary conditions have their own loss. Validation MSE selects weights at recorded intervals. Only the selected weights are scored on the test times. This measures interpolation in the analytical benchmark. It does not verify forecasting, unseen materials or real turbines.

See docs/benchmark-verification.json for two runs on Linux, Python 3.12, CPU PyTorch 2.10.0. The 1,000-epoch run selected epoch 920. Test RMSE was 0.00200423 and test relative L2 was 0.8717%. The regular comparison grid and team notebook experiments use different sample sets. Floating point results and selected epochs may vary across machines.
