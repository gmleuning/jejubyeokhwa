"""Jeju Byeokhwa corpus scan.

Reads the public catalogue of the live site, downloads each photo's small
(480 px) preview once, and writes three lists for review:

  results/nonmurals.csv  photos that look like something other than a mural
  results/context.csv    roads, plain buildings, fields and painting in progress
  results/faces.csv      photos that may show a real person (painted faces are set aside)
  results/matches.csv    pairs of mural records that look like the same mural in different years
  results/scores.csv     every photo with its scores, for checking
  results/review.html    the three lists with thumbnails, opened in a browser

It changes nothing on the site or in storage. It never tries to identify anyone:
faces are only counted.

Usage (from PowerShell, in this folder):
  py -3 jejuscan.py --trial      about 400 photos, for a check
  py -3 jejuscan.py              all photos

Options:
  --out PATH     where to keep the cache and results (default: %USERPROFILE%\\jejuscan)
  --trial        about 400 photos, including nearby records from different years
  --seed N       sample seed for --trial (default 7)

Needs: Python 3.10+, and
  py -3 -m pip install torch open_clip_torch opencv-python pillow numpy requests
"""
import argparse
import csv
import html
import json
import math
import os
import random
import sys
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import requests

SITE = "https://jejubyeokhwa.gmleuning.workers.dev"
PHOTOS = "https://pub-5bc0dd1388294453b45e00f7a60bc4e5.r2.dev"
YUNET_URL = ("https://github.com/opencv/opencv_zoo/raw/main/models/"
             "face_detection_yunet/face_detection_yunet_2023mar.onnx")

# Known examples from the hand-checked sample, always included in --trial.
TRIAL_ALWAYS = ["M0046", "M0111", "M0428", "M0846"]

# Zero-shot labels: (group, prompt). "mural" is the group we hope for.
LABELS = [
    ("mural", "a photo of a mural painted on a wall"),
    ("mural", "a photo of street art painted on a building"),
    ("mural", "a photo of a painted wall in a village street"),
    ("mural", "a photo of a faded painting on an outdoor wall"),
    ("mural", "a photo of a painted picture on a fence or seawall"),
    ("mural", "a photo of a street with a mural painted on a wall"),
    ("mural", "a photo of painted water tanks"),
    ("mural", "a photo of a building with a mural, seen from across the street"),
    ("people or event", "a photo of a group of people at an event"),
    ("people or event", "a photo of people at a festival or gathering"),
    ("people or event", "a photo of people sitting together indoors"),
    ("selfie or portrait", "a selfie of a person"),
    ("selfie or portrait", "a portrait photo of a person"),
    ("painting in progress", "a photo of people painting a mural"),
    ("landscape or road", "a photo of farm fields and countryside"),
    ("landscape or road", "a photo of an empty road"),
    ("landscape or road", "a photo of the sea and the coast"),
    ("plain building", "a photo of an ordinary building with plain walls"),
    ("screenshot or map", "a screenshot of a map"),
    ("screenshot or map", "a screenshot of a phone or computer screen"),
    ("poster or sign", "a photo of a printed poster"),
    ("poster or sign", "a photo of a shop sign"),
    ("statue or object", "a photo of a statue or sculpture"),
    ("food or interior", "a photo of food on a table"),
    ("food or interior", "a photo of the inside of a room"),
    ("dark or blurry", "a very dark photo"),
    ("dark or blurry", "a blurry photo"),
]
# Groups that put a photo on the non-mural list; the rest go to the context list.
CONTEXT_GROUPS = {"landscape or road", "plain building", "painting in progress"}
PEOPLE_GROUPS = ("selfie or portrait", "people or event")
PEOPLE_MIN = 0.25         # whole-photo people score that puts a photo on the faces list
FACE_LABELS = [
    (True, "a photograph of a real person's face"),
    (False, "a face painted on a wall"),
    (False, "a cartoon face in a painting"),
    (False, "a face printed on a poster or sign"),
    (False, "the face of a statue"),
]

