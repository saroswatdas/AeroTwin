"""Analytic dimensionless heat benchmark; usol indexed [x, t]."""
from pathlib import Path
import numpy as np
import pandas as pd

ALPHA = 0.4


def exact(x, t, alpha=ALPHA):
    return np.exp(-alpha * np.pi**2 * np.asarray(t)) * np.sin(np.pi * np.asarray(x))


def generate(nx=256, nt=201, alpha=ALPHA):
    x, t = np.linspace(0, 1, nx), np.linspace(0, 1, nt)
    xx, tt = np.meshgrid(x, t, indexing="ij")
    u = exact(xx, tt, alpha)
    frame = pd.DataFrame({"x": xx.T.ravel(), "time": tt.T.ravel(), "temperature": u.T.ravel()})
    return x, t, u, frame


def save(output=Path("datasets/deepxde")):
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    csv_path, npz_path = output / "heat_eq_data.csv", output / "heat_eq_data.npz"
    if csv_path.exists() and npz_path.exists():
        existing = pd.read_csv(csv_path)
        with np.load(npz_path, allow_pickle=False) as archive:
            valid = (len(existing) == 51456 and list(existing.columns) == ["x", "time", "temperature"] and
                     archive["usol"].shape == (256, 201))
        if not valid:
            raise ValueError("Existing benchmark files are incompatible; no files were overwritten")
        return existing
    if csv_path.exists() or npz_path.exists():
        raise ValueError("Only one benchmark format exists; no files were overwritten")
    x, t, u, frame = generate()
    np.savez(npz_path, x=x[:, None], t=t[:, None], usol=u)
    frame.to_csv(csv_path, index=False)
    return frame


if __name__ == "__main__":
    print(f"Generated {len(save())} dimensionless samples")
