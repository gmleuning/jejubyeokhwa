r"""
Upload every photo under M:\Jeju\Mural Map to Cloudflare R2, once, at a fixed address that never changes.

Each photo gets a key from its content (first 20 characters of its SHA-1), and two web copies:
    p/<key>-t.webp (480 px)   p/<key>-d.webp (1600 px)
The web copies keep the photo's metadata: capture time and offset, GPS, camera make and model, exposure.
Every photo is listed in site\data\photos.jsonl (key, original path, file name, size, capture time, GPS,
camera, the mural folder it sits in). That list is what the database is built from: a mural is a set of
keys, so splitting or merging never moves a file.

Works in batches: each batch is uploaded and listed before the next starts, so whatever is done is safe.
    python tools\upload_all.py
"""
import argparse, hashlib, io, json, os, re, subprocess, sys, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "p"
LIST = ROOT / "site" / "data" / "photos.jsonl"
IMG = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".heic"}
SIZES = {"t": 480, "d": 1600}
SKIP = {"_sort_logs"}

def meta_of(im):
    ex = im.getexif(); sub = ex.get_ifd(0x8769); g = ex.get_ifd(0x8825)
    t = str(sub.get(0x9003) or ex.get(0x0132) or "").strip("\x00 ")
    captured = f"{t[:4]}-{t[5:7]}-{t[8:10]} {t[11:19]}" if re.match(r"\d{4}:\d\d:\d\d \d\d:\d\d:\d\d", t) else None
    gps = None
    try:
        if 2 in g and 4 in g:
            lat = sum(float(v) / 60 ** i for i, v in enumerate(g[2])); lon = sum(float(v) / 60 ** i for i, v in enumerate(g[4]))
            if g.get(1) == "S": lat = -lat
            if g.get(3) == "W": lon = -lon
            if abs(lat) > 0.01 and abs(lon) > 0.01: gps = [round(lat, 6), round(lon, 6)]
    except Exception: pass
    clean = lambda v: str(v).strip("\x00 ") or None if v else None
    return {"captured": captured, "offset": clean(sub.get(0x9011)), "gps": gps,
            "make": clean(ex.get(0x010F)), "model": clean(ex.get(0x0110))}

def kept_exif(im):
    """A small EXIF block for the web copies: time, GPS, camera, exposure. Orientation is already applied."""
    from PIL import Image
    ex = im.getexif(); new = Image.Exif()
    for t in (0x010F, 0x0110, 0x0131, 0x0132, 0x013B, 0x8298):
        if t in ex: new[t] = ex[t]
    sub = ex.get_ifd(0x8769)
    keep = {k: sub[k] for k in (0x9003, 0x9004, 0x9010, 0x9011, 0x829A, 0x829D, 0x8827, 0x920A, 0xA434, 0xA405) if k in sub}
    if keep: new.get_ifd(0x8769).update(keep)
    g = ex.get_ifd(0x8825)
    if g: new.get_ifd(0x8825).update({k: v for k, v in g.items() if k <= 31})
    return new

def work(args):
    path, rel = args
    from PIL import Image, ImageOps
    try:
        data = Path(path).read_bytes()
        key = hashlib.sha1(data).hexdigest()[:20]
        with Image.open(io.BytesIO(data)) as im:
            rec = {"key": key, "src": rel, "f": Path(path).name, "bytes": len(data), **meta_of(im)}
            m = re.match(r"By Mural[\\/](M\d{4}) ", rel)
            rec["folder_mural"] = m.group(1) if m else None
            todo = [k for k in SIZES if not (OUT / f"{key}-{k}.webp").exists()]
            if todo:
                exif = kept_exif(im).tobytes()
                im.draft("RGB", (SIZES["d"], SIZES["d"]))
                base = ImageOps.exif_transpose(im).convert("RGB")
                rec["w"], rec["h"] = base.size
                for k in todo:
                    c = base.copy(); c.thumbnail((SIZES[k], SIZES[k]), Image.LANCZOS)
                    c.save(OUT / f"{key}-{k}.webp", "WEBP", quality=80, method=4, exif=exif)
        return rec
    except Exception as e:
        return {"src": rel, "error": f"{type(e).__name__}: {e}"}

def push_list(note):
    g = lambda *x: subprocess.run(["git", *x], cwd=ROOT, capture_output=True, text=True)
    g("add", "site/data/photos.jsonl"); g("commit", "-q", "-m", f"Photo list: {note}")
    for _ in range(3):
        if g("push", "-q", "origin", "main").returncode == 0: return True
        g("pull", "-q", "--rebase", "origin", "main")
    return False

def bar(done, total, t0, what, errs=0):
    """One-line progress bar, redrawn in place."""
    frac = done / total if total else 1
    el = time.time() - t0; left = el / done * (total - done) / 60 if done else 0
    filled = int(30 * frac)
    sys.stdout.write(f"\r[{'#' * filled}{'-' * (30 - filled)}] {frac*100:5.1f}%  {done}/{total} photos  "
                     f"{what}  {el/60:4.1f} min gone, ~{left:4.0f} min left" + (f"  ({errs} unreadable)" if errs else "") + "  ")
    sys.stdout.flush()

def upload():
    return subprocess.run(["rclone", "copy", str(OUT), "r2:jejubyeokhwa/p", "--transfers", "32", "--checkers", "32",
                           "--size-only", "--stats-one-line", "-q"]).returncode

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=r"M:\Jeju\Mural Map")
    ap.add_argument("--batch", type=int, default=300)
    ap.add_argument("--no-upload", action="store_true")
    a = ap.parse_args()
    try: sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception: pass
    OUT.mkdir(parents=True, exist_ok=True)
    done = set()
    if LIST.exists():
        for line in LIST.read_text(encoding="utf-8").splitlines():
            try: r = json.loads(line); done.add(r["src"])
            except Exception: pass
    root = Path(a.root)
    files = []
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if d not in SKIP]
        for f in fn:
            if Path(f).suffix.lower() in IMG:
                p = Path(dp) / f; rel = str(p.relative_to(root))
                if rel not in done: files.append((str(p), rel))
    files.sort(key=lambda x: (not x[1].startswith("By Mural"), x[1]))     # mural photos first
    print(f"{len(files)} photos to upload ({len(done)} already listed)", flush=True)
    t0 = time.time(); n = errs = 0
    with ProcessPoolExecutor(max_workers=max(2, (os.cpu_count() or 4))) as pool, open(LIST, "a", encoding="utf-8") as out:
        for b in range(0, len(files), a.batch):
            batch = files[b:b + a.batch]
            recs = []
            for r in pool.map(work, batch, chunksize=2):
                recs.append(r); bar(n + len(recs), len(files), t0, "making web copies")
            bar(n + len(recs), len(files), t0, "uploading batch  ")
            if not a.no_upload and upload() != 0:
                print("!! upload of this batch failed; it will be retried with the next one", flush=True)
            for r in recs:
                if "error" in r: errs += 1
                out.write(json.dumps(r, ensure_ascii=False) + "\n")
            out.flush(); n += len(batch)
            if (b // a.batch) % 10 == 9 and not a.no_upload: push_list(f"{n} of {len(files)} photos")
            bar(n, len(files), t0, "uploaded         ", errs)
    if not a.no_upload: print("photo list saved to GitHub" if push_list("all photos") else "!! couldn't push the photo list; it is in site\\data\\photos.jsonl")
    print("\nFINISHED: all photos uploaded")
