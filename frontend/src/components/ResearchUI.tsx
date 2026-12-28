import { type ReactNode } from "react";
import { Info } from "lucide-react";
import type { Config, Field } from "../api";
export function Panel({
  title,
  sub,
  children,
  action,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h3>{title}</h3>
          {sub && <small>{sub}</small>}
        </div>
        {action}
      </div>
      <div className="panel-body">{children}</div>
    </section>
  );
}
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice">
      <Info size={17} />
      <span>{children}</span>
    </div>
  );
}
export function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail?: string;
}) {
  return (
    <div className="panel metric">
      <small>{label}</small>
      <strong>{value}</strong>
      <span>{detail}</span>
    </div>
  );
}
const bladeLabels: Record<
  keyof Config["blade"],
  [string, string, number, number]
> = {
  length: ["Span length", "m", 0.001, 5],
  area: ["Cross-section area", "m²", 0.000001, 1],
  perimeter: ["Exposed perimeter", "m", 0.001, 5],
  density: ["Density", "kg/m³", 1, 30000],
  conductivity: ["Conductivity", "W/(m·K)", 0.01, 1000],
  specific_heat: ["Specific heat", "J/(kg·K)", 1, 10000],
  root: ["Root temperature", "K", 1, 5000],
  hot_tip: ["Hot tip temperature", "K", 1, 5000],
  ambient: ["Ambient temperature", "K", 1, 5000],
  initial: ["Initial interior temperature", "K", 1, 5000],
  h: ["Convection coefficient", "W/(m²·K)", 0, 100000],
  duration: ["Duration", "s", 0.01, 100000],
};
const pinnLabels: Record<
  keyof Config["pinn"],
  [string, string, number, number]
> = {
  epochs: ["Epochs", "", 1, 10000],
  layers: ["Hidden layers", "", 1, 8],
  width: ["Neurons per layer", "", 4, 256],
  collocation: ["Collocation points / epoch", "", 8, 4096],
  learning_rate: ["Learning rate", "", 0.000001, 0.1],
  seed: ["Random seed", "", 0, 2147483647],
  physics_weight: ["PDE loss weight", "", 0, 1000],
  initial_weight: ["Initial loss weight", "", 0, 1000],
  boundary_weight: ["Boundary loss weight", "", 0, 1000],
  data_weight: ["Optional benchmark data loss weight", "", 0, 1000],
};
export function Inputs({
  section,
  config,
  setConfig,
}: {
  section: "blade" | "pinn";
  config: Config;
  setConfig: (c: Config) => void;
}) {
  const labels = section === "blade" ? bladeLabels : pinnLabels;
  return (
    <div className="form-grid">
      {Object.entries(labels).map(([key, [label, unit, min, max]]) => (
        <label className="field" key={key}>
          <span>
            {label}
            {unit && ` (${unit})`}
          </span>
          <input
            type="number"
            min={min}
            max={max}
            step="any"
            value={(config[section] as unknown as Record<string, number>)[key]}
            onChange={(e) => {
              const value = e.target.valueAsNumber;
              if (Number.isFinite(value) && value >= min && value <= max)
                setConfig({
                  ...config,
                  [section]: { ...config[section], [key]: value },
                });
            }}
          />
        </label>
      ))}
    </div>
  );
}
export function Plot({ field }: { field: Field }) {
  const min = Math.min(...field.values),
    max = Math.max(...field.values),
    den = max - min || 1;
  return (
    <svg
      className="line-plot"
      viewBox="0 0 600 180"
      role="img"
      aria-label={`${field.component} versus span`}
    >
      <line x1="40" y1="150" x2="590" y2="150" stroke="#6b849c" />
      <line x1="40" y1="15" x2="40" y2="150" stroke="#6b849c" />
      <polyline
        fill="none"
        stroke="#42d4ec"
        strokeWidth="3"
        points={field.values
          .map(
            (v, i) =>
              `${40 + (i / (field.values.length - 1)) * 550},${150 - ((v - min) / den) * 130}`,
          )
          .join(" ")}
      />
      <text x="44" y="13" fill="#9cb3c8" fontSize="11">
        {max.toFixed(2)} {field.units}
      </text>
      <text x="44" y="170" fill="#9cb3c8" fontSize="11">
        0
      </text>
      <text x="550" y="170" fill="#9cb3c8" fontSize="11">
        span →
      </text>
    </svg>
  );
}
export type Matrix = {
  component: string;
  x: number[];
  time: number[];
  values: number[][];
  units: string;
};
export type Material = {
  id: string;
  name: string;
  density: number;
  conductivity: number;
  specific_heat: number;
};

