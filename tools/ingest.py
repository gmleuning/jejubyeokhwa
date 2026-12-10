"""
Muralmap ingest: brings the photos in  M:\\Jeju\\Mural Map\\ingest  into the archive, re-sorts every
GPS-tagged photo that is not yet in a mural folder, and renumbers the murals from M### to M0000.

Two steps, run from the muralmap folder (or double-click ingest-check.bat, then ingest-execute.bat):

    python tools\\ingest.py check      Dry run. Reads every photo and writes the plan and a report to
                                       M:\\Jeju\\Mural Map\\_sort_logs\\ingest_plan\\ . Moves nothing.
    python tools\\ingest.py execute    Carries out exactly the plan that check wrote, then writes an
                                       undo script. Refuses to run if anything changed since check.

What the plan does, in this order:
 1. Renumber:  "M045 The Masterpiece …" -> "M0045 The Masterpiece …" (folder, mural.json id, site\\img,
    site\\data). New murals made later continue at M0183 ….
 2. Exact copies.  An ingest file byte-identical to a file already in the archive, or to another
    ingest file, goes to  _ingest_aside\\  (nothing is deleted).
 3. Updated versions.  An ingest file that is the same picture as an archive file (same capture time,
    or same camera file name when the old copy has no date; checked by a picture fingerprint) replaces
    it. The new file takes the old one's place; the old one goes to  _superseded\\<its folder>\\ .
    In a mural folder the mural.json entry is updated. An old copy in "metadata quarantine" is retired
    and the new, properly dated file is placed like any other new photo (step 4/5).
    If the ingest copy is clearly smaller than the archive copy it is NOT used and goes to _ingest_aside.
 4. GPS photos (new ones from ingest + every GPS-tagged photo in the unassigned By Mural folders):
      - within 25 m of exactly one located mural (next one at least 10 m further) -> into that mural;
      - otherwise grouped into GPS clusters of 25 m radius -> one unnumbered cluster folder each,
        named like the existing ones: "2019-06-20 0858 (33.52509, 126.56766) <place> (14 photos)".
        A cluster within 25 m of two or more murals is named "near M0158, M0159" for the sorting desk.
 5. Photos without GPS:
      - ingest photos taken within 60 s of an already placed photo go where that photo is
        (mural folder or existing folder) unless two places are about equally close in time;
      - every other ingest photo without GPS (or without a date) goes to
        _ingest_aside\\no sort info (future project)\\ ;
      - photos without GPS already in a re-sorted unassigned folder follow a GPS photo from the same
        folder taken within 60 s, and otherwise stay where they are.
    GPS clusters outside Jeju go to _ingest_aside\\outside Jeju\\<cluster>\\ .
 6. Murals without a location whose own photos now carry GPS get one ("photo GPS (median of n)");
    if those points spread more than 100 m it becomes a location_suggestion instead.
 7. Unassigned folders emptied by the moves are removed (their folder.jpg etc. go to
    _sort_logs\\emptied_folders\\).

Needs Pillow (pip install pillow). Reads a photo once for its checksum and fingerprint; results are
cached in _sort_logs\\ingest_plan\\cache.jsonl so a second check is fast.
"""
import argparse, hashlib, io, json, math, os, re, shutil, statistics, sys, time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import muralmap_lib as lib

ap = argparse.ArgumentParser(description="Muralmap ingest (check, then execute)")
ap.add_argument("step", choices=["check", "execute", "make-undo"])
ap.add_argument("--root", default=r"M:\Jeju\Mural Map")
ap.add_argument("--site", default=str(Path(__file__).resolve().parent.parent / "site"))
ap.add_argument("--radius", type=float, default=25.0, help="metres: same mural / cluster radius")
ap.add_argument("--threads", type=int, default=6)
ap.add_argument("--journal", default="", help="make-undo: journal file to turn into an undo script")
A = ap.parse_args()

ROOT = Path(A.root)
ARCH = ROOT / "By Mural"
INGEST = ROOT / "ingest"
QUAR = ROOT / "metadata quarantine"
NOTM = ROOT / "Not murals"
LOGS = ROOT / "_sort_logs"
OUT = LOGS / "ingest_plan"
ASIDE = ROOT / "_ingest_aside"
SUPER = ROOT / "_superseded"
SITE = Path(A.site)

R = A.radius            # same-mural / cluster radius (m)
TIE = 10.0              # nearest mural must beat the next one by this much (m)
NEIGH = 60              # time-neighbour window (s)
BURST_GAP = 600         # gap that starts a new no-GPS burst folder (s)
SPREAD_OK = 100         # an unlocated mural's photo GPS must agree within this (m)
DH_SAME = 8             # fingerprint distance (of 64) for "same picture" when times agree
DH_STRICT = 6           # ... when one copy has no date
AREA_SMALLER = 0.9      # ingest copy with < 90% of the archive copy's pixels is not used

PLAN_VERSION = 3       # execute refuses plans written by an older ingest.py
MEDIA_EXT = lib.IMG_EXT | {".mp4", ".mov", ".avi", ".mkv", ".mp3", ".wav", ".m4a", ".aac", ".gif", ".tif", ".tiff"}
MID_RE = re.compile(r"^M(\d{3,4}) ")
TODAY = time.strftime("%Y-%m-%d")


def log(*a):
    print(*a, flush=True)


# ============================================================== reading photos
def _meta_from_image(im):
    """capture time, gps, (w, h) as displayed, orientation."""
    when = gps = None
    try:
        ex = im.getexif()
    except Exception:
        ex = {}
    try:
        sub = ex.get_ifd(0x8769) if ex else {}
        t = sub.get(0x9003) or ex.get(306)
        if t:
            try:
                when = datetime.strptime(str(t).strip().replace("\x00", "")[:19], "%Y:%m:%d %H:%M:%S").strftime("%Y-%m-%d %H:%M:%S")
            except ValueError:
                pass
        g = ex.get_ifd(0x8825) if ex else {}
        if g and 2 in g and 4 in g:
            lat = sum(float(v) / 60 ** i for i, v in enumerate(g[2]))
            lon = sum(float(v) / 60 ** i for i, v in enumerate(g[4]))
            if g.get(1) == "S": lat = -lat
            if g.get(3) == "W": lon = -lon
            if abs(lat) > 0.01 and abs(lon) > 0.01 and abs(lat) <= 90 and abs(lon) <= 180:
                gps = [round(lat, 6), round(lon, 6)]
    except Exception:
        pass
    orient = ex.get(274, 1) if ex else 1
    w, h = im.size
    if orient in (5, 6, 7, 8):
        w, h = h, w
    return when, gps, w, h


def _dhash(im):
    from PIL import ImageOps
    try:
        im.draft("L", (160, 160))
    except Exception:
        pass
    im = ImageOps.exif_transpose(im).convert("L").resize((9, 8))
    px = list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())
    bits = 0
    for r in range(8):
        for c in range(8):
            bits = (bits << 1) | (px[r * 9 + c] > px[r * 9 + c + 1])
    return f"{bits:016x}"


