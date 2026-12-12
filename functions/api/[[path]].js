// The archive's API (only /api/* runs here; see worker/index.js).
// The database (Cloudflare D1) is the master copy of the archive. Every admin action is one
// database write plus one row in `history` that holds what is needed to undo it. After each
// write the Worker rewrites the public files in the photo storage (R2) for the murals it touched:
//   data/m/M0001.json   one mural with its visible photos
//   data/i/00.json      the index entries of M0000–M0099 (data/i/01.json: M0100–M0199, …)
//   data/f/00.json      the photo file names of those murals, for Browse's search
//   data/index.json     which index parts exist, and when the data last changed
// Visitors read only these files, never the database. Private notes and hidden photos are never in them.
// Secrets (Worker -> Settings -> Variables and Secrets): ADMIN_PASSWORD, and optionally SESSION_SECRET.

import SCHEMA from "../../db/schema.sql";

const enc = new TextEncoder();

/* ---------- database: apply db/schema.sql once per Worker instance ---------- */
let schemaReady = null;
function ensureSchema(db) {
  if (!schemaReady) {
    const statements = SCHEMA.split("\n").filter(l => !l.trim().startsWith("--")).join("\n")
      .split(";").map(s => s.trim()).filter(Boolean);
    schemaReady = db.batch(statements.map(s => db.prepare(s))).then(addColumns.bind(null, db))
      .catch(e => { schemaReady = null; throw e; });
  }
  return schemaReady;
}
// Columns added after a table was first made (SQLite has no "ADD COLUMN IF NOT EXISTS", so check first).
const ADDED_COLUMNS = [["murals", "cluster", "INTEGER"]];      // cluster: 1 = several different murals, not yet split apart
async function addColumns(db) {
  for (const [table, col, type] of ADDED_COLUMNS) {
    const have = (await db.prepare(`PRAGMA table_info(${table})`).all()).results.map(r => r.name);
    if (!have.includes(col)) await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`).run();
  }
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
class Bad extends Error {}                          // a mistake in the request: answered with 400

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(msg)))].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function safeEqual(a, b, secret) {            // compare via HMAC so timing doesn't leak
  return (await hmac(secret, "cmp:" + a)) === (await hmac(secret, "cmp:" + b));
}
async function makeToken(env) {
  const exp = Date.now() + 365 * 24 * 3600 * 1000;          // one admin: a login lasts a year, until "log out"
  return `${exp}.${await hmac(env.SESSION_SECRET, "session:" + exp)}`;
}
async function validToken(env, req) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/, "");
  const [exp, sig] = t.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return sig === await hmac(env.SESSION_SECRET, "session:" + exp);
}

// Rough region from coordinates.
function region(lat, lon) {
  if (lat == null || lon == null) return "Location unknown";
  if (!(33.1 < lat && lat < 33.6 && 126.1 < lon && lon < 127.0)) return "Outside Jeju";
  if (lat > 33.46 && 126.43 < lon && lon < 126.60) return "Jeju City";
  if (lat < 33.27 && 126.50 < lon && lon < 126.62) return "Seogwipo City";
  const ang = Math.atan2(lat - 33.3617, (lon - 126.5292) * Math.cos(lat * Math.PI / 180)) * 180 / Math.PI;
  if (ang >= 30 && ang < 150) return "North coast";
  if (ang >= -30 && ang < 30) return "East";
  if (ang >= -150 && ang < -30) return "South coast";
  return "West";
}

const MURAL_COLS = ["id", "name", "name_ko", "lat", "lon", "region", "status", "artist", "description", "notes", "topics",
  "topics_reviewed", "cover_key", "removed_at", "edited_at", "cluster"];
const IMPORT_COLUMNS = {
  murals: MURAL_COLS,
  photos: ["key", "file", "src", "bytes", "captured", "utc_offset", "lat", "lon", "make", "model", "width", "height",
    "kind", "caption", "credit", "hidden", "added_at"],
  placements: ["photo_key", "mural_id", "added_at", "how"],
};
const STATUSES = ["unknown", "extant", "altered", "faded", "destroyed"];
const TOPIC_KEYS = ["mode", "distinction", "address", "signifiers", "tags"];
const ID = /^M\d{4}$/;
const now = () => new Date().toISOString();
const chunks = (a, n) => { const out = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; };
const qs = (n) => Array(n).fill("?").join(",");
const parseTopics = (t) => { try { return JSON.parse(t || "{}"); } catch { return {}; } };

// Year of a photo: from its capture time, else a year in its file name ("2015 - Palm.png").
function yearOf(p) {
  if (/^\d{4}/.test(p.captured || "")) return +p.captured.slice(0, 4);
  if (/^\d{4}/.test(p.given_date || "")) return +p.given_date.slice(0, 4);     // a date the admin gave
  const m = String(p.file).match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/);
  return m ? +m[1] : null;
}
const byDate = (a, b) => (yearOf(a) || 9999) - (yearOf(b) || 9999) ||
  String(a.captured || "").localeCompare(String(b.captured || "")) || a.file.localeCompare(b.file);

/* ---------- reading murals and their photos (90 ids per statement: D1 allows 100 bound values) ---------- */
async function murals(db, ids) {
  const out = {};
  for (const part of chunks(ids, 90))
    for (const r of (await db.prepare(`SELECT * FROM murals WHERE id IN (${qs(part.length)})`).bind(...part).all()).results) out[r.id] = r;
  return out;
}
async function placedPhotos(db, ids, visibleOnly) {   // {mural id: [photo rows]}
  const out = Object.fromEntries(ids.map(id => [id, []]));
  for (const part of chunks(ids, 90)) {
    const rows = (await db.prepare(`SELECT pl.mural_id AS mural_id, p.*, d.date AS given_date FROM placements pl JOIN photos p ON p.key = pl.photo_key
      LEFT JOIN photo_dates d ON d.key = p.key WHERE pl.mural_id IN (${qs(part.length)})${visibleOnly ? " AND p.hidden = 0" : ""}`).bind(...part).all()).results;
    for (const r of rows) out[r.mural_id].push(r);
  }
  for (const id of ids) out[id].sort(byDate);
  return out;
}

/* ---------- the public files ---------- */
const partOf = (id) => id.slice(1, 3);                // M0123 -> "01"
function coverOf(row, photos) {
  if (row.cover_key && photos.some(p => p.key === row.cover_key)) return row.cover_key;
  const own = photos.filter(p => p.kind === "photo");
  return (own.at(-1) || photos.at(-1) || {}).key || null;           // newest photo
}
function publicMural(row, photos) {
  const years = [...new Set(photos.map(yearOf).filter(Boolean))].sort((a, b) => a - b);
  const entry = { id: row.id, name: row.name, name_ko: row.name_ko, lat: row.lat, lon: row.lon, region: row.region,
    status: row.status, artist: row.artist, description: row.description || "", topics: parseTopics(row.topics),
    topics_reviewed: !!row.topics_reviewed, cluster: !!row.cluster, years, photo_count: photos.filter(p => p.kind === "photo").length,
    cover: coverOf(row, photos), edited_at: row.edited_at };
  const detail = { ...entry, photos: photos.map(p => ({ k: p.key, f: p.file, date: (p.captured || "").slice(0, 10) || p.given_date || null,
    year: yearOf(p), kind: p.kind, caption: p.caption || "", credit: p.credit })) };
  return { entry, detail, files: photos.map(p => p.file + "\t" + p.key).join("\n") };
}
async function readJSON(bucket, key, fallback) {
  const o = await bucket.get(key);
  return o ? { data: await o.json(), etag: o.etag } : { data: fallback, etag: null };
}
async function writeJSON(bucket, key, data, etag) {     // with an etag: only if nobody changed it meanwhile
  return bucket.put(key, JSON.stringify(data), { httpMetadata: { contentType: "application/json; charset=utf-8" },
    ...(etag ? { onlyIf: { etagMatches: etag } } : {}) });
}
async function patch(bucket, key, fallback, fn) {        // read, change, write; again if it changed meanwhile
  for (let tries = 0; tries < 4; tries++) {
    const { data, etag } = await readJSON(bucket, key, structuredClone(fallback));
    fn(data);
    if (await writeJSON(bucket, key, data, etag)) return;
  }
  throw new Error(`couldn't update ${key}: it kept changing`);
}
// Rewrite the public files of these murals (a removed mural's files are taken away).
async function publish(env, ids) {
  ids = [...new Set(ids)].filter(id => ID.test(id)).sort();
  if (!ids.length || !env.BUCKET) return;
  const rows = await murals(env.DB, ids), photos = await placedPhotos(env.DB, ids, true);
  const pub = {};
  for (const id of ids) {
    const row = rows[id];
    if (row && !row.removed_at) { pub[id] = publicMural(row, photos[id]); await writeJSON(env.BUCKET, `data/m/${id}.json`, pub[id].detail); }
    else await env.BUCKET.delete(`data/m/${id}.json`);
  }
  const parts = [...new Set(ids.map(partOf))];
  for (const p of parts) {
    const mine = ids.filter(id => partOf(id) === p);
    await patch(env.BUCKET, `data/i/${p}.json`, { murals: [] }, (d) => {
      d.murals = d.murals.filter(m => !mine.includes(m.id));
      for (const id of mine) if (pub[id]) d.murals.push(pub[id].entry);
      d.murals.sort((a, b) => a.id.localeCompare(b.id));
    });
    await patch(env.BUCKET, `data/f/${p}.json`, {}, (d) => {
      for (const id of mine) { if (pub[id]) d[id] = pub[id].files; else delete d[id]; }
    });
  }
  await patch(env.BUCKET, "data/index.json", { parts: [] }, (d) => {
    d.parts = [...new Set([...d.parts, ...parts])].sort(); d.updated = now();
  });
}

/* ---------- history and undo ---------- */
// undo = { del: [[key, mural]], murals: [{id, row|null}], add: [[key, mural, added_at, how]], photos: [{key, hidden, caption}],
//          captured: [{key, captured}], dates: [{key, date|null, how, at}] }
// Applied in that order; a mural with row null was created by the action and is deleted last.
function undoStatements(db, u) {
  const s = [];
  for (const [k, m] of u.del || []) s.push(db.prepare("DELETE FROM placements WHERE photo_key = ? AND mural_id = ?").bind(k, m));
  for (const { id, row } of u.murals || []) if (row) {
    const cols = MURAL_COLS.filter(c => c !== "id");
    s.push(db.prepare(`UPDATE murals SET ${cols.map(c => c + " = ?").join(", ")} WHERE id = ?`).bind(...cols.map(c => row[c] ?? null), id));
  }
  for (const [k, m, at, how] of u.add || [])
    s.push(db.prepare("INSERT OR IGNORE INTO placements (photo_key, mural_id, added_at, how) VALUES (?, ?, ?, ?)").bind(k, m, at ?? null, how ?? null));
  for (const p of u.photos || []) s.push(db.prepare("UPDATE photos SET hidden = ?, caption = ? WHERE key = ?").bind(p.hidden, p.caption ?? null, p.key));
  for (const p of u.captured || []) s.push(db.prepare("UPDATE photos SET captured = ? WHERE key = ?").bind(p.captured ?? null, p.key));
  for (const d of u.dates || []) s.push(d.date == null ? db.prepare("DELETE FROM photo_dates WHERE key = ?").bind(d.key)
    : db.prepare("INSERT OR REPLACE INTO photo_dates (key, date, how, at) VALUES (?, ?, ?, ?)").bind(d.key, d.date, d.how ?? null, d.at ?? null));
  for (const { id, row } of u.murals || []) if (!row) s.push(db.prepare("DELETE FROM murals WHERE id = ?").bind(id));
  return s;
}
function historyRow(db, action, muralIds, detail, undo) {
  return db.prepare("INSERT INTO history (at, action, mural_id, detail, undo) VALUES (?, ?, ?, ?, ?) RETURNING id")
    .bind(now(), action, muralIds[0] || null, JSON.stringify({ murals: muralIds, ...detail }), undo ? JSON.stringify(undo) : null);
}
// Run the write and its history row together (one batch is one transaction), then republish.
async function commit(env, statements, action, muralIds, detail, undo) {
  const res = await env.DB.batch([...statements, historyRow(env.DB, action, muralIds, detail, undo)]);
  await publish(env, muralIds);
  return res.at(-1).results[0].id;
}
const describe = (h) => { const d = JSON.parse(h.detail || "{}"); return { id: h.id, at: h.at, action: h.action, murals: d.murals || [], summary: d.summary || "" }; };

async function undo(env, hid) {
  const h = await env.DB.prepare("SELECT * FROM history WHERE id = ?").bind(hid).first();
  if (!h) throw new Bad(`no change #${hid}`);
  if (!h.undo) throw new Bad(`change #${hid} (${h.action}) can't be undone`);
  const later = (await env.DB.prepare("SELECT id, action, detail FROM history WHERE id > ? OR action = 'undo' ORDER BY id").bind(hid).all()).results;
  const undone = new Set(later.filter(r => r.action === "undo").map(r => JSON.parse(r.detail).undid));
  if (undone.has(h.id)) throw new Bad(`change #${hid} is already undone`);
  const mine = JSON.parse(h.detail).murals || [];
  const clash = later.find(r => r.id > h.id && r.action !== "undo" && !undone.has(r.id) &&
    (JSON.parse(r.detail).murals || []).some(id => mine.includes(id)));
  if (clash) throw new Bad(`${(JSON.parse(clash.detail).murals || []).filter(id => mine.includes(id)).join(", ")} changed again later (change #${clash.id}, ${clash.action}). Undo that one first.`);
  const d = JSON.parse(h.detail);
  return { history: await commit(env, undoStatements(env.DB, JSON.parse(h.undo)), "undo", mine,
    { undid: h.id, summary: `Undid #${h.id}: ${d.summary || h.action}` }, null), murals: mine };
}

/* ---------- admin actions ---------- */
async function getMural(env, id) {
  const row = (await murals(env.DB, [id]))[id];
  if (!row) throw new Bad(`${id} is not in the database`);
  return row;
}
function newIdFrom(maxId) { return `M${String(parseInt(maxId.slice(1), 10) + 1).padStart(4, "0")}`; }

async function edit(env, id, body) {
  const row = await getMural(env, id), next = { ...row }, changed = [];
  for (const k of ["name", "name_ko", "artist", "status", "description", "notes"]) {
    if (!(k in body)) continue;
    let v = typeof body[k] === "string" ? body[k].trim() : body[k];
    if (k === "status" && !STATUSES.includes(v)) throw new Bad("unknown status");
    if (k === "name" && !v) throw new Bad("the title can't be empty");
    if (v === "") v = null;
    if ((row[k] ?? null) !== (v ?? null)) { next[k] = v; changed.push(k === "name_ko" ? "Korean title" : k); }
  }
  if ("cluster" in body && !!body.cluster !== !!row.cluster) {
    next.cluster = body.cluster ? 1 : null; changed.push(body.cluster ? "marked a cluster" : "no longer a cluster"); }
  if (body.topics) {
    const t = {};
    for (const k of TOPIC_KEYS) t[k] = [...new Set((body.topics[k] || []).map(s => String(s).trim()).filter(Boolean))];
    const old = parseTopics(row.topics), same = TOPIC_KEYS.every(k => JSON.stringify(old[k] || []) === JSON.stringify(t[k]));
    if (!same || !row.topics_reviewed) { next.topics = JSON.stringify(t); next.topics_reviewed = 1; changed.push("topics"); }
  }
  if (body.location) {
    let { lat, lon } = body.location;
    if ((lat === "" || lat == null) && (lon === "" || lon == null)) lat = lon = null;
    else { lat = Math.round(parseFloat(lat) * 1e6) / 1e6; lon = Math.round(parseFloat(lon) * 1e6) / 1e6;
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Bad("that location is out of range"); }
    if (row.lat !== lat || row.lon !== lon) { next.lat = lat; next.lon = lon; next.region = region(lat, lon); changed.push("location"); }
  }
  if ("cover_key" in body) next.cover_key = body.cover_key || null;
  const stmts = [], undoPhotos = [];
  const want = Object.entries(body.photos || {});
  const placed = (await placedPhotos(env.DB, [id], false))[id];
  const have = Object.fromEntries(placed.map(p => [p.key, p]));
  // the cover is never a hidden photo: if the chosen one is (or is about to be) hidden, the newest shown photo takes its place
  const hiddenAfter = (k) => { const w = body.photos?.[k]; return w && "hidden" in w ? !!w.hidden : !!have[k]?.hidden; };
  if (next.cover_key && (!have[next.cover_key] || hiddenAfter(next.cover_key))) {
    const shown = placed.filter(p => !hiddenAfter(p.key));
    next.cover_key = ((shown.filter(p => p.kind === "photo").at(-1) || shown.at(-1)) || {}).key || null;
  }
  if ((next.cover_key ?? null) !== (row.cover_key ?? null)) changed.push("cover");
  if (want.length) {
    let hid = 0, shown = 0, caps = 0;
    for (const [key, p] of want) {
      const cur = have[key]; if (!cur) continue;
      const hidden = "hidden" in p ? (p.hidden ? 1 : 0) : cur.hidden;
      const caption = "caption" in p ? (String(p.caption).trim() || null) : cur.caption;
      if (hidden === cur.hidden && (caption ?? null) === (cur.caption ?? null)) continue;
      if (hidden > cur.hidden) hid++; else if (hidden < cur.hidden) shown++;
      if ((caption ?? null) !== (cur.caption ?? null)) caps++;
      undoPhotos.push({ key, hidden: cur.hidden, caption: cur.caption });
      stmts.push(env.DB.prepare("UPDATE photos SET hidden = ?, caption = ? WHERE key = ?").bind(hidden, caption, key));
    }
    if (hid) changed.push(`${hid} photo${hid > 1 ? "s" : ""} hidden`);
    if (shown) changed.push(`${shown} photo${shown > 1 ? "s" : ""} shown`);
    if (caps) changed.push(`${caps} caption${caps > 1 ? "s" : ""}`);
  }
  if (!changed.length) return { changed };
  next.edited_at = now();
  const cols = MURAL_COLS.filter(c => c !== "id");
  stmts.unshift(env.DB.prepare(`UPDATE murals SET ${cols.map(c => c + " = ?").join(", ")} WHERE id = ?`).bind(...cols.map(c => next[c] ?? null), id));
  const history = await commit(env, stmts, "edit", [id], { summary: `Edited ${id}: ${changed.join(", ")}` },
    { murals: [{ id, row }], photos: undoPhotos });
  return { changed, history, murals: [id] };
}

/* ---------- time-saving tools: location from nearby photos, bulk edits, hiding photos, dates ---------- */
const ms = (s) => Date.parse(String(s).slice(0, 19).replace(" ", "T") + "Z");       // camera time, read as-is
const stamp = (t) => new Date(t).toISOString().slice(0, 19).replace("T", " ");
function metres(a, b) {
  const x = (b.lon - a.lon) * Math.cos(a.lat * Math.PI / 180) * 111320, y = (b.lat - a.lat) * 110540;
  return Math.hypot(x, y);
}
// Where was this mural? Places photographed within 30 minutes of its own photos: a photo's own GPS, or else the
// location of the mural that photo belongs to. Its own GPS photos come first, then the closest in time.
async function locate(env, id) {
  const ph = (await placedPhotos(env.DB, [id], false))[id];
  const t = ph.filter(p => p.captured).map(p => ms(p.captured)).filter(x => !isNaN(x)).sort((a, b) => a - b);
  if (!t.length) return { suggestions: [], dated: 0 };
  const visits = [];                                   // runs of photos less than an hour apart
  for (const x of t) { const v = visits.at(-1); if (v && x - v[1] < 3600e3) v[1] = x; else visits.push([x, x]); }
  const W = 30 * 60e3;
  const res = await env.DB.batch(visits.slice(0, 12).map(([a, b]) => env.DB.prepare(`SELECT p.key, p.file, p.captured,
      COALESCE(p.lat, mu.lat) AS lat, COALESCE(p.lon, mu.lon) AS lon, p.lat IS NOT NULL AS gps, pl.mural_id AS m, mu.name AS name
      FROM photos p LEFT JOIN placements pl ON pl.photo_key = p.key LEFT JOIN murals mu ON mu.id = pl.mural_id
      WHERE p.captured BETWEEN ? AND ? AND (p.lat IS NOT NULL OR (mu.lat IS NOT NULL AND mu.removed_at IS NULL))
      ORDER BY p.captured LIMIT 400`).bind(stamp(a - W), stamp(b + W))));
  const near = (x) => { let lo = 0, hi = t.length - 1;      // closest of the mural's own times
    while (lo < hi) { const mid = (lo + hi) >> 1; if (t[mid] < x) lo = mid + 1; else hi = mid; }
    return Math.min(Math.abs(t[lo] - x), lo ? Math.abs(t[lo - 1] - x) : Infinity); };
  const rows = res.flatMap(r => r.results).map(r => ({ ...r, gap: near(ms(r.captured)) / 60e3, own: r.m === id }))
    .sort((a, b) => (b.own - a.own) || a.gap - b.gap || b.gps - a.gps);
  const kept = [];
  for (const r of rows) {
    if (kept.some(k => metres(k, r) < 25)) continue;
    kept.push(r); if (kept.length === 5) break;
  }
  return { dated: t.length, suggestions: kept.map(r => ({ lat: r.lat, lon: r.lon, gap: Math.round(r.gap * 10) / 10, key: r.key,
    file: r.file, captured: r.captured, gps: !!r.gps, mural: r.m || null, name: r.name || null, own: r.own })) };
}

// The same change to many murals: add or take away a topic value, set the status, or mark topics reviewed.
async function bulk(env, b) {
  const ids = [...new Set((b.ids || []).map(x => String(x).toUpperCase()))];
  if (!ids.length || ids.length > 20 || !ids.every(x => ID.test(x))) throw new Bad("send 1 to 20 mural numbers at a time");
  const field = b.field, value = typeof b.value === "string" ? b.value.trim() : "";
  if (![...TOPIC_KEYS, "status", "reviewed"].includes(field)) throw new Bad("unknown field");
  if (field !== "reviewed" && !value) throw new Bad("give a value");
  if (field === "status" && !STATUSES.includes(value)) throw new Bad("unknown status");
  const rows = await murals(env.DB, ids), cols = MURAL_COLS.filter(c => c !== "id");
  const stmts = [], undoM = [], changed = [];
  for (const id of ids) {
    const row = rows[id]; if (!row || row.removed_at) continue;
    const next = { ...row };
    if (field === "status") next.status = value;
    else if (field === "reviewed") next.topics_reviewed = 1;
    else {
      const t = parseTopics(row.topics), cur = t[field] || [];
      t[field] = b.remove ? cur.filter(v => v !== value) : (cur.includes(value) ? cur : [...cur, value]);
      next.topics = JSON.stringify(t);
    }
    if (cols.every(c => (next[c] ?? null) === (row[c] ?? null))) continue;
    next.edited_at = now();
    stmts.push(env.DB.prepare(`UPDATE murals SET ${cols.map(c => c + " = ?").join(", ")} WHERE id = ?`).bind(...cols.map(c => next[c] ?? null), id));
    undoM.push({ id, row }); changed.push(id);
  }
  if (!changed.length) return { changed: 0, murals: [] };
  const what = field === "status" ? `status set to ${value}` : field === "reviewed" ? "topics marked reviewed"
    : `${FIELD_NAMES[field]} “${value}” ${b.remove ? "taken off" : "added"}`;
  const history = await commit(env, stmts, "bulk", changed, { summary: `${what}: ${changed.join(", ")}` }, { murals: undoM });
  return { history, murals: changed, changed: changed.length };
}
const FIELD_NAMES = { mode: "mode", distinction: "distinction", address: "mode of address", signifiers: "signifier", tags: "tag" };

// Hide or show photos wherever they are placed (for duplicates).
async function hidePhotos(env, b) {
  const keys = [...new Set(b.keys || [])];
  if (!keys.length || keys.length > 90) throw new Bad("send 1 to 90 photos at a time");
  const hidden = b.hidden ? 1 : 0;
  const rows = (await env.DB.prepare(`SELECT p.key, p.hidden, p.caption, pl.mural_id AS m FROM photos p
    LEFT JOIN placements pl ON pl.photo_key = p.key WHERE p.key IN (${qs(keys.length)})`).bind(...keys).all()).results;
  const todo = rows.filter(r => r.hidden !== hidden);
  if (!todo.length) return { changed: 0, murals: [] };
  const ids = [...new Set(todo.map(r => r.m).filter(Boolean))];
  const history = await commit(env, todo.map(r => env.DB.prepare("UPDATE photos SET hidden = ? WHERE key = ?").bind(hidden, r.key)),
    "edit", ids, { summary: `${hidden ? "Hid" : "Showed"} ${todo.length} photo${todo.length > 1 ? "s" : ""}${ids.length ? " in " + ids.join(", ") : ""}` },
    { photos: todo.map(r => ({ key: r.key, hidden: r.hidden, caption: r.caption })) });
  return { history, murals: ids, changed: todo.length };
}

// Dates for photos the camera didn't date.
const DATE_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?)?)?$/;
async function undated(env) {
  const rows = (await env.DB.prepare(`SELECT p.key, p.file, p.src, p.kind, p.hidden, d.date AS given, d.how, pl.mural_id AS m, mu.name AS name, mu.removed_at AS removed
    FROM photos p LEFT JOIN photo_dates d ON d.key = p.key LEFT JOIN placements pl ON pl.photo_key = p.key
    LEFT JOIN murals mu ON mu.id = pl.mural_id WHERE p.captured IS NULL ORDER BY pl.mural_id, p.file`).all()).results;
  // neighbours: the same picture's original (IMG_3819-crop.png -> IMG_3819.JPG), and the dates in the same folder
  const stem = (f) => String(f).replace(/\.[^.]*$/, "").replace(/\.[^.]*$/, "").replace(/(?:[-_ ]?crop|[-_ ]?edit(?:ed)?|\s*\(\d+\))$/i, "");
  const folderOf = (src) => String(src || "").split(/[\\/]/).slice(0, -1).join("\\");
  const stems = [...new Set(rows.map(r => stem(r.file)).filter(x => x.length >= 4))];
  const originals = {};
  for (const part of chunks(stems, 90)) {
    const found = (await env.DB.prepare(`SELECT file, captured FROM photos WHERE captured IS NOT NULL AND
      (CASE WHEN instr(file, '.') > 0 THEN substr(file, 1, instr(file, '.') - 1) ELSE file END) IN (${qs(part.length)})`).bind(...part).all()).results;
    for (const f of found) (originals[stem(f.file)] ||= f);
  }
  const folders = [...new Set(rows.map(r => folderOf(r.src)).filter(Boolean))], ranges = {};
  for (const part of chunks(folders, 30)) {
    const res = await env.DB.batch(part.map(f => env.DB.prepare(`SELECT MIN(captured) AS a, MAX(captured) AS b, COUNT(*) AS n FROM photos
      WHERE captured IS NOT NULL AND substr(src, 1, ?) = ? AND instr(substr(src, ?), '\\') = 0`).bind(f.length + 1, f + "\\", f.length + 2)));
    part.forEach((f, i) => { const r = res[i].results[0]; if (r && r.n) ranges[f] = r; });
  }
  return { photos: rows.map(r => { const o = originals[stem(r.file)], g = ranges[folderOf(r.src)];
    return { key: r.key, file: r.file, folder: folderOf(r.src).replace(/\\/g, "/"),
      kind: r.kind, hidden: !!r.hidden, given: r.given, how: r.how, mural: r.m, name: r.name, removed: !!r.removed,
      original: o ? { file: o.file, captured: o.captured } : null, inFolder: g ? { from: g.a, to: g.b, n: g.n } : null }; }) };
}
// A few photos by key, for the duplicate finder.
async function photoInfo(env, keys) {
  if (!keys.length || keys.length > 90) throw new Bad("ask for 1 to 90 photos at a time");
  const rows = (await env.DB.prepare(`SELECT p.key, p.file, p.captured, p.kind, p.hidden, p.width, p.height, pl.mural_id AS m, mu.name AS name, mu.removed_at AS removed
    FROM photos p LEFT JOIN placements pl ON pl.photo_key = p.key LEFT JOIN murals mu ON mu.id = pl.mural_id WHERE p.key IN (${qs(keys.length)})`).bind(...keys).all()).results;
  return { photos: rows.map(r => ({ key: r.key, file: r.file, captured: r.captured, kind: r.kind, hidden: !!r.hidden,
    size: r.width ? `${r.width}×${r.height}` : null, mural: r.m, name: r.name, removed: !!r.removed })) };
}
async function setDates(env, b) {
  const items = b.items || [];
  if (!items.length || items.length > 80) throw new Bad("send 1 to 80 photos at a time");
  for (const it of items) {
    const m = String(it.date || "").trim().match(DATE_RE);
    if (!m || +m[1] < 1900 || +m[1] > 2100 || (m[2] && (+m[2] < 1 || +m[2] > 12)) || (m[3] && (+m[3] < 1 || +m[3] > 31)))
      throw new Bad(`“${it.date}” isn't a date: write 2015, 2015-06, 2015-06-03 or 2015-06-03 14:20`);
    it.date = m[4] ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6] || "00"}` : m[0];
  }
  const keys = items.map(i => i.key);
  const rows = (await env.DB.prepare(`SELECT p.key, p.captured, d.date, d.how, d.at, pl.mural_id AS m FROM photos p
    LEFT JOIN photo_dates d ON d.key = p.key LEFT JOIN placements pl ON pl.photo_key = p.key WHERE p.key IN (${qs(keys.length)})`).bind(...keys).all()).results;
  const by = Object.fromEntries(rows.map(r => [r.key, r]));
  const stmts = [], u = { captured: [], dates: [] }, ids = new Set(); let n = 0, timed = 0;
  for (const it of items) {
    const r = by[it.key]; if (!r || r.captured) continue;       // only photos the camera didn't date
    if (r.date === it.date) continue;
    const how = String(it.how || "typed by admin").slice(0, 80), at = now();
    stmts.push(env.DB.prepare("INSERT OR REPLACE INTO photo_dates (key, date, how, at) VALUES (?, ?, ?, ?)").bind(r.key, it.date, how, at));
    u.dates.push({ key: r.key, date: r.date ?? null, how: r.how ?? null, at: r.at ?? null });
    if (it.date.length === 19) { stmts.push(env.DB.prepare("UPDATE photos SET captured = ? WHERE key = ?").bind(it.date, r.key));
      u.captured.push({ key: r.key, captured: null }); timed++; }
    if (r.m) ids.add(r.m); n++;
  }
  if (!n) return { changed: 0, murals: [] };
  const list = [...ids].sort();
  const history = await commit(env, stmts, "dates", list,
    { summary: `Dated ${n} photo${n > 1 ? "s" : ""}${timed ? ` (${timed} with a full time, now on the timeline)` : ""}${list.length ? " in " + list.join(", ") : ""}` }, u);
  return { history, murals: list, changed: n, timed };
}

// Where photos are going: body.target is "new" (with body.name) or a mural number ("4", "M4", "M0004").
// A new mural's INSERT goes into stmts; u records how to undo it.
async function resolveTarget(env, body, notId, stmts, u, t) {
  if (body.target === "new") {
    const name = String(body.name || "").trim();
    if (!name) throw new Bad("the new mural needs a name");
    const max = await env.DB.prepare("SELECT MAX(id) AS id FROM murals").first();
    const tgt = { id: newIdFrom(max.id || "M0000"), name };
    stmts.push(env.DB.prepare("INSERT INTO murals (id, name, region, status, topics, topics_reviewed, edited_at) VALUES (?, ?, ?, 'unknown', ?, 0, ?)")
      .bind(tgt.id, name, region(null, null), JSON.stringify(Object.fromEntries(TOPIC_KEYS.map(k => [k, []]))), t));
    u.murals.push({ id: tgt.id, row: null });
    return tgt;
  }
  let tid = String(body.target || "").trim().toUpperCase();
  if (/^M?\d{1,4}$/.test(tid)) tid = "M" + tid.replace(/^M/, "").padStart(4, "0");
  if (!tid) throw new Bad("type a mural number");
  if (tid === notId) throw new Bad("that is this mural");
  const tgt = (await murals(env.DB, [tid]))[tid];
  if (!tgt) throw new Bad(`no mural ${tid}`);
  if (tgt.removed_at) throw new Bad(`${tid} is removed; restore it first`);
  u.murals.push({ id: tgt.id, row: tgt });
  return tgt;
}

// Move any photos (from the timeline): each leaves whatever mural it was in, or none, and goes to the target.
async function place(env, body) {
  const keys = [...new Set((body.keys || []).map(String))];
  if (!keys.length) throw new Bad("no photos selected");
  if (keys.length > 300) throw new Bad("select at most 300 photos at a time");
  const found = new Set(), cur = [];
  for (const part of chunks(keys, 90)) {
    (await env.DB.prepare(`SELECT key FROM photos WHERE key IN (${qs(part.length)})`).bind(...part).all()).results.forEach(r => found.add(r.key));
    cur.push(...(await env.DB.prepare(`SELECT * FROM placements WHERE photo_key IN (${qs(part.length)})`).bind(...part).all()).results);
  }
  if (found.size !== keys.length) throw new Bad(`${keys.length - found.size} of those photos aren't in the database`);
  const t = now(), stmts = [], u = { del: [], murals: [], add: [], photos: [] };
  const tgt = await resolveTarget(env, body, null, stmts, u, t);
  const sources = [...new Set(cur.map(r => r.mural_id))].filter(m => m !== tgt.id).sort();
  if (sources.length > 19) throw new Bad(`those photos come from ${sources.length} murals; move photos from at most 19 at a time`);
  const srcRows = await murals(env.DB, sources);
  for (const s of sources) u.murals.push({ id: s, row: srcRows[s] });
  const already = new Set(cur.filter(r => r.mural_id === tgt.id).map(r => r.photo_key));
  for (const s of sources) {
    const mine = cur.filter(r => r.mural_id === s);
    for (const part of chunks(mine.map(r => r.photo_key), 90))
      stmts.push(env.DB.prepare(`DELETE FROM placements WHERE mural_id = ? AND photo_key IN (${qs(part.length)})`).bind(s, ...part));
    for (const r of mine) u.add.push([r.photo_key, s, r.added_at ?? null, r.how ?? null]);
    if (srcRows[s]?.cover_key && mine.some(r => r.photo_key === srcRows[s].cover_key))
      stmts.push(env.DB.prepare("UPDATE murals SET cover_key = NULL WHERE id = ?").bind(s));
  }
  const adds = keys.filter(k => !already.has(k));
  for (const part of chunks(adds, 25))
    stmts.push(env.DB.prepare("INSERT INTO placements (photo_key, mural_id, added_at, how) VALUES " + part.map(() => "(?, ?, ?, ?)").join(", "))
      .bind(...part.flatMap(k => [k, tgt.id, t.slice(0, 10), "moved on the timeline"])));
  adds.forEach(k => u.del.push([k, tgt.id]));
  const touched = [tgt.id, ...sources];
  for (const part of chunks(touched, 90))
    stmts.push(env.DB.prepare(`UPDATE murals SET edited_at = ? WHERE id IN (${qs(part.length)})`).bind(t, ...part));
  const unsorted = keys.length - new Set(cur.map(r => r.photo_key)).size;
  const summary = `Moved ${plural(keys.length, "photo")} to ${body.target === "new" ? "new mural " : ""}${tgt.id}` +
    (sources.length ? ` from ${sources.join(", ")}` : "") + (unsorted ? ` (${unsorted} from unsorted)` : "");
  const history = await commit(env, stmts, "move", touched, { summary }, u);
  return { history, murals: touched, mural: tgt.id, name: tgt.name, new: body.target === "new", moved: adds.length, skipped: already.size };
}
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

