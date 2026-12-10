"""
Turn every GPS cluster folder in By Mural into a numbered mural (M0183, M0184 …) so it appears on the map.

    python tools\\number_clusters.py            shows what it will do, asks for Enter, then does it
    python tools\\number_clusters.py --dry-run  only shows and writes the list

A cluster folder is an unassigned By Mural folder whose name carries coordinates, e.g.
"2021-07-13 1735 (33.50040, 126.51145) (4 photos)", and that holds at least one photo with GPS.
Each becomes "M0### <name>" with a mural.json:
  - location: median of its photos' GPS ("photo GPS (median of n)")
  - name: the place from the folder name ("Dubaengi Alley"), else "Near M0182 Chipped Gray" when it sits
    close to a mural, else "Unnamed site, <region>"; always followed by the first date, e.g. "(2021-07-13)"
  - notes (private): where it came from, and that it has not yet been checked as one mural
  - every photo as an instance with date and GPS
Folders are numbered in date order. Writes _sort_logs\\number_clusters_<time>\\undo_number_clusters.ps1.
"""
import argparse, json, re, statistics, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import muralmap_lib as lib

ap = argparse.ArgumentParser()
ap.add_argument("--archive", default=r"M:\Jeju\Mural Map\By Mural")
ap.add_argument("--dry-run", action="store_true")
ap.add_argument("--yes", action="store_true", help="don't wait for Enter")
A = ap.parse_args()

ARCH = Path(A.archive)
LOGS = ARCH.parent / "_sort_logs"
MID_RE = re.compile(r"^M(\d{3,4}) ")
COORD_RE = re.compile(r"\(\s*(-?\d+\.\d+),\s*(-?\d+\.\d+)\)")
MEDIA = lib.IMG_EXT | {".mp4", ".mov", ".avi", ".mkv", ".mp3", ".wav", ".m4a", ".aac"}
TODAY = time.strftime("%Y-%m-%d")
NOISE = re.compile(r"^(unsorted.*|\d{3,4}\s*unsorted.*|\d{4} murals|\(\d+\)|\d+)$", re.I)


def place_label(name):
    s = re.sub(r"^\d{4}-\d\d-\d\d( \d{4})?( to (\d{4}-)?\d\d-\d\d)?\s*", "", name)
    s = COORD_RE.sub("", s)
    s = re.sub(r"\(\d+ photos?\)\s*(\d+)?\s*$", "", s)
    near = re.findall(r"M\d{3,4}", s[s.find("near "):]) if "near " in s else []
    s = re.sub(r"\bnear M\d{3,4}(, M\d{3,4})*", "", s)
    s = re.sub(r"^\d{3,4}[a-z]?\s+", "", s.strip())                 # "628 Dubaengi Alley" -> "Dubaengi Alley"
    s = re.sub(r"\s+", " ", s).strip(" -,")
    if NOISE.match(s): s = ""
    return s, near


