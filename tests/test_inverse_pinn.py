import os
import pytest
import torch
import torch.nn as nn
"""Automated validation of inverse PINN research results."""

from pathlib import Path

import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "docs" / "week3_results"


# Test 1 — Verify sensor dataset and separation
def test_sensor_split():

    with np.load(RESULTS / "sensor_measurements.npz") as s:

        assert s["clean"].shape == (101, 8)

        np.testing.assert_array_equal(
            np.flatnonzero(s["validation_mask"]),
            [1, 6]
        )

        np.testing.assert_array_equal(
            s["training_mask"],
            ~s["validation_mask"]
        )

        np.testing.assert_allclose(
            s["clean"] + s["noise"],
            s["noisy"]
        )


# Test 2 — Verify sensor reference measurements
def test_sensor_reference():

    with np.load(
        RESULTS / "sensor_measurements.npz"
    ) as s, np.load(
        RESULTS / "temperature_fields.npz"
    ) as f:

        x = np.searchsorted(f["x"], s["positions"])
        t = np.searchsorted(f["time"], s["time"])

        np.testing.assert_allclose(
            f["x"][x], s["positions"]
        )

        np.testing.assert_allclose(
            f["time"][t], s["time"]
        )

        np.testing.assert_allclose(
            f["reference"][np.ix_(t, x)],
            s["clean"]
        )


# Test 3 — Verify full-field reconstruction metrics
def test_field_metrics():

    row = pd.read_csv(
        RESULTS / "field_metrics.csv"
    ).iloc[0]

    with np.load(RESULTS / "temperature_fields.npz") as f:

        ref = f["reference"]
        pred = f["prediction"]

        assert ref.shape == pred.shape == (201, 121)

        err = np.abs(pred - ref)

        assert np.isfinite(err).all()

        np.testing.assert_allclose(
            err, f["absolute_error"]
        )

        np.testing.assert_allclose(
            err.mean(), row["MAE (K)"]
        )

        np.testing.assert_allclose(
            np.sqrt((err ** 2).mean()),
            row["RMSE (K)"]
        )

        l2 = 100 * np.linalg.norm(err) / np.linalg.norm(ref)

        np.testing.assert_allclose(
            l2, row["Relative L2 Error (%)"]
        )


# Test 4 — Verify thermal conductivity estimation
def test_conductivity():

    row = pd.read_csv(
        RESULTS / "conductivity_estimation.csv"
    ).iloc[0]

    history = pd.read_csv(
        RESULTS / "training_history.csv"
    )

    k = row["Estimated Conductivity"]
    actual = row["Actual Conductivity"]

    assert (history["conductivity"] > 0).all()

    assert history["epoch"].iloc[-1] == row["Training Epochs"]

    np.testing.assert_allclose(
        history["conductivity"].iloc[-1],
        k
    )

    np.testing.assert_allclose(
        100 * abs(k - actual) / actual,
        row["Relative Error (%)"]
    )


# Test 5 — Verify noise robustness experiments
def test_noise_results():

    data = pd.read_csv(
        RESULTS / "noise_robustness.csv"
    ).sort_values("Noise Level (K)")

    np.testing.assert_allclose(
        data["Noise Level (K)"],
        [0, 0.5, 1, 2, 5]
    )

    expected = (
        100 * abs(data["Estimated k"] - data["Actual k"])
        / data["Actual k"]
    )

    np.testing.assert_allclose(
        expected,
        data["Conductivity Error (%)"]
    )

    # Load local inverse PINN checkpoint
@pytest.fixture(scope="module")
def inverse_checkpoint():

    checkpoint_path = os.environ.get(
        "AEROTWIN_INVERSE_CHECKPOINT"
    )

    if not checkpoint_path:
        pytest.skip("Local inverse PINN checkpoint not configured")

    path = Path(checkpoint_path)

    assert path.is_file(), "Checkpoint file missing"

    return torch.load(
        path,
        map_location="cpu",
        weights_only=True
    )


# Test 6 — Verify checkpoint configuration
def test_checkpoint_configuration(inverse_checkpoint):

    checkpoint = inverse_checkpoint

    assert "model_state_dict" in checkpoint
    assert "blade_config" in checkpoint

    assert checkpoint["hidden_layers"] == 3
    assert checkpoint["neurons_per_layer"] == 64
    assert checkpoint["activation"] == "Tanh"

    assert checkpoint["epochs"] == 5000
    assert checkpoint["warmup_epochs"] == 1000
    assert checkpoint["initial_k"] == 10.0
    assert checkpoint["noise_std"] == 1.0


# Test 7 — Verify restored thermal conductivity
def test_checkpoint_conductivity(inverse_checkpoint):

    checkpoint = inverse_checkpoint

    state = checkpoint["model_state_dict"]

    restored_k = torch.exp(state["log_k"]).item()

    results = pd.read_csv(
        RESULTS / "conductivity_estimation.csv"
    )

    expected_k = results["Estimated Conductivity"].iloc[0]

    assert restored_k > 0

    assert restored_k == pytest.approx(
        expected_k,
        rel=1e-6
    )

    assert restored_k == pytest.approx(
        checkpoint["estimated_k"],
        rel=1e-6
    )


# Test 8 — Verify full-field prediction consistency
def test_checkpoint_predictions(inverse_checkpoint):

    checkpoint = inverse_checkpoint

    config = checkpoint["blade_config"]

    # Reconstruct neural network
    network = nn.Sequential(
        nn.Linear(2, 64),
        nn.Tanh(),
        nn.Linear(64, 64),
        nn.Tanh(),
        nn.Linear(64, 64),
        nn.Tanh(),
        nn.Linear(64, 1)
    )

    # Extract saved network parameters
    weights = {
        key.removeprefix("network."): value
        for key, value in checkpoint[
            "model_state_dict"
        ].items()
        if key.startswith("network.")
    }

    network.load_state_dict(weights, strict=True)
    network.eval()

    # Load exported temperature field
    with np.load(RESULTS / "temperature_fields.npz") as data:

        x = data["x"]
        t = data["time"]
        expected = data["prediction"]

    # Reconstruct normalized coordinates
    X, T = np.meshgrid(x, t)

    coordinates = np.column_stack([
        X.ravel() / config["length"],
        T.ravel() / config["duration"]
    ])

    inputs = torch.tensor(
        coordinates,
        dtype=torch.float32
    )

    # Restore temperature scaling
    initial = config["initial"]
    scale = config["hot_tip"] - initial

    # Generate predictions
    with torch.no_grad():

        predictions = (
            initial +
            scale * network(2.0 * inputs - 1.0)
        )

    restored = predictions.numpy().reshape(
        expected.shape
    )

    assert restored.shape == (201, 121)
    assert np.isfinite(restored).all()

    # Allow minor CPU/GPU numerical differences
    np.testing.assert_allclose(
        restored,
        expected,
        rtol=0,
        atol=0.01
    )