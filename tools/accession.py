"""
Accession: file everything in  M:\\Jeju\\Mural Map\\_inbox  into the mural folders, then rebuild those murals.

    python tools\\accession.py             shows the plan, waits for Enter, files, rebuilds the murals it touched
    python tools\\accession.py --dry-run   only shows the plan

Filename rules (the mural number is stripped from the name when the file is filed):

  Camera shots (Pixel, Canon, …): the original name, optionally with the mural number at the end
      PXL_20261210_034512345 M0003.jpg      -> M0003, filed as PXL_20261210_034512345.jpg
      IMG_4821 M0003.JPG                    -> M0003, filed as IMG_4821.JPG
      IMG_4822.JPG                          -> placed by its GPS (see below)
    The date and GPS are read from the photo's metadata. A photo with no date in its metadata or
    name is held back.

  Screengrabs: mural number (or coordinates), imagery date, source, optional caption after " - "
      M0003 2019-05 naver.png
      M0003 2019-05 naver - shows pre-paint wall.png
      33.30402,126.80990 2021 kakao.png
    Sources: naver, kakao, google (street-view references, credited) or screenshot (your own phone
    screenshot; kept in the record, not published).

  Placing files without a mural number: GPS (or coordinates) within 25 m of a located mural attaches
  to it; otherwise the points are grouped (25 m) and each group becomes a new numbered mural,
  "Unnamed site, <region> (<date>)". No number and no GPS: held back.

Held-back files stay in _inbox with the reason in  _inbox\\accession report.txt.
Every run writes a plan, a journal and an undo script to  _sort_logs\\accession_<time>\\.
"""
import argparse, hashlib, json, re, shutil, subprocess, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import muralmap_lib as lib

HERE = Path(__file__).resolve().parent
ap = argparse.ArgumentParser()
ap.add_argument("--root", default=r"M:\Jeju\Mural Map")
ap.add_argument("--site", default=str(HERE.parent / "site"))
ap.add_argument("--dry-run", action="store_true")
ap.add_argument("--yes", action="store_true", help="don't wait for Enter")
ap.add_argument("--no-build", action="store_true", help="don't rebuild the touched murals afterwards")
A = ap.parse_args()

ROOT = Path(A.root)
ARCH, INBOX, LOGS = ROOT / "By Mural", ROOT / "_inbox", ROOT / "_sort_logs"
REPORT = INBOX / "accession report.txt"
TODAY = time.strftime("%Y-%m-%d")
NEAR_M = 25          # attach to a mural within this distance
WARN_M = 200         # numbered photo whose GPS is farther than this from its mural: flagged in the plan

PICS = {".jpg", ".jpeg", ".png", ".webp"}
AV = {".mp4", ".mov", ".avi", ".mkv", ".mp3", ".wav", ".m4a", ".aac"}
UNREADABLE = {".heic": "HEIC can't be read by the build: export it as JPEG",
              ".cr2": "camera RAW: export a JPEG", ".cr3": "camera RAW: export a JPEG",
              ".dng": "camera RAW: export a JPEG", ".nef": "camera RAW: export a JPEG",
              ".arw": "camera RAW: export a JPEG"}
SOURCES = {"naver": ("reference", "Naver Map Roadview"), "kakao": ("reference", "Kakao Map Roadview"),
           "google": ("reference", "Google Street View"), "screenshot": ("screenshot", None)}

GRAB = re.compile(r"^(?:[Mm](\d{4})|(3[3-4]\.\d+)\s*,\s*(12[6-7]\.\d+))\s+((?:19|20)\d\d)(?:-(\d\d))?\s+"
                  r"(naver|kakao|google|screenshot)(?:\s+-\s+(.+))?$", re.I)
LOOKS_LIKE_GRAB = re.compile(r"^(?:[Mm]\d{4}|3[3-4]\.\d+\s*,)\s")
SUFFIX = re.compile(r"^(.*?)[ _-]+[Mm](\d{4})$")


