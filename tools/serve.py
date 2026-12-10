"""
Muralmap local server: the site, the GPS tool, and admin editing.

    python tools\\serve.py                 then open http://localhost:8000/
    python tools\\serve.py --set-password  change the admin password

Admin edits are written straight into the mural's own mural.json on the M: drive, and the
public site\\data\\murals.json entry is refreshed at the same time. Listens on this computer only.
Standard library only (Pillow is not needed here).
"""
import argparse, getpass, hashlib, hmac, io, json, mimetypes, os, re, secrets, shutil, sys, threading, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import unquote, urlparse, parse_qs

sys.path.insert(0, str(Path(__file__).resolve().parent))
import muralmap_lib as lib

ROOT = Path(__file__).resolve().parent.parent          # the muralmap folder
SITE = ROOT / "site"
AUTH_FILE = Path(__file__).resolve().parent / "admin.json"
SESSION_HOURS = 12

ap = argparse.ArgumentParser()
ap.add_argument("--archive", default=r"M:\Jeju\Mural Map\By Mural")
ap.add_argument("--port", type=int, default=8000)
ap.add_argument("--host", default="127.0.0.1")
ap.add_argument("--set-password", action="store_true")
a = ap.parse_args()

def hash_pw(pw, salt):
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 200_000).hex()

def set_password():
    while True:
        p1 = getpass.getpass("New admin password (at least 8 characters): ")
        if len(p1) < 8: print("Too short."); continue
        if getpass.getpass("Again: ") != p1: print("Didn't match."); continue
        salt = secrets.token_hex(16)
        AUTH_FILE.write_text(json.dumps({"salt": salt, "hash": hash_pw(p1, salt)}))
        print("Saved."); return

if a.set_password or not AUTH_FILE.exists():
    if not AUTH_FILE.exists(): print("No admin password set yet.")
    set_password()
AUTH = json.loads(AUTH_FILE.read_text())
SESSIONS = {}                                           # token -> expiry (epoch seconds)

_SYNC = {"mtime": 0.0}
def sync_public_data(force=False, removed=0):
    """Rebuild the public entries from the mural.json files if any of them changed
    (e.g. a location saved with the GPS tool). No image work; quick."""
    try:
        files = [f for f in Path(a.archive).glob("M*/mural.json") if re.match(r"M\d{3,4} ", f.parent.name)]
        newest = max((f.stat().st_mtime for f in files), default=0.0)
    except OSError:
        return
    if not force and newest <= _SYNC["mtime"]:
        return
    data = lib.read_site_data(SITE)
    inc = data["meta"].get("include_reference", False)
    murals = [lib.public_record(mid, rec, SITE, inc) for mid, (folder, rec) in lib.load_archive(a.archive).items()]
    before = len(data.get("murals", []))
    if murals and len(murals) < (before - removed) * 0.9:
        # far fewer murals than the site already has: a drive drop-out or an out-of-date server. Don't overwrite.
        print(f"  NOT updating site data: found only {len(murals)} murals, the site has {before}. "
              f"Restart start-muralmap.bat; if it keeps happening, run build-all.bat.")
        return
    if murals:
        lib.write_site_data(SITE, murals, data["meta"])
    _SYNC["mtime"] = newest

def folder_for(mid):
    for f in Path(a.archive).iterdir():
        if f.is_dir() and f.name.startswith(mid + " ") and (f / "mural.json").exists():
            return f
    return None

# ---------------------------------------------------------------- sorting desk
ARCH = Path(a.archive)
LOGS = ARCH.parent / "_sort_logs"
SCAN = {"folders": {}, "running": False, "done": 0, "total": 0}
THUMBS = {}
LOCK = threading.Lock()

def is_unassigned(f):
    return f.is_dir() and not re.match(r"M\d{3,4} ", f.name) and not f.name.startswith("_")

def media(folder):
    return sorted(p for p in folder.iterdir() if p.is_file() and p.name.lower() not in lib.SKIP_FILES)

def scan_folder(f):
    files = media(f)
    pts = []
    for p in files:
        if p.suffix.lower() in (".jpg", ".jpeg"):
            _, g = lib.read_exif(p)
            if g: pts.append(g)
    return {"name": f.name, "n": len(files), "gps": lib.median_point(pts), "gps_n": len(pts),
            "name_gps": lib.coords_in_name(f.name)}

def scan_all():
    if SCAN["running"] or not ARCH.exists(): return
    SCAN["running"] = True
    try:
        todo = [f for f in sorted(ARCH.iterdir()) if is_unassigned(f)]
        SCAN["total"], SCAN["done"] = len(todo), 0
        for f in todo:
            try: SCAN["folders"][f.name] = scan_folder(f)
            except OSError: pass
            SCAN["done"] += 1
    finally:
        SCAN["running"] = False

