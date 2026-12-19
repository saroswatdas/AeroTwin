"""Export Notebook 04's dimensionless 1D heat predictions for AeroTwin.

From the repository root, run
    python scripts/export_pinn_predictions.py models/pinn_heat_model.pth

Pass the actual checkpoint name if the notebook saved a timestamped copy.
The CSV follows the run report schema. The JSON follows the prediction
matrix schema, with values[time_index][position_index]. Both include the
boundaries and the initial condition. The model is never retrained.
"""

import argparse
import csv
import json
import math
from pathlib import Path
import sys
import tempfile

import numpy as np
import torch

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from backend.pinn import network, predict
from backend.science import metrics


def load_pinn(checkpoint):
    """Load the DeepXDE tanh network from the Week 2 heat benchmark on CPU."""
    saved = torch.load(checkpoint, map_location="cpu", weights_only=True)
    if saved.get("layer_sizes") != [2, 64, 64, 64, 1] or not math.isclose(
        float(saved.get("alpha", -1)), 0.4, rel_tol=1e-7
    ):
        raise ValueError("Expected a Notebook 04 heat checkpoint with alpha=0.4.")

    # DeepXDE numbers only the linear layers. The backend's Sequential
    # includes the intervening tanh activations at indices 1, 3 and 5.
    model = network(layers=3, width=64)
    state = saved["model_state_dict"]
    mapping = {
        f"linears.{i}.{param}": f"{2 * i}.{param}"
        for i in range(4)
        for param in ("weight", "bias")
    }
    if state.keys() != mapping.keys():
        raise ValueError("Unexpected DeepXDE parameter names. Check the checkpoint.")
    model.load_state_dict({mapping[k]: v for k, v in state.items()}, strict=True)
    return model.eval()


@torch.inference_mode()
def predict_temperature(model, x, t):
    """Return dimensionless temperatures for broadcastable positions and times."""
    x, t = np.broadcast_arrays(np.asarray(x, dtype=float), np.asarray(t, dtype=float))
    points = np.column_stack((x.ravel(), t.ravel()))
    if not np.isfinite(points).all() or (points < 0).any() or (points > 1).any():
        raise ValueError("Use finite positions and times in [0, 1].")
    values = model(torch.as_tensor(points, dtype=torch.float32)).numpy()
    return values.reshape(x.shape)


def export_predictions(model, output_dir, *, nx=200, nt=200):
    """Write the same field in CSV and JSON, and return grid error metrics."""
    if min(nx, nt) < 2:
        raise ValueError("Each axis must include at least its two endpoints.")
    x, time, values, reference = predict(model, "benchmark_train", {}, nx=nx, nt=nt)
    if values.shape != (nt, nx) or not np.isfinite(values).all():
        raise ValueError("Invalid prediction matrix. No files written.")

    error = np.abs(values - reference)
    matrix = {
        "component": "prediction",
        "x": x.tolist(),
        "time": time.tolist(),
        "values": values.tolist(),
        "shape": [nt, nx],
        "units": "dimensionless",
    }
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)
    # Complete both writes before replacing any existing exports.
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        csv_file = Path(tmp) / "pinn_predictions.csv"
        json_file = Path(tmp) / "pinn_predictions.json"
        with csv_file.open("w", encoding="utf-8", newline="") as stream:
            writer = csv.writer(stream, lineterminator="\n")
            writer.writerow(["time", "position", "prediction", "reference", "absolute_error"])
            for j, t in enumerate(time):
                for i, position in enumerate(x):
                    writer.writerow([t, position, float(values[j, i]), reference[j, i], error[j, i]])
        with json_file.open("w", encoding="utf-8") as stream:
            json.dump(matrix, stream, allow_nan=False, separators=(",", ":"))
            stream.write("\n")
        for path in (csv_file, json_file):
            path.replace(out / path.name)
    return metrics(values, reference)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoint", type=Path, help="Path to the Notebook 04 .pth file")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "docs" / "week2_results")
    args = parser.parse_args()
    if not args.checkpoint.is_file():
        parser.error(f"Checkpoint not found: {args.checkpoint}")
    scores = export_predictions(load_pinn(args.checkpoint), args.output_dir)
    print(f"Exported {scores['samples']:,} dimensionless predictions to {args.output_dir}")
    print(f"Grid MAE {scores['mae']:.8f} | RMSE {scores['rmse']:.8f} | "
          f"Maximum absolute error {scores['max_abs']:.8f}")


if __name__ == "__main__":
    main()
