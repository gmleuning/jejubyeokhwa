// Cloudflare Pages Function: admin editing on the LIVE site.
// Every save becomes one commit to the GitHub repository:
//   site/data/murals.json        – the public entry, updated so the edit shows after the redeploy
//   site/data/edits/M###.json    – the edit itself, queued; build_site.py applies it to the
//                                  mural.json on your drive and deletes it on the next build.
// Environment variables (Pages project → Settings → Variables, mark the first three as secrets):
//   ADMIN_PASSWORD   the admin password
//   SESSION_SECRET   any long random string (signs login tokens)
//   GITHUB_TOKEN     fine-grained token with Contents: read & write on the repository only
//   (SESSION_SECRET is optional; it falls back to ADMIN_PASSWORD)
//   GITHUB_REPO      "owner/name"        GITHUB_BRANCH  (optional, default "main")
//   DATA_PATH        (optional, default "site/data")
// Private notes are never sent to GitHub: they stay editable only on the local copy.

import SCHEMA from "../../db/schema.sql";

const enc = new TextEncoder();

/* ---------- database: apply db/schema.sql once per Worker instance ---------- */
let schemaReady = null;
function ensureSchema(db) {
  if (!schemaReady) {
    const statements = SCHEMA.split("\n").filter(l => !l.trim().startsWith("--")).join("\n")
      .split(";").map(s => s.trim()).filter(Boolean);
    schemaReady = db.batch(statements.map(s => db.prepare(s))).catch(e => { schemaReady = null; throw e; });
  }
  return schemaReady;
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(msg)))].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function safeEqual(a, b, secret) {            // compare via HMAC so timing doesn't leak
  return (await hmac(secret, "cmp:" + a)) === (await hmac(secret, "cmp:" + b));
}
async function makeToken(env) {
  const exp = Date.now() + 12 * 3600 * 1000;
  return `${exp}.${await hmac(env.SESSION_SECRET, "session:" + exp)}`;
}
async function validToken(env, req) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer\s+/, "");
  const [exp, sig] = t.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return sig === await hmac(env.SESSION_SECRET, "session:" + exp);
}

/* ---------- GitHub (one commit per save, via the git data API) ---------- */
// Rough region from coordinates: the same rules as region() in tools/muralmap_lib.py.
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

function gh(env) {
  const base = `https://api.github.com/repos/${env.GITHUB_REPO}`;
  if (!String(env.GITHUB_TOKEN || "").trim())
    throw new Error("GITHUB_TOKEN is not set on the Worker (Settings → Variables and Secrets)");
  const call = async (method, path, body) => {
    const r = await fetch(base + path, { method, body: body && JSON.stringify(body), headers: {
      authorization: `Bearer ${String(env.GITHUB_TOKEN || "").trim().replace(/^["']|["']$/g, "")}`, accept: "application/vnd.github+json",
      "user-agent": "muralmap-admin", "content-type": "application/json" } });
    if (r.status === 404 && method === "GET") return null;
    if (!r.ok) throw new Error(`GitHub ${method} ${path}: ${r.status} ${await r.text()}`);
    return r.json();
  };
  const b64 = (s) => { const bytes = enc.encode(s); let bin = ""; bytes.forEach(x => bin += String.fromCharCode(x)); return btoa(bin); };
  const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), c => c.charCodeAt(0)));
  return {
    async read(path) {
      const branch = env.GITHUB_BRANCH || "main";
      const f = await call("GET", `/contents/${encodeURI(path)}?ref=${branch}`);
      if (!f) return null;
      if (f.content) return unb64(f.content);
      const blob = await call("GET", `/git/blobs/${f.sha}`);       // files over 1 MB
      return unb64(blob.content);
    },
    async commit(files, message) {                                 // files: {path: text}
      const branch = env.GITHUB_BRANCH || "main";
      const ref = await call("GET", `/git/ref/heads/${branch}`);
      const head = await call("GET", `/git/commits/${ref.object.sha}`);
      const tree = [];
      for (const [path, text] of Object.entries(files)) {
        if (text === null) { if (await call("GET", `/contents/${path}?ref=${branch}`)) tree.push({ path, mode: "100644", type: "blob", sha: null }); continue; }   // delete
        const blob = await call("POST", "/git/blobs", { content: b64(text), encoding: "base64" });
        tree.push({ path, mode: "100644", type: "blob", sha: blob.sha });
      }
      const t = await call("POST", "/git/trees", { base_tree: head.tree.sha, tree });
      const c = await call("POST", "/git/commits", { message, tree: t.sha, parents: [ref.object.sha] });
      await call("PATCH", `/git/refs/heads/${branch}`, { sha: c.sha });
      return c.sha;
    },
  };
}