def child_folder(name):
    f = (ARCH / name).resolve()
    if f.parent != ARCH.resolve() or not f.is_dir():
        raise ValueError(f"no folder named {name!r} in the archive")
    return f

def ps(s):  # quote for PowerShell
    return "'" + str(s).replace("'", "''") + "'"

def attach(body):
    """Move selected files from an unassigned folder into an existing mural, or into a new mural."""
    src = child_folder(body["folder"])
    if not is_unassigned(src):
        raise ValueError("source must be an unassigned folder")
    files = [src / f for f in body.get("files", [])]
    files = [p for p in files if p.parent == src and p.is_file() and p.name.lower() not in lib.SKIP_FILES]
    if not files:
        raise ValueError("no files selected")
    pt = body.get("point") or {}
    lat, lon = pt.get("lat"), pt.get("lon")
    lat = float(lat) if lat not in (None, "") else None
    lon = float(lon) if lon not in (None, "") else None
    stamp = time.strftime("%Y%m%d_%H%M%S"); today = time.strftime("%Y-%m-%d")
    LOGS.mkdir(exist_ok=True)
    undo = LOGS / f"undo_sortdesk_{stamp}.ps1"     # one script per action: undo the newest first
    journal = LOGS / "sortdesk_journal.tsv"
    undo_lines = [f"# --- {stamp}: {len(files)} file(s) from {src.name}"]
    with LOCK:
        target = body.get("target")
        if target == "notmural":
            mid = None
            dest = ARCH.parent / "Not murals" / src.name
            dest.mkdir(parents=True, exist_ok=True)
            rec = None
            undo_lines.append(f"# moved to Not murals")
        elif target == "new":
            name = (body.get("name") or "").strip()
            if not name: raise ValueError("a new mural needs a name")
            mid = lib.next_mural_id(ARCH)
            dest = ARCH / f"{mid} {lib.safe_folder_name(name)}"
            dest.mkdir()
            rec = lib.new_record(mid, name, lat, lon, f"sorting desk: {pt.get('source') or 'point'}", "")
            undo_lines.append(f"# new mural {mid} was created as {dest.name}")
        else:
            mid = str(target).upper()
            dest = folder_for(mid)
            if not dest: raise ValueError(f"no mural {mid}")
            rec = json.loads((dest / "mural.json").read_text(encoding="utf-8"))
            bdir = LOGS / "mural_json_backups"; bdir.mkdir(exist_ok=True)
            backup = bdir / f"{mid}_{stamp}.json"
            shutil.copy2(dest / "mural.json", backup)
            undo_lines.append(f"Copy-Item -LiteralPath {ps(backup)} -Destination {ps(dest / 'mural.json')} -Force")
            loc = rec.get("location") or {}
            if loc.get("lat") is None and lat is not None and body.get("set_location", True):
                rec["location"] = {"lat": round(lat, 6), "lon": round(lon, 6),
                                   "source": f"sorting desk: {pt.get('source') or 'point'}", "set_on": today, "note": ""}
                rec.pop("location_suggestion", None)
        moved, skipped = [], []
        listed = {i["file"] for i in rec.get("instances", [])} if rec else set()
        with open(journal, "a", encoding="utf-8") as jf:
            for p in files:
                d = dest / p.name
                if d.exists() or p.name in listed:
                    skipped.append(p.name); continue
                when, g = lib.read_exif(p) if p.suffix.lower() in (".jpg", ".jpeg") and rec else (None, None)
                shutil.move(str(p), str(d))
                moved.append(p.name)
                jf.write(f"{stamp}\t{p}\t{d}\t{mid or 'not mural'}\n")
                undo_lines.append(f"Move-Item -LiteralPath {ps(d)} -Destination {ps(p)}")
                if rec is None:
                    continue
                kind, year = lib.classify_file(p.name)
                if when and not year: year = int(when[:4])
                inst = {"file": p.name, "kind": kind, "year": year}
                if when: inst["captured"] = when
                if g: inst["gps"] = list(g)
                inst["note"] = f"sorted from '{src.name}' on {today}"
                rec.setdefault("instances", []).append(inst)
        if rec is not None:
            rec["edited_at"] = lib.now_iso()
            lib.save_record(dest, rec)
        if target == "new":
            undo_lines.append(f"Remove-Item -LiteralPath {ps(dest / 'mural.json')}")
            undo_lines.append(f"Remove-Item -LiteralPath {ps(dest)}   # only succeeds once the folder is empty")
        # an emptied source folder: park its cover leftovers and remove it
        left = media(src)
        if not left:
            park = LOGS / "emptied_folders" / src.name
            park.mkdir(parents=True, exist_ok=True)
            for q in list(src.iterdir()):
                shutil.move(str(q), str(park / q.name))
                undo_lines.append(f"Move-Item -LiteralPath {ps(park / q.name)} -Destination {ps(q)}")
            src.rmdir()
            undo_lines.insert(1, f"New-Item -ItemType Directory -Path {ps(src)} -Force | Out-Null")
            SCAN["folders"].pop(src.name, None)
        else:
            SCAN["folders"][src.name] = scan_folder(src)
        with open(undo, "w", encoding="utf-8-sig") as u:
            u.write("\n".join(undo_lines) + "\n")
    sync_public_data(force=True)
    print(f"  sorted {len(moved)} file(s) from {src.name} -> {dest.name}" + (f" ({len(skipped)} skipped)" if skipped else ""))
    return {"mural": mid, "folder": dest.name if mid else f"Not murals\\{dest.name}", "moved": moved, "skipped": skipped,
            "source_left": len(left), "undo_script": str(undo)}

