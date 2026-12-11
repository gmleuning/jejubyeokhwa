// Jeju Byeokhwa — public archive + admin editing.
// Data: the public files the Worker writes from the database (data/index.json, data/i/*.json for the
// index, data/m/M0001.json for one mural, data/f/*.json for photo file names). Until the first publish
// the site reads the old data/murals.json instead.
// Routes: #/map  #/murals  #/browse?mode=Tourism&q=…  #/topics  #/about  #/m/M0005
//         admin: #/changes  #/import  #/timeline?at=2016-08-05 16:12:42  #/sames
"use strict";

let INDEX = [], BY = {}, DETAIL = {}, FILES = null, PARTS = [], UPDATED = null, LEGACY = false;
let TOKEN = null, SPLIT_AGAIN = null, TICKET = 0, LAST_LIST = null;
let SESS = null, NOTSAME = null;            // admin: when each mural was photographed; pairs marked not the same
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
  if (parts[0] !== "m") LAST_LIST = h;         // where Save takes you back to
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.dataset.r === (parts[0] || "map")));
  if (map) { map.remove(); map = null; }
  view.replaceChildren(); view.scrollTop = 0;
  ({ map: viewMap, murals: viewMurals, browse: viewBrowse, topics: viewTopics, about: viewAbout,
     m: () => viewMural(parts[1]), import: viewImport, changes: viewChanges,
     timeline: viewTimeline, sames: viewSames }[parts[0]] || viewMap)(q);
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
// The photos sit right under the title. For admin those same photos are the editing surface (click to
// hide or show, or to mark for a split), and the record's fields sit in a column on the right.
function chipLinks(topics) {
  const out = [];
  for (const f of ["mode", "distinction", "address", "signifiers", "tags"])
    (topics[f] || []).forEach(v => out.push(el("a", { href: browseLink(f, v), title: FACET_LABELS[f] }, v)));
  return out;
}
async function viewMural(id) {
  const ticket = TICKET;
  const m = BY[id];
  if (!m) return TOKEN ? removedMural(id) : view.append(el("div", { class: "pad" }, el("p", {}, `No mural ${id}.`)));
  const admin = !!TOKEN && !LEGACY;
  const [d, got] = await Promise.all([getDetail(id).catch(() => ({ ...m, photos: [] })),
    admin ? api("GET", `/mural/${id}`).catch(e => ({ error: e.message })) : null]);
  if (ticket !== TICKET) return;
  const main = el("div", { class: "mmain" });
  const page = el("div", { class: "mpage" + (admin ? " admin" : "") }, main);
  const h1 = el("h1", {}, d.name, d.name_ko ? el("span", { class: "muted" }, ` · ${d.name_ko}`) : null);
  const photoBox = el("div", { class: "photos" });
  main.append(el("p", { class: "muted" }, el("a", { href: "#/browse" }, "← Browse")), h1, photoBox);
  const dl = el("dl", { class: "meta" });
  const row = (k, v) => v && dl.append(el("dt", {}, k), el("dd", {}, v));
  row("ID", d.id); row("Artist", d.artist); row("Photographed", years(d));
  row("Region", d.region); row("Status", d.status !== "unknown" ? d.status : null);
  row("Location", d.lat != null ? el("span", {}, `${d.lat.toFixed(6)}, ${d.lon.toFixed(6)} `,
    el("a", { href: `#/map?focus=${d.id}` }, "on the map →")) : "not yet located");
  const chips = el("div", { class: "chips" }, ...chipLinks(d.topics));
  main.append(dl, chips);
  if (!d.topics_reviewed && chips.childNodes.length) main.append(el("div", { class: "unrev" }, "Topics suggested automatically; not yet reviewed."));
  if (d.description) main.append(...d.description.split(/\n{2,}/).map(t => el("p", {}, t)));
  view.append(page);
  if (admin && got && got.record) return adminMural(d, got, { page, h1, photoBox, chips });
  if (admin && got && got.error) main.prepend(el("p", { class: "unrev" }, `Admin: couldn't load ${id} for editing (${got.error}).`));
  photoStrips(d, photoBox);
  if (d.lat != null) {
    const mm = el("div", { class: "mm" }); main.append(mm);
    setTimeout(() => { map = baseMap(mm, { scrollWheelZoom: false }); map.setView([d.lat, d.lon], 16);
      others(map, d.id); L.circleMarker([d.lat, d.lon], dot(true)).addTo(map); }, 0);
  }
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
    el("a", { href: "#/timeline" }, "timeline"), " · ", el("a", { href: "#/sames" }, "possibly the same"), " · ",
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

// A message at the bottom of the screen that stays when the page changes (Saved … Undo).
const toastBox = el("div", { id: "toast", role: "status" });
document.body.append(toastBox);
function toast(...parts) {
  toastBox.replaceChildren(el("div", {}, ...parts, " ",
    el("button", { type: "button", class: "x", title: "Close", onclick: () => toastBox.replaceChildren() }, "×")));
}
const undoneThenReload = () => { toast("Undone."); route(); };

function go(h) { if (location.hash === h) route(); else location.hash = h; }   // hashchange does the route
const backToList = () => go(LAST_LIST || "#/browse");

/* ---- "possibly the same": murals close together, or photographed in the same few minutes ---- */
const SAME_NEAR = 40, SAME_GAP = 20, SAME_WIDE = 150;    // metres; minutes; metres
const bucketNum = (b) => Date.parse(b.replace(" ", "T") + "0:00Z") / 600000;      // "2016-08-05 16:1" -> 10-minute step
const bucketTime = (n) => new Date(n * 600000).toISOString().slice(0, 16).replace("T", " ") + ":00";
async function loadSessions(force) {
  if (SESS && !force) return;
  const r = await api("GET", "/sessions");
  SESS = {};
  for (const [id, bs] of Object.entries(r.sessions)) SESS[id] = bs.map(bucketNum).sort((a, b) => a - b);
  NOTSAME = new Set(r.notSame.map(p => p.join("|")));
}
function metres(a, b) {
  if (a.lat == null || b.lat == null) return null;
  const x = (b.lon - a.lon) * Math.cos(a.lat * Math.PI / 180) * 111320, y = (b.lat - a.lat) * 110540;
  return Math.hypot(x, y);
}
function closestVisit(a, b) {                       // the two murals' photos taken closest in time
  const A = SESS[a] || [], B = SESS[b] || [];
  let i = 0, j = 0, best = Infinity, at = null;
  while (i < A.length && j < B.length) {
    const g = Math.abs(A[i] - B[j]);
    if (g < best) { best = g; at = Math.min(A[i], B[j]); }
    if (A[i] < B[j]) i++; else j++;
  }
  return at == null ? null : { min: best * 10, at };
}
function sameScore(a, b) {
  if (NOTSAME.has([a.id, b.id].sort().join("|"))) return null;
  const d = metres(a, b);
  if (d != null && d > SAME_WIDE) return null;
  const c = closestVisit(a.id, b.id);
  const near = d != null && d <= SAME_NEAR, together = c && c.min <= SAME_GAP;
  if (!near && !together) return null;
  return { a, b, d, g: c ? c.min : null, at: c ? c.at : null,
    score: (d == null ? 2.5 : d / SAME_NEAR) + (c ? Math.min(c.min, 50) / SAME_GAP : 2.5) };
}
const sameCandidates = (id, n) => INDEX.filter(o => o.id !== id).map(o => sameScore(BY[id], o)).filter(Boolean)
  .sort((x, y) => x.score - y.score).slice(0, n);
function allSamePairs() {
  const out = [];
  for (let i = 0; i < INDEX.length; i++) for (let j = i + 1; j < INDEX.length; j++) {
    const s = sameScore(INDEX[i], INDEX[j]); if (s) out.push(s);
  }
  return out.sort((x, y) => x.score - y.score);
}
function sameReason(x) {
  return [x.d != null ? `${Math.round(x.d)} m apart` : "one has no location yet",
    x.g == null ? null : x.g === 0 ? "photographed in the same 10 minutes" : x.g <= SAME_GAP ? `photographed about ${x.g} minutes apart` : "photographed on different visits"]
    .filter(Boolean).join(", ");
}
// Merge `from` into `into` (from's photos move, from is removed). Returns the API's answer.
async function mergeMurals(from, into) {
  const r = await api("POST", `/mural/${from}/merge`, { target: into });
  await afterChange(r.murals); SESS = null;
  toast(`Merged ${from} into `, el("a", { href: `#/m/${r.mural}` }, `${r.mural} “${r.name}”`), ` (${plural(r.moved, "photo")} moved). `,
    undoButton(r.history, undoneThenReload));
  return r;
}
async function markNotSame(a, b, undo) {
  await api("POST", "/notsame", { a, b, undo: !!undo });
  const k = [a, b].sort().join("|");
  if (NOTSAME) undo ? NOTSAME.delete(k) : NOTSAME.add(k);
}
function keepButtons(x, keepA, keepB, onDone) {     // x: a candidate pair; buttons that merge one into the other
  const msg = el("span", { class: "muted" });
  const b1 = el("button", { type: "button", title: `Move ${x.b.id}'s photos into ${x.a.id} and remove ${x.b.id}` }, keepA);
  const b2 = el("button", { type: "button", title: `Move ${x.a.id}'s photos into ${x.b.id} and remove ${x.a.id}` }, keepB);
  const ns = el("button", { type: "button", title: "Stop suggesting this pair" }, "Not the same");
  const run = async (btn, fn) => { [b1, b2, ns].forEach(b => b.disabled = true); msg.textContent = " Working…";
    try { await fn(); } catch (e) { [b1, b2, ns].forEach(b => b.disabled = false); msg.textContent = " " + e.message; } };
  b1.onclick = () => run(b1, async () => onDone("merge", await mergeMurals(x.b.id, x.a.id)));
  b2.onclick = () => run(b2, async () => onDone("merge", await mergeMurals(x.a.id, x.b.id)));
  ns.onclick = () => run(ns, async () => {
    await markNotSame(x.a.id, x.b.id);
    toast(`${x.a.id} and ${x.b.id} won't be suggested again. `, el("button", { type: "button", onclick: async () => {
      await markNotSame(x.a.id, x.b.id, true); toast("Undone."); route(); } }, "Undo"));
    onDone("notsame");
  });
  const tl = x.at != null ? el("a", { href: `#/timeline?at=${encodeURIComponent(bucketTime(x.at))}` }, "timeline") : null;
  return el("span", { class: "keep" }, b1, " ", b2, " ", ns, tl ? " · " : null, tl, msg);
}

/* ---- the mural page, for admin ---- */
function adminMural(d, got, { page, h1, photoBox, chips }) {
  const id = d.id, rec = got.record;
  const side = el("aside", { class: "side" });
  page.append(side);
  let nameVal = rec.name, cover = rec.cover_key || d.cover, splitting = false, anchor = null, saving = false;
  const tiles = got.photos.map((p, n) => ({ p, n, on: !p.hidden, mark: false, cap: p.caption || "", fig: null, badge: null }));

  // ---- the title: click to rename; Enter saves and goes back
  const showTitle = () => { h1.replaceChildren(nameVal, rec.name_ko ? el("span", { class: "muted" }, ` · ${rec.name_ko}`) : null); };
  h1.classList.add("editable"); h1.title = "Click to rename";
  h1.onclick = () => {
    if (h1.querySelector("input")) return;
    const i = el("input", { type: "text", class: "title", value: nameVal });
    h1.replaceChildren(i); i.focus(); i.select();
    i.oninput = () => { if (i.value.trim()) nameVal = i.value.trim(); dirty(); };
    i.onkeydown = (e) => {
      if (e.key === "Enter") { e.preventDefault(); save(); }
      else if (e.key === "Escape") { nameVal = rec.name; showTitle(); dirty(); }
    };
    i.onblur = () => setTimeout(() => { if (!saving) showTitle(); }, 0);
  };

  // ---- the photos: click to hide or show (or to mark for a split); shift-click for a range
  const info = el("p", { class: "muted small" });
  const paint = (t) => { if (!t.fig) return;
    t.fig.classList.toggle("off", !t.on); t.fig.classList.toggle("mark", splitting && t.mark);
    t.badge.textContent = [t.p.key === cover ? "cover" : "", t.cap ? "caption" : ""].filter(Boolean).join(" · "); };
  const count = () => {
    const off = tiles.filter(t => !t.on).length, marked = tiles.filter(t => t.mark).length;
    info.textContent = splitting
      ? `${marked} of ${tiles.length} marked to split off. Click the photos that belong to a different mural; shift-click for a range.`
      : `${tiles.length} photos · ${tiles.length - off} shown · ${off} hidden. Click a photo to hide or show it; shift-click for a range; ⤢ opens it large, with its caption.`;
    splitGo.disabled = !marked;
  };
  const click = (n, shift) => {
    const key = splitting ? "mark" : "on", val = !tiles[n][key];
    const [a, b] = shift && anchor != null ? [Math.min(anchor, n), Math.max(anchor, n)] : [n, n];
    for (let k = a; k <= b; k++) { tiles[k][key] = val; paint(tiles[k]); }
    anchor = n; count(); dirty();
  };
  const viewerItems = () => tiles.map(t => ({ d: pic(t.p.key, "d"),
    label: [t.p.captured || t.p.year || "undated", t.p.file, t.on ? null : "hidden"].filter(Boolean).join(" · ") }));
  const viewerControls = (i) => {
    const t = tiles[i];
    const cap = el("input", { type: "text", class: "vcap", value: t.cap, placeholder: "caption (Enter: next photo)" });
    cap.oninput = () => { t.cap = cap.value; paint(t); dirty(); };
    cap.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); dlg.querySelector(".next").click(); } };
    const cov = el("button", { type: "button", disabled: t.p.key === cover },
      t.p.key === cover ? "This is the cover" : "Make cover");
    cov.onclick = () => { cover = t.p.key; tiles.forEach(paint); dirty(); show(); };
    const hide = el("button", { type: "button" }, t.on ? "Hide this photo" : "Show this photo");
    hide.onclick = () => { t.on = !t.on; paint(t); count(); dirty(); cur.items = viewerItems(); show(); };
    const tl = t.p.captured ? el("a", { href: `#/timeline?at=${encodeURIComponent(t.p.captured)}&key=${t.p.key}&m=${id}`,
      onclick: () => dlg.close() }, "On the timeline") : null;
    setTimeout(() => cap.focus(), 0);
    return el("div", { class: "vtools" }, cap, " ", cov, " ", hide, tl ? " · " : null, tl);
  };
  const groups = new Map();
  tiles.forEach(t => { const y = t.p.year ?? "Undated"; if (!groups.has(y)) groups.set(y, []); groups.get(y).push(t); });
  const grid = el("div");
  for (const [y, ts] of groups) {
    const strip = el("div", { class: "strip" });
    for (const t of ts) {
      const p = t.p, where = p.lat != null ? `GPS ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}` : "no GPS";
      t.badge = el("span", { class: "badge" });
      t.fig = el("figure", { class: "tile", title: [p.file, p.captured, p.camera, where, p.caption].filter(Boolean).join("\n"),
        onclick: (e) => click(t.n, e.shiftKey) },
        el("img", { src: pic(p.key, "t"), alt: "", loading: "lazy",
          onerror: (e) => e.target.replaceWith(el("div", { class: "nopic" }, p.kind, el("br"), p.file)) }),
        el("button", { type: "button", class: "zoom", title: "Open large, with caption and cover",
          onclick: (e) => { e.stopPropagation(); openViewer(nameVal, viewerItems(), t.n, viewerControls); } }, "⤢"),
        t.badge);
      strip.append(t.fig);
    }
    grid.append(el("h3", { class: "year" }, String(y)), strip);
  }
  if (!tiles.length) grid.append(el("p", { class: "muted" }, "No photos in this mural."));

  // ---- split: mark photos above, then move them to a new or existing mural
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
  const splitBtn = el("button", { type: "button", disabled: tiles.length < 2 }, "Split off photos…");
  const setSplit = (on) => {
    splitting = on; anchor = null; splitBar.hidden = !on; splitBtn.disabled = on || tiles.length < 2;
    grid.classList.toggle("splitting", on);
    if (!on) tiles.forEach(t => t.mark = false);
    tiles.forEach(paint); splitMsg.textContent = ""; count();
    if (on) splitBar.scrollIntoView({ block: "nearest" });
  };
  splitBtn.onclick = () => setSplit(true);
  for (const inp of [newName, oldId])
    inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); splitGo.click(); } };
  photoBox.append(info, splitBar, grid);

  // ---- the right-hand column: remove, merge and split first, then "possibly the same", then the fields
  const topMsg = el("div", { class: "muted small" });
  const needClean = () => { if (isDirty()) { topMsg.textContent = "Save or undo your other changes first."; return true; } return false; };
  const removeBtn = el("button", { type: "button", class: "danger" }, "Remove this mural");
  removeBtn.onclick = async () => {
    removeBtn.disabled = true; topMsg.textContent = "Removing…";
    let r; try { r = await api("POST", `/mural/${id}/remove`); await afterChange(r.murals); SESS = null; }
    catch (err) { removeBtn.disabled = false; topMsg.textContent = "Not removed: " + err.message; return; }
    toast(`Removed ${id} “${nameVal}”. `, undoButton(r.history, () => { toast("Undone."); go(`#/m/${id}`); }));
    backToList();
  };
  const into = el("input", { type: "text", placeholder: "M0000", size: 7 });
  const mergeBtn = el("button", { type: "button" }, "Merge");
  mergeBtn.onclick = async () => {
    const t = into.value.trim(); if (!t) { into.focus(); return; }
    if (needClean()) return;
    mergeBtn.disabled = true; topMsg.textContent = "Merging…";
    try { const r = await mergeMurals(id, t); go(`#/m/${r.mural}`); }
    catch (err) { mergeBtn.disabled = false; topMsg.textContent = "Not merged: " + err.message; }
  };
  into.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); mergeBtn.click(); } };
  const firstTime = tiles.map(t => t.p.captured).filter(Boolean).sort()[0];
  side.append(el("div", { class: "admintop" },
    el("div", {}, removeBtn, " ", splitBtn),
    el("div", {}, "Merge this into ", into, " ", mergeBtn),
    firstTime ? el("div", {}, el("a", { href: `#/timeline?at=${encodeURIComponent(firstTime)}&m=${id}` }, "See these photos on the timeline")) : null,
    topMsg));

  const hints = el("div", { class: "hints" });
  side.append(hints);
  const renderHints = () => {
    const c = sameCandidates(id, 5);
    if (!c.length) { hints.replaceChildren(el("p", { class: "muted small" }, "No other mural looks like the same one.")); return; }
    hints.replaceChildren(el("strong", {}, "Possibly the same"),
      ...c.map(x => { const o = x.b;
        return el("div", { class: "hint" },
          el("a", { href: `#/m/${o.id}` }, el("img", { src: img(o) || "", alt: "", loading: "lazy" })),
          el("div", {}, el("a", { href: `#/m/${o.id}` }, `${o.id} ${o.name}`), el("br"),
            el("small", { class: "muted" }, sameReason(x)), el("br"),
            keepButtons(x, "Keep this", `Keep ${o.id}`, (what, r) => {
              if (what === "notsame") return renderHints();
              go(`#/m/${r.mural}`);
            })));
      }));
  };
  if (!LEGACY) loadSessions().then(renderHints).catch(e => hints.append(el("p", { class: "muted small" }, "Couldn't check for possible duplicates: " + e.message)));

  // ---- the record's fields
  const f = el("form", { class: "edit" });
  const txt = (label, val, attrs = {}) => { const i = el("input", { type: "text", value: val ?? "", ...attrs }); f.append(el("label", {}, label), i); return i; };
  const nameKo = txt("Korean title", rec.name_ko);
  const artist = txt("Artist", rec.artist);
  const status = el("select", {}, ...["unknown", "extant", "altered", "faded", "destroyed"]
    .map(s => el("option", { value: s, selected: (rec.status || "unknown") === s }, s)));
  f.append(el("label", {}, "Status"), status);
  const desc = el("textarea", {}); desc.value = rec.description || "";
  f.append(el("label", {}, "Description (public)"), desc);
  const notes = el("textarea", {}); notes.value = rec.notes || "";
  f.append(el("label", {}, "Private notes (never published)"), notes);
  const topicInputs = {};
  for (const k of ["mode", "distinction", "address", "signifiers"]) {
    const curv = rec.topics?.[k] || [];
    const box = el("div", { class: "checks" });
    topicInputs[k] = [...new Set([...(VOCAB[k] || []), ...curv])].map(v => {
      const c = el("input", { type: "checkbox", value: v, checked: curv.includes(v) });
      box.append(el("label", {}, c, " ", v)); return c; });
    f.append(el("label", {}, FACET_LABELS[k]), box);
  }
  const extraSig = txt("Other signifiers (comma separated)", "");
  const tags = txt("Tags (comma separated; or + beside the tags on the left)", (rec.topics?.tags || []).join(", "));
  if (!rec.topics_reviewed) f.append(el("p", { class: "unrev" }, "These topics are automatic suggestions. Saving marks them reviewed."));
  const lat = el("input", { type: "number", step: "any", value: rec.lat ?? "" });
  const lon = el("input", { type: "number", step: "any", value: rec.lon ?? "" });
  f.append(el("label", {}, "Location (latitude, longitude), or click the map"), el("div", { class: "two" }, lat, lon));
  const pm = el("div", { class: "mm" }); f.append(pm);
  let pmap, pmark;
  const pin = () => { if (!pmap) return; const a = parseFloat(lat.value), b = parseFloat(lon.value);
    if (isNaN(a) || isNaN(b)) return; pmark ? pmark.setLatLng([a, b]) : (pmark = L.marker([a, b]).addTo(pmap)); pmap.setView([a, b], Math.max(pmap.getZoom(), 15)); };
  lat.onchange = lon.onchange = () => { pin(); dirty(); };
  setTimeout(() => { pmap = baseMap(pm); map = pmap; others(pmap, id, false);
    pmap.on("click", e => { lat.value = e.latlng.lat.toFixed(6); lon.value = e.latlng.lng.toFixed(6); pin(); dirty(); }); pin(); }, 0);

  const msg = el("span", { class: "muted" });
  const unsaved = el("span", { class: "unsaved" });
  f.append(el("div", { class: "savebar" }, el("button", { type: "submit" }, "Save"), " ", unsaved, " ", msg,
    el("div", { class: "muted small" }, "Enter saves and takes you back. In a text box, Ctrl+Enter.")));

  const tagList = () => tags.value.split(",").map(s => s.trim()).filter(Boolean);
  const collect = () => {
    const topics = {};
    for (const [k, boxes] of Object.entries(topicInputs)) topics[k] = boxes.filter(c => c.checked).map(c => c.value);
    topics.signifiers.push(...extraSig.value.split(",").map(s => s.trim()).filter(Boolean));
    topics.tags = tagList();
    const ph = {};
    for (const t of tiles)
      if (t.on === !!t.p.hidden || t.cap.trim() !== (t.p.caption || "")) ph[t.p.key] = { hidden: !t.on, caption: t.cap };
    return { name: nameVal, name_ko: nameKo.value, artist: artist.value, status: status.value,
      description: desc.value, notes: notes.value, topics, photos: ph, cover_key: cover || null,
      location: { lat: lat.value, lon: lon.value } };
  };
  const initial = JSON.stringify(collect());
  const isDirty = () => JSON.stringify(collect()) !== initial;
  function dirty() { unsaved.textContent = isDirty() ? "Unsaved changes" : ""; topMsg.textContent = ""; }
  f.oninput = f.onchange = () => { dirty(); renderChips(); };
  f.onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && e.target.tagName === "TEXTAREA") { e.preventDefault(); save(); } };
  f.onsubmit = (e) => { e.preventDefault(); save(); };

  // ---- tags on the left, with + to add one
  const addTag = el("button", { type: "button", class: "chip add", title: "Add a tag" }, "+");
  const tagIn = el("input", { type: "text", class: "tagin", placeholder: "new tag, Enter", size: 14 });
  let tagOpen = false;
  addTag.onclick = () => { tagOpen = true; renderChips(); tagIn.focus(); };
  tagIn.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const v = tagIn.value.trim();
      if (!v) { save(); return; }                       // an empty Enter saves, like everywhere else
      if (!tagList().includes(v)) tags.value = [...tagList(), v].join(", ");
      tagIn.value = ""; renderChips(); dirty(); tagIn.focus();
    } else if (e.key === "Escape") { tagIn.value = ""; tagOpen = false; renderChips(); }
  };
  function renderChips() { chips.replaceChildren(...chipLinks(collect().topics), tagOpen ? tagIn : addTag); }

  async function save() {
    if (saving) return;
    const body = collect();
    if (JSON.stringify(body) === initial) { backToList(); return; }
    saving = true; msg.textContent = "Saving…";
    try {
      const r = await api("PUT", `/mural/${id}`, body);
      if (r.changed.length) {
        await afterChange(r.murals);
        toast("Saved ", el("a", { href: `#/m/${id}` }, `${id} “${body.name}”`), `: ${r.changed.join(", ")}. `, undoButton(r.history, undoneThenReload));
      }
      backToList();
    } catch (err) { saving = false; msg.textContent = "Not saved: " + err.message; }
  }

  splitGo.onclick = async () => {
    if (needClean()) { splitMsg.textContent = "Save your other changes first: splitting reloads this mural."; return; }
    const body = { keys: tiles.filter(t => t.mark).map(t => t.p.key) };
    if (toNew.checked) { body.target = "new"; body.name = newName.value.trim();
      if (!body.name) { splitMsg.textContent = "Give the new mural a name."; newName.focus(); return; } }
    else { body.target = oldId.value.trim();
      if (!body.target) { splitMsg.textContent = "Type the mural's number."; oldId.focus(); return; } }
    splitGo.disabled = true; splitMsg.textContent = "Moving photos…";
    try {
      const r = await api("POST", `/mural/${id}/split`, body);
      await afterChange(r.murals); SESS = null;
      toast(`Moved ${plural(r.moved, "photo")} from ${id} to ${r.new ? "new mural " : ""}`,
        el("a", { href: `#/m/${r.mural}` }, `${r.mural} “${r.name}”`), `. ${r.left} left. `,
        r.skipped ? `${r.skipped} were already there. ` : "", undoButton(r.history, undoneThenReload));
      if (r.left > 1) SPLIT_AGAIN = id;
      route();
    } catch (err) { splitGo.disabled = false; splitMsg.textContent = "Not split: " + err.message; }
  };

  side.append(f);
  tiles.forEach(paint); count(); renderChips();
  if (SPLIT_AGAIN === id) { SPLIT_AGAIN = null; setSplit(true); }
}