NONMURAL_MAX = 0.35       # mural probability below this -> listed as non-mural
REAL_FACE_MIN = 0.75      # real-face probability above this -> listed
FACE_SCORE_MIN = 0.80     # face detector confidence
MATCH_SIM = 0.90          # photo-to-photo similarity counted as a link
MATCH_SHOW = 0.93         # best link needed to list a pair with only one link


def get_json(sess, url, tries=4):
    for i in range(tries):
        try:
            r = sess.get(url, timeout=30)
            r.raise_for_status()
            return r.json()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


def load_catalogue(sess):
    idx = get_json(sess, f"{SITE}/data/index.json")
    murals = {}
    for part in idx["parts"]:
        for m in get_json(sess, f"{SITE}/data/i/{part}.json")["murals"]:
            murals[m["id"]] = m
    print(f"{len(murals)} mural records")
    photos = []

    def one(mid):
        d = get_json(sess, f"{SITE}/data/m/{mid}.json")
        return [dict(key=p["k"], mural=mid, file=p["f"], year=p.get("year"),
                     date=p.get("date"), kind=p.get("kind")) for p in d.get("photos", [])]

    with ThreadPoolExecutor(8) as ex:
        for i, rows in enumerate(ex.map(one, sorted(murals))):
            photos.extend(rows)
            if (i + 1) % 100 == 0:
                print(f"  read {i + 1}/{len(murals)} records")
    print(f"{len(photos)} photos")
    return murals, photos


def download_thumbs(sess, photos, cache):
    cache.mkdir(parents=True, exist_ok=True)
    todo = [p for p in photos if not (cache / f"{p['key']}.webp").exists()]
    print(f"downloading {len(todo)} previews ({len(photos) - len(todo)} already here)")

    def one(p):
        path = cache / f"{p['key']}.webp"
        for i in range(4):
            try:
                r = sess.get(f"{PHOTOS}/p/{p['key']}-t.webp", timeout=30)
                if r.status_code == 404:
                    return False
                r.raise_for_status()
                tmp = path.with_suffix(".part")
                tmp.write_bytes(r.content)
                tmp.replace(path)
                return True
            except Exception:
                time.sleep(2 * (i + 1))
        return False

    done = 0
    with ThreadPoolExecutor(8) as ex:
        for ok in ex.map(one, todo):
            done += 1
            if done % 500 == 0:
                print(f"  {done}/{len(todo)}")
    missing = [p for p in photos if not (cache / f"{p['key']}.webp").exists()]
    if missing:
        print(f"  {len(missing)} previews could not be downloaded; they are left out")
    return [p for p in photos if (cache / f"{p['key']}.webp").exists()]


class Clip:
    def __init__(self):
        import open_clip
        import torch
        self.torch = torch
        self.model, _, self.prep = open_clip.create_model_and_transforms(
            "ViT-B-32", pretrained="laion2b_s34b_b79k")
        self.model.eval()
        tok = open_clip.get_tokenizer("ViT-B-32")
        with torch.no_grad():
            self.label_emb = self._text(tok, [t for _, t in LABELS])
            self.face_emb = self._text(tok, [t for _, t in FACE_LABELS])

    def _text(self, tok, texts):
        e = self.model.encode_text(tok(texts)).float()
        return (e / e.norm(dim=-1, keepdim=True)).numpy()

    def images(self, pil_list):
        with self.torch.no_grad():
            x = self.torch.stack([self.prep(im) for im in pil_list])
            e = self.model.encode_image(x).float()
            return (e / e.norm(dim=-1, keepdim=True)).numpy()


def softmax(x):
    x = x - x.max(axis=-1, keepdims=True)
    e = np.exp(x)
    return e / e.sum(axis=-1, keepdims=True)


def label_scores(emb, label_emb):
    probs = softmax(100.0 * emb @ label_emb.T)
    groups = sorted({g for g, _ in LABELS})
    out = []
    for row in probs:
        g = defaultdict(float)
        for (name, _), p in zip(LABELS, row):
            g[name] += float(p)
        out.append(dict(g))
    return out, groups