# ---------------------------------------------------------------- split / remove (admin, this PC only)
REMOVED = ARCH.parent / lib.REMOVED_DIR

def _backup(folder, mid, stamp, undo_lines):
    bdir = LOGS / "mural_json_backups"; bdir.mkdir(parents=True, exist_ok=True)
    backup = bdir / f"{mid}_{stamp}.json"
    shutil.copy2(folder / "mural.json", backup)
    undo_lines.append(f"Copy-Item -LiteralPath {ps(backup)} -Destination {ps(folder / 'mural.json')} -Force")

def _move_web_copies(old_mid, new_mid, files, undo_lines):
    """Move the already-built web copies along with their photos, so the split shows without a rebuild."""
    for f in files:
        for k in lib.SIZES:
            a_ = SITE / "img" / old_mid / f"{lib.stem_for(f)}-{k}.webp"
            if a_.exists():
                b_ = SITE / "img" / new_mid / a_.name
                b_.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(a_), str(b_))
                undo_lines.append(f"Move-Item -LiteralPath {ps(b_)} -Destination {ps(a_)} -Force")

def split(mid, body):
    """Move some of a mural's files into a new mural, or into another existing mural."""
    stamp = time.strftime("%Y%m%d_%H%M%S"); today = time.strftime("%Y-%m-%d")
    with LOCK:
        src = folder_for(mid)
        if not src: raise ValueError(f"no mural {mid}")
        rec = json.loads((src / "mural.json").read_text(encoding="utf-8"))
        insts = rec.get("instances", [])
        listed = {i["file"] for i in insts}
        want = {f for f in body.get("files") or [] if f in listed}
        if not want: raise ValueError("no photos marked")
        want |= {i["file"] for i in insts if i.get("duplicate_of") in want}     # copies go with their original
        target = str(body.get("target") or "")
        if target == "new" and len(want) == len(insts):
            raise ValueError("that is every file in this mural: rename it instead of splitting")
        LOGS.mkdir(exist_ok=True)
        undo_lines = [f"# --- {stamp}: split {len(want)} file(s) off {src.name}"]
        _backup(src, mid, stamp, undo_lines)
        if target == "new":
            name = (body.get("name") or "").strip()
            if not name: raise ValueError("the new mural needs a name")
            tid = lib.next_mural_id(ARCH)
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
            _backup(dest, tid, stamp, undo_lines)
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
        _move_web_copies(mid, tid, moved, undo_lines)
        if target == "new":
            undo_lines.append(f"Remove-Item -LiteralPath {ps(dest / 'mural.json')}")
            undo_lines.append(f"Remove-Item -LiteralPath {ps(dest)}   # only succeeds once the folder is empty")
        undo = LOGS / f"undo_split_{stamp}.ps1"
        with open(undo, "w", encoding="utf-8-sig") as u:
            u.write("\n".join(undo_lines) + "\n")
    sync_public_data(force=True)
    print(f"  split {len(moved)} file(s) off {mid} -> {dest.name}" + (f" ({len(skipped)} skipped)" if skipped else ""))
    return {"mural": tid, "name": trec.get("name"), "new": target == "new", "moved": moved, "skipped": skipped,
            "missing": missing, "left": len(rec["instances"]), "undo_script": str(undo)}

