import json
import re
import urllib.parse
import urllib.request

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36"

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as res:
        return res.read().decode("utf-8", "replace")

rss = "https://news.google.com/rss/search?q=" + urllib.parse.quote("RBI banks India policy") + "&hl=en-IN&gl=IN&ceid=IN:en"
xml = get(rss)
link = ""
for m in re.finditer(r"<link>(https://news.google.com/rss/articles/[^<]+)</link>", xml):
    if len(m.group(1)) > 500:
        link = m.group(1)
        break
article = link.split("/articles/")[1].split("?")[0]
html = get(link)
sg = re.search(r'data-n-a-sg="([^"]+)"', html).group(1)
ts = re.search(r'data-n-a-ts="([^"]+)"', html).group(1)
print("sg", sg, "ts", ts)
inner = (
    '["garturlreq",[["X","X",["X","X"],null,null,1,1,"IN:en",null,1,null,null,null,null,null,0,1],'
    f'"X","X",1,[1,1,1],1,1,null,0,0,null,0],"{article}",{ts},"{sg}"]'
)
payload = "f.req=" + urllib.parse.quote(json.dumps([[["Fbv4je", inner, None, "generic"]]]))
req = urllib.request.Request(
    "https://news.google.com/_/DotsSplashUi/data/batchexecute?rpcids=Fbv4je",
    data=payload.encode(),
    headers={"User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"},
)
try:
    with urllib.request.urlopen(req, timeout=20) as res:
        body = res.read().decode("utf-8", "replace")
        print("status", res.status, "len", len(body))
        print(body[:800])
except Exception as e:
    print(type(e).__name__, e)
    if hasattr(e, "read"):
        print(e.read()[:400])
