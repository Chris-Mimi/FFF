"""List title, id and length of every video in a YouTube playlist (public/unlisted)."""
import json
import re
import sys
import urllib.request

pid = sys.argv[1]
req = urllib.request.Request(
    f"https://www.youtube.com/playlist?list={pid}&hl=en",
    headers={"User-Agent": "Mozilla/5.0", "Accept-Language": "en", "Cookie": "SOCS=CAI"},
)
with urllib.request.urlopen(req, timeout=20) as r:
    print("status", r.status, r.geturl())
    html = r.read().decode("utf-8", "replace")
print("page title:", re.search(r"<title>(.*?)</title>", html, re.S).group(1))
m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
if not m:
    sys.exit("No playlist data in the page")
data = json.loads(m.group(1))
found = {}


def walk(o):
    if isinstance(o, dict):
        v = o.get("playlistVideoRenderer")
        if v and "videoId" in v:
            title = "".join(t["text"] for t in v["title"].get("runs", [])) or v["title"].get("simpleText")
            found[v["videoId"]] = (title, v.get("lengthText", {}).get("simpleText"))
        lv = o.get("lockupViewModel")
        if lv and "contentId" in lv:
            title = lv.get("metadata", {}).get("lockupMetadataViewModel", {}).get("title", {}).get("content")
            found.setdefault(lv["contentId"], (title, None))
        for x in o.values():
            walk(x)
    elif isinstance(o, list):
        for x in o:
            walk(x)


walk(data)
for a in data.get("alerts", []):
    print("ALERT", json.dumps(a)[:300])
print("videos:", len(found))
for vid, (title, length) in found.items():
    print(vid, "|", title, "|", length)
