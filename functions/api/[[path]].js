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

const enc = new TextEncoder();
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
function gh(env) {
  const base = `https://api.github.com/repos/${env.GITHUB_REPO}`;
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
    if (m.lat !== lat || m.lon !== lon) { m.lat = lat; m.lon = lon; changed.push("location"); }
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
    if (path === "/session") return json({ admin: await validToken(env, request), mode: "live" });
    if (path === "/login" && method === "POST") {
      const { password = "" } = await request.json().catch(() => ({}));
      await new Promise(r => setTimeout(r, 400));
      if (await safeEqual(String(password), env.ADMIN_PASSWORD, env.SESSION_SECRET)) return json({ token: await makeToken(env) });
      return json({ error: "Wrong password" }, 401);
    }
    if (path === "/logout") return json({ ok: true });           // tokens simply expire after 12 h
    if (/^\/mural\/M\d{4}\/(split|remove)$/i.test(path))
      return json({ error: "Split and Remove move the original files on M:, so they only work on the copy on your PC (start-muralmap.bat)." }, 400);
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
          instances: entry.photos.map(p => ({ file: p.f, kind: p.kind, year: p.year, caption: p.caption })),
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
