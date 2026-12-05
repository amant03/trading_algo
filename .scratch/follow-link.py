import re
import urllib.parse
import urllib.request

q = "RBI banks India policy"
rss = "https://news.google.com/rss/search?q=" + urllib.parse.quote(q) + "&hl=en-IN&gl=IN&ceid=IN:en"
ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36"
xml = urllib.request.urlopen(urllib.request.Request(rss, headers={"User-Agent": ua}), timeout=20).read().decode("utf-8", "replace")
items = re.findall(r"<item>[\s\S]*?</item>", xml)
link = ""
for it in items:
    m = re.search(r"<link>([\s\S]*?)</link>", it)
    if m and len(m.group(1)) > 500:
        link = m.group(1)
        break
print("link", link[:120], "len", len(link))
req = urllib.request.Request(link, headers={"User-Agent": ua})
try:
    with urllib.request.urlopen(req, timeout=20) as res:
        print("final", res.geturl()[:180])
        print("status", res.status)
        body = res.read(500).decode("utf-8", "replace")
        print(body[:300].replace("\n", " "))
except Exception as e:
    print(type(e).__name__, e)
    if hasattr(e, "headers"):
        print("loc", e.headers.get("Location"))
