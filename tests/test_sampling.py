"""Automated validation tests for spatial sampling."""

import numpy as np
import pytest

from scripts.generate_collocation_points import generate_points


# Test 1 — Verify sample dimensions
def test_sampling_shapes():

    data = generate_points()

    assert data["collocation_points"].shape == (10000, 2)
    assert data["initial_points"].shape == (1000, 2)
    assert data["initial_targets"].shape == (1000, 1)
    assert data["boundary_points"].shape == (2000, 2)
    assert data["boundary_targets"].shape == (2000, 1)


# Test 2 — Verify computational domain
def test_domain_limits():

    data = generate_points()

    for key in [
        "collocation_points",
        "initial_points",
        "boundary_points"
    ]:

        points = data[key]

        assert np.all(points >= 0)
        assert np.all(points <= 1)
        assert np.all(np.isfinite(points))


# Test 3 — Verify initial conditions
def test_initial_conditions():

    data = generate_points()

    points = data["initial_points"]
    targets = data["initial_targets"]

    assert np.all(points[:, 1] == 0)

    expected = np.sin(np.pi * points[:, 0:1])

    assert np.allclose(targets, expected, atol=1e-6)


# Test 4 — Verify boundary conditions
def test_boundary_conditions():

    data = generate_points()

    points = data["boundary_points"]
    targets = data["boundary_targets"]

    x = points[:, 0]

    assert np.all((x == 0) | (x == 1))
    assert np.sum(x == 0) == 1000
    assert np.sum(x == 1) == 1000
    assert np.all(targets == 0)


# Test 5 — Verify reproducibility
def test_reproducibility():

    data1 = generate_points(seed=42)
    data2 = generate_points(seed=42)

    for key in data1:

        assert np.array_equal(data1[key], data2[key])


# Test 6 — Verify invalid input handling
@pytest.mark.parametrize(
    "counts",
    [
        (0, 1000, 2000),
        (10000, 0, 2000),
        (10000, 1000, 1)
    ]
)
def test_invalid_inputs(counts):

    with pytest.raises(ValueError):
        generate_points(*counts)