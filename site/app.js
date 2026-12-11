// Jeju Byeokhwa — public archive + admin editing.
// Data: data/murals.json (built by tools/build_site.py, updated by admin saves).
// Routes: #/map  #/murals  #/browse?mode=Tourism&q=…  #/topics  #/about  #/m/M005
"use strict";

let DATA = null, BY = {}, TOKEN = null, MODE = "local", FLASH = null, SPLIT_AGAIN = null;
const view = document.getElementById("view");
const API = "/api";
// Web photos: served from the R2 bucket on the public site, from site\img on this PC.
const IMG_BASE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? ""
  : "https://pub-5bc0dd1388294453b45e00f7a60bc4e5.r2.dev/";
const px = (p) => (p && p.startsWith("img/")) ? IMG_BASE + p : p;
function fixPaths(m) { for (const p of [m.cover, ...(m.photos || [])]) if (p) { p.t = px(p.t); p.d = px(p.d); } return m; }

/* ---------------- tiny helpers ---------------- */
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) n[k] = v; else n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k);
  return n;
}
const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} },
};
const img = (m) => (m.photos.find(p => p.kind === "photo") || m.photos[0] || m.cover || {}).t;
const years = (m) => m.years.length ? (m.years.length > 1 ? `${m.years[0]}–${m.years.at(-1)}` : String(m.years[0])) : "";
const located = () => DATA.murals.filter(m => m.lat != null);
const stemFor = (f) => f.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]+/g, "_");
function facetValues(m, f) {
  if (f === "region") return [m.region || "Location unknown"];
  if (f === "status") return [m.status];
  if (f === "years") return m.years.map(String);
  return m.topics[f] || [];
}
function browseLink(f, v) { return `#/browse?${encodeURIComponent(f)}=${encodeURIComponent(v)}`; }

/* ---------------- load ---------------- */
async function load() {
  DATA = await (await fetch("data/murals.json", { cache: "no-cache" })).json();
  DATA.murals.forEach(fixPaths);
  BY = Object.fromEntries(DATA.murals.map(m => [m.id, m]));
}
TOKEN = store.get("mm_token");
load().then(async () => { await checkSession(); await freshData(); route(); });
addEventListener("hashchange", route);

/* ---------------- router ---------------- */
let map = null;
function route() {
  const h = location.hash || "#/map";
  const [path, qs] = h.slice(1).split("?");
  const q = new URLSearchParams(qs || "");
  const parts = path.split("/").filter(Boolean);
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.dataset.r === (parts[0] || "map")));
  if (map) { map.remove(); map = null; }
  view.replaceChildren(); view.scrollTop = 0;
  ({ map: viewMap, murals: viewMurals, browse: viewBrowse, topics: viewTopics, about: viewAbout,
     m: () => viewMural(parts[1]), import: viewImport }[parts[0]] || viewMap)(q);
}

function baseMap(node, opts = {}) {
  const m = L.map(node, opts).setView([33.38, 126.55], 10);
  // Test tiles. For the public site switch to a self-hosted PMTiles basemap (see README).
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
  return m;
}
// the other located murals, as small markers linking to their pages (maps inside a mural's page)
function others(mp, except, link = true) {
  for (const o of located()) if (o.id !== except) {
    const mk = L.circleMarker([o.lat, o.lon], { radius: 5, weight: 1, color: "#222", fillColor: "#fff", fillOpacity: .9 })
      .addTo(mp).bindTooltip(`${o.id} ${o.name}`);
    if (link) mk.on("click", () => go(`#/m/${o.id}`));     // in the edit form a click only sets the location
  }
}
const dot = (on) => ({ radius: on ? 9 : 6, weight: on ? 3 : 1.5, color: on ? "#c0392b" : "#222",
                       fillColor: on ? "#c0392b" : "#fff", fillOpacity: .95 });

