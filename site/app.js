// Jeju Byeokhwa — public archive + admin editing.
// Data: the public files the Worker writes from the database (data/index.json, data/i/*.json for the
// index, data/m/M0001.json for one mural, data/f/*.json for photo file names). Until the first publish
// the site reads the old data/murals.json instead.
// Routes: #/map  #/murals  #/browse?mode=Tourism&q=…  #/topics  #/about  #/m/M0005
//         admin: #/changes  #/import
"use strict";

let INDEX = [], BY = {}, DETAIL = {}, FILES = null, PARTS = [], UPDATED = null, LEGACY = false;
let TOKEN = null, FLASH = null, SPLIT_AGAIN = null, TICKET = 0;
const view = document.getElementById("view");
const API = "/api";
// Web photos live in the photo storage (R2): p/<key>-t.webp (480 px) and p/<key>-d.webp (1600 px).
const STORE = "https://pub-5bc0dd1388294453b45e00f7a60bc4e5.r2.dev/";
const pic = (k, size) => k ? `${STORE}p/${k}-${size}.webp` : null;
const old = (p) => (p && p.startsWith("img/")) ? STORE + p : p;      // the old web copies (until the first publish)

const FACET_LABELS = { mode: "Mode", distinction: "Distinction", address: "Wall / art address", signifiers: "Signifiers",
  tags: "Tags", region: "Region (approx.)", status: "Status", years: "Year photographed" };
const VOCAB = {
  mode: ["Urban mural village", "Infrastructure", "Industrial", "Tourism"],
  distinction: ["Non-mural", "Boundary case"],
  address: ["Unidirectional", "Distributed", "Reflecting", "Transparent", "Auto-representation"],
  signifiers: ["Haenyeo / Jamsu", "Dol hareubang", "Mulheobeok (water-jar bearer)", "Jeongnang gate", "Horse", "Camellia",
    "Hallasan", "Oreum", "Sea life", "Whale", "Tangerine", "Cow", "Deer", "Flowers"],
};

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
const img = (m) => m.t;
const years = (m) => m.years.length ? (m.years.length > 1 ? `${m.years[0]}–${m.years.at(-1)}` : String(m.years[0])) : "";
const located = () => INDEX.filter(m => m.lat != null);
function facetValues(m, f) {
  if (f === "region") return [m.region || "Location unknown"];
  if (f === "status") return [m.status];
  if (f === "years") return m.years.map(String);
  return m.topics[f] || [];
}
function browseLink(f, v) { return `#/browse?${encodeURIComponent(f)}=${encodeURIComponent(v)}`; }
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* ---------------- load ---------------- */
const getJSON = async (u) => { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); };
function setIndex(list) {
  for (const m of list) { m.t ??= pic(m.cover, "t"); m.d ??= pic(m.cover, "d"); }
  INDEX = list.sort((a, b) => a.id.localeCompare(b.id));
  BY = Object.fromEntries(INDEX.map(m => [m.id, m]));
}
async function load() {
  const r = await fetch("data/index.json", { cache: "no-cache" });
  if (!r.ok) return loadLegacy();
  const man = await r.json();
  PARTS = man.parts; UPDATED = man.updated; LEGACY = false;
  const parts = await Promise.all(PARTS.map(p => getJSON(`data/i/${p}.json`)));
  setIndex(parts.flatMap(p => p.murals));
}
async function loadLegacy() {                        // the old single file, until the first publish
  const d = await getJSON("data/murals.json");
  LEGACY = true; UPDATED = d.meta.built_at; FILES = {};
  for (const m of d.murals) {
    const photos = m.photos.map(p => ({ ...p, t: old(p.t), d: old(p.d) }));
    const first = photos.find(p => p.kind === "photo") || photos[0];
    m.t = first ? first.t : old(m.cover?.t); m.d = first ? first.d : old(m.cover?.d);
    DETAIL[m.id] = { ...m, photos };
    FILES[m.id] = photos.map(p => [p.f, p.t]);
    delete m.photos;
  }
  setIndex(d.murals);
}
async function getDetail(id) {
  if (DETAIL[id]) return DETAIL[id];
  const d = await getJSON(`data/m/${id}.json`);
  d.t = pic(d.cover, "t"); d.d = pic(d.cover, "d");
  for (const p of d.photos) { p.t = pic(p.k, "t"); p.d = pic(p.k, "d"); }
  return DETAIL[id] = d;
}
async function loadFiles() {                         // photo file names, for Browse's search
  if (FILES) return;
  const parts = await Promise.all(PARTS.map(p => getJSON(`data/f/${p}.json`)));
  FILES = {};
  for (const part of parts) for (const [id, s] of Object.entries(part))
    FILES[id] = s ? s.split("\n").map(l => { const [f, k] = l.split("\t"); return [f, pic(k, "t")]; }) : [];
}
// After an admin change: read the index again and forget the changed murals' photos.
async function afterChange(ids) {
  for (const id of ids || []) { delete DETAIL[id]; }
  FILES = null;
  await load();
}
TOKEN = store.get("mm_token");
load().then(async () => { await checkSession(); route(); })
  .catch(e => view.replaceChildren(el("p", { class: "pad" }, "The archive couldn't load: " + e.message)));
