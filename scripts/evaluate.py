"""Reproduce a fresh benchmark PINN evaluation in the local database."""
import argparse
import json
import uuid
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.db import Session, Project, Run, initialize
from backend.schemas import Config
from backend.worker import execute


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--epochs", type=int, default=50)
    args = parser.parse_args()
    config = Config(pinn={"epochs": args.epochs}).model_dump()
    initialize()
    with Session.begin() as db:
        project = Project(id=str(uuid.uuid4()), name="Reproducible benchmark evaluation")
        db.add(project)
        run = Run(id=str(uuid.uuid4()), project_id=project.id, kind="benchmark_train", config=json.dumps(config), status="running")
        db.add(run)
        run_id = run.id
    execute(run_id)
    with Session() as db:
        result = db.get(Run, run_id)
        print(json.dumps({"run_id": run_id, "status": result.status, "metrics": json.loads(result.metrics)}, indent=2))


if __name__ == "__main__":
    main()
