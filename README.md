# Jeju Byeokhwa (제주 벽화) — a public archive and map of Jeju's murals

A digital humanities archive of the public murals of Jeju Island, built from Grant Leuning's own photographs (2013 onward, about 10,000 images).

Each mural has a permanent four-digit id (`M0001`, `M0002`…) and its own page and address (`…/#/m/M0005`) for citation and sharing.

The views are linked through those ids:
- The **Map** view pairs the map with a scrolling list. Clicking a list entry flies the map to its pin, and clicking a pin highlights the entry.
- Every pin and list entry opens the mural's page.
- Every mural page links back to its place on the map.

The site is organised by mural and by place, not by year. A year is only ever a sub-header inside a mural.

## Quick start (on your PC)

1. Double-click **`start-muralmap.bat`**. The first time, it asks in its window for a new admin password. The site then opens at `http://localhost:8000/`.
2. To edit, click **Admin** at the bottom of any page and log in. Each mural page gets an edit form, and **Save** writes straight into that mural's `mural.json`.
3. Run **`build-all.bat`** once to make web copies of all your photos (15–30 minutes the first time). Until then, each mural shows its folder cover, and only the ten test murals show their full photo sets.

The site has five views:
- **Map**: all located murals, with a linked list.
- **Murals**: every mural in one scroll, photos under year headers.
- **Browse**: search plus filters.
- **Topics**: browse by mode, distinction, wall/art address, signifier, tag, region, year and status.
- **About**.

The topic vocabulary comes from "Byeokhwa on Jeju Island: Four Modes of Located Representation". For now, each mural's topics are guesses made from its title, labelled "not yet reviewed". They become reviewed when you save that mural in admin.

---

## 1. Bare-bones infrastructure

```
 M: drive (never uploaded)                 GitHub repo                     Cloudflare
 ─────────────────────────                 ───────────                     ──────────
 By Mural\M0005 …\                          site\index.html, app.js,   ──►  Pages: serves the site
   2013-06-07_161458_IMG_3679.JPG  ──┐       style.css, vendor\             (rebuilt on every push)
   …original photos…                 │     site\data\murals.json
   mural.json   ◄── GPS tool edits   ├──►  (the only data file)
                                     │
            tools\build_site.py  ────┘──►  web-size images  ─────────►  R2: serves the images
            (run on your PC)                (480 px + 1600 px WebP,
                                             metadata stripped)
```

| Piece | What it does | Cost |
|---|---|---|
| **Originals + `mural.json`** on M: | The source of truth. One `mural.json` per mural folder lists every instance (photo, capture, video) of that mural and holds its location. Originals never leave your drive. | 0 |
| **`tools\build_site.py`** (Python + Pillow, run locally) | Reads the `mural.json` files, makes two web copies of each photo (480 px thumbnail, 1600 px display, WebP, rotation fixed, EXIF dropped), and writes `site\data\murals.json`. Re-runs skip images that haven't changed. | 0 |
| **GitHub repository** | Holds the site code and `murals.json`. The images are not committed to it. | 0 |
| **Cloudflare Pages** | Builds and serves the static site from the repository. Free plan: up to 20,000 files per site, 25 MiB per file, 500 builds a month. | 0 |
| **Cloudflare R2** | Holds the web-size images. Free tier: 10 GB-month of storage, 1 million writes and 10 million reads a month, and no charge for data served. | 0 at this scale |
| **Basemap** | Test: OpenStreetMap's standard tiles. Public site: a Protomaps (PMTiles) extract of Jeju stored in the same R2 bucket, so the map doesn't depend on someone else's tile server. | 0 |
| **Domain name** (optional) | Without one the site lives at `<name>.pages.dev`. | The only likely cost; check the registrar price |

**Why images go on R2 and not into Pages.** The test build came to about 177 KB per photo for both sizes together, so 10,000 photos is roughly 1.8 GB. That is well inside R2's free 10 GB. As two files per photo it is also 20,000 files, which is exactly Pages' free-plan cap before any HTML or code. GitHub Pages is not an option for the images either, because of its size limits.

**Why no database.** 181 murals (more later) with a few thousand photos is a ~1 MB JSON file the browser loads once, and search, filters and the year headers all run in the browser. The only server code is the small admin function, which runs only on `/api/*` and stores edits as commits to the repository, so there is still nothing to host or pay for.