/* ---------- applying an edit to a public entry (mirror of muralmap_lib.apply_edit) ---------- */
const STATUSES = ["unknown", "extant", "altered", "faded", "destroyed"];
const TOPIC_KEYS = ["mode", "distinction", "address", "signifiers", "tags"];
function applyToEntry(m, body) {
  const changed = [];
  for (const k of ["name", "name_ko", "artist", "status", "description"]) {
    if (!(k in body)) continue;
    let v = typeof body[k] === "string" ? body[k].trim() : body[k];
    if (k === "status" && !STATUSES.includes(v)) throw new Error("bad status");
    if (k === "name" && !v) throw new Error("name cannot be empty");
    if (v === "" && (k === "name_ko" || k === "artist")) v = null;
    if ((m[k] ?? null) !== (v ?? null)) { m[k] = v; changed.push(k); }
  }
  if (body.topics) {
    const t = {};
    for (const k of TOPIC_KEYS) t[k] = [...new Set((body.topics[k] || []).map(s => String(s).trim()).filter(Boolean))];
    if (JSON.stringify(t) !== JSON.stringify(m.topics) || !m.topics_reviewed) { m.topics = t; m.topics_reviewed = true; changed.push("topics"); }
  }
  if (body.location) {
    let { lat, lon } = body.location;
    if ((lat === "" || lat == null) && (lon === "" || lon == null)) { lat = lon = null; }
    else { lat = Math.round(parseFloat(lat) * 1e6) / 1e6; lon = Math.round(parseFloat(lon) * 1e6) / 1e6;
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Error("location out of range"); }
    if (m.lat !== lat || m.lon !== lon) { m.lat = lat; m.lon = lon; m.region = region(lat, lon); changed.push("location"); }
  }
  if (body.photos) {
    for (const [f, p] of Object.entries(body.photos)) {
      const ph = m.photos.find(x => x.f === f);
      if (!ph) continue;
      if (p.hide) { m.photos = m.photos.filter(x => x !== ph); changed.includes("photos") || changed.push("photos"); continue; }
      if ("caption" in p && (ph.caption || "") !== String(p.caption).trim()) { ph.caption = String(p.caption).trim(); changed.includes("photos") || changed.push("photos"); }
    }
  }
  if (changed.length) m.edited_at = new Date().toISOString();
  return changed;
}

const IMPORT_COLUMNS = {
  murals: ["id", "name", "name_ko", "lat", "lon", "region", "status", "artist", "description", "notes", "topics",
    "topics_reviewed", "cover_key", "removed_at", "edited_at"],
  photos: ["key", "file", "src", "bytes", "captured", "utc_offset", "lat", "lon", "make", "model", "width", "height",
    "kind", "caption", "credit", "hidden", "added_at"],
  placements: ["photo_key", "mural_id", "added_at", "how"],
};

