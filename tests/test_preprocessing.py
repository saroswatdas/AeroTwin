import numpy as np
import pandas as pd
import pytest
from scripts.generate_heat_data import generate
from scripts.preprocess_data import prepare


def test_time_split():
    df = generate()[3]
    parts = prepare(pd.concat([df, df.iloc[:1]]))
    assert list(map(len, parts.values())) == [40960, 5120, 5376]
    assert sum(d.time.nunique() for d in parts.values()) == df.time.nunique()
    other = prepare(df.sample(frac=1, random_state=5))
    for key, frame in parts.items():
        assert set(frame.time) == set(other[key].time)


@pytest.mark.parametrize("col,v", [("x", -1), ("time", 2), ("temperature", np.nan),
                                    ("temperature", np.inf), ("temperature", 3)])
def test_bad_values(col, v):
    df = generate(8, 20)[3]
    df.loc[0, col] = v
    with pytest.raises(ValueError):
        prepare(df)


def test_conflicting_duplicates():
    df = generate(8, 20)[3]
    with pytest.raises(ValueError, match="Conflicting"):
        prepare(pd.concat([df, df.iloc[:1].assign(temperature=1)]))
