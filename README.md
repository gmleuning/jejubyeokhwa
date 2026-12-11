# Jeju Byeokhwa (제주 벽화) — a public archive and map of Jeju's murals

A public-scholarship archive of the murals of Jeju Island, built from Grant Leuning's own photographs (2013 onward). The conceptual framework is his paper "Byeokhwa on Jeju Island: Four Modes of Located Representation".

Live site: https://jejubyeokhwa.gmleuning.workers.dev  ·  Code: this repository (`gmleuning/jejubyeokhwa`)

This README describes the system as it is on 11 December 2026 (afternoon) and the design it is being moved to. Read section 2 before running anything: several old tools in this repository will damage the live data if run.

---

## 1. The design we are moving to

**The website is the archive.** Nothing on the site depends on a local drive.

| Piece | What it holds | Where |
|---|---|---|
| **Photos** | Each photo uploaded once, at a fixed address taken from its content: `p/<key>-t.webp` (480 px) and `p/<key>-d.webp` (1600 px). The web copies keep the photo's metadata: capture time and time offset, GPS, camera make and model, exposure. A photo never moves and is never renamed. | Cloudflare R2 storage bucket `jejubyeokhwa` (public at `https://pub-5bc0dd1388294453b45e00f7a60bc4e5.r2.dev/`) |
| **Database** | The only master copy of the archive: the murals, the photos and their metadata, and which photo belongs to which mural. A split, merge, removal, caption or rename is one database write and shows at once. | Cloudflare D1 database **`jeju-byeokhwa`** |
| **Public snapshot** | A JSON copy of the public parts of the database, rewritten by the Worker after every edit. Visitors read this, not the database (see the limits below). | R2, e.g. `data/murals.json` |
| **Worker** | Serves the site, the admin login and the editing API. | Cloudflare Worker `jejubyeokhwa` (`worker/index.js`, `functions/api/[[path]].js`) |
| **GitHub** | Code only. No archive data, no edit queue, no editing by commits. | this repository |
| **Original files** | Full-size originals are kept wherever Grant chooses. The site never reads them. | not part of the system |

**Database tables (planned):**
- `murals`: `id` (M0000), `name`, `name_ko`, `lat`, `lon`, `region`, `status`, `artist`, `description`, `notes` (private), `topics` (JSON), `topics_reviewed`, `cover_key`, `removed_at`, `edited_at`.
- `photos`: `key` (content key), `file` (original file name), `src` (original path, for provenance), `captured`, `offset`, `lat`, `lon`, `make`, `model`, `width`, `height`, `kind`, `caption`, `hidden`.
- `placements`: `photo_key`, `mural_id`, `added_at`, `how` (e.g. "GPS within 25 m", "Canon, 6.5 min from PXL_…", "admin split"). A photo with no placement is **unsorted**.
- `history`: one row per admin action (split, merge, remove, restore, edit) so any action can be undone.

**Sorting happens on the site.** Admin gets an *Unsorted* view of photos with no mural. Matching by time and GPS (for example, the Canon camera records no GPS, so its shots are matched to phone photos taken within 15 minutes) becomes a suggestion shown next to each photo. It is never a filter that silently keeps photos off the site.

**Adding new photos:** one tool, pointed at any folder (camera card, download). It uploads web copies with metadata, adds the photos to the database as unsorted, and that is all. No archive drive, no folder reorganising.

