import json
import subprocess
from pathlib import Path

scratch = Path(__file__).resolve().parent
workflow = __import__("sys").argv[1] if len(__import__("sys").argv) > 1 else "automation.yml"
cred = subprocess.run(
    ["git", "credential", "fill"],
    input="protocol=https\nhost=github.com\n\n",
    text=True,
    capture_output=True,
    check=False,
)
token = next(
    (line.split("=", 1)[1] for line in cred.stdout.splitlines() if line.startswith("password=")),
    None,
)
if not token:
    raise SystemExit(f"no token (git credential exit {cred.returncode})")

auth = scratch / "gh-auth.txt"
body = scratch / "gh-body.json"
auth.write_text(
    'header = "Authorization: Bearer %s"\n'
    'header = "Accept: application/vnd.github+json"\n'
    'header = "X-GitHub-Api-Version: 2022-11-28"\n' % token
)
body.write_text('{"ref":"main"}\n')
try:
    listed = subprocess.run(
        [
            "curl.exe",
            "-sS",
            "--config",
            str(auth),
            f"https://api.github.com/repos/amant03/trading_algo/actions/workflows/{workflow}/runs?per_page=3",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    data = json.loads(listed.stdout)
    runs = data.get("workflow_runs", [])
    for run in runs:
        print(run["id"], run["status"], run["conclusion"], run["head_sha"][:7], run["html_url"])
    active = [run for run in runs if run["status"] in ("queued", "in_progress", "waiting", "pending")]
    if active:
        print("SKIP dispatch, run active", active[0]["id"])
    else:
        dispatched = subprocess.run(
            [
                "curl.exe",
                "-sS",
                "-o",
                "NUL",
                "-w",
                "%{http_code}",
                "-X",
                "POST",
                "--config",
                str(auth),
                "--data-binary",
                "@" + str(body),
                f"https://api.github.com/repos/amant03/trading_algo/actions/workflows/{workflow}/dispatches",
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        print("dispatch", dispatched.stdout.strip())
        if dispatched.returncode != 0:
            print(dispatched.stderr[:400])
finally:
    auth.unlink(missing_ok=True)
