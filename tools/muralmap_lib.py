"""
Shared logic for the Muralmap build script and the local admin server.

Source of truth: one  mural.json  per  By Mural\\M### …  folder.
Public data:     site\\data\\murals.json  (derived; never edit by hand).
"""
import sys as _sys
for _s in (_sys.stdout, _sys.stderr):          # Korean names must not crash printing on Windows
    try: _s.reconfigure(encoding="utf-8", errors="replace")
    except Exception: pass
import json, math, re
from datetime import datetime, timezone
from pathlib import Path

IMG_EXT = {".jpg", ".jpeg", ".png", ".webp", ".heic"}
SIZES = {"t": 480, "d": 1600}

# ---------------------------------------------------------------- vocabulary
# From "Byeokhwa on Jeju Island: Four Modes of Located Representation".
VOCAB = {
    "mode": ["Urban mural village", "Infrastructure", "Industrial", "Tourism"],
    "distinction": ["Non-mural", "Boundary case"],
    "address": ["Unidirectional", "Distributed", "Reflecting", "Transparent", "Auto-representation"],
    "signifiers": ["Haenyeo / Jamsu", "Dol hareubang", "Mulheobeok (water-jar bearer)",
                   "Jeongnang gate", "Horse", "Camellia", "Hallasan", "Oreum", "Sea life",
                   "Whale", "Tangerine", "Cow", "Deer", "Flowers"],
}
FACET_LABELS = {
    "mode": "Mode", "distinction": "Distinction", "address": "Wall / art address",
    "signifiers": "Signifiers", "tags": "Tags", "region": "Region (approx.)",
    "status": "Status", "years": "Year photographed",
}
TOPIC_KEYS = ["mode", "distinction", "address", "signifiers", "tags"]

# Conservative first guesses from the mural's name. Shown as "unreviewed" until saved in admin.
_RULES = [
    (r"haenyeo|jamsu|해녀", "signifiers", "Haenyeo / Jamsu"),
    (r"hareubang|dolhareubang", "signifiers", "Dol hareubang"),
    (r"horse", "signifiers", "Horse"),
    (r"camellia|dongbaek", "signifiers", "Camellia"),
    (r"hallasan", "signifiers", "Hallasan"),
    (r"oreum", "signifiers", "Oreum"),
    (r"whale", "signifiers", "Whale"),
    (r"fish(?! farm)|carp|sealife|sea life|sea mural|flouder", "signifiers", "Sea life"),
    (r"\bcow", "signifiers", "Cow"),
    (r"deer", "signifiers", "Deer"),
    (r"flower|sunflower|lotus|blossom|hibiscus|tigerlil", "signifiers", "Flowers"),
    (r"unmural|nonmural|non-mural|nothing unmural|^blank|blanked out", "distinction", "Non-mural"),
    (r"fish farm|수산|aquaculture", "mode", "Industrial"),
    (r"water tower|water tank|green water tank|horse tank", "mode", "Infrastructure"),
    (r"water tower|water tank|green water tank|horse tank", "mode", "Industrial"),
    (r"water tower|water tank|green water tank|horse tank", "distinction", "Boundary case"),
    (r"seawall|sea wall|port\b|pogu|harbou?r|pumps?\b|bridge", "mode", "Infrastructure"),
    (r"photo zone|trick art|\b3d\b|stonestagram|tapdong tour", "mode", "Tourism"),
    (r"tapdong|seomun|yongdam|isaeg|boseong|city hall|jnu|mural alley|mural village|hwabuk"
     r"|food street|downtown|jeju-si|market|neighbo", "mode", "Urban mural village"),
    (r"graffiti", "tags", "Graffiti"),
    (r"destroy|decay|faded|covered over", "tags", "Lost or fading"),
]

def suggested_topics(name):
    t = {k: [] for k in TOPIC_KEYS}
    n = (name or "").lower()
    for pat, key, val in _RULES:
        if re.search(pat, n) and val not in t[key]:
            t[key].append(val)
    return t

def empty_topics():
    return {k: [] for k in TOPIC_KEYS}

# ---------------------------------------------------------------- region
HALLA = (33.3617, 126.5292)
def region(lat, lon):
    """Rough region from coordinates. Good enough for browsing; not administrative boundaries."""
    if lat is None or lon is None:
        return "Location unknown"
    if not (33.1 < lat < 33.6 and 126.1 < lon < 127.0):
        return "Outside Jeju"
    if lat > 33.46 and 126.43 < lon < 126.60:
        return "Jeju City"
    if lat < 33.27 and 126.50 < lon < 126.62:
        return "Seogwipo City"
    ang = math.degrees(math.atan2(lat - HALLA[0], (lon - HALLA[1]) * math.cos(math.radians(lat))))
    # ang: 0 = east, 90 = north
    if 30 <= ang < 150:  return "North coast"
    if -30 <= ang < 30:  return "East"
    if -150 <= ang < -30: return "South coast"
    return "West"

