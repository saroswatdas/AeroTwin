from pathlib import Path

import numpy as np
import pandas as pd

DATA = Path(__file__).resolve().parents[1] / "datasets" / "deepxde"


def prepare(df):

    cols = ["x", "time", "temperature"]

    # Validate required columns
    if not set(cols).issubset(df.columns):
        raise ValueError("Expected x, time and temperature")

    # Convert values into numeric format
    data = df[cols].apply(pd.to_numeric, errors="coerce")

    # Check missing and infinite values
    if not np.isfinite(data.to_numpy(dtype=float)).all():
        raise ValueError("Missing or invalid value")

    # Validate spatial and temporal coordinates
    if not (data.x.between(0, 1) & data.time.between(0, 1)).all():
        raise ValueError("Coordinates outside [0, 1]")

    # Remove identical duplicate records
    data = data.drop_duplicates()

    # Detect conflicting temperature measurements
    if data.duplicated(["x", "time"]).any():
        raise ValueError("Conflicting temperatures at the same point")

    # Validate analytical heat equation
    expected = np.exp(-0.4 * np.pi**2 * data.time) * np.sin(np.pi * data.x)

    if not np.allclose(data.temperature, expected, atol=1e-8, rtol=1e-6):
        raise ValueError("Temperature differs from the analytical benchmark")

    # Reproducible time-based dataset splitting
    times = np.random.default_rng(42).permutation(np.sort(data.time.unique()))

    n = len(times)

    if n < 10:
        raise ValueError("Need at least 10 time steps")

    groups = np.split(times, [8 * n // 10, 9 * n // 10])

    return {
        name: data[data.time.isin(group)]
        for name, group in zip(["train", "validation", "test"], groups)
    }


if __name__ == "__main__":

    raw = pd.read_csv(DATA / "heat_eq_data.csv")

    parts = prepare(raw)

    out = DATA / "processed"

    out.mkdir(exist_ok=True)

    for name, part in parts.items():

        part.to_csv(out / f"{name}.csv", index=False)

        print(name, len(part))

    print("Duplicates removed", len(raw) - sum(map(len, parts.values())))