def read_file(p, want_sha, want_dh):
    """{size, mtime, when, gps, w, h, sha1?, dh?} for one file."""
    from PIL import Image
    st = p.stat()
    rec = {"size": st.st_size, "mtime": int(st.st_mtime)}
    ext = p.suffix.lower()
    data = None
    if want_sha or (want_dh and ext in lib.IMG_EXT):
        data = p.read_bytes()
        if want_sha:
            rec["sha1"] = hashlib.sha1(data).hexdigest()
    if ext in lib.IMG_EXT:
        try:
            with Image.open(io.BytesIO(data) if data is not None else p) as im:
                rec["when"], rec["gps"], rec["w"], rec["h"] = _meta_from_image(im)
                if want_dh:
                    rec["dh"] = _dhash(im)
        except Exception as e:
            rec["err"] = str(e)[:120]
    return rec


class Cache:
    def __init__(self, path):
        self.path, self.d = path, {}
        if path.exists():
            for line in path.read_text(encoding="utf-8").splitlines():
                try:
                    k, v = line.split("\t", 1); self.d[k] = json.loads(v)
                except ValueError:
                    pass
        self.new = {}

    def key(self, p, st):
        return f"{p}|{st.st_size}|{int(st.st_mtime)}"

    def get(self, p, want_sha, want_dh):
        st = p.stat(); k = self.key(p, st); r = self.d.get(k)
        if r and (not want_sha or "sha1" in r) and (not want_dh or "dh" in r or "err" in r or p.suffix.lower() not in lib.IMG_EXT):
            return r, False
        r2 = read_file(p, want_sha, want_dh)
        if r:
            r = {**r, **r2}
        else:
            r = r2
        self.d[k] = r; self.new[k] = r
        return r, True

    def save(self):
        if self.new:
            OUT.mkdir(parents=True, exist_ok=True)
            with open(self.path, "a", encoding="utf-8") as f:
                for k, v in self.new.items():
                    f.write(k + "\t" + json.dumps(v, ensure_ascii=False) + "\n")
            self.new = {}


def scan(paths, cache, want_sha, want_dh, label):
    out = {}
    t0 = time.time(); done = [0]

    def one(p):
        try:
            r, _ = cache.get(p, want_sha(p) if callable(want_sha) else want_sha, want_dh(p) if callable(want_dh) else want_dh)
        except OSError as e:
            r = {"err": str(e)[:120], "size": -1}
        done[0] += 1
        if done[0] % 250 == 0:
            log(f"  {label}: {done[0]}/{len(paths)}  ({time.time() - t0:.0f} s)")
        return p, r

    with ThreadPoolExecutor(A.threads) as ex:
        for p, r in ex.map(one, paths):
            out[p] = r
    cache.save()
    return out


# ============================================================== names, places, distances
def core(name):
    """Camera file name without the archive's date prefix, coordinates, or ' (2)' copy suffix."""
    s = Path(name).stem
    s = re.sub(r"^\d{4}-\d\d-\d\d_\d{6}_", "", s)
    s = re.sub(r"\s*3[3-8]\.\d+\s*,\s*12[4-9]\.\d+\s*$", "", s)
    return s.strip().lower()


def core_loose(name):
    s = core(name)
    if re.fullmatch(r"\d{4}-\d\d-\d\d(\s*\(\d+\))?", s):      # "2020-08-21(10)": the number IS the name
        return s.replace(" ", "")
    return re.sub(r"(\s*\(\d+\))+$", "", s)


SEQ_RE = re.compile(r"(?:img|dsc|dscn|dscf|pxl|p)_?(\d{4,})|(\d{8}_\d{6,9})", re.I)
def seq_id(name):
    m = SEQ_RE.search(core(name))
    return (m[1] or m[2]) if m else None


def dist(a, b):
    return lib.dist_m(tuple(a), tuple(b))


def fast_d(a, b):  # equirectangular, fine at mural scale
    k = math.cos(math.radians((a[0] + b[0]) / 2))
    return 6371000 * math.hypot(math.radians(b[0] - a[0]), math.radians(b[1] - a[1]) * k)


def ts(when):
    return datetime.strptime(when, "%Y-%m-%d %H:%M:%S").timestamp() if when else None


def place_label(folder_name):
    s = folder_name
    s = re.sub(r"^\d{4}-\d\d-\d\d( \d{4})?( to (\d{4}-)?\d\d-\d\d)?\s*", "", s)
    s = re.sub(r"\(\s*-?\d+\.\d+,\s*-?\d+\.\d+\)\s*", "", s)
    s = re.sub(r"\(\d+ photos?\)\s*$", "", s)
    s = re.sub(r"\bnear M\d{3,4}(, M\d{3,4})*\b", "", s)
    s = re.sub(r"\bno GPS\b", "", s)
    return re.sub(r"\s+", " ", s).strip(" -")


def media_files(folder):
    return sorted(p for p in folder.iterdir() if p.is_file() and p.name.lower() not in lib.SKIP_FILES
                  and p.suffix.lower() in MEDIA_EXT)


REN_REV = {}          # renumbered folder name -> current name (check only)
VACATED = set()       # planned sources that leave their folder before anything moves in


def exists_now(p):
    """Does this post-renumbering path exist on disk today (under its current folder name)?"""
    try:
        rel = Path(p).relative_to(ARCH)
        if rel.parts and rel.parts[0] in REN_REV:
            p = ARCH / REN_REV[rel.parts[0]] / Path(*rel.parts[1:])
    except ValueError:
        pass
    return Path(p).exists()


def unique_name(folder, name, taken):
    stem, ext = os.path.splitext(name); cand = name; n = 2
    while (exists_now(folder / cand) and str(folder / cand).lower() not in VACATED) or str(folder / cand).lower() in taken:
        cand = f"{stem} ({n}){ext}"; n += 1
    taken.add(str(folder / cand).lower())
    return cand


def archive_name(name, when):
    if when and not re.match(r"\d{4}-\d\d-\d\d_\d{6}_", name):
        return f"{when[:10]}_{when[11:13]}{when[14:16]}{when[17:19]}_{name}"
    return name