/* ---------- routes ---------- */
export async function onRequest({ request, env, params }) {
  const path = "/" + [].concat(params.path || []).join("/");
  const method = request.method;
  const dataPath = env.DATA_PATH || "site/data";
  // SESSION_SECRET is optional: without it, logins are signed with the admin password itself
  // (changing the password then simply logs everyone out).
  if (!env.SESSION_SECRET && env.ADMIN_PASSWORD) env = { ...env, SESSION_SECRET: "session-key:" + env.ADMIN_PASSWORD };
  try {
    if (!env.ADMIN_PASSWORD)
      return json({ error: "Admin editing is not configured on this site." }, 404);
    if (path === "/db/status") {                 // is the database there? (no data shown)
      if (!env.DB) return json({ database: false });
      await ensureSchema(env.DB);
      const t = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'").all();
      const tables = {};
      for (const { name } of t.results) tables[name] = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).first()).n;
      // Is the photo storage connected? Counts the first 1,000 web copies under p/ (no names shown).
      let storage = false;
      if (env.BUCKET) { const l = await env.BUCKET.list({ prefix: "p/", limit: 1000 }); storage = { connected: true, first_page: l.objects.length, more: l.truncated }; }
      return json({ database: true, tables, storage });
    }
    // ---- one-time import into the database (admin only). The admin page sends the rows of
    // import.json (built by tools/build_import.py) in small batches. INSERT OR IGNORE, so sending
    // a batch twice changes nothing.
    if (path === "/import" && method === "POST") {
      if (!(await validToken(env, request))) return json({ error: "Log in first" }, 401);
      if (!env.DB) return json({ error: "the database is not connected" }, 500);
      await ensureSchema(env.DB);
      const { table, rows } = await request.json();
      const cols = IMPORT_COLUMNS[table];
      if (!cols) return json({ error: `unknown table ${table}` }, 400);
      if (!Array.isArray(rows) || rows.length > 600) return json({ error: "send at most 600 rows at a time" }, 400);
      const per = Math.floor(100 / cols.length);           // D1 allows 100 bound values per statement
      const stmts = [];
      for (let i = 0; i < rows.length; i += per) {
        const part = rows.slice(i, i + per);
        const sql = `INSERT OR IGNORE INTO ${table} (${cols.join(",")}) VALUES ` +
          part.map(() => "(" + cols.map(() => "?").join(",") + ")").join(",");
        stmts.push(env.DB.prepare(sql).bind(...part.flatMap(r => cols.map(c => r[c] ?? null))));
      }
      const res = stmts.length ? await env.DB.batch(stmts) : [];
      return json({ table, sent: rows.length, written: res.reduce((n, r) => n + (r.meta?.changes || 0), 0) });
    }
    // ---- which web copies are in the photo storage (admin only), one page of 1,000 at a time
    if (path === "/storage/list" && method === "GET") {
      if (!(await validToken(env, request))) return json({ error: "Log in first" }, 401);
      if (!env.BUCKET) return json({ error: "the photo storage is not connected" }, 500);
      const cursor = new URL(request.url).searchParams.get("cursor") || undefined;
      const l = await env.BUCKET.list({ prefix: "p/", limit: 1000, cursor });
      return json({ keys: l.objects.map(o => o.key), cursor: l.truncated ? l.cursor : null });
    }
    if (path === "/session") return json({ admin: await validToken(env, request), mode: "live" });
    if (path === "/login" && method === "POST") {
      const { password = "" } = await request.json().catch(() => ({}));
      await new Promise(r => setTimeout(r, 400));
      if (await safeEqual(String(password), env.ADMIN_PASSWORD, env.SESSION_SECRET)) return json({ token: await makeToken(env) });
      return json({ error: "Wrong password" }, 401);
    }
    if (path === "/logout") return json({ ok: true });           // tokens simply expire after 12 h
    if (path === "/data" && method === "GET") {   // admin sees the newest data, not the copy awaiting redeploy
      if (!(await validToken(env, request))) return json({ error: "Log in first" }, 401);
      return new Response(await gh(env).read(`${dataPath}/murals.json`), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    const act = path.match(/^\/mural\/(M\d{4})\/(split|remove|restore)$/i);
    if (act && method === "POST") {
      if (!(await validToken(env, request))) return json({ error: "Log in first" }, 401);
      const id = act[1].toUpperCase(), repo = gh(env), now = new Date().toISOString();
      const data = JSON.parse(await repo.read(`${dataPath}/murals.json`));
      const removedPath = `${dataPath}/removed.json`;
      const removed = JSON.parse((await repo.read(removedPath)) || "[]");
      const qPath = `${dataPath}/edits/${id}.json`;
      const queue = JSON.parse((await repo.read(qPath)) || "[]");
      if (act[2].toLowerCase() === "restore") {
        const gone = removed.find(x => x.id === id);
        if (!gone || !gone.entry) return json({ error: `${id} isn't in the removed list, or was removed before Undo existed` }, 400);
        if (data.murals.some(x => x.id === id)) return json({ error: `${id} is already on the site` }, 400);
        data.murals.push(gone.entry); data.murals.sort((a, b) => a.id.localeCompare(b.id));
        const rest = removed.filter(x => x !== gone);
        const last = queue.length ? queue[queue.length - 1] : null;
        if (last && last.op === "remove") queue.pop();      // not yet carried out on M:, so just cancel it
        else queue.push({ op: "restore", edited_on_live_site: now });
        const files = { [`${dataPath}/murals.json`]: JSON.stringify(data), [removedPath]: JSON.stringify(rest, null, 2) + "\n" };
        files[qPath] = queue.length ? JSON.stringify(queue, null, 2) + "\n" : null;
        await repo.commit(files, `Restore ${id} on the live site`);
        return json({ restored: id, entry: gone.entry });
      }
      const src = data.murals.find(x => x.id === id);
      if (!src) return json({ error: `No mural ${id}` }, 404);
      if (act[2].toLowerCase() === "remove") {
        data.murals = data.murals.filter(x => x !== src);
        removed.push({ id, name: src.name, removed_on: now.slice(0, 10), entry: src });
        queue.push({ op: "remove", edited_on_live_site: now });
        await repo.commit({ [`${dataPath}/murals.json`]: JSON.stringify(data),
          [removedPath]: JSON.stringify(removed, null, 2) + "\n", [qPath]: JSON.stringify(queue, null, 2) + "\n" },
          `Remove ${id} on the live site`);
        return json({ removed: id });
      }
      const body = await request.json();
      const want = new Set(body.files || []);
      if (body.all) src.photos.forEach(ph => want.add(ph.f));        // merge: every photo
      const moving = src.photos.filter(ph => want.has(ph.f));
      if (!moving.length) return json({ error: "no photos marked" }, 400);
      const tidy = (m) => {                     // keep the summary fields in step with the photos
        m.photos.sort((a, b) => (a.year || 0) - (b.year || 0) || String(a.date || "").localeCompare(String(b.date || "")) || a.f.localeCompare(b.f));
        m.years = [...new Set(m.photos.map(ph => ph.year).filter(Boolean))].sort((a, b) => a - b);
        m.photo_count = m.photos.filter(ph => ph.kind === "photo").length;
        m.edited_at = now;
      };
      let tgt, isNew = body.target === "new";
      if (isNew) {
        const name = String(body.name || "").trim();
        if (!name) return json({ error: "the new mural needs a name" }, 400);
        if (moving.length === src.photos.length) return json({ error: "that is every photo in this mural: rename it instead of splitting" }, 400);
        const nums = [...data.murals.map(x => x.id), ...removed.map(x => x.id)].map(x => parseInt(x.slice(1), 10)).filter(n => !isNaN(n));
        const tid = `M${String(Math.max(0, ...nums) + 1).padStart(4, "0")}`;
        tgt = { id: tid, name, name_ko: null, lat: null, lon: null, region: region(null, null), status: "unknown", artist: null,
          description: "", topics: { mode: [], distinction: [], address: [], signifiers: [], tags: [] },
          topics_reviewed: false, years: [], photo_count: 0, cover: { t: moving[0].t, d: moving[0].d }, photos: [], edited_at: now };
        data.murals.push(tgt);
        data.murals.sort((a, b) => a.id.localeCompare(b.id));
      } else {
        let t = String(body.target || "").trim().toUpperCase();
        if (/^M?\d{1,4}$/.test(t)) t = "M" + t.replace(/^M/, "").padStart(4, "0");
        tgt = data.murals.find(x => x.id === t);
        if (!tgt) return json({ error: `no mural ${t}` }, 400);
        if (tgt === src) return json({ error: "that is this mural" }, 400);
      }
      tgt.photos.push(...moving);
      src.photos = src.photos.filter(ph => !want.has(ph.f));
      tidy(src); tidy(tgt);
      queue.push({ op: "split", files: moving.map(ph => ph.f), all: body.all ? true : undefined, target: isNew ? "new" : tgt.id,
        new_id: isNew ? tgt.id : undefined, name: isNew ? tgt.name : undefined, edited_on_live_site: now });
      await repo.commit({ [`${dataPath}/murals.json`]: JSON.stringify(data), [qPath]: JSON.stringify(queue, null, 2) + "\n" },
        `Split ${moving.length} photo(s) off ${id} into ${tgt.id} on the live site`);
      return json({ mural: tgt.id, name: tgt.name, new: isNew, moved: moving.map(ph => ph.f), skipped: [], missing: [],
        left: src.photos.length, src, target: tgt });
    }
    const m = path.match(/^\/mural\/(M\d{4})$/i);
    if (m) {
      if (!(await validToken(env, request))) return json({ error: "Log in first" }, 401);
      const id = m[1].toUpperCase(), repo = gh(env);
      const data = JSON.parse(await repo.read(`${dataPath}/murals.json`));
      const entry = data.murals.find(x => x.id === id);
      if (!entry) return json({ error: `No mural ${id}` }, 404);
      if (method === "GET") {
        return json({ record: {
          id, name: entry.name, name_ko: entry.name_ko, artist: entry.artist, status: entry.status,
          description: entry.description, notes: "", topics: entry.topics,
          location: { lat: entry.lat, lon: entry.lon },
          instances: entry.photos.map(p => ({ file: p.f, kind: p.kind, year: p.year, captured: p.date, caption: p.caption, t: p.t })),
        }, live: true });
      }
      if (method === "PUT") {
        const body = await request.json();
        delete body.notes;                                            // private notes never leave your drive
        const changed = applyToEntry(entry, body);
        if (!changed.length) return json({ changed, mural: entry });
        const qPath = `${dataPath}/edits/${id}.json`;
        const queue = JSON.parse((await repo.read(qPath)) || "[]");
        queue.push({ ...body, edited_on_live_site: new Date().toISOString() });
        await repo.commit({
          [`${dataPath}/murals.json`]: JSON.stringify(data),
          [qPath]: JSON.stringify(queue, null, 2) + "\n",
        }, `Edit ${id} on the live site: ${changed.join(", ")}`);
        return json({ changed, mural: entry });
      }
    }
    return json({ error: "unknown endpoint" }, 404);
  } catch (e) {
    return json({ error: String(e.message || e) }, e instanceof SyntaxError ? 400 : 500);
  }
}
