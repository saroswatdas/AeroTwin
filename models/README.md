# AeroTwin — Model Repository

This directory contains trained model checkpoints and documentation for the AeroTwin thermal digital twin framework.

## Baseline Neural Network

The baseline model is a supervised PyTorch neural network developed to approximate transient heat conduction and establish a performance benchmark for future Physics-Informed Neural Networks (PINNs).

### Model Configuration

| Parameter | Description |
|---|---|
| Framework | PyTorch |
| Input | Spatial coordinates (x, y, z) and time (t) |
| Output | Predicted temperature |
| Training epochs | 500 |
| Loss function | Mean Squared Error |
| Hardware | NVIDIA GeForce RTX 3050 6GB |
| CUDA version | 12.8 |
| Training time | 220.85 seconds |
| Checkpoint size | 46.80 KB |

### Evaluation Results

| Metric | Value |
|---|---:|
| Mean Absolute Error | 0.00108783 |
| Mean Squared Error | 0.00000168 |
| Root Mean Squared Error | 0.00129537 |
| R² Score | 0.99995613 |
| Relative L2 Error | 0.00517139 |
| Final Training Loss | 0.00000223 |
| Final Validation Loss | 0.00000160 |

### Checkpoint Verification

The trained model was successfully saved and reloaded. Predictions from the original and restored models were identical for the verification samples, with a maximum prediction difference of 0.0.

### Model Reproduction

Execute the following notebook to train, evaluate and generate the model checkpoint:

`notebooks/03_baseline_neural_network.ipynb`

Generated checkpoint:

`models/baseline_heat_model.pth`

Model checkpoint files are excluded from Git version control and can be regenerated through the training notebook.

### Current Limitations

- Training is based on a one-dimensional analytical heat conduction dataset.
- The y and z coordinates are currently placeholders.
- Initial and boundary conditions are not explicitly enforced during training.
- The model has not yet been validated against real turbine blade thermal data.

## Physics-Informed Neural Network (PINN)

The Physics-Informed Neural Network extends the baseline
model by incorporating the governing heat equation,
initial conditions and boundary conditions into the
training objective.

### Model Configuration

| Parameter | Description |
|---|---|
| Framework | PyTorch and DeepXDE |
| Input | Spatial position (x) and time (t) |
| Output | Dimensionless temperature |
| Hidden layers | 3 |
| Neurons per hidden layer | 64 |
| Activation function | Tanh |
| Total parameters | 8,577 |
| Optimizer | Adam |
| Initial learning rate | 0.001 |
| Learning rate scheduler | StepLR |
| Training iterations | 2,000 |
| Interior collocation points | 10,000 |
| Initial condition points | 1,000 |
| Boundary condition points | 2,000 |
| Hardware | NVIDIA GeForce RTX 3050 6GB |
| Random seed | 42 |

### Governing Equation

The model approximates the one-dimensional transient
heat equation.

$$
\frac{\partial T}{\partial t}
=
\alpha \frac{\partial^2 T}{\partial x^2}
$$

The thermal diffusivity is set to α = 0.4.

The computational domain is defined over spatial
position and time within [0, 1].

### Physics-Informed Loss Function

The training objective combines three weighted
loss components.

$$
L_{total} = L_{PDE} + 10L_{IC} + 10L_{BC}
$$

- **PDE Loss** measures violations of the heat equation.
- **Initial Condition Loss** enforces the initial temperature distribution.
- **Boundary Condition Loss** enforces zero temperature at both spatial boundaries.

Spatial and temporal derivatives are computed using
PyTorch automatic differentiation.

### Evaluation Results

| Metric | Value |
|---|---:|
| Mean Absolute Error | 0.00239059 |
| Mean Squared Error | 0.00000819 |
| Root Mean Squared Error | 0.00286193 |
| R² Score | 0.99978995 |
| Relative L2 Error | 1.1234% |
| Maximum Absolute Error | 0.01294627 |
| Final Training Loss | 0.00163270 |

### Physics Consistency

| Metric | Baseline ANN | PINN |
|---|---:|---:|
| Mean Absolute Residual | 0.06826658 | 0.02252169 |
| Mean Squared Residual | 0.03206058 | 0.00133992 |
| Maximum Absolute Residual | 3.82167792 | 0.50229889 |
| Residual RMSE | 0.17905469 | 0.03660499 |

The PINN achieved a 95.82% reduction in mean squared
physics residual compared with the supervised baseline.

### Model Reproduction

