import { useMemo, useState } from "react";
import type { Matrix } from "./ResearchUI";
import evidence from "../../../docs/benchmark-verification.json";
const names = ["MSE", "RMSE", "MAE", "R²", "Relative L2", "Max error"];
const help = [
  "Mean squared error. Squaring gives large errors extra weight.",
  "Root mean squared error, in the same units as the prediction.",
  "Average distance between prediction and reference.",
  "Fit to the reference. 1 is perfect, 0 matches the mean baseline and negative values are worse.",
  "Error magnitude divided by the reference magnitude, in percent.",
  "Largest absolute difference at any sampled point.",
];
export function scores(p: number[], r: number[]) {
  const avg = r.reduce((a, b) => a + b, 0) / r.length;
  let square = 0,
    abs = 0,
    max = 0,
    total = 0,
    norm = 0;
  r.forEach((v, i) => {
    const e = Math.abs(p[i] - v);
    square += e * e;
    abs += e;
    max = Math.max(max, e);
    norm += v * v;
    total += (v - avg) ** 2;
  });
  return [
    square / r.length,
    Math.sqrt(square / r.length),
    abs / r.length,
    total > 0 ? 1 - square / total : NaN,
    norm > 0 ? 100 * Math.sqrt(square / norm) : NaN,
    max,
  ];
}
function fmt(x: number) {
  return !Number.isFinite(x)
    ? "—"
    : x !== 0 && Math.abs(x) < 0.0001
      ? x.toExponential(3)
      : String(+x.toPrecision(6));
}
export default function Scores({ matrices }: { matrices?: Matrix[] }) {
  const [i, pick] = useState(1),
    [run, change] = useState(1),
    [focus, point] = useState<number | null>(null);
  const data = useMemo(() => {
    if (matrices) {
      const [p, r] = matrices;
      return {
        summary: scores(p.values.flat(), r.values.flat()),
        rows: p.values.map((v, k) => scores(v, r.values[k])),
      };
    }
    const m: Record<string, unknown> = evidence.runs[run].metrics;
    const rows = ["validation", "test"].map((group) =>
      ["mse", "rmse", "mae", "r2", "relative_l2", "max_abs"].map(
        (key) =>
          Number(m[group + "_" + key]) * (key === "relative_l2" ? 100 : 1),
      ),
    );
    return { summary: rows[1], rows };
  }, [matrices, run]);
  const units = (j: number) =>
    j === 4
      ? "%"
      : matrices?.[0].units === "K" && j !== 3
        ? j === 0
          ? " K²"
          : " K"
        : "";
  const vals = data.rows.map((row) => row[i]),
    valid = vals.filter(Number.isFinite),
    low = Math.min(0, ...valid),
    high = Math.max(0, ...valid),
    span = high - low || 1;
  const x = (j: number) => 84 + (j * 648) / (vals.length - 1),
    y = (v: number) => 146 - (125 * (v - low)) / span;
  return (
    <section className="score-board">
      <div className="score-top">
        <div>
          <h3>
            {matrices ? "Prediction quality" : "Example PINN · test scores"}
          </h3>
          <small>
            {matrices
              ? "Full comparison grid · select a metric to see each time step"
              : "Recorded heat-equation runs · dimensionless data, separate from the blade simulation"}
          </small>
        </div>
        {!matrices && (
          <select
            aria-label="Example training run"
            value={run}
            onChange={(e) => change(+e.target.value)}
          >
            {evidence.runs.map((r, j) => (
              <option key={j} value={j}>
                {r.metrics.epochs_run} epochs · best {r.metrics.best_epoch}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="score-tiles">
        {names.map((name, j) => (
          <button key={name} aria-pressed={i === j} onClick={() => pick(j)}>
            {name}
            <strong>
              {fmt(data.summary[j])}
              {units(j)}
            </strong>
          </button>
        ))}
      </div>
      <div className="score-graph">
        <b>
          {names[i]} {matrices ? "over time" : "by data split"}
        </b>
        <p>
          {help[i]} {i === 3 ? "" : "Lower is better."}
        </p>
        {matrices ? (
          <>
            <output>
              {focus === null
                ? "Move over the graph to inspect a time step"
                : fmt(matrices[0].time[focus]) +
                  (matrices[0].units === "K" ? " s" : " normalized time") +
                  " · " +
                  fmt(vals[focus]) +
                  units(i)}
            </output>
            <svg
              aria-label={names[i] + " by time"}
              role="img"
              viewBox="0 0 780 180"
              onPointerLeave={() => point(null)}
              onPointerMove={(e) => {
                const b = e.currentTarget.getBoundingClientRect();
                point(
                  Math.round(
                    Math.max(
                      0,
                      Math.min(
                        1,
                        (((e.clientX - b.left) * 780) / b.width - 84) / 648,
                      ),
                    ) *
                      (vals.length - 1),
                  ),
                );
              }}
            >
              {[0, 0.5, 1].map((f) => (
                <g key={f}>
                  <path
                    d={"M84 " + (146 - 125 * f) + "h648"}
                    stroke="#344350"
                    strokeDasharray="4 4"
                  />
                  <text x="76" y={150 - 125 * f} textAnchor="end">
                    {fmt(low + span * f)}
                  </text>
                  <text x={84 + 648 * f} y="171" textAnchor="middle">
                    {fmt(matrices[0].time[Math.round(f * (vals.length - 1))])}
                    {matrices[0].units === "K" ? " s" : ""}
                  </text>
                </g>
              ))}
              <path
                d={vals
                  .map((v, j) =>
                    Number.isFinite(v)
                      ? (Number.isFinite(vals[j - 1]) ? "L" : "M") +
                        x(j) +
                        " " +
                        y(v)
                      : "",
                  )
                  .join(" ")}
                fill="none"
                stroke="#61e3cf"
                strokeWidth="2.4"
              />
              {focus !== null && Number.isFinite(vals[focus]) && (
                <circle
                  cx={x(focus)}
                  cy={y(vals[focus])}
                  r="5"
                  fill="#ffbe74"
                />
              )}
            </svg>
            {valid.length < vals.length && (
              <small>
                Gaps indicate undefined scores for zero reference variance or
                magnitude.
              </small>
            )}
          </>
        ) : (
          ["Validation", "Test"].map((t, j) => (
            <div className="split-bar" key={t}>
              <span>{t}</span>
              <div>
                <div
                  style={{
                    width: (100 * vals[j]) / span + "%",
                    background: j ? "#5edfcc" : "#7faef7",
                  }}
                />
              </div>
              <output>
                {fmt(vals[j])}
                {units(i)}
              </output>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
