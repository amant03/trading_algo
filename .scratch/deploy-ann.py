import json
import urllib.request

h = {"User-Agent": "kite", "Accept": "application/vnd.github+json"}
run = "40076163007"
j = json.loads(urllib.request.urlopen(urllib.request.Request(
    f"https://api.github.com/repos/amant03/trading_algo/actions/runs/{run}", headers=h,
), timeout=30).read())
print("check", j.get("check_suite_url"))
jobs = json.loads(urllib.request.urlopen(urllib.request.Request(
    f"https://api.github.com/repos/amant03/trading_algo/actions/runs/{run}/jobs", headers=h,
), timeout=30).read())
for job in jobs["jobs"]:
    print("job", job["id"], job.get("check_run_url"))
    url = job.get("check_run_url")
    if not url:
        continue
    cr = json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=30).read())
    print("output keys", (cr.get("output") or {}).keys())
    out = cr.get("output") or {}
    print("title", out.get("title"))
    summary = out.get("summary") or ""
    print(summary[:1500])
    ann = json.loads(urllib.request.urlopen(urllib.request.Request(url + "/annotations", headers=h), timeout=30).read())
    print("annotations", len(ann))
    for a in ann[:15]:
        print(a.get("annotation_level"), a.get("path"), a.get("message", "")[:300])
