import json
import urllib.request

h = {"User-Agent": "kite", "Accept": "application/vnd.github+json"}
runs = json.loads(urllib.request.urlopen(urllib.request.Request(
    "https://api.github.com/repos/amant03/trading_algo/actions/workflows/deploy.yml/runs?per_page=20",
    headers=h,
), timeout=30).read())
for r in runs["workflow_runs"]:
    print(r["status"], r["conclusion"], r["head_sha"][:8], r["created_at"], r["display_title"][:70])
