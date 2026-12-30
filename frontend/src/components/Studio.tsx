import { useEffect, useMemo, useState } from "react";
import {
  SlidersHorizontal,
  ScanLine,
  Pause,
  Play,
  RotateCcw,
  Save,
  Download,
} from "lucide-react";
import { type Config, type Run, type Field, defaults, api } from "../api";
import { Inputs, type Matrix } from "./ResearchUI";
import BladeViewer from "./BladeViewer";

// Same backward Euler discretization as backend/science.py, tridiagonal solve.
export function preview(c: Config["blade"]): Matrix {
  const x = Array.from({ length: 65 }, (_, i) => (i * c.length) / 64),
    time = Array.from({ length: 81 }, (_, i) => (i * c.duration) / 80);
  const d =
      (c.conductivity * time[1]) / (c.density * c.specific_heat * x[1] ** 2),
    q = (c.h * c.perimeter * time[1]) / (c.density * c.specific_heat * c.area);
  const values: number[][] = [Array(65).fill(c.initial)];
  values[0][0] = c.root;
  values[0][64] = c.hot_tip;
  for (let j = 1; j <= 80; j++) {
    const a = [0],
      b = [c.root];
    for (let i = 1; i < 64; i++) {
      const diag = 1 + 2 * d + q - d * a[i - 1];
      a[i] = d / diag;
      b[i] = (values[j - 1][i] + q * c.ambient + d * b[i - 1]) / diag;
    }
    b[64] = c.hot_tip;
    for (let i = 63; i > 0; i--) b[i] += a[i] * b[i + 1];
    values.push(b);
  }
  return { x, time, values, component: "prediction", units: "K" };
}

function Trace({
  title,
  x,
  y,
  at,
  color,
  unit,
}: {
  title: string;
  x: number[];
  y: number[];
  at: number;
  color: string;
  unit: string;
}) {
  const [hover, set] = useState<number | null>(null);
  const i = Math.min(hover ?? at, y.length - 1),
    lo = Math.floor(Math.min(...y)),
    hi = Math.max(lo + 1, Math.ceil(Math.max(...y)));
  const X = (n: number) => 47 + (390 * n) / (x.length - 1),
    Y = (n: number) => 99 - (87 * (n - lo)) / (hi - lo);
  const pts = y.map((v, j) => X(j) + "," + Y(v)).join(" ");
  return (
    <div className="scope">
      <div>
        <b>{title}</b>
        <output style={{ color }}>
          {x[i].toFixed(1)} {unit} · {y[i].toFixed(1)} K
        </output>
      </div>
      <svg
        role="img"
        aria-label={title}
        viewBox="0 0 466 130"
        onPointerLeave={() => set(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          set(
            Math.round(
              Math.max(
                0,
                Math.min(
                  1,
                  (((e.clientX - r.left) * 466) / r.width - 47) / 390,
                ),
              ) *
                (y.length - 1),
            ),
          );
        }}
      >
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <path
              d={"M47 " + (99 - f * 87) + "h390"}
              stroke="#2a3643"
              strokeDasharray="3 4"
            />
            <text x="39" y={103 - f * 87} textAnchor="end">
              {+(lo + (hi - lo) * f).toFixed(1)}
            </text>
            <text x={47 + 390 * f} y="121" textAnchor="middle">
              {+(x[x.length - 1] * f).toFixed(2)} {unit}
            </text>
          </g>
        ))}
        <polygon
          points={"47,99 " + pts + " 437,99"}
          fill={color}
          opacity=".10"
        />
        <polyline points={pts} fill="none" stroke={color} strokeWidth="2.2" />
        <path d={"M" + X(i) + " 12v87"} stroke={color} opacity=".5" />
        <circle cx={X(i)} cy={Y(y[i])} r="4" fill={color} stroke="white" />
      </svg>
    </div>
  );
}

