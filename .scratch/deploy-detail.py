import json
import urllib.request

h = {"User-Agent": "kite", "Accept": "application/vnd.github+json"}
wanted = {
    "40075688737": "success 4fd34e5",
    "40075781498": "fail d166ee3",
    "40076344809": "fail 6d6d03c",
    "40076379012": "fail eb9a519",
}
runs = json.loads(urllib.request.urlopen(urllib.request.Request(
    "https://api.github.com/repos/amant03/trading_algo/actions/workflows/deploy.yml/runs?per_page=8",
    headers=h,
), timeout=30).read())
by_id = {str(r["id"]): r for r in runs["workflow_runs"]}
for rid, label in wanted.items():
    r = by_id.get(rid)
    print("====", label, "found" if r else "MISSING")
    if not r:
        continue
    jobs = json.loads(urllib.request.urlopen(urllib.request.Request(r["jobs_url"], headers=h), timeout=30).read())
    for job in jobs.get("jobs", []):
        print(" job", job["conclusion"])
        for s in job.get("steps", []):
            print(f"  step {s['number']} {s.get('conclusion')} {s['name']}")
        url = job.get("check_run_url")
        ann = json.loads(urllib.request.urlopen(urllib.request.Request(url + "/annotations", headers=h), timeout=30).read())
        for a in ann:
            msg = (a.get("message") or "").replace("\n", " | ")
            print(f"  ANN {a.get('annotation_level')} {a.get('path')}:{a.get('start_line')} {msg[:600]}")
