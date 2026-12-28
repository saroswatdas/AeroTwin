import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Box,
  Grid2X2,
  RotateCcw,
  Thermometer,
  Download,
  Maximize,
} from "lucide-react";
import type { Field } from "../api";
type Mode = "solid" | "mesh" | "thermal";
const palette = [
  "#273a8b",
  "#2277a7",
  "#3db9bf",
  "#a4dbb5",
  "#f9e68d",
  "#f5a35e",
  "#c94d48",
].map((s) => new THREE.Color(s));
function color(v: number) {
  const f = Math.max(0, Math.min(0.999999, v)) * (palette.length - 1),
    k = Math.floor(f);
  return palette[k].clone().lerp(palette[k + 1], f - k);
}
export default function BladeViewer({
  layers = false,
  span,
  onSpan,
  rotate = false,
  title = "Turbine blade",
  field,
  range,
}: {
  layers?: boolean;
  span?: number;
  onSpan?: (x: number) => void;
  rotate?: boolean;
  title?: string;
  field?: Field | null;
  range?: [number, number];
}) {
  const state = useRef({ layers, span, onSpan, rotate });
  state.current = { layers, span, onSpan, rotate };
  const host = useRef<HTMLDivElement>(null),
    orbitRef = useRef<OrbitControls | null>(null),
    rendererRef = useRef<THREE.WebGLRenderer | null>(null),
    geometryRef = useRef<THREE.BufferGeometry | null>(null),
    materialRef = useRef<THREE.MeshBasicMaterial | null>(null),
    wireRef = useRef<THREE.LineSegments | null>(null),
    fieldRef = useRef<Field | null>(null);
  fieldRef.current = field || null;
  const [mode, setMode] = useState<Mode>("solid"),
    [fallback, setFallback] = useState(false),
    [probe, setProbe] = useState("");
  useEffect(() => {
    if (field) setMode("thermal");
  }, [field?.run_id]);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
    } catch {
      setFallback(true);
      return;
    }
    rendererRef.current = renderer;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(39, 1, 0.1, 100);
    camera.position.set(2.3, 2.95, 5.2);
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.target.set(0, 1.55, 0);
    orbit.enableDamping = true;
    orbit.minDistance = 3;
    orbit.maxDistance = 15;
    orbit.update();
    orbit.saveState();
    orbitRef.current = orbit;
    const geometry = new THREE.BufferGeometry(),
      position: number[] = [],
      colors: number[] = [],
      index: number[] = [],
      n = 64,
      m = 48;
    for (let j = 0; j <= m; j++) {
      const span = j / m,
        angle = -0.65 + 1.1 * span,
        chord = 1.15 - 0.23 * span;
      for (let i = 0; i <= n; i++) {
        const a = (2 * Math.PI * i) / n,
          u = Math.cos(a),
          v = Math.sin(a),
          x = chord * 0.52 * u,
          z =
            0.19 * (1 - 0.28 * span) * (0.78 + 0.22 * u) * v +
            0.12 * (1 - u * u);
        position.push(
          x * Math.cos(angle) - z * Math.sin(angle) + 0.28 * span * span,
          0.25 + 2.85 * span,
          x * Math.sin(angle) + z * Math.cos(angle) + 0.16 * span,
        );
        colors.push(0.6, 0.7, 0.8);
        if (j < m && i < n) {
          const q = j * (n + 1) + i;
          index.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1);
        }
      }
    }
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(position, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    geometryRef.current = geometry;
    const material = new THREE.MeshBasicMaterial({
      color: 0xa8b9c9,
      vertexColors: false,
      side: THREE.DoubleSide,
    });
    materialRef.current = material;
    const blade = new THREE.Mesh(geometry, material);
    scene.add(blade);
    const wireGeo = new THREE.WireframeGeometry(geometry),
      wireMat = new THREE.LineBasicMaterial({
        color: 0x69b9d0,
        transparent: true,
        opacity: 0.35,
      }),
      wire = new THREE.LineSegments(wireGeo, wireMat);
    wire.visible = false;
    scene.add(wire);
    wireRef.current = wire;
    const baseMat = new THREE.MeshStandardMaterial({
        color: 0x426078,
        roughness: 0.7,
      }),
      baseGeo = new THREE.BoxGeometry(1.4, 0.22, 0.85),
      base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.1;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x36495b, 2));
    scene.add(base);
    const grid = new THREE.GridHelper(8, 20, 0x32495f, 0x24364a);
    grid.position.y = -0.15;
    scene.add(grid);
    const slices = new THREE.Group();
    const sheet = new THREE.PlaneGeometry(2.25, 1.18);
    const tint = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      color: 0x6bdeff,
      depthWrite: false,
    });
    const edges = new THREE.EdgesGeometry(sheet);
    const line = new THREE.LineBasicMaterial({
      color: 0x81dfff,
      transparent: true,
      opacity: 0.38,
    });
    for (let i = 0; i <= 8; i++) {
      const plane = new THREE.Mesh(sheet, tint);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(0.12, 0.25 + (2.85 * i) / 8, 0);
      plane.add(new THREE.LineSegments(edges, line));
      slices.add(plane);
    }
    const markerMat = new THREE.LineBasicMaterial({ color: 0xffcd78 });
    const marker = new THREE.LineSegments(edges, markerMat);
    marker.rotation.x = -Math.PI / 2;
    scene.add(slices, marker);
    const onClick = (event: MouseEvent) => {
      const bounds = renderer.domElement.getBoundingClientRect(),
        mouse = new THREE.Vector2(
          ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
          (-(event.clientY - bounds.top) / bounds.height) * 2 + 1,
        ),
        ray = new THREE.Raycaster();
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObject(blade)[0];
      if (hit) {
        const span = Math.max(0, Math.min(1, (hit.point.y - 0.25) / 2.85)),
          current = fieldRef.current;
        if (state.current.onSpan) {
          state.current.onSpan(span);
          return;
        }
        setProbe(
          `span ${(span * 100).toFixed(1)}%${current ? ` · ${current.values[Math.round(span * (current.values.length - 1))].toFixed(2)} ${current.units}` : ""}`,
        );
      }
    };
    renderer.domElement.addEventListener("click", onClick);
    const resize = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      slices.visible = state.current.layers;
      marker.visible = state.current.span !== undefined;
      marker.position.set(0.12, 0.25 + 2.85 * (state.current.span ?? 0), 0);
      orbit.autoRotate = state.current.rotate;
      orbit.update();
      renderer.render(scene, camera);
    };
    loop();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("click", onClick);
      sheet.dispose();
      tint.dispose();
      edges.dispose();
      line.dispose();
      markerMat.dispose();
      orbit.dispose();
      geometry.dispose();
      material.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      baseGeo.dispose();
      baseMat.dispose();
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      renderer.dispose();
      renderer.domElement.remove();
      rendererRef.current = null;
      orbitRef.current = null;
      geometryRef.current = null;
      materialRef.current = null;
      wireRef.current = null;
    };
  }, []);
  useEffect(() => {
    const geometry = geometryRef.current,
      material = materialRef.current;
    if (!geometry || !material) return;
    const thermal = mode === "thermal" && !!field;
    material.vertexColors = thermal;
    material.color.set(
      thermal ? 0xffffff : mode === "mesh" ? 0x193a4f : 0xa8b9c9,
    );
    material.needsUpdate = true;
    if (wireRef.current) wireRef.current.visible = mode === "mesh";
    if (thermal) {
      const attr = geometry.getAttribute("color") as THREE.BufferAttribute;
      const [min, max] = range || field.range;
      for (let j = 0; j <= 48; j++) {
        const s = (j / 48) * (field.values.length - 1),
          a = Math.floor(s),
          b = Math.min(a + 1, field.values.length - 1),
          v = field.values[a] * (1 - (s - a)) + field.values[b] * (s - a),
          c = color((v - min) / (max - min || 1));
        for (let i = 0; i <= 64; i++) attr.setXYZ(j * 65 + i, c.r, c.g, c.b);
      }
      attr.needsUpdate = true;
    }
  }, [field, mode, range]);
  const [min, max] = field ? range || field.range : [0, 1];
  return (
    <section className="panel viewer">
      <div className="panel-head">
        <div>
          <h3>{title}</h3>
          <small>
            {field
              ? field.provenance
              : "Neutral procedural preview · no computed field"}
          </small>
        </div>
        <div className="view-tools">
          <button
            className="icon-btn"
            title="Solid view"
            aria-label="Solid view"
            onClick={() => setMode("solid")}
          >
            <Box size={16} />
          </button>
          <button
            className="icon-btn"
            title="Wireframe"
            aria-label="Wireframe"
            onClick={() => setMode("mesh")}
          >
            <Grid2X2 size={16} />
          </button>
          <button
            className="icon-btn"
            title="Thermal view"
            aria-label="Thermal view"
            disabled={!field}
            onClick={() => setMode("thermal")}
          >
            <Thermometer size={16} />
          </button>
          <button
            className="icon-btn"
            title="Fit view"
            aria-label="Fit view"
            onClick={() => orbitRef.current?.reset()}
          >
            <RotateCcw size={16} />
          </button>
          <button
            className="icon-btn"
            title="Fullscreen"
            aria-label="Fullscreen"
            onClick={() => host.current?.parentElement?.requestFullscreen()}
          >
            <Maximize size={16} />
          </button>
          <button
            className="icon-btn"
            title="Export image"
            aria-label="Export image"
            disabled={!rendererRef.current}
            onClick={() => {
              const a = document.createElement("a");
              a.download = "aerotwin-blade.png";
              a.href = rendererRef.current!.domElement.toDataURL("image/png");
              a.click();
            }}
          >
            <Download size={16} />
          </button>
        </div>
      </div>
      <div className="viewport">
        <div ref={host} className="canvas-host" />
        {fallback && (
          <div className="viewer-error">
            3D unavailable. Stored field tables and plots remain accessible when
            a run is selected.
          </div>
        )}
        <div className="viewport-tag">ROOT → TIP · 1D SPAN</div>
        {mode === "thermal" && field && (
          <div className="legend">
            <span>{field.units}</span>
            <div className="legend-body">
              <div className="thermal-bar" />
              <div>
                <span>{max.toFixed(1)}</span>
                <span>{((min + max) / 2).toFixed(1)}</span>
                <span>{min.toFixed(1)}</span>
              </div>
            </div>
          </div>
        )}
        <span className="axes">
          <b>X</b>
          <b>Y</b>
          <b>Z</b>
        </span>
        <span className="viewer-hint">
          {probe ||
            "Drag: orbit · right drag: pan · wheel: zoom · click: probe"}
        </span>
      </div>
      {field && (
        <details className="field-fallback">
          <summary>
            Accessible field values · {field.time.toFixed(2)}{" "}
            {field.units === "K" ? "s" : "normalized time"}
          </summary>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Position</th>
                  <th>Value ({field.units})</th>
                </tr>
              </thead>
              <tbody>
                {field.values.map((v, i) => (
                  <tr key={i}>
                    <td>{field.coordinates[i].toFixed(4)}</td>
                    <td>{v.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
