"""Inspect optional local datasets without assuming their availability or schema."""
from pathlib import Path
import numpy as np
import pandas as pd


def inspect(root=Path("datasets")):
    for folder in ("unsteady-heat", "agentfem", "deepxde", "ls89"):
        path = root / folder
        files = [p for p in path.rglob("*") if p.is_file() and ".cache" not in p.parts] if path.exists() else []
        print(f"{folder}: {len(files)} files; {sum(p.stat().st_size for p in files) / 1024**2:.2f} MB")
        for file in files[:20]:
            print(" ", file.relative_to(root))
    csv = root / "deepxde/heat_eq_data.csv"
    if csv.exists():
        frame = pd.read_csv(csv)
        print("Benchmark CSV:", frame.shape, "missing:", frame.isna().sum().to_dict())
    npz = root / "deepxde/heat_eq_data.npz"
    if npz.exists():
        with np.load(npz, allow_pickle=False) as data:
            print("Benchmark NPZ:", {key: data[key].shape for key in data.files})


if __name__ == "__main__":
    inspect()
