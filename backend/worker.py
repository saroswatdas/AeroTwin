"""Single bounded worker process. Atomic queued claim and recoverable durable states."""
import json
import os
import threading
import hashlib
from pathlib import Path
import subprocess
import sys
import time
import uuid
import numpy as np
import pandas as pd
import torch
from sqlalchemy import select, update
from .db import Session, Run, Dataset, Event, ARTIFACTS, HEARTBEAT, initialize
from .science import blade_solve, metrics
from .pinn import train, predict, network


def event(run_id, payload):
    HEARTBEAT.write_text(str(time.time()))
    with Session.begin() as db:
        db.add(Event(run_id=run_id, payload=json.dumps(payload)))
        run = db.get(Run, run_id)
        run.progress = json.dumps(payload)


def canceled(run_id):
    with Session() as db:
        return bool(db.get(Run, run_id).cancel_requested)


def execute(run_id):
    with Session() as db:
        run = db.get(Run, run_id)
        kind, config = run.kind, json.loads(run.config)
    folder = ARTIFACTS / run_id
    folder.mkdir(exist_ok=True)
    try:
        if kind == "blade_simulation":
            x, t, field = blade_solve(config["blade"])
            np.savez(folder / "field.npz", x=x, t=t, prediction=field)
            result = {"min": float(field.min()), "max": float(field.max()), "samples": int(field.size)}
            event(run_id, {"step": "solver_complete", "frames": len(t)})
        else:
            if kind.endswith("_train"):
                supervised = None
                if config["pinn"].get("data_weight", 0):
                    with Session() as db:
                        dataset = db.get(Dataset, config["dataset_id"])
                        if not dataset or dataset.project_id != run.project_id:
                            raise ValueError("Training dataset is unavailable")
                        if hashlib.sha256(Path(dataset.path).read_bytes()).hexdigest() != config["data_version"]:
                            raise ValueError("Training dataset changed after run submission")
                        frame = pd.read_csv(dataset.path, usecols=["x", "time", "temperature"])
                    frame = frame[(frame.x > 0) & (frame.x < 1)]
                    supervised = (torch.tensor(frame[["x", "time"]].to_numpy(), dtype=torch.float32),
                                  torch.tensor(frame[["temperature"]].to_numpy(), dtype=torch.float32))
                model, history = train(config, kind, lambda p: event(run_id, p), lambda: canceled(run_id), supervised)
                if model is None:
                    with Session.begin() as db:
                        db.get(Run, run_id).status = "canceled"
                    event(run_id, {"status": "canceled"})
                    return
                torch.save(model.state_dict(), folder / "weights.pt")
                (folder / "loss.json").write_text(json.dumps(history))
            else:
                source = config["checkpoint_run_id"]
                with Session() as db:
                    original = db.get(Run, source)
                    if not original or original.status != "completed" or original.project_id != run.project_id:
                        raise ValueError("Checkpoint unavailable for this project")
                    trained = json.loads(original.config)
                train_kind = "benchmark_train" if kind == "benchmark_inference" else "blade_train"
                if original.kind != train_kind or (train_kind == "blade_train" and trained["blade"] != config["blade"]):
                    raise ValueError("Checkpoint configuration differs; retrain for these blade inputs")
                p = trained["pinn"]
                model = network(p["layers"], p["width"])
                model.load_state_dict(torch.load(ARTIFACTS / source / "weights.pt", map_location="cpu", weights_only=True))
            x, t, pred, ref = predict(model, "benchmark_train" if kind.startswith("benchmark") else "blade_train", config)
            np.savez(folder / "field.npz", x=x, t=t, prediction=pred, reference=ref, error=np.abs(pred-ref))
            result = metrics(pred, ref)
            result.update({"device": "cpu", "parameters": sum(p.numel() for p in model.parameters()),
                           "seed": config["pinn"]["seed"], "data_version": config.get("data_version"),
                           "reference": "analytic heat equation" if kind.startswith("benchmark") else "implicit 1D finite difference"})
        with Session.begin() as db:
            current = db.get(Run, run_id)
            current.metrics = json.dumps(result)
            current.status = "canceled" if current.cancel_requested else "completed"
            status = current.status
        event(run_id, {"status": status, "metrics": result})
    except Exception as exc:
        with Session.begin() as db:
            current = db.get(Run, run_id)
            current.status, current.error = "failed", str(exc)
        event(run_id, {"status": "failed", "error": str(exc)})


def work(once=False):
    initialize()
    lock = HEARTBEAT.parent / "worker.lock"
    if lock.exists():
        try:
            old_pid = int(lock.read_text())
            if sys.platform == "win32":
                listing = subprocess.run(["tasklist", "/FI", f"PID eq {old_pid}", "/FO", "CSV"], capture_output=True, text=True, timeout=5).stdout
                alive = f'"{old_pid}"' in listing
            else:
                try:
                    os.kill(old_pid, 0)
                    alive = True
                except ProcessLookupError:
                    alive = False
            if alive and HEARTBEAT.exists() and time.time() - float(HEARTBEAT.read_text()) < 5:
                raise RuntimeError("Worker already active")
        except (ValueError, OSError):
            pass
        lock.unlink(missing_ok=True)
    lock.write_text(str(os.getpid()))
    stop_heartbeat = threading.Event()
    def heartbeat_loop():
        while not stop_heartbeat.is_set():
            HEARTBEAT.write_text(str(time.time()))
            stop_heartbeat.wait(1)
    heartbeat_thread = threading.Thread(target=heartbeat_loop, daemon=True)
    heartbeat_thread.start()
    with Session.begin() as db:
        db.execute(update(Run).where(Run.status == "running").values(status="queued", error="Recovered after worker restart"))
    try:
        while True:
            HEARTBEAT.write_text(str(time.time()))
            with Session.begin() as db:
                run = db.scalars(select(Run).where(Run.status == "queued").order_by(Run.created_at).limit(1)).first()
                run_id = run.id if run else None
                if run:
                    claimed = db.execute(update(Run).where(Run.id == run_id, Run.status == "queued").values(status="running"))
                    if not claimed.rowcount: run_id = None
            if run_id:
                event(run_id, {"status": "running"})
                execute(run_id)
            elif once:
                return
            else:
                time.sleep(0.5)
    finally:
        stop_heartbeat.set()
        heartbeat_thread.join(timeout=2)
        lock.unlink(missing_ok=True)
        HEARTBEAT.unlink(missing_ok=True)


if __name__ == "__main__":
    work()
