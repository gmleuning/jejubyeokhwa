"""
Attach Canon photos (which carry no GPS) to the mural where you were at the time.

For each Canon photo still in an unassigned folder in By Mural, find the GPS-tagged photo already in a
mural that was taken closest in time (within --window minutes, default 15). The Canon photo moves into the
nearest such mural's folder and is added to its mural.json (when two murals are about equally close, the
nearer one still wins).

Canon photos with no GPS photo within the window become new murals with no location, one per visit:
shots with no gap longer than --visit-gap minutes (default 10) between them form one visit.

    python tools\\attach_by_time.py            report only: _sort_logs\\attach_by_time_<time>.md
    python tools\\attach_by_time.py --apply    move the files (writes an undo script to _sort_logs)

Ambiguous cases (two murals about equally close in time) and photos with nothing within the window are
left where they are and listed in the report.
"""
import argparse, bisect, json, re, shutil, sys, time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import muralmap_lib as lib

ap = argparse.ArgumentParser()
ap.add_argument("--archive", default=r"M:\Jeju\Mural Map\By Mural")
ap.add_argument("--window", type=float, default=15, help="minutes")
ap.add_argument("--visit-gap", type=float, default=10, help="minutes")
ap.add_argument("--apply", action="store_true", help="old mode: move files into mural folders on M:")
ap.add_argument("--to-site", action="store_true",
                help="site is the archive: leave M: as it is, make web copies and write site_additions.json for publish_additions.py")
a = ap.parse_args()
ARCH = Path(a.archive); LOGS = ARCH.parent / "_sort_logs"; LOGS.mkdir(exist_ok=True)
WIN = a.window * 60
stamp = time.strftime("%Y%m%d_%H%M%S"); today = time.strftime("%Y-%m-%d")
ps = lambda s: "'" + str(s).replace("'", "''") + "'"
T = lambda s: datetime.strptime(s, "%Y-%m-%d %H:%M:%S").timestamp()

def make_of(p):
    try:
        from PIL import Image
        with Image.open(p) as im:
            return str(im.getexif().get(0x010F) or "").strip("\x00 ")
    except Exception:
        return ""

# 1. anchors: GPS-tagged photos already in murals, by capture time
archive = lib.load_archive(ARCH)
anchors = []                                   # (epoch, mural id, file)
for mid, (folder, rec) in archive.items():
    for i in rec.get("instances", []):
        if i.get("gps") and i.get("captured") and not i.get("duplicate_of"):
            try: anchors.append((T(i["captured"]), mid, i["file"]))
            except ValueError: pass
if a.to_site:
    # the live site's data decides which mural a phone photo belongs to now (after splits, merges, removals)
    site = json.loads((Path(__file__).resolve().parent.parent / "site" / "data" / "murals.json").read_text(encoding="utf-8"))
    where = {(ph["f"], ph.get("date")): m["id"] for m in site["murals"] for ph in m["photos"]}
    where_f = {}
    for (f_, d_), mid_ in where.items(): where_f.setdefault(f_, mid_)
    anchors = [(t_, where.get((f_, datetime.fromtimestamp(t_).strftime("%Y-%m-%d"))) or where_f.get(f_), f_)
               for t_, _, f_ in anchors]
    anchors = [x for x in anchors if x[1]]
anchors.sort(); times = [x[0] for x in anchors]
print(f"{len(anchors)} GPS-tagged photos in {len(archive)} murals to match against")

# 2. Canon photos in unassigned folders
unassigned = [f for f in sorted(ARCH.iterdir()) if f.is_dir() and not re.match(r"M\d{3,4} ", f.name) and not f.name.startswith("_")]
plan, ambiguous, none_near, undated = [], [], [], []
print(f"reading capture times in {len(unassigned)} unassigned folders")
for k_f, f in enumerate(unassigned, 1):
    if k_f % 100 == 0 or k_f == len(unassigned): print(f"  {k_f}/{len(unassigned)} folders read, {len(plan)} to attach so far", flush=True)
    for p in sorted(f.iterdir()):
        if p.suffix.lower() not in lib.IMG_EXT or "canon" not in make_of(p).lower():
            continue
        when, gps = lib.read_exif(p)
        if gps:            # a Canon photo with real GPS is placed by the GPS tools, not here
            continue
        if not when:
            undated.append(p); continue
        t = T(when)
        lo, hi = bisect.bisect_left(times, t - WIN), bisect.bisect_right(times, t + WIN)
        best = {}
        for k in range(lo, hi):
            at, mid, af = anchors[k]
            dd = abs(at - t)
            if mid not in best or dd < best[mid][0]: best[mid] = (dd, af)
        if not best:
            none_near.append((p, when)); continue
        ranked = sorted(best.items(), key=lambda kv: kv[1][0])
        if len(ranked) > 1 and ranked[1][1][0] <= 2 * ranked[0][1][0] + 60:
            ambiguous.append((p, when, ranked[:2]))        # still goes to the nearer one (decision of 10 Dec 2026)
        mid, (dd, af) = ranked[0]
        plan.append((p, when, mid, dd, af))

