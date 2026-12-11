# Folderizes M:\Jeju\Mural Map\2025-2026 Murals: every file goes into a
# "YYYY-MM-DD HHMM" folder. Files join a group when taken <=30 s after the
# previous one, or within 30 min at the same GPS spot (<=100 m). Screenshots
# join the group whose photos are nearest in time. Writes a journal + undo.
# Usage: python folderize_2025_2026.py [--run]   (without --run: plan only)
import os, re, sys, math, csv
from datetime import datetime, timedelta
from PIL import Image

ROOT = r"M:\Jeju\Mural Map\2025-2026 Murals"
LOGS = r"M:\Jeju\Mural Map\_sort_logs"
RUN = "--run" in sys.argv
stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
KST = timedelta(hours=9)

def exif_info(path):
    try:
        ex = Image.open(path).getexif()
    except Exception:
        return None, None
    sub = ex.get_ifd(0x8769)
    t = sub.get(0x9003) or ex.get(306)
    dt = None
    if t:
        try: dt = datetime.strptime(str(t).strip()[:19], "%Y:%m:%d %H:%M:%S")
        except ValueError: pass
    gps = None
    g = ex.get_ifd(0x8825)
    try:
        if g and 2 in g and 4 in g:
            lat = sum(float(v) / 60 ** i for i, v in enumerate(g[2]))
            lon = sum(float(v) / 60 ** i for i, v in enumerate(g[4]))
            if g.get(1) == "S": lat = -lat
            if g.get(3) == "W": lon = -lon
            if abs(lat) > 0.01 or abs(lon) > 0.01: gps = (lat, lon)
    except Exception:
        pass
    return dt, gps

def name_time(n):
    m = re.match(r"PXL_(\d{8})_(\d{6})", n)          # Pixel names are UTC
    if m: return datetime.strptime(m[1] + m[2], "%Y%m%d%H%M%S") + KST
    for pat in (r"(?:IMG|Screenshot|SquarePic)_(\d{8})[_-](\d{6})", r"^(\d{8})_(\d{6})"):
        m = re.search(pat, n)
        if m: return datetime.strptime(m[1] + m[2], "%Y%m%d%H%M%S")
    m = re.match(r"(\d{4})-(\d\d)-(\d\d) (\d\d)_(\d\d)_(\d\d)", n)
    if m: return datetime(*map(int, m.groups()))
    return None

def dist_m(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742000 * math.asin(math.sqrt(h))

items, shots = [], []
for n in sorted(os.listdir(ROOT)):
    p = os.path.join(ROOT, n)
    if not os.path.isfile(p) or n.lower() in ("desktop.ini", "cover.ico", "folder.jpg"):
        continue
    dt, gps = exif_info(p) if n.lower().endswith((".jpg", ".jpeg", ".png")) else (None, None)
    src = "exif"
    if dt is None:
        dt, src = name_time(n), "name"
    if dt is None:
        dt, src = datetime.fromtimestamp(os.path.getmtime(p)), "mtime"
    rec = dict(name=n, t=dt, gps=gps, src=src)
    is_shot = n.lower().endswith(".png") and gps is None
    (shots if is_shot else items).append(rec)

items.sort(key=lambda r: r["t"])
groups = []
for r in items:
    g = groups[-1] if groups else None
    if g:
        gap = (r["t"] - g[-1]["t"]).total_seconds()
        last_gps = next((x["gps"] for x in reversed(g) if x["gps"]), None)
        same_place = r["gps"] and last_gps and dist_m(r["gps"], last_gps) <= 100 and gap <= 1800
        if gap <= 30 or same_place:
            g.append(r); continue
    groups.append([r])
for s in shots:   # screenshots go with the photos nearest in time
    if not groups: groups.append([s]); continue
    best = min(groups, key=lambda g: min(abs((x["t"] - s["t"]).total_seconds()) for x in g))
    best.append(s)

plan, used = [], set()
for g in groups:
    first = min(x["t"] for x in g if x not in shots) if any(x not in shots for x in g) else min(x["t"] for x in g)
    base = first.strftime("%Y-%m-%d %H%M")
    folder, k = base, 2
    while folder in used or (os.path.exists(os.path.join(ROOT, folder)) and not RUN and False):
        folder = f"{base} ({k})"; k += 1
    used.add(folder)
    for x in g:
        plan.append((x["name"], folder, x["t"].strftime("%Y-%m-%d %H:%M:%S"), x["src"],
                     f"{x['gps'][0]:.6f},{x['gps'][1]:.6f}" if x["gps"] else ""))

print(f"files {len(plan)}  folders {len(groups)}  screenshots {len(shots)}")
srcs = {}
for p in plan: srcs[p[3]] = srcs.get(p[3], 0) + 1
print("time source:", srcs)
sizes = sorted(len(g) for g in groups)
print("folder sizes: singles", sizes.count(1), "max", sizes[-1], "median", sizes[len(sizes) // 2])

tag = "run" if RUN else "plan"
with open(os.path.join(LOGS, f"folderize_2025_2026_{tag}_{stamp}.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["file", "folder", "time", "time_source", "gps"]); w.writerows(plan)

if RUN:
    q = lambda s: "'" + s.replace("'", "''") + "'"
    undo = os.path.join(LOGS, f"undo_folderize_2025_2026_{stamp}.ps1")
    with open(undo, "w", encoding="utf-8-sig") as u:
        u.write(f"# Undo folderize of 2025-2026 Murals, run {stamp}\n# Run the covers undo script first if covers were added.\n")
        moved = 0
        for name, folder, *_ in plan:
            d = os.path.join(ROOT, folder)
            os.makedirs(d, exist_ok=True)
            src, dst = os.path.join(ROOT, name), os.path.join(d, name)
            if os.path.exists(dst):
                print("SKIP exists:", dst); continue
            os.rename(src, dst)
            u.write(f"Move-Item -LiteralPath {q(dst)} -Destination {q(src)}\n")
            moved += 1
        for folder in sorted(used):
            u.write(f"Remove-Item -LiteralPath {q(os.path.join(ROOT, folder))} -ErrorAction SilentlyContinue\n")
    print("moved", moved, "undo:", undo)