def remove(mid):
    """Take a mural off the site: its whole folder moves to _removed murals. The number is never reused."""
    stamp = time.strftime("%Y%m%d_%H%M%S"); today = time.strftime("%Y-%m-%d")
    with LOCK:
        src = folder_for(mid)
        if not src: raise ValueError(f"no mural {mid}")
        LOGS.mkdir(exist_ok=True); REMOVED.mkdir(exist_ok=True)
        dest = REMOVED / src.name
        if dest.exists(): dest = REMOVED / f"{src.name} ({stamp})"
        undo_lines = [f"# --- {stamp}: remove {src.name}",
                      f"Move-Item -LiteralPath {ps(dest)} -Destination {ps(src)}"]
        _backup(src, mid, stamp, undo_lines)                  # restores mural.json without the removed_on mark
        rec = json.loads((src / "mural.json").read_text(encoding="utf-8"))
        rec["removed_on"] = today
        lib.save_record(src, rec)
        try:
            shutil.move(str(src), str(dest))
        except OSError as e:
            raise ValueError(f"couldn't move the folder ({e}). Close any Explorer window or program using it and try again.")
        with open(LOGS / "sortdesk_journal.tsv", "a", encoding="utf-8") as jf:
            jf.write(f"{stamp}\t{src}\t{dest}\tremoved {mid}\n")
        undo = LOGS / f"undo_remove_{stamp}.ps1"
        with open(undo, "w", encoding="utf-8-sig") as u:
            u.write("\n".join(undo_lines) + "\n")
    sync_public_data(force=True, removed=1)
    print(f"  removed {mid}: {src.name} -> {dest}")
    return {"removed": mid, "folder": str(dest), "undo_script": str(undo)}

def thumb(folder, fname, big=False):
    key = (folder, fname, big)
    if key in THUMBS: return THUMBS[key]
    f = child_folder(folder) / fname
    if f.parent != child_folder(folder) or not f.is_file(): raise ValueError("no such file")
    from PIL import Image, ImageOps
    with Image.open(f) as im:
        im = ImageOps.exif_transpose(im).convert("RGB"); im.thumbnail((1800, 1800) if big else (480, 480))
        buf = io.BytesIO(); im.save(buf, "JPEG", quality=78)
    if len(THUMBS) > 600: THUMBS.clear()
    THUMBS[key] = buf.getvalue()
    return THUMBS[key]