export default function Studio({
  config,
  setConfig,
  runs,
  save,
  enabled,
  analyze,
  manage,
}: {
  config: Config;
  setConfig: (c: Config) => void;
  runs: Run[];
  save: () => void;
  enabled: boolean;
  analyze: () => void;
  manage: () => void;
}) {
  const [layers, show] = useState(false),
    [rotate, spin] = useState(false),
    [span, probe] = useState(0.875);
  const [source, choose] = useState(""),
    [stored, load] = useState<Matrix>(),
    [fail, warn] = useState(""),
    [frame, seek] = useState(52),
    [playing, play] = useState(false);
  const c = config.blade,
    local = useMemo(() => preview(c), [c]);
  const list = runs.filter(
    (r) => r.kind.startsWith("blade") && r.status === "completed",
  );
  useEffect(() => {
    compare(false);
    let active = true;
    load(undefined);
    warn("");
    play(false);
    if (source) {
      const [id, component] = source.split("/");
      api<Matrix>("/runs/" + id + "/matrix?component=" + component)
        .then((m) => {
          if (active) load(m);
        })
        .catch((e) => {
          if (active) warn(e.message);
        });
    }
    return () => {
      active = false;
    };
  }, [source]);
  useEffect(() => compare(false), [c]);
  const m = stored || local,
    n = m.time.length - 1,
    k = Math.min(frame, n),
    y = m.values[k];
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => seek((f) => (f >= n ? 0 : f + 1)), 120);
    return () => clearInterval(t);
  }, [playing, n]);
  const range = useMemo<[number, number]>(
    () => [
      Math.min(...m.values.map((v) => Math.min(...v))),
      Math.max(...m.values.map((v) => Math.max(...v))),
    ],
    [m],
  );
  const mean = useMemo(
    () => m.values.map((v) => v.reduce((a, b) => a + b, 0) / v.length),
    [m],
  );
  const index = Math.round(span * (y.length - 1));
  const err = m.component === "error",
    label = err ? "Absolute error" : "Temperature";
  const field: Field = {
    run_id: source || "local",
    component: m.component,
    coordinates: m.x,
    values: y,
    frames: n + 1,
    frame: k,
    time: m.time[k],
    range,
    units: "K",
    shape: [n + 1, y.length],
    method: "1D",
    provenance: stored
      ? "Saved field · " + source.slice(0, 8)
      : "Live preview · 1D span projection",
  };
  const [base, pin] = useState(() => ({
    c,
    time: m.time[k],
    values: y,
    range,
  }));
  const [before, compare] = useState(false);
  const delta = (d: number, unit = "K") => (
    <span className={"change " + (d >= 0.05 ? "up" : d <= -0.05 ? "down" : "")}>
      {d >= 0.05 ? "+" : ""}
      {Math.abs(d) < 0.05 ? "0.0" : d.toFixed(1)} {unit}
    </span>
  );
  const live = !source;
  const lookingBack = live && before;
  const display = lookingBack
    ? {
        ...field,
        values: base.values,
        time: base.time,
        coordinates: base.values.map(
          (_, i) => (base.c.length * i) / (base.values.length - 1),
        ),
        provenance: "Pinned snapshot · " + base.time.toFixed(1) + " s",
      }
    : field;
  const [inspect, toggle] = useState(false);
  const busy = runs.find(
    (r) =>
      r.kind === "blade_simulation" && ["queued", "running"].includes(r.status),
  );
  return (
    <div className="studio">
      <div className="instrument">
        <div className="stage">
          <BladeViewer
            thermalSignal={
              String(k) + "/" + JSON.stringify(c) + "/" + lookingBack
            }
            range={
              live
                ? [
                    Math.min(range[0], base.range[0]),
                    Math.max(range[1], base.range[1]),
                  ]
                : range
            }
            layers={layers}
            rotate={rotate}
            span={inspect ? index / (y.length - 1) : undefined}
            onSpan={(x) => {
              compare(false);
              probe(x);
              toggle(true);
            }}
            title={err ? "Absolute error" : "Blade inspection"}
            field={display}
          />
          {live && (
            <div className="baseline">
              <span>
                Reference · <b>{base.time.toFixed(1)} s</b>
              </span>
              <div>
                <button
                  aria-pressed={lookingBack}
                  onClick={() => {
                    play(false);
                    compare(!before);
                  }}
                >
                  {lookingBack ? "Show live view" : "View snapshot"}
                </button>{" "}
                <button
                  disabled={lookingBack}
                  onClick={() => pin({ c, time: m.time[k], values: y, range })}
                >
                  Pin current
                </button>
              </div>
            </div>
          )}
          <div className="reads">
            {[
              ["Minimum", Math.min(...y), Math.min(...base.values)],
              [
                "Mean",
                mean[k],
                base.values.reduce((a, b) => a + b, 0) / base.values.length,
              ],
              ["Maximum", Math.max(...y), Math.max(...base.values)],
            ].map(([t, v, old]) => (
              <div key={t}>
                <span>{t}</span>
                <strong>{Number(v).toFixed(1)} K</strong>
                {live && delta(Number(v) - Number(old))}
              </div>
            ))}
          </div>

          <div className="timeline">
            <button
              className="icon-btn"
              aria-label={playing ? "Pause" : "Play"}
              onClick={() => {
                compare(false);
                play(!playing);
              }}
            >
              {playing ? <Pause size={17} /> : <Play size={17} />}
            </button>
            <output>{m.time[k].toFixed(1)} s</output>
            <input
              aria-label="Time frame"
              type="range"
              min="0"
              max={n}
              value={k}
              onChange={(e) => {
                play(false);
                compare(false);
                seek(+e.target.value);
              }}
            />
            {m.time[n]} s
          </div>
        </div>
        <div className="plots">
          <Trace
            title={label + " along span"}
            x={m.x.map((v) => v * 1000)}
            unit="mm"
            y={y}
            at={index}
            color="#ffaf65"
          />
          <Trace
            title={"Mean " + label.toLowerCase() + " over time"}
            x={m.time}
            unit="s"
            y={mean}
            at={k}
            color="#55dcc6"
          />
        </div>
      </div>
      <aside className="desk tools">
        <div className="tool-picker">
          <button aria-pressed={!inspect} onClick={() => toggle(false)}>
            <SlidersHorizontal size={15} />
            Thermal setup
          </button>
          <button aria-pressed={inspect} onClick={() => toggle(true)}>
            <ScanLine size={15} />
            Inspect
          </button>
        </div>
        <div className="settings-body" hidden={inspect}>
          <label className="field">
            Data source
            <select value={source} onChange={(e) => choose(e.target.value)}>
              <option value="">Live · 1D heat solver</option>
              {list.map((r) =>
                (r.kind === "blade_simulation"
                  ? ["prediction"]
                  : ["prediction", "reference", "error"]
                ).map((v) => (
                  <option key={r.id + v} value={r.id + "/" + v}>
                    {r.kind === "blade_simulation" ? "Solver" : "PINN · " + v} ·{" "}
                    {r.id.slice(0, 6)}
                  </option>
                )),
              )}
            </select>
          </label>
          {source && (
            <p>
              {fail ||
                (!stored
                  ? "Loading saved data. Showing local preview."
                  : "Saved inputs are locked. Choose live preview to edit.")}
            </p>
          )}
          {!source && (
            <>
              {(
                [
                  ["root", "Blade root", 200, 1800],
                  ["hot_tip", "Blade tip", 200, 2000],
                  ["ambient", "Surrounding gas", 200, 2000],
                  ["initial", "Starting temperature", 200, 2000],
                  ["duration", "Duration", 5, 600],
                ] as const
              ).map(([id, name, min, max]) => (
                <div className="dial tune" key={id}>
                  {name}
                  <output>
                    {c[id] !== base.c[id] && (
                      <>
                        {delta(
                          c[id] - base.c[id],
                          id === "duration" ? "s" : "K",
                        )}{" "}
                        ·{" "}
                      </>
                    )}
                    <input
                      key={String(c[id])}
                      type="number"
                      aria-label={name + " value"}
                      min={min}
                      max={max}
                      defaultValue={c[id]}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                        if (e.key === "Escape") {
                          e.currentTarget.value = String(c[id]);
                          e.currentTarget.blur();
                        }
                      }}
                      onBlur={(e) => {
                        const x = e.currentTarget.valueAsNumber;
                        if (Number.isFinite(x) && x >= min && x <= max)
                          setConfig({ ...config, blade: { ...c, [id]: x } });
                        else e.currentTarget.value = String(c[id]);
                      }}
                    />{" "}
                    {id === "duration" ? "s" : "K"}
                  </output>
                  <input
                    type="range"
                    aria-label={name}
                    style={{
                      background:
                        "linear-gradient(to right,#52d8f4 " +
                        (100 * (c[id] - min)) / (max - min) +
                        "%, #2a394b 0)",
                    }}
                    min={Math.min(min, c[id])}
                    max={Math.max(max, c[id])}
                    value={c[id]}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        blade: { ...c, [id]: +e.target.value },
                      })
                    }
                  />
                </div>
              ))}
              <details>
                <summary>Material & geometry</summary>
                <Inputs section="blade" {...{ config, setConfig }} />
              </details>
              <div className="actions">
                <button
                  className="btn primary"
                  disabled={!!busy}
                  onClick={
                    location.protocol === "file:"
                      ? () => {
                          compare(false);
                          seek(0);
                          play(true);
                        }
                      : enabled
                        ? save
                        : manage
                  }
                >
                  {location.protocol === "file:" ? (
                    <Play size={16} />
                  ) : (
                    <Save size={16} />
                  )}
                  {location.protocol === "file:"
                    ? "Replay simulation"
                    : busy
                      ? busy.status
                      : enabled
                        ? "Run & save"
                        : "Set up project"}
                </button>
                <button
                  className="icon-btn"
                  aria-label="Reset inputs"
                  onClick={() =>
                    setConfig({ ...config, blade: defaults.blade })
                  }
                >
                  <RotateCcw size={16} />
                </button>
              </div>
            </>
          )}
          <a
            className="csv"
            download="blade-field.csv"
            href={
              "data:text/csv;charset=utf-8," +
              encodeURIComponent(
                [
                  "time_s," +
                    m.x.map((v) => label + "_K_at_" + v + "m").join(","),
                  ...m.values.map((v, j) => [m.time[j], ...v].join(",")),
                ].join("\n"),
              )
            }
          >
            <Download size={15} />{" "}
            {lookingBack ? "Export live data" : "Export displayed data"}
          </a>
        </div>
        <div className="inspector" hidden={!inspect}>
          <h3>Field inspector</h3>
          <p>
            {stored ? "Saved " + m.component : "Finite difference · 1D"}
            <br />
            {y.length} span points · {n + 1} time steps
          </p>
          <section>
            <h4>Span probe</h4>
            <p>Click a blade or move the gold marker to inspect the span.</p>
            <div className="probe">
              <strong>{y[index].toFixed(2)} K</strong>
              <small>
                {label} at {(m.x[index] * 1000).toFixed(1)} mm
              </small>
            </div>
            <label className="dial">
              Root to tip
              <output>{((100 * index) / (y.length - 1)).toFixed(1)}%</output>
              <input
                aria-label="Probe position"
                type="range"
                min="0"
                max={y.length - 1}
                value={index}
                onChange={(e) => probe(+e.target.value / (y.length - 1))}
              />
            </label>
          </section>
          <section>
            <h4>View layers</h4>
            <label>
              <input
                type="checkbox"
                checked={layers}
                onChange={(e) => show(e.target.checked)}
              />{" "}
              Span guides
            </label>
            <label>
              <input
                type="checkbox"
                checked={rotate}
                onChange={(e) => spin(e.target.checked)}
              />{" "}
              Orbit camera
            </label>
          </section>
        </div>
        <button className="score-link" onClick={analyze}>
          Model metrics · MSE, RMSE, R² →
        </button>
      </aside>
    </div>
  );
}
