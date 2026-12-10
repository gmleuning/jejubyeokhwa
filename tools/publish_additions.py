r"""
Add photos prepared by attach_by_time.py --to-site to the live site's data, and push to GitHub.
The site's data on GitHub is the archive: this reads the newest copy, adds to it, and retries if the
site was edited meanwhile. Photos already on the site (same file name and date) are skipped.

    python tools\publish_additions.py M:\Jeju\Mural Map\_sort_logs\site_additions_<time>.json
"""
import json, subprocess, sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import muralmap_lib as lib

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "site" / "data"
adds = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
git = lambda *a: subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
now = datetime.now(timezone.utc).isoformat(timespec="seconds")

def tidy(m):
    m["photos"].sort(key=lambda p: (p.get("year") or 0, p.get("date") or "", p["f"]))
    m["years"] = sorted({p["year"] for p in m["photos"] if p.get("year")})
    m["photo_count"] = sum(1 for p in m["photos"] if p.get("kind") == "photo")
    m["edited_at"] = now

for attempt in range(1, 6):
    git("fetch", "-q", "origin"); r = git("reset", "-q", "--hard", "origin/main")
    data = json.loads((DATA / "murals.json").read_text(encoding="utf-8"))
    removed = json.loads((DATA / "removed.json").read_text(encoding="utf-8")) if (DATA / "removed.json").exists() else []
    by = {m["id"]: m for m in data["murals"]}
    seen = {(p["f"], p.get("date")) for m in data["murals"] for p in m["photos"]}
    seen |= {(p["f"], p.get("date")) for r_ in removed for p in (r_.get("entry") or {}).get("photos", [])}
    home = {p["f"]: m["id"] for m in data["murals"] for p in m["photos"]}
    added = new = skipped = 0; lost = []
    for x in adds["to_existing"]:
        ph = x["photo"]
        if (ph["f"], ph["date"]) in seen: skipped += 1; continue
        mid = x["mural"] if x["mural"] in by else home.get(x["anchor"])   # follow the anchor photo if its mural changed
        if not mid: lost.append(ph["src"]); continue
        by[mid]["photos"].append(ph); seen.add((ph["f"], ph["date"])); added += 1; tidy(by[mid])
    nums = [int(i[1:]) for i in [*by, *(r_["id"] for r_ in removed)] if i[1:].isdigit()]
    nxt = max(nums) + 1
    for nm in adds["new_murals"]:
        photos = [p for p in nm["photos"] if (p["f"], p["date"]) not in seen]
        if not photos: continue
        mid = f"M{nxt:04d}"; nxt += 1
        m = {"id": mid, "name": nm["name"], "name_ko": None, "lat": None, "lon": None, "region": "Location unknown",
             "status": "unknown", "artist": None, "description": "",
             "topics": {"mode": [], "distinction": [], "address": [], "signifiers": [], "tags": []},
             "topics_reviewed": False, "cover": {"t": photos[0]["t"], "d": photos[0]["d"]}, "photos": photos}
        tidy(m); data["murals"].append(m); by[mid] = m; new += 1
        seen |= {(p["f"], p["date"]) for p in photos}
    data["murals"].sort(key=lambda m: m["id"])
    (DATA / "murals.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"attempt {attempt}: {added} photos added to existing murals, {new} new murals, {skipped} already on the site"
          + (f", {len(lost)} whose mural no longer exists (left out)" if lost else ""), flush=True)
    git("add", "site/data/murals.json")
    c = git("commit", "-q", "-m", f"Add Canon photos from M: ({added} to existing murals, {new} new no-location murals)")
    if "nothing to commit" in (c.stdout + c.stderr): print("nothing new to publish"); break
    p = git("push", "-q", "origin", "main")
    if p.returncode == 0: print("published"); break
    print("the live site was edited meanwhile; trying again on top of those edits", flush=True)
else:
    print("!! could not publish after 5 attempts"); sys.exit(1)
if lost:
    print("left out (their mural was removed):"); [print("  " + s_) for s_ in lost]
