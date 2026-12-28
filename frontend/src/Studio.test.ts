import { expect, it } from "vitest";
import { preview } from "./components/Studio";
import { defaults } from "./api";
it("matches the Python blade solver and fixed end temperatures", () => {
  const m = preview(defaults.blade);
  expect(m.values[52].reduce((a, b) => a + b) / 65).toBeCloseTo(
    665.5703798590467,
    8,
  );
  expect(m.values[80][56]).toBeCloseTo(824.9543856636028, 8);
  expect(m.values.every((v) => v[0] === 550 && v[64] === 1100)).toBe(true);
});
import { scores } from "./components/Scores";
it("computes regression metrics and handles constant references", () => {
  const s = scores([1, 3], [1, 2]);
  expect(s).toEqual([0.5, Math.sqrt(0.5), 0.5, -1, 100 * Math.sqrt(0.2), 1]);
  expect(scores([0, 0], [0, 0])[3]).toBeNaN();
});
