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

### Future Development

- Physics-informed loss functions
- PDE residual minimization
- Collocation point sampling
- Multidimensional thermal prediction
- Inverse thermal parameter estimation
- Integration with the 3D visualization interface