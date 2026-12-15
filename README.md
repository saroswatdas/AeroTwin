# AeroTwin

### Physics-Informed Thermal Digital Twin for Aerospace Systems

AeroTwin is an aerospace thermal simulation project that aims to develop a Physics-Informed Neural Network (PINN) based digital twin for predicting temperature distributions in turbine blades.

## Objectives

- Model transient heat transfer using governing physical equations.
- Develop physics-informed neural networks for temperature prediction.
- Evaluate model performance using simulation and experimental datasets.
- Visualize thermal distributions through an interactive 3D interface.

## Technology Stack

- Python
- PyTorch
- DeepXDE
- NumPy and Pandas
- Matplotlib
- Jupyter Notebook
- React.js
- Three.js

## Datasets

- AgentFEM — Controlled Transient Heat
- Unsteady Heat
- DeepXDE — Synthetic Heat Equation Dataset
- LS89 Turbine Dataset

Datasets are maintained separately in shared Google Drive storage and excluded from version control.

## Project Structure

```text
AeroTwin/
├── backend/
├── datasets/
├── docs/
├── frontend/
├── models/
├── notebooks/
├── scripts/
├── .gitignore
└── README.md
```

## Development Team

- Saroswat Das
- Abhirup Mondal
- Om Lothe
- Tejesh Maddala

## Development Workflow

Each team member contributes through a dedicated Git branch. Contributions are reviewed and integrated into the main branch through pull requests.

## Project Status

Under active development as part of the Data Science and Machine Learning Internship at Infotact Solutions.

## Environment Setup

### Python Environment

Create and activate a virtual environment:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

Install the required Python dependencies:

```powershell
python -m pip install -r requirements.txt
```

### PyTorch Installation

For NVIDIA GPUs with compatible CUDA drivers:

```powershell
python -m pip install torch --index-url https://download.pytorch.org/whl/cu128
```

For CPU-only systems:

```powershell
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
```

Verify the installation:

```powershell
python -c "import torch; print(torch.__version__); print(torch.cuda.is_available())"
```

### Research Notebooks

The notebooks should be executed in the following order:

| Notebook | Purpose |
|---|---|
| 01_dataset_exploration.ipynb | Dataset exploration and quality assessment |
| 02_mathematical_modeling.ipynb | Heat equation modeling and mathematical verification |
| 03_baseline_neural_network.ipynb | Neural network training, evaluation and checkpoint generation |

### Frontend Setup

```powershell
cd frontend
npm ci
npm run dev
```

The frontend provides an interactive 3D turbine blade visualization and research workspace.

### Model Checkpoints

Trained model weights are generated locally and excluded from version control. Refer to [Model Documentation](models/README.md) for model configuration, evaluation results and reproduction instructions.

### Current Research Status

The initial development phase establishes the mathematical foundation, dataset analysis, supervised neural network baseline and interactive 3D visualization scaffold.

Physics-informed training and numerical solver integration will be introduced in subsequent development phases.