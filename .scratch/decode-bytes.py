import base64
import re
import urllib.parse
import urllib.request

q = "RBI banks India policy"
rss = "https://news.google.com/rss/search?q=" + urllib.parse.quote(q) + "&hl=en-IN&gl=IN&ceid=IN:en"
ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36"
xml = urllib.request.urlopen(urllib.request.Request(rss, headers={"User-Agent": ua}), timeout=20).read().decode("utf-8", "replace")
items = re.findall(r"<item>[\s\S]*?</item>", xml)
samples = []
for it in items:
    m = re.search(r"<link>([\s\S]*?)</link>", it)
    if not m:
        continue
    samples.append(m.group(1))
    if len(samples) >= 3:
        break

def strings(raw: bytes):
    out = []
    cur = []
    for b in raw:
        if 32 <= b < 127:
            cur.append(chr(b))
        else:
            if len(cur) >= 6:
                out.append("".join(cur))
            cur = []
    if len(cur) >= 6:
        out.append("".join(cur))
    return out

for link in samples:
    token = link.split("/articles/")[1].split("?")[0]
    pad = "=" * ((4 - len(token) % 4) % 4)
    raw = base64.urlsafe_b64decode(token + pad)
    print("LEN", len(raw), "HEAD", raw[:24].hex())
    print("STR", strings(raw)[:12])
    print("---")
