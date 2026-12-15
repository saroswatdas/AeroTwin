"""Analytic dimensionless benchmark and dimensional 1D blade model."""
import numpy as np


def exact(x, t, alpha=0.4):
    return np.exp(-alpha * np.pi**2 * np.asarray(t)) * np.sin(np.pi * np.asarray(x))


def metrics(pred, ref):
    pred, ref = np.asarray(pred), np.asarray(ref)
    err = pred - ref
    norm = np.linalg.norm(ref)
    return {"mae": float(np.mean(np.abs(err))), "rmse": float(np.sqrt(np.mean(err**2))),
            "max_abs": float(np.max(np.abs(err))), "relative_l2": float(np.linalg.norm(err) / norm) if norm else None,
            "samples": int(err.size)}


def blade_solve(c, ns=65, nt=81):
    """Backward Euler constant-section conduction and distributed convection; [time,span]."""
    L, A, P = c["length"], c["area"], c["perimeter"]
    rho, cp, k, h = c["density"], c["specific_heat"], c["conductivity"], c["h"]
    s, t = np.linspace(0, L, ns), np.linspace(0, c["duration"], nt)
    ds, dt = s[1] - s[0], t[1] - t[0]
    d, q = k * dt / (rho * cp * ds**2), h * P * dt / (rho * cp * A)
    matrix = np.diag(np.full(ns - 2, 1 + 2 * d + q))
    matrix += np.diag(np.full(ns - 3, -d), 1) + np.diag(np.full(ns - 3, -d), -1)
    u = np.empty((nt, ns))
    u[0] = c["initial"]
    u[:, 0], u[:, -1] = c["root"], c["hot_tip"]
    for j in range(1, nt):
        rhs = u[j - 1, 1:-1] + q * c["ambient"]
        rhs[0] += d * c["root"]
        rhs[-1] += d * c["hot_tip"]
        u[j, 1:-1] = np.linalg.solve(matrix, rhs)
    return s, t, u
