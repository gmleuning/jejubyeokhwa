"""
Split and Remove for mural folders on M:. Used by serve.py (admin on this PC) and by build_site.py
(to carry out splits and removals made on the live site, queued in site\\data\\edits).
Every action writes an undo script to _sort_logs.
"""
import json, re, shutil, time
from pathlib import Path
import muralmap_lib as lib

def ps(s):  # quote for PowerShell
    return "'" + str(s).replace("'", "''") + "'"

def _folder_for(ARCH, mid):
    for f in Path(ARCH).iterdir():
        if f.is_dir() and f.name.startswith(mid + " ") and (f / "mural.json").exists():
            return f
    return None

def _backup(LOGS, folder, mid, stamp, undo_lines):
    bdir = LOGS / "mural_json_backups"; bdir.mkdir(parents=True, exist_ok=True)
    backup = bdir / f"{mid}_{stamp}.json"
    shutil.copy2(folder / "mural.json", backup)
    undo_lines.append(f"Copy-Item -LiteralPath {ps(backup)} -Destination {ps(folder / 'mural.json')} -Force")

def _move_web_copies(SITE, old_mid, new_mid, files, undo_lines):
    """Move the already-built web copies along with their photos, so the split shows without a rebuild."""
    for f in files:
        for k in lib.SIZES:
            a_ = SITE / "img" / old_mid / f"{lib.stem_for(f)}-{k}.webp"
            if a_.exists():
                b_ = SITE / "img" / new_mid / a_.name
                b_.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(a_), str(b_))
                undo_lines.append(f"Move-Item -LiteralPath {ps(b_)} -Destination {ps(a_)} -Force")

def split(ARCH, SITE, mid, body):
    """Move some of a mural's files into a new mural, or into another existing mural.
    body: {files, target: "new" | "M0050", name, new_id (optional: the number the live site already gave it)}"""
    ARCH, SITE = Path(ARCH), Path(SITE); LOGS = ARCH.parent / "_sort_logs"
    folder_for = lambda x: _folder_for(ARCH, x)
    stamp = time.strftime("%Y%m%d_%H%M%S"); today = time.strftime("%Y-%m-%d")
    if True:
        src = folder_for(mid)
        if not src: raise ValueError(f"no mural {mid}")
        rec = json.loads((src / "mural.json").read_text(encoding="utf-8"))
        insts = rec.get("instances", [])
        listed = {i["file"] for i in insts}
        want = set(listed) if body.get("all") else {f for f in body.get("files") or [] if f in listed}
        if not want: raise ValueError("no photos marked")
        want |= {i["file"] for i in insts if i.get("duplicate_of") in want}     # copies go with their original
        target = str(body.get("target") or "")
        if target == "new" and len(want) == len(insts):
            raise ValueError("that is every file in this mural: rename it instead of splitting")
        LOGS.mkdir(exist_ok=True)
        undo_lines = [f"# --- {stamp}: split {len(want)} file(s) off {src.name}"]
        _backup(LOGS, src, mid, stamp, undo_lines)
        if target == "new":
            name = (body.get("name") or "").strip()
            if not name: raise ValueError("the new mural needs a name")
            tid = body.get("new_id") or lib.next_mural_id(ARCH)
            if _folder_for(ARCH, tid) or (ARCH.parent / lib.REMOVED_DIR).exists() and any(
                    f.name.startswith(tid + " ") for f in (ARCH.parent / lib.REMOVED_DIR).iterdir()):
                raise ValueError(f"{tid} is already taken on this drive")
            dest = ARCH / f"{tid} {lib.safe_folder_name(name)}"
            dest.mkdir()
            trec = lib.new_record(tid, name)
            trec["notes"] = f"Split off {mid} ({src.name}) on {today}."
        else:
            tid = target.strip().upper()
            if re.fullmatch(r"M?\d{1,4}", tid): tid = f"M{int(tid.lstrip('M')):04d}"
            if tid == mid: raise ValueError("that is this mural")
            dest = folder_for(tid)
            if not dest: raise ValueError(f"no mural {tid}")
            trec = json.loads((dest / "mural.json").read_text(encoding="utf-8"))
            _backup(LOGS, dest, tid, stamp, undo_lines)
        there = {i["file"] for i in trec.get("instances", [])}
        moved, skipped, missing = [], [], []
        with open(LOGS / "sortdesk_journal.tsv", "a", encoding="utf-8") as jf:
            for i in insts:
                f = i["file"]
                if f not in want: continue
                p, d = src / f, dest / f
                if d.exists() or f in there:
                    skipped.append(f); continue
                if p.exists():
                    shutil.move(str(p), str(d))
                    undo_lines.append(f"Move-Item -LiteralPath {ps(d)} -Destination {ps(p)}")
                    jf.write(f"{stamp}\t{p}\t{d}\t{tid} (split from {mid})\n")
                else:
                    missing.append(f)                          # listed but not on the drive: the record still moves
                trec.setdefault("instances", []).append({**i, "split_from": f"{mid} ({today})"})
                moved.append(f)
        if not moved:
            raise ValueError(f"nothing moved: {len(skipped)} file(s) already in {tid}")
        gone = set(moved)
        rec["instances"] = [i for i in insts if i["file"] not in gone]
        rec.setdefault("split_history", []).append({"on": today, "to": tid, "files": moved})
        # locations worked out from photo GPS follow the photos
        pt, n = lib.photo_gps_point([i for i in trec["instances"]])
        tloc = trec.get("location") or {}
        if pt and tloc.get("lat") is None:
            trec["location"] = {"lat": pt[0], "lon": pt[1], "source": f"photo GPS (median of {n})",
                                "set_on": today, "note": f"from photos split off {mid}"}
            trec.pop("location_suggestion", None)
        loc = rec.get("location") or {}
        if str(loc.get("source") or "").startswith("photo GPS"):
            pt, n = lib.photo_gps_point(rec["instances"])
            if pt and (loc.get("lat"), loc.get("lon")) != pt:
                rec.setdefault("location_history", []).append({**loc, "replaced_on": today})
                rec["location"] = {"lat": pt[0], "lon": pt[1], "source": f"photo GPS (median of {n})",
                                   "set_on": today, "note": f"recomputed after splitting photos off to {tid}"}
        rec["edited_at"] = trec["edited_at"] = lib.now_iso()
        lib.save_record(dest, trec)
        lib.save_record(src, rec)
        _move_web_copies(SITE, mid, tid, moved, undo_lines)
        if target == "new":
            undo_lines.append(f"Remove-Item -LiteralPath {ps(dest / 'mural.json')}")
            undo_lines.append(f"Remove-Item -LiteralPath {ps(dest)}   # only succeeds once the folder is empty")
        undo = LOGS / f"undo_split_{mid}_to_{tid}_{stamp}.ps1"
        with open(undo, "w", encoding="utf-8-sig") as u:
            u.write("\n".join(undo_lines) + "\n")
    print(f"  split {len(moved)} file(s) off {mid} -> {dest.name}" + (f" ({len(skipped)} skipped)" if skipped else ""))
    return {"mural": tid, "name": trec.get("name"), "new": target == "new", "moved": moved, "skipped": skipped,
            "missing": missing, "left": len(rec["instances"]), "undo_script": str(undo)}