addEventListener("hashchange", route);

/* ---------------- router ---------------- */
let map = null;
function route() {
  TICKET++;
  const h = location.hash || "#/map";
  const [path, qs] = h.slice(1).split("?");
  const q = new URLSearchParams(qs || "");
  const parts = path.split("/").filter(Boolean);
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.dataset.r === (parts[0] || "map")));
  if (map) { map.remove(); map = null; }
  view.replaceChildren(); view.scrollTop = 0;
  ({ map: viewMap, murals: viewMurals, browse: viewBrowse, topics: viewTopics, about: viewAbout,
     m: () => viewMural(parts[1]), import: viewImport, changes: viewChanges }[parts[0]] || viewMap)(q);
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
  const missing = INDEX.length - pts.length;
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
    if (m.d) parent.append(el("img", { class: "cover", src: m.d, loading: "lazy", alt: m.name,
      onclick: () => openViewer(m.name, [{ d: m.d, label: "Cover photo" }], 0) }));
    else parent.append(el("p", { class: "muted" }, "No photos published yet."));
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
// Murals load a few at a time as you scroll, so the page opens at once.
function viewMurals() {
  const wrap = el("div", { class: "pad" });
  wrap.append(el("p", { class: "muted" }, `${INDEX.length} murals, in catalogue order. Click a title for its page.`));
  const end = el("div");
  wrap.append(end); view.append(wrap);
  let next = 0;
  const more = () => {
    for (const m of INDEX.slice(next, next + 12)) {
      const a = el("article", { class: "mural", id: m.id });
      a.append(el("h2", {}, el("a", { href: `#/m/${m.id}` }, m.name)),
        el("div", { class: "muted" }, [m.id, years(m), m.region].filter(Boolean).join(" · "), " ",
          m.lat != null ? el("a", { href: `#/map?focus=${m.id}` }, "· on map →") : null));
      wrap.insertBefore(a, end);
      getDetail(m.id).then(d => photoStrips(d, a)).catch(() => a.append(el("p", { class: "muted" }, "Its photos couldn't load.")));
    }
    next += 12;
    if (next >= INDEX.length) { seen.disconnect(); end.remove(); }
  };
  const seen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) more(); }, { root: view, rootMargin: "1200px" });
  seen.observe(end);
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
    INDEX.forEach(m => facetValues(m, f).forEach(v => vals.set(v, (vals.get(v) || 0) + 1)));
    if (!vals.size) continue;
    const s = el("select", { title: FACET_LABELS[f] }, el("option", { value: "" }, `${FACET_LABELS[f]}: all`));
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
  const ticket = TICKET;
  const apply = () => {
    const p = new URLSearchParams();
    if (search.value.trim()) p.set("q", search.value.trim());
    for (const [f, s] of Object.entries(sel)) if (s.value) p.set(f, s.value);
    history.replaceState(null, "", "#/browse" + (p.toString() ? "?" + p : ""));
    const needle = search.value.trim().toLowerCase();
    if (needle && !FILES) {                          // file names load the first time someone searches
      loadFiles().then(() => { if (ticket === TICKET) apply(); }).catch(() => {});
    }
    const files = (m) => (FILES && FILES[m.id]) || [];
    const hits = INDEX.filter(m => {
      if (needle && !`${m.id} ${m.name} ${m.name_ko || ""} ${m.description} ${m.artist || ""}`.toLowerCase().includes(needle)
          && !files(m).some(([f]) => f.toLowerCase().includes(needle))) return false;
      for (const [f, s] of Object.entries(sel)) {
        if (!s.value) continue;
        if (f === "admin") { if (s.value === "noloc" ? m.lat != null : m.topics_reviewed) return false; continue; }
        if (!facetValues(m, f).includes(s.value)) return false;
      }
      return true;
    });
    count.textContent = `${hits.length} of ${INDEX.length} murals`;
    grid.replaceChildren(...hits.map(m => card(m, needle, files(m))));
  };
  search.oninput = apply; Object.values(sel).forEach(s => s.onchange = apply);
  apply();
}
function card(m, needle, all) {
  const files = needle ? all.filter(([f]) => f.toLowerCase().includes(needle)) : [];
  return el("a", { class: "card", href: `#/m/${m.id}` },
    el("img", { src: (files[0] && files[0][1]) || img(m) || "", alt: "", loading: "lazy" }),
    el("div", {}, el("strong", {}, m.name), el("br"),
      el("small", {}, [m.id, years(m), m.lat == null ? "no location yet" : m.region].filter(Boolean).join(" · ")),
      ...(files.length ? [el("br"), el("small", { class: "muted" },
        files.slice(0, 3).map(([f]) => f).join(", ") + (files.length > 3 ? ` and ${files.length - 3} more` : ""))] : [])));
}