// Photos in capture order, for the timeline. dir: after (from at/key on), before (up to at/key), around.
async function timeline(db, q) {
  const n = Math.min(Math.max(parseInt(q.get("n") || "240", 10) || 240, 1), 400);
  const at = q.get("at") || "0000", key = q.get("key") || "", dir = q.get("dir") || "after";
  const cols = `SELECT p.key, p.file, p.captured, p.lat, p.lon, p.kind, p.hidden, p.make, p.model,
    pl.mural_id AS mural, m.name AS name, m.removed_at AS removed
    FROM photos p LEFT JOIN placements pl ON pl.photo_key = p.key LEFT JOIN murals m ON m.id = pl.mural_id
    WHERE p.captured IS NOT NULL AND `;
  const after = (lim, excl) => db.prepare(cols + `(p.captured > ? OR (p.captured = ? AND p.key ${excl ? ">" : ">="} ?)) ORDER BY p.captured, p.key LIMIT ?`)
    .bind(at, at, key, lim).all();
  const before = (lim) => db.prepare(cols + "(p.captured < ? OR (p.captured = ? AND p.key < ?)) ORDER BY p.captured DESC, p.key DESC LIMIT ?")
    .bind(at, at, key, lim).all();
  let rows;
  if (dir === "before") rows = (await before(n)).results.reverse();
  else if (dir === "around") rows = [...(await before(Math.floor(n / 3))).results.reverse(), ...(await after(n - Math.floor(n / 3))).results];
  else rows = (await after(n, q.get("excl") === "1")).results;
  const out = { photos: rows.map(r => ({ k: r.key, f: r.file, c: r.captured, lat: r.lat, lon: r.lon, kind: r.kind, hidden: !!r.hidden,
    cam: [r.make, r.model].filter(Boolean).join(" "), m: r.mural, name: r.name, removed: !!r.removed })) };
  if (q.get("count") === "1") out.undated = (await db.prepare("SELECT COUNT(*) AS n FROM photos WHERE captured IS NULL").first()).n;
  return out;
}
// The next (or, with dir=before, the previous) photo from (at, key) in capture order that is in no
// mural on the site: unplaced, or placed only in removed murals.
async function nextUnsorted(db, q) {
  const at = q.get("at") || "0000", key = q.get("key") || "", back = q.get("dir") === "before";
  const r = await db.prepare(`SELECT p.captured, p.key FROM photos p WHERE p.captured IS NOT NULL AND ` +
    (back ? "(p.captured < ? OR (p.captured = ? AND p.key < ?))" : "(p.captured > ? OR (p.captured = ? AND p.key > ?))") +
    ` AND NOT EXISTS (SELECT 1 FROM placements pl JOIN murals m ON m.id = pl.mural_id WHERE pl.photo_key = p.key AND m.removed_at IS NULL)
    ORDER BY p.captured ${back ? "DESC" : ""}, p.key ${back ? "DESC" : ""} LIMIT 1`).bind(at, at, key).first();
  return { at: r ? r.captured : null, key: r ? r.key : null };
}

