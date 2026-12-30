# AeroTwin Thermal Lab

Start with AeroTwin-Preview.html in a WebGL browser. This local file computes a numerical solution, with no API or training service. Use START.cmd for the complete app on Windows with Python 3.11 or 3.12 and Node.js LTS. First setup downloads dependencies. Extract into a new folder. Keep existing local run data separate.

## Review walkthrough

1. Simulation opens with the complete fan in Realistic mode. Use Spin rotor to see the moving parts. Pin current before editing an input to compare with the original. Select Thermal to see the computed field or Mesh for surface triangles. Change the tip temperature, play time and click a point on the blade. The gold ring or plane marks the nearest sampled position. The graphs show the current span profile and the mean over time. The transparent planes mark positions only. The predictions vary along one dimension, drawn on a 3D display mesh.
2. With the full app connected, create a project with the folder button. Run & save queues the numerical solution. Select a completed field under Display source. Export displayed data writes the entire selected matrix to CSV.
3. Dataset lets you import files or inspect the normalized heat equation example. This example is separate from the dimensional blade.
4. Training uses the current blade settings. Train the blade PINN and watch the measured losses. The optional example uses a different dimensionless problem.
5. Analysis compares a completed model with its reference. Switch to Simulation and select the saved prediction, reference or absolute error to inspect that field. Export downloads saved artifacts.

The browser preview uses backward Euler with 65 spatial points and 81 time samples. The backend remains the source for trained weights and persisted experiments. Local preview values are computed, not sensor measurements. No NASA sensor data or CFD solution is included.


## Sidebar and graphs

Use the left sidebar or the phone menu. In Simulation, Thermal setup and Inspect share a panel. Click the blade to open Inspect. The Model metrics button opens Analysis.

Analysis displays six selectable measures. With a completed PINN run, the cards summarize the full comparison grid and the graph shows each time slice. Without a completed model it shows recorded validation and test scores from docs/benchmark-verification.json. Changing a blade input does not change those example scores. R² measures regression fit. It can be negative and is undefined for a constant reference.
