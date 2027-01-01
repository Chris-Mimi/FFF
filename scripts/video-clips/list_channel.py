"""List every public video on a YouTube channel's Videos and Shorts tabs. Read-only."""
import json
import re
import sys
import urllib.request

H = {"User-Agent": "Mozilla/5.0", "Accept-Language": "en", "Cookie": "SOCS=CAI"}


def fetch(url, body=None):
    h = dict(H)
    if body is not None:
        h["Content-Type"] = "application/json"
        body = json.dumps(body).encode()
    with urllib.request.urlopen(urllib.request.Request(url, data=body, headers=h), timeout=15) as r:
        return r.read().decode("utf-8", "replace")


def scan(o, found, tokens):
    if isinstance(o, dict):
        v = o.get("videoRenderer")
        if v and "videoId" in v:
            found.setdefault(v["videoId"], ("".join(t["text"] for t in v["title"].get("runs", [])),
                                            v.get("lengthText", {}).get("simpleText")))
        lv = o.get("lockupViewModel")
        if lv and "contentId" in lv:
            found.setdefault(lv["contentId"], (lv.get("metadata", {}).get("lockupMetadataViewModel", {})
                                               .get("title", {}).get("content"), None))
        s = o.get("shortsLockupViewModel")
        if s:
            m = re.search(r'"videoId": "([\w-]{11})"', json.dumps(s))
            if m:
                found.setdefault(m.group(1), (s.get("overlayMetadata", {}).get("primaryText", {}).get("content"), "Short"))
        c = o.get("continuationItemRenderer")
        if c:
            m = re.search(r'"token": "([^"]+)"', json.dumps(c))
            if m:
                tokens.append(m.group(1))
        for x in o.values():
            scan(x, found, tokens)
    elif isinstance(o, list):
        for x in o:
            scan(x, found, tokens)


for tab in ("videos", "shorts"):
    html = fetch(f"https://www.youtube.com/{sys.argv[1]}/{tab}?hl=en")
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
    if not m:
        print(tab, "-> no data in page")
        continue
    data = json.loads(m.group(1))
    sel = [t["tabRenderer"] for t in data.get("contents", {}).get("twoColumnBrowseResultsRenderer", {}).get("tabs", [])
           if t.get("tabRenderer", {}).get("selected")]
    title = sel[0].get("title") if sel else None
    if not title or title.lower() != tab:
        print(f"{tab}: no such tab on the channel (got {title})")
        continue
    ver = re.search(r'"INNERTUBE_CLIENT_VERSION":"([^"]+)"', html).group(1)
    found, tokens = {}, []
    scan(sel[0], found, tokens)
    pages = 1
    while tokens and pages < 20:
        token = tokens[-1]
        tokens = []
        before = len(found)
        res = json.loads(fetch("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false", {
            "context": {"client": {"clientName": "WEB", "clientVersion": ver, "hl": "en"}}, "continuation": token}))
        scan(res, found, tokens)
        pages += 1
        if len(found) == before:
            break
    print(f"{tab}: {len(found)} videos, {pages} page(s), more left: {bool(tokens)}")
    for vid, (t, length) in found.items():
        print(vid, "|", t, "|", length)