// Move photos from one mural to another (new or existing). With all=true this is a merge:
// every photo moves and the first mural is removed.
async function move(env, id, body, merge) {
  const src = await getMural(env, id);
  if (src.removed_at) throw new Bad(`${id} is removed`);
  const photos = (await placedPhotos(env.DB, [id], false))[id];
  const keys = merge ? photos.map(p => p.key) : (body.keys || []).filter(k => photos.some(p => p.key === k));
  if (!merge && !keys.length) throw new Bad("no photos marked");
  const t = new Date().toISOString(), stmts = [], u = { del: [], murals: [{ id, row: src }], add: [], photos: [] };
  const isNew = body.target === "new";
  if (isNew && merge) throw new Bad("merge into an existing mural");
  if (isNew && keys.length === photos.length) throw new Bad("that is every photo in this mural: rename it instead of splitting");
  const tgt = await resolveTarget(env, body, id, stmts, u, t);
  const already = new Set();
  if (!isNew) for (const part of chunks(keys, 90))
    (await env.DB.prepare(`SELECT photo_key FROM placements WHERE mural_id = ? AND photo_key IN (${qs(part.length)})`)
      .bind(tgt.id, ...part).all()).results.forEach(r => already.add(r.photo_key));
  const how = merge ? `merged from ${id}` : `split from ${id}`;
  for (const k of keys) {
    const p = photos.find(x => x.key === k);
    stmts.push(env.DB.prepare("DELETE FROM placements WHERE photo_key = ? AND mural_id = ?").bind(k, id));
    u.add.push([k, id, p.added_at ?? null, p.how ?? null]);
    if (!already.has(k)) {
      stmts.push(env.DB.prepare("INSERT INTO placements (photo_key, mural_id, added_at, how) VALUES (?, ?, ?, ?)").bind(k, tgt.id, t.slice(0, 10), how));
      u.del.push([k, tgt.id]);
    }
  }
  // covers: the source keeps its cover only if it stayed; a new mural takes the newest moved photo
  const left = photos.filter(p => !keys.includes(p.key));
  if (src.cover_key && keys.includes(src.cover_key)) stmts.push(env.DB.prepare("UPDATE murals SET cover_key = NULL WHERE id = ?").bind(id));
  if (merge) stmts.push(env.DB.prepare("UPDATE murals SET removed_at = ? WHERE id = ?").bind(t, id));
  stmts.push(env.DB.prepare("UPDATE murals SET edited_at = ? WHERE id IN (?, ?)").bind(t, id, tgt.id));
  const summary = merge ? `Merged ${id} “${src.name}” into ${tgt.id} (${keys.length} photos)`
    : `Split ${keys.length} photo${keys.length > 1 ? "s" : ""} off ${id} into ${isNew ? "new mural " : ""}${tgt.id}`;
  const history = await commit(env, stmts, merge ? "merge" : "split", [id, tgt.id], { summary }, u);
  return { history, murals: [id, tgt.id], mural: tgt.id, name: tgt.name, new: isNew, moved: keys.length,
    skipped: already.size, left: left.length };
}

