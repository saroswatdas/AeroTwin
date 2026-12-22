"""Collocation point generation for AeroTwin PINN."""

import numpy as np


def generate_points(
    n_interior=10000,
    n_initial=1000,
    n_boundary=2000,
    seed=42
):

    if n_interior < 1 or n_initial < 1 or n_boundary < 2:
        raise ValueError("Invalid sampling configuration.")

    rng = np.random.default_rng(seed)

    # Interior collocation points
    x = rng.random(n_interior)
    t = rng.random(n_interior)

    interior = np.column_stack((x, t))

    # Initial condition points
    x0 = rng.random(n_initial)

    initial = np.column_stack((
        x0,
        np.zeros(n_initial)
    ))

    initial_targets = np.sin(np.pi * x0[:, None])

    # Boundary condition points
    left = n_boundary // 2

    xb = np.concatenate((
        np.zeros(left),
        np.ones(n_boundary - left)
    ))

    boundary = np.column_stack((
        xb,
        rng.random(n_boundary)
    ))

    return {
        "collocation_points": interior.astype(np.float32),
        "initial_points": initial.astype(np.float32),
        "initial_targets": initial_targets.astype(np.float32),
        "boundary_points": boundary.astype(np.float32),
        "boundary_targets": np.zeros(
            (n_boundary, 1),
            dtype=np.float32
        )
    }


if __name__ == "__main__":

    samples = generate_points()

    for name, array in samples.items():
        print(name, array.shape)