### Live setup (done 10 December 2026)
- **Code:** GitHub repository `gmleuning/jejubyeokhwa`, working copy at `B:\0_ReSource\jejubyeokhwa`. The originals stay on M:, and the tools still read and write there, so M: must be plugged in to build, sort or edit locally.
- **Photos:** R2 bucket `jejubyeokhwa`, public at `https://pub-5bc0dd1388294453b45e00f7a60bc4e5.r2.dev/img/…`. `app.js` (`IMG_BASE`) uses that address on the web and `site\img` on this PC. After a build that adds or changes photos, run **`upload-r2.bat`**: it sends only new or changed files.
- **Site:** a Cloudflare **Worker** with static assets (Cloudflare's current replacement for Pages), at `https://jejubyeokhwa.gmleuning.workers.dev`. Every push to `main` redeploys it. `wrangler.jsonc` holds the settings. Static files are served directly, and only `/api/*` runs code (`worker\index.js`, which calls `functions\api\[[path]].js`), so ordinary visits stay free and unlimited.
- **Live admin:** Worker → Settings → Variables and Secrets holds `ADMIN_PASSWORD`, `SESSION_SECRET` and `GITHUB_TOKEN` (a fine-grained token with Contents read/write on this one repository). `GITHUB_REPO` is in `wrangler.jsonc`. Without the secrets, admin login on the live site says editing isn't available, and the site still works.
- **To publish:** after a build, run `upload-r2.bat`, then commit and push from the B: folder.
- **Still to do:** swap the OSM tile layer in `app.js` for the PMTiles basemap.

---

## 2. The mural file (`mural.json`)

There is one in every `By Mural\M0000 …` folder. The GPS tool and the build script read it; you can also edit it by hand.

```json
{
  "id": "M0006",
  "name": "Palm",
  "name_ko": null,
  "catalogued_on": "2026-12-09",
  "status": "unknown",                       // or "destroyed"; set from the folder name for now
  "location": { "lat": 33.3068535, "lon": 126.8264333,
                "source": "folder name",     // or "photo GPS (median of n)" or "GPS tool: …"
                "set_on": null, "note": "" },
  "description": "", "artist": null, "notes": "",
  "instances": [
    { "file": "2013-06-07_162218_IMG_3693.JPG", "kind": "photo", "year": 2013,
      "captured": "2013-06-07 16:22:18" },
    { "file": "2015 - Palm 33.3068535,126.8264333.png", "kind": "reference", "year": 2015,
      "note": "street-view capture (source to confirm…); year = imagery year in filename" },
    { "file": "2016-08-01_095840_IMG_3254 33.3078951,126.819589.JPG", "kind": "photo",
      "year": 2016, "duplicate_of": "2016-08-01_095840_IMG_3254.JPG" }
  ]
}
```

- **`kind`**: `photo` (yours, dated from EXIF), `reference` (a street-view / Naver capture: someone else's image, and its year is the year of the imagery), `screenshot` (phone screenshot), `screen-capture` (a desktop capture of your own archive, not documentation), `video`, `audio`, `derivative` (a crop).
- **`duplicate_of`**: the file is a copy of another file in the same folder. It is kept in the record but never published.
- **`hide": true`** on any instance keeps it off the site.
- **`location_history`**: the GPS tool adds this when it replaces an existing location, so earlier locations stay on record.
- **`location_suggestion`**: a location guessed from other GPS-tagged photos taken within 5 minutes. The GPS tool offers it, but it is only saved as the location if you accept it.
- When you sort new photos into a mural folder, run the build with `--refresh-catalog`. It adds them to that `mural.json` and reports any listed files that have gone missing.

---

## 3. The test set: ten murals with documentation across several years

The site as delivered holds all 181 murals: 98 on the map, each with its folder cover. These ten also have their full multi-year photo sets built (76 images).

| id | mural | location | your photos (count) | reference captures (imagery years) |
|---|---|---|---|---|
| M0002 | Musical (destroyed) | 33.305630, 126.811239 | 2013 (2) | 2011, 2013, 2014, 2017 |
| M0003 | Seongsan Ilchubang (Destroyed) | 33.304017, 126.809895 | 2013 (1) | 2011, 2013, 2014, 2017 |
| M0004 | Dopey Fish | 33.306893, 126.814157 | 2013 (2) | 2015 |
| M0005 | Graffiti House | 33.307613, 126.815084 | 2013 (7) | 2011, 2015, 2017, 2019 |
| M0006 | Palm | 33.306854, 126.826433 | 2013, 2016 (14) | 2015 |
| M0007 | Whaleforms | 33.306853, 126.827156 | 2013 (2) | 2015 |
| M0022 | Mod Waterfall - 서림수산 - Seorim Fish Farm | 33.243635, 126.216718 | 2013 (2) | 2015 |
| M0043 | Waterfall with Bros | 33.288470, 126.755772 | 2013 (1) | 2011, 2019 |
| M0044 | Sheared Mural with Silverstein Swatches | 33.294821, 126.764145 | 2013 (1) | 2011, 2013, 2014, 2017, 2018, 2019 |
| M0142 | Jeju City Hall | 33.499174, 126.530274 | 2016, 2019 (20) | — |

**What this test does and doesn't show.** Among the 181 mural folders as sorted so far, only three hold your own photos from more than one year: M0006, M0142, and M0045 (The Masterpiece, Suwon-ri: 825 photos, left out as too large for a first test). The other eight murals above are multi-year only because of the street-view captures you saved. The test was therefore built with `--include-reference` so the year headers have something to show. Without that flag the public build publishes only your photos (see Rights). Revisits still in the unassigned date folders may add multi-year coverage of your own once they are sorted in. The organization analysis (§5) shows that so far only five located murals have GPS-matched 2025–26 revisits.

To rebuild the test from the originals:

```
python tools\build_site.py --only M0002,M0003,M0004,M0005,M0006,M0007,M0022,M0043,M0044,M0142 --include-reference
```

---

## 4. Admin editing

**On your PC** (`start-muralmap.bat`, which runs `tools\serve.py`):
- Log in with the password you set on first run. To change it, run `python tools\serve.py --set-password`.
- Each mural page gets a form. The photos come first:
  - Click a photo to hide it (it dims and says "hidden"); click again to show it. Shift-click hides or shows a range.
  - Each photo can have a caption.
- Below the photos you can edit:
  - the title, Korean title, artist, status and public description;
  - private notes, which are never published;
  - mode, distinction and address (checkboxes), signifiers and tags;
  - the location, by typing it or clicking the map.
- **Save** writes into the mural's `mural.json` on M: and updates the site at once.
- **Split off photos…** (above the photos) is for a mural whose photos turn out to be of more than one wall.
  - Click the photos that belong elsewhere; they get a blue frame. Shift-click marks a range.
  - Then either name a new mural (it gets the next free number) or type an existing mural's number (`M0050`, or just `50`), and press **Split**.
  - The files move to that mural's folder on M:, with their entries. Copies marked `duplicate_of` go with their original, and each moved entry records `split_from`.
  - Their web copies move too, so both murals show correctly at once.
  - If a mural's location was worked out from its photos' GPS ("photo GPS (median of n)"), it is recomputed for both murals. The old location goes into `location_history`.
  - Save other edits first: Split refuses while the form has unsaved changes.
  - An undo script is written to `_sort_logs\undo_split_<time>.ps1`.
- **Remove this mural** (at the top of the page) is for an entry that shouldn't exist at all.
  - After you confirm, the whole folder moves to `M:\Jeju\Mural Map\_removed murals\`, with its `mural.json` marked `removed_on`. The mural leaves the site.
  - Its number is never given to another mural: new numbers skip anything in `_removed murals`.
  - An undo script is written to `_sort_logs\undo_remove_<time>.ps1`.
  - The web copies stay in `site\img` and R2 but are no longer linked from anywhere.
- Saving also marks that mural's topics as reviewed.
- In admin mode, Browse gains two filters: "Needs a location" and "Topics not reviewed".
- The server only listens on this computer.
- Changes made with the GPS tool show up on the site automatically.

**On the live site** (after going live, using `functions\api\[[path]].js`):
- The same login and form are used.
- Each save becomes one commit to the GitHub repository. It updates `site\data\murals.json`, so the edit appears after the site redeploys, usually within a minute or two.
- It also queues the edit in `site\data\edits\M0000.json`.
- The next time you run `build_site.py` on your PC, the queued edits are applied to the matching `mural.json` files on M: and the queue is cleared. Pull from GitHub first, so the queue is on your PC.
- Private notes can't be edited on the live site and are never sent to GitHub.
- A photo hidden on the live site can only be un-hidden from the local copy.
- Split and Remove work on the live site too. They change the site at once (after the redeploy) and are queued like other edits. At your next build on the PC, the queue moves the files on M: to match: split photos go to the new or other mural's folder (a new mural gets the number the live site gave it), and a removed mural's folder goes to `_removed murals`. Removed numbers are listed in `site\data\removed.json` so the live site never reuses them. Anything that can't be carried out (for example, a number already taken on M:) stays in the queue and the build says why.
- `wrangler.jsonc` has `keep_vars: true`, so a push no longer wipes the password and GitHub key set in the dashboard.
- This function was tested against a simulated GitHub API, not a real Cloudflare deployment. Do one test edit after going live.

## 5. Sorting desk (`tools\sort.html`): from a location to the right mural

Opened at `http://localhost:8000/tools/sort.html` while `start-muralmap.bat` is running, or from **sorting desk** in the admin bar.

1. **Pick a folder** from the unassigned folders in `By Mural` (the date, burst and GPS-cluster folders). On first open, the server reads the GPS in every folder's photo metadata in the background. The list can then show folders with GPS, folders without, or all of them.
2. **Tick the photos of one mural.** The photos are at the top, all ticked when a folder opens.
   - Use **Uncheck all** and **Select all** to start over.
   - Click a photo to tick or untick it, and shift-click to tick a range. Unticked photos are dimmed.
   - Use 🔍 to enlarge a photo, for example to read a location off an in-situ map screenshot.
3. **Check the location** (below the photos). It falls back in this order:
   - the GPS in the ticked photos' metadata (their median);
   - coordinates in a file or folder name;
   - a location you type, paste or click (including from a screenshot, or one found on foot).

   The nearest three murals are shown with their cover photos.
   - If two or more murals are within 100 m, it's flagged as a **cluster site**, and only those within 30 m are marked likely.
   - Each photo with GPS shows which of the three candidates it's closest to.
4. **Act from the bar pinned to the bottom of the screen:**
   - **1 / 2 / 3** (buttons or keys): attach the ticked photos to one of the nearest murals.
   - **Attach** to another mural by typing its number.
   - **New mural**: type a name and press Enter. It gets the next free number (M0183…), the current location, and a folder named without coordinates.
   - **Not a mural**: the ticked files move to `M:\Jeju\Mural Map\Not murals\<folder name>\`.

   Moved photos are added to the mural's `mural.json` with date, GPS and the folder they came from. A mural that had no location gets this one.
5. **You stay on the folder** with nothing ticked, so you can do the next mural, and so on until the folder is empty. An emptied folder's leftover cover files go to `_sort_logs\emptied_folders\` and the folder is removed.

   **Watch out with folder-name coordinates:** they're one point for the whole folder. Several new murals made from the same 2019 cluster folder would share an identical location unless you click each one's spot on the map first. You can also fix them later in the GPS tool.
6. **Undo:** every action writes its own `_sort_logs\undo_sortdesk_<time>.ps1`, which moves the files back and restores the mural.json from a backup. If you undo several, run the newest first. Every move is also listed in `_sort_logs\sortdesk_journal.tsv`.

After a sorting session, run `build-all.bat` so the moved photos get web copies and appear on the site.

## 5b. GPS tool (`tools\gps-tool.html`)

Opened at `http://localhost:8000/tools/gps-tool.html` while `start-muralmap.bat` is running. Use Edge or Chrome, which are the browsers that can write to a folder.

1. **Open the "By Mural" folder.** All mural files load, and located murals appear as dots on the map.
2. **Give it a location** in any form: `33.5152, 126.5263`, the numbers in the wrong order (it swaps them), degrees-minutes-seconds, a Google Maps link (it reads the place pin, not the view centre), or a Kakao Map link. You can also click the map or drag the pin.
3. It lists the **three nearest located murals** with distances and draws lines to them. Anything within 5 m is flagged so you can check it isn't the same mural. Links open the point in Kakao Roadview, Kakao Map and Google Street View for checking.
4. Pick a mural from the **"needing a location"** list. The bottom strip shows its photos from the folder. Press **Save** to write the location into that mural's `mural.json`, with a date, how it was found, and an optional note. Nothing else in the file changes.

At the moment 83 of 181 murals need a location, and 4 of those have a suggestion waiting.

---

## 5c. Ingest (`tools\ingest.py`): bringing a batch of new photos in

For a folder of new or re-exported photos dropped into `M:\Jeju\Mural Map\ingest`. Two steps:

1. **`ingest-check.bat`** (a dry run). It reads every photo in `ingest` (a checksum, a picture fingerprint, the date and the GPS) and the date and GPS of every photo in `By Mural`. It moves nothing. It writes `_sort_logs\ingest_plan\report.md` (opened in Notepad when done) and `plan.tsv`, which has one line per file: what happens to it, where it goes, and why. Re-running is fast because results are cached.
2. **`ingest-execute.bat`** carries out exactly that plan. It stops before changing anything if a file has moved or a mural folder has been added since the check. Close the server window and any Explorer windows inside `By Mural` first. It writes `_sort_logs\ingest_run_<time>\undo_ingest.ps1` and keeps backups of every `mural.json` it touches.

What the plan does:
- **Renumbers** `M045 …` to `M0045 …`: the folder, the `id` in `mural.json`, `site\img` and `site\data`. This happens once, on the first run. Undo scripts from earlier sorting sessions name the old folders.
- **Exact copies** (byte-identical to a file already in the archive, or to another ingest file) go to `_ingest_aside\`.
- **Updated versions.** A file counts as the same picture as an archive file when the fingerprints match and either the capture times agree or the old copy has no date and the camera file name matches. The ingest file takes the old one's place and its `mural.json` entry. The old copy goes to `_superseded\<its folder>\`. A copy that comes out of `metadata quarantine` is placed by its corrected date and GPS like any new photo. Only a real improvement replaces an archive copy: a date or GPS it lacks, more pixels, or clearly less compression. Anything else is a lower-quality copy and goes to `_ingest_aside\`.
- **GPS photos.** This covers new ones, plus every GPS-tagged photo in the unassigned `By Mural` folders, which are re-sorted file by file.
  - A photo within 25 m of exactly one located mural goes into that mural. The next mural must be at least 10 m further away.
  - All other GPS photos are grouped into 25 m clusters. Each cluster gets an unnumbered folder named like the existing ones: `<date> <time> (lat, lon) <place from the old folder names> (n photos)`.
  - A cluster within 25 m of two or more murals is named `near M0158, M0159` so you can decide in the sorting desk.
- **Photos without GPS** from ingest follow a photo taken within 60 s (into a mural or an existing folder), unless two places are about equally close in time. All others without GPS, or without a date, go to `_ingest_aside\no sort info (future project)\`. GPS clusters outside Jeju go to `_ingest_aside\outside Jeju\`.
- **Murals with no location** whose own photos now carry GPS get one (`photo GPS (median of n)`). If those points spread over more than 100 m, they get a suggestion for the GPS tool instead.
- **Unassigned folders left empty** are removed, and their cover files go to `_sort_logs\emptied_folders\`.

Options: `python tools\ingest.py check --radius 30` changes the 25 m radius.

After the run, **`number-clusters.bat`** (`tools\number_clusters.py`) turns every Jeju GPS cluster folder into a numbered mural so it appears on the map. It shows the list and waits for Enter before changing anything.
- Each new mural is named from the place in its folder name, or "Near M0182 …", or "Unnamed site, <region>", followed by its first date.
- It is located at the median of its photos' GPS.
- Its private notes say it hasn't yet been checked as one mural.
- An undo script goes to `_sort_logs\number_clusters_<time>\`.

Then run `build-all.bat` for the web copies. Merging, splitting and renaming these murals happens in admin and the sorting desk.

## 5d. Accession inbox (`accession.bat`): adding new photos and captures

New material goes into **`M:\Jeju\Mural Map\_inbox`**. Then double-click **`accession.bat`**. It shows the plan, waits for Enter, files everything it can, and rebuilds the murals it touched. Rebuilding only those murals takes seconds. The naming rules are also in `_inbox\how to name files.txt`.

**Camera shots (Pixel, Canon).** Keep the camera's own name. Add the mural number at the end if you know it:
- `IMG_4821 M0003.JPG` is filed in M0003 as `IMG_4821.JPG`.
- The date and GPS are read from the photo itself, so Canon shots get their date without one in the name.
- A shot with no number is placed by its GPS. Within 25 m of a located mural, it is attached to that mural. Otherwise, nearby shots are grouped and each group becomes a new numbered mural, "Unnamed site, <region> (<date>)".
- If a numbered shot's GPS is more than 200 m from its mural, the plan flags it so you can check the number.
- If a numbered shot goes to a mural with no location yet, its GPS gives that mural its location.

**Screengrabs.** Use the fields in this order: mural number (or coordinates), imagery date, source, then an optional caption after ` - `:
- `M0003 2019-05 naver.png`
- `M0003 2019-05 naver - shows pre-paint wall.png`
- `33.30402,126.80990 2021 kakao.png`

The sources are `naver`, `kakao`, `google` and `screenshot`. The first three file the image as a street-view reference credited to "Naver Map Roadview, imagery 2019-05" and so on. `screenshot` is for your own phone screenshots, which are kept in the record but not published. The number or coordinates are dropped from the filed name: `2019-05 naver - shows pre-paint wall.png`.

**Held back.** These stay in the inbox, with the reason in `_inbox\accession report.txt`:
- no date in the photo or its name;
- no number and no GPS;
- a mural number that doesn't exist;
- a screengrab name that doesn't fit the pattern;
- HEIC or camera RAW (export a JPEG);
- an identical copy of a file already in that mural.

When a different file already has the same name, the new one is filed as `name (2).ext`.

**Undo.** Each run writes `_sort_logs\accession_<time>\`, with the plan, a journal and `undo_accession.ps1`. The undo script puts the files back in the inbox under their original names and restores the mural records. Run `build-all.bat` after an undo.

**Files dropped straight into a mural folder** still work. `build-all.bat` (`--refresh-catalog`) adds them, also reading the date and GPS from the photo. But screengrabs get no credit or caption that way, so the inbox is the better route.

## 6. Rights

- **Your photographs.** Choose a licence before going public (e.g. CC BY-NC 4.0) and state it on the site.
- **Street-view / Naver captures (90 files, 48 after removing duplicates).** These are not your images. Google's geo guidelines allow unaltered screenshots with attribution for some uses, but you need to check them against this specific use, and Naver's and Kakao's terms separately. Each capture's source also needs identifying, because the filenames don't say. Until that is settled, `build_site.py` leaves captures out unless you pass `--include-reference`.
- **The murals themselves** are artworks by (mostly unnamed) artists. Photographing public murals for documentation is normal archival practice. Recording artists where they are known is worth doing (the `artist` field is there for it).

## 7. Decisions still open
- Licence for your photos (above).
- Whether street-view captures appear publicly, and if so how they are labelled.
- Whether non-Jeju murals stay in (M0052 is in Busan).
- Whether videos and audio are published. M0137 has an interview recording, and M0138, M0139 and M0141 have video.
- Korean names (`name_ko`) and whether the interface is bilingual.
- Domain name.

## Folder contents
```
muralmap\
  README.md                 this file
  organization-analysis.md  state of the archive and sorting order
  start-muralmap.bat        runs the site + admin + GPS tool on this computer
  ingest-check.bat          ingest step 1: dry run, writes the plan and report
  ingest-execute.bat        ingest step 2: carries out the plan, writes an undo script
  number-clusters.bat       numbers every GPS cluster folder as a mural (after ingest)
  accession.bat             files everything in _inbox into the murals and rebuilds them
  build-all.bat             makes web copies of every photo, refreshes site data
  tools\serve.py            local server: site, admin login, saves into mural.json
  tools\build_site.py       mural.json files → web images + site\data\murals.json
  tools\muralmap_lib.py     shared logic (topic vocabulary, regions, edits)
  tools\gps-tool.html       nearest-three + write locations into mural.json
  tools\sort.html           sorting desk: attach unassigned photos to a mural, or create one
  tools\ingest.py           ingest: dedupe, replace updated versions, place GPS photos, cluster, renumber
  tools\number_clusters.py  GPS cluster folders -> numbered murals
  tools\accession.py        _inbox -> mural folders (see 5d)
  tools\archive_ops.py      split / remove on M: (used by serve.py and by the build for live-site edits)
  functions\api\[[path]].js admin for the live site (run by worker\index.js)
  worker\index.js           Worker entry: serves site\, runs /api/* admin
  wrangler.jsonc            Cloudflare deploy settings
  upload-r2.bat             sends new/changed web photos to the R2 bucket
  site\                     the static site (all 181 murals; full photos for the ten test murals)
```