/* ---------------- Map (list + map, linked) ---------------- */
function viewMap(q) {
  const list = el("div", { class: "list" }), box = el("div", { class: "mapbox" });
  view.append(el("div", { class: "split" }, list, box));
  map = baseMap(box);
  const marks = {}, rows = {};
  let active = null;
  const pick = (id, fly) => {
    if (active) { marks[active]?.setStyle(dot(false)); rows[active]?.classList.remove("on"); }
    active = id; marks[id]?.setStyle(dot(true)).bringToFront(); rows[id]?.classList.add("on");
    rows[id]?.scrollIntoView({ block: "nearest" });
    if (fly && marks[id]) { map.flyTo(marks[id].getLatLng(), Math.max(map.getZoom(), 16), { duration: .5 }); marks[id].openPopup(); }
  };
  const pts = [];
  for (const m of located()) {
    const pop = el("div", { class: "pop" }, img(m) ? el("img", { src: img(m), alt: "" }) : null,
      el("strong", {}, m.name), el("br"), el("a", { href: `#/m/${m.id}` }, "Open →"));
    marks[m.id] = L.circleMarker([m.lat, m.lon], dot(false)).addTo(map).bindPopup(pop, { minWidth: 200 })
      .on("click", () => (pickHook || pick)(m.id, false));
    pts.push([m.lat, m.lon]);
    rows[m.id] = el("div", { class: "row", onclick: () => (pickHook || pick)(m.id, true) },
      el("img", { src: img(m) || "", alt: "", loading: "lazy" }),
      el("div", {}, el("strong", {}, m.name), el("small", {}, [m.id, years(m), m.region].filter(Boolean).join(" · "))));
    list.append(rows[m.id]);
  }
  const missing = DATA.murals.length - pts.length;
  list.prepend(el("div", { class: "row muted", style: "cursor:default" },
    `${pts.length} murals on the map. ${missing} more without a location yet are in Browse.`));
  const v = (q.get("v") || "").split(",").map(Number);
  if (v.length === 3 && v.every(n => !isNaN(n))) map.setView([v[0], v[1]], v[2]);
  else if (pts.length) map.fitBounds(pts, { padding: [30, 30] });
  const f = q.get("focus");
  if (f && marks[f]) setTimeout(() => pick(f, v.length !== 3), 50);
  // keep the current view and selection in the address, so Back from a mural page returns here
  const remember = () => { if (!map) return; const c = map.getCenter();
    const p = new URLSearchParams({ v: `${c.lat.toFixed(5)},${c.lng.toFixed(5)},${map.getZoom()}` });
    if (active) p.set("focus", active);
    history.replaceState(null, "", "#/map?" + p); };
  map.on("moveend", remember);
  const pick0 = pick; pickHook = (id, fly) => { pick0(id, fly); remember(); };
}
let pickHook = null;

/* ---------------- Murals (scrolling archive) ---------------- */
function photoStrips(m, parent) {
  const pics = m.photos;
  if (!pics.length) {
    if (m.cover) parent.append(el("img", { class: "cover", src: m.cover.d, loading: "lazy", alt: m.name,
      onclick: () => openViewer(m.name, [{ d: m.cover.d, label: "Cover photo" }], 0) }));
    else parent.append(el("p", { class: "muted" }, "No photos published yet."));
    if (m.photo_count > 0 && m.cover) parent.append(el("p", { class: "muted" },
      `${m.photo_count} photos in the archive; web copies not built yet.`));
    return;
  }
  const items = pics.map(p => ({ d: p.d, label: [p.date || p.year || "undated",
    p.kind === "reference" ? "street-view capture" : "photo: Grant Leuning", p.caption].filter(Boolean).join(" — ") }));
  const groups = new Map();
  pics.forEach((p, i) => { const y = p.year ?? "Undated"; if (!groups.has(y)) groups.set(y, []); groups.get(y).push(i); });
  for (const [y, idx] of groups) {
    parent.append(el("h3", { class: "year" }, String(y)));
    const strip = el("div", { class: "strip" });
    const add = (a, b) => idx.slice(a, b).forEach(i => strip.append(el("div", { class: pics[i].kind === "reference" ? "ref" : "" },
      el("img", { src: pics[i].t, loading: "lazy", alt: pics[i].caption || m.name, title: pics[i].caption || "",
        onclick: () => openViewer(m.name, items, i) }))));
    add(0, 12); parent.append(strip);
    if (idx.length > 12) {
      const more = el("button", { onclick: () => { add(12); more.remove(); } }, `Show all ${idx.length}`);
      parent.append(more);
    }
  }
}
function viewMurals() {
  const wrap = el("div", { class: "pad" });
  wrap.append(el("p", { class: "muted" }, `${DATA.murals.length} murals, in catalogue order. Click a title for its page.`));
  for (const m of DATA.murals) {
    const a = el("article", { class: "mural", id: m.id });
    a.append(el("h2", {}, el("a", { href: `#/m/${m.id}` }, m.name)),
      el("div", { class: "muted" }, [m.id, years(m), m.region].filter(Boolean).join(" · "), " ",
        m.lat != null ? el("a", { href: `#/map?focus=${m.id}` }, "· on map →") : null));
    photoStrips(m, a);
    wrap.append(a);
  }
  view.append(wrap);
}