/* ---------------- Timeline (admin) ---------------- */
// Every dated photo in the order it was taken, labelled with the mural it is in. The photos just before
// and after an unsorted one show where it was taken. Select photos and move them to a mural.
const unsortedP = (p) => !p.m || p.removed;
const hue = (id) => `hsl(${(parseInt(id.slice(1), 10) * 137) % 360} 60% 42%)`;
function fmtGap(min) {
  if (min < 60) return `${Math.round(min)} min`;
  if (min < 24 * 60) { const h = Math.floor(min / 60), m = Math.round(min % 60); return m ? `${h} h ${m} min` : `${h} h`; }
  return plural(Math.round(min / 1440), "day");
}
const minutesBetween = (a, b) => (Date.parse(b.replace(" ", "T") + "Z") - Date.parse(a.replace(" ", "T") + "Z")) / 60000;
function dayLabel(d) {
  const t = new Date(d + "T12:00:00Z");
  return t.toLocaleDateString([], { weekday: "short", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

async function viewTimeline(q) {
  const wrap = el("div", { class: "pad wide" });
  view.append(wrap);
  if (!TOKEN) { wrap.append(el("p", {}, "Log in as admin first.")); return; }
  const ticket = TICKET, hl = q.get("m");
  let photos = [], figs = [], sel = new Set(), anchor = null, focusAt = null;
  const list = el("div", { class: "tl" });
  const status = el("span", { class: "muted small" });
  const earlier = el("button", { type: "button" }, "Earlier photos");
  const later = el("button", { type: "button" }, "Later photos");
  const prevU = el("button", { type: "button" }, "← Previous unsorted");
  const nextU = el("button", { type: "button" }, "Next unsorted →");
  const date = el("input", { type: "date" });
  const dateGo = el("button", { type: "button" }, "Go");
  // what to do with the selected photos
  const selCount = el("strong");
  const into = el("input", { type: "text", placeholder: "M0000", size: 7 });
  const moveBtn = el("button", { type: "button", class: "go" }, "Move");
  const newName = el("input", { type: "text", placeholder: "name of a new mural" });
  const newBtn = el("button", { type: "button" }, "Make new mural");
  const selMsg = el("span", { class: "muted" });
  const bar = el("div", { class: "selbar", hidden: true }, selCount, " · Move them to mural ", into, " ", moveBtn,
    " · or to a new mural ", newName, " ", newBtn, " · ",
    el("button", { type: "button", onclick: () => { sel.clear(); paintSel(); } }, "Clear"), " ", selMsg);
  wrap.append(el("h1", {}, "Timeline"),
    el("p", { class: "muted small" }, "Every dated photo in the order it was taken, labelled with its mural. Click photos to select them (shift-click for a range), then move them to a mural. ⤢ opens a photo large. Times are as the camera recorded them."),
    el("div", { class: "tlctl" }, prevU, " ", nextU, " · Go to a day ", date, " ", dateGo, " ", status),
    bar, el("p", {}, earlier), list, el("p", {}, later));

  const get = (params) => api("GET", "/timeline?" + new URLSearchParams(params));
  const remember = () => { if (!focusAt) return;
    history.replaceState(null, "", "#/timeline?" + new URLSearchParams({ at: focusAt.c, key: focusAt.k, ...(hl ? { m: hl } : {}) })); };
  const items = () => photos.map(p => ({ d: pic(p.k, "d"),
    label: [p.c, p.m ? `${p.m} ${p.name}${p.removed ? " (removed)" : ""}` : "unsorted", p.f].join(" · ") }));

  function render() {
    list.replaceChildren(); figs = [];
    let day = null, run = null, prev = null;
    photos.forEach((p, i) => {
      const d = p.c.slice(0, 10);
      if (d !== day) { day = d; list.append(el("h3", { class: "tlday" }, dayLabel(d))); run = null; }
      const label = unsortedP(p) ? "_" : p.m;
      if (!run || run.label !== label) {
        const gap = prev ? minutesBetween(prev.c, p.c) : null;
        const head = el("div", { class: "runhead" },
          unsortedP(p) ? el("strong", {}, p.m ? `Unsorted (in removed ${p.m})` : "Unsorted") : el("a", { href: `#/m/${p.m}` }, `${p.m} ${p.name}`),
          el("span", { class: "muted" }, ` · from ${p.c.slice(11, 16)}` + (gap != null && gap >= 1 ? ` · ${fmtGap(gap)} after the photo before` : "")));
        const strip = el("div", { class: "tlstrip" });
        list.append(el("div", { class: "run" + (unsortedP(p) ? " unsorted" : "") + (hl && p.m === hl ? " hl" : ""),
          style: unsortedP(p) ? null : `border-left-color:${hue(p.m)}` }, head, strip));
        run = { label, strip };
      }
      const fig = el("figure", { class: "tt" + (sel.has(p.k) ? " sel" : "") + (p.hidden ? " off" : ""),
        title: [p.f, p.c, p.cam, p.lat != null ? `GPS ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}` : "no GPS"].filter(Boolean).join("\n"),
        onclick: (e) => pick(i, e.shiftKey) },
        el("img", { src: pic(p.k, "t"), alt: "", loading: "lazy",
          onerror: (e) => e.target.replaceWith(el("div", { class: "nopic" }, p.kind, el("br"), p.f)) }),
        el("figcaption", {}, p.c.slice(11, 16), p.lat != null ? " · GPS" : ""),
        el("button", { type: "button", class: "zoom", title: "Open large",
          onclick: (e) => { e.stopPropagation(); openViewer("Timeline", items(), i); } }, "⤢"));
      figs.push(fig); run.strip.append(fig); prev = p;
    });
    if (!photos.length) list.append(el("p", { class: "muted" }, "No dated photos here."));
    earlier.disabled = !photos.length; later.disabled = !photos.length;
  }
  function paintSel() {
    figs.forEach((f, i) => f.classList.toggle("sel", sel.has(photos[i].k)));
    bar.hidden = !sel.size; selCount.textContent = `${plural(sel.size, "photo")} selected`; selMsg.textContent = "";
  }
  function pick(i, shift) {
    const val = !sel.has(photos[i].k);
    const [a, b] = shift && anchor != null ? [Math.min(anchor, i), Math.max(anchor, i)] : [i, i];
    for (let k = a; k <= b; k++) val ? sel.add(photos[k].k) : sel.delete(photos[k].k);
    anchor = i; focusAt = photos[i]; remember(); paintSel();
  }
  const dedupe = (arr) => { const seen = new Set(); return arr.filter(p => !seen.has(p.k) && seen.add(p.k)); };
  const focusOn = (k) => {
    const i = photos.findIndex(p => p.k === k); if (i < 0) return;
    focusAt = photos[i]; remember();
    figs[i].classList.add("focus"); setTimeout(() => figs[i]?.classList.remove("focus"), 2500);
    figs[i].scrollIntoView({ block: "center" });
  };
  async function loadAround(at, key, n = 240) {
    status.textContent = "Loading…";
    try { const r = await get({ dir: "around", at, key: key || "", n, count: photos.length ? 0 : 1 });
      if (ticket !== TICKET) return;
      photos = dedupe(r.photos); anchor = null; render(); paintSel();
      status.textContent = r.undated ? `${plural(r.undated, "photo")} have no capture time and aren't shown.` : "";
      const target = photos.find(p => p.c > at || (p.c === at && p.k >= (key || ""))) || photos.at(-1);
      if (target) focusOn(target.k);
    } catch (e) { status.textContent = "Couldn't load: " + e.message; }
  }
  earlier.onclick = async () => {
    earlier.disabled = true;
    const f = photos[0], r = await get({ dir: "before", at: f.c, key: f.k, n: 200 });
    if (!r.photos.length) { earlier.textContent = "No earlier photos"; return; }
    const h0 = view.scrollHeight, s0 = view.scrollTop;
    photos = dedupe([...r.photos, ...photos]); anchor = null; render(); paintSel();
    view.scrollTop = s0 + (view.scrollHeight - h0);
  };
  later.onclick = async () => {
    later.disabled = true;
    const l = photos.at(-1), r = await get({ dir: "after", excl: 1, at: l.c, key: l.k, n: 200 });
    if (!r.photos.length) { later.textContent = "No later photos"; return; }
    const s0 = view.scrollTop;
    photos = dedupe([...photos, ...r.photos]); anchor = null; render(); paintSel(); view.scrollTop = s0;
  };
  // Next unsorted: skip to the end of the unsorted run we're on, then ask for the next one.
  const jumpUnsorted = async (back) => {
    let i = focusAt ? photos.findIndex(p => p.k === focusAt.k) : (back ? photos.length : -1);
    const step = back ? -1 : 1;
    if (i >= 0 && i < photos.length && unsortedP(photos[i])) while (photos[i + step] && unsortedP(photos[i + step])) i += step;
    const from = photos[i] || (back ? photos[0] : photos.at(-1)) || { c: "0000", k: "" };
    status.textContent = "Looking…";
    const r = await api("GET", "/timeline/unsorted?" + new URLSearchParams({ at: from.c, key: from.k, dir: back ? "before" : "after" }));
    if (!r.at) { status.textContent = back ? "No unsorted photos before this." : "No unsorted photos after this."; return; }
    status.textContent = "";
    if (photos.some(p => p.k === r.key)) focusOn(r.key); else await loadAround(r.at, r.key);
  };
  nextU.onclick = () => jumpUnsorted(false);
  prevU.onclick = () => jumpUnsorted(true);
  dateGo.onclick = () => { if (date.value) loadAround(date.value + " 00:00:00", "", 240); };
  date.onkeydown = (e) => { if (e.key === "Enter") dateGo.click(); };

  const moveTo = async (target, name) => {
    selMsg.textContent = "Moving…"; moveBtn.disabled = newBtn.disabled = true;
    try {
      const r = await api("POST", "/place", { keys: [...sel], target, name });
      await afterChange(r.murals); SESS = null;
      toast(`Moved ${plural(sel.size, "photo")} to ${r.new ? "new mural " : ""}`, el("a", { href: `#/m/${r.mural}` }, `${r.mural} “${r.name}”`), ". ",
        undoButton(r.history, undoneThenReload));
      sel.clear(); into.value = ""; newName.value = "";
      const f = photos[0], s0 = view.scrollTop;
      const again = await get({ dir: "after", at: f.c, key: f.k, n: Math.min(photos.length, 400) });
      photos = dedupe(again.photos); render(); paintSel(); view.scrollTop = s0;
    } catch (e) { selMsg.textContent = "Not moved: " + e.message; }
    moveBtn.disabled = newBtn.disabled = false;
  };
  moveBtn.onclick = () => { const t = into.value.trim(); if (!t) return into.focus(); moveTo(t); };
  newBtn.onclick = () => { const n = newName.value.trim(); if (!n) return newName.focus(); moveTo("new", n); };
  into.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); moveBtn.click(); } };
  newName.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); newBtn.click(); } };

  const at = q.get("at");
  if (at) await loadAround(at, q.get("key") || "");
  else {                                    // start at the first unsorted photo
    try { const r = await api("GET", "/timeline/unsorted?at=0000");
      await loadAround(r.at || "0000", r.key || ""); } catch (e) { status.textContent = "Couldn't load: " + e.message; }
  }
  if (hl && !q.get("key")) { const first = photos.find(p => p.m === hl); if (first) focusOn(first.k); }
}

