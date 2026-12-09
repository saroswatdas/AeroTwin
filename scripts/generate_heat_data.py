
import numpy as np
import pandas as pd
from pathlib import Path

# Create output folder
output = Path("datasets/deepxde")
output.mkdir(parents=True, exist_ok=True)

# Physical parameters
alpha = 0.4
L = 1
n = 1

# Spatial and temporal coordinates
x = np.linspace(0, L, 256)
t = np.linspace(0, 1, 201)

X, T = np.meshgrid(x, t)

# Analytical heat equation solution
U = np.exp(
    -(n**2 * np.pi**2 * alpha * T) / L**2
) * np.sin(n * np.pi * X / L)

# Save NPZ dataset
np.savez(
    output / "heat_eq_data.npz",
    x=x.reshape(-1, 1),
    t=t.reshape(-1, 1),
    usol=U.T
)

# Save CSV dataset
df = pd.DataFrame({
    "x": X.flatten(),
    "time": T.flatten(),
    "temperature": U.flatten()
})

df.to_csv(output / "heat_eq_data.csv", index=False)

print("Dataset generated successfully!")
print("Total records:", len(df))
print(df.head())