/* ---------------- Browse ---------------- */
const FACETS = ["mode", "distinction", "address", "signifiers", "tags", "region", "years", "status"];
function viewBrowse(q) {
  const wrap = el("div", { class: "pad" });
  const filters = el("div", { class: "filters" });
  const search = el("input", { type: "search", placeholder: "Search titles, descriptions and photo file names", value: q.get("q") || "" });
  filters.append(search);
  const sel = {};
  for (const f of FACETS) {
    const vals = new Map();
    DATA.murals.forEach(m => facetValues(m, f).forEach(v => vals.set(v, (vals.get(v) || 0) + 1)));
    if (!vals.size) continue;
    const s = el("select", { title: DATA.facets[f] }, el("option", { value: "" }, `${DATA.facets[f]}: all`));
    [...vals].sort((a, b) => f === "years" ? a[0].localeCompare(b[0]) : b[1] - a[1])
      .forEach(([v, n]) => s.append(el("option", { value: v, selected: q.get(f) === v }, `${v} (${n})`)));
    sel[f] = s; filters.append(s);
  }
  if (TOKEN) {
    sel.admin = el("select", {}, el("option", { value: "" }, "Admin: all"),
      el("option", { value: "noloc", selected: q.get("admin") === "noloc" }, "Needs a location"),
      el("option", { value: "unrev", selected: q.get("admin") === "unrev" }, "Topics not reviewed"));
    filters.append(sel.admin);
  }
  const count = el("span", { class: "muted" });
  const grid = el("div", { class: "grid" });
  wrap.append(el("h1", {}, "Browse"), filters, count, grid);
  view.append(wrap);
  const apply = () => {
    const p = new URLSearchParams();
    if (search.value.trim()) p.set("q", search.value.trim());
    for (const [f, s] of Object.entries(sel)) if (s.value) p.set(f, s.value);
    history.replaceState(null, "", "#/browse" + (p.toString() ? "?" + p : ""));
    const needle = search.value.trim().toLowerCase();
    const hits = DATA.murals.filter(m => {
      if (needle && !`${m.id} ${m.name} ${m.name_ko || ""} ${m.description} ${m.artist || ""}`.toLowerCase().includes(needle)
          && !(m.photos || []).some(ph => ph.f.toLowerCase().includes(needle))) return false;
      for (const [f, s] of Object.entries(sel)) {
        if (!s.value) continue;
        if (f === "admin") { if (s.value === "noloc" ? m.lat != null : m.topics_reviewed) return false; continue; }
        if (!facetValues(m, f).includes(s.value)) return false;
      }
      return true;
    });
    count.textContent = `${hits.length} of ${DATA.murals.length} murals`;
    grid.replaceChildren(...hits.map(m => card(m, needle)));
  };
  search.oninput = apply; Object.values(sel).forEach(s => s.onchange = apply);
  apply();
}
function card(m, needle) {
  const files = needle ? (m.photos || []).filter(ph => ph.f.toLowerCase().includes(needle)) : [];
  return el("a", { class: "card", href: `#/m/${m.id}` },
    el("img", { src: (files[0] && files[0].t) || img(m) || "", alt: "", loading: "lazy" }),
    el("div", {}, el("strong", {}, m.name), el("br"),
      el("small", {}, [m.id, years(m), m.lat == null ? "no location yet" : m.region].filter(Boolean).join(" · ")),
      ...(files.length ? [el("br"), el("small", { class: "muted" },
        files.slice(0, 3).map(ph => ph.f).join(", ") + (files.length > 3 ? ` and ${files.length - 3} more` : ""))] : [])));
}

/* ---------------- Topics ---------------- */
function viewTopics() {
  const wrap = el("div", { class: "pad" }, el("h1", {}, "Browse by topic"),
    el("p", { class: "muted" }, "Modes, distinctions and modes of address follow the typology in “Byeokhwa on Jeju Island: Four Modes of Located Representation.” Topics marked as not yet reviewed were suggested automatically from mural titles."));
  const cols = el("div", { class: "topiccols" });
  for (const f of FACETS) {
    const vals = new Map();
    DATA.murals.forEach(m => facetValues(m, f).forEach(v => vals.set(v, (vals.get(v) || 0) + 1)));
    const vocab = (DATA.vocab[f] || []);
    vocab.forEach(v => vals.has(v) || vals.set(v, 0));
    if (!vals.size) continue;
    const ul = el("ul");
    const order = [...vals].sort((a, b) => f === "years" ? a[0].localeCompare(b[0]) :
      (vocab.includes(a[0]) && vocab.includes(b[0]) ? vocab.indexOf(a[0]) - vocab.indexOf(b[0]) : b[1] - a[1]));
    for (const [v, n] of order)
      ul.append(el("li", {}, n ? el("a", { href: browseLink(f, v) }, v) : el("span", { class: "muted" }, v), ` (${n})`));
    cols.append(el("section", {}, el("h2", {}, DATA.facets[f]), ul));
  }
  const unrev = DATA.murals.filter(m => !m.topics_reviewed).length;
  wrap.append(el("p", { class: "unrev" }, `${unrev} of ${DATA.murals.length} murals have topics that are suggestions, not yet reviewed.`), cols);
  view.append(wrap);
}

/* ---------------- About ---------------- */
function viewAbout() {
  view.append(el("div", { class: "pad", style: "max-width:46rem" },
    el("h1", {}, "About"),
    el("p", {}, "A public scholarship archive of the murals (byeokhwa, 벽화) of Jeju Island, documented in photographs by Grant Leuning since 2013. Each mural has one entry, and all the photographs of it are kept together across the years they were taken."),
    el("p", {}, "The murals are grouped by four modes — urban mural villages, infrastructure murals, industrial murals and tourism murals — with two further distinctions: non-murals, and boundary cases that belong to more than one mode."),
    el("p", { class: "muted" }, `Data built ${DATA.meta.built_at || "—"}.`)));
}