def remove(ARCH, mid):
    """Take a mural off the site: its whole folder moves to _removed murals. The number is never reused."""
    ARCH = Path(ARCH); LOGS = ARCH.parent / "_sort_logs"; REMOVED = ARCH.parent / lib.REMOVED_DIR
    folder_for = lambda x: _folder_for(ARCH, x)
    stamp = time.strftime("%Y%m%d_%H%M%S"); today = time.strftime("%Y-%m-%d")
    if True:
        src = folder_for(mid)
        if not src: raise ValueError(f"no mural {mid}")
        LOGS.mkdir(exist_ok=True); REMOVED.mkdir(exist_ok=True)
        dest = REMOVED / src.name
        if dest.exists(): dest = REMOVED / f"{src.name} ({stamp})"
        undo_lines = [f"# --- {stamp}: remove {src.name}",
                      f"Move-Item -LiteralPath {ps(dest)} -Destination {ps(src)}"]
        _backup(LOGS, src, mid, stamp, undo_lines)                  # restores mural.json without the removed_on mark
        rec = json.loads((src / "mural.json").read_text(encoding="utf-8"))
        rec["removed_on"] = today
        lib.save_record(src, rec)
        try:
            shutil.move(str(src), str(dest))
        except OSError as e:
            raise ValueError(f"couldn't move the folder ({e}). Close any Explorer window or program using it and try again.")
        with open(LOGS / "sortdesk_journal.tsv", "a", encoding="utf-8") as jf:
            jf.write(f"{stamp}\t{src}\t{dest}\tremoved {mid}\n")
        undo = LOGS / f"undo_remove_{mid}_{stamp}.ps1"
        with open(undo, "w", encoding="utf-8-sig") as u:
            u.write("\n".join(undo_lines) + "\n")
    print(f"  removed {mid}: {src.name} -> {dest}")
    return {"removed": mid, "folder": str(dest), "undo_script": str(undo)}

def restore(ARCH, mid):
    """Undo a removal: bring the folder back from _removed murals."""
    ARCH = Path(ARCH); LOGS = ARCH.parent / "_sort_logs"; REMOVED = ARCH.parent / lib.REMOVED_DIR
    stamp = time.strftime("%Y%m%d_%H%M%S")
    found = sorted(f for f in REMOVED.iterdir() if f.is_dir() and f.name.startswith(mid + " ")) if REMOVED.exists() else []
    if not found: raise ValueError(f"{mid} is not in {REMOVED}")
    src = found[-1]
    if _folder_for(ARCH, mid): raise ValueError(f"{mid} is already in the archive")
    dest = ARCH / re.sub(r" \(\d{8}_\d{6}\)$", "", src.name)
    shutil.move(str(src), str(dest))
    rec = json.loads((dest / "mural.json").read_text(encoding="utf-8"))
    rec.pop("removed_on", None); rec["edited_at"] = lib.now_iso()
    lib.save_record(dest, rec)
    LOGS.mkdir(exist_ok=True)
    with open(LOGS / "sortdesk_journal.tsv", "a", encoding="utf-8") as jf:
        jf.write(f"{stamp}\t{src}\t{dest}\trestored {mid}\n")
    print(f"  restored {mid}: {dest.name}")
    return {"restored": mid, "folder": str(dest)}
