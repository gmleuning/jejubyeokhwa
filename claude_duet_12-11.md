# Jeju Byeokhwa: plan from here to a site ready for full review

Written 11 December 2026. This plan covers everything between now and a site that can be reviewed from top to bottom as if it were finished. Each stage below ends with a check. The next stage starts only after that check passes.

Where this plan and the old material in `formerly M (tainted plan do not use except for fixing errors)` disagree, this plan and Grant's own decisions win. That folder is used only as a source of facts: capture times, which folder a photo sat in, and hidden flags. Nothing in it is followed as a plan.

---

## 0. Where things stand

- **Database:** `jeju-byeokhwa` (Cloudflare D1) is connected to the Worker by its ID. The stray `jejubyeokhwa` database has been deleted.
- **Tables:** `db/schema.sql` defines `murals`, `photos`, `placements` and `history`. The Worker applies it itself. `/api/db/status` lists each table with its row count. Not yet confirmed after the last deploy: that page should show four tables with 0 rows.
- **Photos:** `upload_all` finished (31,398 files; 3 unreadable). Each photo's web copies are in R2 at `p/<key>-t.webp` and `p/<key>-d.webp`. The list of them is `site/data/photos.jsonl` on GitHub.
- **Site:** still the old design. Its data is `site/data/murals.json`: 762 murals, 6,473 photos, highest number M0769. Removed murals are in `removed.json` (M0047, M0049, M0052, M0206, M0239, M0675, M0766). Every edit is still a GitHub commit.

---

## 1. What goes into the archive (Grant's decisions, 11 December)

The photo list has 31,395 readable rows but only 27,962 different photos, because the same photo often sat in more than one place. Decisions by source:

| Source in the photo list | Rows | Decision |
|---|---|---|
| `muralmap (moved to B)\site\img` and `\vendor`: the old site's web copies and map icons | 12,597 | **Leave out** |
| `folder.jpg` (Windows folder-cover images made by `set-folder-covers.ps1`) | 968 | **Leave out** |
| `_ingest_aside\already in archive` | 1,704 | **Leave out** (redundant) |
| `_ingest_aside\lower-quality copies of archive photos` | 414 | **Leave out** (redundant) |
| `_ingest_aside\outside Jeju` | 464 | **Leave out** |
| `_ingest_aside\no sort info (future project)` | 404 | **Include, as unsorted.** Sorting them is what the site is for. |
| `By Mural` (excluding `folder.jpg`) | 14,618 | **Include** |
| `metadata quarantine` | 164 (+3 unreadable) | **Include, in their own folders** (see 1a) |
| `_removed murals` | 51 | **Include, in their own folders:** each goes with its removed mural (M0047, M0049, M0052, M0206, M0239, M0675) |
| `_inbox` | 1 (`m0003 2025-04 Naver.png`) | **Include, in its own folder:** the name marks it for M0003 |
| `_match_review\test_sheets` | 10 | Not covered by the decisions. See open question Q1. |

**Result: 15,238 rows, which are 13,521 different photos** (one database row per photo). `By Mural\_duplicate copies` (1,580 rows) needs no decision: every one of them is the same photo as one stored elsewhere, so they merge into the photos stored elsewhere automatically.

### 1a. "In their own folders": how this plan reads it

Photos in these sources are placed in murals according to the folder they sat in. They are not left unsorted.

- `_removed murals\M0xxx …` goes to that removed mural. Its row stays removed, so the photos are kept and come back if the mural is restored.
- `_inbox\m0003 …` goes to M0003.
- `metadata quarantine\…` goes one mural per lowest folder (e.g. `2019 Murals\620 Jeju-si - Samyang\Samyang Beach`), as a new no-location mural named after that folder. Q2 below asks whether this is right. Some of these folders name places that already have murals (Samyang Beach, North of Market Mural), and `2016 murals` alone holds 106 photos, which is more like a year folder than a mural.

---

## 2. How each photo is placed (the import rules)

These rules are applied in order. The first rule that fits decides where the photo goes. Every placement records how it was made in `placements.how`.