/* ---------------- Possibly the same (admin) ---------------- */
async function viewSames() {
  const wrap = el("div", { class: "pad" });
  view.append(wrap);
  if (!TOKEN) { wrap.append(el("p", {}, "Log in as admin first.")); return; }
  const ticket = TICKET;
  const count = el("p", { class: "muted" }, "Comparing…");
  const list = el("div", { class: "pairs" });
  const more = el("button", { type: "button", hidden: true }, "More");
  wrap.append(el("h1", {}, "Possibly the same"),
    el("p", { class: "muted small" }, `Pairs of murals within ${SAME_NEAR} m of each other, or photographed within ${SAME_GAP} minutes of each other and within ${SAME_WIDE} m (or with one not yet located). Closest first. “Keep” moves the other mural's photos into the one you keep and removes the other, with Undo. “Not the same” stops suggesting the pair.`),
    count, list, more);
  try { await loadSessions(true); } catch (e) { count.textContent = "Couldn't load: " + e.message; return; }
  if (ticket !== TICKET) return;
  let pairs = allSamePairs(), shown = 0;
  const rows = [];
  count.textContent = `${pairs.length} pairs.`;
  const side = (m) => el("a", { href: `#/m/${m.id}`, class: "pside" }, el("img", { src: img(m) || "", alt: "", loading: "lazy" }),
    el("span", {}, el("strong", {}, m.id), " ", m.name, el("br"), el("small", { class: "muted" }, [years(m), plural(m.photo_count, "photo")].join(" · "))));
  const drop = (pred) => { for (const r of rows) if (r.node.isConnected && pred(r.x)) r.node.remove(); };
  const page = () => {
    for (const x of pairs.slice(shown, shown + 40)) {
      const node = el("div", { class: "pair" }, side(x.a), side(x.b),
        el("div", { class: "why" }, el("small", {}, sameReason(x)), el("br"),
          keepButtons(x, `Keep ${x.a.id}`, `Keep ${x.b.id}`, (what, r) => {
            if (what === "notsame") return node.remove();
            const gone = r.mural === x.a.id ? x.b.id : x.a.id;     // the merged-away mural leaves every pair
            drop(y => y.a.id === gone || y.b.id === gone);
          })));
      rows.push({ x, node }); list.append(node);
    }
    shown += 40; more.hidden = shown >= pairs.length;
  };
  more.onclick = page;
  page();
}

/* ---------------- photo viewer ---------------- */
const dlg = document.getElementById("viewer");
let cur = null;
function openViewer(title, items, i, extra) { cur = { title, items, i, extra }; show(); dlg.showModal(); }
function show() { const it = cur.items[cur.i]; dlg.querySelector("img").src = it.d;
  dlg.querySelector("figcaption").replaceChildren(`${cur.title} — ${it.label}`, cur.extra ? cur.extra(cur.i) : ""); }
dlg.querySelector(".close").onclick = () => dlg.close();
dlg.querySelector(".prev").onclick = () => { cur.i = (cur.i - 1 + cur.items.length) % cur.items.length; show(); };
dlg.querySelector(".next").onclick = () => { cur.i = (cur.i + 1) % cur.items.length; show(); };
dlg.addEventListener("keydown", e => { if (e.target.matches("input, textarea")) return;
  if (e.key === "ArrowLeft") dlg.querySelector(".prev").click();
  if (e.key === "ArrowRight") dlg.querySelector(".next").click(); });
