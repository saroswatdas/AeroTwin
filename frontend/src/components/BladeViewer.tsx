import { assembly, fanGeometry, hub, reach, count } from "./fan";
import { airfoil, hardware } from "./rotor";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  RotateCcw,
  Download,
  Maximize,
  Fan,
  Pause,
  Play,
  ZoomIn,
  ZoomOut,
  Focus,
  Box,
  Thermometer,
  Grid2X2,
} from "lucide-react";
import type { Field } from "../api";
type Mode = "solid" | "mesh" | "thermal";
const palette = [
  "#2532df",
  "#008dff",
  "#00dadd",
  "#62ec6a",
  "#ffe22c",
  "#ff8216",
  "#ef2416",
].map((s) => new THREE.Color(s));
function color(v: number) {
  const f = Math.max(0, Math.min(0.999999, v)) * (palette.length - 1),
    k = Math.floor(f);
  return palette[k].clone().lerp(palette[k + 1], f - k);
}
export default function BladeViewer({
  thermalSignal,
  layers = false,
  span,
  onSpan,
  rotate = false,
  title = "Turbine blade",
  field,
  range,
}: {
  thermalSignal?: unknown;
  layers?: boolean;
  span?: number;
  onSpan?: (x: number) => void;
  rotate?: boolean;
  title?: string;
  field?: Field | null;
  range?: [number, number];
}) {
  const [fan, setFan] = useState(true),
    [running, run] = useState(false);
  const prev = useRef(thermalSignal);
  useEffect(() => {
    if (prev.current !== thermalSignal && field) setMode("thermal");
    prev.current = thermalSignal;
  }, [thermalSignal]);
  const dirty = useRef(true);
  useEffect(() => {
    dirty.current = true;
  });
  const state = useRef({ layers, span, onSpan, rotate, running });
  state.current = { layers, span, onSpan, rotate, running };
  const host = useRef<HTMLDivElement>(null),
    orbitRef = useRef<OrbitControls | null>(null),
    rendererRef = useRef<THREE.WebGLRenderer | null>(null),
    geometryRef = useRef<THREE.BufferGeometry | null>(null),
    materialRef = useRef<THREE.MeshStandardMaterial | null>(null),
    wireRef = useRef<THREE.Group | null>(null),
    fieldRef = useRef<Field | null>(null);
  fieldRef.current = field || null;
  const [mode, setMode] = useState<Mode>("solid"),
    [fallback, setFallback] = useState(false),
    [probe, setProbe] = useState("");
  useEffect(() => {
    if (field && field.run_id !== "local") setMode("thermal");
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
    if (fan) camera.position.set(6.15, 2.08, 11.65);
    else camera.position.set(-3.25, 3.4, 5.86);
    const orbit = new OrbitControls(camera, renderer.domElement);
    if (!fan) orbit.target.set(0.36, 1.13, 0);
    orbit.enableDamping = true;
    orbit.minDistance = 3;
    orbit.maxDistance = 26;
    orbit.update();
    orbit.saveState();
    orbitRef.current = orbit;
    orbit.addEventListener("change", () => {
      dirty.current = true;
    });
    const geometry = fan ? fanGeometry() : airfoil(),
      disposeHardware = hardware(scene, renderer, fan);
    geometryRef.current = geometry;
    const material = new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      metalness: 0.87,
      roughness: 0.28,
    });
    const uv: number[] = [];
    for (let i = 0; i < geometry.getAttribute("position").count; i++)
      uv.push((i % 64) / 64, Math.floor(i / 64) / 48);
    geometry.setAttribute("bladeUV", new THREE.Float32BufferAttribute(uv, 2));
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "attribute vec2 bladeUV; varying vec2 foil;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nfoil=bladeUV;",
        );
      shader.fragmentShader =
        "varying vec2 foil;\n" +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
       #ifdef USE_COLOR
       outgoingLight=vColor.rgb;
       #else
       float edge=min(foil.x,1.-foil.x);
       float bevel=1.-smoothstep(.04,.065,edge);
       float grain=fract(sin(dot(floor(foil*vec2(95.,1400.)),vec2(12.9898,78.233)))*43758.545);
       outgoingLight*=mix(.95,1.05,grain)*mix(.47,1.,smoothstep(.0,.24,foil.y));
       outgoingLight=mix(outgoingLight,vec3(.29,.36,.44)+outgoingLight*.65,bevel*.72);
       #endif
       #include <opaque_fragment>`,
        );
    };
    materialRef.current = material;
    const blade = new THREE.Mesh(geometry, material);
    const rotor = new THREE.Group(),
      wires = new THREE.Group();
    scene.add(rotor);
    rotor.add(wires);
    const release = fan ? assembly(scene, rotor) : () => {};
    const targets: THREE.Mesh[] = [];
    const wireGeo = new THREE.WireframeGeometry(geometry),
      wireMat = new THREE.LineBasicMaterial({
        color: 0x69b9d0,
        transparent: true,
        opacity: 0.62,
      }),
      wire = new THREE.LineSegments(wireGeo, wireMat);
    for (let i = 0; i < (fan ? count : 1); i++) {
      const part = blade.clone(),
        lines = wire.clone();
      part.rotation.z = lines.rotation.z = (i * 2 * Math.PI) / count;
      rotor.add(part);
      wires.add(lines);
      targets.push(part);
    }
    wires.visible = false;
    wireRef.current = wires;
    const grid = new THREE.GridHelper(22, 44, 0x395267, 0x30435a);
    grid.position.y = fan ? -4.06 : -0.9;
    grid.material.transparent = true;
    grid.material.opacity = 0.18;
    scene.add(grid);
    const slices = new THREE.Group();
    const sheet = new THREE.PlaneGeometry(2.42, 1.42);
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
      plane.position.set(
        (0.16 * i) / 8 + 0.67 * (i / 8) ** 2,
        0.25 + (2.85 * i) / 8,
        0,
      );
      plane.add(new THREE.LineSegments(edges, line));
      slices.add(plane);
    }
    const markerMat = new THREE.LineBasicMaterial({ color: 0xffcd78 });
    const marker = new THREE.LineSegments(edges, markerMat);
    marker.rotation.x = -Math.PI / 2;
    scene.add(slices, marker);
    const ringGeo = new THREE.RingGeometry(0.996, 1.004, 160);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffce64,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    scene.add(ring);
    ring.position.z = 0.61;
    const guides = new THREE.Group();
    scene.add(guides);
    const guideMat = new THREE.MeshBasicMaterial({
      color: 0x6dd8fc,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i <= 8; i++) {
      const g = new THREE.Mesh(ringGeo, guideMat);
      g.position.z = 0.6;
      g.scale.setScalar(hub + (reach * i) / 8);
      guides.add(g);
    }

    let down = [0, 0];
    renderer.domElement.onpointerdown = (e) => {
      down = [e.clientX, e.clientY];
    };
    const onClick = (event: MouseEvent) => {
      if (Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5)
        return;
      const bounds = renderer.domElement.getBoundingClientRect(),
        mouse = new THREE.Vector2(
          ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
          (-(event.clientY - bounds.top) / bounds.height) * 2 + 1,
        ),
        ray = new THREE.Raycaster();
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(targets, false)[0];
      if (hit) {
        const span = Math.max(
            0,
            Math.min(
              1,
              fan
                ? (Math.hypot(hit.point.x, hit.point.y) - hub) / reach
                : (hit.point.y - 0.25) / 2.85,
            ),
          ),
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
      camera.zoom = Math.min(1, ((fan ? 1 : 1.22) * w) / h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      dirty.current = true;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    let frame = 0,
      last = performance.now();
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const now = performance.now();
      if (fan && state.current.running) {
        rotor.rotation.z -= Math.min(80, now - last) * 0.00045;
        dirty.current = true;
      }
      last = now;
      guides.visible = fan && state.current.layers;
      ring.visible = fan && state.current.span !== undefined;
      ring.scale.setScalar(hub + reach * (state.current.span ?? 0));
      slices.visible = !fan && state.current.layers;
      marker.visible = !fan && state.current.span !== undefined;
      marker.position.set(
        0.16 * (state.current.span ?? 0) +
          0.67 * (state.current.span ?? 0) ** 2,
        0.25 + 2.85 * (state.current.span ?? 0),
        0,
      );
      orbit.autoRotate = state.current.rotate;
      orbit.update();
      if (dirty.current) {
        renderer.render(scene, camera);
        dirty.current = false;
      }
    };
    loop();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("click", onClick);
      release();
      ringGeo.dispose();
      ringMat.dispose();
      guideMat.dispose();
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
      disposeHardware();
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
  }, [fan]);
  useEffect(() => {
    const geometry = geometryRef.current,
      material = materialRef.current;
    if (!geometry || !material) return;
    const thermal = mode === "thermal" && !!field;
    material.vertexColors = thermal;
    material.color.set(
      thermal
        ? 0xffffff
        : mode === "mesh"
          ? 0x10354e
          : fan
            ? 0x969fab
            : 0xd6d9df,
    );

    material.metalness = mode === "solid" ? 0.94 : 0;
    material.roughness = mode === "solid" ? 0.23 : 0.77;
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
        for (let i = 0; i < 64; i++) {
          const shade = fan
            ? 0.29 +
              0.71 * Math.min(1, Math.min(i, 64 - i, Math.abs(i - 32)) / 5)
            : 1;
          attr.setXYZ(j * 64 + i, c.r * shade, c.g * shade, c.b * shade);
          if (j === 0 || j === 48)
            attr.setXYZ((j === 0 ? 49 : 50) * 64 + i, c.r, c.g, c.b);
        }
      }
      attr.needsUpdate = true;
    }
  }, [field, mode, range, fan]);
  const [min, max] = field ? range || field.range : [0, 1];
  function cameraView(action: string) {
    const o = orbitRef.current;
    if (!o) return;
    const cam = o.object;
    if (action === "front") {
      o.reset();
      cam.position.copy(o.target).add(new THREE.Vector3(0, 0, fan ? 13.3 : 7));
    } else if (action === "angle") o.reset();
    else
      cam.position
        .sub(o.target)
        .multiplyScalar(action === "in" ? 0.82 : 1.22)
        .add(o.target);
    o.update();
    dirty.current = true;
  }
  return (
    <section className="panel viewer">
      <div className="panel-head">
        <div>
          <h3>
            <Fan size={18} />
            {fan ? "Fan assembly" : title}
          </h3>
          <small>
            {field
              ? field.provenance
              : "Neutral procedural preview · no computed field"}
          </small>
        </div>
        <div className="view-tools">
          <div className="modes">
            {(["solid", "thermal", "mesh"] as const).map((m) => (
              <button
                key={m}
                disabled={m === "thermal" && !field}
                aria-pressed={m === mode}
                onClick={() => setMode(m)}
              >
                {m === "solid" ? (
                  <Box size={14} />
                ) : m === "thermal" ? (
                  <Thermometer size={14} />
                ) : (
                  <Grid2X2 size={14} />
                )}
                {m === "solid"
                  ? "Realistic"
                  : m === "mesh"
                    ? "Mesh"
                    : "Thermal"}
              </button>
            ))}
          </div>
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
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : host.current?.parentElement?.parentElement?.requestFullscreen()
            }
          >
            <Maximize size={16} />
          </button>
          <button
            className="icon-btn"
            title="Export image"
            aria-label="Export image"
            disabled={fallback}
            onClick={() => {
              const a = document.createElement("a");
              a.download = fan ? "aerotwin-fan.png" : "aerotwin-blade.png";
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
        <div className="camdock">
          <button
            onClick={() => cameraView("front")}
            title="Front view"
            aria-label="Front view"
          >
            <Focus size={16} />
          </button>
          <button
            onClick={() => cameraView("angle")}
            title="Perspective view"
            aria-label="Perspective view"
          >
            <Box size={16} />
          </button>
          <button
            onClick={() => cameraView("in")}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn size={16} />
          </button>
          <button
            onClick={() => cameraView("out")}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut size={16} />
          </button>
        </div>
        {fallback && (
          <div className="viewer-error">
            3D unavailable. Stored field tables and plots remain accessible when
            a run is selected.
          </div>
        )}
        <div className="viewport-tag">{fan ? "HUB → TIP" : "ROOT → TIP"}</div>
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
        <div className="fanbar">
          <div className="modes">
            <button aria-pressed={fan} onClick={() => setFan(true)}>
              Full fan
            </button>
            <button
              aria-pressed={!fan}
              onClick={() => {
                run(false);
                setFan(false);
              }}
            >
              Turbine blade
            </button>
          </div>
          {fan && (
            <button
              className="drive"
              aria-pressed={running}
              onClick={() => run(!running)}
            >
              {running ? <Pause size={13} /> : <Play size={13} />}
              {running ? "Stop rotor" : "Spin rotor"}
            </button>
          )}
          <small>
            {fan ? "20 blades · 1D profile" : "Single blade · 1D profile"}
          </small>
        </div>
        <span className="axes">
          <b>X</b>
          <b>Y</b>
          <b>Z</b>
        </span>
        <span className="viewer-hint">
          {probe ||
            "Drag to orbit   ·   Scroll to zoom   ·   Click a blade to inspect"}
        </span>
      </div>
      {field && (
        <details className="field-fallback">
          <summary>
            Field data · {field.time.toFixed(2)}{" "}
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
