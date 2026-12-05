import json
import subprocess
import time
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
want = "538fae7"
deadline = time.time() + 180
last = None
while time.time() < deadline:
    runs = json.loads(urllib.request.urlopen(urllib.request.Request(
        "https://api.github.com/repos/amant03/trading_algo/actions/workflows/deploy.yml/runs?per_page=4",
        headers=h,
    ), timeout=30).read())
    hit = None
    for r in runs["workflow_runs"]:
        if r["head_sha"].startswith(want):
            hit = r
            break
    if hit:
        last = (hit["status"], hit["conclusion"], hit["html_url"])
        print(time.strftime("%H:%M:%S"), hit["status"], hit["conclusion"], hit["id"], flush=True)
        if hit["status"] == "completed":
            break
    else:
        print(time.strftime("%H:%M:%S"), "not queued yet", flush=True)
    time.sleep(15)
print("RESULT", last)
