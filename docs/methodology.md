# Methodology

## Benchmark

`u_t = αu_xx`, α=0.4, x and t in [0,1], homogeneous endpoints, sine initial condition. Exact reference: `exp(-απ²t)sin(πx)`. The generator writes a CSV and NPZ for the same experiment; `usol[x,t]`. Both u and coordinates are normalized and dimensionless.

The PyTorch network has two inputs, scalar output, tanh hidden layers, configurable width/depth and Adam. Autograd computes `u_t` and `u_xx`. The weighted objective combines PDE, initial and boundary MSE. A selected built-in benchmark dataset can add optional supervised MSE. Its CSV SHA-256 is stored with the run, and training rejects a changed file. Random training samples are independent of the regular 65 × 41 evaluation grid. Predictions are always network output; the exact field is only a reference. MAE, RMSE, maximum absolute error and relative L2 are computed at matching grid points; relative L2 is undefined for zero-norm reference.

## Blade

The built-in dimensional example assumes L=0.12 m, A=0.0002 m², P=0.06 m, ρ=8190 kg/m³, k=20 W/(m·K), cₚ=435 J/(kg·K), h=180 W/(m²·K), root=550 K, tip=1100 K, ambient/initial interior=600 K, duration=120 s. These are illustrative inputs, not verified alloy data.

Backward Euler solves `ρcₚA T_t = kA T_ss − hP(T−T∞)` with 65 span nodes and 81 stored times. The root/tip are enforced every step. The blade PINN uses normalized span/time, output T/1000 and a residual with correct L, duration and 1000 K scaling. Its reference is the numerical solver at matching points; no experimental validation is implied. A checkpoint is usable only for matching blade inputs.

The viewer interpolates each stored span row onto its procedural mesh vertices. Its geometry is a display representation, not a computational mesh. A stable whole-run scalar range is used across frames. No stress, flow, sensor or 3D heat solution is generated.

## Limitations

Constant material properties, constant cross-section, distributed convection, idealized fixed endpoints, no radiation or internal heat generation, no quantified discretization uncertainty for a particular project, and no external-data mapping without schema inspection. The short CPU preset only verifies an executable workflow; report its actual errors without claiming convergence.
