import unittest
import pandas as pd

from scripts.generate_heat_data import generate
from scripts.preprocess_data import prepare


class TestData(unittest.TestCase):

    def test_split(self):

        df = generate(8, 20)[3]

        parts = prepare(pd.concat([df, df.iloc[:1]]))

        # Verify duplicate removal
        self.assertEqual(sum(map(len, parts.values())), len(df))

        # Verify time steps are separated
        self.assertEqual(sum(p.time.nunique() for p in parts.values()), 20)

    def test_invalid(self):

        for value in [float("nan"), 9.0]:

            df = generate(8, 20)[3]

            df.loc[0, "temperature"] = value

            with self.assertRaises(ValueError):

                prepare(df)