/* ---------------- Topics ---------------- */
function viewTopics() {
  const wrap = el("div", { class: "pad" }, el("h1", {}, "Browse by topic"),
    el("p", { class: "muted" }, "Modes, distinctions and modes of address follow the typology in “Byeokhwa on Jeju Island: Four Modes of Located Representation.” Topics marked as not yet reviewed were suggested automatically from mural titles."));
  const cols = el("div", { class: "topiccols" });
  for (const f of FACETS) {
    const vals = new Map();
    INDEX.forEach(m => facetValues(m, f).forEach(v => vals.set(v, (vals.get(v) || 0) + 1)));
    const vocab = (VOCAB[f] || []);
    vocab.forEach(v => vals.has(v) || vals.set(v, 0));
    if (!vals.size) continue;
    const ul = el("ul");
    const order = [...vals].sort((a, b) => f === "years" ? a[0].localeCompare(b[0]) :
      (vocab.includes(a[0]) && vocab.includes(b[0]) ? vocab.indexOf(a[0]) - vocab.indexOf(b[0]) : b[1] - a[1]));
    for (const [v, n] of order)
      ul.append(el("li", {}, n ? el("a", { href: browseLink(f, v) }, v) : el("span", { class: "muted" }, v), ` (${n})`));
    cols.append(el("section", {}, el("h2", {}, FACET_LABELS[f]), ul));
  }
  const unrev = INDEX.filter(m => !m.topics_reviewed).length;
  wrap.append(el("p", { class: "unrev" }, `${unrev} of ${INDEX.length} murals have topics that are suggestions, not yet reviewed.`), cols);
  view.append(wrap);
}

/* ---------------- About ---------------- */
function viewAbout() {
  view.append(el("div", { class: "pad", style: "max-width:46rem" },
    el("h1", {}, "About"),
    el("p", {}, "A public scholarship archive of the murals (byeokhwa, 벽화) of Jeju Island, documented in photographs by Grant Leuning since 2013. Each mural has one entry, and all the photographs of it are kept together across the years they were taken."),
    el("p", {}, "The murals are grouped by four modes — urban mural villages, infrastructure murals, industrial murals and tourism murals — with two further distinctions: non-murals, and boundary cases that belong to more than one mode."),
    el("p", { class: "muted" }, `Data updated ${UPDATED || "—"}.`)));
}

