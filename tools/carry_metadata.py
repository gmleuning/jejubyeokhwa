r"""
Copy each photo's full capture time and GPS from the mural.json files on M: into the site's data
(site\data\murals.json on GitHub), so the site keeps them without M:. Retries if the site is edited meanwhile.

    python tools\carry_metadata.py [--archive "M:\Jeju\Mural Map\By Mural"]
"""
import argparse, json, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import muralmap_lib as lib

ap = argparse.ArgumentParser(); ap.add_argument("--archive", default=r"M:\Jeju\Mural Map\By Mural"); a = ap.parse_args()
ROOT = Path(__file__).resolve().parent.parent; DATA = ROOT / "site" / "data"
git = lambda *x: subprocess.run(["git", *x], cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
meta = {}                                          # (file, day) -> {captured, gps}
for f in sorted(Path(a.archive).glob("*/mural.json")) + sorted((Path(a.archive).parent / lib.REMOVED_DIR).glob("*/mural.json")):
    try: rec = json.loads(f.read_text(encoding="utf-8"))
    except Exception: continue
    for i in rec.get("instances", []):
        m = {k: i[k] for k in ("captured", "gps") if i.get(k)}
        if m: meta[(i["file"], (i.get("captured") or "")[:10] or None)] = m; meta.setdefault((i["file"], "*"), m)
print(f"{len(meta)} photo records with time or GPS read from M:", flush=True)
def fill(photos):
    n = 0
    for p in photos:
        m = meta.get((p["f"], p.get("date"))) or meta.get((p["f"], "*"))
        if m and any(p.get(k) != v for k, v in m.items()): p.update(m); n += 1
    return n
for attempt in range(1, 6):
    git("fetch", "-q", "origin"); git("reset", "-q", "--hard", "origin/main")
    data = json.loads((DATA / "murals.json").read_text(encoding="utf-8"))
    n = sum(fill(m["photos"]) for m in data["murals"])
    (DATA / "murals.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    rp = DATA / "removed.json"
    if rp.exists():
        rem = json.loads(rp.read_text(encoding="utf-8"))
        n += sum(fill((r.get("entry") or {}).get("photos", [])) for r in rem)
        rp.write_text(json.dumps(rem, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total = sum(len(m["photos"]) for m in data["murals"])
    print(f"attempt {attempt}: capture time/GPS added to {n} photos ({total} photos on the site)", flush=True)
    git("add", "site/data")
    c = git("commit", "-q", "-m", f"Keep each photo's capture time and GPS in the site data ({n} photos)")
    if "nothing to commit" in (c.stdout + c.stderr): print("already up to date"); break
    if git("push", "-q", "origin", "main").returncode == 0: print("published"); break
    print("the live site was edited meanwhile; trying again", flush=True)
