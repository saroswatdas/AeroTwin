import Scores from "../components/Scores";
import Studio from "../components/Studio";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Download, Play, Plus, Save, Trash2 } from "lucide-react";
import BladeViewer from "../components/BladeViewer";
import {
  api,
  defaults,
  downloadUrl,
  json,
  type Config,
  type Field,
  type Page,
  type Project,
  type Run,
} from "../api";
import { pageNames } from "../components/Layout";
import {
  Panel,
  Notice,
  Metric,
  Inputs,
  Plot,
  Heatmap,
  LossChart,
  TimeSlice,
  type LossEvent,
  type Matrix,
  type Material,
} from "../components/ResearchUI";
type Props = {
  page: Page;
  go: (p: Page) => void;
  projects: Project[];
  projectId: string;
  setProjectId: (s: string) => void;
  runs: Run[];
  config: Config;
  setConfig: (c: Config) => void;
  theme: string;
  setTheme: (s: string) => void;
  online: boolean;
  error: string;
  refresh: () => Promise<void>;
};
export default function Workspace(props: Props) {
  const {
    page,
    go,
    projects,
    projectId,
    setProjectId,
    runs,
    config,
    setConfig,
    theme,
    setTheme,
    online,
    error,
    refresh,
  } = props;
  const [name, setName] = useState(""),
    [materialName, setMaterialName] = useState(""),
    [materials, setMaterials] = useState<Material[]>([]),
    [message, setMessage] = useState(""),
    [selectedId, setSelectedId] = useState(""),
    [compareId, setCompareId] = useState(""),
    [comparison, setComparison] = useState<{ left: Run; right: Run } | null>(
      null,
    ),
    [component, setComponent] = useState("prediction"),
    [frame, setFrame] = useState(0),
    [field, setField] = useState<Field | null>(null),
    [matrices, setMatrices] = useState<Matrix[]>([]),
    [lossEvents, setLossEvents] = useState<LossEvent[]>([]),
    [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(1),
    [datasets, setDatasets] = useState<
      {
        id: string;
        name: string;
        kind: string;
        summary: Record<string, unknown>;
      }[]
    >([]),
    [datasetPreview, setDatasetPreview] = useState(""),
    [datasetId, setDatasetId] = useState(""),
    [checkpoint, setCheckpoint] = useState("");
  useEffect(() => {
    setMessage("");
    setPlaying(false);
    setComponent("prediction");
    setFrame(0);
  }, [page]);
  const currentRuns = runs.filter((r) => r.project_id === projectId);
  const trained = currentRuns.find(
    (r) => r.id === checkpoint && r.status === "completed",
  );
  const bladeMatches =
    trained?.kind === "blade_train" &&
    (Object.keys(config.blade) as (keyof Config["blade"])[]).every(
      (key) => config.blade[key] === trained.config.blade[key],
    );
  useEffect(() => {
    setDatasetId("");
    setCheckpoint("");
    setFrame(0);
    setPlaying(false);
  }, [projectId]);
  const availableRuns =
    page === "validation" || page === "results"
      ? currentRuns.filter(
          (r) =>
            r.status === "completed" &&
            (r.kind.endsWith("_train") || r.kind.endsWith("_inference")),
        )
      : page === "simulation" || page === "twin"
        ? currentRuns.filter((r) => r.kind.startsWith("blade"))
        : currentRuns;
  const selected =
    availableRuns.find((r) => r.id === selectedId) || availableRuns[0];
  useEffect(() => {
    if (selected?.status === "completed" && message.startsWith("Run "))
      setMessage(
        "Run completed. Select the saved field in Simulation or open Export.",
      );
  }, [selected?.status, message]);
  useEffect(() => {
    let active = true;
    setLossEvents([]);
    if (!selected || !selected.kind.endsWith("train")) return;
    api<Array<LossEvent & { id: number }>>(`/runs/${selected.id}/events`)
      .then((items) => {
        if (active)
          setLossEvents(items.filter((item) => typeof item.epoch === "number"));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selected?.id, selected?.status, selected?.progress.epoch]);
  useEffect(() => {
    if (!selectedId && runs[0]) setSelectedId(runs[0].id);
  }, [runs, selectedId]);
  useEffect(() => {
    let active = true;
    setField(null);
    if (!selected || selected.status !== "completed") return;
    api<Field>(
      `/runs/${selected.id}/fields?component=${component}&frame=${frame}`,
    )
      .then((value) => {
        if (active) setField(value);
      })
      .catch((e) => {
        if (!active) return;
        if (component !== "prediction") setComponent("prediction");
        else setMessage((e as Error).message);
      });
    return () => {
      active = false;
    };
  }, [selected?.id, selected?.status, component, frame]);
  useEffect(() => {
    let active = true;
    setMatrices([]);
    if (
      !selected ||
      selected.status !== "completed" ||
      !(selected.kind.endsWith("train") || selected.kind.endsWith("inference"))
    )
      return;
    Promise.all(
      ["prediction", "reference", "error"].map((c) =>
        api<Matrix>(`/runs/${selected.id}/matrix?component=${c}`),
      ),
    )
      .then((data) => {
        if (active) setMatrices(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selected?.id, selected?.status]);
  useEffect(() => {
    if (!playing || !field) return;
    const timer = setInterval(
      () => setFrame((n) => (n + 1 >= field.frames ? 0 : n + 1)),
      700 / speed,
    );
    return () => clearInterval(timer);
  }, [playing, field?.frames, speed]);
  useEffect(() => {
    if (!projectId) return;
    api<
      {
        id: string;
        name: string;
        kind: string;
        summary: Record<string, unknown>;
      }[]
    >(`/projects/${projectId}/datasets`)
      .then(setDatasets)
      .catch(() => setDatasets([]));
    api<Material[]>(`/projects/${projectId}/materials`)
      .then(setMaterials)
      .catch(() => setMaterials([]));
    api<{ config: Config }[]>(`/projects/${projectId}/configurations`)
      .then((items) => {
        if (items[0])
          setConfig({
            blade: { ...defaults.blade, ...items[0].config.blade },
            pinn: { ...defaults.pinn, ...items[0].config.pinn },
          });
      })
      .catch(() => {});
  }, [projectId]);
  async function action(fn: () => Promise<unknown>) {
    try {
      await fn();
      setMessage("Saved.");
      await refresh();
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  async function prepareBenchmark(research: boolean) {
    try {
      const d = await api<{ id: string }>(
        `/projects/${projectId}/datasets/benchmark`,
        json({}),
      );
      setDatasets(
        await api<typeof datasets>(`/projects/${projectId}/datasets`),
      );
      setDatasetId(d.id);
      setConfig({
        ...config,
        pinn: research
          ? {
              ...defaults.pinn,
              epochs: 1000,
              layers: 3,
              width: 64,
              learning_rate: 0.001,
              collocation: 512,
              data_weight: 1,
            }
          : { ...config.pinn, data_weight: config.pinn.data_weight || 1 },
      });
      setMessage("Example ready. Click Train example to start.");
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  async function submit(kind: string) {
    if (!projectId) {
      setMessage("Create a project first.");
      return;
    }
    try {
      const r = await api<Run>(
        `/projects/${projectId}/runs`,
        json({
          kind,
          config:
            kind === "benchmark_train"
              ? config
              : { ...config, pinn: { ...config.pinn, data_weight: 0 } },
          checkpoint_run_id: kind.endsWith("_inference")
            ? checkpoint
            : undefined,
          dataset_id:
            kind === "benchmark_train" && config.pinn.data_weight > 0
              ? datasetId
              : undefined,
        }),
      );
      setSelectedId(r.id);
      setFrame(0);
      setMessage(`Run ${r.id} queued. Start the worker if it remains queued.`);
      await refresh();
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  function importLegacyDraft() {
    try {
      const raw = localStorage.getItem("at-config");
      if (!raw)
        throw new Error("No legacy configuration found in this browser.");
      const legacy = JSON.parse(raw) as Record<string, unknown>;
      const value = (key: string, fallback: number) =>
        typeof legacy[key] === "number" && Number.isFinite(legacy[key])
          ? (legacy[key] as number)
          : fallback;
      setConfig({
        blade: {
          ...defaults.blade,
          hot_tip: value("hot", defaults.blade.hot_tip),
          ambient: value("ambient", defaults.blade.ambient),
          h: value("coefficient", defaults.blade.h),
        },
        pinn: {
          ...defaults.pinn,
          epochs: value("epochs", defaults.pinn.epochs),
          learning_rate: value("learningRate", defaults.pinn.learning_rate),
          layers: value("layers", defaults.pinn.layers),
          width: value("neurons", defaults.pinn.width),
          collocation: value("points", defaults.pinn.collocation),
        },
      });
      setMessage(
        "Legacy configuration imported as an unsaved draft. No measured run was created. Review values and save a version.",
      );
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  const runPicker = (
    <label className="field">
      <span>Selected run</span>
      <select
        value={selected?.id || ""}
        onChange={(e) => {
          setSelectedId(e.target.value);
          setFrame(0);
        }}
      >
        {availableRuns.map((r) => (
          <option key={r.id} value={r.id}>
            {r.kind} · {r.status} · {r.id.slice(0, 8)}
          </option>
        ))}
      </select>
    </label>
  );
  const runDetails = selected ? (
    <>
      {selected.metrics.test_rmse != null && (
        <section aria-label="Benchmark scores">
          <h3>Held-out benchmark scores</h3>
          <p>
            Checkpoint from epoch {selected.metrics.best_epoch} of{" "}
            {selected.metrics.epochs_run}. Validation selects the weights. Test
            scores use separate times.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Validation</th>
                  <th>Test</th>
                </tr>
              </thead>
              <tbody>
                {["mae", "rmse", "r2", "relative_l2", "max_abs", "samples"].map(
                  (key) => (
                    <tr key={key}>
                      <td>{key.toUpperCase().replace("_", " ")}</td>
                      {["validation", "test"].map((group) => {
                        const v = selected.metrics[group + "_" + key];
                        return (
                          <td key={group}>
                            {typeof v === "number"
                              ? key === "samples"
                                ? v
                                : v.toPrecision(5)
                              : "—"}
                          </td>
                        );
                      })}
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
          <h3>Regular grid and run details</h3>
        </section>
      )}
      <dl>
        <dt>Run ID</dt>
        <dd className="mono">{selected.id}</dd>
        <dt>Method</dt>
        <dd>{selected.kind}</dd>
        <dt>Status</dt>
        <dd>{selected.status}</dd>
        <dt>Created</dt>
        <dd>{new Date(selected.created_at).toLocaleString()}</dd>
        {Object.entries(selected.metrics)
          .filter(([k]) => !/^(validation|test)_/.test(k))
          .map(([k, v]) => (
            <Fragment key={k}>
              <dt>{k}</dt>
              <dd>
                {v === null
                  ? "undefined"
                  : typeof v === "number"
                    ? v.toPrecision(5)
                    : v}
              </dd>
            </Fragment>
          ))}
      </dl>
      {selected.error && <Notice>{selected.error}</Notice>}
      {selected.status === "running" && (
        <p>
          Epoch {selected.progress.epoch || "starting"} · total loss{" "}
          {selected.progress.total || "—"}
        </p>
      )}
      {["queued", "running"].includes(selected.status) && (
        <button
          className="btn ghost"
          onClick={() =>
            action(() => api(`/runs/${selected.id}/cancel`, json({})))
          }
        >
          Cancel run
        </button>
      )}
      {["failed", "canceled"].includes(selected.status) && (
        <button
          className="btn ghost"
          onClick={() =>
            action(() => api(`/runs/${selected.id}/retry`, json({})))
          }
        >
          Retry
        </button>
      )}
    </>
  ) : (
    <Notice>No runs yet. Start a simulation or train the benchmark.</Notice>
  );
  const exports =
    selected?.status === "completed" ? (
      <div className="actions">
        {["csv", "json", "pdf"].map((format) => (
          <a
            className="btn ghost"
            key={format}
            href={downloadUrl(selected.id, format)}
            download
          >
            <Download size={15} /> {format.toUpperCase()}
          </a>
        ))}
      </div>
    ) : null;
  let body: ReactNode;
  switch (page) {
    case "overview":
      body = (
        <>
          <div className="welcome panel">
            <div>
              <div className="eyebrow">RESEARCH WORKSPACE</div>
              <h2>From assumptions to reproducible evidence.</h2>
              <p>
                Configure a blade study or train an analytic heat-equation
                benchmark.
              </p>
              <button className="btn primary" onClick={() => go("simulation")}>
                Open simulation <ArrowRight size={16} />
              </button>
            </div>
          </div>
          <div className="grid four">
            <Metric label="Projects" value={projects.length} />
            <Metric label="Runs in project" value={runs.length} />
            <Metric
              label="Completed"
              value={runs.filter((r) => r.status === "completed").length}
            />
            <Metric
              label="Active"
              value={
                runs.filter((r) => ["running", "queued"].includes(r.status))
                  .length
              }
            />
          </div>
          <div className="grid two split">
            <BladeViewer />
            <Panel
              title="Recent runs"
              action={
                <button
                  className="btn ghost compact"
                  onClick={() => go("history")}
                >
                  All runs
                </button>
              }
            >
              {runs.slice(0, 5).map((r) => (
                <div className="project-row" key={r.id}>
                  <b>{r.kind}</b>
                  <small>
                    {r.status} · {r.id.slice(0, 8)}
                  </small>
                </div>
              ))}
              {!runs.length && (
                <Notice>
                  Start with the simulation preset or guided benchmark.
                </Notice>
              )}
            </Panel>
          </div>
        </>
      );
      break;
    case "projects":
      body = (
        <>
          <Panel title="Create project">
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                action(async () => {
                  const p = await api<Project>("/projects", json({ name }));
                  setProjectId(p.id);
                  setName("");
                  go("simulation");
                });
              }}
            >
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label="Project name"
                placeholder="Project name"
                maxLength={90}
                required
              />
              <button className="btn primary">
                <Plus size={16} /> Create
              </button>
            </form>
          </Panel>
          <Panel title="Projects">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{p.archived ? "Archived" : "Active"}</td>
                      <td>
                        <button
                          className="btn ghost compact"
                          onClick={() => {
                            setProjectId(p.id);
                            go("simulation");
                          }}
                        >
                          Open
                        </button>{" "}
                        <button
                          className="btn ghost compact"
                          onClick={() =>
                            action(() =>
                              api(`/projects/${p.id}/duplicate`, json({})),
                            )
                          }
                        >
                          Duplicate
                        </button>{" "}
                        <button
                          className="btn ghost compact"
                          onClick={() =>
                            action(() =>
                              api(`/projects/${p.id}`, {
                                method: "PATCH",
                                body: JSON.stringify({ archived: !p.archived }),
                              }),
                            )
                          }
                        >
                          {p.archived ? "Unarchive" : "Archive"}
                        </button>{" "}
                        <button
                          className="icon-btn"
                          aria-label={`Delete ${p.name}`}
                          onClick={() => {
                            if (
                              confirm(
                                `Permanently delete ${p.name}? Projects with runs or datasets must be archived.`,
                              )
                            )
                              action(() =>
                                api(`/projects/${p.id}?confirm=true`, {
                                  method: "DELETE",
                                }),
                              );
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      );
      break;
    case "datasets":
      body = (
        <>
          <Panel
            title="Project datasets"
            sub="These files support data exploration. Blade training uses physics and boundary conditions."
            action={
              <button
                className="btn primary compact"
                disabled={!projectId}
                onClick={() =>
                  action(async () => {
                    await api(
                      `/projects/${projectId}/datasets/benchmark`,
                      json({}),
                    );
                    setDatasets(await api(`/projects/${projectId}/datasets`));
                  })
                }
              >
                Prepare example dataset
              </button>
            }
          >
            <p>
              Example CSV and NPZ represent one analytic experiment: 256 spatial
              × 201 temporal samples, normalized and dimensionless.
            </p>
            {datasets.map((d) => (
              <div className="project-row" key={d.id}>
                <b>{d.name}</b>
                <small>
                  {d.kind} · {JSON.stringify(d.summary)}
                </small>
                <button
                  className="btn ghost compact"
                  onClick={async () => {
                    try {
                      setDatasetPreview(
                        JSON.stringify(
                          await api(`/datasets/${d.id}/preview`),
                          null,
                          2,
                        ),
                      );
                    } catch (e) {
                      setMessage((e as Error).message);
                    }
                  }}
                >
                  Preview
                </button>
                <button
                  className="icon-btn"
                  aria-label={`Delete dataset ${d.name}`}
                  onClick={() => {
                    if (
                      confirm(
                        `Delete dataset ${d.name}? Referenced datasets cannot be deleted.`,
                      )
                    )
                      action(async () => {
                        await api(`/datasets/${d.id}`, { method: "DELETE" });
                        setDatasets(
                          await api(`/projects/${projectId}/datasets`),
                        );
                      });
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            {datasetPreview && <pre className="console">{datasetPreview}</pre>}
          </Panel>
          <Panel
            title="Import CSV or numeric NPZ"
            sub="Maximum 5 MB; no code or pickled arrays"
          >
            <input
              type="file"
              accept=".csv,.npz"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file || !projectId) return;
                const form = new FormData();
                form.append("file", file);
                action(async () => {
                  await api(`/projects/${projectId}/datasets`, {
                    method: "POST",
                    body: form,
                  });
                  setDatasets(await api(`/projects/${projectId}/datasets`));
                });
              }}
            />
          </Panel>
          <Notice>
            AgentFEM, Unsteady Heat and LS89 are optional external sources.
            Their mappings and validation status are not assumed.
          </Notice>
        </>
      );
      break;
    case "geometry":
      body = (
        <div className="grid two split">
          <BladeViewer field={field} />
          <Panel title="Display geometry">
            <p>
              Twisted procedural airfoil with a neutral platform. Rendering
              triangles are not a finite-element mesh.
            </p>
            <dl>
              <dt>Mapping</dt>
              <dd>Normalized span = (display Y − 0.25) / 2.85</dd>
              <dt>Computational model</dt>
              <dd>1D spanwise coordinate</dd>
            </dl>
          </Panel>
        </div>
      );
      break;
    case "materials":
      body = (
        <>
          <Panel
            title="Project material library"
            sub="User-defined assumed properties, not certified alloy data"
          >
            <div className="inline-form">
              <input
                aria-label="Material name"
                placeholder="Material name"
                value={materialName}
                onChange={(e) => setMaterialName(e.target.value)}
              />
              <button
                className="btn primary"
                disabled={!projectId || !materialName.trim()}
                onClick={() =>
                  action(async () => {
                    await api(
                      `/projects/${projectId}/materials`,
                      json({
                        name: materialName,
                        ...(({ density, conductivity, specific_heat }) => ({
                          density,
                          conductivity,
                          specific_heat,
                        }))(config.blade),
                      }),
                    );
                    setMaterials(await api(`/projects/${projectId}/materials`));
                    setMaterialName("");
                  })
                }
              >
                Save current properties
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>ρ kg/m³</th>
                    <th>k W/(m·K)</th>
                    <th>cₚ J/(kg·K)</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {materials.map((m) => (
                    <tr key={m.id}>
                      <td>{m.name}</td>
                      <td>{m.density}</td>
                      <td>{m.conductivity}</td>
                      <td>{m.specific_heat}</td>
                      <td>
                        <button
                          className="btn ghost compact"
                          onClick={() =>
                            setConfig({
                              ...config,
                              blade: {
                                ...config.blade,
                                density: m.density,
                                conductivity: m.conductivity,
                                specific_heat: m.specific_heat,
                              },
                            })
                          }
                        >
                          Apply
                        </button>{" "}
                        <button
                          className="btn ghost compact"
                          onClick={() =>
                            action(async () => {
                              await api(`/materials/${m.id}`, {
                                method: "PATCH",
                                body: JSON.stringify({
                                  name: m.name,
                                  density: config.blade.density,
                                  conductivity: config.blade.conductivity,
                                  specific_heat: config.blade.specific_heat,
                                }),
                              });
                              setMaterials(
                                await api(`/projects/${projectId}/materials`),
                              );
                            })
                          }
                        >
                          Update
                        </button>{" "}
                        <button
                          className="icon-btn"
                          aria-label={`Delete ${m.name}`}
                          onClick={() =>
                            action(async () => {
                              await api(`/materials/${m.id}`, {
                                method: "DELETE",
                              });
                              setMaterials(
                                await api(`/projects/${projectId}/materials`),
                              );
                            })
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel title="Current material properties">
            <Inputs section="blade" {...{ config, setConfig }} />
          </Panel>
        </>
      );
      break;
    case "setup":
      body = (
        <div className="grid workspace-grid">
          <Panel
            title="Blade material and boundary inputs"
            sub="Illustrative assumed values · all SI units"
          >
            <Inputs section="blade" {...{ config, setConfig }} />
            <div className="actions space-top">
              <button
                className="btn primary"
                disabled={!projectId}
                onClick={() =>
                  action(() =>
                    api(`/projects/${projectId}/configurations`, json(config)),
                  )
                }
              >
                <Save size={16} /> Save version
              </button>
            </div>
          </Panel>
          <Panel title="Assumptions">
            <p>
              Constant section and properties. Prescribed root and hot tip;
              distributed convection to ambient. The initial interior is
              uniform.
            </p>
            <p>
              These are illustrative properties, not a certified alloy
              specification.
            </p>
          </Panel>
        </div>
      );
      break;
    case "physics":
      body = (
        <>
          <Panel title="Blade transient model">
            <div className="equation">
              ρ cₚ A ∂T/∂t = k A ∂²T/∂s² − h P (T − T∞)
            </div>
            <p>
              Backward Euler finite differences solve a constant-section 1D
              spanwise model with prescribed root and tip. The 3D blade is only
              a display projection.
            </p>
          </Panel>
          <Panel title="Benchmark">
            <div className="equation">uₜ = 0.4 uₓₓ</div>
            <p>
              x,t ∈ [0,1], u(x,0)=sin(πx), u(0,t)=u(1,t)=0. Analytic reference:
              exp(−0.4π²t)sin(πx). All quantities dimensionless.
            </p>
          </Panel>
        </>
      );
      break;
    case "pinn":
      body = (
        <>
          <Panel
            title="PINN architecture and losses"
            sub="Small CPU preset: 50 epochs · 2×24 tanh · 64 collocation points"
          >
            <Inputs section="pinn" {...{ config, setConfig }} />
            <label className="field space-top">
              <span>Optional supervised benchmark dataset</span>
              <select
                value={datasetId}
                onChange={(e) => setDatasetId(e.target.value)}
              >
                <option value="">None · physics-only</option>
                {datasets
                  .filter((d) => d.kind === "benchmark")
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </label>
            <div className="actions space-top">
              <button className="btn primary" onClick={() => go("training")}>
                Open training <ArrowRight size={16} />
              </button>
              <button
                className="btn ghost"
                onClick={() =>
                  setConfig({
                    ...config,
                    pinn: {
                      ...defaults.pinn,
                      epochs: 1000,
                      layers: 3,
                      learning_rate: 0.001,
                      width: 64,
                      collocation: 512,
                    },
                  })
                }
              >
                Research preset
              </button>
            </div>
          </Panel>
          <Notice>
            Automatic differentiation computes the PDE residual. Initial and
            boundary losses use independently sampled points. Evaluation uses a
            regular comparison grid. Set a positive data loss weight and select
            a benchmark dataset for supervised training.
          </Notice>
        </>
      );
      break;
    case "training":
      body = (
        <>
          <Panel
            title="Train a blade PINN"
            sub="Learn heat transfer from the physics equation, the initial temperature and the two fixed ends."
          >
            <p>
              {config.blade.root} K root · {config.blade.hot_tip} K tip ·{" "}
              {config.blade.duration} seconds · {config.pinn.epochs} epochs
            </p>
            <details>
              <summary>Network settings and loss weights</summary>
              <Inputs section="pinn" {...{ config, setConfig }} />
            </details>
            <button
              className="btn primary"
              disabled={!projectId || !online}
              onClick={() => submit("blade_train")}
            >
              <Play size={16} /> Train blade PINN
            </button>
          </Panel>
          <Panel
            title="Saved checkpoint inference"
            sub="Weights loaded from a completed run; blade inputs must match"
          >
            <label className="field">
              <span>Checkpoint</span>
              {trained?.kind === "blade_train" && !bladeMatches && (
                <small>
                  Blade settings changed. Restore the training inputs or train
                  again.
                </small>
              )}
              <select
                value={checkpoint}
                onChange={(e) => setCheckpoint(e.target.value)}
              >
                <option value="">Select trained model</option>
                {currentRuns
                  .filter(
                    (r) =>
                      r.status === "completed" && r.kind.endsWith("_train"),
                  )
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.kind} · {r.id.slice(0, 8)}
                    </option>
                  ))}
              </select>
            </label>
            <div className="actions space-top">
              <button
                className="btn ghost"
                disabled={!bladeMatches}
                onClick={() => submit("blade_inference")}
              >
                Blade inference
              </button>
              {trained?.kind === "benchmark_train" && (
                <button
                  className="btn ghost"
                  onClick={() => submit("benchmark_inference")}
                >
                  Example inference
                </button>
              )}
            </div>
          </Panel>
          <details className="optional">
            <summary>Optional · Train on the example heat equation</summary>
            <p>This normalized dataset is separate from the blade model.</p>
            <button
              className="btn ghost"
              disabled={!projectId}
              onClick={() => prepareBenchmark(false)}
            >
              Prepare example
            </button>{" "}
            <button
              className="btn primary"
              disabled={
                !projectId || (!datasetId && config.pinn.data_weight > 0)
              }
              onClick={() => submit("benchmark_train")}
            >
              Train example
            </button>
          </details>
          <Panel title="Training monitor" action={runPicker}>
            {runDetails}
            {selected?.kind.endsWith("_train") && (
              <LossChart events={lossEvents} />
            )}
            {selected?.status === "completed" &&
              selected.kind.endsWith("_train") && (
                <button className="btn ghost" onClick={() => go("validation")}>
                  See validation
                </button>
              )}
          </Panel>
        </>
      );
      break;
    case "simulation":
      body = (
        <Studio
          key={projectId}
          config={config}
          setConfig={setConfig}
          runs={currentRuns}
          save={() => submit("blade_simulation")}
          enabled={online && !!projectId}
          analyze={() => go("validation")}
          manage={() => go("projects")}
        />
      );
      break;
    case "results":
    case "validation":
      if (!availableRuns.length) {
        body = <Scores />;
        break;
      }
      body = (
        <>
          {matrices.length === 3 && <Scores matrices={matrices} />}
          <Panel title={pageNames[page]} action={runPicker}>
            {runDetails}
            {field && (
              <>
                <p>
                  {field.method} · {field.provenance}
                </p>
                <Plot field={field} />
                <div className="actions">
                  {["prediction", "reference", "error"].map((c) => (
                    <button
                      className="btn ghost compact"
                      key={c}
                      onClick={() => setComponent(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </>
            )}
          </Panel>
          {matrices.length === 3 && (
            <div className="grid three">
              {matrices.map((m) => {
                const reference = matrices[1].values.flat(),
                  prediction = matrices[0].values.flat(),
                  range =
                    m.component === "error"
                      ? ([0, Math.max(...m.values.flat())] as [number, number])
                      : ([
                          Math.min(...reference, ...prediction),
                          Math.max(...reference, ...prediction),
                        ] as [number, number]);
                return (
                  <Panel
                    key={m.component}
                    title={`${m.component} · ${m.units}`}
                  >
                    <Heatmap matrix={m} range={range} />
                    <small>Time ↑ · position → · fixed comparison range</small>
                  </Panel>
                );
              })}
            </div>
          )}
          {matrices.length === 3 && (
            <Panel title="Matching time-slice comparison">
              <TimeSlice
                prediction={matrices[0]}
                reference={matrices[1]}
                frame={frame}
              />
              <input
                type="range"
                aria-label="Comparison time frame"
                min="0"
                max={matrices[0].time.length - 1}
                value={Math.min(frame, matrices[0].time.length - 1)}
                onChange={(e) => setFrame(Number(e.target.value))}
              />
            </Panel>
          )}
          {selected?.kind.startsWith("blade") && <BladeViewer field={field} />}{" "}
          {exports}
        </>
      );
      break;
    case "history":
      body = (
        <Panel title="Persisted run history">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Run</th>
                  <th>Kind</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{r.id.slice(0, 8)}</td>
                    <td>{r.kind}</td>
                    <td>{r.status}</td>
                    <td>{new Date(r.created_at).toLocaleString()}</td>
                    <td>
                      <button
                        className="btn ghost compact"
                        onClick={() => {
                          setSelectedId(r.id);
                          go("results");
                        }}
                      >
                        Reopen
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      );
      break;
    case "scenarios":
      body = (
        <>
          <Panel title="Compare stored runs" action={runPicker}>
            <p>
              Select two completed runs. The API checks project, domain, units
              and blade configuration before comparison.
            </p>
            <label className="field">
              <span>Comparison run</span>
              <select
                value={compareId}
                onChange={(e) => {
                  setCompareId(e.target.value);
                  setComparison(null);
                }}
              >
                <option value="">Select second run</option>
                {currentRuns
                  .filter(
                    (r) => r.status === "completed" && r.id !== selected?.id,
                  )
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.kind} · {r.id.slice(0, 8)}
                    </option>
                  ))}
              </select>
            </label>
            <div className="actions space-top">
              <button
                className="btn primary"
                disabled={!selected || !compareId}
                onClick={async () => {
                  try {
                    setComparison(
                      await api(`/runs/${selected!.id}/compare/${compareId}`),
                    );
                    setMessage("Runs are compatible.");
                  } catch (e) {
                    setComparison(null);
                    setMessage((e as Error).message);
                  }
                }}
              >
                Compare
              </button>
            </div>
          </Panel>
          {comparison && (
            <div className="grid two">
              {[comparison.left, comparison.right].map((r) => (
                <Panel key={r.id} title={r.kind} sub={r.id}>
                  <dl>
                    {Object.entries(r.config.blade).map(([k, v]) => (
                      <Fragment key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </Fragment>
                    ))}
                    {Object.entries(r.metrics).map(([k, v]) => (
                      <Fragment key={k}>
                        <dt>{k}</dt>
                        <dd>{v === null ? "undefined" : String(v)}</dd>
                      </Fragment>
                    ))}
                  </dl>
                </Panel>
              ))}
            </div>
          )}
        </>
      );
      break;
    case "twin":
      body = (
        <>
          <Notice>
            Playback uses stored frames, not live telemetry. No sensor
            connection or asset-health claim.
          </Notice>
          <BladeViewer field={field} />
          {runPicker}
          {field && (
            <div className="scrubber">
              <button
                className="btn ghost"
                onClick={() => setPlaying(!playing)}
              >
                {playing ? "Pause" : "Play"}
              </button>
              <input
                type="range"
                min="0"
                max={field.frames - 1}
                value={frame}
                onChange={(e) => setFrame(Number(e.target.value))}
              />
              <span>{field.time.toFixed(2)}</span>
            </div>
          )}
        </>
      );
      break;
    case "reports":
      body = (
        <Panel
          title="Run exports"
          sub="Selected run, inputs, provenance and limitations"
        >
          {runPicker}
          {runDetails}
          {exports}
        </Panel>
      );
      break;
    case "docs":
      body = (
        <>
          <Panel title="Getting started">
            <ol className="docs-list">
              <li>Create a project or use the guided example.</li>
              <li>
                Prepare the benchmark dataset and train the benchmark PINN.
              </li>
              <li>
                Inspect the prediction, analytic reference, error and metrics.
              </li>
              <li>
                Run the blade numerical simulation; train the separate blade
                PINN if desired.
              </li>
              <li>Export the selected run’s CSV, JSON or PDF report.</li>
            </ol>
          </Panel>
          <Panel title="Interpretation">
            <p>
              The blade model has fixed endpoints, constant section and
              properties, and distributed convection. It omits fluid flow,
              stress, 3D conduction and measured sensor validation. Poor PINN
              convergence is shown honestly; numerical and trained fields remain
              distinct.
            </p>
          </Panel>
        </>
      );
      break;
    case "settings":
      body = (
        <Panel title="Preferences">
          <label className="field">
            <span>Appearance</span>
            <select value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </label>
          <p>
            Project data, runs and checkpoints are stored on the local API. Only
            appearance and selected project are browser preferences.
          </p>
          <button className="btn ghost" onClick={importLegacyDraft}>
            Import legacy browser configuration as draft
          </button>
        </Panel>
      );
      break;
  }
  return (
    <div className={page==="simulation"?"page cockpit":"page"}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">PINN WORKSPACE</div>
          <h1>{page==="validation"?"Model analysis":pageNames[page]}</h1>
          <small>
            {online ? "Connected" : "Local preview"} ·{" "}
            {page === "simulation"
              ? "Explore temperature from root to tip"
              : page === "validation"
                ? "Compare predictions with reference values"
                : page === "reports"
                  ? "Download files from a saved run"
                  : page === "datasets"
                    ? "Inspect data before training"
                    : "Thermal modelling"}
          </small>
        </div>
        {page==="simulation"&&<div className="labStatus"><i/>{online?"Connected":"Local preview"}</div>}
        {online && (
          <select
            className="project-switcher"
            aria-label="Current project"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">Select project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {error && page !== "simulation" && (
        <div className="notice" role="alert">
          {error}{" "}
          <button className="btn ghost compact" onClick={refresh}>
            Retry
          </button>
        </div>
      )}
      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}
      {!projectId && page !== "projects" && page !== "simulation" && (
        <Notice>
          {online ? (
            <button className="btn primary" onClick={() => go("projects")}>
              Create a project
            </button>
          ) : (
            "Start AeroTwin with START.cmd to use the backend."
          )}
        </Notice>
      )}
      {body}
    </div>
  );
}
