import json
import subprocess
import time
from pathlib import Path

RUN = "46897492543"
URL = f"https://api.github.com/repos/amant03/trading_algo/actions/runs/{RUN}/jobs?per_page=20"
OUT = Path(__file__).resolve().parent / "run-jobs.json"

for attempt in range(80):
    proc = subprocess.run(
        ["curl.exe", "-sS", "-H", "Accept: application/vnd.github+json", "-H", "User-Agent: concall-check", URL],
        capture_output=True,
        text=True,
        check=False,
    )
    try:
        data = json.loads(proc.stdout)
    except json.JSONDecodeError:
        print("PARSE_FAIL", proc.stdout[:200], flush=True)
        time.sleep(30)
        continue
    OUT.write_text(proc.stdout)
    jobs = data.get("jobs") or []
    if not jobs:
        print("NO_JOBS", attempt, flush=True)
        time.sleep(20)
        continue
    done = True
    for job in jobs:
        print(f"JOB {job['id']} {job['status']} {job.get('conclusion')}", flush=True)
        current = None
        for step in job.get("steps") or []:
            if step["status"] == "in_progress":
                current = step["name"]
            if step["name"] in ("Read the next batch of concalls", "Publish concall files", "Pre-stage concall store and universe"):
                print("STEP", step["name"], step["status"], step.get("conclusion"), flush=True)
        if current:
            print("NOW", current, flush=True)
        if job["status"] not in ("completed",):
            done = False
    if done:
        print("RUN_DONE", flush=True)
        break
    time.sleep(45)
else:
    print("WATCH_TIMEOUT", flush=True)
