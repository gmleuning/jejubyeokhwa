r"""
Build the one-time import of the archive into the jeju-byeokhwa database.

Reads (all in this repository):
    site/data/photos.jsonl   every uploaded photo (key, original path, metadata)
    site/data/murals.json    the live site's murals, with every edit made on the site
    site/data/removed.json   removed murals (imported as removed rows)
Writes, to the folder given with --out (default: ../jejubyeokhwa-import, outside the repository,
because the import holds original paths and GPS and this repository is public):
    import.json   {"murals": [...], "photos": [...], "placements": [...]}, loaded through the
                  admin page's Import button
    REPORT.md     what every rule did, every new mural, every unsorted photo, every disagreement

Placement rules, first match wins (Grant's decisions of 11 December 2026):
  1. A photo on the live site goes to the mural it is on now.
  2. A photo in a numbered mural folder on M: that is not on the site: a Canon photo with no GPS was
     attached by time on 10 December and is placed visibly; any other is placed but hidden.
  3. A photo in an "Unnamed visit" folder (Canon visits with no phone photo within 15 minutes)
     goes to a new no-location mural, one per visit, numbered after the highest number in use.
  4. _removed murals\M0xxx goes to that removed mural; _inbox\m0003 goes to M0003.
  5. Everything else is unsorted (no placement): "no sort info", metadata quarantine, By Mural
     folders without a mural number. Nothing is dropped.
Left out: the old site's web copies and icons, folder.jpg covers, _ingest_aside "already in archive",
"lower-quality copies" and "outside Jeju", and _match_review test sheets.

    python tools/build_import.py [--out FOLDER]
"""
import argparse, collections, json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "site" / "data"
TODAY = "2026-12-11"

def source(src):
    s = src.replace("/", "\\")
    low = s.lower()
    if s.startswith("muralmap (moved to B)"): return None, "old site web copies and icons"
    if low.endswith("\\folder.jpg") or low == "folder.jpg": return None, "folder.jpg covers"
    if s.startswith("_ingest_aside\\already"): return None, "_ingest_aside: already in archive"
    if s.startswith("_ingest_aside\\lower"): return None, "_ingest_aside: lower-quality copies"
    if s.startswith("_ingest_aside\\outside"): return None, "_ingest_aside: outside Jeju"
    if s.startswith("_match_review"): return None, "_match_review test sheets"
    if s.startswith("_ingest_aside\\no sort"): return "nosort", "_ingest_aside: no sort info"
    if s.startswith("metadata quarantine"): return "quarantine", "metadata quarantine"
    if s.startswith("_removed murals"): return "removed", "_removed murals"
    if s.startswith("_inbox"): return "inbox", "_inbox"
    if s.startswith("By Mural\\_duplicate copies"): return "dup", "By Mural: duplicate copies"
    if s.startswith("By Mural\\"): return "bymural", "By Mural"
    return "other", "other"

