# Ingest plan — 2026-12-09 21:29:19

Nothing has been moved yet. This is what `python tools\ingest.py execute` will do. Radius 25 m.

## Summary

| | count |
|---|---|
| Media files in ingest | 4956 |
| Other files in ingest (left alone: .dng 175, .cr3 9) | 184 |
| ingest: already in archive (mural) | 313 |
| ingest: already in archive (quarantine) | 63 |
| ingest: already in archive (unassigned) | 1328 |
| ingest: same picture as a file in mural, archive copy as good or better (not used) | 233 |
| ingest: same picture as a file in unassigned, archive copy as good or better (not used) | 181 |
| ingest: new photos (not in archive) | 2838 |
| ingest: with GPS | 2746 |
| ingest: with a capture date | 4956 |
| ingest: unreadable | 0 |

| Where files go | files |
|---|---|
| existing -> GPS cluster folder | 1485 |
| existing -> mural folder | 58 |
| existing -> set aside: outside Jeju | 127 |
| ingest -> GPS cluster folder | 2032 |
| ingest -> existing/new folder | 3 |
| ingest -> mural folder | 62 |
| ingest -> set aside: no sort info (future project) | 404 |
| ingest -> set aside: outside Jeju | 337 |
| ingest copies set aside (already in archive / lower quality) | 2118 |
| old copies to `_superseded` | 0 |
| **total moves** | **6626** |

Unassigned folders re-sorted (they held GPS photos): 262. GPS cluster folders in By Mural after the run: 575 (plus 139 outside Jeju, set aside).

## Renumbering

182 mural folders: `M001 Naedodong Port 제주특별자치도 제주시 내도동 533-8` → `M0001 Naedodong Port 제주특별자치도 제주시 내도동 533-8` … `M182 Chipped Gray` → `M0182 Chipped Gray`.
Undo scripts written before this run name the old folders, so run them only after undoing this one.

## The 2020-08-2x set

**46 of them share the same capture minute (2016-07-05 21:39).** That is a batch stamp (download or export time), not when the photos were taken, so it cannot place them by time.

70 ingest files named by date. 0 matched a copy in `metadata quarantine` (retired to `_superseded`). 0 carry GPS. Capture months: 2016-07 (66), 2019-06 (4).
Where they go: set aside: 63, folder: 7.

## Murals receiving photos

| mural | from ingest | re-sorted from unassigned folders | replaced in place |
|---|---|---|---|
| M0004 Dopey Fish (33.306893, 126.814157) | 1 | 0 | 0 |
| M0005 Graffiti House (33.307613, 126.815084) | 2 | 0 | 0 |
| M0006 Palm (33.306854, 126.826433) | 6 | 0 | 0 |
| M0007 Whaleforms (33.306853, 126.827156) | 9 | 0 | 0 |
| M0042 Ugly Jungle (33.269856, 126.685701) | 3 | 0 | 0 |
| M0044 Sheared Mural with Silverstein Swatches (33.294821, 126.764145) | 12 | 0 | 0 |
| M0045 The Masterpiece (Suwon-ri) (33.434144, 126.268011) | 0 | 39 | 0 |
| M0089 Green Peace corner near Yongdam | 1 | 0 | 0 |
| M0116 Samyang Beach (33.525412, 126.584566) | 0 | 2 | 0 |
| M0123 Students Bowing (33.506833, 126.513850) | 1 | 0 | 0 |
| M0139 Kong - Playtime (33.504478, 126.511034) | 6 | 0 | 0 |
| M0142 Jeju City Hall (33.499174, 126.530274) | 13 | 0 | 0 |
| M0166 Cartoon Corner (33.514872, 126.519813) | 6 | 0 | 0 |
| M0173 Jeju-si. Hazy Dragon (33.515202, 126.515122) | 0 | 15 | 0 |
| M0174 Jeju-si. Magpies and Camellias (33.515102, 126.515182) | 0 | 1 | 0 |
| M0181 해농수산 Fish Wall and Green Pump (33.241364, 126.614341) | 2 | 0 | 0 |
| M0182 Chipped Gray | 0 | 1 | 0 |

## Clusters within 25 m of two or more murals (3)

These need the sorting desk: the photos could belong to any of the named murals, or to a new one.

- `2019-06-21 1727 (33.50695, 126.51394) near M0120, M0123 (1 photo)`
- `2019-07-05 1827 (33.49802, 126.52966) near M0105, M0106, M0108 (3 photos)`
- `2019-07-06 1605 (33.49817, 126.52936) near M0090, M0098 (1 photo)`

## All GPS cluster folders (714, including those set aside outside Jeju)

Size: 1 photos: 217, 2 photos: 114, 3 photos: 59, 4 photos: 60, 5 photos: 46, 6 photos: 22, 7 photos: 31, 8 photos: 22, 9 photos: 16, 10 photos: 17, 11 photos: 15, 12 photos: 14, 13 photos: 11, 14 photos: 8, 15 photos: 4, 16 photos: 8, 17 photos: 1, 18 photos: 6, 19 photos: 3, 20 photos: 3, 21+ photos: 37.

41 clusters hold photos from more than one year (revisits).

