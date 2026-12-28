"""Serve the local workspace in one console and stop only processes started here."""
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:5173/"


def main():
    os.chdir(ROOT)
    for port in (8000, 5173):
        with socket.socket() as probe:
            if probe.connect_ex(("127.0.0.1", port)) == 0:
                raise SystemExit(f"Port {port} is occupied. Stop the existing server first.")
    os.environ.setdefault("OMP_NUM_THREADS", "2")
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
    children = []
    try:
        for args, cwd in [
            ([sys.executable, "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", "8000"], ROOT),
            ([sys.executable, "-m", "backend.worker"], ROOT),
            (["node", "node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", "5173", "--strictPort"], ROOT / "frontend"),
        ]:
            children.append(subprocess.Popen(args, cwd=cwd))
        deadline = time.monotonic() + 90
        opened = False
        while True:
            if any(p.poll() is not None for p in children):
                raise SystemExit("A service stopped. Check its output above.")
            if not opened:
                if time.monotonic() > deadline:
                    raise SystemExit("Startup timed out. Check the worker and API logs above.")
                try:
                    with urllib.request.urlopen(URL + "api/v1/ready", timeout=2) as r:
                        if json.load(r)["worker"] == "ready":
                            opened = True
                            print("AeroTwin ready at", URL, "Press Ctrl+C to stop.", flush=True)
                            if not os.getenv("AEROTWIN_NO_BROWSER"):
                                webbrowser.open(URL)
                except (OSError, ValueError, KeyError):
                    pass
            time.sleep(1)
    except KeyboardInterrupt:
        print("Stopping AeroTwin.")
    finally:
        for p in reversed(children):
            if p.poll() is None:
                p.terminate()
        for p in children:
            try:
                p.wait(timeout=5)
            except subprocess.TimeoutExpired:
                p.kill()


if __name__ == "__main__":
    main()
