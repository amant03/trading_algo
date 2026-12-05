import json
import urllib.request

h = {"User-Agent": "kite", "Accept": "application/vnd.github+json"}
url = "https://api.github.com/repos/amant03/trading_algo/check-runs/120819845985"
cr = json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=30).read())
out = cr.get("output") or {}
text = out.get("text") or ""
open(r".scratch/deploy-text.txt", "w", encoding="utf-8").write(text)
print("text len", len(text))
print(text[:4000])