Execute the following research notebook to train,
evaluate and save the model.

`notebooks/04_physics_informed_neural_network.ipynb`

The generated model checkpoint is stored locally.

`models/pinn_heat_model.pth`

Subsequent training runs may generate timestamped
checkpoint filenames to preserve previous models.

### Prediction Export

Run the following command from the repository root.

```bash
python scripts/export_pinn_predictions.py models/pinn_heat_model.pth
```

Replace the checkpoint filename with the appropriate
timestamped filename when required.

The export generates 40,000 predictions across a
200 × 200 spatial-temporal grid.

- [CSV Predictions](../docs/week2_results/pinn_predictions.csv)
- [JSON Predictions](../docs/week2_results/pinn_predictions.json)

### Current Limitations

- One-dimensional heat conduction formulation.
- Constant thermal diffusivity.
- Validation using an analytical reference solution.
- Experimental turbine data validation remains pending.

### Future Development

- Multidimensional heat transfer modelling.
- Experimental sensor data integration.
- Adaptive collocation point sampling.
- Turbine blade geometry validation.
- Interactive thermal visualization integration.

## Inverse Physics-Informed Neural Network

The inverse PINN estimates unknown thermal conductivity
using sparse synthetic temperature observations and
governing physical equations.

### Model Architecture

| Parameter | Description |
|---|---|
| Framework | PyTorch |
| Input | Normalized spatial position and time |
| Output | Temperature in Kelvin |
| Hidden layers | 3 |
| Neurons per layer | 64 |
| Activation function | Tanh |
| Trainable parameters | 8,578 |
| Optimizer | Adam |
| Learning rate scheduler | MultiStepLR |
| Network learning rate | 0.001 |
| Conductivity learning rate | 0.003 |
| Training epochs | 5,000 |
| Warm-up epochs | 1,000 |
| Hardware | NVIDIA GeForce RTX 3050 6GB |

### Governing Equation

The model incorporates transient heat conduction with
distributed convective heat transfer.

$$
\rho c_p A \frac{\partial T}{\partial t}
=
kA \frac{\partial^2 T}{\partial x^2}
-
hP(T-T_{\infty})
$$

Thermal conductivity is represented through a trainable
logarithmic parameter to maintain positivity.

$$
k = e^{\theta}
$$

### Composite Loss Function

The training objective combines four loss components.

$$
L_{total} =
L_{PDE} + 5L_{IC} + 5L_{BC} + 10L_{data}
$$

- Physics loss penalizes governing equation violations.
- Initial condition loss constrains initial temperatures.
- Boundary loss enforces prescribed endpoint temperatures.
- Data loss measures agreement with sensor observations.

### Evaluation Results

| Metric | Result |
|---|---:|
| Estimated conductivity | 19.024546 W/(m·K) |
| Relative conductivity error | 4.8773% |
| Clean validation MAE | 3.4779 K |
| Clean validation RMSE | 4.3915 K |
| Full-field MAE | 2.2093 K |
| Full-field RMSE | 3.6125 K |
| Full-field relative L2 error | 0.5753% |

### Model Reproduction

Execute the research notebook with dependencies from
`requirements-research.txt`.

[Inverse PINN Notebook](../notebooks/06_inverse_pinn.ipynb)

Generated checkpoints follow the naming convention
`models/inverse_pinn_model_YYYYMMDD_HHMMSS.pth`.

Checkpoints remain local and are excluded from Git
version control.

### Automated Verification

Run the following command from the repository root.

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_inverse_pinn.py -v
```

To enable checkpoint verification, configure the local
checkpoint path before running the tests.

```powershell
$env:AEROTWIN_INVERSE_CHECKPOINT = "models/inverse_pinn_model_YYYYMMDD_HHMMSS.pth"
```

Replace the example filename with the checkpoint
corresponding to the exported research results.

### Current Limitations

- Synthetic sensor measurements.
- One-dimensional thermal formulation.
- Constant material properties.
- Localized initial boundary errors.
- Single-seed noise sensitivity experiments.
- Experimental validation remains pending.

### Research Results

- [Conductivity Estimation](../docs/week3_results/conductivity_estimation.csv)
- [Model Evaluation](../docs/week3_results/model_evaluation.csv)
- [Training History](../docs/week3_results/training_history.csv)
- [Sensor Evaluation](../docs/week3_results/sensor_evaluation.csv)
- [Noise Robustness](../docs/week3_results/noise_robustness.csv)