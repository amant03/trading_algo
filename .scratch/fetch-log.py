import subprocess
import zipfile
from io import BytesIO
from pathlib import Path

JOB = "143638335583"
scratch = Path(__file__).resolve().parent
cred = subprocess.run(
    ["git", "credential", "fill"],
    input="protocol=https\nhost=github.com\n\n",
    text=True,
    capture_output=True,
    check=False,
)
token = next((line.split("=", 1)[1] for line in cred.stdout.splitlines() if line.startswith("password=")), None)
if not token:
    raise SystemExit("no token")
auth = scratch / "gh-auth.txt"
headers = scratch / "log-headers.txt"
auth.write_text(
    'header = "Authorization: Bearer %s"\n'
    'header = "Accept: application/vnd.github+json"\n'
    'header = "User-Agent: concall-check"\n' % token
)
try:
    subprocess.run(
        [
            "curl.exe", "-sS", "-D", str(headers), "-o", "NUL",
            "--config", str(auth),
            f"https://api.github.com/repos/amant03/trading_algo/actions/jobs/{JOB}/logs",
        ],
        check=False,
    )
    location = ""
    for line in headers.read_text(encoding="utf-8", errors="replace").splitlines():
        if line.lower().startswith("location:"):
            location = line.split(":", 1)[1].strip()
    print("location", "yes" if location else "no")
    if not location:
        print(headers.read_text(encoding="utf-8", errors="replace")[:500])
        raise SystemExit(1)
    raw_path = scratch / "job-log.bin"
    subprocess.run(["curl.exe", "-sS", "-L", "-o", str(raw_path), location], check=False)
    blob_bytes = raw_path.read_bytes()
    print("bytes", len(blob_bytes), "head", blob_bytes[:80])
    out = scratch / "concall-run-log.txt"
    if blob_bytes[:2] != b"PK":
        out.write_bytes(blob_bytes)
        print("plain", out, out.stat().st_size)
    else:
        zf = zipfile.ZipFile(BytesIO(blob_bytes))
        chunks = []
        for name in zf.namelist():
            text = zf.read(name).decode("utf-8", errors="replace")
            chunks.append(f"\n===== {name} =====\n")
            chunks.append(text)
        out.write_text("".join(chunks), encoding="utf-8")
        print("files", zf.namelist())
        print("wrote", out, "chars", out.stat().st_size)
finally:
    auth.unlink(missing_ok=True)
    headers.unlink(missing_ok=True)
