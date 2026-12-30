import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// Illustrative sections. The numerical coordinate runs from y=.25 to 3.1.
export function section(a: number, s: number) {
  const u = (1 - Math.cos(a)) / 2,
    t = -0.42 + 0.84 * s,
    chord = 1.89 - 0.42 * s;
  const x = chord * (u - 0.5),
    z =
      (0.23 - 0.06 * s) * Math.sin(a) * (1.42 - 1.27 * u) -
      0.32 * Math.sin(Math.PI * u);
  return new T.Vector3(
    x * Math.cos(t) - z * Math.sin(t) + 0.16 * s + 0.67 * s * s,
    0.25 + 2.85 * s,
    x * Math.sin(t) + z * Math.cos(t) + 0.16 * s,
  );
}
export function airfoil() {
  const p: number[] = [],
    faces: number[] = [];
  for (let j = 0; j <= 48; j++) {
    for (let i = 0; i < 64; i++) {
      p.push(...section((i * Math.PI) / 32, j / 48).toArray());
      const a = j * 64 + i,
        b = j * 64 + ((i + 1) % 64);
      if (j < 48) faces.push(a, b, a + 64, b, b + 64, a + 64);
    }
  }
  // Triangulate concave end sections with separate normals.
  for (const j of [0, 48]) {
    const offset = p.length / 3;
    const ring = Array.from({ length: 64 }, (_, i) => {
      const v = section((i * Math.PI) / 32, j / 48);
      p.push(...v.toArray());
      return new T.Vector2(v.x, v.z);
    });
    for (const tri of T.ShapeUtils.triangulateShape(ring, []))
      faces.push(...(j ? tri.reverse() : tri).map((i) => offset + i));
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute(
    "color",
    new T.Float32BufferAttribute(new Float32Array(p.length), 3),
  );
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}
export function hardware(
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  fan = false,
) {
  // Softbox strips in a studio panorama give the polished metal curved highlights.
  const data = new Float32Array(512 * 256 * 4);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 512; x++) {
      const a = (x * Math.PI) / 256,
        b = y / 256;
      const band = Math.pow(Math.abs(Math.cos(3 * a + 2.6 * b)), 12);
      const l =
        0.025 +
        0.24 * b +
        band * (0.5 + 2 * b) +
        2 * Math.exp(-((b - 0.68) ** 2) / 0.003);
      data.set([l * 0.96, l, l * 1.08, 1], (512 * y + x) * 4);
    }
  const env = new T.DataTexture(data, 512, 256, T.RGBAFormat, T.FloatType);
  env.mapping = T.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  const pm = new T.PMREMGenerator(renderer),
    target = pm.fromEquirectangular(env);
  scene.environment = target.texture;
  pm.dispose();
  env.dispose();
  const metal = new T.MeshStandardMaterial({
    color: 0xd3d8df,
    metalness: 0.88,
    roughness: 0.24,
  });
  const root = new T.Group();
  root.rotation.y = 0.42;
  scene.add(root);
  const platform = new RoundedBoxGeometry(2.14, 0.18, 1.14, 5, 0.055);
  const deck = new T.Mesh(platform, metal);
  deck.position.set(0, 0.16, -0.11);
  root.add(deck);
  const side = [
    [0.55, 0.08],
    [0.55, -0.06],
    [0.72, -0.15],
    [0.72, -0.21],
    [0.47, -0.25],
    [0.63, -0.35],
    [0.63, -0.41],
    [0.39, -0.45],
    [0.53, -0.55],
    [0.53, -0.61],
    [0.31, -0.66],
    [0.41, -0.73],
    [0.41, -0.79],
    [0.28, -0.85],
  ];
  const outline = [
    ...side,
    ...side
      .slice()
      .reverse()
      .map(([x, y]) => [-x, y]),
  ];
  const foot = new T.ExtrudeGeometry(
    new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y))),
    { depth: 0.92, bevelSegments: 4, bevelSize: 0.018, bevelThickness: 0.025 },
  );
  foot.translate(0, 0, -0.57);
  root.add(new T.Mesh(foot, metal));
  // Surface details only. These marks do not model internal coolant passages.
  const disk = new T.CircleGeometry(1, 16),
    dark = new T.MeshBasicMaterial({ color: 0x10151c });
  const vents = new T.InstancedMesh(disk, dark, 72);
  const obj = new T.Object3D();
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 24; i++) {
      const a = 0.49 + row * 0.149,
        s = 0.05 + i * 0.039 + (row % 2) * 0.019;
      const v = section(a, s),
        normal = section(a + 0.001, s)
          .sub(v)
          .cross(section(a, s + 0.001).sub(v))
          .normalize();
      obj.position.copy(v).addScaledVector(normal, 0.002);
      obj.lookAt(v.clone().add(normal));
      obj.scale.set(0.019, 0.026, 1);
      obj.updateMatrix();
      vents.setMatrixAt(24 * row + i, obj.matrix);
    }
  scene.add(vents);
  root.visible = vents.visible = !fan;
  const key = new T.DirectionalLight(0xfff4df, 2.1);
  key.position.set(-3, 5, 4);
  const rim = new T.DirectionalLight(0xb7ddff, 3);
  rim.position.set(3, 2, -4);
  scene.add(key, rim, new T.HemisphereLight(0xe6f1ff, 0x54667f, 0.72));
  return () => {
    for (const item of [target, metal, platform, foot, disk, dark, vents])
      item.dispose();
  };
}
