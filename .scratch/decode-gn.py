import base64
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
        title = re.search(r"<title>([\s\S]*?)</title>", it).group(1)
        break
print("TITLE", title[:100])
token = link.split("/articles/")[1].split("?")[0]
pad = "=" * ((4 - len(token) % 4) % 4)
raw = base64.urlsafe_b64decode(token + pad)
text = raw.decode("latin1")
urls = re.findall(r"https?://[^\s\x00-\x1f\"']+", text)
print("decoded urls", urls[:8])
# also fetch html and find publisher links
req = urllib.request.Request(link, headers={"User-Agent": ua})
html = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "replace")
found = re.findall(r'https?://(?!news\.google|www\.google|www\.gstatic|fonts\.gstatic)[^\"\'\s<>]+', html)
print("html links", len(found))
for u in found[:15]:
    print(" ", u[:160])
