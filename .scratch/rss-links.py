import re
import urllib.parse
import urllib.request

q = "RBI banks India policy"
url = "https://news.google.com/rss/search?q=" + urllib.parse.quote(q) + "&hl=en-IN&gl=IN&ceid=IN:en"
ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36"
xml = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": ua}), timeout=20).read().decode("utf-8", "replace")
items = re.findall(r"<item>[\s\S]*?</item>", xml)
lens = []
for it in items:
    link = re.search(r"<link>([\s\S]*?)</link>", it)
    n = len(link.group(1)) if link else -1
    lens.append(n)
    if n > 500:
        title = re.search(r"<title>([\s\S]*?)</title>", it)
        src = re.search(r'<source url="([^"]+)"', it)
        print("LONG", n, "item", len(it), (title.group(1)[:80] if title else ""), src.group(1) if src else "")
print("count", len(items), "min", min(lens), "max", max(lens), "over500", sum(1 for n in lens if n > 500), "missing", sum(1 for n in lens if n < 0))
