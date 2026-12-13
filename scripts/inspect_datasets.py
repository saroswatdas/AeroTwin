
from pathlib import Path
import pandas as pd
import numpy as np

root = Path("datasets")

# Inspect all dataset files
for folder in ["unsteady-heat", "agentfem", "deepxde"]:
    print("\n" + "=" * 60)
    print("DATASET:", folder.upper())
    print("=" * 60)

    files = [
        f for f in (root / folder).rglob("*")
        if f.is_file() and ".cache" not in f.parts
    ]

    print("Total files:", len(files))
    print("Total size:", round(
        sum(f.stat().st_size for f in files) / 1024**2, 2
    ), "MB")

    for file in files[:20]:
        print(file.relative_to(root))

# Inspect DeepXDE CSV
df = pd.read_csv(root / "deepxde/heat_eq_data.csv")

print("\nDEEPXDE DATA SUMMARY")
print("Shape:", df.shape)
print("\nFirst five rows:")
print(df.head())

print("\nMissing values:")
print(df.isnull().sum())

print("\nStatistical summary:")
print(df.describe())

# Inspect NumPy arrays
with np.load(root / "deepxde/heat_eq_data.npz") as data:
    print("\nNPZ ARRAYS:")
    for key in data.files:
        print(key, ":", data[key].shape)