# 2b. the rest: one new mural (no location) per visit
none_near.sort(key=lambda x: x[1])
visits = []
for p, when in none_near:
    if visits and T(when) - T(visits[-1][-1][1]) <= a.visit_gap * 60: visits[-1].append((p, when))
    else: visits.append([(p, when)])

# 3. report
rep = LOGS / f"attach_by_time_{stamp}.md"
by_mural = {}
for p, when, mid, dd, af in plan: by_mural.setdefault(mid, []).append((p, when, dd, af))
lines = [f"# Canon photos attached by time ({'applied' if a.apply else 'report only'}, window {a.window:g} min)", "",
         f"- To attach: **{len(plan)}** photos to {len(by_mural)} murals",
         f"- Of those, two murals were about equally close (went to the nearer): {len(ambiguous)}",
         f"- Nothing within {a.window:g} min: {len(none_near)} photos, made into **{len(visits)}** new murals with no location (one per visit)",
         f"- No capture time (left in place): {len(undated)}", "", "## To attach"]
for mid in sorted(by_mural):
    rows = by_mural[mid]
    lines.append(f"\n### {mid} {archive[mid][1].get('name', '')} ({len(rows)})")
    for p, when, dd, af in rows:
        lines.append(f"- {p.parent.name}\\{p.name}  {when}  ({dd/60:.1f} min from {af})")
lines.append("\n## New murals with no location (one per visit)")
for v in visits:
    lines.append(f"- {v[0][1]} to {v[-1][1][11:]}: {len(v)} photos ({v[0][0].parent.name} ...)")
lines.append("\n## Two murals about equally close (went to the nearer)")
for p, when, r in ambiguous:
    lines.append(f"- {p.parent.name}\\{p.name}  {when}: {r[0][0]} ({r[0][1][0]/60:.1f} min) or {r[1][0]} ({r[1][1][0]/60:.1f} min)")
lines.append(f"\n## Nothing within {a.window:g} minutes")
for p, when in none_near: lines.append(f"- {p.parent.name}\\{p.name}  {when}")
lines.append("\n## No capture time")
for p in undated: lines.append(f"- {p.parent.name}\\{p.name}")
rep.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"to attach {len(plan)} -> {len(by_mural)} murals (of which {len(ambiguous)} near-ties); "
      f"{len(none_near)} with nothing near -> {len(visits)} new murals; undated {len(undated)}")