# ============================================================== CHECK
def check():
    t_start = time.time()
    for p in (ARCH, INGEST):
        if not p.exists():
            sys.exit(f"Not found: {p}")
    OUT.mkdir(parents=True, exist_ok=True)
    cache = Cache(OUT / "cache.jsonl")

    # ---------- 1. renumbering
    m_before, renames, newname = [], [], {}
    for f in sorted(ARCH.iterdir()):
        m = MID_RE.match(f.name)
        if f.is_dir() and m:
            m_before.append(f.name)
            nn = f"M{int(m[1]):04d} " + f.name[m.end():]
            newname[f.name] = nn
            if nn != f.name:
                renames.append([f.name, nn])
    clash = Counter(newname.values())
    if any(c > 1 for c in clash.values()):
        sys.exit("Renumbering would give two folders the same name: " + ", ".join(k for k, c in clash.items() if c > 1))
    after = lambda folder_name: newname.get(folder_name, folder_name)
    REN_REV.update({new: old for old, new in renames})

    murals = {}            # mid -> {"folder": Path(after), "rec": dict}
    for old in m_before:
        rec_p = ARCH / old / "mural.json"
        if rec_p.exists():
            rec = json.loads(rec_p.read_text(encoding="utf-8"))
            mid = after(old).split(" ")[0]
            murals[mid] = {"folder": ARCH / after(old), "rec": rec}
    seeds = [(mid, (v["rec"]["location"]["lat"], v["rec"]["location"]["lon"])) for mid, v in murals.items()
             if (v["rec"].get("location") or {}).get("lat") is not None]
    log(f"{len(m_before)} mural folders ({len(renames)} to renumber), {len(seeds)} located")

    # ---------- 2. list files
    def files_under(top, recurse_one_level):
        out = []
        if not top.exists(): return out
        if recurse_one_level:
            for f in sorted(top.iterdir()):
                if f.is_dir() and not f.name.startswith("_"):
                    out += [(p, f.name) for p in media_files(f)]
            out += [(p, "") for p in media_files(top)]
        else:
            for dirpath, _, files in os.walk(top):
                for fn in files:
                    p = Path(dirpath) / fn
                    if fn.lower() not in lib.SKIP_FILES and p.suffix.lower() in MEDIA_EXT:
                        out.append((p, p.parent.name))
        return out

    arch_files = files_under(ARCH, True)
    quar_files = files_under(QUAR, False)
    notm_files = files_under(NOTM, False)
    ing_files = [p for p in sorted(INGEST.rglob("*")) if p.is_file() and p.name.lower() not in lib.SKIP_FILES]
    other_ing = [p for p in ing_files if p.suffix.lower() not in MEDIA_EXT]
    ing_files = [p for p in ing_files if p.suffix.lower() in MEDIA_EXT]
    log(f"ingest: {len(ing_files)} media files ({len(other_ing)} other files left alone); "
        f"archive: {len(arch_files)} in By Mural, {len(quar_files)} in quarantine, {len(notm_files)} in Not murals")

    # ---------- 3. read ingest fully, archive headers
    log("Reading ingest (checksum + fingerprint + metadata)…")
    ing = scan(ing_files, cache, True, True, "ingest")
    log("Reading archive metadata…")
    all_arch = [p for p, _ in arch_files] + [p for p, _ in quar_files] + [p for p, _ in notm_files]
    arc = scan(all_arch, cache, False, False, "archive")

    def mk(p, src, folder_path, r):
        return {"p": p, "phys": p, "name": p.name, "src": src, "folder": folder_path, "size": r.get("size"),
                "when": r.get("when"), "t": ts(r.get("when")), "gps": r.get("gps"), "w": r.get("w"), "h": r.get("h"),
                "sha1": r.get("sha1"), "dh": r.get("dh"), "core": core(p.name), "loose": core_loose(p.name),
                "seq": seq_id(p.name), "err": r.get("err")}

    A_items = []
    for p, fname in arch_files:
        if fname == "":
            continue
        folder = ARCH / after(fname)
        kind = "mural" if MID_RE.match(fname) else "unassigned"
        it = mk(p, kind, folder, arc[p]); it["mid"] = after(fname).split(" ")[0] if kind == "mural" else None
        it["p"] = folder / p.name                  # path as it will be after renumbering
        it["orig_folder"] = fname
        A_items.append(it)
    for p, _ in quar_files:
        it = mk(p, "quarantine", p.parent, arc[p]); it["mid"] = None; it["orig_folder"] = None; A_items.append(it)
    for p, _ in notm_files:
        it = mk(p, "notmurals", p.parent, arc[p]); it["mid"] = None; it["orig_folder"] = None; A_items.append(it)
    I_items = [mk(p, "ingest", None, ing[p]) for p in ing_files]

    # checksums for archive files whose size matches an ingest file; fingerprints for candidates
    ing_sizes = {i["size"] for i in I_items}
    by_loose, by_when = defaultdict(list), defaultdict(list)
    for a in A_items:
        by_loose[a["loose"]].append(a)
        if a["when"]: by_when[a["when"]].append(a)
    cand_of = {}
    for i in I_items:
        c = {id(a): a for a in by_loose.get(i["loose"], [])}
        if i["when"]:
            for a in by_when.get(i["when"], []): c[id(a)] = a
        cand_of[id(i)] = list(c.values())
    need_sha = {a["phys"] for a in A_items if a["size"] in ing_sizes}
    need_dh = {a["phys"] for l in cand_of.values() for a in l}
    if need_sha or need_dh:
        log(f"Reading {len(need_sha | need_dh)} archive files that might match an ingest file…")
        more = scan(sorted(need_sha | need_dh), cache, lambda p: p in need_sha, lambda p: p in need_dh, "archive matches")
        for a in A_items:
            if a["phys"] in more:
                a["sha1"] = more[a["phys"]].get("sha1") or a["sha1"]; a["dh"] = more[a["phys"]].get("dh") or a["dh"]

    moves = []            # {src, dst, action, reason, mid?}
    mural_upd = defaultdict(lambda: {"add": [], "replace": []})
    outcome = Counter(); notes = defaultdict(list)
    taken = set()

    def add_move(src, dst_folder, dst_name, action, reason, **kw):
        name = unique_name(dst_folder, dst_name, taken)
        mv = {"src": str(src), "dst": str(dst_folder / name), "action": action, "reason": reason, **kw}
        moves.append(mv)
        return mv

    # ---------- 4. exact copies
    a_sha = defaultdict(list)
    for a in A_items:
        if a.get("sha1"): a_sha[a["sha1"]].append(a)
    i_sha = defaultdict(list)
    for i in I_items:
        if i["sha1"]: i_sha[i["sha1"]].append(i)
    live = []
    for sha, group in i_sha.items():
        group.sort(key=lambda x: (bool(re.search(r"\(\d+\)", x["name"])), len(x["name"]), x["name"]))
        keep, rest = group[0], group[1:]
        for r in rest:
            add_move(r["p"], ASIDE / "exact copies within ingest", r["name"], "aside",
                     f"same bytes as ingest\\{keep['name']}"); outcome["ingest: exact copy of another ingest file"] += 1
        if sha in a_sha:
            where = a_sha[sha][0]
            rel = os.path.relpath(where["p"], ROOT)
            add_move(keep["p"], ASIDE / "already in archive", keep["name"], "aside", f"same bytes as {rel}")
            outcome[f"ingest: already in archive ({where['src']})"] += 1
        else:
            live.append(keep)
    live += [i for i in I_items if not i["sha1"]]

    # ---------- 5. updated versions
    def same_picture(i, a):
        if not i["dh"] or not a["dh"]:
            return None
        d = bin(int(i["dh"], 16) ^ int(a["dh"], 16)).count("1")
        if i["w"] and a["w"] and i["h"] and a["h"]:
            if abs(i["w"] / i["h"] - a["w"] / a["h"]) > 0.03:
                return None
        if i["seq"] and a["seq"] and i["seq"] != a["seq"]:
            return None
        if i["t"] and a["t"]:
            return d if abs(i["t"] - a["t"]) <= 2 and d <= DH_SAME else None
        return d if d <= DH_STRICT and i["loose"] == a["loose"] else None

    claimed = {}                                   # id(archive item) -> (d, ingest item)
    match_of = {}
    for i in live:
        best = []
        for a in cand_of.get(id(i), []):
            d = same_picture(i, a)
            if d is not None: best.append((d, a))
        if best:
            match_of[id(i)] = best
            for d, a in best:
                if id(a) not in claimed or d < claimed[id(a)][0]:
                    claimed[id(a)] = (d, i)
    rank = {"mural": 0, "unassigned": 1, "notmurals": 2, "quarantine": 3}
    replaced_items = []                            # (ingest item, home archive item, [all old items])
    new_items = []
    for i in live:
        olds = [a for d, a in match_of.get(id(i), []) if claimed.get(id(a), (0, None))[1] is i]
        if not olds:
            new_items.append(i); continue
        olds.sort(key=lambda a: rank[a["src"]])
        home = olds[0]
        # only a real improvement replaces the archive copy: a date or GPS the old copy lacks,
        # more pixels, or the same pixels at clearly higher quality (>= 25% more bytes)
        area_i = (i["w"] or 0) * (i["h"] or 0); area_h = (home["w"] or 0) * (home["h"] or 0)
        gains = []
        if i["when"] and not home["when"]: gains.append("adds a capture date")
        if i["gps"] and not home["gps"]: gains.append("adds GPS")
        if area_h and area_i >= area_h * 1.1: gains.append("more pixels")
        if area_h and area_i >= area_h * 0.99 and (i["size"] or 0) >= 1.25 * (home["size"] or 0): gains.append("less compressed")
        if area_h and area_i < AREA_SMALLER * area_h and not ({"adds a capture date", "adds GPS"} & set(gains)):
            gains = []
        if not gains:
            add_move(i["p"], ASIDE / "lower-quality copies of archive photos", i["name"], "aside",
                     f"same picture as {os.path.relpath(home['p'], ROOT)}; archive copy is as good or better "
                     f"({home['w']}x{home['h']}, {home['size']:,} bytes vs {i['w']}x{i['h']}, {i['size']:,} bytes)")
            outcome[f"ingest: same picture as a file in {home['src']}, archive copy as good or better (not used)"] += 1
            continue
        i["gains"] = gains
        if not i["gps"] and home["gps"]:
            i["gps"] = home["gps"]; i["gps_from_old"] = True
            notes["replacements that kept the old copy's GPS (new copy has none)"].append(i["name"])
        for a in olds:
            sub = a["folder"].name if a["src"] in ("mural", "unassigned") else "metadata quarantine"
            if a["src"] == "notmurals":
                sub = "Not murals\\" + os.path.relpath(a["p"].parent, NOTM)
            add_move(a["p"], SUPER / sub, a["name"], "supersede", f"replaced by ingest\\{i['name']}",
                     mid=a.get("mid"))
            VACATED.add(str(a["p"]).lower())
            a["gone"] = True
        i["replaces"] = home
        outcome[f"ingest: updated version of a file in {home['src']} ({', '.join(gains)})"] += 1
        if home["src"] == "quarantine":
            new_items.append(i)                    # properly dated now: placed like a new photo
            i["from_quarantine"] = home["name"]
        else:
            replaced_items.append(i)

    # ---------- 6. GPS photos: attach or cluster
    # destination for every placed item: ("mural", mid) | ("folder", Path) ; archive items stay unless swept
    dest = {}
    swept_folders = set()
    for a in A_items:
        if a.get("gone"): continue
        if a["src"] == "mural": dest[id(a)] = ("mural", a["mid"])
        else: dest[id(a)] = ("folder", a["folder"])
    for i in replaced_items:
        h = i["replaces"]
        i["home_folder"] = h["folder"]; i["orig_folder_path"] = h["folder"]
        dest[id(i)] = ("mural", h["mid"]) if h["src"] == "mural" else ("folder", h["folder"])

    pool = []                                      # GPS items to (re)place
    for a in A_items:
        if not a.get("gone") and a["src"] == "unassigned" and a["gps"]:
            pool.append(a); swept_folders.add(a["folder"])
    for i in replaced_items:
        if i["replaces"]["src"] == "unassigned" and i["gps"]:
            pool.append(i); swept_folders.add(i["home_folder"])
    for i in new_items:
        if i["gps"]: pool.append(i)

    def nearest_murals(pt):
        ds = sorted((fast_d(pt, s), mid) for mid, s in seeds)
        return ds

    to_cluster = []
    for it in pool:
        ds = nearest_murals(it["gps"]) if seeds else []
        within = [(d, mid) for d, mid in ds if d <= R]
        it["nearest"] = ds[:3]
        if within and (len(within) == 1 or within[1][0] - within[0][0] >= TIE):
            dest[id(it)] = ("mural", within[0][1]); it["why"] = f"{within[0][0]:.0f} m from {within[0][1]}"
        else:
            it["near"] = [mid for _, mid in within]
            to_cluster.append(it)

    # leader clustering with median re-centring
    CELL = (R / 111000 * 2, R / 93000 * 2)          # grid cells ~2R wide, so neighbours = 3x3 cells

    def cell(pt): return (int(pt[0] // CELL[0]), int(pt[1] // CELL[1]))
    centers = []
    groups = defaultdict(list)
    for _ in range(6):
        assign = []
        cur = centers[:]
        grid = defaultdict(list)
        for k, c in enumerate(cur): grid[cell(c)].append(k)
        for it in sorted(to_cluster, key=lambda x: (x["t"] or 0, x["name"])):
            best, bd = None, R + 1
            cy, cx = cell(it["gps"])
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    for k in grid.get((cy + dy, cx + dx), ()):
                        d = fast_d(it["gps"], cur[k])
                        if d < bd: best, bd = k, d
            if best is None or bd > R:
                cur.append(tuple(it["gps"])); best = len(cur) - 1; grid[cell(cur[best])].append(best)
            assign.append((best, it))
        groups = defaultdict(list)
        for k, it in assign: groups[k].append(it)
        newc = [(statistics.median(x["gps"][0] for x in g), statistics.median(x["gps"][1] for x in g)) for k, g in sorted(groups.items())]
        if newc == centers: break
        centers = newc
    clusters = [g for _, g in sorted(groups.items())] if to_cluster else []
    for g in clusters:
        c = (round(statistics.median(x["gps"][0] for x in g), 5), round(statistics.median(x["gps"][1] for x in g), 5))
        for it in g:
            it["cluster"] = id(g)
            dest[id(it)] = ("cluster", id(g))
        g_meta = {"center": c, "items": g}
        CL[id(g)] = g_meta

    # ---------- 7. photos without GPS
    anchors = []                                   # (t, dest, item) of placed, dated items
    for a in A_items:
        if not a.get("gone") and a["t"] and id(a) in dest and a["src"] in ("mural", "unassigned"):
            anchors.append((a["t"], dest[id(a)], a))
    for i in replaced_items + [x for x in new_items if x["gps"]]:
        if i["t"] and id(i) in dest: anchors.append((i["t"], dest[id(i)], i))
    anchors.sort(key=lambda x: x[0])
    import bisect
    a_times = [x[0] for x in anchors]

    def time_place(t, only_folder=None, gps_only=False):
        lo = bisect.bisect_left(a_times, t - NEIGH); hi = bisect.bisect_right(a_times, t + NEIGH)
        best = {}
        for k in range(lo, hi):
            at, d, it = anchors[k]
            if gps_only and not it["gps"]: continue
            if only_folder is not None and it.get("orig_folder_path", it["folder"]) != only_folder: continue
            dd = abs(at - t)
            if d not in best or dd < best[d][0]: best[d] = (dd, it)
        if not best: return None, None
        ranked = sorted(best.items(), key=lambda kv: kv[1][0])
        if len(ranked) > 1 and ranked[1][1][0] <= 2 * ranked[0][1][0] + 5:
            return "ambiguous", ranked
        return ranked[0][0], ranked[0][1]

    for a in A_items:
        a["orig_folder_path"] = a["folder"]
    # existing no-GPS photos inside re-sorted folders
    for a in A_items:
        if a.get("gone") or a["src"] != "unassigned" or a["gps"] or a["folder"] not in swept_folders or not a["t"]:
            continue
        d, info = time_place(a["t"], only_folder=a["folder"], gps_only=True)
        if d and d != "ambiguous" and d != ("folder", a["folder"]):
            dest[id(a)] = d; a["why"] = f"{info[0]:.0f} s from {info[1]['name']} (GPS)"
    for i in replaced_items:
        if i["gps"] or i["replaces"]["src"] != "unassigned" or not i["t"] or i["home_folder"] not in swept_folders:
            continue
        i["orig_folder_path"] = i["home_folder"]
        d, info = time_place(i["t"], only_folder=i["home_folder"], gps_only=True)
        if d and d != "ambiguous":
            dest[id(i)] = d; i["why"] = f"{info[0]:.0f} s from {info[1]['name']} (GPS)"

    leftovers, undated = [], []
    for i in new_items:
        if i["gps"]: continue
        if not i["t"]:
            undated.append(i); continue
        d, info = time_place(i["t"])
        if d and d != "ambiguous":
            dest[id(i)] = d; i["why"] = f"{info[0]:.0f} s from {info[1]['name']}"
        else:
            if d == "ambiguous": i["why"] = "two places equally close in time"
            leftovers.append(i)
    bursts, cur_b = [], []
    for i in sorted(leftovers, key=lambda x: x["t"]):
        if cur_b and i["t"] - cur_b[-1]["t"] > BURST_GAP:
            bursts.append(cur_b); cur_b = []
        cur_b.append(i)
    if cur_b: bursts.append(cur_b)

    # ---------- 8. folder names for clusters and bursts
    def date_span(items):
        ws = sorted(x["when"] for x in items if x["when"])
        if not ws: return "undated"
        s = f"{ws[0][:10]} {ws[0][11:13]}{ws[0][14:16]}"
        if ws[-1][:10] != ws[0][:10]:
            s += " to " + (ws[-1][5:10] if ws[-1][:4] == ws[0][:4] else ws[-1][:10])
        return s

    def count(n): return f"({n} photo{'s' if n != 1 else ''})"

    # final membership of every cluster (GPS items + no-GPS items that follow them)
    members = defaultdict(list)
    for it in A_items + replaced_items + new_items:
        d = dest.get(id(it))
        if d and d[0] == "cluster": members[d[1]].append(it)
    existing_names = {f.name.lower() for f in ARCH.iterdir() if f.is_dir()}
    used_names = set()
    cl_folder = {}
    for key, g in CL.items():
        mem = members[key]
        labels = Counter(place_label(x["orig_folder_path"].name) for x in mem
                         if x["src"] == "unassigned" and place_label(x["orig_folder_path"].name))
        label = labels.most_common(1)[0][0] if labels else ""
        near = sorted({m for x in g["items"] for m in x.get("near", [])})
        if near:
            label = (label + " " if label else "") + "near " + ", ".join(near[:4])
        elif seeds:
            d0, m0 = min((fast_d(g["center"], s), mid) for mid, s in seeds)
            if d0 <= 150 and not label: label = f"near {m0}"
        lat, lon = g["center"]
        nm = lib.safe_folder_name(f"{date_span(mem)} ({lat:.5f}, {lon:.5f}) {label} {count(len(mem))}".replace("  ", " "))
        nm = re.sub(r"\s+", " ", nm)
        base, k = nm, 2
        while nm.lower() in used_names or (nm.lower() in existing_names and not all(
                x["src"] == "unassigned" and x["orig_folder_path"].name.lower() == nm.lower() for x in mem)):
            nm = f"{base} {k}"; k += 1
        used_names.add(nm.lower())
        cl_folder[key] = ARCH / nm
        g["folder"] = ARCH / nm; g["n"] = len(mem); g["label"] = label; g["near"] = near
    # no GPS and no photo within 60 s to follow: not enough to sort on -> set aside for later
    NOSORT = ASIDE / "no sort info (future project)"
    burst_folders = []
    for i in leftovers + undated:
        dest[id(i)] = ("folder", NOSORT)
    # clusters outside Jeju -> set aside
    OUTSIDE = ASIDE / "outside Jeju"
    for key, g in CL.items():
        if lib.region(*g["center"]) == "Outside Jeju":
            cl_folder[key] = OUTSIDE / g["folder"].name; g["folder"] = cl_folder[key]; g["outside"] = True

    # ---------- 9. turn destinations into moves + mural.json updates
    def folder_of(d):
        if d[0] == "mural": return murals[d[1]]["folder"]
        if d[0] == "cluster": return cl_folder[d[1]]
        return d[1]

    def instance(it, fname, note):
        kind, year = lib.classify_file(fname)
        if it["when"] and not year: year = int(it["when"][:4])
        if it["when"]: year = int(it["when"][:4])
        inst = {"file": fname, "kind": kind, "year": year}
        if it["when"]: inst["captured"] = it["when"]
        if it["gps"]: inst["gps"] = list(it["gps"])
        inst["note"] = note
        return inst

    placed = Counter(); per_mural = defaultdict(Counter)
    for it in A_items + replaced_items + new_items:
        if it.get("gone") or id(it) not in dest: continue
        d = dest[id(it)]
        to = folder_of(d)
        is_ing = it["src"] == "ingest"
        here = it["folder"] if not is_ing else it.get("home_folder")
        if not is_ing and here == to:
            continue                                         # archive file stays put
        to_aside = ASIDE in to.parents
        fname = archive_name(it["name"], it["when"]) if is_ing and not to_aside else it["name"]
        if is_ing and it.get("replaces") and here == to:
            reason = f"updated version of {it['replaces']['name']}"; act = "replace"
        elif is_ing:
            reason = it.get("why") or ("GPS cluster" if d[0] == "cluster" else "no GPS, time burst" if it["t"] else "no date")
            act = "ingest"
        else:
            reason = it.get("why") or "GPS cluster"; act = "resort"
        if to_aside:
            act = "aside"
            reason = ("cluster outside Jeju" if d[0] == "cluster" else
                      "no GPS and no photo within 60 s to follow" if it["t"] else "no GPS and no date")
        mv = add_move(it["p"], to, fname, act, reason, mid=d[1] if d[0] == "mural" else None,
                      from_folder=(it["orig_folder"] if not is_ing else "ingest"))
        final = Path(mv["dst"]).name
        src_label = "ingest" if is_ing else f"'{it['orig_folder']}'"
        if d[0] == "mural":
            if act == "replace":
                mural_upd[d[1]]["replace"].append({"old": it["replaces"]["name"], "inst": instance(
                    it, final, f"updated version from ingest on {TODAY}; replaced {it['replaces']['name']} (now in _superseded)")})
            else:
                mural_upd[d[1]]["add"].append(instance(it, final, f"sorted from {src_label} on {TODAY}: {reason}"))
            per_mural[d[1]]["ingest" if is_ing else "re-sorted"] += 1
        tag = ("ingest" if is_ing else "existing") + " -> " + {"mural": "mural folder", "cluster": "GPS cluster folder",
                                                               "folder": "existing/new folder"}[d[0]]
        if is_ing and d[0] == "folder" and str(to.name).endswith("photos)") and " no GPS " in to.name: tag = "ingest -> no-GPS time-burst folder"
        if is_ing and d[0] == "folder" and to.name == "Undated - ingest": tag = "ingest -> Undated - ingest"
        if is_ing and act == "replace": tag = "ingest -> replaces old copy in place"
        if to_aside: tag = ("ingest" if is_ing else "existing") + " -> set aside: " + (
            "outside Jeju" if d[0] == "cluster" else "no sort info (future project)")
        placed[tag] += 1

    # ---------- 10. murals that can now be located
    locate = {}
    for mid, v in murals.items():
        rec = v["rec"]
        if (rec.get("location") or {}).get("lat") is not None: continue
        repl_old = {r["old"] for r in mural_upd[mid]["replace"]} if mid in mural_upd else set()
        pts = [tuple(i["gps"]) for i in rec.get("instances", []) if i.get("gps") and i["file"] not in repl_old]
        for r in (mural_upd[mid]["replace"] if mid in mural_upd else []):
            if r["inst"].get("gps"): pts.append(tuple(r["inst"]["gps"]))
        for x in (mural_upd[mid]["add"] if mid in mural_upd else []):
            if x.get("gps"): pts.append(tuple(x["gps"]))
        if not pts: continue
        med = lib.median_point(pts)
        spread = max(dist(med, p) for p in pts)
        if spread <= SPREAD_OK:
            locate[mid] = {"location": {"lat": med[0], "lon": med[1], "source": f"photo GPS (median of {len(pts)})",
                                        "set_on": TODAY, "note": "set by ingest"}}
        else:
            locate[mid] = {"location_suggestion": {"lat": med[0], "lon": med[1],
                           "note": f"median of {len(pts)} photo GPS points spread over {spread:.0f} m; check"}}

    # ---------- 11. write plan + report
    plan = {"version": PLAN_VERSION, "made": time.strftime("%Y-%m-%d %H:%M:%S"), "root": str(ROOT), "site": str(SITE), "radius_m": R,
            "m_folders_before": m_before, "renames": renames,
            "moves": moves,
            "mural_updates": {k: v for k, v in mural_upd.items() if v["add"] or v["replace"]},
            "locate": locate,
            "source_folders": sorted({str(Path(m["src"]).parent) for m in moves})}
    (OUT / "plan.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
    with open(OUT / "plan.tsv", "w", encoding="utf-8-sig") as f:
        f.write("action\tfrom\tto\treason\tmural\n")
        for m in moves:
            f.write(f"{m['action']}\t{os.path.relpath(m['src'], ROOT)}\t{os.path.relpath(m['dst'], ROOT)}\t{m['reason']}\t{m.get('mid') or ''}\n")

    # report
    L = []
    w = L.append
    w(f"# Ingest plan — {plan['made']}\n")
    w(f"Nothing has been moved yet. This is what `python tools\\ingest.py execute` will do. Radius {R:.0f} m.\n")
    w("## Summary\n")
    w("| | count |\n|---|---|")
    w(f"| Media files in ingest | {len(I_items)} |")
    if other_ing:
        w(f"| Other files in ingest (left alone: " + ", ".join(f"{e or 'no extension'} {n}" for e, n in Counter(p.suffix.lower() for p in other_ing).most_common()) + f") | {len(other_ing)} |")
    for k, v in sorted(outcome.items()): w(f"| {k} | {v} |")
    w(f"| ingest: new photos (not in archive) | {sum(1 for i in new_items if not i.get('from_quarantine'))} |")
    w(f"| ingest: with GPS | {sum(1 for i in I_items if i['gps'])} |")
    w(f"| ingest: with a capture date | {sum(1 for i in I_items if i['when'])} |")
    w(f"| ingest: unreadable | {sum(1 for i in I_items if i['err'])} |")
    w("")
    w("| Where files go | files |\n|---|---|")
    for k, v in sorted(placed.items()): w(f"| {k} | {v} |")
    w(f"| ingest copies set aside (already in archive / lower quality) | {sum(1 for m in moves if m['action'] == 'aside' and m['reason'].startswith('same'))} |")
    w(f"| old copies to `_superseded` | {sum(1 for m in moves if m['action'] == 'supersede')} |")
    w(f"| **total moves** | **{len(moves)}** |")
    w("")
    w(f"Unassigned folders re-sorted (they held GPS photos): {len(swept_folders)}. "
      f"GPS cluster folders in By Mural after the run: {sum(1 for g in CL.values() if not g.get('outside'))} "
      f"(plus {sum(1 for g in CL.values() if g.get('outside'))} outside Jeju, set aside).\n")

    w("## Renumbering\n")
    w(f"{len(renames)} mural folders: " + (f"`{renames[0][0]}` → `{renames[0][1]}` … `{renames[-1][0]}` → `{renames[-1][1]}`" if renames else "none needed") + ".")
    w("Undo scripts written before this run name the old folders, so run them only after undoing this one.\n")

    qi = [i for i in I_items if re.match(r"\d{4}-\d\d-\d\d", i["name"])]
    if qi:
        w("## The 2020-08-2x set\n")
        rq = [i for i in qi if i.get("from_quarantine")]
        dates = Counter((i["when"] or "no date")[:7] for i in qi)
        minute = Counter((i["when"] or "")[:16] for i in qi if i["when"]).most_common(1)
        if minute and minute[0][1] >= 10:
            w(f"**{minute[0][1]} of them share the same capture minute ({minute[0][0]}).** That is a batch stamp (download or "
              f"export time), not when the photos were taken, so it cannot place them by time.\n")
        w(f"{len(qi)} ingest files named by date. {len(rq)} matched a copy in `metadata quarantine` (retired to `_superseded`). "
          f"{sum(1 for i in qi if i['gps'])} carry GPS. Capture months: " + ", ".join(f"{k} ({v})" for k, v in sorted(dates.items())) + ".")
        dd = Counter()
        for i in qi:
            d = dest.get(id(i))
            if not d: dd["set aside"] += 1
            else: dd[{"mural": "mural folder", "cluster": "GPS cluster", "folder": "folder"}[d[0]] + (f" {d[1]}" if d[0] == "mural" else "")] += 1
        w("Where they go: " + ", ".join(f"{k}: {v}" for k, v in dd.most_common()) + ".\n")

    w("## Murals receiving photos\n")
    if per_mural:
        w("| mural | from ingest | re-sorted from unassigned folders | replaced in place |\n|---|---|---|---|")
        for mid in sorted(per_mural):
            nm = murals[mid]["folder"].name
            w(f"| {nm} | {per_mural[mid]['ingest'] - len(mural_upd[mid]['replace'])} | {per_mural[mid]['re-sorted']} | {len(mural_upd[mid]['replace'])} |")
    else:
        w("None.")
    w("")
    if locate:
        w("## Murals that get a location\n")
        for mid, v in sorted(locate.items()):
            if "location" in v: w(f"- {murals[mid]['folder'].name}: {v['location']['lat']}, {v['location']['lon']} ({v['location']['source']})")
            else: w(f"- {murals[mid]['folder'].name}: suggestion only — {v['location_suggestion']['note']}")
        w("")
    amb = [g for g in CL.values() if g["near"]]
    if amb:
        w(f"## Clusters within {R:.0f} m of two or more murals ({len(amb)})\n")
        w("These need the sorting desk: the photos could belong to any of the named murals, or to a new one.\n")
        for g in sorted(amb, key=lambda g: g["folder"].name): w(f"- `{g['folder'].name}`")
        w("")
    w(f"## All GPS cluster folders ({len(CL)}, including those set aside outside Jeju)\n")
    sizes = Counter(min(g["n"], 21) for g in CL.values())
    w("Size: " + ", ".join(f"{k if k < 21 else '21+'} photos: {v}" for k, v in sorted(sizes.items())) + ".\n")
    multi = [k for k in CL if len({(x['when'] or '')[:4] for x in members[k]} - {''}) > 1]
    w(f"{len(multi)} clusters hold photos from more than one year (revisits).\n")
    outside = [k for k, g in CL.items() if g.get("outside")]
    if outside:
        w(f"{len(outside)} clusters ({sum(len(members[k]) for k in outside)} photos) are outside Jeju and go to `_ingest_aside\\outside Jeju\\`: " +
          ", ".join(f"`{CL[k]['folder'].name}`" for k in outside[:12]) + (" …" if len(outside) > 12 else "") + "\n")
    for key, g in sorted(CL.items(), key=lambda kv: kv[1]["folder"].name):
        mem = members[key]
        n_ing = sum(1 for x in mem if x["src"] == "ingest")
        w(f"- `{g['folder'].name}` — {n_ing} from ingest, {len(mem) - n_ing} already in the archive")
    w("")
    if burst_folders:
        w(f"## New no-GPS folders ({len(burst_folders)})\n")
        for nm, b in burst_folders: w(f"- `{nm}`")
        w("")
    if notes:
        w("## Notes\n")
        for k, v in notes.items():
            w(f"- {k}: {len(v)} — e.g. " + ", ".join(v[:8]))
        w("")
    errs = [i for i in I_items if i["err"]]
    if errs:
        w("## Unreadable ingest files\n")
        for i in errs[:40]: w(f"- {i['name']}: {i['err']}")
        w("")
    w(f"_Check took {time.time() - t_start:.0f} s. Plan: `_sort_logs\\ingest_plan\\plan.json` (machine) and `plan.tsv` (one line per move)._")
    (OUT / "report.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    log("\n" + "\n".join(L[:40]))
    log(f"\nReport: {OUT / 'report.md'}\nPlan:   {OUT / 'plan.tsv'}")


CL = {}


# ============================================================== EXECUTE
def ps(s):
    return "'" + str(s).replace("'", "''") + "'"


def write_undo(journal_path, undo_path):
    ops = [l.rstrip("\n").split("\t") for l in open(journal_path, encoding="utf-8") if l.strip()]
    lines = ["# Undo for the ingest run journaled in " + str(journal_path),
             "# Run in PowerShell. Steps are in reverse order of what was done.", "$ErrorActionPreference = 'Continue'"]
    for op in reversed(ops):
        k = op[0]
        if k == "move":
            lines.append(f"Move-Item -LiteralPath {ps(op[2])} -Destination {ps(op[1])}")
        elif k == "rename":
            lines.append(f"Move-Item -LiteralPath {ps(op[2])} -Destination {ps(op[1])}")
        elif k == "mkdir":
            lines.append(f"Remove-Item -LiteralPath {ps(op[1])}   # only if empty")
        elif k == "rmdir":
            lines.append(f"New-Item -ItemType Directory -Path {ps(op[1])} -Force | Out-Null")
        elif k == "json":
            lines.append(f"Copy-Item -LiteralPath {ps(op[2])} -Destination {ps(op[1])} -Force")
        elif k == "jsonnew":
            lines.append(f"Remove-Item -LiteralPath {ps(op[1])}")
    Path(undo_path).write_text("\n".join(lines) + "\n", encoding="utf-8-sig")


def execute():
    pf = OUT / "plan.json"
    if not pf.exists():
        sys.exit("No plan found. Run  python tools\\ingest.py check  first.")
    plan = json.loads(pf.read_text(encoding="utf-8"))
    if plan.get("version") != PLAN_VERSION:
        sys.exit("This plan was written by an older version of ingest.py. Run ingest-check.bat again first.")
    if Path(plan["root"]) != ROOT:
        sys.exit(f"The plan was made for {plan['root']}, not {ROOT}.")
    renames = plan["renames"]; ren = {new: old for old, new in renames}

    def before_path(p):
        """Where a planned path is now, before renumbering (only By Mural\\M#### … changes)."""
        p = Path(p)
        try:
            rel = p.relative_to(ARCH)
        except ValueError:
            return p
        parts = rel.parts
        if parts and parts[0] in ren:
            return ARCH / ren[parts[0]] / Path(*parts[1:]) if len(parts) > 1 else ARCH / ren[parts[0]]
        return p

    # ---------- preflight: nothing may have changed since check
    problems = []
    now_m = sorted(f.name for f in ARCH.iterdir() if f.is_dir() and MID_RE.match(f.name))
    if now_m != sorted(plan["m_folders_before"]):
        extra = sorted(set(now_m) - set(plan["m_folders_before"])); gone = sorted(set(plan["m_folders_before"]) - set(now_m))
        problems.append(f"mural folders changed since check (new: {extra[:5]}, missing: {gone[:5]})")
    srcs = set()
    for m in plan["moves"]:
        s = before_path(m["src"])
        if not s.exists(): problems.append(f"missing: {s}")
        d = Path(m["dst"])
        if before_path(d).exists() and str(d).lower() not in srcs: problems.append(f"already exists: {d}")
        srcs.add(str(m["src"]).lower())
    if problems:
        log(f"{len(problems)} problem(s); nothing was changed. Run check again.")
        for p in problems[:30]: log("  " + p)
        sys.exit(1)
    log(f"Plan from {plan['made']}: {len(renames)} renames, {len(plan['moves'])} moves. Starting…")

    stamp = time.strftime("%Y%m%d_%H%M%S")
    run = LOGS / f"ingest_run_{stamp}"
    bdir = run / "mural_json_backup"; bdir.mkdir(parents=True)
    jpath = run / "journal.tsv"
    J = open(jpath, "a", encoding="utf-8")

    def jw(*f):
        J.write("\t".join(str(x) for x in f) + "\n"); J.flush()

    def backup_json(path):
        b = bdir / (path.parent.name + ".json")
        n = 2
        while b.exists(): b = bdir / f"{path.parent.name} ({n}).json"; n += 1
        shutil.copy2(path, b)
        return b

    def mkdir(p):
        p = Path(p)
        missing = []
        q = p
        while not q.exists():
            missing.append(q); q = q.parent
        for q in reversed(missing):
            q.mkdir(); jw("mkdir", q)

    try:
        # 1. renumber
        for old, new in renames:
            src, dst = ARCH / old, ARCH / new
            src.rename(dst); jw("rename", src, dst)
            mj = dst / "mural.json"
            if mj.exists():
                b = backup_json(mj); jw("json", mj, b)
                rec = json.loads(mj.read_text(encoding="utf-8"))
                rec["id"] = new.split(" ")[0]
                lib.save_record(dst, rec)
        log(f"  renumbered {len(renames)} folders")
        # 2. moves
        for k, m in enumerate(plan["moves"], 1):
            s, d = Path(m["src"]), Path(m["dst"])
            mkdir(d.parent)
            if d.exists():
                raise RuntimeError(f"target appeared during the run: {d}")
            shutil.move(str(s), str(d)); jw("move", s, d)
            if k % 500 == 0: log(f"  moved {k}/{len(plan['moves'])}")
        log(f"  moved {len(plan['moves'])} files")
        # 3. mural.json updates
        by_mid = {f.name.split(" ")[0]: f for f in ARCH.iterdir() if f.is_dir() and MID_RE.match(f.name)}
        touched = set(plan["mural_updates"]) | set(plan["locate"])
        for mid in sorted(touched):
            folder = by_mid.get(mid)
            if not folder or not (folder / "mural.json").exists():
                log(f"  ! {mid}: no mural.json, skipped"); continue
            mj = folder / "mural.json"
            b = backup_json(mj); jw("json", mj, b)
            rec = json.loads(mj.read_text(encoding="utf-8"))
            u = plan["mural_updates"].get(mid, {"add": [], "replace": []})
            insts = rec.setdefault("instances", [])
            for r in u["replace"]:
                hit = next((x for x in insts if x["file"] == r["old"]), None)
                if hit:
                    keep = {k: v for k, v in hit.items() if k in ("caption", "hide", "credit")}
                    hit.clear(); hit.update({**r["inst"], **keep})
                else:
                    insts.append(r["inst"])
            listed = {x["file"] for x in insts}
            for inst in u["add"]:
                if inst["file"] not in listed: insts.append(inst)
            loc = plan["locate"].get(mid)
            if loc and (rec.get("location") or {}).get("lat") is None:
                if "location" in loc:
                    rec["location"] = loc["location"]; rec.pop("location_suggestion", None)
                else:
                    rec["location_suggestion"] = loc["location_suggestion"]
            rec["edited_at"] = lib.now_iso()
            lib.save_record(folder, rec)
        log(f"  updated {len(touched)} mural.json files")
        # 4. emptied unassigned folders
        emptied = 0
        for sf in plan["source_folders"]:
            f = Path(sf)
            if f.parent != ARCH or not f.is_dir() or MID_RE.match(f.name) or f.name.startswith("_"):
                continue
            if any(p.is_file() and p.name.lower() not in lib.SKIP_FILES for p in f.iterdir()) or any(p.is_dir() for p in f.iterdir()):
                continue
            park = LOGS / "emptied_folders" / f.name
            mkdir(park)
            for q in list(f.iterdir()):
                t = park / q.name
                if t.exists(): t = park / f"{q.stem} ({stamp}){q.suffix}"
                shutil.move(str(q), str(t)); jw("move", q, t)
            f.rmdir(); jw("rmdir", f); emptied += 1
        log(f"  removed {emptied} emptied folders")
        # 5. site: image folders, queued edits, murals.json
        idmap = {old.split(" ")[0]: new.split(" ")[0] for old, new in renames}
        img = SITE / "img"
        if img.exists():
            for old_id, new_id in idmap.items():
                s, d = img / old_id, img / new_id
                if s.is_dir() and not d.exists():
                    s.rename(d); jw("rename", s, d)
        ed = SITE / "data" / "edits"
        if ed.exists():
            for old_id, new_id in idmap.items():
                s, d = ed / f"{old_id}.json", ed / f"{new_id}.json"
                if s.exists() and not d.exists():
                    s.rename(d); jw("rename", s, d)
        sd = SITE / "data" / "murals.json"
        if sd.exists():
            b = bdir / "_site_murals.json"; shutil.copy2(sd, b); jw("json", sd, b)
            data = json.loads(sd.read_text(encoding="utf-8"))
            for m in data.get("murals", []):
                o = m["id"]; n = idmap.get(o, o); m["id"] = n
                for ph in ([m["cover"]] if m.get("cover") else []) + m.get("photos", []):
                    for k in ("t", "d"):
                        if ph.get(k): ph[k] = ph[k].replace(f"img/{o}/", f"img/{n}/")
            lib.write_site_data(SITE, data["murals"], data["meta"])
        log("  site data renumbered")
    except Exception as e:
        J.close()
        write_undo(jpath, run / "undo_ingest.ps1")
        log(f"\nSTOPPED on an error: {e}\nWhat was done so far is in {jpath}; undo script: {run / 'undo_ingest.ps1'}")
        sys.exit(1)
    J.close()
    write_undo(jpath, run / "undo_ingest.ps1")
    shutil.copy2(pf, run / "plan.json")
    for n in ("report.md", "plan.tsv"):
        if (OUT / n).exists(): shutil.copy2(OUT / n, run / n)
    pf.rename(OUT / f"plan.executed_{stamp}.json")
    log(f"\nDone. Journal and undo script: {run}\nNext: run build-all.bat so the new photos get web copies.")


if __name__ == "__main__":
    if A.step == "check":
        check()
    elif A.step == "execute":
        execute()
    else:
        if not A.journal: sys.exit("--journal is required")
        write_undo(A.journal, Path(A.journal).with_name("undo_ingest.ps1"))
        print("written", Path(A.journal).with_name("undo_ingest.ps1"))
