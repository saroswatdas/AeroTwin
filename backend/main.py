"""Local single-user AeroTwin API. Run a separate `python -m backend.worker`."""
import csv
import io
import json
import uuid
import time
import zipfile
import hashlib
from pathlib import Path
import numpy as np
import pandas as pd
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Response, Request
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, func
from sqlalchemy.orm import Session as DBSession
from reportlab.pdfgen import canvas
from .db import Session, Project, Configuration, Dataset, Material, Run, Event, ARTIFACTS, HEARTBEAT, initialize
from .schemas import ProjectIn, ProjectPatch, Config, RunIn, MaterialIn
from scripts.generate_heat_data import save as save_benchmark

initialize()
app = FastAPI(title="AeroTwin local API", version="1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_methods=["*"], allow_headers=["*"])


def db_session():
    with Session() as db:
        yield db


def project_or_404(db, project_id):
    p = db.get(Project, project_id)
    if not p:
        raise HTTPException(404, "Project not found")
    return p


def writable_project(db, project_id):
    p = project_or_404(db, project_id)
    if p.archived: raise HTTPException(409, "Project is archived; unarchive before editing or running")
    return p


def run_or_404(db, run_id):
    r = db.get(Run, run_id)
    if not r:
        raise HTTPException(404, "Run not found")
    return r


def project_data(p):
    return {"id": p.id, "name": p.name, "archived": p.archived, "created_at": p.created_at.isoformat()}


def run_data(r):
    return {"id": r.id, "project_id": r.project_id, "kind": r.kind, "status": r.status,
            "config": json.loads(r.config), "progress": json.loads(r.progress), "metrics": json.loads(r.metrics),
            "error": r.error, "created_at": r.created_at.isoformat(), "updated_at": r.updated_at.isoformat()}


@app.middleware("http")
async def request_id(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Request-ID"] = str(uuid.uuid4())
    return response


@app.get("/api/v1/health")
def health():
    return {"api": "ok"}


@app.get("/api/v1/ready")
def ready(db: DBSession = Depends(db_session)):
    db.execute(select(func.count(Project.id))).scalar()
    alive = HEARTBEAT.exists() and time.time() - float(HEARTBEAT.read_text()) < 5
    return {"api": "ok", "storage": "ok", "worker": "ready" if alive else "offline"}


@app.get("/api/v1/projects")
def projects(offset: int = 0, limit: int = 50, db: DBSession = Depends(db_session)):
    if offset < 0 or not 1 <= limit <= 100:
        raise HTTPException(422, "Invalid pagination")
    return {"items": [project_data(p) for p in db.scalars(select(Project).order_by(Project.created_at.desc()).offset(offset).limit(limit))],
            "total": db.scalar(select(func.count(Project.id)))}


@app.post("/api/v1/projects", status_code=201)
def create_project(body: ProjectIn, db: DBSession = Depends(db_session)):
    p = Project(id=str(uuid.uuid4()), name=body.name.strip())
    db.add(p); db.commit(); return project_data(p)


@app.get("/api/v1/projects/{project_id}")
def get_project(project_id: str, db: DBSession = Depends(db_session)):
    return project_data(project_or_404(db, project_id))


@app.patch("/api/v1/projects/{project_id}")
def patch_project(project_id: str, body: ProjectPatch, db: DBSession = Depends(db_session)):
    p = project_or_404(db, project_id)
    if body.name is not None: p.name = body.name.strip()
    if body.archived is not None: p.archived = body.archived
    db.commit(); return project_data(p)


@app.post("/api/v1/projects/{project_id}/duplicate", status_code=201)
def duplicate_project(project_id: str, db: DBSession = Depends(db_session)):
    source = project_or_404(db, project_id)
    p = Project(id=str(uuid.uuid4()), name=source.name + " copy")
    db.add(p); db.commit(); return project_data(p)


@app.delete("/api/v1/projects/{project_id}", status_code=204)
def delete_project(project_id: str, confirm: bool = False, db: DBSession = Depends(db_session)):
    p = project_or_404(db, project_id)
    if not confirm: raise HTTPException(400, "Pass confirm=true; dependent records must be removed separately")
    if db.scalar(select(func.count(Run.id)).where(Run.project_id == project_id)) or db.scalar(select(func.count(Dataset.id)).where(Dataset.project_id == project_id)):
        raise HTTPException(409, "Project has runs or datasets; archive instead")
    for c in db.scalars(select(Configuration).where(Configuration.project_id == project_id)):
        db.delete(c)
    for m in db.scalars(select(Material).where(Material.project_id == project_id)):
        db.delete(m)
    db.delete(p); db.commit()


@app.get("/api/v1/projects/{project_id}/configurations")
def configurations(project_id: str, db: DBSession = Depends(db_session)):
    project_or_404(db, project_id)
    return [{"id": c.id, "version": c.version, "config": json.loads(c.payload)} for c in db.scalars(select(Configuration).where(Configuration.project_id == project_id).order_by(Configuration.version.desc()))]


@app.post("/api/v1/projects/{project_id}/configurations", status_code=201)
def save_config(project_id: str, body: Config, db: DBSession = Depends(db_session)):
    writable_project(db, project_id)
    version = (db.scalar(select(func.max(Configuration.version)).where(Configuration.project_id == project_id)) or 0) + 1
    c = Configuration(id=str(uuid.uuid4()), project_id=project_id, version=version, payload=body.model_dump_json())
    db.add(c); db.commit(); return {"id": c.id, "version": version, "config": body}


@app.get("/api/v1/projects/{project_id}/materials")
def materials(project_id: str, db: DBSession = Depends(db_session)):
    project_or_404(db, project_id)
    return [{"id": m.id, "name": m.name, **json.loads(m.payload)} for m in db.scalars(select(Material).where(Material.project_id == project_id))]


@app.post("/api/v1/projects/{project_id}/materials", status_code=201)
def create_material(project_id: str, body: MaterialIn, db: DBSession = Depends(db_session)):
    writable_project(db, project_id)
    m = Material(id=str(uuid.uuid4()), project_id=project_id, name=body.name.strip(), payload=body.model_dump_json(exclude={"name"}))
    db.add(m); db.commit(); return {"id": m.id, **body.model_dump()}


@app.patch("/api/v1/materials/{material_id}")
def patch_material(material_id: str, body: MaterialIn, db: DBSession = Depends(db_session)):
    m = db.get(Material, material_id)
    if not m: raise HTTPException(404, "Material not found")
    writable_project(db, m.project_id)
    m.name, m.payload = body.name.strip(), body.model_dump_json(exclude={"name"})
    db.commit(); return {"id": m.id, **body.model_dump()}


@app.delete("/api/v1/materials/{material_id}", status_code=204)
def delete_material(material_id: str, db: DBSession = Depends(db_session)):
    m = db.get(Material, material_id)
    if not m: raise HTTPException(404, "Material not found")
    writable_project(db, m.project_id)
    db.delete(m); db.commit()


@app.get("/api/v1/capabilities")
def capabilities():
    return {"geometry": "procedural display mesh", "solvers": ["benchmark PINN", "1D implicit blade", "scaled blade PINN"],
            "external": {name: Path("datasets", name).exists() for name in ("agentfem", "unsteady-heat", "ls89")}}


@app.get("/api/v1/projects/{project_id}/geometry")
def geometry(project_id: str, db: DBSession = Depends(db_session)):
    project_or_404(db, project_id)
    return {"kind": "procedural display mesh", "computational_dimension": 1,
            "span_transform": "s/L = clamp((display_y - 0.25) / 2.85, 0, 1)",
            "platform_in_domain": False, "cad": False, "fem_mesh": False}


@app.get("/api/v1/projects/{project_id}/datasets")
def datasets(project_id: str, db: DBSession = Depends(db_session)):
    project_or_404(db, project_id)
    return [{"id": d.id, "name": d.name, "kind": d.kind, "summary": json.loads(d.summary)} for d in db.scalars(select(Dataset).where(Dataset.project_id == project_id))]


@app.post("/api/v1/projects/{project_id}/datasets/benchmark", status_code=201)
def benchmark_dataset(project_id: str, db: DBSession = Depends(db_session)):
    writable_project(db, project_id)
    existing = db.scalars(select(Dataset).where(Dataset.project_id == project_id, Dataset.kind == "benchmark")).first()
    if existing: return {"id": existing.id, "name": existing.name, "summary": json.loads(existing.summary)}
    frame = save_benchmark()
    d = Dataset(id=str(uuid.uuid4()), project_id=project_id, name="Analytic heat benchmark", kind="benchmark",
                path="datasets/deepxde/heat_eq_data.csv", summary=json.dumps({"rows": len(frame), "units": "dimensionless", "shape": [256, 201]}))
    db.add(d); db.commit(); return {"id": d.id, "name": d.name, "summary": json.loads(d.summary)}


@app.post("/api/v1/projects/{project_id}/datasets", status_code=201)
async def upload_dataset(project_id: str, file: UploadFile = File(...), db: DBSession = Depends(db_session)):
    writable_project(db, project_id)
    if not file.filename or not file.filename.lower().endswith((".csv", ".npz")):
        raise HTTPException(415, "Only CSV or numeric NPZ")
    data = await file.read(5_000_001)
    if len(data) > 5_000_000: raise HTTPException(413, "Maximum upload is 5 MB")
    kind = "csv" if file.filename.lower().endswith(".csv") else "npz"
    try:
        if kind == "csv":
            frame = pd.read_csv(io.BytesIO(data))
            if len(frame) > 200_000 or frame.empty: raise ValueError("Invalid row count")
            if len(frame.columns) > 100: raise ValueError("Too many columns")
            numeric = frame.select_dtypes(include=["number"])
            if numeric.empty or not np.isfinite(numeric.dropna().to_numpy()).all(): raise ValueError("At least one finite numeric column required")
            summary = {"rows": len(frame), "columns": list(frame.columns), "missing": frame.isna().sum().to_dict(),
                       "duplicates": int(frame.duplicated().sum()),
                       "numeric_ranges": {name: [float(numeric[name].min()), float(numeric[name].max())] for name in numeric.columns},
                       "histograms": {name: {"counts": np.histogram(numeric[name].dropna(), bins=10)[0].tolist(),
                                              "edges": np.histogram(numeric[name].dropna(), bins=10)[1].tolist()}
                                      for name in numeric.columns}}
        else:
            with zipfile.ZipFile(io.BytesIO(data)) as zip_data:
                if len(zip_data.infolist()) > 20 or sum(info.file_size for info in zip_data.infolist()) > 5_000_000:
                    raise ValueError("NPZ expansion limit exceeded")
            with np.load(io.BytesIO(data), allow_pickle=False) as archive:
                summary = {"arrays": {key: list(archive[key].shape) for key in archive.files}}
                if not all(np.issubdtype(archive[key].dtype, np.number) and archive[key].size <= 200_000 and np.isfinite(archive[key]).all() for key in archive.files):
                    raise ValueError("Only finite numeric arrays up to 200,000 elements")
    except Exception as exc:
        raise HTTPException(422, f"Invalid dataset: {exc}")
    identifier = str(uuid.uuid4())
    folder = ARTIFACTS / identifier; folder.mkdir()
    (folder / f"upload.{kind}").write_bytes(data)
    d = Dataset(id=identifier, project_id=project_id, name=Path(file.filename).name[:120], kind=kind,
                path=f"{identifier}/upload.{kind}", summary=json.dumps(summary))
    db.add(d); db.commit(); return {"id": identifier, "name": d.name, "summary": summary}


@app.get("/api/v1/datasets/{dataset_id}/summary")
def dataset_summary(dataset_id: str, db: DBSession = Depends(db_session)):
    d = db.get(Dataset, dataset_id)
    if not d: raise HTTPException(404, "Dataset not found")
    return json.loads(d.summary)


@app.get("/api/v1/datasets/{dataset_id}/preview")
def dataset_preview(dataset_id: str, db: DBSession = Depends(db_session)):
    d = db.get(Dataset, dataset_id)
    if not d: raise HTTPException(404, "Dataset not found")
    if d.kind == "npz": return json.loads(d.summary)
    path = Path(d.path) if d.kind == "benchmark" else ARTIFACTS / d.path
    return {"rows": pd.read_csv(path, nrows=20).to_dict(orient="records")}


@app.delete("/api/v1/datasets/{dataset_id}", status_code=204)
def delete_dataset(dataset_id: str, db: DBSession = Depends(db_session)):
    d = db.get(Dataset, dataset_id)
    if not d: raise HTTPException(404, "Dataset not found")
    writable_project(db, d.project_id)
    if any(json.loads(r.config).get('dataset_id') == dataset_id for r in db.scalars(select(Run).where(Run.project_id == d.project_id))):
        raise HTTPException(409, "Dataset is referenced by a saved run")
    db.delete(d); db.commit()


@app.post("/api/v1/projects/{project_id}/runs", status_code=202)
def create_run(project_id: str, body: RunIn, db: DBSession = Depends(db_session)):
    writable_project(db, project_id)
    config = body.config.model_dump()
    if body.config.pinn.data_weight:
        if body.kind != "benchmark_train" or not body.dataset_id:
            raise HTTPException(422, "Supervised loss requires a built-in benchmark dataset and benchmark training")
        dataset = db.get(Dataset, body.dataset_id)
        if not dataset or dataset.project_id != project_id or dataset.kind != "benchmark":
            raise HTTPException(422, "Select a compatible benchmark dataset in this project")
        config["dataset_id"] = dataset.id
        config["data_version"] = hashlib.sha256(Path(dataset.path).read_bytes()).hexdigest()
    if body.kind.endswith("inference"):
        if not body.checkpoint_run_id: raise HTTPException(422, "Select a checkpoint")
        config["checkpoint_run_id"] = body.checkpoint_run_id
    snapshot = json.dumps(config, sort_keys=True)
    active = db.scalars(select(Run).where(Run.project_id == project_id, Run.kind == body.kind,
                                           Run.status.in_(["queued", "running"]))).all()
    for existing in active:
        if json.dumps(json.loads(existing.config), sort_keys=True) == snapshot:
            return run_data(existing)
    r = Run(id=str(uuid.uuid4()), project_id=project_id, kind=body.kind, config=json.dumps(config))
    db.add(r); db.commit(); return run_data(r)


@app.get("/api/v1/projects/{project_id}/runs")
def list_runs(project_id: str, offset: int = 0, limit: int = 50, db: DBSession = Depends(db_session)):
    project_or_404(db, project_id)
    if offset < 0 or not 1 <= limit <= 100: raise HTTPException(422, "Invalid pagination")
    query = select(Run).where(Run.project_id == project_id).order_by(Run.created_at.desc()).offset(offset).limit(limit)
    return {"items": [run_data(r) for r in db.scalars(query)], "total": db.scalar(select(func.count(Run.id)).where(Run.project_id == project_id))}


@app.get("/api/v1/runs/{run_id}")
def get_run(run_id: str, db: DBSession = Depends(db_session)):
    return run_data(run_or_404(db, run_id))


@app.post("/api/v1/runs/{run_id}/cancel")
def cancel_run(run_id: str, db: DBSession = Depends(db_session)):
    r = run_or_404(db, run_id)
    if r.status not in ("queued", "running"): raise HTTPException(409, "Run is not active")
    r.cancel_requested = True
    if r.status == "queued": r.status = "canceled"
    db.commit(); return run_data(r)


@app.post("/api/v1/runs/{run_id}/retry", status_code=202)
def retry_run(run_id: str, db: DBSession = Depends(db_session)):
    old = run_or_404(db, run_id)
    if old.status not in ("failed", "canceled"): raise HTTPException(409, "Only failed/canceled runs can retry")
    r = Run(id=str(uuid.uuid4()), project_id=old.project_id, kind=old.kind, config=old.config)
    db.add(r); db.commit(); return run_data(r)


@app.get("/api/v1/runs/{run_id}/events")
def events(run_id: str, after: int = 0, db: DBSession = Depends(db_session)):
    run_or_404(db, run_id)
    return [{"id": e.id, "at": e.created_at.isoformat(), **json.loads(e.payload)} for e in db.scalars(select(Event).where(Event.run_id == run_id, Event.id > after).order_by(Event.id).limit(100))]


@app.get("/api/v1/runs/{run_id}/metrics")
def run_metrics(run_id: str, db: DBSession = Depends(db_session)):
    return json.loads(run_or_404(db, run_id).metrics)


def field_data(run_id, component, frame, db):
    r = run_or_404(db, run_id)
    path = ARTIFACTS / run_id / "field.npz"
    if r.status != "completed" or not path.exists(): raise HTTPException(409, "Field is not ready")
    with np.load(path, allow_pickle=False) as data:
        if component not in data.files: raise HTTPException(404, "Component unavailable")
        values = data[component]
        if frame < 0 or frame >= len(values): raise HTTPException(422, "Frame out of range")
        return {"run_id": run_id, "component": component, "frame": frame, "frames": len(values),
                "time": float(data["t"][frame]), "coordinates": data["x"].tolist(),
                "values": values[frame].tolist(), "shape": list(values.shape), "range": [float(values.min()), float(values.max())],
                "units": "dimensionless" if r.kind.startswith("benchmark") else "K",
                "method": "analytic reference" if component == "reference" and r.kind.startswith("benchmark") else
                          "1D implicit finite difference" if r.kind == "blade_simulation" else "PyTorch PINN" if component == "prediction" else "numerical reference or absolute error",
                "provenance": "1D spanwise model projected onto 3D geometry" if r.kind.startswith("blade") else "regular analytical comparison grid"}


@app.get("/api/v1/runs/{run_id}/fields")
def fields(run_id: str, component: str = "prediction", frame: int = 0, db: DBSession = Depends(db_session)):
    return field_data(run_id, component, frame, db)


@app.get("/api/v1/runs/{run_id}/matrix")
def matrix(run_id: str, component: str = "prediction", db: DBSession = Depends(db_session)):
    r = run_or_404(db, run_id)
    path = ARTIFACTS / run_id / "field.npz"
    if r.status != "completed" or not path.exists(): raise HTTPException(409, "Field is not ready")
    with np.load(path, allow_pickle=False) as data:
        if component not in data.files: raise HTTPException(404, "Component unavailable")
        values = data[component]
        return {"component": component, "x": data["x"].tolist(), "time": data["t"].tolist(),
                "values": values.tolist(), "shape": list(values.shape),
                "units": "dimensionless" if r.kind.startswith("benchmark") else "K"}


@app.get("/api/v1/runs/{run_id}/validation")
def validation(run_id: str, db: DBSession = Depends(db_session)):
    r = run_or_404(db, run_id)
    if r.status != "completed": raise HTTPException(409, "Run not completed")
    if not r.kind.endswith(("train", "inference")): raise HTTPException(409, "No reference comparison for this run")
    return {"run_id": r.id, "reference": "analytic heat equation" if r.kind.startswith("benchmark") else "implicit 1D finite difference",
            "evaluation_split": "Regular comparison grid. Where present, validation_ and test_ scores use separate benchmark time groups.",
            "metric_definitions": {"mae": "mean |prediction-reference|", "rmse": "sqrt(mean squared error)",
                                   "max_abs": "maximum absolute error", "relative_l2": "L2(error)/L2(reference), null if reference norm is zero"},
            "metrics": json.loads(r.metrics)}


@app.get("/api/v1/runs/{run_id}/compare/{other_id}")
def compare(run_id: str, other_id: str, db: DBSession = Depends(db_session)):
    a, b = run_or_404(db, run_id), run_or_404(db, other_id)
    if a.status != "completed" or b.status != "completed": raise HTTPException(409, "Both runs must be completed")
    if a.project_id != b.project_id: raise HTTPException(409, "Runs belong to different projects")
    if a.kind.split("_")[0] != b.kind.split("_")[0]: raise HTTPException(409, "Incompatible domains or units")
    if a.kind.startswith("blade") and json.loads(a.config)["blade"] != json.loads(b.config)["blade"]:
        raise HTTPException(409, "Blade configurations differ")
    return {"left": run_data(a), "right": run_data(b), "compatible": True}


@app.get("/api/v1/runs/{run_id}/artifacts")
def artifacts(run_id: str, db: DBSession = Depends(db_session)):
    r = run_or_404(db, run_id)
    return {"run_id": run_id, "available": [p.name for p in (ARTIFACTS / run_id).glob("*")] if r.status == "completed" else []}


@app.get("/api/v1/projects/{project_id}/models")
def models(project_id: str, db: DBSession = Depends(db_session)):
    project_or_404(db, project_id)
    return [run_data(r) for r in db.scalars(select(Run).where(Run.project_id == project_id, Run.status == "completed", Run.kind.in_(["benchmark_train", "blade_train"])))]


@app.get("/api/v1/runs/{run_id}/export/{format}")
def export(run_id: str, format: str, db: DBSession = Depends(db_session)):
    r = run_or_404(db, run_id)
    if r.status != "completed": raise HTTPException(409, "Run not completed")
    if format == "json": return run_data(r)
    if format == "csv":
        path = ARTIFACTS / run_id / "field.npz"
        if not path.exists(): raise HTTPException(404, "Field missing")
        with np.load(path, allow_pickle=False) as data:
            output = io.StringIO(); writer = csv.writer(output)
            writer.writerow(["time", "position", "prediction", "reference", "absolute_error"])
            for j, t in enumerate(data["t"]):
                for i, x in enumerate(data["x"]):
                    writer.writerow([float(t), float(x), float(data["prediction"][j,i]),
                                     float(data["reference"][j,i]) if "reference" in data else "",
                                     float(data["error"][j,i]) if "error" in data else ""])
        return Response(output.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="aerotwin-{run_id}.csv"'})
    if format == "pdf":
        output = io.BytesIO(); pdf = canvas.Canvas(output, pagesize=(595, 842))
        pdf.setFont("Helvetica-Bold", 18); pdf.drawString(50, 790, "AeroTwin experiment report")
        pdf.setFont("Helvetica", 10)
        lines = [f"Run ID: {r.id}", f"Project ID: {r.project_id}", f"Kind: {r.kind}", f"Created: {r.created_at.isoformat()}",
                 f"Status: {r.status}", "Method: " + ("1D implicit finite difference" if r.kind == "blade_simulation" else "PyTorch PINN training" if r.kind.endswith("train") else "PyTorch PINN checkpoint inference"),
                 "Blade outputs: 1D spanwise model projected onto 3D geometry" if r.kind.startswith("blade") else "Benchmark output: dimensionless analytic reference",
                 "See following pages for the full configuration and measured results.",
                 "Limitations: reduced-order geometry; no CFD, stress, or sensor validation."]
        for i, line in enumerate(lines): pdf.drawString(50, 755 - i * 24, line)
        path = ARTIFACTS / run_id / "field.npz"
        if path.exists():
            with np.load(path, allow_pickle=False) as data:
                curve = data["prediction"][-1]
                low, high = float(curve.min()), float(curve.max())
                pdf.setFont("Helvetica-Bold", 11)
                pdf.drawString(50, 470, "Final stored temperature profile")
                pdf.setStrokeColorRGB(0.1, 0.45, 0.62)
                pdf.line(70, 300, 510, 300)
                pdf.line(70, 300, 70, 450)
                shape = pdf.beginPath()
                for i, value in enumerate(curve):
                    x = 70 + 440 * i / (len(curve) - 1)
                    y = 305 + 135 * (float(value) - low) / (high - low or 1)
                    if i == 0: shape.moveTo(x, y)
                    else: shape.lineTo(x, y)
                pdf.drawPath(shape)
                pdf.setFont("Helvetica", 9)
                pdf.drawString(75, 282, f"span 0 to {float(data['x'][-1]):.3g} · {low:.3g} to {high:.3g} {'K' if r.kind.startswith('blade') else 'dimensionless'}")
        for title, items in [("Measured results", json.loads(r.metrics)), ("Run configuration", json.loads(r.config))]:
            pdf.showPage()
            pdf.setFont("Helvetica-Bold", 16)
            pdf.drawString(48, 790, title)
            pdf.setFont("Helvetica", 9)
            pdf.drawString(48, 768, f"AeroTwin   /   {r.id}")
            pdf.drawString(48, 749, "Validation selects the checkpoint. Test times are separate. Unprefixed errors use the comparison grid."
                           if "test_rmse" in items else "Saved values for this run")
            y = 720
            rows = []
            for key, value in items.items():
                if isinstance(value, dict):
                    rows.extend((key + "." + k, v) for k,v in value.items())
                else:
                    rows.append((key, value))
            for key, value in rows:
                if y < 45:
                    pdf.showPage()
                    pdf.setFont("Helvetica", 9)
                    y = 772
                pdf.drawString(48, y, key)
                pdf.drawString(202, y, str(value) if value is not None else "N/A")
                y -= 17
        pdf.save()
        return Response(output.getvalue(), media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="aerotwin-{run_id}.pdf"'})
    raise HTTPException(404, "Format must be csv, json or pdf")
