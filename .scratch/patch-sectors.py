import json
from datetime import datetime, timezone

path = r"frontend/public/sectors.json"
with open(path, encoding="utf-8") as f:
    data = json.load(f)

fix = {"sector": "Food Delivery", "industry": "Food Delivery / Quick Commerce"}
for sym in ("ETERNAL", "SWIGGY"):
    prev = data["sectors"].get(sym)
    print(sym, "before", prev)
    data["sectors"][sym] = dict(fix)
    print(sym, "after", data["sectors"][sym])

data["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
with open(path, "w", encoding="utf-8", newline="\n") as f:
    json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
print("updatedAt", data["updatedAt"], "count", data["count"])
