export type Page =
  | "overview"
  | "projects"
  | "datasets"
  | "geometry"
  | "materials"
  | "physics"
  | "setup"
  | "pinn"
  | "training"
  | "history"
  | "simulation"
  | "results"
  | "validation"
  | "scenarios"
  | "twin"
  | "reports"
  | "docs"
  | "settings";
export type Blade = {
  length: number;
  area: number;
  perimeter: number;
  density: number;
  conductivity: number;
  specific_heat: number;
  root: number;
  hot_tip: number;
  ambient: number;
  initial: number;
  h: number;
  duration: number;
};
export type Pinn = {
  epochs: number;
  layers: number;
  width: number;
  collocation: number;
  learning_rate: number;
  seed: number;
  physics_weight: number;
  initial_weight: number;
  boundary_weight: number;
  data_weight: number;
};
export type Config = { blade: Blade; pinn: Pinn };
export const defaults: Config = {
  blade: {
    length: 0.12,
    area: 0.0002,
    perimeter: 0.06,
    density: 8190,
    conductivity: 20,
    specific_heat: 435,
    root: 550,
    hot_tip: 1100,
    ambient: 600,
    initial: 600,
    h: 180,
    duration: 120,
  },
  pinn: {
    epochs: 50,
    layers: 2,
    width: 24,
    collocation: 64,
    learning_rate: 0.002,
    seed: 42,
    physics_weight: 1,
    initial_weight: 5,
    boundary_weight: 5,
    data_weight: 0,
  },
};
export type Project = {
  id: string;
  name: string;
  archived: boolean;
  created_at: string;
};
export type Run = {
  id: string;
  project_id: string;
  kind: string;
  status: string;
  config: Config;
  progress: Record<string, number | string>;
  metrics: Record<string, number | string | null>;
  error: string | null;
  created_at: string;
};
export type Field = {
  run_id: string;
  component: string;
  frame: number;
  frames: number;
  time: number;
  coordinates: number[];
  values: number[];
  shape: number[];
  range: [number, number];
  units: string;
  method: string;
  provenance: string;
};
const base = import.meta.env.VITE_API_URL || "/api/v1";
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(base + path, {
      ...options,
      headers: {
        ...(!(options.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error("API offline. Start the backend and worker, then retry.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(
      typeof body.detail === "string"
        ? body.detail
        : Array.isArray(body.detail) && body.detail[0]?.msg
          ? `${body.detail[0].loc?.join(".") || "Input"}: ${body.detail[0].msg}`
          : `Request failed (${response.status})`,
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
export const json = (body: unknown) => ({
  method: "POST",
  body: JSON.stringify(body),
});
export const downloadUrl = (runId: string, format: string) =>
  `${base}/runs/${runId}/export/${format}`;