async function removeOrRestore(env, id, remove) {
  const row = await getMural(env, id);
  if (remove === !!row.removed_at) throw new Bad(`${id} is ${remove ? "already removed" : "not removed"}`);
  const history = await commit(env, [env.DB.prepare("UPDATE murals SET removed_at = ? WHERE id = ?").bind(remove ? now() : null, id)],
    remove ? "remove" : "restore", [id], { summary: `${remove ? "Removed" : "Restored"} ${id} “${row.name}”` }, { murals: [{ id, row }] });
  return { history, murals: [id] };
}

/* ---------- routes ---------- */
export async function onRequest({ request, env, params }) {
  const path = "/" + [].concat(params.path || []).join("/");
  const method = request.method;
  // SESSION_SECRET is optional: without it, logins are signed with the admin password itself
  // (changing the password then simply logs everyone out).
  if (!env.SESSION_SECRET && env.ADMIN_PASSWORD) env = { ...env, SESSION_SECRET: "session-key:" + env.ADMIN_PASSWORD };
  try {
    if (!env.ADMIN_PASSWORD) return json({ error: "Admin editing is not configured on this site." }, 404);
    if (path === "/session") return json({ admin: await validToken(env, request) });
    if (path === "/login" && method === "POST") {
      const { password = "" } = await request.json().catch(() => ({}));
      await new Promise(r => setTimeout(r, 400));
      if (await safeEqual(String(password), env.ADMIN_PASSWORD, env.SESSION_SECRET)) return json({ token: await makeToken(env) });
      return json({ error: "Wrong password" }, 401);
    }
    if (path === "/logout") return json({ ok: true });           // tokens simply expire after a year
    if (!env.DB) return json({ error: "the database is not connected" }, 500);
    await ensureSchema(env.DB);
    if (path === "/db/status") {                 // is the database there? (counts only, no data)
      const t = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'").all();
      const tables = {};
      for (const { name } of t.results) tables[name] = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).first()).n;
      let storage = false;
      if (env.BUCKET) { const l = await env.BUCKET.list({ prefix: "p/", limit: 1000 }); storage = { connected: true, first_page: l.objects.length, more: l.truncated }; }
      return json({ database: true, tables, storage });
    }

    // ---- everything below is admin only
    if (!(await validToken(env, request))) return json({ error: "Log in first" }, 401);
    const body = method === "POST" || method === "PUT" ? await request.json().catch(() => ({})) : {};

    // one-time import: the admin page sends import.json's rows in batches. INSERT OR IGNORE,
    // so sending a batch twice changes nothing.
    if (path === "/import" && method === "POST") {
      const { table, rows } = body;
      const cols = IMPORT_COLUMNS[table];
      if (!cols) throw new Bad(`unknown table ${table}`);
      if (!Array.isArray(rows) || rows.length > 600) throw new Bad("send at most 600 rows at a time");
      const per = Math.floor(100 / cols.length);           // D1 allows 100 bound values per statement
      const stmts = chunks(rows, per).map(part => env.DB.prepare(`INSERT OR IGNORE INTO ${table} (${cols.join(",")}) VALUES ` +
        part.map(() => "(" + qs(cols.length) + ")").join(",")).bind(...part.flatMap(r => cols.map(c => r[c] ?? null))));
      const res = stmts.length ? await env.DB.batch(stmts) : [];
      return json({ table, sent: rows.length, written: res.reduce((n, r) => n + (r.meta?.changes || 0), 0) });
    }
    // which web copies are in the photo storage, one page of 1,000 at a time
    if (path === "/storage/list" && method === "GET") {
      if (!env.BUCKET) throw new Error("the photo storage is not connected");
      const cursor = new URL(request.url).searchParams.get("cursor") || undefined;
      const l = await env.BUCKET.list({ prefix: "p/", limit: 1000, cursor });
      return json({ keys: l.objects.map(o => o.key), cursor: l.truncated ? l.cursor : null });
    }
    // rewrite the public files: GET lists every mural number; POST {ids} publishes up to 20 of them
    if (path === "/publish") {
      if (method === "GET") return json({ ids: (await env.DB.prepare("SELECT id FROM murals ORDER BY id").all()).results.map(r => r.id) });
      if (!Array.isArray(body.ids) || body.ids.length > 20) throw new Bad("send at most 20 mural numbers at a time");
      await publish(env, body.ids);
      return json({ published: body.ids.length });
    }
    if (path === "/history" && method === "GET") {
      const before = parseInt(new URL(request.url).searchParams.get("before") || "0", 10) || 1e12;
      const rows = (await env.DB.prepare("SELECT id, at, action, detail, undo IS NOT NULL AS can FROM history WHERE id < ? ORDER BY id DESC LIMIT 50").bind(before).all()).results;
      const undone = new Set((await env.DB.prepare("SELECT detail FROM history WHERE action = 'undo'").all()).results.map(r => JSON.parse(r.detail).undid));
      return json({ changes: rows.map(r => ({ ...describe(r), undoable: !!r.can && !undone.has(r.id), undone: undone.has(r.id) })) });
    }
    if (path === "/timeline" && method === "GET") return json(await timeline(env.DB, new URL(request.url).searchParams));
    if (path === "/timeline/unsorted" && method === "GET") return json(await nextUnsorted(env.DB, new URL(request.url).searchParams));
    if (path === "/place" && method === "POST") return json(await place(env, body));
    // when each mural on the site was photographed, in 10-minute steps ("2016-08-05 16:1"), for "possibly the same"
    if (path === "/sessions" && method === "GET") {
      const rows = (await env.DB.prepare(`SELECT pl.mural_id AS m, substr(p.captured, 1, 15) AS b FROM placements pl
        JOIN photos p ON p.key = pl.photo_key JOIN murals mu ON mu.id = pl.mural_id
        WHERE p.captured IS NOT NULL AND mu.removed_at IS NULL GROUP BY pl.mural_id, b`).all()).results;
      const sessions = {};
      for (const r of rows) (sessions[r.m] ||= []).push(r.b);
      const notSame = (await env.DB.prepare("SELECT a, b FROM not_same").all()).results.map(r => [r.a, r.b]);
      return json({ sessions, notSame });
    }
    if (path === "/notsame" && method === "POST") {
      const [a, b] = [String(body.a || "").toUpperCase(), String(body.b || "").toUpperCase()].sort();
      if (!ID.test(a) || !ID.test(b) || a === b) throw new Bad("two different mural numbers, please");
      await env.DB.prepare(body.undo ? "DELETE FROM not_same WHERE a = ? AND b = ?" : "INSERT OR IGNORE INTO not_same (a, b, at) VALUES (?, ?, ?)")
        .bind(...(body.undo ? [a, b] : [a, b, now()])).run();
      return json({ ok: true });
    }
    const loc = path.match(/^\/locate\/(M\d{4})$/i);
    if (loc && method === "GET") return json(await locate(env, loc[1].toUpperCase()));
    if (path === "/bulk" && method === "POST") return json(await bulk(env, body));
    if (path === "/photos/hide" && method === "POST") return json(await hidePhotos(env, body));
    if (path === "/undated" && method === "GET") return json(await undated(env));
    if (path === "/photos" && method === "GET") return json(await photoInfo(env, (new URL(request.url).searchParams.get("keys") || "").split(",").filter(k => /^[0-9a-f]{20}$/.test(k))));
    if (path === "/dates" && method === "POST") return json(await setDates(env, body));
    // fingerprints for the duplicate finder: the web copy itself (same site, so the browser may read its pixels),
    // the stored fingerprints, and new ones
    const th = path.match(/^\/thumb\/([0-9a-f]{20})$/);
    if (th && method === "GET") {
      const o = env.BUCKET && await env.BUCKET.get(`p/${th[1]}-t.webp`);
      if (!o) return json({ error: "no web copy" }, 404);
      return new Response(o.body, { headers: { "content-type": "image/webp", "cache-control": "private, max-age=86400" } });
    }
    if (path === "/hashes" && method === "GET") {
      const rows = (await env.DB.prepare(`SELECT p.key, h.dhash, pl.mural_id AS m FROM photos p LEFT JOIN photo_hash h ON h.key = p.key
        LEFT JOIN placements pl ON pl.photo_key = p.key`).all()).results;
      return json({ photos: rows.map(r => [r.key, r.dhash, r.m]) });
    }
    if (path === "/hashes" && method === "POST") {
      const items = (body.items || []).filter(([k, h]) => /^[0-9a-f]{20}$/.test(k) && /^[0-9a-f]{16}$/.test(h));
      if (items.length > 450) throw new Bad("send at most 450 fingerprints at a time");
      const stmts = chunks(items, 45).map(part => env.DB.prepare(`INSERT OR REPLACE INTO photo_hash (key, dhash) VALUES ` +
        part.map(() => "(?, ?)").join(",")).bind(...part.flat()));
      if (stmts.length) await env.DB.batch(stmts);
      return json({ written: items.length });
    }
    const u = path.match(/^\/undo\/(\d+)$/);
    if (u && method === "POST") return json(await undo(env, +u[1]));

    const act = path.match(/^\/mural\/(M\d{4})(?:\/(split|merge|remove|restore))?$/i);
    if (act) {
      const id = act[1].toUpperCase(), verb = (act[2] || "").toLowerCase();
      if (!verb && method === "GET") {
        const row = await getMural(env, id);
        const photos = (await placedPhotos(env.DB, [id], false))[id].map(p => ({ key: p.key, file: p.file, captured: p.captured,
          year: yearOf(p), kind: p.kind, caption: p.caption || "", hidden: !!p.hidden, lat: p.lat, lon: p.lon, camera: [p.make, p.model].filter(Boolean).join(" ") }));
        return json({ record: { ...row, topics: parseTopics(row.topics), topics_reviewed: !!row.topics_reviewed }, photos });
      }
      if (!verb && method === "PUT") return json(await edit(env, id, body));
      if (method === "POST" && verb === "split") return json(await move(env, id, body, false));
      if (method === "POST" && verb === "merge") return json(await move(env, id, body, true));
      if (method === "POST" && (verb === "remove" || verb === "restore")) return json(await removeOrRestore(env, id, verb === "remove"));
    }
    return json({ error: "unknown endpoint" }, 404);
  } catch (e) {
    return json({ error: String(e.message || e) }, e instanceof Bad || e instanceof SyntaxError ? 400 : 500);
  }
}

// Public data files (/data/...): served from the photo storage, with the copies in site/data as a fallback
// until the first publish. "no-cache" means browsers check each time, so edits show within seconds.
export async function serveData(request, env) {
  const key = new URL(request.url).pathname.slice(1);           // data/...
  if (env.BUCKET && /^data\/(index\.json|[mif]\/[A-Za-z0-9_-]+\.json)$/.test(key)) {
    const o = await env.BUCKET.get(key, { onlyIf: request.headers });
    if (o) {
      const headers = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-cache", etag: o.httpEtag });
      return "body" in o && o.body ? new Response(o.body, { headers }) : new Response(null, { status: 304, headers });
    }
  }
  return env.ASSETS.fetch(request);
}
