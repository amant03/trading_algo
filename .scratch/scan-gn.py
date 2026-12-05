import re
import urllib.parse
import urllib.request

q = "RBI banks India policy"
rss = "https://news.google.com/rss/search?q=" + urllib.parse.quote(q) + "&hl=en-IN&gl=IN&ceid=IN:en"
ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36"
xml = urllib.request.urlopen(urllib.request.Request(rss, headers={"User-Agent": ua}), timeout=20).read().decode("utf-8", "replace")
link = re.search(r"<link>(https://news.google.com/rss/articles/[^<]+)</link>", xml).group(1)
html = urllib.request.urlopen(urllib.request.Request(link, headers={"User-Agent": ua}), timeout=20).read().decode("utf-8", "replace")
for key in ["data-n-a-sg", "data-n-a-ts", "batchexecute", "Fbv4je", "signature", "garturl", "moneycontrol", "canonical"]:
    print(key, html.lower().count(key.lower()))
# print nearby snippets
for m in re.finditer(r".{40}data-n-a-sg.{80}", html):
    print("SNIP", m.group(0)[:160])
    break
for m in re.finditer(r".{20}Fbv4je.{40}", html):
    print("FB", m.group(0)[:100])
    break
open(r".scratch/gn.html", "w", encoding="utf-8").write(html)
print("html bytes", len(html))