class H(BaseHTTPRequestHandler):
    server_version = "muralmap"

    def log_message(self, fmt, *args):
        if args and "/api/" in str(args[0]):
            sys.stderr.write("%s  %s\n" % (time.strftime("%H:%M:%S"), fmt % args))

    def send_json(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers(); self.wfile.write(b)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 2_000_000: raise ValueError("request too large")
        return json.loads(self.rfile.read(n) or b"{}")

    def authed(self):
        tok = (self.headers.get("Authorization") or "").removeprefix("Bearer ").strip()
        if not tok:
            tok = (parse_qs(urlparse(self.path).query).get("t") or [""])[0]
        exp = SESSIONS.get(tok)
        if exp and exp > time.time():
            return True
        SESSIONS.pop(tok, None)
        return False

    # ---------- static files
    def do_GET(self):
        path = unquote(urlparse(self.path).path)
        if path == "/":
            self.send_response(302); self.send_header("Location", "/site/"); self.end_headers(); return
        if path.startswith("/api/"):
            return self.api("GET", path)
        if path == "/site/data/murals.json":
            sync_public_data()
        f = (ROOT / path.lstrip("/")).resolve()
        if path.endswith("/"): f = f / "index.html"
        if ROOT not in f.parents or not f.is_file() or f.name == "admin.json":
            self.send_error(404); return
        data = f.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(f.name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        if f.suffix in (".json", ".html", ".js", ".css"): self.send_header("Cache-Control", "no-cache")
        self.end_headers(); self.wfile.write(data)

    def do_POST(self): self.api("POST", unquote(urlparse(self.path).path))
    def do_PUT(self):  self.api("PUT", unquote(urlparse(self.path).path))

    # ---------- API
    def api(self, method, path):
        try:
            if path == "/api/login" and method == "POST":
                pw = str(self.body().get("password", ""))
                time.sleep(0.4)                                 # slow down guessing
                if hmac.compare_digest(hash_pw(pw, AUTH["salt"]), AUTH["hash"]):
                    tok = secrets.token_urlsafe(32)
                    SESSIONS[tok] = time.time() + SESSION_HOURS * 3600
                    return self.send_json(200, {"token": tok})
                return self.send_json(401, {"error": "Wrong password"})
            if path == "/api/logout" and method == "POST":
                SESSIONS.pop((self.headers.get("Authorization") or "").removeprefix("Bearer ").strip(), None)
                return self.send_json(200, {"ok": True})
            if path == "/api/session":
                return self.send_json(200, {"admin": self.authed(), "mode": "local"})
            if path.startswith("/api/sort/"):
                if not self.authed():
                    return self.send_json(401, {"error": "Log in first"})
                q = {k: v[0] for k, v in parse_qs(urlparse(self.path).query).items()}
                if path == "/api/sort/queue":
                    if not SCAN["folders"] and not SCAN["running"] or q.get("rescan"):
                        SCAN["folders"] = {} if q.get("rescan") else SCAN["folders"]
                        threading.Thread(target=scan_all, daemon=True).start(); time.sleep(0.3)
                    folders = sorted(SCAN["folders"].values(), key=lambda x: x["name"])
                    return self.send_json(200, {"scanning": SCAN["running"], "done": SCAN["done"],
                                                "total": SCAN["total"], "folders": folders})
                if path == "/api/sort/folder":
                    f = child_folder(q.get("name", ""))
                    out = []
                    for p in media(f):
                        when, g = lib.read_exif(p) if p.suffix.lower() in (".jpg", ".jpeg") else (None, None)
                        kind, year = lib.classify_file(p.name)
                        out.append({"file": p.name, "kind": kind, "year": year or (int(when[:4]) if when else None),
                                    "captured": when, "gps": g, "name_gps": lib.coords_in_name(p.name),
                                    "image": p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp")})
                    return self.send_json(200, {"name": f.name, "files": out, "name_gps": lib.coords_in_name(f.name),
                                                "is_mural": not is_unassigned(f)})
                if path == "/api/sort/thumb":
                    data = thumb(q.get("folder", ""), q.get("file", ""), q.get("big") == "1")
                    self.send_response(200); self.send_header("Content-Type", "image/jpeg")
                    self.send_header("Content-Length", str(len(data))); self.send_header("Cache-Control", "max-age=3600")
                    self.end_headers(); self.wfile.write(data); return
                if path == "/api/sort/attach" and method == "POST":
                    return self.send_json(200, attach(self.body()))
                return self.send_json(404, {"error": "unknown endpoint"})
            if path.startswith("/api/mural/"):
                if not self.authed():
                    return self.send_json(401, {"error": "Log in first"})
                act = re.fullmatch(r"/api/mural/(M\d{3,4})/(split|remove)", path, re.I)
                if act and method == "POST":
                    mid = act[1].upper()
                    return self.send_json(200, split(mid, self.body()) if act[2].lower() == "split" else remove(mid))
                mid = path.rsplit("/", 1)[-1].upper()
                folder = folder_for(mid)
                if not folder:
                    return self.send_json(404, {"error": f"No folder with a mural.json for {mid}"})
                rec = json.loads((folder / "mural.json").read_text(encoding="utf-8"))
                if method == "GET":
                    rec.setdefault("topics", lib.suggested_topics(rec.get("name")))
                    return self.send_json(200, {"record": rec, "folder": folder.name})
                if method == "PUT":
                    changed = lib.apply_edit(rec, self.body())
                    if changed:
                        lib.save_record(folder, rec)
                        data = lib.read_site_data(SITE)
                        entry = lib.public_record(mid, rec, SITE, data["meta"].get("include_reference", False))
                        data["murals"] = [entry if m["id"] == mid else m for m in data["murals"]]
                        if not any(m["id"] == mid for m in data["murals"]):
                            data["murals"].append(entry); data["murals"].sort(key=lambda m: m["id"])
                        lib.write_site_data(SITE, data["murals"], data["meta"])
                        print(f"  saved {mid}: {', '.join(changed)}")
                    else:
                        entry = next(m for m in lib.read_site_data(SITE)["murals"] if m["id"] == mid)
                    return self.send_json(200, {"changed": changed, "mural": entry})
            return self.send_json(404, {"error": "unknown endpoint"})
        except ValueError as e:
            return self.send_json(400, {"error": str(e)})
        except Exception as e:
            return self.send_json(500, {"error": f"{type(e).__name__}: {e}"})

if not Path(a.archive).exists():
    print(f"Warning: archive folder not found: {a.archive} (the site will show, but saving edits will fail)")
else:
    sync_public_data(force=True)
print(f"Muralmap running at http://localhost:{a.port}/   (GPS tool: http://localhost:{a.port}/tools/gps-tool.html)")
print("Close this window to stop.")
ThreadingHTTPServer((a.host, a.port), H).serve_forever()