**Cloudflare free-plan limits that shape this design** (checked 11 December 2026 on Cloudflare's D1 pricing and limits pages):
- D1: 5 million rows read per day, 100,000 rows written per day, 5 GB storage in total, 500 MB per database, 50 queries per Worker request. On the free plan, queries fail for the rest of the day once a daily limit is reached.
- A full archive is about 13,000 photo rows. If every visitor's page load read the whole database, the read limit would allow only a few hundred visits a day. That is why visitors read the public snapshot, and only admin actions touch the database.
- R2: 10 GB stored, 1 million writes and 10 million reads a month free, no charge for data served.

---

## 2. Where things stand (11 December 2026)

**Working now**
- The live site: map, mural pages, browse (including search by photo file name), topics.
- Live admin (log in with "Admin" at the bottom of any page): edit fields, location and topics; click photos to hide or show them; split photos off into a new or existing mural (stays in split mode for the next group); merge into another mural; remove a mural (one click, with Undo). Maps on mural pages show nearby murals.
- Data on the site: 762 murals, 6,473 photos (85 murals without a location).

**How it works today (the old design, being replaced)**
- Site data is the file `site/data/murals.json` in this repository. Every admin edit commits a new version of that file to GitHub, and Cloudflare then redeploys the site. That is why an edit takes one to two minutes to reach visitors, and why two things changing the file at the same moment collide.
- Edits are also queued in `site/data/edits/` to be replayed onto the M: drive by the old build. Removed murals are listed in `site/data/removed.json` (their numbers are retired and they can be restored).
- Web copies are at `img/<mural number>/<file name>-t.webp` / `-d.webp` in R2. Their metadata was stripped. The site's data knows each photo's day but not its time or GPS; full times and GPS were only in the `mural.json` files on M:.

**Done since the move began**
- Photo upload to the new fixed addresses finished (`tools/upload_all.py`): 31,398 files read, 3 unreadable. Every photo's web copies, with metadata, are in R2 at `p/<key>-t.webp` and `p/<key>-d.webp`. The list of them is `site/data/photos.jsonl`. It holds original paths, camera and GPS, so it is kept off the public site (`site/.assetsignore`).
- The `jeju-byeokhwa` database is connected to the Worker by its ID; the stray `jejubyeokhwa` database is deleted.
- The tables (`db/schema.sql`: murals, photos, placements, history) are applied by the Worker itself. `/api/db/status` lists them with row counts.

**Still to do before the import**
- About 6,300 Canon photos were never on the site. A run late on 10 December on M: attached 594 of them to 58 murals (nearest mural within 15 minutes) and grouped the other 5,767 into 170 visit folders numbered from M0768. Those numbers clash with the live site's M0768 and M0769, so they are treated as visit groups, not mural numbers.
- Live-site edits still queued in `site/data/edits/` are not replayed under the new design; they only matter as a record when importing.

**Old tools removed (11 December).** The old design's tools (`build-all.bat`, `start-muralmap.bat`, `accession.bat`, `ingest-check.bat`, `ingest-execute.bat`, `number-clusters.bat`, `repair.bat`, `upload-r2.bat` and the Python build, sort and serve tools behind them) are deleted from this repository; git history keeps them. Copies left on the M: or B: drives still rebuild the site's data from M: and would overwrite edits made on the site, so do not run them there either. `tools/upload_all.py` stays: it defines how photo keys and web copies are made.

---

## 3. Next steps, in order

Do these one at a time; each one is checked before the next starts.

1. ~~Finish the photo upload.~~ Done 11 December.
2. ~~Connect the `jeju-byeokhwa` database.~~ Done 11 December.
3. ~~Create the tables.~~ Done 11 December (applied by the Worker from `db/schema.sql`).
4. **Import.**
   - Murals from the current `site/data/murals.json` (all live edits included) and from `removed.json` (as removed rows, so their numbers stay retired and Undo still works).
   - Photos from `site/data/photos.jsonl`.
   - Placements: a photo already on the site goes to the mural it is on now (matched by file name and date). The Canon photos from the 10 December run go where that run put them: the 594 to their nearest murals, the 5,767 into one new no-location mural per visit, numbered after the highest number used so far. Anything that cannot be matched is left unsorted, never dropped.
   - Check counts against the photo list before going on.
5. **Switch the Worker to the database:** every admin action becomes a database write plus a rewrite of the public snapshot; the site reads the snapshot; photo addresses become `p/<key>`. Remove editing by commits and the edit queue. Check that an edit shows on the public site within seconds.
6. **Unsorted view in admin**, with time and GPS suggestions shown per photo.
7. **Add-photos tool** for new material (upload with metadata, add as unsorted). Long runs show a progress bar.
8. **Retire the old pipeline:** (old tools already deleted) delete `site/data/murals.json`, `site/data/edits/`, `site/data/removed.json`, the old `img/` web copies (once nothing points at them) and this section of the README.
9. **Backups:** a scheduled export of the database to R2. D1 also keeps 7 days of point-in-time recovery on the free plan.

---

## 4. Working rules for this project

For anyone working on this, Claude included:
- The website is the archive. Nothing may depend on a local drive.
- When a requirement changes, change the design from the bottom up and say so first; do not patch the top layer.
- Ask before acting on an assumption; when a question is asked, wait for the answer.
- Say in one line what is about to change before changing the site, files or accounts.
- Find the actual cause of a fault from evidence (logs, history, measurement) before proposing a fix.
- Carry changes through to done (commit, push, deploy) rather than handing over commands.
- Every long-running command shows a progress bar in its window.
- No "are you sure" prompts: destructive actions take one click and offer Undo.
- Photo metadata is kept everywhere: in the database and in the web copies.

---

## 5. Decisions on record

- Murals have four-digit numbers (M0000). A removed mural's number is never reused.
- Street-view captures appear publicly. Video is published; audio is not.
- The Busan mural is removed. All mural names are to be renamed. The interface is to be bilingual.
- Licence: the most anarchist licence possible (ideally, anything using the photos becomes public domain). Wording not yet chosen.
- Open: basemap (currently OpenStreetMap tiles; a self-hosted map extract in R2 is planned), domain name.
