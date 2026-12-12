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
| **Public files** | JSON copies of the public parts of the database (no private notes, no hidden photos). After every edit the Worker rewrites only the murals it touched. Visitors read these, not the database (see the limits below). | R2: `data/index.json` (which parts exist), `data/i/00.json`… (the index, 100 mural numbers per part), `data/m/M0001.json` (one mural and its photos), `data/f/00.json`… (photo file names, for search). The Worker serves them at `/data/…`. |
| **Worker** | Serves the site, the admin login and the editing API. | Cloudflare Worker `jejubyeokhwa` (`worker/index.js`, `functions/api/[[path]].js`) |
| **GitHub** | Code only. No archive data, no edit queue, no editing by commits. | this repository |
| **Original files** | Full-size originals are kept wherever Grant chooses. The site never reads them. | not part of the system |

**Database tables (planned):**
- `murals`: `id` (M0000), `name`, `name_ko`, `lat`, `lon`, `region`, `status`, `artist`, `description`, `notes` (private), `topics` (JSON), `topics_reviewed`, `cover_key`, `removed_at`, `edited_at`.
- `photos`: `key` (content key), `file` (original file name), `src` (original path, for provenance), `captured`, `offset`, `lat`, `lon`, `make`, `model`, `width`, `height`, `kind`, `caption`, `hidden`.
- `placements`: `photo_key`, `mural_id`, `added_at`, `how` (e.g. "GPS within 25 m", "Canon, 6.5 min from PXL_…", "admin split"). A photo with no placement is **unsorted**.
- `photo_dates`: dates the admin gave to photos with no capture time (`date`, `how`). `photo_hash`: each photo's fingerprint for the duplicate finder.
- `history`: one row per admin action (edit, split, merge, remove, restore, undo), holding what is needed to undo it. Admin → *changes* lists them with Undo.

**Sorting happens on the site.** Admin gets an *Unsorted* view of photos with no mural. Matching by time and GPS (for example, the Canon camera records no GPS, so its shots are matched to phone photos taken within 15 minutes) becomes a suggestion shown next to each photo. It is never a filter that silently keeps photos off the site.

**Adding new photos:** one tool, pointed at any folder (camera card, download). It uploads web copies with metadata, adds the photos to the database as unsorted, and that is all. No archive drive, no folder reorganising.

