import json
import urllib.request

h = {"User-Agent": "kite", "Accept": "application/vnd.github+json"}
runs = json.loads(urllib.request.urlopen(urllib.request.Request(
    "https://api.github.com/repos/amant03/trading_algo/actions/workflows/deploy.yml/runs?per_page=6",
    headers=h,
), timeout=30).read())
for r in runs["workflow_runs"]:
    print("RUN", r["id"], r["status"], r["conclusion"], r["head_sha"][:8])
    jobs = json.loads(urllib.request.urlopen(urllib.request.Request(r["jobs_url"], headers=h), timeout=30).read())
    for job in jobs.get("jobs", []):
        url = job.get("check_run_url")
        if not url:
            continue
        ann = json.loads(urllib.request.urlopen(urllib.request.Request(url + "/annotations", headers=h), timeout=30).read())
        for a in ann:
            msg = (a.get("message") or "").replace("\n", " ")
            if a.get("annotation_level") in ("failure", "warning") and "Node.js 20" not in msg and "ubuntu-latest" not in msg:
                print(" ", a.get("annotation_level"), msg[:500])
