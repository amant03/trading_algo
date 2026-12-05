import json
import subprocess
import urllib.request

cred = subprocess.run(
    ["git", "credential", "fill"],
    input="protocol=https\nhost=github.com\n\n",
    text=True,
    capture_output=True,
    check=False,
)
token = ""
for line in cred.stdout.splitlines():
    if line.startswith("password="):
        token = line.split("=", 1)[1].strip()
h = {"User-Agent": "kite", "Accept": "application/vnd.github+json"}
if token:
    h["Authorization"] = f"Bearer {token}"
runs = json.loads(urllib.request.urlopen(urllib.request.Request(
    "https://api.github.com/repos/amant03/trading_algo/actions/workflows/deploy.yml/runs?per_page=6",
    headers=h,
), timeout=30).read())
for r in runs["workflow_runs"]:
    print(r["status"], r["conclusion"], r["head_sha"][:8], r["created_at"], r["display_title"][:80])
    if r["conclusion"] not in ("success", None):
        jobs = json.loads(urllib.request.urlopen(urllib.request.Request(r["jobs_url"], headers=h), timeout=30).read())
        for job in jobs.get("jobs", []):
            url = job.get("check_run_url")
            if not url:
                continue
            ann = json.loads(urllib.request.urlopen(urllib.request.Request(url + "/annotations", headers=h), timeout=30).read())
            for a in ann:
                msg = (a.get("message") or "").replace("\n", " ")
                if a.get("annotation_level") == "failure" and "Node.js 20" not in msg and "ubuntu-latest" not in msg:
                    print(" ", msg[:300])