**Cloudflare free-plan limits that shape this design** (checked 11 December 2026 on Cloudflare's D1 pricing and limits pages):
- D1: 5 million rows read per day, 100,000 rows written per day, 5 GB storage in total, 500 MB per database, 50 queries per Worker request. On the free plan, queries fail for the rest of the day once a daily limit is reached.
- A full archive is about 13,000 photo rows. If every visitor's page load read the whole database, the read limit would allow only a few hundred visits a day. That is why visitors read the public snapshot, and only admin actions touch the database.
- R2: 10 GB stored, 1 million writes and 10 million reads a month free, no charge for data served.

---

## 2. Where things stand (11 December 2026)

**Working now**
- The live site: map, mural pages, browse (including search by photo file name), topics. The map opens on a random spot on Jeju (marked), with the list ordered nearest to it first.
- Live admin (log in with "Admin" at the bottom of any page; the login stays in that browser for a year, or until *log out*). On a mural page the photos sit right under the title, larger, for visitors and admin alike. Admin adds a column on the right:
  - At the top: *Remove this mural* (one click, with Undo), *Split off photos…*, *Merge this into…*, and *See these photos on the timeline*.
  - *Possibly the same*: up to five murals that look like this one, each with *Keep this*, *Keep the other* (a merge, with Undo) and *Not the same* (never suggested again for that pair).
  - The fields: Korean title, artist, status, description, private notes, topics, tags, location.
  - Click the title to rename it. Click a photo to hide or show it (shift-click for a run of photos); its ⤢ button opens it large with a caption box, *Make cover* and *Hide*; the *Make cover* button along the bottom of each shown photo sets the cover directly. The cover is never a hidden photo: hiding it moves the cover to the newest shown photo, and the server enforces the same on save. The *+* after the tags adds a tag. The *Cluster* box under Status marks an entry that is really several different murals not yet split apart: the public pages label it, and Browse's admin menu has a *Clusters* filter for working through them.
  - **Enter saves and you stay on the mural** (Ctrl+Enter in the description or notes); in a review queue it opens the next mural instead. Every save shows a note with Undo in the bar at the bottom of the window, which takes its own space and covers nothing.
  - The location (map, then latitude and longitude, then any suggestions from nearby photos) is at the top of the edit column.
- Admin → *timeline*: every dated photo in time order, grouped into runs by mural; unsorted runs have a red dashed border and the gap since the photo before is shown. Select photos (shift-click for a run) and move them to a mural or a new one, with Undo. *Next unsorted* jumps to the next photo that is in no mural.
- Admin → *possibly the same*: every pair of murals that are 40 m apart or less, or were photographed within 20 minutes of each other and are 150 m apart or less, closest first, with the same three buttons.
- Admin → *Browse*: *Review these one by one* opens the murals shown, in order, as a review queue. On each one, **Enter saves and opens the next** (a mural whose topics were automatic suggestions is saved even if nothing changed, which marks them reviewed); *Skip* and *Previous* move without saving; after the last one you are back at the list. *Select for a bulk change* lets you click murals (shift-click for a run) and add or take off a mode, distinction, address, signifier or tag, set the status, or mark topics reviewed, 20 murals per request, with one Undo.
- *Location from nearby photos*: on a mural with no location, and on Admin → *needs location*, places taken from photos shot within 30 minutes of the mural's own photos: a photo's GPS, or else the location of the mural that photo belongs to. *Use* fills the location (on the mural page you still save; on the list it saves at once, with Undo). On the 11 December data it finds a suggestion for 59 of the 255 murals with no location; most of the rest are Canon visits with nothing located nearby in time.
- Admin → *undated photos*: the 134 photos with no capture time, grouped by mural, with suggestions from the file name (a full time, a date or a year), from the same picture's original, and from the day or year of the other photos in the same folder. A given date is kept in `photo_dates`; a full time also becomes the photo's capture time, so it shows on the timeline. Undo works.
- Admin → *duplicate photos*: photos that look alike (the same picture saved at different sizes, crops or exports), by a fingerprint of each web copy (a 64-bit difference hash). The fingerprints are made once in the admin's browser (*Make the missing fingerprints*, about 13,500 requests to the Worker; it can be stopped and continued) and kept in `photo_hash`. *Keep only this one* hides the others in the group, with Undo.
- Data on the site (after the import on 11 December): 939 murals, 13,521 photos, 12,847 of them placed in a mural.

**The switch to the database (built 11 December; live once the import and first publish are done)**
- Admin edits now write to the database, never to GitHub. Each one rewrites the public files of the murals it touched, so it shows within seconds, and each can be undone (right away, or later from Admin → *changes*). Private notes can be edited on the live site; they stay in the database.
- Until the first publish, visitors still see the old `site/data/murals.json` and its `img/` web copies (the site falls back to it when `data/index.json` is missing). Editing works only after the import.
- The Worker no longer uses a GitHub token. `GITHUB_TOKEN` can be deleted from the Worker's secrets.
- Web copies are at `img/<mural number>/<file name>-t.webp` / `-d.webp` in R2. Their metadata was stripped. The site's data knows each photo's day but not its time or GPS; full times and GPS were only in the `mural.json` files on M:.

**Done since the move began**
- Photo upload to the new fixed addresses finished (`tools/upload_all.py`): 31,398 files read, 3 unreadable. Every photo's web copies, with metadata, are in R2 at `p/<key>-t.webp` and `p/<key>-d.webp`. The list of them is `site/data/photos.jsonl`. It holds original paths, camera and GPS, so it is kept off the public site (`site/.assetsignore`).
- The `jeju-byeokhwa` database is connected to the Worker by its ID; the stray `jejubyeokhwa` database is deleted.
- The tables (`db/schema.sql`: murals, photos, placements, history) are applied by the Worker itself. `/api/db/status` lists them with row counts.

**Still to do before the import**
- About 6,300 Canon photos were never on the site. A run late on 10 December on M: attached 594 of them to 58 murals (nearest mural within 15 minutes) and grouped the other 5,767 into 170 visit folders numbered from M0768. Those numbers clash with the live site's M0768 and M0769, so they are treated as visit groups, not mural numbers.

**Old tools removed (11 December).** The old design's tools (`build-all.bat`, `start-muralmap.bat`, `accession.bat`, `ingest-check.bat`, `ingest-execute.bat`, `number-clusters.bat`, `repair.bat`, `upload-r2.bat` and the Python build, sort and serve tools behind them) are deleted from this repository; git history keeps them. Copies left on the M: or B: drives still rebuild the site's data from M: and would overwrite edits made on the site, so do not run them there either. `tools/upload_all.py` stays: it defines how photo keys and web copies are made.

---

## 3. Next steps, in order

Do these one at a time; each one is checked before the next starts.

1. ~~Finish the photo upload.~~ Done 11 December.
2. ~~Connect the `jeju-byeokhwa` database.~~ Done 11 December.
3. ~~Create the tables.~~ Done 11 December (applied by the Worker from `db/schema.sql`).
4. ~~Switch the Worker to the database.~~ Built 11 December: every admin action is a database write plus a rewrite of the touched murals' public files; the site reads those files; photo addresses are `p/<key>`. Editing by commits and the edit queue are gone.
5. ~~Import and publish.~~ Done 11 December. `python tools/build_import.py --out <folder outside this repository>` writes `import.json` and `REPORT.md` (placement rules are in the script's header). Grant reads the report; then, logged in on the live site, Admin → *import* → choose `import.json` → *Import into the database*, then *Check web copies*, then *Publish the public files*. Re-running any of them is harmless. Then check that an edit shows on the public site within seconds and that its Undo works.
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
