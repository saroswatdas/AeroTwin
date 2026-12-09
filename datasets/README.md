# AeroTwin — Datasets

This directory contains the datasets used for thermal simulation, physics-informed neural network training and model validation.

## 1. AgentFEM — Controlled Transient Heat

- Type: Numerical simulation dataset
- Format: HDF5
- Purpose: Transient heat transfer analysis and model training
- Source: https://huggingface.co/datasets/HaomingLuo/AgentFEM-Controlled-Transient-Heat

## 2. Unsteady Heat

- Type: Numerical heat transfer dataset
- Contents: Geometry, parameters and simulation snapshots
- Purpose: Learning time-dependent temperature distributions
- Source: https://github.com/SISSAmathLab/unsteady-heat

## 3. DeepXDE — Synthetic Heat Equation Dataset

- Type: Analytically generated dataset
- Format: CSV and NPZ
- Records: 51,456
- Purpose: Heat equation modelling and baseline model validation
- Generation script: `scripts/generate_heat_data.py`

## 4. LS89 Turbine Dataset

- Type: CFD and experimental data
- Format: CSV
- Purpose: Aerospace thermal analysis and turbine blade model validation
- Original source: To be documented and verified.

## Dataset Access

All datasets are maintained in the team's shared Google Drive folder.

Google Drive: (https://drive.google.com/drive/folders/141a5d2ouwREmTmRFXTorF5dnnlcM_ueL?usp=sharing)

Download and extract the relevant datasets into the local `datasets/` directory before running the training or analysis scripts.

## Version Control

Raw datasets are excluded from GitHub through `.gitignore` to maintain a lightweight repository and avoid unnecessary duplication.

Dataset generation scripts, documentation and analysis code are maintained through Git version control.