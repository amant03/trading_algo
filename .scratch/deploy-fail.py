import json
import urllib.request

HEADERS = {"User-Agent": "kite-debug", "Accept": "application/vnd.github+json"}


def get(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=45) as res:
        return json.loads(res.read().decode())


for run in ("40076163007", "40075781498"):
    print("====", run)
    j = get(f"https://api.github.com/repos/amant03/trading_algo/actions/runs/{run}/jobs?per_page=10")
    for job in j.get("jobs", []):
        print(job["conclusion"], job["name"])
        for s in job.get("steps", []):
            if s.get("conclusion") not in ("success", "skipped"):
                print(f"  {s['number']:3} {s.get('conclusion')} {s['name']}")