print(f"report: {rep}")
if a.to_site:
    from PIL import Image, ImageOps
    site_dir = Path(__file__).resolve().parent.parent / "site"
    def web_copies(src, rel):
        out = {}
        for k, edge in lib.SIZES.items():
            dst = site_dir / f"{rel}-{k}.webp"; dst.parent.mkdir(parents=True, exist_ok=True)
            if not dst.exists():
                with Image.open(src) as im:
                    im.draft("RGB", (edge, edge))          # decode JPEGs at reduced size: much faster
                    im = ImageOps.exif_transpose(im).convert("RGB"); im.thumbnail((edge, edge), Image.LANCZOS)
                    im.save(dst, "WEBP", quality=80, method=4)
            out[k] = f"{rel}-{k}.webp"
        return out
    def photo(p, when, note):
        return {"f": p.name, "year": int(when[:4]), "date": when[:10], "kind": "photo", "caption": "", "credit": None,
                "src": f"{p.parent.name}\\{p.name}", "captured": when, "note": note}
    adds = {"made": stamp, "to_existing": [], "new_murals": []}
    total = len(plan) + sum(len(v) for v in visits); done = 0
    for p, when, mid, dd, af in plan:
        ph = photo(p, when, f"Canon, no GPS: {dd/60:.1f} min from {af}")
        ph.update({k: v for k, v in zip(("t", "d"), web_copies(p, f"img/{mid}/{lib.stem_for(p.name)}_{when[:10].replace('-', '')}").values())})
        adds["to_existing"].append({"mural": mid, "anchor": af, "photo": ph}); done += 1
        if done % 50 == 0: print(f"  web copies {done}/{total}", flush=True)
    for v in visits:
        key = v[0][1][:16].replace("-", "").replace(" ", "-").replace(":", "")
        photos = []
        for p, when in v:
            ph = photo(p, when, "Canon, no GPS photo within the window")
            ph.update({k: x for k, x in zip(("t", "d"), web_copies(p, f"img/visits/{key}/{lib.stem_for(p.name)}").values())})
            photos.append(ph); done += 1
            if done % 50 == 0: print(f"  web copies {done}/{total}", flush=True)
        adds["new_murals"].append({"name": f"Unnamed visit, location unknown ({v[0][1][:16]})", "photos": photos})
    out = LOGS / f"site_additions_{stamp}.json"
    out.write_text(json.dumps(adds, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"web copies made; additions written to {out}")
    sys.exit()
if not a.apply:
    sys.exit()

# 4. apply
undo_lines = [f"# --- {stamp}: attach Canon photos by time (run newest undo first)"]
bdir = LOGS / "mural_json_backups"; bdir.mkdir(exist_ok=True)
moved_from = set()
with open(LOGS / "sortdesk_journal.tsv", "a", encoding="utf-8") as jf:
    for mid, rows in by_mural.items():
        folder, rec = archive[mid]
        backup = bdir / f"{mid}_{stamp}.json"; shutil.copy2(folder / "mural.json", backup)
        undo_lines.append(f"Copy-Item -LiteralPath {ps(backup)} -Destination {ps(folder / 'mural.json')} -Force")
        listed = {i["file"] for i in rec.get("instances", [])}
        for p, when, dd, af in rows:
            d = folder / p.name
            if d.exists() or p.name in listed:
                print(f"  skipped {p.name}: a file of that name is already in {mid}"); continue
            shutil.move(str(p), str(d)); moved_from.add(p.parent)
            undo_lines.append(f"Move-Item -LiteralPath {ps(d)} -Destination {ps(p)}")
            jf.write(f"{stamp}\t{p}\t{d}\t{mid} (Canon, by time)\n")
            rec.setdefault("instances", []).append({"file": p.name, "kind": "photo", "year": int(when[:4]), "captured": when,
                "note": f"Canon, no GPS: attached by time, {dd/60:.1f} min from {af} ({p.parent.name}, {today})"})
        rec["edited_at"] = lib.now_iso()
        lib.save_record(folder, rec)
    for n, v in enumerate(visits, 1):
        mid = lib.next_mural_id(ARCH)
        name = f"Unnamed visit, location unknown ({v[0][1][:16]})"
        folder = ARCH / f"{mid} {lib.safe_folder_name(name)}"; folder.mkdir()
        rec = lib.new_record(mid, name)
        rec["notes"] = f"Canon photos with no GPS photo within {a.window:g} minutes; grouped by visit on {today}."
        for p, when in v:
            d = folder / p.name
            if d.exists(): continue
            shutil.move(str(p), str(d)); moved_from.add(p.parent)
            undo_lines.append(f"Move-Item -LiteralPath {ps(d)} -Destination {ps(p)}")
            jf.write(f"{stamp}\t{p}\t{d}\t{mid} (new, Canon visit)\n")
            rec["instances"].append({"file": p.name, "kind": "photo", "year": int(when[:4]), "captured": when,
                                     "note": f"Canon, no GPS ({p.parent.name}, {today})"})
        lib.save_record(folder, rec)
        undo_lines.append(f"Remove-Item -LiteralPath {ps(folder / 'mural.json')}")
        undo_lines.append(f"Remove-Item -LiteralPath {ps(folder)}")
        if n % 50 == 0: print(f"  {n}/{len(visits)} new murals made", flush=True)
# emptied source folders: park their cover leftovers and remove them
for src in sorted(moved_from):
    if any(q.suffix.lower() in lib.IMG_EXT | {".mp4", ".mov", ".m4a", ".wav", ".mp3"} for q in src.iterdir()):
        continue
    park = LOGS / "emptied_folders" / src.name; park.mkdir(parents=True, exist_ok=True)
    for q in list(src.iterdir()):
        shutil.move(str(q), str(park / q.name))
        undo_lines.append(f"Move-Item -LiteralPath {ps(park / q.name)} -Destination {ps(q)}")
    src.rmdir()
    undo_lines.insert(1, f"New-Item -ItemType Directory -Path {ps(src)} -Force | Out-Null")
undo = LOGS / f"undo_attach_by_time_{stamp}.ps1"
undo.write_text("\n".join(undo_lines) + "\n", encoding="utf-8-sig")
print(f"done. undo: {undo}")
