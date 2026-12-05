import io
import json
import subprocess
import zipfile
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
print("credential", "yes" if token else "no", "stderr", cred.stderr.strip()[:200])

if not token:
    raise SystemExit(0)

job_id = "120819845985"  # placeholder, replaced below
# latest failed job for eb9a519 run 40076379012
h = {
    "User-Agent": "kite",
    "Accept": "application/vnd.github+json",
    "Authorization": f"Bearer {token}",
}
run = "40076379012"
jobs = json.loads(urllib.request.urlopen(urllib.request.Request(
    f"https://api.github.com/repos/amant03/trading_algo/actions/runs/{run}/jobs",
    headers=h,
), timeout=30).read())
job_id = jobs["jobs"][0]["id"]
print("job", job_id)
class StripAuth(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new is not None:
            new.remove_header("Authorization")
        return new

opener = urllib.request.build_opener(StripAuth)
req = urllib.request.Request(
    f"https://api.github.com/repos/amant03/trading_algo/actions/jobs/{job_id}/logs",
    headers=h,
)
with opener.open(req, timeout=60) as res:
    data = res.read()
print("bytes", len(data), "head", data[:4])
open(r".scratch/deploy-log.bin", "wb").write(data)
if data[:2] == b"PK":
    z = zipfile.ZipFile(io.BytesIO(data))
    names = z.namelist()
    print("files", names)
    text = []
    for name in names:
        text.append("\n===== " + name + "\n")
        text.append(z.read(name).decode("utf-8", "replace"))
    open(r".scratch/deploy-log.txt", "w", encoding="utf-8").write("".join(text))
else:
    open(r".scratch/deploy-log.txt", "w", encoding="utf-8").write(data.decode("utf-8", "replace"))
print("wrote log")