/* ---------------- One mural ---------------- */
async function viewMural(id) {
  const m = BY[id];
  if (!m) { view.append(el("div", { class: "pad" }, el("p", {}, `No mural ${id}.`))); return; }
  const wrap = el("div", { class: "pad" });
  wrap.append(el("p", { class: "muted" }, el("a", { href: "#/browse" }, "← Browse")),
    el("h1", {}, m.name, m.name_ko ? el("span", { class: "muted" }, ` · ${m.name_ko}`) : null));
  if (TOKEN) wrap.append(removeBar(m));
  if (FLASH && FLASH.id === m.id) { wrap.append(el("p", { class: "flash" }, ...FLASH.msg)); FLASH = null; }
  const dl = el("dl", { class: "meta" });
  const row = (k, v) => v && dl.append(el("dt", {}, k), el("dd", {}, v));
  row("ID", m.id); row("Artist", m.artist); row("Photographed", years(m));
  row("Region", m.region); row("Status", m.status !== "unknown" ? m.status : null);
  row("Location", m.lat != null ? el("span", {}, `${m.lat.toFixed(6)}, ${m.lon.toFixed(6)} `,
    el("a", { href: `#/map?focus=${m.id}` }, "on the map →")) : "not yet located");
  wrap.append(dl);
  const chips = el("div", { class: "chips" });
  for (const f of ["mode", "distinction", "address", "signifiers", "tags"])
    (m.topics[f] || []).forEach(v => chips.append(el("a", { href: browseLink(f, v), title: DATA.facets[f] }, v)));
  if (chips.childNodes.length) wrap.append(chips, ...(m.topics_reviewed ? [] : [el("div", { class: "unrev" }, "Topics suggested automatically; not yet reviewed.")]));
  if (m.description) wrap.append(...m.description.split(/\n{2,}/).map(t => el("p", {}, t)));
  if (m.lat != null) {
    const mm = el("div", { class: "mm" }); wrap.append(mm);
    setTimeout(() => { map = baseMap(mm, { scrollWheelZoom: false }); map.setView([m.lat, m.lon], 16);
      others(map, m.id); L.circleMarker([m.lat, m.lon], dot(true)).addTo(map); }, 0);
  }
  photoStrips(m, wrap);
  view.append(wrap);
  if (TOKEN) editForm(m, wrap);
}