/* ---------------- One mural ---------------- */
async function viewMural(id) {
  const ticket = TICKET;
  const m = BY[id];
  if (!m) return TOKEN ? removedMural(id) : view.append(el("div", { class: "pad" }, el("p", {}, `No mural ${id}.`)));
  let d;
  try { d = await getDetail(id); } catch (e) { d = { ...m, photos: [] }; }
  if (ticket !== TICKET) return;
  const wrap = el("div", { class: "pad" });
  wrap.append(el("p", { class: "muted" }, el("a", { href: "#/browse" }, "← Browse")),
    el("h1", {}, d.name, d.name_ko ? el("span", { class: "muted" }, ` · ${d.name_ko}`) : null));
  if (TOKEN) wrap.append(removeBar(d));
  if (FLASH && FLASH.id === d.id) { wrap.append(el("p", { class: "flash" }, ...FLASH.msg)); FLASH = null; }
  const dl = el("dl", { class: "meta" });
  const row = (k, v) => v && dl.append(el("dt", {}, k), el("dd", {}, v));
  row("ID", d.id); row("Artist", d.artist); row("Photographed", years(d));
  row("Region", d.region); row("Status", d.status !== "unknown" ? d.status : null);
  row("Location", d.lat != null ? el("span", {}, `${d.lat.toFixed(6)}, ${d.lon.toFixed(6)} `,
    el("a", { href: `#/map?focus=${d.id}` }, "on the map →")) : "not yet located");
  wrap.append(dl);
  const chips = el("div", { class: "chips" });
  for (const f of ["mode", "distinction", "address", "signifiers", "tags"])
    (d.topics[f] || []).forEach(v => chips.append(el("a", { href: browseLink(f, v), title: FACET_LABELS[f] }, v)));
  if (chips.childNodes.length) wrap.append(chips, ...(d.topics_reviewed ? [] : [el("div", { class: "unrev" }, "Topics suggested automatically; not yet reviewed.")]));
  if (d.description) wrap.append(...d.description.split(/\n{2,}/).map(t => el("p", {}, t)));
  if (d.lat != null) {
    const mm = el("div", { class: "mm" }); wrap.append(mm);
    setTimeout(() => { map = baseMap(mm, { scrollWheelZoom: false }); map.setView([d.lat, d.lon], 16);
      others(map, d.id); L.circleMarker([d.lat, d.lon], dot(true)).addTo(map); }, 0);
  }
  photoStrips(d, wrap);
  view.append(wrap);
  if (TOKEN && !LEGACY) editForm(d, wrap);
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
async function checkSession() {
  if (!TOKEN) return adminBar();
  try { const s = await api("GET", "/session"); if (!s.admin) setToken(null); } catch { setToken(null); }
  adminBar();
}
function adminBar() {
  const b = document.getElementById("adminbar");
  b.replaceChildren();
  if (TOKEN) b.append("Admin mode · ", el("a", { href: "#/browse?admin=noloc" }, "needs location"), " · ",
    el("a", { href: "#/changes" }, "changes"), " · ", el("a", { href: "#/import" }, "import"), " · ",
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
    setToken(r.token); document.getElementById("pw").value = ""; await checkSession();
    document.getElementById("login").close(); route();
  } catch (err) {
    msg.textContent = /404|405|Failed to fetch|unknown/i.test(err.message)
      ? "Admin editing isn't available on this copy of the site." : err.message;
  }
};

// An Undo button for one change (its history number). `then` runs after a successful undo.
function undoButton(hid, then) {
  const note = el("span", { class: "muted" });
  const b = el("button", { type: "button", onclick: async () => {
    b.disabled = true; note.textContent = " Undoing…";
    try { const r = await api("POST", `/undo/${hid}`); await afterChange(r.murals); note.textContent = " Undone."; if (then) then(r); }
    catch (err) { b.disabled = false; note.textContent = " Not undone: " + err.message; }
  } }, "Undo");
  return el("span", {}, b, note);
}

/* Rewrite every public file from the database, 20 murals at a time (after the import, or to repair). */
async function publishAll(say, bar) {
  const { ids } = await api("GET", "/publish");
  bar.max = ids.length; bar.value = 0;
  for (let i = 0; i < ids.length; i += 20) {
    const part = ids.slice(i, i + 20);
    for (let tries = 0; ; tries++) {
      try { await api("POST", "/publish", { ids: part }); break; }
      catch (e) { if (tries === 2) { say(`Stopped at ${part[0]}: ${e.message}. Pressing Publish again starts over safely.`); return false; } }
    }
    bar.value = i + part.length;
  }
  FILES = null; DETAIL = {}; await load();
  say(`Published ${ids.length} murals. The site now reads the database's copy.`);
  return true;
}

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
  const pub = el("button", { type: "button" }, "Publish the public files");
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
    await dbStatus(); say("Import finished. Next: Check web copies, then Publish the public files.");
  };
  check.onclick = async () => {
    check.disabled = true;
    const have = new Set(); let cursor = null;
    bar.max = imp.photos.length * 2; bar.value = 0;
    do {
      const r = await api("GET", "/storage/list" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""));
      r.keys.forEach(k => have.add(k)); cursor = r.cursor; bar.value = Math.min(have.size, bar.max);
    } while (cursor);
    const missing = imp.photos.filter(p => !have.has(`p/${p.key}-t.webp`) || !have.has(`p/${p.key}-d.webp`));
    say(`Photo storage: ${have.size} files under p/. Photos missing a web copy: ${missing.length}.`);
    missing.slice(0, 50).forEach(p => say("  missing: " + p.key + "  " + p.file));
    check.disabled = false;
  };
  pub.onclick = async () => { pub.disabled = true; say("Publishing…"); await publishAll(say, bar); pub.disabled = false; };
  wrap.append(el("h1", {}, "Import into the database"),
    el("p", {}, "Choose import.json. Nothing is written until you press Import. Rows already in the database are skipped, so pressing it again is harmless."),
    el("p", {}, file), el("p", {}, go, " ", check),
    el("p", {}, "Publish rewrites the files visitors read, from the database. Every edit does this for its own murals; this button does it for all of them, after the import or as a repair."),
    el("p", {}, pub), bar, status);
}

