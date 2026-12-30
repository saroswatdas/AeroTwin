import { expect, it } from "vitest";
import { airfoil } from "./components/rotor";

it("closes both ends and aligns all display rings with the probe coordinate", () => {
  const g = airfoil();
  const p = g.getAttribute("position");
  expect(g.index?.count).toEqual(3 * (48 * 64 * 2 + 2 * 62));
  expect(g.getAttribute("color").count).toEqual(p.count);
  expect(
    Array.from(g.getAttribute("normal").array).every(Number.isFinite),
  ).toBe(true);
  for (let j = 0; j <= 48; j++) {
    expect(p.getY(j * 64)).toBeCloseTo(0.25 + (2.85 * j) / 48, 5);
  }
  g.dispose();
});
import { fanGeometry, hub, reach } from "./components/fan";
it("maps all 49 fan sections to the same normalized span as the probe", () => {
  const g = fanGeometry(),
    p = g.getAttribute("position");
  for (let j = 0; j <= 48; j++)
    for (let i = 0; i < 64; i++) {
      const k = j * 64 + i;
      expect(Math.hypot(p.getX(k), p.getY(k))).toBeCloseTo(
        hub + (reach * j) / 48,
        5,
      );
    }
  g.dispose();
});