def sha1(p):
    h = hashlib.sha1()
    with open(p, "rb") as fh:
        for b in iter(lambda: fh.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def parse(p):
    """-> dict describing the file, or (None, reason) to hold it back."""
    ext = p.suffix.lower()
    if ext in UNREADABLE:
        return None, UNREADABLE[ext]
    if ext not in PICS | AV:
        return None, f"not a photo, video or audio file ({ext or 'no extension'})"
    stem = p.stem.strip()
    g = GRAB.match(stem)
    if g:
        mnum, lat, lon, yr, mo, src, cap = g.groups()
        kind, credit = SOURCES[src.lower()]
        date = f"{yr}-{mo}" if mo else yr
        filed = f"{date} {src.lower()}" + (f" - {cap.strip()}" if cap else "") + p.suffix
        it = {"src": p, "filed": filed, "mid": f"M{mnum}" if mnum else None,
              "point": (float(lat), float(lon)) if lat else None, "point_from": "coordinates in filename",
              "inst": {"kind": kind, "year": int(yr)}}
        if kind == "reference":
            it["inst"]["imagery"] = date
            it["inst"]["credit"] = f"{credit}, imagery {date}"
        if cap:
            it["inst"]["caption"] = cap.strip()
        return it, None
    if LOOKS_LIKE_GRAB.match(stem):
        return None, ("starts like a screengrab but doesn't match "
                      "'M0003 2019-05 naver[ - caption]' (sources: naver, kakao, google, screenshot)")
    s = SUFFIX.match(stem)
    base, mnum = (s[1], s[2]) if s else (stem, None)
    filed = base + p.suffix
    kind, year = lib.classify_file(filed)
    when, gps = lib.read_exif(p) if ext in PICS else (None, None)
    if when:
        year = int(when[:4])
    if year is None:
        return None, "no capture date in the photo's metadata or its name"
    inst = {"kind": kind, "year": year}
    if when: inst["captured"] = when
    if gps: inst["gps"] = list(gps)
    return {"src": p, "filed": filed, "mid": f"M{mnum}" if mnum else None, "point": gps,
            "point_from": "photo GPS", "inst": inst}, None


def groups_of(items, dist):
    """Single-linkage grouping of items by their point."""
    left, out = list(items), []
    while left:
        g = [left.pop(0)]
        grew = True
        while grew:
            grew = False
            for it in left[:]:
                if any(lib.dist_m(it["point"], o["point"]) <= dist for o in g):
                    g.append(it); left.remove(it); grew = True
        out.append(g)
    return out


def main():
    if not ARCH.exists():
        sys.exit(f"Not found: {ARCH}")
    INBOX.mkdir(exist_ok=True)
    archive = lib.load_archive(ARCH)
    located = [(mid, (r["location"]["lat"], r["location"]["lon"])) for mid, (_, r) in archive.items()
               if (r.get("location") or {}).get("lat") is not None]

    files = sorted(p for p in INBOX.iterdir() if p.is_file() and p.name.lower() not in lib.SKIP_FILES
                   and p.suffix.lower() != ".txt" and not p.name.startswith("~"))
    held, ready, pending, warn = [], [], [], []
    for p in files:
        it, why = parse(p)
        if not it:
            held.append((p.name, why)); continue
        if it["mid"]:
            if it["mid"] not in archive:
                held.append((p.name, f"there is no mural {it['mid']}")); continue
            loc = archive[it["mid"]][1].get("location") or {}
            if it["point"] and loc.get("lat") is not None:
                d = lib.dist_m(it["point"], (loc["lat"], loc["lon"]))
                if d > WARN_M:
                    warn.append(f"{p.name}: its {it['point_from']} is {d:,.0f} m from {it['mid']}. Check the number.")
            ready.append(it)
        elif it["point"]:
            if lib.region(*it["point"]) == "Outside Jeju":
                held.append((p.name, "its location is outside Jeju")); continue
            near = min(((lib.dist_m(it["point"], pt), mid) for mid, pt in located), default=None)
            if near and near[0] <= NEAR_M:
                it["mid"] = near[1]; it["how"] = f"{near[0]:.0f} m from it"
                ready.append(it)
            else:
                pending.append(it)
        else:
            held.append((p.name, "no mural number and no GPS: add ' M0000' to the name"))

    # new murals from the remaining located files
    nxt = int(lib.next_mural_id(ARCH)[1:])
    new_murals = {}
    for g in sorted(groups_of(pending, NEAR_M), key=lambda g: min(i["inst"].get("captured", "9") for i in g)):
        mid = f"M{nxt:04d}"; nxt += 1
        pts = [i["point"] for i in g]
        lat, lon = lib.median_point(pts)
        dates = sorted(i["inst"]["captured"][:10] for i in g if i["inst"].get("captured"))
        name = f"Unnamed site, {lib.region(lat, lon)}" + (f" ({dates[0]})" if dates else "")
        src = g[0]["point_from"] if len({i["point_from"] for i in g}) == 1 else "photo GPS and filename coordinates"
        new_murals[mid] = {"name": name, "lat": lat, "lon": lon, "n": len(pts), "src": src,
                           "folder": ARCH / lib.safe_folder_name(f"{mid} {name}")}
        for i in g:
            i["mid"] = mid; i["how"] = "new mural"
            ready.append(i)

    # final names in each mural folder: identical file already there -> hold; name taken -> " (2)"
    taken = {}
    plan = []
    for it in ready:
        mid = it["mid"]
        folder = archive[mid][0] if mid in archive else new_murals[mid]["folder"]
        listed = {i["file"].lower() for i in archive[mid][1]["instances"]} if mid in archive else set()
        names = taken.setdefault(mid, set())
        name = it["filed"]; stem, suf = Path(name).stem, Path(name).suffix
        dup = False
        for k in range(2, 100):
            dest = folder / name
            if dest.exists() and dest.stat().st_size == it["src"].stat().st_size and sha1(dest) == sha1(it["src"]):
                dup = True; break
            if not dest.exists() and name.lower() not in listed and name.lower() not in names:
                break
            name = f"{stem} ({k}){suf}"
        if dup:
            held.append((it["src"].name, f"an identical file is already in {mid} as {dest.name}")); continue
        names.add(name.lower())
        it["filed"] = name; it["dest"] = folder / name
        plan.append(it)

    # report
    run = LOGS / f"accession_{time.strftime('%Y%m%d_%H%M%S')}"
    lines = [f"Accession plan, {time.strftime('%Y-%m-%d %H:%M')}: {len(plan)} to file, {len(held)} held back.", ""]
    for it in sorted(plan, key=lambda i: (i["mid"], i["filed"])):
        mid = it["mid"]
        label = new_murals[mid]["name"] if mid in new_murals else archive[mid][1].get("name", "")
        how = f"  [{it['how']}]" if it.get("how") else ""
        lines.append(f"  {it['src'].name}\n      -> {mid} {label} / {it['filed']}  ({it['inst']['kind']}, {it['inst']['year']}){how}")
    if new_murals:
        lines += ["", f"New murals ({len(new_murals)}):"]
        lines += [f"  {mid}  {m['name']}  ({m['lat']}, {m['lon']}), from {m['n']} file(s)" for mid, m in new_murals.items()]
    fill = {}
    for it in plan:
        if it["mid"] in archive and it["point"] and (archive[it["mid"]][1].get("location") or {}).get("lat") is None:
            fill.setdefault(it["mid"], []).append(it["point"])
    if fill:
        lines += ["", "Murals that get their first location from these files:"]
        lines += [f"  {mid}  {lib.median_point(pts)}" for mid, pts in fill.items()]
    if warn:
        lines += ["", "Check:"] + [f"  {w}" for w in warn]
    if held:
        lines += ["", "Held back (staying in _inbox):"] + [f"  {n}\n      {why}" for n, why in held]
    text = "\n".join(lines) + "\n"
    print(text)
    REPORT.write_text(text, encoding="utf-8-sig")
    if not plan or A.dry_run:
        return
    clash = [m["folder"] for m in new_murals.values() if m["folder"].exists()]
    if clash:
        sys.exit(f"Folder already exists: {clash[0]}. Nothing changed.")
    if not A.yes:
        input(f"Press Enter to file these {len(plan)} file(s) (or close this window to stop) ")

    run.mkdir(parents=True, exist_ok=True)
    (run / "plan.txt").write_text(text, encoding="utf-8-sig")
    q = lambda s: "'" + str(s).replace("'", "''") + "'"
    moves, restores, removals, done = [], [], [], []
    records = {}
    try:
        for mid, m in new_murals.items():
            m["folder"].mkdir()
            rec = lib.new_record(mid, m["name"], m["lat"], m["lon"], f"{m['src']} (median of {m['n']})",
                                 f"set at accession on {TODAY}")
            rec["notes"] = (f"Created at accession on {TODAY} from {m['n']} file(s) in _inbox. "
                            f"Not yet checked whether this is one mural, several, or none.")
            records[mid] = (m["folder"], rec)
            removals += [f"Remove-Item -LiteralPath {q(m['folder'] / 'mural.json')}",
                         f"Remove-Item -LiteralPath {q(m['folder'])}   # only once the folder is empty"]
        bdir = run / "mural_json_backups"
        for mid in sorted({it["mid"] for it in plan} - set(new_murals)):
            folder, rec = archive[mid]
            bdir.mkdir(exist_ok=True)
            shutil.copy2(folder / "mural.json", bdir / f"{mid}.json")
            restores.append(f"Copy-Item -LiteralPath {q(bdir / f'{mid}.json')} -Destination {q(folder / 'mural.json')} -Force")
            records[mid] = (folder, rec)
        with open(run / "journal.tsv", "w", encoding="utf-8-sig") as jf:
            jf.write("inbox file\tmural\tfiled as\n")
            for it in plan:
                shutil.move(str(it["src"]), str(it["dest"]))
                moves.append(f"Move-Item -LiteralPath {q(it['dest'])} -Destination {q(it['src'])}")
                jf.write(f"{it['src'].name}\t{it['mid']}\t{it['filed']}\n")
                inst = {"file": it["filed"], **it["inst"],
                        "note": f"accessioned {TODAY}" + (f" from '{it['src'].name}'" if it["src"].name != it["filed"] else "")}
                records[it["mid"]][1].setdefault("instances", []).append(inst)
                done.append(it)
    finally:
        for mid, (folder, rec) in records.items():
            if mid in fill:
                lat, lon = lib.median_point(fill[mid])
                rec["location"] = {"lat": lat, "lon": lon, "source": f"accession: photo GPS (median of {len(fill[mid])})",
                                   "set_on": TODAY, "note": ""}
                rec.pop("location_suggestion", None)
            rec["edited_at"] = lib.now_iso()
            if folder.exists():
                lib.save_record(folder, rec)
        if run.exists():
            (run / "undo_accession.ps1").write_text(
                "\n".join([f"# Undo for {run.name}: puts the files back in _inbox and restores the mural records",
                           "$ErrorActionPreference = 'Continue'"] + moves + restores + removals) + "\n",
                encoding="utf-8-sig")
        print(f"Filed {len(done)} of {len(plan)}. Undo script: {run / 'undo_accession.ps1'}")
    REPORT.write_text(text.replace("Accession plan", "Last accession", 1) + f"\nFiled {len(done)}. Log: {run}\n",
                      encoding="utf-8-sig")

    touched = sorted({it["mid"] for it in done})
    if A.no_build or not touched:
        return
    print(f"\nBuilding web copies for {len(touched)} mural(s) …")
    subprocess.run([sys.executable, str(HERE / "build_site.py"), "--archive", str(ARCH), "--site", A.site,
                    "--only", ",".join(touched), "--include-reference"], check=False)


if __name__ == "__main__":
    main()
