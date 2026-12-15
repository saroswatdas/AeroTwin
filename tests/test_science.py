import numpy as np
import torch
from backend.science import blade_solve, exact, metrics
from backend.schemas import Blade, Config
from backend.pinn import network, residual, train, predict
from scripts.generate_heat_data import generate


def test_analytic_orientation_and_values():
    x, t, u, frame = generate()
    assert u.shape == (256, 201)
    assert len(frame) == 51456
    assert list(frame.columns) == ["x", "time", "temperature"]
    assert np.allclose(u[:, 0], np.sin(np.pi * x))
    assert np.allclose(u[:, -1], exact(x, 1))
    assert np.isclose(frame.iloc[256].temperature, u[0, 1])


def test_pde_derivatives_and_real_training():
    model = network(1, 8)
    points = torch.rand(8, 2)
    assert residual(model, points, "benchmark_train", Config().model_dump()).shape == (8, 1)
    c = Config(pinn={"epochs": 3, "collocation": 8}).model_dump()
    trained, history = train(c, "benchmark_train", lambda _: None, lambda: False)
    assert len(history) >= 2
    assert history[-1]["epoch"] == 3
    x, t, pred, ref = predict(trained, "benchmark_train", c)
    assert pred.shape == ref.shape == (41, 65)
    assert not np.allclose(pred, ref)


def test_metrics_zero_guard():
    values = metrics(np.ones(4), np.zeros(4))
    assert values["relative_l2"] is None
    assert values["mae"] == values["rmse"] == 1


def test_blade_boundaries_equilibrium_and_inputs():
    c = Blade(root=600, hot_tip=600, initial=600, ambient=600).model_dump()
    s, t, u = blade_solve(c, 17, 20)
    assert np.allclose(u, 600)
    c["hot_tip"] = 1100
    _, _, warm = blade_solve(c, 17, 20)
    assert np.all(warm[:, 0] == 600)
    assert np.all(warm[:, -1] == 1100)
    assert warm[-1, -2] > warm[0, -2]
    c["conductivity"] *= 2
    assert blade_solve(c, 17, 20)[2][-1, -2] != warm[-1, -2]


def test_blade_refinement():
    c = Blade(duration=10000).model_dump()
    coarse = blade_solve(c, 17, 40)[2][-1, 8]
    finer = blade_solve(c, 33, 40)[2][-1, 16]
    reference = blade_solve(c, 129, 40)[2][-1, 64]
    assert abs(finer-reference) < abs(coarse-reference)


def test_blade_pinn_checkpoint_reload(tmp_path):
    c = Config(pinn={"epochs": 2, "collocation": 8}).model_dump()
    model, history = train(c, "blade_train", lambda _: None, lambda: False)
    assert history[-1]["epoch"] == 2
    path = tmp_path / "weights.pt"
    torch.save(model.state_dict(), path)
    loaded = network(c["pinn"]["layers"], c["pinn"]["width"])
    loaded.load_state_dict(torch.load(path, weights_only=True))
    _, _, pred, ref = predict(loaded, "blade_train", c)
    assert pred.shape == ref.shape == (41, 65)
    assert np.isfinite(pred).all()
    assert not np.allclose(pred, ref)