def folder_of(src):
    parts = src.replace("/", "\\").split("\\")
    return parts[1] if len(parts) > 2 else ""

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", default=str(ROOT.parent / "jejubyeokhwa-import"))
    a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)

    raw = [json.loads(l) for l in open(DATA / "photos.jsonl", encoding="utf-8")]
    unreadable = [r for r in raw if "f" not in r]
    rows = [r for r in raw if "f" in r]
    site = json.load(open(DATA / "murals.json", encoding="utf-8"))
    removed = json.load(open(DATA / "removed.json", encoding="utf-8"))

    src_counts = collections.Counter(); kept = []
    for r in rows:
        kind, label = source(r["src"]); src_counts[(label, kind is not None)] += 1
        if kind: r["_kind"] = kind; kept.append(r)
    by_name = collections.defaultdict(list)
    for r in kept: by_name[r["f"]].append(r)
    by_key = collections.defaultdict(list)
    for r in kept: by_key[r["key"]].append(r)

    photos = {}        # key -> photo row
    placements = {}    # (key, mural) -> how
    disagreements, unmatched_site = [], []
    def add_photo(r, **extra):
        p = photos.get(r["key"])
        if p is None:
            g = r.get("gps") or [None, None]
            p = photos[r["key"]] = {"key": r["key"], "file": r["f"], "src": r["src"], "bytes": r.get("bytes"),
                "captured": r.get("captured"), "utc_offset": r.get("offset"), "lat": g[0], "lon": g[1],
                "make": r.get("make"), "model": r.get("model"), "width": r.get("w"), "height": r.get("h"),
                "kind": "photo", "caption": None, "credit": None, "hidden": 0, "added_at": TODAY}
        for k, v in extra.items():
            if v not in (None, ""): p[k] = v
        return p
    rule_counts = collections.Counter()

    # ---- rule 1: on the live site now (removed murals' entries count too, as removed rows)
    site_murals = [(m, False) for m in site["murals"]] + [(x["entry"], True) for x in removed if x.get("entry")]
    for m, is_removed in site_murals:
        for ph in m["photos"]:
            cands = by_name.get(ph["f"], [])
            if not cands: unmatched_site.append((m["id"], ph["f"])); continue
            keys = {c["key"] for c in cands}
            pick = [c for c in cands if c.get("folder_mural") == m["id"]]
            if not pick and ph.get("date"):
                pick = [c for c in cands if (c.get("captured") or "")[:10] == ph["date"]]
            if not pick: pick = cands
            if len({c["key"] for c in pick}) > 1:
                pick = sorted(pick, key=lambda c: (c["_kind"] != "bymural", c["src"]))
                disagreements.append(f"{m['id']}: file name {ph['f']} matches {len(keys)} different photos; took {pick[0]['src']}")
            c = pick[0]
            if c.get("folder_mural") and c["folder_mural"] != m["id"] and c["_kind"] == "bymural":
                disagreements.append(f"{m['id']}: {ph['f']} sat in the M: folder of {c['folder_mural']}; the site wins")
            add_photo(c, kind=ph.get("kind") or "photo", caption=ph.get("caption"), credit=ph.get("credit"))
            if (c["key"], m["id"]) not in placements:
                placements[(c["key"], m["id"])] = "on the site, 11 Dec"; rule_counts["1 on the site"] += 1
    on_site = {k for (k, _) in placements}

    # ---- rule 2: numbered mural folders not on the site;  rule 3: Canon visits;  rule 4: own folders
    site_ids = {m["id"] for m in site["murals"]} | {x["id"] for x in removed}
    visits = collections.defaultdict(list)   # folder name -> rows
    unsorted = {}                            # key -> reason
    hidden_by_mural, canon_by_mural = collections.Counter(), collections.Counter()
    for r in kept:
        k = r["key"]
        if k in on_site: continue
        fold = folder_of(r["src"])
        if r["_kind"] == "bymural":
            if re.match(r"M\d{4} Unnamed visit", fold):
                visits[re.sub(r"^M\d{4} ", "", fold)].append(r); continue
            mid = r.get("folder_mural")
            if mid and mid in site_ids:
                canon = (r.get("make") or "").lower().startswith("canon") and not r.get("gps")
                if canon:
                    add_photo(r); placements.setdefault((k, mid), "Canon, attached by time on 10 Dec (folder on M:)")
                    canon_by_mural[mid] += 1
                else:
                    p = add_photo(r)
                    if (k, mid) not in placements:
                        p["hidden"] = 1; placements[(k, mid)] = "in its M: folder, not on the site: hidden"
                        hidden_by_mural[mid] += 1
                continue
            unsorted.setdefault(k, f"By Mural folder without a mural number: {fold}")
        elif r["_kind"] == "removed":
            mm = re.match(r"(M\d{4})", fold)
            if mm and mm.group(1) in site_ids:
                add_photo(r); placements.setdefault((k, mm.group(1)), "in its removed mural's folder on M:"); continue
            unsorted.setdefault(k, f"_removed murals, folder without a known number: {fold}")
        elif r["_kind"] == "inbox":
            mm = re.match(r"m(\d{4})", r["f"], re.I)
            if mm:
                add_photo(r); placements.setdefault((k, "M" + mm.group(1)), "_inbox, named for this mural"); continue
            unsorted.setdefault(k, "_inbox")
        elif r["_kind"] == "quarantine":
            unsorted.setdefault(k, "metadata quarantine: " + "\\".join(r["src"].split("\\")[1:-1]))
        elif r["_kind"] == "nosort":
            unsorted.setdefault(k, "_ingest_aside: no sort info")
        elif r["_kind"] == "dup":
            unsorted.setdefault(k, "By Mural duplicate copies, no other copy found")
        else:
            unsorted.setdefault(k, "other: " + r["src"])

    # new no-location murals, one per Canon visit, in date order
    nums = [int(i[1:]) for i in site_ids if re.match(r"M\d{4}$", i)]
    nxt = max(nums) + 1
    new_murals = []
    for name in sorted(visits, key=lambda n: re.search(r"\((.*)\)", n).group(1) if re.search(r"\((.*)\)", n) else n):
        rs = [r for r in visits[name] if r["key"] not in on_site]
        keys = []
        for r in rs:
            add_photo(r)
            if r["key"] not in keys: keys.append(r["key"])
        if not keys: continue
        mid = f"M{nxt:04d}"; nxt += 1
        for k in keys: placements.setdefault((k, mid), "Canon visit, no phone photo within 15 min")
        first = sorted(keys, key=lambda k: photos[k]["captured"] or "")[0]
        new_murals.append({"id": mid, "name": name, "photos": len(keys), "cover_key": first})

    # a photo that got a placement is not unsorted; every remaining kept photo gets a photo row
    placed = {k for (k, _) in placements}
    for k in list(unsorted):
        if k in placed: del unsorted[k]
    for k, reason in unsorted.items(): add_photo(by_key[k][0])
    # pick the src of a placed copy, or of the copy that explains the unsorted reason
    # (add_photo already kept the first copy it saw, which is the one the rule used)

    # ---- mural rows
    def mural_row(m, removed_at=None):
        return {"id": m["id"], "name": m["name"], "name_ko": m.get("name_ko"), "lat": m.get("lat"), "lon": m.get("lon"),
            "region": m.get("region"), "status": m.get("status") or "unknown", "artist": m.get("artist"),
            "description": m.get("description") or None, "notes": None,
            "topics": json.dumps(m.get("topics") or {}, ensure_ascii=False), "topics_reviewed": 1 if m.get("topics_reviewed") else 0,
            "cover_key": None, "removed_at": removed_at, "edited_at": m.get("edited_at")}
    murals = [mural_row(m) for m in site["murals"]]
    for x in removed:
        e = x.get("entry") or {"id": x["id"], "name": x.get("name") or x["id"]}
        murals.append(mural_row(e, removed_at=x.get("removed_on") or TODAY))
    empty_topics = json.dumps({"mode": [], "distinction": [], "address": [], "signifiers": [], "tags": []})
    for n in new_murals:
        murals.append({"id": n["id"], "name": n["name"], "name_ko": None, "lat": None, "lon": None, "region": "Location unknown",
            "status": "unknown", "artist": None, "description": None, "notes": None, "topics": empty_topics,
            "topics_reviewed": 0, "cover_key": n["cover_key"], "removed_at": None, "edited_at": None})
    # covers: the site's covers were separate folder.jpg images, so no photo matches them.
    # Default: the mural's newest visible own photo.
    mural_photos = collections.defaultdict(list)
    for (k, mid) in placements: mural_photos[mid].append(k)
    for m in murals:
        if m["cover_key"]: continue
        ks = [k for k in mural_photos.get(m["id"], []) if not photos[k]["hidden"]]
        own = [k for k in ks if photos[k]["kind"] == "photo"] or ks
        if own: m["cover_key"] = sorted(own, key=lambda k: photos[k]["captured"] or "")[-1]

    imp = {"built": TODAY, "murals": murals, "photos": list(photos.values()),
           "placements": [{"photo_key": k, "mural_id": mid, "added_at": TODAY, "how": how} for (k, mid), how in placements.items()]}
    (out / "import.json").write_text(json.dumps(imp, ensure_ascii=False), encoding="utf-8")

    # ---- report
    L = []; w = L.append
    w(f"# Import report ({TODAY})\n")
    w("Nothing has been written to the database yet. This report shows what the import will write.\n")
    w("## Totals\n")
    w(f"- Murals: {len(murals)} ({len(site['murals'])} from the site, {len(removed)} removed, {len(new_murals)} new Canon-visit murals)")
    w(f"- Photos: {len(photos)} different photos ({sum(p['hidden'] for p in photos.values())} hidden)")
    w(f"- Placements: {len(placements)}")
    w(f"- Unsorted (no placement): {len(unsorted)}")
    w(f"- Site photos with no matching uploaded photo: {len(unmatched_site)}")
    w(f"- Unreadable files in the photo list: {len(unreadable)}\n")
    w("Database rows written: about " + f"{len(murals) + len(photos) + len(placements):,}" + " (free limit: 100,000 a day).\n")
    w("## Sources in the photo list\n\n| Source | Rows | Used |\n|---|---|---|")
    for (label, used), n in sorted(src_counts.items(), key=lambda x: -x[1]): w(f"| {label} | {n:,} | {'yes' if used else 'left out'} |")
    w("\n## Placements by rule\n\n| Rule | Placements |\n|---|---|")
    hc = collections.Counter(placements.values())
    for how, n in hc.most_common(): w(f"| {how} | {n:,} |")
    w(f"\n## Hidden photos (in a mural's M: folder, not on the site): {sum(hidden_by_mural.values())}\n")
    for mid, n in sorted(hidden_by_mural.items()): w(f"- {mid}: {n}")
    w(f"\n## Canon photos attached by time, placed visibly: {sum(canon_by_mural.values())} in {len(canon_by_mural)} murals\n")
    for mid, n in sorted(canon_by_mural.items()): w(f"- {mid}: {n}")
    w(f"\n## New Canon-visit murals: {len(new_murals)}\n\n| Number | Name | Photos |\n|---|---|---|")
    for n in new_murals: w(f"| {n['id']} | {n['name']} | {n['photos']} |")
    w(f"\n## Unsorted photos: {len(unsorted)}, by reason\n")
    for reason, n in collections.Counter(unsorted.values()).most_common(): w(f"- {reason}: {n}")
    w(f"\n## Site photos with no matching uploaded photo: {len(unmatched_site)}\n")
    w("These are on the site now but no uploaded original has the same file name. They would not be imported.\n")
    for mid, f in unmatched_site: w(f"- {mid}: {f}")
    w(f"\n## Disagreements: {len(disagreements)}\n")
    for d in disagreements: w(f"- {d}")
    w("\n## Covers\n\nThe site's covers are separate folder.jpg images that match no photo, so each mural's cover is set to its newest visible photo of its own. Covers can be changed after the import.")
    (out / "REPORT.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print(f"wrote {out/'import.json'} and {out/'REPORT.md'}")
    print(f"murals {len(murals)}  photos {len(photos)}  placements {len(placements)}  unsorted {len(unsorted)}  unmatched site photos {len(unmatched_site)}")

if __name__ == "__main__":
    main()