export type LossEvent = {epoch:number; total:number; physics:number; initial:number; boundary:number; supervised:number};
export function LossChart({events}:{events:LossEvent[]}) {
  if (!events.length) return <Notice>Loss components will appear when real training epochs are recorded.</Notice>;
  const series: [keyof LossEvent,string][] = [['total','#42d4ec'],['physics','#f2bb63'],['initial','#85cc95'],['boundary','#a894e2'],['supervised','#e98b87']];
  const values=events.flatMap(e=>series.map(([key])=>e[key]).filter(v=>v>0));
  const lo=Math.log10(Math.max(Math.min(...values),1e-12)), hi=Math.log10(Math.max(...values,1e-12));
  const y=(v:number)=>145-125*(Math.log10(Math.max(v,1e-12))-lo)/(hi-lo||1);
  return <div className="chart"><div className="chart-legend">{series.map(([key,c])=><span key={key}><i style={{background:c}}/>{key}</span>)}</div><svg viewBox="0 0 600 170" role="img" aria-label="Recorded PINN loss components by epoch"><line x1="40" x2="590" y1="145" y2="145" stroke="#60788e"/>{series.map(([key,c])=><polyline key={key} fill="none" stroke={c} strokeWidth="2" points={events.map((e,i)=>`${40+550*i/Math.max(events.length-1,1)},${y(e[key])}`).join(' ')}/>)}<text x="40" y="164">epoch {events[0].epoch}</text><text x="510" y="164">{events.at(-1)?.epoch}</text></svg><small>Actual recorded MSE losses · logarithmic scale</small></div>;
}

export function TimeSlice({prediction,reference,frame}:{prediction:Matrix;reference:Matrix;frame:number}) {
  const index=Math.min(frame,prediction.values.length-1);
  const a=prediction.values[index],b=reference.values[index];
  const lo=Math.min(...a,...b),hi=Math.max(...a,...b);
  const points=(values:number[])=>values.map((v,i)=>`${40+550*i/(values.length-1)},${145-125*(v-lo)/(hi-lo||1)}`).join(' ');
  return <div className="chart"><div className="chart-legend"><span><i style={{background:'#42d4ec'}}/>prediction</span><span><i style={{background:'#f2bb63'}}/>reference</span></div><svg viewBox="0 0 600 170" role="img" aria-label="Prediction and reference at matching time and coordinates"><line x1="40" x2="590" y1="145" y2="145" stroke="#60788e"/><polyline fill="none" stroke="#42d4ec" strokeWidth="2.5" points={points(a)}/><polyline fill="none" stroke="#f2bb63" strokeWidth="2.5" points={points(b)}/><text x="40" y="164">position 0</text><text x="520" y="164">{prediction.x.at(-1)?.toFixed(3)}</text></svg><small>Time {prediction.time[index].toFixed(3)} · {prediction.units} · held-out matching points</small></div>;
}
export function Heatmap({
  matrix,
  range,
}: {
  matrix: Matrix;
  range: [number, number];
}) {
  const [min, max] = range,
    nx = 32,
    nt = 24;
  return (
    <svg
      className="heatmap"
      viewBox="0 0 320 240"
      role="img"
      aria-label={`${matrix.component} computed heatmap`}
    >
      {Array.from({ length: nx * nt }, (_, index) => {
        const i = index % nx,
          j = Math.floor(index / nx),
          row =
            matrix.values[
              Math.round((j / (nt - 1)) * (matrix.values.length - 1))
            ],
          value = row[Math.round((i / (nx - 1)) * (row.length - 1))],
          f = Math.max(0, Math.min(1, (value - min) / (max - min || 1))),
          hue = 225 - 210 * f;
        return (
          <rect
            key={index}
            x={i * 10}
            y={(nt - 1 - j) * 10}
            width="10.2"
            height="10.2"
            fill={`hsl(${hue},75%,${43 + 10 * f}%)`}
          />
        );
      })}
    </svg>
  );
}