1. **On the live site now.** If the photo's file name is on the site, it goes to the mural it is on now, because the live site holds Grant's latest edits. All 6,473 site photos are in the list. Nine file names sit in two murals on the site; those are told apart by the M: folder they sat in, and failing that by date. Only three site photos disagree with their M: folder: the M0225 splits that made M0768 and M0769. The site wins. `how = "on the site, 11 Dec"`.
2. **Hidden on the site.** If a photo sits in a mural's folder but was hidden on the site, it gets a placement but stays hidden (`photos.hidden = 1`), so Grant's hide is kept and can be undone. Hide flags are read from the `mural.json` backups in the tainted folder (`mural_json_backups`). These are factual records of his edits, not a plan. This is the likely explanation for most of the 92 photos that sit in numbered mural folders but are not on the site; Q3 covers any it doesn't explain.
3. **Canon photos attached by time (594).** These go to the mural that the 10 December run chose: nearest phone photo with GPS within 15 minutes, nearer mural when two are about equally close. The run had already moved them into those murals' folders on M:, so the folder each photo sat in (recorded in the photo list) already carries the decision. `attach_by_time_20261211_000019.md` is used only to check that the two agree. `how = "Canon, N min from <phone photo>"`.
4. **Canon visits with nothing within 15 minutes (5,767 photos, 170 visits).** On M: these sat in folders M0768–M0937. Those numbers clash with the site, which already uses M0768 and M0769. Each visit becomes **a new no-location mural numbered from M0770 upward**, in date order, named like the existing unnamed sites, e.g. `Unnamed visit (2017-09-17 14:05)`. Q4 asks about the naming. `how = "Canon visit, no phone photo within 15 min"`.
5. **The "own folders" sources** (section 1a).
6. **Everything else is unsorted.** These are:
   - the 404 "no sort info" photos;
   - the 112 `By Mural` photos in folders without a mural number (mostly 2016 screenshots, e.g. `2016-07-23 0921 Screenshots (5 photos)`);
   - anything rules 1–5 cannot place.

   Nothing is ever dropped.

**Mural rows:**
- The 762 site murals are imported with every field as it is now, including topics and edited-at.
- The seven removed murals are imported as removed rows, so their numbers stay retired and Undo works.
- The new murals from rules 4–5 are added after them.
- Each mural's cover photo is taken from the site's current cover, matched by file name.

**Photo rows** take from the photo list: file name, original path, size, capture time, time offset, GPS, camera make and model, width and height. The kind comes from the site (`photo` or `reference`); new photos are `photo`. Captions and credits come from the site where they exist.

**Daily limits:** about 13,500 photo rows, about 15,000 placement rows and about 1,000 mural rows. That is about 30,000 rows written, against a free limit of 100,000 a day.

---

## 3. Stages

### Stage 1: Import

- **Build.** An admin-only import action in the Worker. The import has to run inside Cloudflare, because this session cannot reach Cloudflare directly. A script in the repository (`tools/build_import.py`) applies section 2 to `photos.jsonl`, `murals.json`, `removed.json` and the hide flags. It writes the result as import files in `db/import/`, split into parts small enough for one Worker request each. The Worker reads those parts from its own files and writes them in batches. The admin page shows a progress bar. Re-running the import is harmless: a row that is already there is skipped.
- **Before it runs,** the script writes `db/import/REPORT.md`: counts for every rule in section 2, every new mural with its photo count, every unsorted photo, and every disagreement between the M: folders, the site and the 10 December run. **Grant reads the report before the import is run.**
- **Check:**
  - `/api/db/status` shows the counts from the report.
  - A spot check of five murals (one ordinary, one split, one removed, one Canon visit, one quarantine folder) shows the right photos.
  - The Worker confirms that a web copy exists in R2 for every photo row. It lists `p/` through the bucket binding, so this needs no outside access.

### Stage 2: Switch the site to the database

- **Worker reads:** the admin pages read the database directly.
- **Worker writes:** every admin action is one database write plus one `history` row that holds what's needed to undo it. The actions are:
  - edit fields, location and topics
  - caption
  - hide and show
  - split into a new or existing mural
  - merge
  - remove, restore and Undo
