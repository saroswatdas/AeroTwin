# Executed local results

This note records actual CPU smoke runs, not target accuracy.

| Run ID | Method | Configuration | MAE | RMSE | Max abs | Relative L2 | Samples |
|---|---|---|---:|---:|---:|---:|---:|
| `49ec07c7-7602-43dc-be29-a320d39d7e24` | benchmark PINN | 10 epochs, 2×24 tanh, 16 collocation, seed 42 | 0.14894 | 0.17716 | 0.61076 | 0.68437 | 2665 |
| `60569cfd-a3e3-46f7-a20f-a61496010749` | benchmark PINN | 50 epochs, 2×24 tanh, 64 collocation, seed 42 | 0.10150 | 0.14222 | 0.59885 | 0.54940 | 2665 |
| `b1c1fda0-c61e-40c7-a4aa-0ecc20aaca75` | benchmark PINN | evaluation script, 3 epochs, seed 42 | 0.22980 | 0.24976 | 0.62029 | 0.96482 | 2665 |

Reference: analytic dimensionless heat equation, evaluated on a separate regular 65 × 41 grid. These errors are high: **the short presets do not demonstrate accurate convergence**. Blade numerical run `0f528c8c-77f9-49fb-a375-927aeb4321c5` completed via browser/API/worker: 81 × 65 stored values, min 550 K and max 1100 K. It has no PINN accuracy metric. Reproduce a new run with `python scripts/evaluate.py --epochs 50` and cite its new run ID rather than substituting these measurements.
