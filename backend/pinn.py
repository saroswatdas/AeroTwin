"""One PyTorch PINN engine shared by benchmark and scaled blade workflows."""
import time
import numpy as np
import torch
from torch import nn
from .science import exact, blade_solve


def network(layers, width):
    parts = [nn.Linear(2, width), nn.Tanh()]
    for _ in range(layers - 1):
        parts.extend((nn.Linear(width, width), nn.Tanh()))
    return nn.Sequential(*(parts + [nn.Linear(width, 1)]))


def residual(model, points, kind, config):
    points = points.detach().requires_grad_(True)
    u = model(points)
    grad = torch.autograd.grad(u, points, torch.ones_like(u), create_graph=True)[0]
    second = torch.autograd.grad(grad[:, :1], points, torch.ones_like(grad[:, :1]), create_graph=True)[0][:, :1]
    if kind == "benchmark_train":
        return grad[:, 1:2] - 0.4 * second
    c = config["blade"]
    d = c["duration"] * c["conductivity"] / (c["density"] * c["specific_heat"] * c["length"]**2)
    q = c["duration"] * c["h"] * c["perimeter"] / (c["density"] * c["specific_heat"] * c["area"])
    return grad[:, 1:2] - d * second + q * (u - c["ambient"] / 1000)


def predict(model, kind, config, nx=65, nt=41):
    x, t = np.linspace(0, 1, nx), np.linspace(0, 1, nt)
    xx, tt = np.meshgrid(x, t)
    points = torch.tensor(np.column_stack((xx.ravel(), tt.ravel())), dtype=torch.float32)
    model.eval()
    with torch.no_grad():
        values = model(points).numpy().reshape(nt, nx)
    if kind == "benchmark_train":
        return x, t, values, exact(xx, tt)
    c = config["blade"]
    span, times, raw = blade_solve(c, nx, nt)
    return span, times, values * 1000, raw


def train(config, kind, progress, canceled, supervised=None):
    p = config["pinn"]
    torch.manual_seed(p["seed"])
    np.random.seed(p["seed"])
    model = network(p["layers"], p["width"])
    opt = torch.optim.Adam(model.parameters(), lr=p["learning_rate"])
    c = config["blade"]
    root = 0 if kind == "benchmark_train" else c["root"] / 1000
    tip = 0 if kind == "benchmark_train" else c["hot_tip"] / 1000
    start, history = time.monotonic(), []
    rng = np.random.default_rng(p["seed"])
    for epoch in range(1, p["epochs"] + 1):
        if canceled():
            return None, history
        points = torch.rand(p["collocation"], 2)
        xs = torch.rand(64, 1)
        zero, one = torch.zeros_like(xs), torch.ones_like(xs)
        initial = torch.sin(torch.pi * xs) if kind == "benchmark_train" else torch.full_like(xs, c["initial"] / 1000)
        li = (model(torch.cat((xs, zero), 1)) - initial).square().mean()
        lb = ((model(torch.cat((zero, xs), 1)) - root).square().mean() + (model(torch.cat((one, xs), 1)) - tip).square().mean()) / 2
        lp = residual(model, points, kind, config).square().mean()
        ld = torch.zeros((), dtype=torch.float32)
        if supervised is not None and p["data_weight"]:
            data_points, data_values = supervised
            sampled = rng.integers(0, len(data_points), size=min(64, len(data_points)))
            ld = (model(data_points[sampled]) - data_values[sampled]).square().mean()
        loss = p["physics_weight"] * lp + p["initial_weight"] * li + p["boundary_weight"] * lb + p["data_weight"] * ld
        opt.zero_grad(); loss.backward(); opt.step()
        if epoch == 1 or epoch % max(1, p["epochs"] // 25) == 0 or epoch == p["epochs"]:
            item = {"epoch": epoch, "total": float(loss.detach()), "physics": float(lp.detach()),
                    "initial": float(li.detach()), "boundary": float(lb.detach()), "supervised": float(ld.detach()),
                    "elapsed_seconds": round(time.monotonic() - start, 3)}
            history.append(item); progress(item)
    return model, history
