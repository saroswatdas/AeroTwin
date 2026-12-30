import * as T from "three";
import { airfoil } from "./rotor";

export const count = 20,
  hub = 0.86,
  reach = 2.51;
// Cylindrical, swept fan sections. Each ring maps to a normalized solver coordinate.
export function fanSection(a: number, s: number) {
  const r = hub + reach * s,
    u = (1 - Math.cos(a)) / 2;
  const chord = 0.97 + 0.57 * s,
    twist = 1.23 - 0.51 * s;
  const x = (u - 0.5) * chord,
    y = 0.056 * Math.sin(a) * (1.65 - 1.45 * u) + 0.135 * Math.sin(Math.PI * u);
  const phi =
    (x * Math.cos(twist) + y * Math.sin(twist)) / r +
    0.37 * s * s -
    0.14 * s -
    0.055;
  return new T.Vector3(
    r * Math.sin(phi),
    r * Math.cos(phi),
    -x * Math.sin(twist) + y * Math.cos(twist) - 0.26 * s + 0.24 * s ** 4,
  );
}
export function fanGeometry() {
  const g = airfoil(),
    p = g.getAttribute("position");
  for (let j = 0; j < 51; j++)
    for (let i = 0; i < 64; i++) {
      const v = fanSection(
        (i * Math.PI) / 32,
        j === 49 ? 0 : j === 50 ? 1 : j / 48,
      );
      p.setXYZ(j * 64 + i, v.x, v.y, v.z);
    }
  g.computeVertexNormals();
  return g;
}
export function assembly(scene: T.Scene, spin: T.Group) {
  const fixed = new T.Group();
  scene.add(fixed);
  const steel = new T.MeshStandardMaterial({
      color: 0xaab5c4,
      metalness: 0.9,
      roughness: 0.26,
      side: T.DoubleSide,
    }),
    graphite = new T.MeshStandardMaterial({
      color: 0x303b4a,
      metalness: 0.72,
      roughness: 0.42,
      side: T.DoubleSide,
    }),
    black = new T.MeshStandardMaterial({
      color: 0x080d14,
      roughness: 0.75,
      side: T.DoubleSide,
    }),
    white = new T.MeshStandardMaterial({ color: 0xf0f4eb, roughness: 0.55 });
  const parts: T.BufferGeometry[] = [];
  function turn(parent: T.Group, mat: T.Material, profile: number[][]) {
    const g = new T.LatheGeometry(
      profile.map(([r, z]) => new T.Vector2(r, z)),
      160,
    );
    g.rotateX(Math.PI / 2);
    parts.push(g);
    parent.add(new T.Mesh(g, mat));
  }
  turn(fixed, graphite, [
    [3.41, 0.94],
    [3.41, -1.85],
    [3.68, -1.85],
    [3.81, 0.74],
    [3.78, 0.99],
  ]);
  turn(fixed, steel, [
    [3.41, 0.91],
    [3.42, 1.04],
    [3.46, 1.13],
    [3.53, 1.19],
    [3.61, 1.21],
    [3.7, 1.18],
    [3.78, 1.1],
    [3.81, 1],
    [3.81, 0.73],
  ]);
  turn(fixed, black, [
    [0.01, -1.6],
    [3.41, -1.6],
    [3.41, -0.78],
  ]);
  for (const z of [-1.69, -1.52, 0.59, 0.67])
    turn(fixed, steel, [
      [3.39, z],
      [3.39, z + 0.018],
      [3.8, z + 0.018],
      [3.8, z],
    ]);
  // Outlet guide vanes sit behind the rotating fan.
  const vane = new T.BoxGeometry(0.045, 2.67, 0.46);
  parts.push(vane);
  for (let i = 0; i < 39; i++) {
    const mesh = new T.Mesh(vane, graphite);
    mesh.position.set(0, 2.07, -1.18);
    mesh.rotation.y = 0.55;
    mesh.rotation.z = 0.21;
    const pivot = new T.Group();
    pivot.rotation.z = (i * 2 * Math.PI) / 39;
    pivot.add(mesh);
    fixed.add(pivot);
  }
  turn(spin, graphite, [
    [0, -1.55],
    [0.91, -1.55],
    [0.91, 0.52],
    [0.88, 0.59],
    [0.8, 0.64],
    [0, 0.64],
  ]);
  turn(spin, steel, [
    [0.914, 0.46],
    [0.914, 0.52],
    [0.884, 0.594],
    [0.8, 0.648],
    [0.77, 0.648],
  ]);
  const nose = (r: number) =>
    0.65 + 1.18 * Math.pow(Math.max(0, 1 - (r / 0.79) ** 1.5), 0.72);
  turn(
    spin,
    graphite,
    Array.from({ length: 65 }, (_, i) => {
      const r = (i * 0.79) / 64;
      return [r, nose(r)];
    }),
  );
  const spiral = new T.CatmullRomCurve3(
    Array.from({ length: 130 }, (_, i) => {
      const t = i / 129,
        r = 0.014 + 0.66 * t,
        a = t * 8.9;
      return new T.Vector3(r * Math.cos(a), r * Math.sin(a), nose(r));
    }),
  );
  const stripe = new T.TubeGeometry(spiral, 160, 0.029, 8, false);
  parts.push(stripe);
  spin.add(new T.Mesh(stripe, white));
  const screw = new T.CylinderGeometry(0.025, 0.025, 0.02, 6);
  screw.rotateX(Math.PI / 2);
  parts.push(screw);
  for (let i = 0; i < count; i++) {
    const bolt = new T.Mesh(screw, black);
    bolt.position.set(
      0.825 * Math.cos((i * Math.PI) / 10),
      0.825 * Math.sin((i * Math.PI) / 10),
      0.642,
    );
    spin.add(bolt);
  }
  return () => {
    for (const item of [...parts, steel, graphite, black, white])
      item.dispose();
  };
}