/* Changes: every admin action, newest first, each with Undo. */
async function viewChanges() {
  const wrap = el("div", { class: "pad" });
  view.append(wrap);
  if (!TOKEN) { wrap.append(el("p", {}, "Log in as admin first.")); return; }
  wrap.append(el("h1", {}, "Changes"), el("p", { class: "muted" },
    "Every edit, split, merge and removal, newest first. Undo puts a change back; if the same mural changed again later, undo the later change first."));
  const list = el("div"); wrap.append(list);
  const more = el("button", { type: "button" }, "Older changes");
  let before = 0;
  const page = async () => {
    more.disabled = true;
    let r; try { r = await api("GET", "/history" + (before ? `?before=${before}` : "")); }
    catch (e) { list.append(el("p", {}, "Couldn't load the changes: " + e.message)); return; }
    for (const c of r.changes) {
      const links = c.murals.flatMap(id => [el("a", { href: `#/m/${id}` }, id), " "]);
      list.append(el("p", {}, el("small", { class: "muted" }, `#${c.id} · ${new Date(c.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · `), links,
        c.summary || c.action, " ",
        c.undone ? el("span", { class: "muted" }, "(undone)") : c.undoable ? undoButton(c.id, () => route()) : null));
      before = c.id;
    }
    if (!r.changes.length && !before) list.append(el("p", { class: "muted" }, "No changes yet."));
    if (r.changes.length === 50) { more.disabled = false; list.after(more); } else more.remove();
  };
  more.onclick = page;
  page();
}

/* A removed mural, for admin: what it was, and Restore. */
async function removedMural(id) {
  const wrap = el("div", { class: "pad" }); view.append(wrap);
  let r; try { r = await api("GET", `/mural/${id}`); } catch (e) { wrap.append(el("p", {}, `No mural ${id}.`)); return; }
  const m = r.record;
  if (!m.removed_at) { wrap.append(el("p", {}, `${id} is in the database but not yet in the public files. Publish from the Import page.`)); return; }
  const msg = el("span", { class: "muted" });
  const btn = el("button", { type: "button", onclick: async () => {
    btn.disabled = true; msg.textContent = " Restoring…";
    try { const x = await api("POST", `/mural/${id}/restore`); await afterChange(x.murals); route(); }
    catch (err) { btn.disabled = false; msg.textContent = " Not restored: " + err.message; }
  } }, "Restore");
  wrap.append(el("h1", {}, `${id} “${m.name}”`),
    el("p", {}, `Removed ${m.removed_at.slice(0, 10)}. It has ${plural(r.photos.length, "photo")}. `, btn, msg));
}