/* ---------------- Admin ---------------- */
async function api(method, path, body) {
  const r = await fetch(API + path, { method, headers: { "Content-Type": "application/json",
    ...(TOKEN ? { Authorization: "Bearer " + TOKEN } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch {}
  if (r.status === 401 && path !== "/login") { setToken(null); }
  if (!r.ok) throw new Error(j.error || `${r.status} ${r.statusText}`);
  return j;
}
function setToken(t) { TOKEN = t; store.set("mm_token", t); adminBar(); }
async function freshData() {          // live admin: read the newest data, not the copy awaiting redeploy
  if (!TOKEN || MODE !== "live") return;
  try { DATA = await api("GET", "/data"); DATA.murals.forEach(fixPaths); BY = Object.fromEntries(DATA.murals.map(m => [m.id, m])); } catch {}
}
async function checkSession() {
  if (!TOKEN) return adminBar();
  try { const s = await api("GET", "/session"); MODE = s.mode || "local"; if (!s.admin) setToken(null); } catch { setToken(null); }
  adminBar();
}
function adminBar() {
  const b = document.getElementById("adminbar");
  b.replaceChildren();
  if (TOKEN) b.append("Admin mode · ", el("a", { href: "#/browse?admin=noloc" }, "needs location"), " · ",
    ...(MODE === "live" ? [el("a", { href: "#/import" }, "import"), " · "] : []),
    ...(MODE === "local" ? [el("a", { href: "/tools/sort.html" }, "sorting desk"), " · "] : []),
    el("a", { href: "#", onclick: async (e) => { e.preventDefault(); try { await api("POST", "/logout"); } catch {} setToken(null); route(); } }, "log out"));
}
document.getElementById("adminlink").onclick = (e) => {
  e.preventDefault();
  if (TOKEN) return;
  document.getElementById("loginmsg").textContent = "";
  document.getElementById("login").showModal();
};
document.getElementById("logincancel").onclick = () => document.getElementById("login").close();
document.getElementById("loginform").onsubmit = async (e) => {
  e.preventDefault();
  const msg = document.getElementById("loginmsg");
  msg.textContent = "Checking…";
  try {
    const r = await api("POST", "/login", { password: document.getElementById("pw").value });
    setToken(r.token); document.getElementById("pw").value = ""; await checkSession(); await freshData();
    document.getElementById("login").close(); route();
  } catch (err) {
    msg.textContent = /404|405|Failed to fetch|unknown/i.test(err.message)
      ? "Admin editing isn't available on this copy of the site." : err.message;
  }
};

/* One-time import into the database: pick import.json (from tools/build_import.py) and it is sent in
   batches; then every photo is checked against the web copies in the photo storage. */
function viewImport() {
  const wrap = el("div", { class: "page" });
  view.append(wrap);
  if (!TOKEN) { wrap.append(el("p", {}, "Log in as admin first.")); return; }
  const status = el("pre", { class: "muted" });
  const bar = el("progress", { max: 1, value: 0, style: "width:100%" });
  const file = el("input", { type: "file", accept: ".json,application/json" });
  const go = el("button", { type: "button", disabled: true }, "Import into the database");
  const check = el("button", { type: "button", disabled: true }, "Check web copies");
  let imp = null;
  const say = (t) => { status.textContent += t + "\n"; };
  const dbStatus = async () => { const s = await api("GET", "/db/status"); say("Database now: " + JSON.stringify(s.tables)); };
  file.onchange = async () => {
    status.textContent = "";
    try { imp = JSON.parse(await file.files[0].text()); }
    catch (e) { say("That file isn't an import file: " + e.message); return; }
    say(`Import file built ${imp.built}: ${imp.murals.length} murals, ${imp.photos.length} photos, ${imp.placements.length} placements.`);
    await dbStatus(); go.disabled = false; check.disabled = false;
  };
  go.onclick = async () => {
    go.disabled = true; file.disabled = true;
    const total = imp.murals.length + imp.photos.length + imp.placements.length; let done = 0;
    bar.max = total; bar.value = 0;
    for (const table of ["murals", "photos", "placements"]) {
      let written = 0;
      for (let i = 0; i < imp[table].length; i += 500) {
        const rows = imp[table].slice(i, i + 500);
        let r = null;
        for (let tries = 0; tries < 3 && !r; tries++) {
          try { r = await api("POST", "/import", { table, rows }); }
          catch (e) { if (tries === 2) { say(`Stopped at ${table} row ${i}: ${e.message}. Pressing Import again carries on safely.`); go.disabled = false; return; } }
        }
        written += r.written; done += rows.length; bar.value = done;
      }
      say(`${table}: ${imp[table].length} sent, ${written} new rows written.`);
    }
    await dbStatus(); say("Import finished.");
  };
  check.onclick = async () => {
    check.disabled = true;
    const have = new Set(); let cursor = null, pages = 0;
    bar.max = imp.photos.length * 2; bar.value = 0;
    do {
      const r = await api("GET", "/storage/list" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""));
      r.keys.forEach(k => have.add(k)); cursor = r.cursor; pages++; bar.value = Math.min(have.size, bar.max);
    } while (cursor);
    const missing = imp.photos.filter(p => !have.has(`p/${p.key}-t.webp`) || !have.has(`p/${p.key}-d.webp`));
    say(`Photo storage: ${have.size} files under p/. Photos missing a web copy: ${missing.length}.`);
    missing.slice(0, 50).forEach(p => say("  missing: " + p.key + "  " + p.file));
    check.disabled = false;
  };
  wrap.append(el("h1", {}, "Import into the database"),
    el("p", {}, "Choose import.json. Nothing is written until you press Import. Rows already in the database are skipped, so pressing it again is harmless."),
    el("p", {}, file), el("p", {}, go, " ", check), bar, status);
}

function removeBar(m) {
  const live = MODE === "live";
  const msg = el("span", { class: "muted" });
  const btn = el("button", { type: "button", class: "danger", onclick: async () => {
    btn.disabled = true; msg.textContent = " Removing…";
    try { await api("POST", `/mural/${m.id}/remove`); }
    catch (err) { btn.disabled = false; msg.textContent = " Not removed: " + err.message; return; }
    if (live) { DATA.murals = DATA.murals.filter(x => x.id !== m.id); delete BY[m.id]; } else await load();
    const umsg = el("span", { class: "muted" });
    const undo = el("button", { type: "button", onclick: async () => {
      undo.disabled = true; umsg.textContent = " Restoring…";
      try { await restoreEntry(m.id); go(`#/m/${m.id}`); }
      catch (err) { undo.disabled = false; umsg.textContent = " Not restored: " + err.message; }
    } }, "Undo");
    view.replaceChildren(el("div", { class: "pad" }, el("h1", {}, `${m.id} removed`),
      el("p", {}, `“${m.name}” is off the site. `, undo, umsg),
      el("p", {}, el("a", { href: "#/browse" }, "← Browse"))));
  } }, "Remove this mural");
  // Merge: every photo goes to the other mural, and this one is removed (its number retired)
  const into = el("input", { type: "text", placeholder: "M0000", size: 7 });
  const merge = el("button", { type: "button", onclick: async () => {
    const t = into.value.trim(); if (!t) { into.focus(); return; }
    merge.disabled = true; msg.textContent = " Merging…";
    let r = null;
    try {
      if (m.photos.length || !live) r = await api("POST", `/mural/${m.id}/split`, { all: true, target: t });
      await api("POST", `/mural/${m.id}/remove`);
    } catch (err) { merge.disabled = false; msg.textContent = " Not merged: " + err.message; if (!live) await load(); return; }
    const tid = r ? r.mural : t.toUpperCase();
    if (live) {
      DATA.murals = DATA.murals.filter(x => x.id !== m.id); delete BY[m.id];
      if (r) { const e = fixPaths(r.target); BY[e.id] = e; DATA.murals[DATA.murals.findIndex(x => x.id === e.id)] = e; }
    } else await load();
    const moved = r ? r.moved : [];
    const undo = el("button", { type: "button", onclick: async () => {
      undo.disabled = true;
      try {
        await restoreEntry(m.id);
        if (moved.length) { const b = await api("POST", `/mural/${tid}/split`, { files: moved, target: m.id });
          if (live) for (const e of [b.src, b.target]) { fixPaths(e); BY[e.id] = e; DATA.murals[DATA.murals.findIndex(x => x.id === e.id)] = e; }
          else await load(); }
        go(`#/m/${m.id}`);
      } catch (err) { undo.disabled = false; undo.after(" Not undone: " + err.message); }
    } }, "Undo");
    FLASH = { id: tid, msg: [`Merged ${m.id} “${m.name}” into this mural (${moved.length} photos moved). `, undo] };
    go(`#/m/${tid}`);
  } }, "Merge");
  into.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); merge.click(); } };
  return el("div", { class: "admintop" }, btn, " · Merge into ", into, " ", merge, msg);
}

