"""
Muralmap build step.

Reads every  By Mural\\M###*\\mural.json, makes web-size copies of the photos (and of each
folder's cover, folder.jpg), and writes the one data file the site reads:  site\\data\\murals.json.
Originals are only read, never changed.

Usage (Windows, from the muralmap folder):
    python tools\\build_site.py                         all murals (first full run takes a while)
    python tools\\build_site.py --only M002,M005        just these
    python tools\\build_site.py --covers-only           cover image per mural, no photo sets (fast)

Options:
    --archive            path to the "By Mural" folder (default: M:\\Jeju\\Mural Map\\By Mural)
    --site               path to the site folder (default: the "site" folder next to tools)
    --include-reference  also publish street-view / Naver captures (off by default; see README, Rights)
    --refresh-catalog    add image files found in a mural folder but missing from its mural.json
Before building, any edits made on the live site (site\\data\\edits\\M###.json) are applied to the
matching mural.json and the edit file is removed, so the mural.json files stay the source of truth.
Needs: Pillow  (pip install pillow)
"""
import argparse, json, re, sys
from pathlib import Path
from PIL import Image, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parent))
import muralmap_lib as lib

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser()
ap.add_argument("--archive", default=r"M:\Jeju\Mural Map\By Mural")
ap.add_argument("--site", default=str(HERE.parent / "site"))
ap.add_argument("--only", default="")
ap.add_argument("--include-reference", action="store_true")
ap.add_argument("--refresh-catalog", action="store_true")
ap.add_argument("--covers-only", action="store_true")
a = ap.parse_args()
SITE = Path(a.site)
ONLY = {x.strip().upper() for x in a.only.split(",") if x.strip()}

def derive(src, out_dir, stem):
    targets = {k: out_dir / f"{stem}-{k}.webp" for k in lib.SIZES}
    if all(p.exists() and p.stat().st_mtime >= src.stat().st_mtime for p in targets.values()):
        return False
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")      # fix rotation; EXIF is not copied
        for k, edge in lib.SIZES.items():
            c = im.copy(); c.thumbnail((edge, edge), Image.LANCZOS)
            c.save(targets[k], "WEBP", quality=80, method=4)
    return True

archive = lib.load_archive(a.archive)

# 1. apply edits made on the live site, oldest first (splits and removals move files on M:)
import archive_ops
edits_dir = SITE / "data" / "edits"
if edits_dir.exists():
    queued = []
    for ef in sorted(edits_dir.glob("M*.json")):
        for n, body in enumerate(json.loads(ef.read_text(encoding="utf-8"))):
            queued.append((body.get("edited_on_live_site") or "", ef.stem, n, body, ef))
    left = {ef: [] for *_, ef in queued}
    for _, mid, _, body, ef in sorted(queued, key=lambda q: q[:3]):
        op = body.get("op")
        try:
            if op == "split":
                r = archive_ops.split(a.archive, SITE, mid, body)
                print(f"{mid}: split {len(r['moved'])} file(s) off into {r['mural']} (from the live site)")
            elif op == "restore":
                archive_ops.restore(a.archive, mid)
                print(f"{mid}: restored (from the live site)")
            elif op == "remove":
                r = archive_ops.remove(a.archive, mid)
                print(f"{mid}: removed (from the live site); folder now in {r['folder']}")
            elif mid in (archive := lib.load_archive(a.archive)):
                folder, rec = archive[mid]
                lib.apply_edit(rec, body)
                lib.save_record(folder, rec)
                print(f"{mid}: applied an edit from the live site")
            else:
                raise ValueError(f"no mural {mid} on this drive")
        except Exception as e:
            left[ef].append(body); print(f"!! {mid}: couldn't apply a live-site {op or 'edit'}: {e}  (left in the queue)")
    for ef, bodies in left.items():                   # keep only what couldn't be applied
        if bodies: ef.write_text(json.dumps(bodies, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        else: ef.unlink()
    archive = lib.load_archive(a.archive)

# 2. images + public records
murals, problems, made = [], [], 0
prev = {}
if (SITE / "data" / "murals.json").exists():
    prev = {m["id"]: m for m in lib.read_site_data(SITE)["murals"]}
import time as _time


def build_one(mid, folder, rec):
    """Web copies + public entry for one mural. Returns the entry (or None)."""
    global made
    if ONLY and mid not in ONLY:
        return prev.get(mid)                                  # keep what was already built
    out_dir = SITE / "img" / mid
    out_dir.mkdir(parents=True, exist_ok=True)
    if (folder / "folder.jpg").exists():
        made += derive(folder / "folder.jpg", out_dir, "cover")
    if a.refresh_catalog:
        listed = {i["file"] for i in rec["instances"]}
        new = sorted(p.name for p in folder.iterdir() if p.is_file() and p.suffix.lower() in lib.IMG_EXT
                     and p.name.lower() != "folder.jpg" and p.name not in listed)
        for f in new:
            kind, year = lib.classify_file(f)                   # year from the name, if it has one
            when, gps = lib.read_exif(folder / f)               # date and GPS from the photo itself (Canon etc.)
            if when: year = int(when[:4])
            inst = {"file": f, "kind": kind, "year": year}
            if when: inst["captured"] = when
            if gps: inst["gps"] = list(gps)
            inst["note"] = "added by --refresh-catalog; check kind" + ("" if year else " and year (no date found)")
            rec["instances"].append(inst)
        if new:
            lib.save_record(folder, rec); print(f"{mid}: added {len(new)} new file(s) to mural.json")
    if not a.covers_only:
        publish = {"photo"} | ({"reference"} if a.include_reference else set())
        for i in rec["instances"]:
            if i["kind"] not in publish or i.get("duplicate_of"):
                continue
            src = folder / i["file"]
            if not src.exists():
                problems.append(f"{mid}: missing {i['file']}"); continue
            try:
                made += derive(src, out_dir, lib.stem_for(i["file"]))
            except OSError:
                raise                                          # drive trouble: retried below
            except Exception as e:
                problems.append(f"{mid}: {i['file']}: {e}")
    return lib.public_record(mid, rec, SITE, a.include_reference)


total = len(archive)
for n, (mid, (folder, rec)) in enumerate(archive.items(), 1):
    entry = None
    for attempt in range(8):
        try:
            entry = build_one(mid, folder, rec)
            break
        except OSError as e:                                   # e.g. the external drive dropping out for a moment
            if attempt == 7:
                problems.append(f"{mid}: gave up after repeated drive errors: {e}")
                entry = prev.get(mid)
                break
            print(f"{mid}: drive error ({e}); waiting 15 s and retrying …", flush=True)
            _time.sleep(15)
    if entry:
        murals.append(entry)
    if n % 25 == 0 or n == total:
        print(f"  {n}/{total} murals done, {made} images made", flush=True)

murals.sort(key=lambda m: m["id"])
lib.write_site_data(SITE, murals, {"built_at": lib.now_iso(), "include_reference": a.include_reference})
print(f"\n{len(murals)} murals in site\\data\\murals.json "
      f"({sum(1 for m in murals if m['lat'] is not None)} on the map); {made} images (re)made")
if problems:
    print(f"{len(problems)} problem(s):"); [print("  " + p) for p in problems[:50]]