function removeBar(m) {
  const msg = el("span", { class: "muted" });
  const btn = el("button", { type: "button", class: "danger", onclick: async () => {
    btn.disabled = true; msg.textContent = " Removing…";
    let r; try { r = await api("POST", `/mural/${m.id}/remove`); await afterChange(r.murals); }
    catch (err) { btn.disabled = false; msg.textContent = " Not removed: " + err.message; return; }
    view.replaceChildren(el("div", { class: "pad" }, el("h1", {}, `${m.id} removed`),
      el("p", {}, `“${m.name}” is off the site. `, undoButton(r.history, () => { FLASH = { id: m.id, msg: ["Undone."] }; go(`#/m/${m.id}`); })),
      el("p", {}, el("a", { href: "#/browse" }, "← Browse"))));
  } }, "Remove this mural");
  // Merge: every photo goes to the other mural, and this one is removed (its number retired)
  const into = el("input", { type: "text", placeholder: "M0000", size: 7 });
  const merge = el("button", { type: "button", onclick: async () => {
    const t = into.value.trim(); if (!t) { into.focus(); return; }
    merge.disabled = true; msg.textContent = " Merging…";
    let r; try { r = await api("POST", `/mural/${m.id}/merge`, { target: t }); await afterChange(r.murals); }
    catch (err) { merge.disabled = false; msg.textContent = " Not merged: " + err.message; return; }
    FLASH = { id: r.mural, msg: [`Merged ${m.id} “${m.name}” into this mural (${plural(r.moved, "photo")} moved). `,
      undoButton(r.history, () => { FLASH = { id: m.id, msg: ["Undone."] }; go(`#/m/${m.id}`); })] };
    go(`#/m/${r.mural}`);
  } }, "Merge");
  into.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); merge.click(); } };
  return el("div", { class: "admintop" }, btn, " · Merge into ", into, " ", merge, msg);
}

function go(h) { if (location.hash === h) route(); else location.hash = h; }   // hashchange does the route