function go(h) { if (location.hash === h) route(); else location.hash = h; }   // hashchange does the route

async function restoreEntry(id) {
  const r = await api("POST", `/mural/${id}/restore`);
  if (MODE === "live") { const e = fixPaths(r.entry); BY[e.id] = e; DATA.murals.push(e); DATA.murals.sort((a, b) => a.id.localeCompare(b.id)); }
  else await load();
}

async function editForm(m, wrap) {
  let rec, folder;
  try { const got = await api("GET", `/mural/${m.id}`); rec = got.record; folder = got.folder; }
  catch (e) { wrap.prepend(el("p", { class: "unrev" }, `Admin: couldn't load ${m.id} for editing (${e.message}).`)); return; }
  const f = el("form", { class: "edit" });
  const txt = (name, label, val, attrs = {}) => { const i = el("input", { type: "text", name, value: val ?? "", ...attrs });
    f.append(el("label", {}, label), i); return i; };
  f.append(el("strong", {}, `Editing ${m.id}`), el("span", { class: "muted" }, " — saves straight into this mural's mural.json"));

  // ---- photos first: click to show / hide; or mark photos to split off
  const live = MODE === "live";
  const files = (rec.instances || []).filter(i => !i.duplicate_of).sort((a, b) =>
    (a.year || 0) - (b.year || 0) || String(a.captured || "").localeCompare(String(b.captured || "")) || a.file.localeCompare(b.file));
  const tiles = [];                                  // {i, fig, on, mark, cap, was, wasCap}
  let splitting = false, anchor = null;
  const ph = el("div", { class: "ph" });
  const info = el("span", { class: "muted" });
  const sources = (i) => [
    i.t ? px(i.t) : ["photo", "reference"].includes(i.kind) ? px(`img/${m.id}/${stemFor(i.file)}-t.webp`) : null,
    !live && folder && /\.(jpe?g|png|webp)$/i.test(i.file)
      ? `${API}/sort/thumb?folder=${encodeURIComponent(folder)}&file=${encodeURIComponent(i.file)}&t=${encodeURIComponent(TOKEN)}` : null,
  ].filter(Boolean);
  const paint = (t) => { t.fig.classList.toggle("off", !t.on); t.fig.classList.toggle("mark", splitting && t.mark); };
  const count = () => {
    const off = tiles.filter(t => !t.on).length, marked = tiles.filter(t => t.mark).length;
    info.textContent = splitting
      ? `${marked} of ${tiles.length} marked to split off. Click the photos that belong to a different mural; shift-click for a range.`
      : `${tiles.length} files · ${tiles.length - off} shown · ${off} hidden. Click a photo to hide or show it; shift-click for a range.`;
    splitGo.disabled = !marked;
  };
  const click = (n, shift) => {
    const key = splitting ? "mark" : "on", val = !tiles[n][key];
    const [a, b] = shift && anchor != null ? [Math.min(anchor, n), Math.max(anchor, n)] : [n, n];
    for (let k = a; k <= b; k++) { tiles[k][key] = val; paint(tiles[k]); }
    anchor = n; count();
  };
  files.forEach((i, n) => {
    const box = el("div", { class: "pic", title: i.file, onclick: (e) => click(n, e.shiftKey) });
    const srcs = sources(i);
    const showNext = () => {
      const u = srcs.shift();
      if (u) box.replaceChildren(el("img", { src: u, alt: "", loading: "lazy", onerror: showNext }));
      else box.replaceChildren(el("div", { class: "nopic" }, i.kind, el("br"), i.file));
    };
    showNext();
    const cap = el("input", { type: "text", value: i.caption || "", placeholder: "caption" });
    const fig = el("figure", {}, box, el("div", {}, `${i.captured ? i.captured.slice(0, 10) : i.year || "—"} · ${i.kind}`), cap);
    const t = { i, fig, on: !i.hide, mark: false, cap, was: !!i.hide, wasCap: i.caption || "" };
    tiles.push(t); paint(t); ph.append(fig);
  });

  const splitBtn = el("button", { type: "button", disabled: tiles.length < 2 }, "Split off photos…");
  const toNew = el("input", { type: "radio", name: "splitto", checked: true });
  const toOld = el("input", { type: "radio", name: "splitto" });
  const newName = el("input", { type: "text", placeholder: "name of the new mural", onfocus: () => toNew.checked = true });
  const oldId = el("input", { type: "text", placeholder: "M0000", size: 7, onfocus: () => toOld.checked = true });
  const splitMsg = el("span", { class: "muted" });
  const splitGo = el("button", { type: "button", class: "go" }, "Split");
  const splitBar = el("div", { class: "splitbar", hidden: true },
    el("span", {}, "Move the marked photos to "),
    el("label", {}, toNew, " a new mural: "), newName,
    el("label", {}, toOld, " or existing mural "), oldId, " ",
    splitGo, " ", el("button", { type: "button", onclick: () => setSplit(false) }, "Cancel"), " ", splitMsg);
  const setSplit = (on) => {
    splitting = on; anchor = null; splitBar.hidden = !on; splitBtn.hidden = on;
    ph.classList.toggle("splitting", on);
    if (!on) tiles.forEach(t => t.mark = false);
    tiles.forEach(paint); splitMsg.textContent = ""; count();
  };
  splitBtn.onclick = () => setSplit(true);
  if (SPLIT_AGAIN === m.id) {               // just split something off: stay in split mode for the next group
    SPLIT_AGAIN = null; setSplit(true); setTimeout(() => splitBar.scrollIntoView({ block: "start" }), 50); }
  for (const inp of [newName, oldId])                 // Enter here means Split, not Save
    inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); splitGo.click(); } };

  f.append(el("div", { class: "phhead" }, el("label", {}, "Photos"), splitBtn),
    info, splitBar, ph);

  // ---- the rest of the record
  const name = txt("name", "Title", rec.name, { required: true });
  const nameKo = txt("name_ko", "Korean title", rec.name_ko);
  const artist = txt("artist", "Artist", rec.artist);
  const status = el("select", { name: "status" }, ...["unknown", "extant", "altered", "faded", "destroyed"]
    .map(s => el("option", { value: s, selected: (rec.status || "unknown") === s }, s)));
  f.append(el("label", {}, "Status"), status);
  const desc = el("textarea", { name: "description" }); desc.value = rec.description || "";
  f.append(el("label", {}, "Description (public)"), desc);
  const notes = el("textarea", { name: "notes" }); notes.value = rec.notes || "";
  if (live) { notes.disabled = true; notes.value = ""; notes.placeholder = "Private notes can only be edited on the local copy (they never leave your drive)."; }
  f.append(el("label", {}, "Private notes (never published)"), notes);

  const topicInputs = {};
  for (const k of ["mode", "distinction", "address", "signifiers"]) {
    const cur = rec.topics?.[k] || [];
    const box = el("div", { class: "checks" });
    const vocab = [...new Set([...(DATA.vocab[k] || []), ...cur])];
    topicInputs[k] = vocab.map(v => { const c = el("input", { type: "checkbox", value: v, checked: cur.includes(v) });
      box.append(el("label", {}, c, " ", v)); return c; });
    f.append(el("label", {}, DATA.facets[k]), box);
  }
  const extraSig = txt("sig_extra", "Other signifiers (comma separated, added to the list above)", "");
  const tags = txt("tags", "Tags (comma separated)", (rec.topics?.tags || []).join(", "));
  if (!("topics" in rec) || !m.topics_reviewed)
    f.append(el("p", { class: "unrev" }, "These topics are automatic suggestions. Saving marks them reviewed."));

  const loc = rec.location || {};
  const lat = el("input", { type: "number", step: "any", value: loc.lat ?? "" });
  const lon = el("input", { type: "number", step: "any", value: loc.lon ?? "" });
  f.append(el("label", {}, "Location (latitude, longitude) — or click the map below"),
    el("div", { class: "two" }, lat, lon));
  if (rec.location_suggestion && loc.lat == null)
    f.append(el("p", { class: "muted" }, `Suggestion: ${rec.location_suggestion.lat}, ${rec.location_suggestion.lon} — `,
      el("a", { href: "#", onclick: (e) => { e.preventDefault(); lat.value = rec.location_suggestion.lat; lon.value = rec.location_suggestion.lon; pin(); } }, "use it"),
      el("br"), rec.location_suggestion.basis));
  const pm = el("div", { class: "mm" }); f.append(pm);
  let pmap, pmark;
  const pin = () => { if (!pmap) return; const a = parseFloat(lat.value), b = parseFloat(lon.value);
    if (isNaN(a) || isNaN(b)) return; pmark ? pmark.setLatLng([a, b]) : (pmark = L.marker([a, b]).addTo(pmap)); pmap.setView([a, b], Math.max(pmap.getZoom(), 15)); };
  lat.onchange = lon.onchange = pin;
  setTimeout(() => { pmap = baseMap(pm); others(pmap, m.id, false); pmap.on("click", e => { lat.value = e.latlng.lat.toFixed(6); lon.value = e.latlng.lng.toFixed(6); pin(); }); pin(); }, 0);

  const collect = () => {
    const topics = {};
    for (const [k, boxes] of Object.entries(topicInputs)) topics[k] = boxes.filter(c => c.checked).map(c => c.value);
    topics.signifiers.push(...extraSig.value.split(",").map(s => s.trim()).filter(Boolean));
    topics.tags = tags.value.split(",").map(s => s.trim()).filter(Boolean);
    const photos = {};
    for (const t of tiles)
      if (!t.on !== t.was || t.cap.value.trim() !== t.wasCap) photos[t.i.file] = { hide: !t.on, caption: t.cap.value };
    return { name: name.value, name_ko: nameKo.value, artist: artist.value, status: status.value,
      description: desc.value, ...(live ? {} : { notes: notes.value }), topics, photos,
      location: { lat: lat.value, lon: lon.value } };
  };
  const initial = JSON.stringify(collect());

  splitGo.onclick = async () => {
    if (JSON.stringify(collect()) !== initial) { splitMsg.textContent = "Save your other changes first: splitting reloads this mural."; return; }
    const body = { files: tiles.filter(t => t.mark).map(t => t.i.file) };
    if (toNew.checked) { body.target = "new"; body.name = newName.value.trim();
      if (!body.name) { splitMsg.textContent = "Give the new mural a name."; newName.focus(); return; } }
    else { body.target = oldId.value.trim();
      if (!body.target) { splitMsg.textContent = "Type the mural's number."; oldId.focus(); return; } }
    splitGo.disabled = true; splitMsg.textContent = "Moving files…";
    try {
      const r = await api("POST", `/mural/${m.id}/split`, body);
      if (live) {                                   // the site's own copy updates after the redeploy
        for (const e of [r.src, r.target]) {
          fixPaths(e); BY[e.id] = e;
          const k = DATA.murals.findIndex(x => x.id === e.id);
          k < 0 ? DATA.murals.push(e) : (DATA.murals[k] = e);
        }
      } else await load();
      FLASH = { id: m.id, msg: [`Moved ${r.moved.length} file${r.moved.length === 1 ? "" : "s"} to ${r.new ? "new mural " : ""}`,
        el("a", { href: `#/m/${r.mural}` }, `${r.mural} “${r.name}”`), `. ${r.left} left here.`,
        r.skipped.length ? ` ${r.skipped.length} skipped (already in ${r.mural}).` : "",
        r.missing.length ? ` ${r.missing.length} were listed but not on the drive; their entries moved anyway.` : "",
        el("br"), el("small", { class: "muted" }, live
          ? "Everyone sees it once the site redeploys, in a minute or two. The files on M: follow at your next build."
          : `Undo: ${r.undo_script}`)] };
      if (r.left > 1) SPLIT_AGAIN = m.id;
      route();
    } catch (err) { splitGo.disabled = false; splitMsg.textContent = "Not split: " + err.message; }
  };

  const msg = el("span", { class: "muted" });
  f.append(el("div", { class: "savebar" }, el("button", { type: "submit" }, "Save"), " ", msg));
  f.onsubmit = async (e) => {
    e.preventDefault(); msg.textContent = "Saving…";
    try {
      const r = await api("PUT", `/mural/${m.id}`, collect());
      const i = DATA.murals.findIndex(x => x.id === m.id);
      DATA.murals[i] = BY[m.id] = fixPaths(r.mural);
      msg.textContent = r.changed.length ? `Saved: ${r.changed.join(", ")}` : "Nothing changed.";
      if (r.changed.length) setTimeout(route, 600);
    } catch (err) { msg.textContent = "Not saved: " + err.message; }
  };
  count();
  wrap.append(f);
}

/* ---------------- photo viewer ---------------- */
const dlg = document.getElementById("viewer");
let cur = null;
function openViewer(title, items, i) { cur = { title, items, i }; show(); dlg.showModal(); }
function show() { const it = cur.items[cur.i]; dlg.querySelector("img").src = it.d;
  dlg.querySelector("figcaption").textContent = `${cur.title} — ${it.label}`; }
dlg.querySelector(".close").onclick = () => dlg.close();
dlg.querySelector(".prev").onclick = () => { cur.i = (cur.i - 1 + cur.items.length) % cur.items.length; show(); };
dlg.querySelector(".next").onclick = () => { cur.i = (cur.i + 1) % cur.items.length; show(); };
dlg.addEventListener("keydown", e => { if (e.key === "ArrowLeft") dlg.querySelector(".prev").click();
  if (e.key === "ArrowRight") dlg.querySelector(".next").click(); });
