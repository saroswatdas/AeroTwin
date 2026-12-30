# AeroTwin | Windows quick start

Extract the ZIP into a new folder. Open AeroTwin-Preview.html directly to demonstrate thermal controls without installation. See DEMO.md for the review walkthrough.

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


## Fan inspection

Use the floating camera controls to face the fan directly, restore perspective or zoom. Enter an exact value beside a slider and press Enter to apply it. In the standalone file, Replay simulation starts at zero. Use START.cmd for saved projects and training.

The default Full fan view shows 20 swept blades, a rotating spinner, a stationary inlet and outlet guide vanes. Select Spin rotor to turn the shaft independently of the camera. Drag to orbit or use Fit view to reset the camera. Turbine blade shows a separate detailed example of a turbine airfoil.

1. Select Pin current in the live preview to remember a temperature profile and time. The initial snapshot is pinned automatically.
2. Adjust the tip temperature or scrub the timeline. The viewport switches to Thermal and the numbers below it show the live minimum, mean and maximum and their signed differences from the pinned snapshot. The two views share a color scale.
3. Select View snapshot to see the pinned field in the viewport. The metrics and charts still track the live case. Select Show live view to return. Pinning is temporary and lasts until the Simulation screen is closed.
4. Click a blade surface to inspect its radius. A gold ring marks the corresponding span on all blades. The separate turbine view uses a gold plane.

All blades share one computed 1D span profile. The fan is illustrative. It does not simulate rotational speed, airflow, independent blade faults or casing heat transfer. The rotor animation is independent of simulation time. Darkened blade edges aid visual separation. Use the probe or data table for exact values.

## Turbine blade inspection

Open the extracted AeroTwin-Preview.html in Chrome or Edge with hardware acceleration enabled. The standalone preview computes the transient field locally. Project storage, training and reports require START.cmd.

- Realistic shows an illustrative rotor blade with a twisted airfoil, cooling marks and a fir-tree attachment. It is a display model with fixed proportions.
- Thermal shows the solver or selected saved field along the span in kelvin. The attachment is outside the model. The cooling marks are visual details only.
- Mesh shows the display triangles. The solver uses a separate one-dimensional grid.
- Drag to orbit, right-drag to pan, scroll to zoom and click the airfoil to open the inspector. The reset camera button restores the initial framing.
- Use Play to advance time. Export displayed data saves the full field as CSV.

This package builds on AeroTwin-Blade-Studio.zip. Keep your existing local database, models and Git checkout separate.
