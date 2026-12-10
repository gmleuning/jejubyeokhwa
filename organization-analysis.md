# Organization analysis: `M:\Jeju\Mural Map` as of 9 December 2026

How this was read: the shell on your PC couldn't mount the M: drive, so the current file layout was rebuilt from your own sort journals (`journal_by_mural`, then `reorg_journal`, then `folderize_2025_2026_run`) and checked against the live folder. The rebuild matches the real `By Mural` folder exactly: 1,665 top-level folders, and the contents of `M156` file for file. Figures below exclude the `folder.jpg` / `cover.ico` / `desktop.ini` files added by the cover script.

---

## 1. What is where

| Location | Folders | Files | State |
|---|---|---|---|
| `By Mural\M001 … M181` | 181 | 2,275 | **Sorted into murals.** Each folder now has a `mural.json` (new today). |
| `By Mural\2016-… (n photos)` (time bursts, 2016) | 885 | 4,977 | Unassigned. No GPS. |
| `By Mural\2017-…` | 140 | 820 | Unassigned. No GPS. |
| `By Mural\2019-… (lat, lon) …` (GPS clusters) | 106 | 978 | Unassigned. GPS-tagged. |
| `By Mural\2019-…` (time bursts, 2019) | 153 | 877 | Unassigned. Mostly no GPS (see §3). |
| `By Mural\2021-… / 2023-… / 2025-… / 2026-…` | 195 | 1,192 | Unassigned. 1,007 GPS-tagged. |
| `By Mural\Undated - …` | 4 | 21 | Map screenshots, a voice memo, 2 videos. |
| `By Mural\_duplicate copies` | 1 | 1,580 | Copies left over from "Mural Modge halfsorted". |
| `metadata quarantine\` | 4 | 136 | Downloaded images with no camera metadata (`2020-08-21(n).jpg` etc.). Their dates aren't trustworthy. |
| `_sort_logs\`, `_match_review\` | — | — | Journals and undo scripts; image-matching test (embeddings + results). |
| `Jeju mural map - murals and photos v1/v2.xlsx` | — | — | v2 is the catalogue the mural files were built from. **Its paths are pre-sort and no longer point to the files.** From now on the `mural.json` files replace its Murals tab. |

About 1,480 of the 1,665 folders in `By Mural` are unassigned date folders. 350 of them hold a single photo, and 75 hold more than 20.

## 2. The 181 mural folders

- **Contents (2,275 files):** 2,147 of your photos (2013: 101 · 2016: 921 · 2019: 1,125), 90 street-view / Naver captures, 19 phone screenshots, 12 videos, 1 audio interview, 4 desktop screen captures, 2 crops.
- **Located: 98. Needing a location: 83.** Of the 83, 29 date from 2013 and 53 from 2019; one has no dated photo.
- **35 murals consist of a single file.**
- **98 folder names carry coordinates.** These will drift from `mural.json` as locations are added or corrected in the GPS tool.
- **Your own photos span more than one year in only 3 murals:** M006 Palm (2013, 2016), M142 Jeju City Hall (2016, 2019) and M045 The Masterpiece (2016, 2019). Eight more are multi-year only through street-view captures.

## 3. Why 83 murals have no location

Your phone's photos carry GPS only from **18 June 2019** onward. Nothing from 2013, and nothing from 10–17 June 2019, has GPS. That covers almost all of the 83. The unlocated murals' photos fall almost entirely on 2013-06-05…10 and 2019-06-12…18 (the most on 06-14, 06-15 and 06-16).

Three ways to find them, easiest first:
1. **Time-neighbour suggestions.** For 4 murals, GPS-tagged photos were taken within 5 minutes of their photos. Those suggestions are stored in their `mural.json` and offered in the GPS tool: M050 International Representative to 711 opening, M092 City Hall Wonderwoman, M107 Stonestagram City Hall, M133 Hostel Wings. M092 and M107 get the identical point, so check that they are two different walls.
2. **Place names already in the names.** M001 has a street address (제주시 내도동 533-8). M088 and M089 are "near Yongdam", M100 "near City Hall", M011 "Near Daesu Pogu", M038 "Near Big GF in Jeju-si". The 2019 folder names you sorted from also give neighbourhoods: Boseong Market, Yongdam, JNU, 5-Day Market.
3. **Image matching against GPS-tagged visits.** Your `_match_review` test found the right mural first for 90.4% of photos when matching only across years. Matching the 83 unlocated murals against the GPS-tagged 2019 clusters and the 2025–26 folders would locate any that you revisited.

## 4. Problems found (in folder order)

1. **M006 Palm.** `2016-08-01_095840_IMG_3254 33.3078951,126.819589.JPG` is the same size (6,876,333 bytes) as `…IMG_3254.JPG`, so almost certainly a copy. The coordinates in its name are **646 m** from Palm's location. Check whether the 2016 set is really Palm.
2. **M002–M007, M043, M044, M144–M165 and others: 44 `_2` files** (e.g. `2011.png` + `2011_2.png`, `naver.png` + `naver_2.png`). These are copies of captures that came in from two source folders; the ones checked have identical sizes. They are marked `duplicate_of` and never published, and they can be deleted after a size or hash check.
3. **M004 and M043** each hold a `2020-08-22 … -2013 Murals.png` desktop capture of your own archive window (plus a copy). It isn't documentation of the mural and is marked `screen-capture`.
4. **M045 The Masterpiece (Suwon-ri), 825 photos** over four days (2016-07-27, 2016-08-09, 2016-08-10, 2019-06-30). 92 of the 99 GPS-tagged photos are within 100 m, but 3 are 3–16 km away (misfiled from the 2019-06-30 "Hallim Suwon Rural" walk). Decide whether this is one long work or several.
5. **M052 Busan Station to Terminal Mural** (43 files) is in Busan. This is a scope question for a Jeju archive.
6. **M061 / M062** (Short Wall Drops near Coffeefinder / Coffee Finder Mural) and **M105 / M106** (Sage Piece City Hall / Same Street at Sage Piece) share identical coordinates. Each pair was placed from one or two photos, so either they share a site or one location was borrowed.
7. **M116 Samyang Beach** has photo GPS spread over 743 m and **M135 Party Wall** over 216 m. Both are probably several murals in one record.
8. **M137 Isaeg – Hibiscus** holds an interview recording (`isaeg - mural interview one.mp3`). **M138, M139 and M141** hold 12 videos, and `Undated - 615 Jeju-si - Yondam 1` holds a voice memo (`mural date at namjeongseo 1gil.mp3`). This is oral-history material and the data model keeps it.
9. **M144–M149 "pre-paint on naver"** captures show the walls before they were painted. These are useful as a "before" state once their source and date are recorded.
10. **M172 Blank Pumps** is four map captures at four different coordinates: four sites in one record.
11. **Reference captures (48 unique).** The filenames give the imagery year but not the service (Google / Kakao / Naver). Each one needs its source recorded before anything is published.

## 5. What the unassigned GPS-tagged photos tell us

- **2025–26 (1,007 GPS-tagged photos).** Only 67 are within 30 m of a located mural: M045 (48), M173 (15), M116, M126 and M174. 471 are more than 1 km from any located mural. Most of the 2025–26 set is therefore **new sites**, or revisits of the 83 unlocated murals, rather than revisits of located ones.
- **2019 GPS clusters (106 folders).** 105 of them are more than 100 m from any located mural, so they too are mostly new sites or unlocated ones.

## 6. Suggested sorting order

1. Delete the duplicates inside mural folders (item 2 above, plus the M006 copy) after a size or hash check.
2. Hash-check `_duplicate copies` (1,580) against the mural folders and retire whatever matches.
3. Fix the lumped records (M045, M116, M135, M172) by splitting them into new M ids.
4. Use the GPS tool on the 83: the 4 suggestions first, then the place-name ones.
5. Work through the **2019 GPS clusters** and the **2025–26 folders** by location. Each point either matches a mural (the nearest-three list) or becomes a new M record whose location is already known.
6. Then the **2016/2017 bursts** (no GPS). Image matching against the sorted murals is the efficient route. The contact sheets in `_match_review` show it working.
7. Stop putting coordinates in folder names; `mural.json` holds the location.
8. After each round, run `build_site.py --refresh-catalog` so every `mural.json` lists what is actually in its folder.

`metadata quarantine` can wait until the end. Its 136 images look like downloads, not your photographs.
