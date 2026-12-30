# AeroTwin

Physics-Informed Thermal Digital Twin for Aerospace Systems. This is a **single-user, localhost-only research workstation**: React 18 + TypeScript + Vite + Three.js in the browser, FastAPI + SQLite metadata + a separate Python worker, NumPy finite differences and PyTorch PINNs on CPU. No GPU, cloud account or external dataset is required.

## Fresh Windows PowerShell setup

Prerequisites: Python 3.11 (`py -3.11`), Node.js/npm and PowerShell. Run from the repository root:

```powershell
Set-Location C:\Users\Asus\AeroTwin
.\scripts\setup.ps1
.\scripts\start.ps1
```

Open <http://127.0.0.1:5173/>. API docs: <http://127.0.0.1:8000/docs>; health: <http://127.0.0.1:8000/api/v1/health>; readiness: <http://127.0.0.1:8000/api/v1/ready>. Stop processes started by `start.ps1` with `./scripts/stop.ps1`.

If PowerShell's execution policy blocks scripts, run the commands manually in **three PowerShell windows** after setup:

```powershell
Set-Location C:\Users\Asus\AeroTwin
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

```powershell
Set-Location C:\Users\Asus\AeroTwin
.\.venv\Scripts\python.exe -m backend.worker
```

```powershell
Set-Location C:\Users\Asus\AeroTwin\frontend
npm run dev -- --host 127.0.0.1
```

Stop each with Ctrl+C. `scripts/setup.ps1` is repeatable: it reuses `.venv`, upgrades the schema, and uses `npm ci` with the committed lockfile. Python versions are pinned in `requirements.txt`. Runtime arrays, weights, SQLite data and uploads live under ignored `runtime/` (override with `AEROTWIN_DATA`). The API is bound to localhost; Vite proxies `/api` to port 8000.

## Workflow

1. **Guided example** creates or reopens one benchmark project and prepares its analytic dataset. The same click does not create a duplicate active job. Click **Train benchmark** to start the CPU PINN.
2. **Validation** reads real held-out prediction, analytic reference, absolute-error fields and metrics from the completed run. Short CPU smoke training can converge poorly; no threshold is claimed.
3. **Simulation** runs the independent 1D implicit blade solver with editable SI parameters. The numerical result works before any PINN exists.
4. **Training** can train a separate scaled blade PINN, reload a saved checkpoint for inference, and reject a checkpoint whose blade configuration no longer matches.
5. **Reports** download stored fields as CSV, run configuration/metrics as JSON, and a PDF with a final profile figure. Runs and artifacts survive service restarts.

The worker is a separate bounded process and claims one queued run at a time. The browser polls durable states and shows actual recorded training losses. `GET /api/v1/ready` distinguishes API/storage from worker heartbeat. The database contains metadata; numeric fields are non-pickled NPZ arrays and model state dictionaries are loaded with `weights_only=True`.

## Physics and provenance

The dimensionless benchmark uses `u_t = 0.4 u_xx`, zero Dirichlet boundaries and `u(x,0)=sin(πx)` on `[0,1]²`. Its analytic reference is `exp(-0.4π²t)sin(πx)`. The generator retains 256 × 201 samples, a 51,456-row CSV with `x,time,temperature`, and an NPZ whose `usol` is indexed `[x,t]`. These files are two formats of **one** experiment. Generate them with:

```powershell
python scripts\generate_heat_data.py
python scripts\inspect_datasets.py
```

The blade uses `ρcₚA T_t = kA T_ss − hP(T−T∞)` with a prescribed root, hot tip, uniform initial interior, constant section/properties, distributed convection and backward-Euler centered-space finite differences. The 1D span result is projected onto the procedural blade display mesh by `s/L = (displayY−0.25)/2.85`. The platform remains neutral. Temperatures are in K. This is **not** a 3D PDE, CFD, FEM, measured telemetry, stress analysis or certified material prediction. Material numbers are illustrative assumptions.

The PINN uses tanh multilayer perceptrons and automatic differentiation of first-time and second-space derivatives. The blade residual is scaled with normalized space/time and temperature divided by 1000. An optional, explicitly selected built-in benchmark dataset adds a weighted supervised loss; its SHA-256 version is snapshotted. Random collocation, initial and boundary samples are separate from a regular 65 × 41 held-out evaluation grid. Metrics are MAE, RMSE, maximum absolute error, and relative L2 (`null` when the reference norm is zero). Saved runs include inputs, seed, architecture, weights, loss components, device and evaluated fields. See [methodology](docs/methodology.md).

## Datasets

CSV and safe numeric NPZ uploads are limited to 5 MB; uploaded arrays are not loaded with pickle. The built-in benchmark works without downloads. AgentFEM, Unsteady Heat and LS89 are optional external sources; their presence is reported by `/api/v1/capabilities`. Their schema mappings require inspection of actual local files first. LS89 provenance remains unverified. No private data is downloaded automatically. Preserve local data under `datasets/`.

## Verification

```powershell
python -m pytest -q
python scripts\evaluate.py --epochs 50
Set-Location frontend
npm test
npm run test:e2e
npm run build
```

The evaluation script prints a newly executed run ID and metrics. A CPU smoke run is for plumbing, not an accuracy guarantee. The frontend build includes TypeScript checking. The end-to-end test requires the API, worker and frontend to be running and a Playwright Chromium installation (`npx playwright install chromium` if not cached); screenshots are written under ignored `runtime/qa/`. There is no separate lint configuration yet. See [executed results](docs/results.md), [presentation outline](docs/presentation.md) and [five-minute walkthrough](docs/demo.md).

## Troubleshooting

- **API offline:** verify port 8000 and `/api/v1/health`, then reload the browser. Do not mistake the neutral preview for a computed field.
- **Run queued:** start `python -m backend.worker`; readiness reports the worker heartbeat.
- **PINN loss remains high:** use more epochs/collocation points, inspect per-component losses, and compare against reference; do not relabel poor results as validated.
- **WebGL unavailable:** the stored field table and plots remain accessible.
- **Port in use:** stop the previous local process; do not expose the API publicly.

## Development team

Saroswat Das, Abhirup Mondal, Om Lothe and Tejesh Maddala. The original React/Three.js UI and procedural airfoil contribution remain credited in Git history. This implementation preserves that foundation while replacing fixture data with computed, persisted results.

## Research Notebooks

The research notebooks should be executed in the following order.

| Notebook | Purpose |
|---|---|
| 01_dataset_exploration.ipynb | Dataset exploration and quality assessment |
| 02_mathematical_modeling.ipynb | Heat equation modelling and mathematical verification |
| 03_baseline_neural_network.ipynb | Supervised neural network training and evaluation |
| 04_physics_informed_neural_network.ipynb | PINN training, physics verification and comparative evaluation |
| 05_spatial_sampling.ipynb | Collocation point generation, spatial sampling, density analysis and coverage validation |
| 06_inverse_pinn.ipynb | Inverse PINN development, thermal conductivity estimation, sensor validation and noise robustness analysis |

Research notebook dependencies are maintained separately
in `requirements-research.txt`.

### PINN Evaluation Results

The physics-informed neural network was evaluated against
the analytical solution of the one-dimensional transient
heat equation using 10,000 independently sampled points.

| Metric | Baseline ANN | PINN |
|---|---:|---:|
| MAE | 0.00107422 | 0.00239059 |
| RMSE | 0.00127767 | 0.00286193 |
| R² Score | 0.99995816 | 0.99978995 |
| Relative L2 Error | 0.5015% | 1.1234% |
| Mean Squared Physics Residual | 0.03206058 | 0.00133992 |

The PINN achieved a 95.82% reduction in mean squared
physics residual compared with the supervised baseline.

### Spatial and Temporal Sampling

A reproducible sampling framework was implemented for
physics-informed neural network training using randomized
collocation points across the normalized space-time domain.

| Sampling Category | Number of Points |
|---|---:|
| Interior Collocation | 10,000 |
| Initial Condition | 1,000 |
| Boundary Condition | 2,000 |
| Total | 13,000 |

#### Sampling Coverage Analysis

| Grid Resolution | Coverage |
|---|---:|
| 10 × 10 | 100.00% |
| 20 × 20 | 100.00% |
| 40 × 40 | 99.88% |
| 50 × 50 | 97.60% |
| 80 × 80 | 79.66% |

Sampling reproducibility is maintained using a fixed
random seed of 42.

Automated tests verify sampling dimensions, domain
constraints, initial conditions, boundary conditions,
reproducibility and invalid input handling.

#### Sampling Resources

- [Sampling Script](scripts/generate_collocation_points.py)
- [Sampling Notebook](notebooks/05_spatial_sampling.ipynb)
- [Automated Tests](tests/test_sampling.py)
- [Sampling Distribution](docs/week2_results/sampling/sampling_distribution.png)
- [Sampling Density](docs/week2_results/sampling/sampling_density.png)
- [Coverage Analysis](docs/week2_results/sampling/sampling_coverage.png)
- [Sampling Results](docs/week2_results/sampling/)

### Inverse Physics-Informed Neural Network

AeroTwin incorporates an inverse Physics-Informed Neural
Network to estimate unknown thermal conductivity from
sparse and noisy temperature measurements.

The research implementation combines transient heat
conduction, distributed convection, automatic
differentiation and physics-informed optimization.

#### Experimental Configuration

| Parameter | Value |
|---|---:|
| Virtual temperature sensors | 8 |
| Training sensors | 6 |
| Validation sensors | 2 |
| Total observations | 808 |
| Training observations | 606 |
| Validation observations | 202 |
| Training epochs | 5,000 |
| Warm-up epochs | 1,000 |
| Trainable parameters | 8,578 |
| Collocation points per epoch | 1,024 |
| Simulation duration | 10 seconds |
| Random seed | 42 |

#### Thermal Conductivity Estimation

| Metric | Result |
|---|---:|
| Initial conductivity | 10 W/(m·K) |
| Reference conductivity | 20 W/(m·K) |
| Estimated conductivity | 19.024546 W/(m·K) |
| Absolute estimation error | 0.975454 W/(m·K) |
| Relative estimation error | 4.8773% |

#### Temperature Field Reconstruction

| Metric | Result |
|---|---:|
| Reconstruction grid | 121 × 201 |
| Total predictions | 24,321 |
| MAE | 2.2093 K |
| RMSE | 3.6125 K |
| Relative L2 error | 0.5753% |
| Maximum absolute error | 201.3013 K |
| Predictions within 10 K | 99.17% |

The largest reconstruction error occurred at the initial
hot-tip boundary. From one second onward, the maximum
absolute error was 14.3616 K.

#### Noise Robustness Analysis

| Noise Standard Deviation | Estimated k | Conductivity Error | Field L2 Error |
|---|---:|---:|---:|
| 0 K | 19.0204 | 4.8982% | 0.5649% |
| 0.5 K | 18.9944 | 5.0278% | 0.5934% |
| 1 K | 19.0245 | 4.8773% | 0.5753% |
| 2 K | 19.0094 | 4.9531% | 0.5783% |
| 5 K | 18.9135 | 5.4324% | 0.5794% |

The full-field relative L2 error remained below 0.6%
across all five noise levels in this single-seed experiment.

#### Inverse PINN Research Resources

- [Inverse PINN Notebook](notebooks/06_inverse_pinn.ipynb)
- [Automated Tests](tests/test_inverse_pinn.py)
- [Training Convergence](docs/week3_results/training_convergence.png)
- [Temperature Reconstruction](docs/week3_results/temperature_reconstruction.png)
- [Sensor Validation](docs/week3_results/sensor_validation.png)
- [Noise Robustness](docs/week3_results/noise_robustness.png)
- [Boundary Error Analysis](docs/week3_results/boundary_error_analysis.png)
- [Complete Week 3 Results](docs/week3_results/)

The inverse PINN currently operates through the research
notebook. Integration with the interactive web application
remains under development.

### Research Artifacts

- [Model Documentation](models/README.md)
- [Model Comparison](docs/week2_results/model_comparison.csv)
- [Physics Consistency](docs/week2_results/physics_consistency.csv)
- [Boundary Condition Evaluation](docs/week2_results/boundary_conditions.csv)
- [Temperature Heatmaps](docs/week2_results/temperature_heatmaps.png)
- [Performance Visualization](docs/week2_results/model_comparison.png)
- [Prediction Export Script](scripts/export_pinn_predictions.py)

The current research benchmark uses a dimensionless
one-dimensional heat equation. Multidimensional turbine
geometry validation remains future work.

## Project Status

Under active development as part of the Data Science and Machine Learning Internship at Infotact Solutions.

The application integrates numerical thermal simulation, physics-informed neural networks, scientific validation and interactive 3D visualization. Further accuracy optimization and scientific verification are in progress.

Inverse parameter estimation has been demonstrated using synthetic temperature measurements. Current development focuses on improving boundary accuracy, extending noise robustness evaluation and integrating inverse modelling into the interactive thermal digital twin platform.

## Team Members

- Saroswat Das
- Abhirup Mondal
- Om Lothe
- Tejesh Maddala
