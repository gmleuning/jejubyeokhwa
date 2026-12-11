-- Jeju Byeokhwa archive database (Cloudflare D1, "jeju-byeokhwa").
-- The Worker applies this file itself (every statement is "IF NOT EXISTS", so applying it again
-- changes nothing). To change a table later, add a new statement here; never edit one in place.

-- One row per mural. Removed murals keep their row (removed_at set) so the number stays retired
-- and the removal can be undone.
CREATE TABLE IF NOT EXISTS murals (
  id              TEXT PRIMARY KEY,          -- M0000
  name            TEXT NOT NULL,
  name_ko         TEXT,
  lat             REAL,
  lon             REAL,
  region          TEXT,
  status          TEXT NOT NULL DEFAULT 'unknown',   -- unknown, extant, altered, faded, destroyed
  artist          TEXT,
  description     TEXT,
  notes           TEXT,                      -- private, never in the public snapshot
  topics          TEXT NOT NULL DEFAULT '{}',-- JSON: mode, distinction, address, signifiers, tags
  topics_reviewed INTEGER NOT NULL DEFAULT 0,
  cover_key       TEXT,                      -- photos.key of the cover photo
  removed_at      TEXT,
  edited_at       TEXT
);

-- One row per photo, keyed by its content. Web copies are at p/<key>-t.webp and p/<key>-d.webp in R2.
CREATE TABLE IF NOT EXISTS photos (
  key       TEXT PRIMARY KEY,
  file      TEXT NOT NULL,                   -- original file name
  src       TEXT,                            -- original path, for provenance
  bytes     INTEGER,
  captured  TEXT,                            -- capture time as recorded by the camera
  utc_offset TEXT,                           -- time offset, when recorded
  lat       REAL,
  lon       REAL,
  make      TEXT,
  model     TEXT,
  width     INTEGER,
  height    INTEGER,
  kind      TEXT NOT NULL DEFAULT 'photo',   -- photo, reference, streetview, video
  caption   TEXT,
  credit    TEXT,
  hidden    INTEGER NOT NULL DEFAULT 0,
  added_at  TEXT
);
CREATE INDEX IF NOT EXISTS photos_captured ON photos (captured);
CREATE INDEX IF NOT EXISTS photos_file ON photos (file);

-- Which photo belongs to which mural. A photo with no row here is unsorted.
CREATE TABLE IF NOT EXISTS placements (
  photo_key TEXT NOT NULL REFERENCES photos (key),
  mural_id  TEXT NOT NULL REFERENCES murals (id),
  added_at  TEXT,
  how       TEXT,                            -- e.g. "GPS within 25 m", "admin split", "imported from site"
  PRIMARY KEY (photo_key, mural_id)
);
CREATE INDEX IF NOT EXISTS placements_mural ON placements (mural_id);

-- One row per admin action, holding what is needed to undo it.
CREATE TABLE IF NOT EXISTS history (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  at       TEXT NOT NULL,
  action   TEXT NOT NULL,                    -- split, merge, remove, restore, edit, import
  mural_id TEXT,
  detail   TEXT,                             -- JSON: what changed
  undo     TEXT                              -- JSON: what reverses it
);
CREATE INDEX IF NOT EXISTS history_mural ON history (mural_id);

-- Pairs of murals the admin has said are not the same, so "possibly the same" stops suggesting them.
-- a < b always.
CREATE TABLE IF NOT EXISTS not_same (
  a  TEXT NOT NULL,
  b  TEXT NOT NULL,
  at TEXT,
  PRIMARY KEY (a, b)
);

-- Dates the admin gave to photos the camera didn't date (a year, a month, a day or a full time).
-- A full time is also written into photos.captured, so the photo joins the timeline; this row says where it came from.
CREATE TABLE IF NOT EXISTS photo_dates (
  key  TEXT PRIMARY KEY,
  date TEXT NOT NULL,                        -- 2015, 2015-06, 2015-06-03 or 2015-06-03 14:20:00
  how  TEXT,                                 -- e.g. "from the file name", "typed by admin"
  at   TEXT
);

-- A small fingerprint of each photo's picture (difference hash of the 480 px web copy, 16 hex digits),
-- made in the admin's browser, for finding the same picture saved twice.
CREATE TABLE IF NOT EXISTS photo_hash (
  key   TEXT PRIMARY KEY,
  dhash TEXT NOT NULL
);