def face_detector(out_dir):
    import cv2
    model = out_dir / "face_detection_yunet_2023mar.onnx"
    if not model.exists():
        r = requests.get(YUNET_URL, timeout=60)
        r.raise_for_status()
        model.write_bytes(r.content)
    return cv2.FaceDetectorYN.create(str(model), "", (320, 320), FACE_SCORE_MIN, 0.3, 5000)


def find_faces(det, pil):
    import cv2
    rgb = np.array(pil.convert("RGB"))
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    h, w = bgr.shape[:2]
    det.setInputSize((w, h))
    _, faces = det.detect(bgr)
    boxes = []
    if faces is not None:
        for f in faces:
            x, y, fw, fh = [int(v) for v in f[:4]]
            if fw < 12 or fh < 12:
                continue
            m = int(0.25 * max(fw, fh))
            box = (max(0, x - m), max(0, y - m), min(w, x + fw + m), min(h, y + fh + m))
            boxes.append((box, fw * fh / float(w * h)))
    return boxes


def haversine_m(a, b):
    if None in (a.get("lat"), a.get("lon"), b.get("lat"), b.get("lon")):
        return None
    la1, lo1, la2, lo2 = map(math.radians, (a["lat"], a["lon"], b["lat"], b["lon"]))
    d = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return int(6371000 * 2 * math.asin(math.sqrt(d)))


def find_matches(photos, emb, murals, skip):
    """Links each photo to its most similar photo in another record, then
    groups the links by pair of records. Only pairs whose years differ."""
    use = [i for i, p in enumerate(photos) if p["key"] not in skip]
    if len(use) < 2:
        return []
    E = emb[use]
    mid = np.array([photos[i]["mural"] for i in use])
    links = defaultdict(list)
    for s in range(0, len(use), 1000):
        sim = E[s:s + 1000] @ E.T
        for r in range(sim.shape[0]):
            row = sim[r]
            row[mid == mid[s + r]] = -1.0
            j = int(row.argmax())
            if row[j] >= MATCH_SIM:
                a, b = use[s + r], use[j]
                pair = tuple(sorted((photos[a]["mural"], photos[b]["mural"])))
                pa, pb = sorted((photos[a], photos[b]), key=lambda q: q["mural"])
                links[pair].append((float(row[j]), pa["key"], pb["key"], pa["year"], pb["year"]))
    out = []
    for (ma, mb), ls in links.items():
        ya, yb = set(murals[ma].get("years") or []), set(murals[mb].get("years") or [])
        if ya and yb and ya == yb and len(ya) == 1:
            continue  # same single year: probably neighbouring walls, not a year match
        best = max(ls)
        if len(ls) < 2 and best[0] < MATCH_SHOW:
            continue
        out.append(dict(
            mural_a=ma, name_a=murals[ma]["name"], years_a=" ".join(map(str, sorted(ya))),
            mural_b=mb, name_b=murals[mb]["name"], years_b=" ".join(map(str, sorted(yb))),
            links=len(ls), best_similarity=round(best[0], 3),
            distance_m=haversine_m(murals[ma], murals[mb]),
            example_a=best[1], example_b=best[2],
            example_years=f"{best[3]} / {best[4]}"))
    out.sort(key=lambda r: (-r["links"], -r["best_similarity"]))
    return out


def write_csv(path, rows, cols):
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