def main():
    if not ARCH.exists():
        sys.exit(f"Not found: {ARCH}")
    archive = lib.load_archive(ARCH)
    names_by_id = {mid: rec.get("name") or mid for mid, (_, rec) in archive.items()}
    if any(len(mid) == 4 for mid in archive):
        sys.exit("Mural folders are still numbered M###. Run ingest-execute.bat first.")
    nums = [int(MID_RE.match(f.name)[1]) for f in ARCH.iterdir() if f.is_dir() and MID_RE.match(f.name)]
    nxt = max(nums) + 1 if nums else 1

    todo, skipped = [], []
    for f in sorted(ARCH.iterdir(), key=lambda x: x.name):
        if not f.is_dir() or MID_RE.match(f.name) or f.name.startswith("_") or not COORD_RE.search(f.name):
            continue
        files = sorted(p for p in f.iterdir() if p.is_file() and p.suffix.lower() in MEDIA
                       and p.name.lower() not in lib.SKIP_FILES)
        insts, pts = [], []
        for p in files:
            when, gps = lib.read_exif(p) if p.suffix.lower() in lib.IMG_EXT else (None, None)
            kind, year = lib.classify_file(p.name)
            if when: year = int(when[:4])
            inst = {"file": p.name, "kind": kind, "year": year}
            if when: inst["captured"] = when
            if gps: inst["gps"] = list(gps); pts.append(gps)
            inst["note"] = f"from GPS cluster folder on {TODAY}"
            insts.append(inst)
        if not pts:
            skipped.append(f.name); continue
        lat, lon = lib.median_point(pts)
        if lib.region(lat, lon) == "Outside Jeju":
            skipped.append(f.name + "  (outside Jeju)"); continue
        label, near = place_label(f.name)
        dates = sorted(i["captured"][:10] for i in insts if i.get("captured"))
        first = dates[0] if dates else ""
        if label:
            base = label
        elif near:
            base = f"Near {near[0]} {names_by_id.get(near[0], '')}".strip()
        else:
            base = f"Unnamed site, {lib.region(lat, lon)}"
        name = f"{base} ({first})" if first else base
        spread = max(lib.dist_m((lat, lon), p) for p in pts)
        todo.append({"folder": f, "name": name, "lat": lat, "lon": lon, "insts": insts, "n_gps": len(pts),
                     "near": near, "spread": spread, "years": sorted({d[:4] for d in dates})})

    # date order (folder names start with the first date)
    plan = []
    for t in todo:
        mid = f"M{nxt:04d}"; nxt += 1
        new = ARCH / lib.safe_folder_name(f"{mid} {t['name']}")
        plan.append((mid, t, new))

    run = LOGS / f"number_clusters_{time.strftime('%Y%m%d_%H%M%S')}"
    run.mkdir(parents=True, exist_ok=True)
    with open(run / "list.tsv", "w", encoding="utf-8-sig") as fh:
        fh.write("id\tnew folder\told folder\tphotos\twith GPS\tspread m\tyears\tnear\n")
        for mid, t, new in plan:
            fh.write(f"{mid}\t{new.name}\t{t['folder'].name}\t{len(t['insts'])}\t{t['n_gps']}\t{t['spread']:.0f}\t"
                     f"{' '.join(t['years'])}\t{', '.join(t['near'])}\n")
        for s in skipped:
            fh.write(f"\t\t{s}\t\t0\t\t\tskipped: no GPS photo\n" if "outside" not in s else f"\t\t{s}\t\t\t\t\tskipped: outside Jeju\n")
    print(f"{len(plan)} cluster folders -> murals {plan[0][0] if plan else '-'} … {plan[-1][0] if plan else '-'} "
          f"({sum(len(t['insts']) for _, t, _ in plan)} photos). Skipped: {len(skipped)}.")
    for mid, t, new in plan[:8]:
        print(f"  {t['folder'].name}\n    -> {new.name}")
    print(f"Full list: {run / 'list.tsv'}")
    clash = [new for _, _, new in plan if new.exists()]
    if clash:
        sys.exit(f"{len(clash)} target folder(s) already exist, e.g. {clash[0]}. Nothing changed.")
    if A.dry_run or not plan:
        return
    if not A.yes:
        input(f"\nPress Enter to number these {len(plan)} folders (or close this window to stop) ")

    undo = ["# Undo for number_clusters run " + run.name, "$ErrorActionPreference = 'Continue'"]
    q = lambda s: "'" + str(s).replace("'", "''") + "'"
    done = 0
    try:
        for mid, t, new in plan:
            t["folder"].rename(new)
            undo.append(f"Remove-Item -LiteralPath {q(new / 'mural.json')}")
            undo.append(f"Move-Item -LiteralPath {q(new)} -Destination {q(t['folder'])}")
            rec = lib.new_record(mid, t["name"], t["lat"], t["lon"], f"photo GPS (median of {t['n_gps']})",
                                 f"set when numbered from a GPS cluster on {TODAY}")
            note = (f"Auto-numbered on {TODAY} from GPS cluster folder '{t['folder'].name}': {len(t['insts'])} files, "
                    f"GPS points within {t['spread']:.0f} m of the centre. Not yet checked whether this is one mural, "
                    f"several, or none.")
            if t["near"]:
                note += " Within 25 m of " + ", ".join(f"{m} {names_by_id.get(m, '')}" for m in t["near"]) + "."
            rec["notes"] = note
            rec["instances"] = t["insts"]
            lib.save_record(new, rec)
            done += 1
    finally:
        (run / "undo_number_clusters.ps1").write_text(
            "\n".join(undo[:2] + _reverse_pairs(undo[2:])) + "\n",
            encoding="utf-8-sig")
        print(f"\nNumbered {done} of {len(plan)}. Undo script: {run / 'undo_number_clusters.ps1'}")
    print("Next: run build-all.bat so their photos get web copies and the murals appear on the map.")


def _reverse_pairs(lines):
    """Undo lines were appended per folder as (remove mural.json, move back); undo folders newest first."""
    pairs = [lines[i:i + 2] for i in range(0, len(lines), 2)]
    return [l for p in reversed(pairs) for l in p]


if __name__ == "__main__":
    main()