- **Public snapshot:** after each write, the Worker rewrites the public snapshot in R2 (e.g. `data/murals.json`). It holds only public fields: no `notes`, no hidden photos. Visitors read the snapshot, never the database (section 1 of the README explains the free-plan limits behind this).
- **Pages:** the map, browse, topics and mural pages read the snapshot. Photo addresses become `p/<key>-t.webp` / `-d.webp`. Year headers inside a mural come from capture dates.
- **Removed:** editing by GitHub commits, the edit queue, and the Worker's GitHub token use.
- **Check:** make one edit of each kind on the live site. Each shows on the public site within seconds, and each can be undone.

### Stage 3: Unsorted view in admin

- Admin gets an *Unsorted* view: photos with no placement, grouped by day, showing capture time, camera and GPS where present.
- Each photo shows a suggested mural:
  - nearest located mural within 25 m by GPS;
  - otherwise the mural of a GPS phone photo taken within 15 minutes;
  - otherwise nothing.
- Placing photos works with the same multi-select as split: pick photos, then choose a mural or "new mural". Suggestions are only shown. Nothing is placed automatically.
- No-location murals (the Canon visits) are listed in the same view, so they can be merged into located murals.
- **Check:** place a few unsorted photos and merge one Canon visit into a located mural, then undo both.

### Stage 4: Add-photos tool

- `tools/add_photos.py`, started from `ADD_PHOTOS.bat` with a folder (camera card, download).
- It makes the web copies with their metadata kept and uploads them to `p/<key>`. It adds the photos to the database as unsorted through an admin upload action, and skips photos already in the archive.
- It shows a progress bar in the window. It touches no local archive and reorganises no folders.
- **Check:** run it on a small test folder. The photos appear in Unsorted with their capture time and GPS.

### Stage 5: Backups

- A scheduled Worker run (a cron trigger, e.g. weekly) exports every table to `backups/<date>.json` in R2. It keeps the last eight exports.
- D1's own 7-day point-in-time recovery stays on as well.
- **Check:** trigger one export by hand and confirm the file is there with the right row counts.

### Stage 6: Retire the old pipeline

- **Delete:**
  - the old tools listed in the README as "do not run", and the old Python build and sort tools that only served them;
  - `site/data/murals.json`, `site/data/edits/`, `site/data/removed.json`;
  - the old `img/` web copies in R2, once nothing points at them.
- **Rewrite the README:** describe the system as built, and drop the "where things stand" and "do not run" sections.
- `photos.jsonl` stays in the repository as the upload record, or moves to R2. See Q6.
- **Check:** a full search of the code finds no reference to `img/`, `murals.json` in `site/data`, the edit queue, or M:.

**Then:** the site is ready for Grant's top-to-bottom review.

---

## 4. Open questions (needed before Stage 1 runs)

- **Q1.** `_match_review\test_sheets` (10 files, e.g. `B0098__M142__0.75.jpg`). These look like comparison sheets made by an old matching tool, not photographs. Leave out?
- **Q2.** `metadata quarantine`: one new mural per lowest folder, as in 1a? Or should folders that name an existing mural go to it? Should `2016 murals` (106 photos) be unsorted rather than one mural? The Busan folder (`612 Busan …`) would join the removed Busan mural M0052. Is that right?
- **Q3.** Any of the 92 photos in numbered mural folders that are not on the site and are not explained by a hide flag: placed and visible, placed but hidden, or unsorted?
- **Q4.** Names for the 170 Canon-visit murals: `Unnamed visit (date time)`, or the same pattern the site already uses for unnamed sites (`Unnamed site, <region> (date)`)? These murals have no location, so their region is "Location unknown".
- **Q5.** Video. The decision on record is that video is published (without audio), but the uploaded list has no video files: `upload_all` took only images. Should video be uploaded as part of this work (silent web copies, R2), or later?
- **Q6.** After the import, does `photos.jsonl` stay in the repository as the upload record, or move to R2 with the backups? It holds original file paths. It is not public on the site today, but it will become public if it stays in `site/`.

---

## 5. What this session needs to check its own work

This session cannot reach `jejubyeokhwa.gmleuning.workers.dev` or the R2 public address, so every check above currently needs Grant to open a page. Allowing those two hosts in claude.ai → Settings → Capabilities would let Claude run the checks itself and report.