139 clusters (464 photos) are outside Jeju and go to `_ingest_aside\outside Jeju\`: `2017-09-25 1221 (35.91892, 128.28441) (1 photo)`, `2018-06-29 0831 (37.50363, 127.02175) (4 photos)`, `2018-06-29 1344 (37.56718, 126.99679) (2 photos)`, `2018-07-02 1317 (35.83185, 128.62003) (10 photos)`, `2018-07-25 2008 (35.86880, 128.59457) (12 photos)`, `2019-07-07 1643 (35.86666, 128.64838) (1 photo)`, `2019-07-08 1043 (37.55647, 126.93106) (3 photos)`, `2019-07-08 1153 (37.54879, 126.91436) (1 photo)`, `2019-07-08 1223 (37.54899, 126.91592) (2 photos)`, `2019-07-09 0932 (37.55409, 126.93524) (1 photo)`, `2019-07-09 0933 (37.55321, 126.93419) (1 photo)`, `2019-07-09 1106 to 2023-01-09 (37.56929, 127.01251) (2 photos)` …

- `2017-09-15 1027 (33.51289, 126.52766) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-15 1221 (33.54342, 126.66386) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-15 1447 (33.54685, 126.65229) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-15 1449 (33.54567, 126.65259) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-15 1521 (33.54371, 126.66052) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-16 1337 (33.32605, 126.83314) (10 photos)` — 10 from ingest, 0 already in the archive
- `2017-09-16 1340 to 2022-10-20 (33.32617, 126.83296) (16 photos)` — 16 from ingest, 0 already in the archive
- `2017-09-16 1630 (33.32521, 126.84386) (5 photos)` — 5 from ingest, 0 already in the archive
- `2017-09-17 0919 (33.32641, 126.83482) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-17 0921 (33.32670, 126.83492) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-17 1632 (33.27707, 126.71904) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-17 1634 (33.27702, 126.71856) (3 photos)` — 3 from ingest, 0 already in the archive
- `2017-09-17 2219 (33.27422, 126.68988) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-19 1412 to 2022-10-19 (33.27027, 126.69169) (32 photos)` — 32 from ingest, 0 already in the archive
- `2017-09-20 1024 (33.36996, 126.79779) (4 photos)` — 4 from ingest, 0 already in the archive
- `2017-09-20 1051 (33.38723, 126.82756) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-21 0907 (33.37453, 126.84776) (3 photos)` — 3 from ingest, 0 already in the archive
- `2017-09-21 0909 (33.37319, 126.85204) (5 photos)` — 5 from ingest, 0 already in the archive
- `2017-09-21 0912 (33.37261, 126.85405) (5 photos)` — 5 from ingest, 0 already in the archive
- `2017-09-21 0956 (33.37174, 126.85654) (5 photos)` — 5 from ingest, 0 already in the archive
- `2017-09-21 1057 (33.38783, 126.85792) (2 photos)` — 2 from ingest, 0 already in the archive
- `2017-09-21 1113 (33.37162, 126.82860) (4 photos)` — 4 from ingest, 0 already in the archive
- `2017-09-21 1226 (33.34402, 126.84987) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-21 1226 (33.34518, 126.85028) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-22 1210 (33.49231, 126.95109) (1 photo)` — 1 from ingest, 0 already in the archive
- `2017-09-23 1513 (33.43749, 126.73298) (2 photos)` — 2 from ingest, 0 already in the archive
- `2017-09-24 1243 (33.51470, 126.52887) (2 photos)` — 2 from ingest, 0 already in the archive
- `2017-09-25 1221 (35.91892, 128.28441) (1 photo)` — 1 from ingest, 0 already in the archive
- `2018-06-29 0831 (37.50363, 127.02175) (4 photos)` — 4 from ingest, 0 already in the archive
- `2018-06-29 1344 (37.56718, 126.99679) (2 photos)` — 2 from ingest, 0 already in the archive
- `2018-07-02 1317 (35.83185, 128.62003) (10 photos)` — 10 from ingest, 0 already in the archive
- `2018-07-12 1503 (33.32618, 126.83625) (6 photos)` — 6 from ingest, 0 already in the archive
- `2018-07-13 1431 (33.24645, 126.56557) (2 photos)` — 2 from ingest, 0 already in the archive
- `2018-07-13 1511 (33.24513, 126.56312) (8 photos)` — 8 from ingest, 0 already in the archive
- `2018-07-13 1546 (33.24587, 126.56117) (2 photos)` — 2 from ingest, 0 already in the archive
- `2018-07-13 1546 (33.24602, 126.56200) (1 photo)` — 1 from ingest, 0 already in the archive
- `2018-07-13 1546 to 2022-11-06 (33.24617, 126.56113) (11 photos)` — 11 from ingest, 0 already in the archive
- `2018-07-13 1553 to 2021-08-29 (33.24754, 126.56006) (20 photos)` — 20 from ingest, 0 already in the archive
- `2018-07-13 1555 to 2025-10-10 (33.24780, 126.55962) (3 photos)` — 2 from ingest, 1 already in the archive
- `2018-07-15 1139 (33.26761, 126.26051) (4 photos)` — 4 from ingest, 0 already in the archive
- `2018-07-15 1915 (33.27899, 126.17941) (2 photos)` — 2 from ingest, 0 already in the archive
- `2018-07-15 1916 (33.27886, 126.17967) (2 photos)` — 2 from ingest, 0 already in the archive
- `2018-07-17 1544 (33.23575, 126.30945) (2 photos)` — 2 from ingest, 0 already in the archive
- `2018-07-24 1019 (33.32667, 126.83218) (2 photos)` — 2 from ingest, 0 already in the archive
- `2018-07-24 1328 (33.51661, 126.52634) (3 photos)` — 3 from ingest, 0 already in the archive
- `2018-07-25 2008 (35.86880, 128.59457) (12 photos)` — 12 from ingest, 0 already in the archive
- `2019-06-18 1845 to 2026-06-03 (33.50187, 126.51664) Unsorted Location Dots (8 photos)` — 0 from ingest, 8 already in the archive
- `2019-06-18 1846 to 2026-06-03 (33.50136, 126.51653) Unsorted Location Dots (7 photos)` — 0 from ingest, 7 already in the archive
- `2019-06-18 1846 to 2026-06-03 (33.50156, 126.51655) Unsorted Location Dots (20 photos)` — 0 from ingest, 20 already in the archive
- `2019-06-18 1854 (33.50248, 126.51660) Unsorted Location Dots (6 photos)` — 0 from ingest, 6 already in the archive
- `2019-06-18 1859 (33.50276, 126.51662) Unsorted Location Dots (3 photos)` — 0 from ingest, 3 already in the archive
- `2019-06-18 1905 (33.50365, 126.51650) Unsorted Location Dots (7 photos)` — 0 from ingest, 7 already in the archive
- `2019-06-18 1906 (33.50403, 126.51659) Unsorted Location Dots (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-18 1913 (33.50369, 126.51508) Unsorted Location Dots (14 photos)` — 0 from ingest, 14 already in the archive
- `2019-06-18 1914 (33.50366, 126.51530) Unsorted Location Dots (10 photos)` — 0 from ingest, 10 already in the archive
- `2019-06-18 1915 (33.50367, 126.51568) Unsorted Location Dots (16 photos)` — 0 from ingest, 16 already in the archive
- `2019-06-18 1927 (33.50428, 126.51541) Unsorted Location Dots (13 photos)` — 0 from ingest, 13 already in the archive
- `2019-06-18 1929 to 2026-01-17 (33.50402, 126.51540) Unsorted Location Dots (50 photos)` — 0 from ingest, 50 already in the archive
- `2019-06-20 0858 (33.52509, 126.56766) Hwabukdong Mural Village (14 photos)` — 0 from ingest, 14 already in the archive
- `2019-06-20 0901 (33.52596, 126.56773) Hwabukdong Mural Village (5 photos)` — 0 from ingest, 5 already in the archive
- `2019-06-20 0903 (33.52549, 126.56820) Hwabukdong Mural Village (14 photos)` — 0 from ingest, 14 already in the archive
- `2019-06-21 1727 (33.50695, 126.51394) near M0120, M0123 (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-06-21 1939 (33.50044, 126.52899) near M0102 (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-06-22 1815 (33.51264, 126.52863) 622 Jeju-si Market Murals (4 photos)` — 0 from ingest, 4 already in the archive
- `2019-06-22 1816 (33.51269, 126.52807) 622 Jeju-si Market Murals (2 photos)` — 0 from ingest, 2 already in the archive
- `2019-06-22 1817 (33.51293, 126.52838) 622 Jeju-si Market Murals (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-22 1834 (33.51169, 126.53059) 623 North of Market Mural (4 photos)` — 0 from ingest, 4 already in the archive
- `2019-06-22 1839 (33.50790, 126.53107) 623 North of Market Mural (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-22 1840 to 2025-08-23 (33.51058, 126.53058) 623 North of Market Mural (12 photos)` — 0 from ingest, 12 already in the archive
- `2019-06-22 1844 to 06-23 (33.51064, 126.52760) 623 North of Market Mural (27 photos)` — 0 from ingest, 27 already in the archive
- `2019-06-22 1845 to 06-23 (33.51038, 126.52773) 623 North of Market Mural (11 photos)` — 0 from ingest, 11 already in the archive
- `2019-06-22 1848 to 06-23 (33.51043, 126.52797) 623 North of Market Mural (14 photos)` — 0 from ingest, 14 already in the archive
- `2019-06-22 1912 to 06-23 (33.51149, 126.52777) 623 North of Market Mural (4 photos)` — 0 from ingest, 4 already in the archive
- `2019-06-23 1426 (33.51121, 126.52774) 623 North of Market Mural (26 photos)` — 0 from ingest, 26 already in the archive
- `2019-06-23 1438 (33.51135, 126.52826) 623 North of Market Mural (8 photos)` — 0 from ingest, 8 already in the archive
- `2019-06-23 1445 (33.51100, 126.52778) 623 North of Market Mural (31 photos)` — 0 from ingest, 31 already in the archive
- `2019-06-23 1526 (33.51004, 126.52763) 623 North of Market Mural (27 photos)` — 0 from ingest, 27 already in the archive
- `2019-06-23 1532 (33.50990, 126.52769) 623 North of Market Mural (22 photos)` — 0 from ingest, 22 already in the archive
- `2019-06-23 1534 (33.50966, 126.52788) 623 North of Market Mural (35 photos)` — 0 from ingest, 35 already in the archive
- `2019-06-25 1455 (33.49573, 126.53279) 625 Jungangno and Midcity (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-25 1504 (33.50720, 126.52442) 625 Jungangno and Midcity (8 photos)` — 0 from ingest, 8 already in the archive
- `2019-06-25 1553 (33.50785, 126.52442) 625 Jungangno and Midcity (4 photos)` — 0 from ingest, 4 already in the archive
- `2019-06-25 1555 (33.50804, 126.52472) 625 Jungangno and Midcity (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-25 1602 (33.50683, 126.52741) 625 Jungangno and Midcity (23 photos)` — 0 from ingest, 23 already in the archive
- `2019-06-25 1607 (33.50698, 126.52724) 625 Jungangno and Midcity (4 photos)` — 0 from ingest, 4 already in the archive
- `2019-06-25 1612 (33.50639, 126.52771) 625 Jungangno and Midcity (6 photos)` — 0 from ingest, 6 already in the archive
- `2019-06-25 1618 (33.50574, 126.52808) 625 Jungangno and Midcity (5 photos)` — 0 from ingest, 5 already in the archive
- `2019-06-25 1620 (33.50534, 126.52898) 625 Jungangno and Midcity (9 photos)` — 0 from ingest, 9 already in the archive
- `2019-06-25 1623 (33.50501, 126.52964) 625 Jungangno and Midcity (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-25 1627 (33.50226, 126.53250) 625 Jungangno and Midcity (3 photos)` — 0 from ingest, 3 already in the archive
- `2019-06-27 1229 (33.48742, 126.49184) 2019 Murals (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-27 1247 (33.48475, 126.47708) 2019 Murals (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-27 1300 (33.48123, 126.44745) 2019 Murals (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-27 1328 (33.49359, 126.42701) 2019 Murals (2 photos)` — 0 from ingest, 2 already in the archive
- `2019-06-27 1331 (33.49329, 126.42389) 2019 Murals (2 photos)` — 0 from ingest, 2 already in the archive
- `2019-06-27 1343 (33.48974, 126.41644) 2019 Murals (2 photos)` — 0 from ingest, 2 already in the archive
- `2019-06-27 1350 (33.49028, 126.41378) 2019 Murals (11 photos)` — 0 from ingest, 11 already in the archive
- `2019-06-27 1607 (33.48031, 126.41712) 2019 Murals (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-27 1612 (33.48034, 126.41612) 2019 Murals (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-27 1619 (33.47681, 126.41719) 2019 Murals (11 photos)` — 0 from ingest, 11 already in the archive
- `2019-06-28 1608 (33.50885, 126.53477) 628 Dubaengi Alley (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-28 1615 (33.51190, 126.53807) 628 Dubaengi Alley (12 photos)` — 0 from ingest, 12 already in the archive
- `2019-06-28 1641 (33.51338, 126.53320) 628 Dubaengi Alley (9 photos)` — 0 from ingest, 9 already in the archive
- `2019-06-28 1643 (33.51258, 126.53236) 628 Dubaengi Alley (9 photos)` — 0 from ingest, 9 already in the archive
- `2019-06-28 1645 (33.51176, 126.53292) 628 Dubaengi Alley (11 photos)` — 0 from ingest, 11 already in the archive
- `2019-06-28 1645 (33.51202, 126.53256) 628 Dubaengi Alley (8 photos)` — 0 from ingest, 8 already in the archive
- `2019-06-28 1648 (33.51176, 126.53306) 628 Dubaengi Alley (12 photos)` — 0 from ingest, 12 already in the archive
- `2019-06-28 1655 (33.51200, 126.53335) 628 Dubaengi Alley (5 photos)` — 0 from ingest, 5 already in the archive
- `2019-06-28 1656 (33.51274, 126.53334) 628 Dubaengi Alley (12 photos)` — 0 from ingest, 12 already in the archive
- `2019-06-28 1700 (33.51240, 126.53342) 628 Dubaengi Alley (11 photos)` — 0 from ingest, 11 already in the archive
- `2019-06-28 1703 (33.51239, 126.53406) 628 Dubaengi Alley (31 photos)` — 0 from ingest, 31 already in the archive
- `2019-06-28 1710 (33.51230, 126.53448) 628 Dubaengi Alley (18 photos)` — 0 from ingest, 18 already in the archive
- `2019-06-28 1716 (33.51215, 126.53529) 628 Dubaengi Alley (4 photos)` — 0 from ingest, 4 already in the archive
- `2019-06-28 1717 (33.51193, 126.53571) 628 Dubaengi Alley (18 photos)` — 0 from ingest, 18 already in the archive
- `2019-06-28 1720 (33.51235, 126.53616) 628 Dubaengi Alley (14 photos)` — 0 from ingest, 14 already in the archive
- `2019-06-28 1724 (33.51174, 126.53612) 628 Dubaengi Alley (13 photos)` — 0 from ingest, 13 already in the archive
- `2019-06-28 1725 (33.51136, 126.53661) 628 Dubaengi Alley (16 photos)` — 0 from ingest, 16 already in the archive
- `2019-06-28 1728 (33.51093, 126.53621) 628 Dubaengi Alley (8 photos)` — 0 from ingest, 8 already in the archive
- `2019-06-28 1730 (33.51084, 126.53572) 628 Dubaengi Alley (6 photos)` — 0 from ingest, 6 already in the archive
- `2019-06-28 1732 (33.51146, 126.53592) 628 Dubaengi Alley (6 photos)` — 0 from ingest, 6 already in the archive
- `2019-06-28 1736 (33.51097, 126.53541) 628 Dubaengi Alley (4 photos)` — 0 from ingest, 4 already in the archive
- `2019-06-28 1738 (33.51124, 126.53517) 628 Dubaengi Alley (13 photos)` — 0 from ingest, 13 already in the archive
- `2019-06-28 1741 (33.51137, 126.53494) 628 Dubaengi Alley (5 photos)` — 0 from ingest, 5 already in the archive
- `2019-06-28 1743 (33.51105, 126.53491) 628 Dubaengi Alley (11 photos)` — 0 from ingest, 11 already in the archive
- `2019-06-28 1747 (33.51077, 126.53423) 628 Dubaengi Alley (7 photos)` — 0 from ingest, 7 already in the archive
- `2019-06-28 1748 (33.51096, 126.53405) 628 Dubaengi Alley (6 photos)` — 0 from ingest, 6 already in the archive
- `2019-06-28 1749 (33.51129, 126.53427) 628 Dubaengi Alley (5 photos)` — 0 from ingest, 5 already in the archive
- `2019-06-28 1750 (33.51145, 126.53465) 628 Dubaengi Alley (8 photos)` — 0 from ingest, 8 already in the archive
- `2019-06-28 1752 (33.51150, 126.53520) 628 Dubaengi Alley (21 photos)` — 0 from ingest, 21 already in the archive
- `2019-06-28 1800 (33.51179, 126.53478) 628 Dubaengi Alley (11 photos)` — 0 from ingest, 11 already in the archive
- `2019-06-28 1803 (33.51198, 126.53459) 628 Dubaengi Alley (36 photos)` — 0 from ingest, 36 already in the archive
- `2019-06-28 1808 (33.51122, 126.53398) 628 Dubaengi Alley (12 photos)` — 0 from ingest, 12 already in the archive
- `2019-06-28 1810 (33.51162, 126.53355) 628 Dubaengi Alley (13 photos)` — 0 from ingest, 13 already in the archive
- `2019-06-28 1813 (33.51257, 126.53321) 628 Dubaengi Alley (4 photos)` — 0 from ingest, 4 already in the archive
- `2019-06-28 1821 (33.51082, 126.53181) 628 Dubaengi Alley (2 photos)` — 0 from ingest, 2 already in the archive
- `2019-06-28 1850 (33.49849, 126.53076) 628 Dubaengi Alley (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1134 (33.25512, 126.41491) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1207 (33.29839, 126.18118) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1207 (33.29842, 126.18466) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1240 (33.35367, 126.18627) 630 Unsorted (2 photos)` — 0 from ingest, 2 already in the archive
- `2019-06-30 1240 (33.41476, 126.26503) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1240 (33.41482, 126.26544) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1258 (33.41462, 126.26666) 630 Unsorted (5 photos)` — 0 from ingest, 5 already in the archive
- `2019-06-30 1337 (33.41406, 126.26933) 630 Unsorted (2 photos)` — 0 from ingest, 2 already in the archive
- `2019-06-30 1339 (33.41301, 126.26868) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1339 (33.41375, 126.26996) 630 Unsorted (2 photos)` — 0 from ingest, 2 already in the archive
- `2019-06-30 1416 (33.41419, 126.27874) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1446 (33.41693, 126.27308) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1503 (33.42005, 126.27221) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1511 (33.42206, 126.27284) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1522 (33.42696, 126.26891) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1701 (33.43654, 126.26987) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-06-30 1805 (33.43562, 126.27246) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-06-30 1837 (33.43593, 126.27203) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-06-30 1840 (33.43462, 126.27283) 630 Unsorted (1 photo)` — 0 from ingest, 1 already in the archive
- `2019-07-02 0933 (33.49566, 126.42664) (11 photos)` — 11 from ingest, 0 already in the archive
- `2019-07-02 0940 (33.49514, 126.42614) (5 photos)` — 5 from ingest, 0 already in the archive
- `2019-07-02 0956 (33.48314, 126.39661) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-02 1031 (33.46609, 126.32379) (3 photos)` — 3 from ingest, 0 already in the archive
- `2019-07-02 1053 (33.44391, 126.28615) (4 photos)` — 4 from ingest, 0 already in the archive
- `2019-07-02 1104 (33.44362, 126.28633) (5 photos)` — 5 from ingest, 0 already in the archive
- `2019-07-02 1150 (33.43915, 126.27623) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-02 1155 (33.44120, 126.27735) (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-02 1155 (33.44210, 126.27769) (7 photos)` — 7 from ingest, 0 already in the archive
- `2019-07-02 1158 (33.44247, 126.27865) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-02 1159 (33.44206, 126.27990) (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-02 1201 (33.44239, 126.28030) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-02 1209 (33.44416, 126.28575) (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-02 1213 (33.44392, 126.29268) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-02 1215 (33.44331, 126.29199) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-02 1216 (33.44375, 126.29311) (4 photos)` — 4 from ingest, 0 already in the archive
- `2019-07-02 1222 (33.44704, 126.29963) (10 photos)` — 10 from ingest, 0 already in the archive
- `2019-07-02 1224 (33.44763, 126.30036) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-02 1256 (33.45449, 126.30785) (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-02 1256 (33.45455, 126.30753) (5 photos)` — 5 from ingest, 0 already in the archive
- `2019-07-02 1257 (33.45423, 126.30791) (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-02 1257 (33.45459, 126.30811) (3 photos)` — 3 from ingest, 0 already in the archive
- `2019-07-02 1258 (33.45413, 126.30844) (14 photos)` — 14 from ingest, 0 already in the archive
- `2019-07-02 1326 (33.47674, 126.35334) (3 photos)` — 3 from ingest, 0 already in the archive
- `2019-07-02 1343 (33.47886, 126.36993) (5 photos)` — 5 from ingest, 0 already in the archive
- `2019-07-02 1429 (33.49515, 126.43681) (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-02 1429 (33.49558, 126.43716) (19 photos)` — 19 from ingest, 0 already in the archive
- `2019-07-02 1430 (33.49562, 126.43833) (40 photos)` — 40 from ingest, 0 already in the archive
- `2019-07-02 1430 (33.49574, 126.43756) (6 photos)` — 6 from ingest, 0 already in the archive
- `2019-07-02 1431 (33.49556, 126.43854) (35 photos)` — 35 from ingest, 0 already in the archive
- `2019-07-02 1433 (33.49563, 126.43909) (7 photos)` — 7 from ingest, 0 already in the archive
- `2019-07-02 1433 (33.49580, 126.43937) (11 photos)` — 11 from ingest, 0 already in the archive
- `2019-07-02 1434 (33.49579, 126.43976) (8 photos)` — 8 from ingest, 0 already in the archive
- `2019-07-02 1441 (33.49579, 126.43710) (10 photos)` — 10 from ingest, 0 already in the archive
- `2019-07-03 1207 (33.49923, 126.51740) (10 photos)` — 10 from ingest, 0 already in the archive
- `2019-07-03 1207 (33.49948, 126.51744) (10 photos)` — 10 from ingest, 0 already in the archive
- `2019-07-03 1326 (33.51185, 126.52564) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-03 1334 (33.51180, 126.52472) near M0125 (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-04 1433 (33.51151, 126.52537) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-04 1451 (33.52608, 126.54393) (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-04 1552 (33.50940, 126.52381) near M0175 (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-04 1755 (33.51132, 126.52199) near M0124 (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-05 1718 (33.51478, 126.51943) near M0166 (3 photos)` — 3 from ingest, 0 already in the archive
- `2019-07-05 1728 (33.51567, 126.52004) near M0164 (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-05 1733 (33.51042, 126.52170) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-05 1827 (33.49802, 126.52966) near M0105, M0106, M0108 (3 photos)` — 3 from ingest, 0 already in the archive
- `2019-07-05 1937 (33.49942, 126.53022) near M0142 (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-06 1324 (33.51590, 126.52070) near M0153 (6 photos)` — 6 from ingest, 0 already in the archive
- `2019-07-06 1325 (33.51603, 126.52089) near M0153 (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-06 1327 (33.51656, 126.52027) near M0153 (5 photos)` — 5 from ingest, 0 already in the archive
- `2019-07-06 1328 (33.51690, 126.52046) near M0153 (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-06 1328 (33.51707, 126.52073) (5 photos)` — 5 from ingest, 0 already in the archive
- `2019-07-06 1329 (33.51737, 126.52052) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-06 1334 (33.51739, 126.52279) (3 photos)` — 3 from ingest, 0 already in the archive
- `2019-07-06 1440 (33.52598, 126.54367) (3 photos)` — 3 from ingest, 0 already in the archive
- `2019-07-06 1605 (33.49817, 126.52936) near M0090, M0098 (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-07 1643 (35.86666, 128.64838) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-08 1043 (37.55647, 126.93106) (3 photos)` — 3 from ingest, 0 already in the archive
- `2019-07-08 1153 (37.54879, 126.91436) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-08 1223 (37.54899, 126.91592) (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-09 0932 (37.55409, 126.93524) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-09 0933 (37.55321, 126.93419) (1 photo)` — 1 from ingest, 0 already in the archive
- `2019-07-09 1106 to 2023-01-09 (37.56929, 127.01251) (2 photos)` — 2 from ingest, 0 already in the archive
- `2019-07-09 1118 (37.56821, 127.01605) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-08 1532 (37.57322, 126.98408) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-08 2220 (37.56651, 126.99248) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-11 1842 (33.50928, 126.52150) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-12 1244 (33.51466, 126.52541) near M0156 (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-12 2240 (33.50456, 126.51626) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-13 1036 (33.49584, 126.53536) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-13 1036 (33.49702, 126.53848) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-13 1735 (33.50040, 126.51145) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-07-13 1745 (33.49375, 126.52011) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-07-13 1833 (33.48706, 126.53227) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-13 1856 (33.50674, 126.52129) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-13 1857 (33.50672, 126.52089) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-07-13 1858 (33.50688, 126.52054) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-15 1720 (33.22571, 126.47910) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-16 1348 to 07-30 (33.23574, 126.47970) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-07-16 1431 (33.24633, 126.56332) (12 photos)` — 12 from ingest, 0 already in the archive
- `2021-07-16 1431 to 2023-02-04 (33.24656, 126.56334) (11 photos)` — 11 from ingest, 0 already in the archive
- `2021-07-16 1443 to 2025-11-29 (33.24585, 126.56404) (22 photos)` — 5 from ingest, 17 already in the archive
- `2021-07-16 1716 (33.24811, 126.56421) (6 photos)` — 6 from ingest, 0 already in the archive
- `2021-07-16 1828 (33.25746, 126.52851) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-18 1133 (33.25542, 126.41433) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-18 1453 (33.25848, 126.41370) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-18 1455 (33.26057, 126.41341) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-18 1505 (33.26179, 126.42057) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-07-19 1338 (33.23345, 126.36692) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-19 1340 (33.23519, 126.36470) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-19 1342 (33.23612, 126.36269) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-19 1626 (33.23482, 126.36596) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-19 1628 (33.23332, 126.36699) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-19 1703 (33.25575, 126.40161) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-20 2037 (33.25486, 126.41624) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-21 1028 (33.24528, 126.53056) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-21 1849 to 08-29 (33.25187, 126.56583) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-07-21 1850 to 2022-10-13 (33.25179, 126.56526) (9 photos)` — 9 from ingest, 0 already in the archive
- `2021-07-21 1851 to 2022-10-13 (33.25167, 126.56496) (6 photos)` — 6 from ingest, 0 already in the archive
- `2021-07-21 1852 (33.25217, 126.56482) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-07-21 1853 to 08-31 (33.25191, 126.56382) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-07-21 1854 (33.25198, 126.56410) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-07-21 1855 (33.25207, 126.56437) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-07-21 1857 to 2022-10-27 (33.25228, 126.56514) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-07-21 1857 to 2022-10-27 (33.25234, 126.56537) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-07-21 1859 (33.25242, 126.56563) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-07-25 1659 (33.23542, 126.51444) (12 photos)` — 12 from ingest, 0 already in the archive
- `2021-07-25 1659 (33.23604, 126.51499) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-27 1758 (33.22262, 126.48920) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-27 1800 (33.22249, 126.48814) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-27 1808 (33.22233, 126.48312) (6 photos)` — 6 from ingest, 0 already in the archive
- `2021-07-28 1435 to 09-13 (33.23559, 126.48011) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-07-28 1511 to 08-16 (33.25619, 126.56027) (12 photos)` — 12 from ingest, 0 already in the archive
- `2021-07-28 1523 (33.25895, 126.55944) (15 photos)` — 15 from ingest, 0 already in the archive
- `2021-07-28 1557 (33.24431, 126.56244) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-07-28 1557 to 2026-09-30 (33.24474, 126.56378) (2 photos)` — 1 from ingest, 1 already in the archive
- `2021-07-30 1541 (33.48993, 126.48655) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-30 2035 to 2022-10-25 (33.23661, 126.47705) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-07-30 2036 (33.23590, 126.47890) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-08-01 1148 (33.23526, 126.47527) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-08-01 1920 (33.23229, 126.48945) (8 photos)` — 8 from ingest, 0 already in the archive
- `2021-08-01 1927 (33.23390, 126.48576) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-01 1931 to 08-11 (33.23358, 126.48550) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-08-01 1942 (33.23541, 126.48052) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-02 1213 to 2025-11-13 (33.23192, 126.48387) (5 photos)` — 2 from ingest, 3 already in the archive
- `2021-08-05 0859 (33.23538, 126.47988) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-08-05 1810 (33.25049, 126.48457) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-08-05 1815 (33.24947, 126.47579) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-05 1817 (33.24903, 126.47582) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-05 1914 (33.22724, 126.47341) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-06 1557 (33.32373, 126.83783) (14 photos)` — 14 from ingest, 0 already in the archive
- `2021-08-06 1604 (33.32314, 126.83829) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-07 1154 to 08-11 (33.23359, 126.48573) (18 photos)` — 18 from ingest, 0 already in the archive
- `2021-08-07 1352 (33.24232, 126.48922) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-08-09 0904 to 2026-02-02 (33.23280, 126.47495) (3 photos)` — 2 from ingest, 1 already in the archive
- `2021-08-09 1325 (33.23490, 126.48000) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-08-09 1839 (33.23300, 126.51157) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-09 1950 to 2025-09-02 (33.23242, 126.48130) (6 photos)` — 5 from ingest, 1 already in the archive
- `2021-08-10 1333 to 2025-09-03 (33.23272, 126.48132) (5 photos)` — 4 from ingest, 1 already in the archive
- `2021-08-12 2000 (33.24276, 126.46275) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-08-13 1531 (33.23341, 126.47522) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-08-13 1614 (33.23316, 126.47428) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-08-16 1355 (33.25297, 126.56042) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-08-16 1417 (33.25614, 126.56064) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-16 1452 (33.25645, 126.55928) (12 photos)` — 12 from ingest, 0 already in the archive
- `2021-08-16 1454 (33.25623, 126.55978) (33 photos)` — 33 from ingest, 0 already in the archive
- `2021-08-16 1502 (33.25611, 126.55844) (30 photos)` — 30 from ingest, 0 already in the archive
- `2021-08-16 1506 (33.25658, 126.55994) (29 photos)` — 29 from ingest, 0 already in the archive
- `2021-08-16 1512 (33.25530, 126.55811) (63 photos)` — 63 from ingest, 0 already in the archive
- `2021-08-16 1521 (33.25443, 126.55863) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-17 1648 (33.25567, 126.47854) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-08-17 1653 (33.25291, 126.47846) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-17 1653 (33.25309, 126.47803) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-08-17 1655 (33.25223, 126.48122) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-08-17 1656 (33.25163, 126.48227) (53 photos)` — 53 from ingest, 0 already in the archive
- `2021-08-17 1709 (33.25126, 126.48334) (40 photos)` — 40 from ingest, 0 already in the archive
- `2021-08-17 1709 (33.25145, 126.48291) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-17 1716 (33.25132, 126.48389) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-17 1717 (33.25116, 126.48311) (52 photos)` — 52 from ingest, 0 already in the archive
- `2021-08-17 1727 (33.25077, 126.48337) (13 photos)` — 13 from ingest, 0 already in the archive
- `2021-08-17 1823 (33.25044, 126.48310) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-19 1336 (33.48591, 126.49044) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-19 1347 (33.48657, 126.49008) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-19 1433 to 2022-11-05 (33.49748, 126.52994) near M0108 (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-08-19 1510 to 2022-11-05 (33.49859, 126.52967) near M0090 (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-08-19 1512 (33.49946, 126.52902) near M0063 (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-19 1539 (33.50069, 126.52896) near M0102 (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-19 1550 (33.49867, 126.52821) near M0061 (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-08-20 1709 (33.23408, 126.48268) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-20 1709 (33.23457, 126.48249) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-22 1249 (33.23739, 126.47990) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-08-22 1253 to 2022-12-21 (33.23716, 126.48041) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-08-22 1253 to 2025-09-01 (33.23726, 126.48012) (15 photos)` — 13 from ingest, 2 already in the archive
- `2021-08-28 1620 (33.23394, 126.46362) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-08-28 1620 (33.23445, 126.46368) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-28 1622 (33.23434, 126.46410) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-08-28 1622 to 09-04 (33.25201, 126.46230) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-29 1411 (33.25040, 126.55467) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-29 1522 to 2023-01-27 (33.25207, 126.56336) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-08-29 1524 to 2022-10-27 (33.25122, 126.56510) (11 photos)` — 11 from ingest, 0 already in the archive
- `2021-08-29 1526 (33.25125, 126.56527) (19 photos)` — 19 from ingest, 0 already in the archive
- `2021-08-29 1529 (33.25134, 126.56575) (32 photos)` — 32 from ingest, 0 already in the archive
- `2021-08-29 1534 (33.25151, 126.56594) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-08-29 1535 (33.25183, 126.56648) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-08-29 1535 to 2023-02-04 (33.25026, 126.56406) (23 photos)` — 23 from ingest, 0 already in the archive
- `2021-08-29 1536 to 08-30 (33.25128, 126.56612) (8 photos)` — 8 from ingest, 0 already in the archive
- `2021-08-29 1537 (33.25114, 126.56654) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-29 1602 (33.24852, 126.56596) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-29 2001 (33.22885, 126.47589) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-08-30 1625 (33.24284, 126.56203) (9 photos)` — 9 from ingest, 0 already in the archive
- `2021-08-30 1628 (33.24248, 126.56207) (9 photos)` — 9 from ingest, 0 already in the archive
- `2021-08-30 1630 (33.24261, 126.56183) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-08-30 1631 (33.24282, 126.56169) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-30 1634 (33.24247, 126.56345) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-08-30 1655 (33.24869, 126.56407) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-30 1718 (33.25038, 126.56795) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-08-30 1723 (33.25084, 126.56649) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-30 1734 (33.24983, 126.56784) (10 photos)` — 10 from ingest, 0 already in the archive
- `2021-08-30 1740 to 2022-10-04 (33.25004, 126.56779) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-08-30 1829 to 2022-11-06 (33.24824, 126.56479) (53 photos)` — 53 from ingest, 0 already in the archive
- `2021-08-30 1834 to 2022-11-06 (33.24777, 126.56511) (20 photos)` — 20 from ingest, 0 already in the archive
- `2021-08-30 1835 to 2022-11-06 (33.24809, 126.56512) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-30 1850 (33.24789, 126.56474) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-08-30 1935 (33.23513, 126.48096) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-08-31 1350 (33.25236, 126.56271) (8 photos)` — 8 from ingest, 0 already in the archive
- `2021-08-31 1359 (33.25089, 126.56440) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-09-04 1236 (33.24949, 126.43884) (9 photos)` — 9 from ingest, 0 already in the archive
- `2021-09-10 1436 (33.22702, 126.26097) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-10 1438 (33.22580, 126.26228) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-10 1447 (33.22500, 126.26570) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-10 1449 (33.22537, 126.26664) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-10 1747 (33.20757, 126.29080) (9 photos)` — 9 from ingest, 0 already in the archive
- `2021-09-16 1257 (37.57569, 126.98520) (7 photos)` — 7 from ingest, 0 already in the archive
- `2021-09-16 1259 (37.57502, 126.98537) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-16 1300 (37.57487, 126.98505) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-09-16 1303 (37.57435, 126.98428) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-09-16 1733 (37.57633, 126.98477) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-16 1818 (37.57324, 126.99051) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-09-16 1818 (37.57418, 126.98901) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-09-16 1822 (37.57375, 126.99089) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-09-17 1732 (37.57221, 126.98323) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-17 1732 (37.57251, 126.98360) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-09-18 1215 (37.57888, 127.01551) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-18 1215 (37.57912, 127.01611) (5 photos)` — 5 from ingest, 0 already in the archive
- `2021-09-18 1956 (37.54694, 126.92169) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-18 1956 (37.54767, 126.92247) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-09-18 2213 (37.54780, 126.92194) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-09-19 1852 (37.58398, 126.98199) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-09-19 1853 (37.58429, 126.98209) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-19 1943 (37.58228, 126.98162) (16 photos)` — 16 from ingest, 0 already in the archive
- `2021-09-19 1947 to 2022-09-30 (37.58184, 126.98137) (8 photos)` — 8 from ingest, 0 already in the archive
- `2021-09-20 1041 (37.53385, 126.99113) (6 photos)` — 6 from ingest, 0 already in the archive
- `2021-09-20 1044 (37.53385, 126.99183) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-09-20 1050 (37.53504, 126.99531) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-20 1052 (37.53519, 126.99636) (4 photos)` — 4 from ingest, 0 already in the archive
- `2021-09-20 1058 (37.53723, 126.99267) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-09-20 1102 (37.53642, 126.99045) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-20 1105 (37.53723, 126.98789) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-09-20 1106 (37.53734, 126.98727) (1 photo)` — 1 from ingest, 0 already in the archive
- `2021-09-20 1108 (37.53833, 126.98707) (2 photos)` — 2 from ingest, 0 already in the archive
- `2021-09-20 1110 (37.53952, 126.98663) (3 photos)` — 3 from ingest, 0 already in the archive
- `2021-09-20 1326 (37.53329, 126.99439) (6 photos)` — 6 from ingest, 0 already in the archive
- `2021-09-20 1327 (37.53306, 126.99433) (19 photos)` — 19 from ingest, 0 already in the archive
- `2022-09-29 2155 (37.57010, 126.98584) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-09-29 2155 (37.57052, 126.98573) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-09-29 2156 (37.57074, 126.98569) (22 photos)` — 22 from ingest, 0 already in the archive
- `2022-09-30 0908 (37.58159, 126.98138) (9 photos)` — 9 from ingest, 0 already in the archive
- `2022-09-30 0928 (37.58263, 126.98087) (4 photos)` — 4 from ingest, 0 already in the archive
- `2022-09-30 1329 (37.56193, 126.92224) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-01 1128 (37.57818, 127.00707) (8 photos)` — 8 from ingest, 0 already in the archive
- `2022-10-01 1143 (37.57803, 127.00713) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-01 1147 (37.57773, 127.00706) (8 photos)` — 8 from ingest, 0 already in the archive
- `2022-10-01 1151 (37.57738, 127.00707) (7 photos)` — 7 from ingest, 0 already in the archive
- `2022-10-01 1153 (37.57729, 127.00734) (8 photos)` — 8 from ingest, 0 already in the archive
- `2022-10-01 1157 (37.57747, 127.00789) (9 photos)` — 9 from ingest, 0 already in the archive
- `2022-10-01 1159 (37.57522, 127.00497) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-01 1201 (37.57714, 127.00846) (3 photos)` — 3 from ingest, 0 already in the archive
- `2022-10-01 1214 (37.57785, 127.00801) (7 photos)` — 7 from ingest, 0 already in the archive
- `2022-10-01 1243 (37.57804, 127.00807) (6 photos)` — 6 from ingest, 0 already in the archive
- `2022-10-01 1244 (37.57818, 127.00769) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-01 1332 (37.57836, 127.00792) (16 photos)` — 16 from ingest, 0 already in the archive
- `2022-10-01 1346 (37.57536, 127.00855) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-01 1347 (37.57462, 127.00849) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-01 1954 (37.53051, 126.99941) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-01 1957 (37.53041, 126.99815) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-01 1959 (37.52968, 126.99835) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-01 2000 (37.52942, 126.99812) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-03 1638 (33.23789, 126.47837) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-04 1706 (33.25097, 126.56782) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-04 1715 (33.25208, 126.56959) (10 photos)` — 10 from ingest, 0 already in the archive
- `2022-10-04 1800 (33.25035, 126.57202) (15 photos)` — 15 from ingest, 0 already in the archive
- `2022-10-05 0655 (33.23612, 126.47799) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-19 1217 (33.24509, 126.56676) (5 photos)` — 5 from ingest, 0 already in the archive
- `2022-10-19 1218 (33.24619, 126.56636) (9 photos)` — 9 from ingest, 0 already in the archive
- `2022-10-19 1221 (33.24486, 126.56782) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-19 1234 (33.23656, 126.59749) (4 photos)` — 4 from ingest, 0 already in the archive
- `2022-10-19 1235 (33.23663, 126.59687) (4 photos)` — 4 from ingest, 0 already in the archive
- `2022-10-19 1237 (33.23618, 126.59849) (3 photos)` — 3 from ingest, 0 already in the archive
- `2022-10-19 1238 (33.23625, 126.59877) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-19 1336 to 10-21 (33.24128, 126.61386) near M0181 (5 photos)` — 5 from ingest, 0 already in the archive
- `2022-10-19 1407 (33.26484, 126.64082) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-19 1410 (33.26854, 126.64761) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-19 1414 (33.27065, 126.65180) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-19 1415 (33.27089, 126.65249) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-19 1416 (33.27115, 126.65350) (3 photos)` — 3 from ingest, 0 already in the archive
- `2022-10-19 1423 (33.27485, 126.66113) (9 photos)` — 9 from ingest, 0 already in the archive
- `2022-10-19 1428 (33.27281, 126.66306) (13 photos)` — 13 from ingest, 0 already in the archive
- `2022-10-19 1435 (33.27037, 126.67206) (3 photos)` — 3 from ingest, 0 already in the archive
- `2022-10-19 1437 (33.26856, 126.67476) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-19 1442 (33.27017, 126.68505) near M0042 (6 photos)` — 6 from ingest, 0 already in the archive
- `2022-10-19 1442 (33.27137, 126.68409) (4 photos)` — 4 from ingest, 0 already in the archive
- `2022-10-19 1448 (33.27177, 126.68915) (7 photos)` — 7 from ingest, 0 already in the archive
- `2022-10-19 1717 to 10-21 (33.30793, 126.81257) (11 photos)` — 11 from ingest, 0 already in the archive
- `2022-10-20 1223 (33.32057, 126.81992) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-20 1223 (33.32429, 126.82751) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-20 1226 (33.32445, 126.83043) (3 photos)` — 3 from ingest, 0 already in the archive
- `2022-10-20 1226 (33.32588, 126.82957) (4 photos)` — 4 from ingest, 0 already in the archive
- `2022-10-20 1227 (33.32487, 126.83048) (8 photos)` — 8 from ingest, 0 already in the archive
- `2022-10-20 1330 (33.32585, 126.83257) (3 photos)` — 3 from ingest, 0 already in the archive
- `2022-10-20 1332 (33.32457, 126.83232) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-20 1332 (33.32580, 126.83325) (37 photos)` — 37 from ingest, 0 already in the archive
- `2022-10-20 1637 (33.30623, 126.82189) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-20 1640 (33.30707, 126.82656) near M0006 (5 photos)` — 5 from ingest, 0 already in the archive
- `2022-10-20 1641 (33.30703, 126.82743) near M0007 (10 photos)` — 10 from ingest, 0 already in the archive
- `2022-10-21 0938 (33.30734, 126.81239) (6 photos)` — 6 from ingest, 0 already in the archive
- `2022-10-21 1005 (33.30783, 126.81480) near M0005 (14 photos)` — 14 from ingest, 0 already in the archive
- `2022-10-21 1007 (33.30749, 126.81779) (12 photos)` — 12 from ingest, 0 already in the archive
- `2022-10-21 1054 (33.30341, 126.80602) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-21 1055 (33.30388, 126.80627) (28 photos)` — 28 from ingest, 0 already in the archive
- `2022-10-21 1104 (33.30378, 126.80305) (5 photos)` — 5 from ingest, 0 already in the archive
- `2022-10-21 1222 (33.30626, 126.77575) (3 photos)` — 3 from ingest, 0 already in the archive
- `2022-10-21 1226 (33.29682, 126.76552) (4 photos)` — 4 from ingest, 0 already in the archive
- `2022-10-21 1227 (33.29509, 126.76434) near M0044 (10 photos)` — 10 from ingest, 0 already in the archive
- `2022-10-21 1233 (33.29298, 126.76346) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-21 1233 (33.29363, 126.76394) near M0044 (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-21 1234 (33.29137, 126.76077) (8 photos)` — 8 from ingest, 0 already in the archive
- `2022-10-21 1234 (33.29189, 126.76096) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-10-21 1234 (33.29199, 126.76118) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-21 1238 (33.28854, 126.75608) near M0043 (16 photos)` — 16 from ingest, 0 already in the archive
- `2022-10-21 1240 (33.28920, 126.75619) near M0043 (3 photos)` — 3 from ingest, 0 already in the archive
- `2022-10-21 1243 (33.28790, 126.75093) (6 photos)` — 6 from ingest, 0 already in the archive
- `2022-10-21 1245 (33.28725, 126.74986) (21 photos)` — 21 from ingest, 0 already in the archive
- `2022-10-21 1251 (33.28763, 126.74988) (8 photos)` — 8 from ingest, 0 already in the archive
- `2022-10-21 1259 (33.28127, 126.73590) (13 photos)` — 13 from ingest, 0 already in the archive
- `2022-10-21 1310 (33.27703, 126.71802) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-21 1444 (33.24125, 126.61354) near M0181 (4 photos)` — 4 from ingest, 0 already in the archive
- `2022-10-27 1359 to 2023-02-04 (33.25040, 126.56437) (53 photos)` — 53 from ingest, 0 already in the archive
- `2022-10-27 1500 (33.25570, 126.56422) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-27 1500 (33.25643, 126.56395) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-10-27 1503 (33.25626, 126.56202) (2 photos)` — 2 from ingest, 0 already in the archive
- `2022-11-03 1513 (33.24566, 126.44934) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-11-04 1439 (33.48964, 126.49072) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-11-04 1458 (33.48696, 126.48485) (3 photos)` — 3 from ingest, 0 already in the archive
- `2022-11-04 1459 (33.48755, 126.48459) (8 photos)` — 8 from ingest, 0 already in the archive
- `2022-11-05 0946 (33.50013, 126.52964) near M0142 (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-11-06 1736 to 2025-10-10 (33.24774, 126.56554) (3 photos)` — 1 from ingest, 2 already in the archive
- `2022-11-06 2131 (33.24680, 126.56118) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-12-03 1146 (33.26259, 126.36927) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-12-03 1407 (33.24130, 126.22822) (16 photos)` — 16 from ingest, 0 already in the archive
- `2022-12-18 1705 (35.82619, 128.58813) (10 photos)` — 10 from ingest, 0 already in the archive
- `2022-12-18 1707 (35.82657, 128.58833) (4 photos)` — 4 from ingest, 0 already in the archive
- `2022-12-18 1709 (35.82697, 128.58872) (4 photos)` — 4 from ingest, 0 already in the archive
- `2022-12-27 0955 (32.76558, -117.01831) (13 photos)` — 13 from ingest, 0 already in the archive
- `2022-12-27 1450 (32.67497, -117.10612) (3 photos)` — 3 from ingest, 0 already in the archive
- `2022-12-27 1538 (32.75277, -117.19707) (1 photo)` — 1 from ingest, 0 already in the archive
- `2022-12-27 1538 (32.75282, -117.19638) (2 photos)` — 2 from ingest, 0 already in the archive
- `2023-01-02 0827 (32.74487, -117.24916) (3 photos)` — 3 from ingest, 0 already in the archive
- `2023-01-02 1116 (32.73174, -117.14771) (1 photo)` — 1 from ingest, 0 already in the archive
- `2023-01-09 1257 (37.57317, 127.01702) (1 photo)` — 1 from ingest, 0 already in the archive
- `2023-01-09 1554 (37.57016, 127.01008) (1 photo)` — 1 from ingest, 0 already in the archive
- `2023-01-16 1553 (33.24999, 126.56569) (4 photos)` — 4 from ingest, 0 already in the archive
- `2023-01-23 1604 (33.27641, 126.17093) (1 photo)` — 1 from ingest, 0 already in the archive
- `2023-01-23 1609 (33.26472, 126.18107) (1 photo)` — 1 from ingest, 0 already in the archive
- `2023-01-27 1349 (33.25130, 126.56368) (13 photos)` — 13 from ingest, 0 already in the archive
- `2023-01-27 1506 (33.24709, 126.56280) (6 photos)` — 6 from ingest, 0 already in the archive
- `2023-01-29 1126 (33.24597, 126.46087) (3 photos)` — 3 from ingest, 0 already in the archive
- `2023-01-31 1409 (33.23557, 126.36266) (1 photo)` — 1 from ingest, 0 already in the archive
- `2023-01-31 1449 (33.23954, 126.33967) (2 photos)` — 2 from ingest, 0 already in the archive
- `2023-01-31 1517 (33.23789, 126.33661) (1 photo)` — 1 from ingest, 0 already in the archive
- `2023-01-31 1524 (33.24191, 126.33326) (1 photo)` — 1 from ingest, 0 already in the archive
- `2023-02-04 1624 (33.24977, 126.56389) (24 photos)` — 24 from ingest, 0 already in the archive
- `2023-02-04 1628 (33.24963, 126.56384) (7 photos)` — 7 from ingest, 0 already in the archive
- `2023-02-04 1647 (33.24681, 126.56388) (6 photos)` — 6 from ingest, 0 already in the archive
- `2023-02-04 1651 (33.24657, 126.56207) (7 photos)` — 7 from ingest, 0 already in the archive
- `2023-02-04 1654 (33.24560, 126.56181) (3 photos)` — 3 from ingest, 0 already in the archive
- `2023-02-10 1948 (33.24553, 126.56596) (4 photos)` — 4 from ingest, 0 already in the archive
- `2023-02-26 1006 (35.92258, 126.68445) (1 photo)` — 1 from ingest, 0 already in the archive
- `2023-02-26 1009 (35.93668, 126.74696) (1 photo)` — 1 from ingest, 0 already in the archive
- `2023-02-26 1009 (35.93732, 126.74291) (5 photos)` — 5 from ingest, 0 already in the archive
- `2025-07-30 1158 (33.25300, 126.42096) (4 photos)` — 0 from ingest, 4 already in the archive
- `2025-08-01 1017 (33.43567, 126.26542) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-01 1019 (33.43540, 126.26629) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-01 1020 (33.43490, 126.26736) near M0045 (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-08-01 1026 to 2026-02-09 (33.43393, 126.26812) near M0045 (16 photos)` — 0 from ingest, 16 already in the archive
- `2025-08-01 1028 (33.43227, 126.26704) (6 photos)` — 0 from ingest, 6 already in the archive
- `2025-08-01 1030 (33.43381, 126.26709) near M0045 (8 photos)` — 0 from ingest, 8 already in the archive
- `2025-08-01 1033 (33.43374, 126.26835) near M0045 (3 photos)` — 0 from ingest, 3 already in the archive
- `2025-08-02 1128 (33.49276, 126.43197) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-02 1132 (33.49226, 126.43424) (3 photos)` — 0 from ingest, 3 already in the archive
- `2025-08-02 1133 (33.49215, 126.43529) (4 photos)` — 0 from ingest, 4 already in the archive
- `2025-08-02 1217 (33.49181, 126.43541) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-02 1222 (33.49196, 126.43452) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-08-02 1224 (33.49247, 126.43362) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-02 1231 (33.49166, 126.43366) (2) (4 photos)` — 0 from ingest, 4 already in the archive
- `2025-08-02 1319 (33.49148, 126.43586) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-02 1747 (33.49971, 126.53031) near M0142 (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-12 1213 (35.16032, 126.91281) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-08-13 1637 (35.14590, 126.92081) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-14 1520 (35.14580, 126.92535) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-08-14 1647 (35.14956, 126.91687) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-08-15 1217 (35.13102, 126.89602) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-16 1546 (35.10793, 126.44886) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-21 1248 (33.25258, 126.55442) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-22 1223 to 2026-06-03 (33.49838, 126.51993) (2) (9 photos)` — 0 from ingest, 9 already in the archive
- `2025-08-22 1224 to 2026-01-10 (33.49919, 126.51972) (11 photos)` — 0 from ingest, 11 already in the archive
- `2025-08-23 1153 (33.51242, 126.52126) near M0126 (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-23 1527 (33.48536, 126.60419) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-08-31 0912 (33.50721, 126.51661) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-08-31 0915 (33.50723, 126.51854) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-09-02 1244 to 2026-09-02 (33.23200, 126.48364) (7 photos)` — 0 from ingest, 7 already in the archive
- `2025-09-05 0800 (37.55863, 126.98390) (4 photos)` — 0 from ingest, 4 already in the archive
- `2025-09-05 0840 (37.55888, 126.98390) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-09-27 1505 (25.14124, 121.75929) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-09-27 1527 (25.14071, 121.75940) (9 photos)` — 0 from ingest, 9 already in the archive
- `2025-09-27 1528 (25.14082, 121.75906) (7 photos)` — 0 from ingest, 7 already in the archive
- `2025-09-27 1545 (25.13677, 121.74940) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-10-06 1130 (33.54085, 126.66940) (4 photos)` — 0 from ingest, 4 already in the archive
- `2025-10-06 1208 (33.55638, 126.79485) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-10-07 1556 (33.44017, 126.89984) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-10-07 1707 (33.43961, 126.89939) (3 photos)` — 0 from ingest, 3 already in the archive
- `2025-10-07 1755 (33.29381, 126.75826) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-10-10 2200 (33.24831, 126.55949) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-10-16 1754 (33.23959, 126.51500) (5 photos)` — 0 from ingest, 5 already in the archive
- `2025-10-16 1755 (33.23942, 126.51448) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-11-08 0901 (33.50553, 126.51414) near M0123 (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-11-08 0907 (33.50721, 126.51959) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-11-08 0908 (33.50730, 126.51994) (21 photos)` — 0 from ingest, 21 already in the archive
- `2025-11-08 1706 (33.51219, 126.52349) near M0125 (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-11-13 1617 (33.24386, 126.56200) (11 photos)` — 0 from ingest, 11 already in the archive
- `2025-11-13 1620 (33.24409, 126.56186) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-11-14 1626 (33.33002, 126.38120) (3 photos)` — 0 from ingest, 3 already in the archive
- `2025-11-14 1627 (33.32982, 126.38093) (7 photos)` — 0 from ingest, 7 already in the archive
- `2025-11-15 1700 (33.49564, 126.52014) (7 photos)` — 0 from ingest, 7 already in the archive
- `2025-11-22 1535 (33.50534, 126.51789) (50 photos)` — 0 from ingest, 50 already in the archive
- `2025-11-23 1450 (33.24699, 126.50870) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-11-26 1542 (33.25425, 126.52974) (18 photos)` — 0 from ingest, 18 already in the archive
- `2025-11-26 1551 (33.25644, 126.52817) (18 photos)` — 0 from ingest, 18 already in the archive
- `2025-11-26 1556 (33.25735, 126.52815) (12 photos)` — 0 from ingest, 12 already in the archive
- `2025-11-26 1604 (33.25735, 126.52601) (7 photos)` — 0 from ingest, 7 already in the archive
- `2025-12-03 1143 (33.29833, 126.17940) (13 photos)` — 0 from ingest, 13 already in the archive
- `2025-12-03 1158 (33.26638, 126.25632) (3 photos)` — 0 from ingest, 3 already in the archive
- `2025-12-03 1202 (33.27131, 126.27467) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-12-03 1202 (33.27251, 126.27897) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-12-03 1220 (33.28907, 126.32194) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-12-09 1043 (32.74840, -117.13696) (9 photos)` — 0 from ingest, 9 already in the archive
- `2025-12-26 1704 (33.24697, 126.56232) (1 photo)` — 0 from ingest, 1 already in the archive
- `2025-12-27 1443 (33.53576, 126.63462) (12 photos)` — 0 from ingest, 12 already in the archive
- `2025-12-27 1451 (33.53598, 126.63454) (2 photos)` — 0 from ingest, 2 already in the archive
- `2025-12-29 1341 (33.24999, 126.49981) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-01-10 1248 (33.49990, 126.51874) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-01-16 1723 (33.24786, 126.56309) (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-01-16 1812 (33.24651, 126.56586) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-01-17 1035 (33.50391, 126.51499) (37 photos)` — 0 from ingest, 37 already in the archive
- `2026-01-17 1239 (33.50815, 126.51800) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-01-17 1250 (33.51599, 126.50553) (9 photos)` — 0 from ingest, 9 already in the archive
- `2026-01-17 1506 (33.51459, 126.50593) (3 photos)` — 0 from ingest, 3 already in the archive
- `2026-01-30 1508 (37.57668, 126.97001) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-01-31 1243 (35.98380, 126.70821) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-01-31 1252 (35.98289, 126.70709) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-01-31 1253 (35.98399, 126.70754) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-01-31 1411 (35.98842, 126.70900) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-01 1453 (35.86874, 128.59793) (5 photos)` — 0 from ingest, 5 already in the archive
- `2026-02-01 1453 (35.89625, 126.62608) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-01 2106 (33.48472, 126.47546) (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-02-09 1215 (33.25612, 126.55948) (7 photos)` — 0 from ingest, 7 already in the archive
- `2026-02-09 1700 (33.43421, 126.26681) near M0045 (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-09 1700 (33.43426, 126.26771) near M0045 (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-02-09 1704 (33.43420, 126.26852) near M0045 (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-02-18 2150 (25.03691, 121.49965) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-19 1337 (25.01048, 121.53456) (3 photos)` — 0 from ingest, 3 already in the archive
- `2026-02-19 1340 (25.01021, 121.53392) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-02-19 1404 (25.01076, 121.53232) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-19 1504 (25.01106, 121.53257) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-02-19 1631 (25.01029, 121.53144) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-21 1520 (22.00525, 120.74994) (6 photos)` — 0 from ingest, 6 already in the archive
- `2026-02-21 1613 (22.00648, 120.74747) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-21 1618 (22.00825, 120.74701) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-21 1619 (22.00876, 120.74796) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-21 1658 (22.00369, 120.74297) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-02-21 1658 (22.00406, 120.74295) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-02-21 1700 (22.00325, 120.74260) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-21 1701 (22.00322, 120.74298) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-02-21 1747 (22.00693, 120.74259) (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-02-21 1747 (22.00734, 120.74243) (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-02-21 1811 (22.00496, 120.74322) (5 photos)` — 0 from ingest, 5 already in the archive
- `2026-02-21 2012 (22.00583, 120.74376) (3 photos)` — 0 from ingest, 3 already in the archive
- `2026-02-22 1604 (22.09518, 120.74999) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-02-23 0827 (22.09503, 120.74983) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-23 0838 (22.09306, 120.74758) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-23 1742 (25.05703, 121.50791) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-02-23 1751 (25.05683, 121.50768) (5 photos)` — 0 from ingest, 5 already in the archive
- `2026-02-24 1054 (25.05813, 121.51195) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-03-21 1610 (33.51146, 126.52257) near M0124 (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-03-26 1333 (33.26885, 126.58723) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-03-26 1333 (33.26940, 126.58791) (8 photos)` — 0 from ingest, 8 already in the archive
- `2026-03-26 1336 (33.27065, 126.58770) (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-03-26 1339 (33.27205, 126.58747) (5 photos)` — 0 from ingest, 5 already in the archive
- `2026-03-27 0930 (35.02636, 126.53820) (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-04-03 1241 (33.31213, 126.69482) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-04-03 1241 (33.31465, 126.70486) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-04-23 1221 (37.55711, 126.92694) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-04-23 1513 (37.55621, 126.92713) (5 photos)` — 0 from ingest, 5 already in the archive
- `2026-05-14 1532 (33.26735, 126.57321) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-05-14 1536 (33.26693, 126.57323) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-06-03 0757 (33.50030, 126.51686) (3 photos)` — 0 from ingest, 3 already in the archive
- `2026-06-03 1137 (33.49771, 126.52216) (3 photos)` — 0 from ingest, 3 already in the archive
- `2026-06-03 1153 (33.50122, 126.51695) near M0182 (10 photos)` — 0 from ingest, 10 already in the archive
- `2026-06-03 1155 (33.50097, 126.51647) near M0182 (10 photos)` — 0 from ingest, 10 already in the archive
- `2026-06-03 1439 (33.50121, 126.51627) near M0182 (3 photos)` — 0 from ingest, 3 already in the archive
- `2026-06-03 1440 (33.50144, 126.51593) near M0182 (17 photos)` — 0 from ingest, 17 already in the archive
- `2026-06-03 1444 (33.50096, 126.51582) (5 photos)` — 0 from ingest, 5 already in the archive
- `2026-06-03 1446 (33.50078, 126.51556) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-06-03 1448 (33.50175, 126.51593) near M0182 (24 photos)` — 0 from ingest, 24 already in the archive
- `2026-06-03 1452 (33.50166, 126.51624) near M0182 (15 photos)` — 0 from ingest, 15 already in the archive
- `2026-06-03 1457 (33.50161, 126.51702) near M0182 (13 photos)` — 0 from ingest, 13 already in the archive
- `2026-06-03 1500 (33.50166, 126.51762) near M0182 (7 photos)` — 0 from ingest, 7 already in the archive
- `2026-06-03 1501 (33.50160, 126.51843) near M0182 (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-06-03 1503 (33.50124, 126.51913) (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-06-03 1504 (33.50122, 126.51806) near M0182 (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-06-03 1506 (33.50124, 126.51734) near M0182 (7 photos)` — 0 from ingest, 7 already in the archive
- `2026-06-04 1056 (33.50243, 126.51787) near M0182 (12 photos)` — 0 from ingest, 12 already in the archive
- `2026-06-04 1056 (33.50244, 126.51747) near M0182 (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-06-04 1058 (33.50226, 126.51784) near M0182 (10 photos)` — 0 from ingest, 10 already in the archive
- `2026-06-21 2021 (32.52759, -117.03537) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-06-28 1411 (33.25473, 126.55589) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-07-02 1750 (33.22995, 126.47932) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-07-07 1623 (33.22444, 126.48022) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-07-07 1634 (33.22264, 126.48249) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-07-10 1839 (35.89318, 128.60453) (3 photos)` — 0 from ingest, 3 already in the archive
- `2026-07-10 1839 (35.89344, 128.60452) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-07-11 1802 (35.86202, 128.59780) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-07-16 1038 (33.22714, 126.47701) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-07-27 1337 (33.20771, 126.29102) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-08-01 1525 (33.24601, 126.56944) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-08-17 1548 (33.37698, 126.21644) (18 photos)` — 0 from ingest, 18 already in the archive
- `2026-08-17 1550 (33.37675, 126.21625) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-08-17 1602 (33.37649, 126.21429) (8 photos)` — 0 from ingest, 8 already in the archive
- `2026-08-17 1655 (33.32466, 126.16332) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-08-17 1655 (33.32622, 126.16321) (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-08-17 1656 (33.32532, 126.16316) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-08-17 1715 (33.30511, 126.17069) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-08-17 1735 (33.28442, 126.16583) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-08-17 1735 (33.28490, 126.16581) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-08-17 1737 (33.28384, 126.16694) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-08-17 1747 (33.27564, 126.17153) (3 photos)` — 0 from ingest, 3 already in the archive
- `2026-08-17 1755 (33.26473, 126.18077) (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-08-17 1757 (33.26502, 126.18116) (5 photos)` — 0 from ingest, 5 already in the archive
- `2026-08-17 1805 (33.25051, 126.19739) (36 photos)` — 0 from ingest, 36 already in the archive
- `2026-08-17 1819 (33.24873, 126.20027) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-08-20 1310 (33.25151, 126.56063) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-08-20 1519 (33.25449, 126.55589) (10 photos)` — 0 from ingest, 10 already in the archive
- `2026-08-24 1535 (33.24698, 126.55036) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-08-27 1207 (33.50950, 126.54299) (5 photos)` — 0 from ingest, 5 already in the archive
- `2026-08-27 1516 (33.52471, 126.58517) near M0111 (7 photos)` — 0 from ingest, 7 already in the archive
- `2026-08-27 1517 (33.52474, 126.58492) near M0116 (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-08-27 1518 (33.52481, 126.58480) near M0116 (5 photos)` — 0 from ingest, 5 already in the archive
- `2026-08-27 1600 (33.53320, 126.62055) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-08-28 0816 (33.54110, 126.66449) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-08-28 0828 (33.53932, 126.66479) (10 photos)` — 0 from ingest, 10 already in the archive
- `2026-08-28 0830 (33.53967, 126.66455) (23 photos)` — 0 from ingest, 23 already in the archive
- `2026-08-28 0908 (33.54179, 126.66530) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-08-28 1101 (33.55636, 126.76034) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-09-17 1633 (25.04931, 121.47838) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-09-17 1715 (25.05058, 121.47603) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-09-19 1156 (25.05503, 121.51961) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-09-19 1158 (25.05418, 121.51977) (1 photo)` — 0 from ingest, 1 already in the archive
- `2026-10-03 1347 (33.24518, 126.38186) (4 photos)` — 0 from ingest, 4 already in the archive
- `2026-10-03 1349 (33.24507, 126.38221) (2 photos)` — 0 from ingest, 2 already in the archive
- `2026-10-03 1350 (33.24526, 126.38131) (3 photos)` — 0 from ingest, 3 already in the archive

_Check took 47 s. Plan: `_sort_logs\ingest_plan\plan.json` (machine) and `plan.tsv` (one line per move)._