async function editForm(m, wrap) {
  let rec, photos;
  try { const got = await api("GET", `/mural/${m.id}`); rec = got.record; photos = got.photos; }
  catch (e) { wrap.prepend(el("p", { class: "unrev" }, `Admin: couldn't load ${m.id} for editing (${e.message}).`)); return; }
  const f = el("form", { class: "edit" });
  const txt = (name, label, val, attrs = {}) => { const i = el("input", { type: "text", name, value: val ?? "", ...attrs });
    f.append(el("label", {}, label), i); return i; };
  f.append(el("strong", {}, `Editing ${m.id}`), el("span", { class: "muted" }, " — saves straight into the database; Undo is under Changes"));

  // ---- photos first: click to show / hide; or mark photos to split off
  const tiles = [];                                  // {p, fig, on, mark, cap, was, wasCap, cov}
  let splitting = false, anchor = null, cover = rec.cover_key || m.cover;
  const ph = el("div", { class: "ph" });
  const info = el("span", { class: "muted" });
  const paint = (t) => { t.fig.classList.toggle("off", !t.on); t.fig.classList.toggle("mark", splitting && t.mark);
    t.cov.replaceChildren(t.p.key === cover ? el("strong", {}, "cover") : "make cover"); };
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
  photos.forEach((p, n) => {
    const where = p.lat != null ? `GPS ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}` : "no GPS";
    const box = el("div", { class: "pic", title: [p.file, p.captured, p.camera, where].filter(Boolean).join("\n"), onclick: (e) => click(n, e.shiftKey) },
      el("img", { src: pic(p.key, "t"), alt: "", loading: "lazy",
        onerror: (e) => e.target.replaceWith(el("div", { class: "nopic" }, p.kind, el("br"), p.file)) }));
    const cap = el("input", { type: "text", value: p.caption || "", placeholder: "caption" });
    const cov = el("a", { href: "#", class: "muted", onclick: (e) => { e.preventDefault(); cover = p.key; tiles.forEach(paint); } });
    const fig = el("figure", {}, box, el("div", {}, `${p.captured ? p.captured.slice(0, 10) : p.year || "—"} · ${p.kind} · `, cov), cap);
    const t = { p, fig, on: !p.hidden, mark: false, cap, was: p.hidden, wasCap: p.caption || "", cov };
    tiles.push(t); ph.append(fig);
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
  f.append(el("label", {}, "Private notes (kept in the database, never published)"), notes);

  const topicInputs = {};
  for (const k of ["mode", "distinction", "address", "signifiers"]) {
    const cur = rec.topics?.[k] || [];
    const box = el("div", { class: "checks" });
    const vocab = [...new Set([...(VOCAB[k] || []), ...cur])];
    topicInputs[k] = vocab.map(v => { const c = el("input", { type: "checkbox", value: v, checked: cur.includes(v) });
      box.append(el("label", {}, c, " ", v)); return c; });
    f.append(el("label", {}, FACET_LABELS[k]), box);
  }
  const extraSig = txt("sig_extra", "Other signifiers (comma separated, added to the list above)", "");
  const tags = txt("tags", "Tags (comma separated)", (rec.topics?.tags || []).join(", "));
  if (!rec.topics_reviewed)
    f.append(el("p", { class: "unrev" }, "These topics are automatic suggestions. Saving marks them reviewed."));

  const lat = el("input", { type: "number", step: "any", value: rec.lat ?? "" });
  const lon = el("input", { type: "number", step: "any", value: rec.lon ?? "" });
  f.append(el("label", {}, "Location (latitude, longitude) — or click the map below"),
    el("div", { class: "two" }, lat, lon));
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
    const ph = {};
    for (const t of tiles)
      if (!t.on !== t.was || t.cap.value.trim() !== t.wasCap) ph[t.p.key] = { hidden: !t.on, caption: t.cap.value };
    return { name: name.value, name_ko: nameKo.value, artist: artist.value, status: status.value,
      description: desc.value, notes: notes.value, topics, photos: ph, cover_key: cover || null,
      location: { lat: lat.value, lon: lon.value } };
  };
  const initial = JSON.stringify(collect());

  splitGo.onclick = async () => {
    if (JSON.stringify(collect()) !== initial) { splitMsg.textContent = "Save your other changes first: splitting reloads this mural."; return; }
    const body = { keys: tiles.filter(t => t.mark).map(t => t.p.key) };
    if (toNew.checked) { body.target = "new"; body.name = newName.value.trim();
      if (!body.name) { splitMsg.textContent = "Give the new mural a name."; newName.focus(); return; } }
    else { body.target = oldId.value.trim();
      if (!body.target) { splitMsg.textContent = "Type the mural's number."; oldId.focus(); return; } }
    splitGo.disabled = true; splitMsg.textContent = "Moving photos…";
    try {
      const r = await api("POST", `/mural/${m.id}/split`, body);
      await afterChange(r.murals);
      FLASH = { id: m.id, msg: [`Moved ${plural(r.moved, "photo")} to ${r.new ? "new mural " : ""}`,
        el("a", { href: `#/m/${r.mural}` }, `${r.mural} “${r.name}”`), `. ${r.left} left here. `,
        r.skipped ? `${r.skipped} were already in ${r.mural}. ` : "", undoButton(r.history, () => { FLASH = { id: m.id, msg: ["Undone."] }; route(); })] };
      if (r.left > 1) SPLIT_AGAIN = m.id;
      route();
    } catch (err) { splitGo.disabled = false; splitMsg.textContent = "Not split: " + err.message; }
  };
  if (SPLIT_AGAIN === m.id) {               // just split something off: stay in split mode for the next group
    SPLIT_AGAIN = null; setSplit(true); setTimeout(() => splitBar.scrollIntoView({ block: "start" }), 50); }

  const msg = el("span", { class: "muted" });
  f.append(el("div", { class: "savebar" }, el("button", { type: "submit" }, "Save"), " ", msg));
  f.onsubmit = async (e) => {
    e.preventDefault(); msg.textContent = "Saving…";
    try {
      const r = await api("PUT", `/mural/${m.id}`, collect());
      if (!r.changed.length) { msg.textContent = "Nothing changed."; return; }
      await afterChange(r.murals);
      FLASH = { id: m.id, msg: [`Saved: ${r.changed.join(", ")}. `, undoButton(r.history, () => { FLASH = { id: m.id, msg: ["Undone."] }; route(); })] };
      route();
    } catch (err) { msg.textContent = "Not saved: " + err.message; }
  };
  tiles.forEach(paint); count();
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