def write_html(path, nonmurals, context, faces, matches, thumbs_rel):
    def img(k):
        return f'<img loading="lazy" src="{thumbs_rel}/{k}.webp" width="160">'

    def link(mid):
        return f'<a href="{SITE}/#/m/{mid}">{mid}</a>'

    parts = ["<!doctype html><meta charset=utf-8><title>Jeju Byeokhwa scan</title>",
             "<style>body{font-family:sans-serif;margin:1em}td{vertical-align:top;padding:4px;border-bottom:1px solid #ccc}</style>"]
    parts.append(f"<h2>Faces ({len(faces)})</h2><table>")
    for r in faces:
        parts.append(f"<tr><td>{img(r['key'])}</td><td>{link(r['mural'])}<br>{html.escape(r['file'])}<br>"
                     f"{html.escape(r['why'])}</td></tr>")
    parts.append(f"</table><h2>Non-murals ({len(nonmurals)})</h2><table>")
    for r in nonmurals:
        parts.append(f"<tr><td>{img(r['key'])}</td><td>{link(r['mural'])}<br>{html.escape(r['file'])}<br>"
                     f"{html.escape(r['reason'])} (mural score {r['mural_score']})</td></tr>")
    parts.append(f"</table><h2>Context: roads, buildings, painting in progress ({len(context)})</h2><table>")
    for r in context:
        parts.append(f"<tr><td>{img(r['key'])}</td><td>{link(r['mural'])}<br>{html.escape(r['file'])}<br>"
                     f"{html.escape(r['reason'])} (mural score {r['mural_score']})</td></tr>")
    parts.append(f"</table><h2>Same mural, different years? ({len(matches)})</h2><table>")
    for r in matches:
        parts.append(f"<tr><td>{img(r['example_a'])}</td><td>{img(r['example_b'])}</td><td>"
                     f"{link(r['mural_a'])} {html.escape(r['name_a'])} ({r['years_a']})<br>"
                     f"{link(r['mural_b'])} {html.escape(r['name_b'])} ({r['years_b']})<br>"
                     f"example photos from {r['example_years']}; {r['links']} linked photo(s), best similarity {r['best_similarity']}, "
                     f"distance {r['distance_m'] if r['distance_m'] is not None else 'unknown'} m</td></tr>")
    parts.append("</table>")
    path.write_text("\n".join(parts), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(Path(os.environ.get("USERPROFILE", Path.home())) / "jejuscan"))
    ap.add_argument("--trial", action="store_true")
    ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args()

    out = Path(a.out)
    cache, res = out / "thumbs", out / ("results-trial" if a.trial else "results")
    res.mkdir(parents=True, exist_ok=True)
    sess = requests.Session()
    sess.headers["User-Agent"] = "jejuscan/1.0"

    murals, photos = load_catalogue(sess)
    if a.trial:
        rnd = random.Random(a.seed)
        chosen = set(TRIAL_ALWAYS)
        located = [m for m in murals.values() if m.get("lat") is not None and m.get("years")]
        pairs = []
        for i, a in enumerate(located):
            for b in located[i + 1:]:
                if set(a["years"]).isdisjoint(b["years"]):
                    d = haversine_m(a, b)
                    if d is not None and d <= 150:
                        pairs.append((a["id"], b["id"]))
        rnd.shuffle(pairs)
        for a_id, b_id in pairs[:8]:
            chosen.update((a_id, b_id))
        bym = defaultdict(list)
        for p in photos:
            bym[p["mural"]].append(p)
        keep = []
        for mid in sorted(chosen):
            keep.extend(bym[mid][:30])
        rest = [p for p in photos if p["mural"] not in chosen]
        photos = keep + rnd.sample(rest, max(0, min(400 - len(keep), len(rest))))
        print(f"trial includes {min(8, len(pairs))} pairs of nearby records from different years")
        print(f"trial: {len(photos)} photos")
    photos = download_thumbs(sess, photos, cache)

    from PIL import Image
    print("loading the image model (first run downloads about 600 MB)")
    clip = Clip()
    det = face_detector(out)

    emb = np.zeros((len(photos), clip.label_emb.shape[1]), dtype=np.float32)
    t0 = time.time()
    B = 32
    for s in range(0, len(photos), B):
        batch = photos[s:s + B]
        ims = [Image.open(cache / f"{p['key']}.webp").convert("RGB") for p in batch]
        emb[s:s + len(batch)] = clip.images(ims)
        groups, _ = label_scores(emb[s:s + len(batch)], clip.label_emb)
        for p, im, g in zip(batch, ims, groups):
            p["mural_score"] = round(g.get("mural", 0.0), 3)
            p["people_score"] = round(sum(g.get(k, 0.0) for k in PEOPLE_GROUPS), 3)
            non = {k: v for k, v in g.items() if k != "mural"}
            top = max(non, key=non.get)
            p["top_other"], p["top_other_score"] = top, round(non[top], 3)
            boxes = find_faces(det, im)
            p["faces_found"], p["real_faces"], p["largest_face_pct"] = len(boxes), 0, 0.0
            p["best_real_face"] = 0.0
            if boxes:
                crops = [im.crop(b) for b, _ in boxes]
                fe = clip.images(crops)
                fp = softmax(100.0 * fe @ clip.face_emb.T)
                real = fp[:, [i for i, (r, _) in enumerate(FACE_LABELS) if r]].sum(axis=1)
                p["best_real_face"] = round(float(real.max()), 3)
                hits = [(float(r), ar) for r, (_, ar) in zip(real, boxes) if r >= REAL_FACE_MIN]
                p["real_faces"] = len(hits)
                if hits:
                    p["largest_face_pct"] = round(100 * max(ar for _, ar in hits), 1)
        done = s + len(batch)
        if done % 640 < B or done == len(photos):
            rate = done / max(time.time() - t0, 1e-6)
            print(f"  scored {done}/{len(photos)} ({rate:.1f} photos a second)")

    np.save(res / "embeddings.npy", emb)
    for p in photos:
        p["name"] = murals[p["mural"]]["name"]
        p["link"] = f"{SITE}/#/m/{p['mural']}"

    nonmurals, context = [], []
    for p in photos:
        if p["mural_score"] < NONMURAL_MAX:
            p["reason"] = f"looks like: {p['top_other']}"
            if p["kind"] and p["kind"] != "photo":
                p["reason"] += f" (filed as {p['kind']})"
            (context if p["top_other"] in CONTEXT_GROUPS else nonmurals).append(p)
    faces = []
    for p in photos:
        why = []
        if p["real_faces"] > 0:
            why.append(f"{p['real_faces']} face(s) that look real")
        if p["people_score"] >= PEOPLE_MIN:
            why.append("the photo looks like a person or people")
        if why:
            p["why"] = "; ".join(why)
            faces.append(p)
    faces.sort(key=lambda p: -max(p["people_score"], p["best_real_face"]))
    nonmurals.sort(key=lambda p: p["mural_score"])
    context.sort(key=lambda p: p["mural_score"])
    skip = {p["key"] for p in nonmurals}
    matches = find_matches(photos, emb, murals, skip)

    cols = ["key", "mural", "name", "file", "date", "year", "kind", "mural_score",
            "top_other", "top_other_score", "people_score", "faces_found", "real_faces",
            "best_real_face", "largest_face_pct", "link"]
    write_csv(res / "scores.csv", photos, cols)
    write_csv(res / "nonmurals.csv", nonmurals,
              ["key", "mural", "name", "file", "year", "kind", "reason", "mural_score", "link"])
    write_csv(res / "context.csv", context,
              ["key", "mural", "name", "file", "year", "kind", "reason", "mural_score", "link"])
    write_csv(res / "faces.csv", faces,
              ["key", "mural", "name", "file", "year", "why", "people_score", "best_real_face",
               "largest_face_pct", "link"])
    write_csv(res / "matches.csv", matches,
              ["mural_a", "name_a", "years_a", "mural_b", "name_b", "years_b",
               "links", "best_similarity", "distance_m", "example_a", "example_b", "example_years"])
    write_html(res / "review.html", nonmurals, context, faces, matches,
               os.path.relpath(cache, res).replace("\\", "/"))
    print(f"\nnon-murals: {len(nonmurals)}   context: {len(context)}   faces: {len(faces)}   "
          f"possible matches: {len(matches)}")
    print(f"results in {res}")


if __name__ == "__main__":
    sys.exit(main())