# ---------------------------------------------------------------- archive
def load_archive(archive):
    """{id: (folder Path, record dict)} for every M#### folder with a mural.json (M### accepted until renumbered)."""
    out = {}
    for folder in sorted(Path(archive).iterdir()):
        m = re.match(r"(M\d{3,4}) ", folder.name)
        if m and folder.is_dir() and (folder / "mural.json").exists():
            out[m[1]] = (folder, json.loads((folder / "mural.json").read_text(encoding="utf-8")))
    return out

def save_record(folder, rec):
    p = Path(folder) / "mural.json"
    tmp = p.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(rec, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(p)

def now_iso():
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")

def stem_for(fname):
    return re.sub(r"[^A-Za-z0-9_-]+", "_", Path(fname).stem)

# ---------------------------------------------------------------- public record
def public_record(mid, rec, site, include_reference=False):
    """Build the public entry for one mural from its mural.json and the images already in site/img.
    Private fields (notes, location_history, file paths of hidden items) are left out."""
    site = Path(site)
    publish = {"photo"} | ({"reference"} if include_reference else set())
    photos = []
    for i in rec.get("instances", []):
        if i.get("kind") not in publish or i.get("duplicate_of") or i.get("hide"):
            continue
        stem = stem_for(i["file"])
        t, d = f"img/{mid}/{stem}-t.webp", f"img/{mid}/{stem}-d.webp"
        if not (site / t).exists():
            continue
        photos.append({"f": i["file"], "t": t, "d": d, "year": i.get("year"),
                       "date": (i.get("captured") or "")[:10] or None, "kind": i["kind"],
                       "caption": i.get("caption") or "", "credit": i.get("credit")})
    photos.sort(key=lambda p: (p["year"] or 0, p["date"] or "", p["f"]))
    cover = None
    if (site / f"img/{mid}/cover-t.webp").exists():
        cover = {"t": f"img/{mid}/cover-t.webp", "d": f"img/{mid}/cover-d.webp"}
    loc = rec.get("location") or {}
    reviewed = "topics" in rec
    topics = rec.get("topics") if reviewed else suggested_topics(rec.get("name"))
    topics = {k: list(topics.get(k, [])) for k in TOPIC_KEYS}
    years = sorted({p["year"] for p in photos if p["year"]} |
                   {i["year"] for i in rec.get("instances", []) if i.get("kind") == "photo" and i.get("year")})
    return {
        "id": mid, "name": rec.get("name") or mid, "name_ko": rec.get("name_ko"),
        "lat": loc.get("lat"), "lon": loc.get("lon"),
        "region": region(loc.get("lat"), loc.get("lon")),
        "status": rec.get("status") or "unknown", "artist": rec.get("artist"),
        "description": rec.get("description") or "",
        "topics": topics, "topics_reviewed": reviewed,
        "years": years, "photo_count": sum(1 for i in rec.get("instances", []) if i.get("kind") == "photo"
                                            and not i.get("duplicate_of")),
        "cover": cover, "photos": photos, "edited_at": rec.get("edited_at"),
    }

def write_site_data(site, murals, meta):
    site = Path(site)
    (site / "data").mkdir(parents=True, exist_ok=True)
    data = {"meta": meta, "vocab": VOCAB, "facets": FACET_LABELS, "murals": murals}
    tmp = site / "data" / "murals.json.tmp"
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(site / "data" / "murals.json")

def read_site_data(site):
    return json.loads((Path(site) / "data" / "murals.json").read_text(encoding="utf-8"))

# ---------------------------------------------------------------- applying an edit
EDITABLE = ["name", "name_ko", "artist", "status", "description", "notes"]
STATUSES = ["unknown", "extant", "altered", "faded", "destroyed"]

def apply_edit(rec, body):
    """Apply an admin edit (dict from the browser) to a mural.json record. Returns list of changed fields."""
    changed = []
    for k in EDITABLE:
        if k in body:
            v = body[k]
            v = v.strip() if isinstance(v, str) else v
            if k == "status" and v not in STATUSES:
                raise ValueError(f"status must be one of {STATUSES}")
            if v == "" and k in ("name_ko", "artist"):
                v = None
            if k == "name" and not v:
                raise ValueError("name cannot be empty")
            if rec.get(k) != v:
                rec[k] = v; changed.append(k)
    if "topics" in body:
        t = {}
        for k in TOPIC_KEYS:
            vals = body["topics"].get(k, [])
            if isinstance(vals, str):
                vals = vals.split(",")
            seen = []
            for v in vals:
                v = str(v).strip()
                if v and v not in seen:
                    seen.append(v)
            t[k] = seen
        if rec.get("topics") != t:
            rec["topics"] = t; changed.append("topics")
    if "location" in body:
        lat, lon = body["location"].get("lat"), body["location"].get("lon")
        if lat in ("", None) and lon in ("", None):
            lat = lon = None
        else:
            lat, lon = float(lat), float(lon)
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise ValueError("location out of range")
            lat, lon = round(lat, 6), round(lon, 6)
        old = rec.get("location") or {}
        if (old.get("lat"), old.get("lon")) != (lat, lon):
            if old.get("lat") is not None:
                rec.setdefault("location_history", []).append({**old, "replaced_on": now_iso()[:10]})
            rec["location"] = {"lat": lat, "lon": lon, "source": "site admin edit",
                               "set_on": now_iso()[:10], "note": body["location"].get("note", "")}
            rec.pop("location_suggestion", None)
            changed.append("location")
    if "photos" in body:                       # {file: {"hide": bool, "caption": str}}
        by_file = {i["file"]: i for i in rec.get("instances", [])}
        for f, p in body["photos"].items():
            i = by_file.get(f)
            if not i:
                continue
            for k in ("hide", "caption"):
                if k in p:
                    v = bool(p[k]) if k == "hide" else str(p[k]).strip()
                    if (i.get(k) or ("" if k == "caption" else False)) != v:
                        if v in ("", False): i.pop(k, None)
                        else: i[k] = v
                        if "photos" not in changed: changed.append("photos")
    if changed:
        rec["edited_at"] = now_iso()
    return changed

# ---------------------------------------------------------------- sorting desk
import shutil, statistics
from datetime import datetime as _dt

SKIP_FILES = {"desktop.ini", "cover.ico", "folder.jpg", "thumbs.db", "mural.json"}

def read_exif(path):
    """(capture datetime string or None, (lat, lon) or None) from a photo's metadata. Needs Pillow."""
    try:
        from PIL import Image
        with Image.open(path) as im:
            ex = im.getexif()
            sub = ex.get_ifd(0x8769)
            t = sub.get(0x9003) or ex.get(306)
            when = None
            if t:
                try: when = _dt.strptime(str(t).strip()[:19], "%Y:%m:%d %H:%M:%S").strftime("%Y-%m-%d %H:%M:%S")
                except ValueError: pass
            gps = None
            g = ex.get_ifd(0x8825)
            if g and 2 in g and 4 in g:
                lat = sum(float(v) / 60 ** i for i, v in enumerate(g[2]))
                lon = sum(float(v) / 60 ** i for i, v in enumerate(g[4]))
                if g.get(1) == "S": lat = -lat
                if g.get(3) == "W": lon = -lon
                if abs(lat) > 0.01 and abs(lon) > 0.01:
                    gps = (round(lat, 6), round(lon, 6))
            return when, gps
    except Exception:
        return None, None

def dist_m(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742000 * math.asin(math.sqrt(h))

COORD_IN_NAME = re.compile(r"(3[3-8]\.\d{3,})\s*,\s*(12[4-9]\.\d{3,})")
def coords_in_name(name):
    m = COORD_IN_NAME.search(name)
    return (float(m[1]), float(m[2])) if m else None

def classify_file(name):
    """kind + year for a file arriving in a mural folder."""
    fl = name.lower(); ext = fl.rsplit(".", 1)[-1]
    if ext in ("mp4", "mov", "avi", "mkv"): kind = "video"
    elif ext in ("mp3", "wav", "m4a", "aac"): kind = "audio"
    elif fl.startswith("screenshot") or (ext == "png" and not re.match(r"\d{4}-\d\d-\d\d_\d{6}_", name)): kind = "screenshot"
    else: kind = "photo"
    m = (re.match(r"((?:19|20)\d\d)[-_]\d\d[-_]\d\d", name) or re.search(r"(?:IMG|PXL|VID|Screenshot)_((?:19|20)\d\d)\d{4}", name))
    return kind, int(m[1]) if m else None

def median_point(points):
    if not points: return None
    return (round(statistics.median(p[0] for p in points), 6), round(statistics.median(p[1] for p in points), 6))

REMOVED_DIR = "_removed murals"          # beside By Mural; murals taken off the site in admin

def next_mural_id(archive):
    """Next free number. Removed murals count as taken, so a number is never given to a second mural."""
    archive = Path(archive)
    names = [f.name for f in archive.iterdir()]
    removed = archive.parent / REMOVED_DIR
    if removed.exists():
        names += [f.name for f in removed.iterdir()]
    nums = [int(m[1]) for n in names if (m := re.match(r"M(\d{3,4}) ", n))]
    return f"M{(max(nums) + 1) if nums else 1:04d}"

def photo_gps_point(instances):
    """(median point, n) of the GPS carried by a mural's own files, or (None, 0)."""
    pts = [tuple(i["gps"]) for i in instances if i.get("gps") and not i.get("duplicate_of")]
    return median_point(pts), len(pts)

def new_record(mid, name, lat=None, lon=None, source=None, note=""):
    return {"id": mid, "name": name, "name_ko": None, "catalogued_on": now_iso()[:10], "status": "unknown",
            "location": {"lat": lat, "lon": lon, "source": source if lat is not None else None,
                         "set_on": now_iso()[:10] if lat is not None else None, "note": note},
            "description": "", "artist": None, "notes": "", "instances": []}

def safe_folder_name(text):
    return re.sub(r'[<>:"/\\|?*]+', " ", text).strip().rstrip(".")[:90]
