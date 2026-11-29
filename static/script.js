/* ================= NoteNest ================= */
const API = "/api/notes";
const CATS = ["General", "Study", "Work", "Personal", "Ideas"];
const CAT_COLORS = { General: "#7c86a8", Study: "#3b82f6", Work: "#a855f7", Personal: "#22c55e", Ideas: "#eab308" };
const LIST_RE = /^(\s*)([-*]|\d+\.)\s(\[[ xX]\]\s)?(.*)$/;
const TASK_RE = /^\s*[-*]\s\[( |x|X)\]/;

let notes = [];
let view = "dashboard";
let category = null;
let activeTag = null;
let layout = "grid";

let cur = null;            // note open in the editor: { id, token }
let saveTimer = null;
let saving = false;
let dirty = false;

let palItems = [];
let palIndex = 0;

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- icons ---------- */
const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  share: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  notes: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  restore: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  timer: '<path d="M10 2h4"/><path d="M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  go: '<path d="m9 18 6-6-6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
};

function icon(name, cls = "") {
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ""}</svg>`;
}

function paintIcons() {
  document.querySelectorAll("[data-icon]").forEach((el) => {
    if (!el.dataset.painted) {
      el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon));
      el.dataset.painted = "1";
    }
  });
}

/* ---------- helpers ---------- */
function toast(msg, action) {
  const t = $("toast");
  t.innerHTML = `<span>${esc(msg)}</span>`;
  if (action) {
    const b = document.createElement("button");
    b.textContent = action.label;
    b.onclick = () => { t.classList.remove("show"); action.fn(); };
    t.appendChild(b);
  }
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), action ? 5000 : 2400);
}

async function request(url, method = "GET", body) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    location.href = "/login";
    throw new Error("Please log in");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

function store(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }
function recall(key, fallback) { try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; } }

function tagsOf(n) { return n.tags ? n.tags.split(",").filter(Boolean) : []; }
function wordCount(s) { return s.trim().split(/\s+/).filter(Boolean).length; }

function localISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function daysUntil(str) {
  const [y, m, d] = str.split("-").map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((new Date(y, m - 1, d) - today) / 86400000);
}

function timeAgo(str) {
  const d = new Date(str.replace(" ", "T"));
  const sec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (isNaN(sec)) return str;
  if (sec < 60) return "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} day${day > 1 ? "s" : ""} ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function parseTasks(content) {
  let done = 0, total = 0;
  content.split("\n").forEach((line) => {
    const m = line.match(TASK_RE);
    if (m) { total++; if (m[1] !== " ") done++; }
  });
  return { done, total };
}

function dueBadge(n) {
  if (!n.due_date) return "";
  const d = daysUntil(n.due_date);
  let cls = "later", text = `Due in ${d} days`;
  if (d < 0) { cls = "overdue"; text = `Overdue ${-d}d`; }
  else if (d === 0) { cls = "today"; text = "Due today"; }
  else if (d === 1) { cls = "soon"; text = "Due tomorrow"; }
  else if (d <= 3) { cls = "soon"; }
  return `<span class="due ${cls}" title="${esc(n.due_date)}">${text}</span>`;
}

/* ---------- data ---------- */
async function loadNotes() {
  try {
    notes = await request(API);
    render();
  } catch (err) {
    toast("Could not load notes: " + err.message);
  }
}

function poolFor(v) {
  const live = notes.filter((n) => !n.is_deleted);
  if (v === "trash") return notes.filter((n) => n.is_deleted);
  if (v === "archive") return live.filter((n) => n.is_archived);
  const active = live.filter((n) => !n.is_archived);
  if (v === "pinned") return active.filter((n) => n.is_pinned);
  if (v === "due") return active.filter((n) => n.due_date);
  return active;
}

function visibleNotes() {
  const q = $("search").value.trim().toLowerCase();
  const sort = view === "due" ? "due" : $("sort").value;

  const list = poolFor(view).filter((n) => {
    if (category && n.category !== category) return false;
    if (activeTag && !tagsOf(n).includes(activeTag)) return false;
    if (q && !(n.title + " " + n.content + " " + n.tags).toLowerCase().includes(q)) return false;
    return true;
  });

  list.sort((a, b) => {
    if (view === "all" && !!a.is_pinned !== !!b.is_pinned) return b.is_pinned - a.is_pinned;
    if (sort === "oldest") return a.updated_at.localeCompare(b.updated_at);
    if (sort === "az") return a.title.localeCompare(b.title);
    if (sort === "due") {
      if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
      if (a.due_date) return -1;
      if (b.due_date) return 1;
    }
    return b.updated_at.localeCompare(a.updated_at);
  });
  return list;
}

/* ---------- render ---------- */
function render() {
  renderSidebar();
  const dash = view === "dashboard";
  $("dashboard").classList.toggle("hidden", !dash);
  $("notes-view").classList.toggle("hidden", dash);
  if (dash) renderDashboard();
  else renderNotesView();
}

function renderSidebar() {
  const all = poolFor("all");
  $("c-all").textContent = all.length;
  $("c-pinned").textContent = poolFor("pinned").length;
  $("c-due").textContent = poolFor("due").length;
  $("c-archive").textContent = poolFor("archive").length;
  $("c-trash").textContent = poolFor("trash").length;

  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));

  $("cats").innerHTML = CATS.map((c) => {
    const count = all.filter((n) => n.category === c).length;
    return `<button class="cat-item ${category === c ? "active" : ""}" data-cat="${c}"><i style="background:${CAT_COLORS[c]}"></i>${c}<em>${count}</em></button>`;
  }).join("");

  const counts = {};
  all.forEach((n) => tagsOf(n).forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
  const tags = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 18);
  $("tag-bar").innerHTML = tags.length
    ? tags.map((t) => `<button class="chip ${t === activeTag ? "on" : ""}" data-tag="${esc(t)}">#${esc(t)}</button>`).join("")
    : '<span class="muted" style="font-size:12px">No tags yet</span>';
}

function cardActions(n) {
  const b = (a, ic, tip, cls = "") =>
    `<button class="icon-btn sm ${cls}" data-act="${a}" title="${tip}">${icon(ic)}</button>`;
  if (n.is_deleted) return b("restore-trash", "restore", "Restore") + b("delete", "trash", "Delete forever", "danger");
  if (n.is_archived) return b("restore-archive", "restore", "Unarchive") + b("trash", "trash", "Move to trash", "danger");
  return b("pin", "pin", n.is_pinned ? "Unpin" : "Pin") + b("duplicate", "copy", "Duplicate") +
         b("archive", "archive", "Archive") + b("trash", "trash", "Move to trash", "danger");
}

function cardHTML(n) {
  const t = parseTasks(n.content);
  const pct = t.total ? Math.round((t.done / t.total) * 100) : 0;
  const tags = tagsOf(n);
  const interactive = !n.is_deleted && !n.is_archived;
  const body = n.content.trim() ? renderMarkdown(n.content, { interactive, id: n.id }) : '<p class="muted">Empty note</p>';

  return `
    <article class="note-card c-${esc(n.color)} ${n.is_pinned ? "pinned" : ""}" data-id="${n.id}">
      <div class="card-top">
        <span class="cat"><i style="background:${CAT_COLORS[n.category] || "#999"}"></i>${esc(n.category)}</span>
        <span class="card-flags">${dueBadge(n)}${n.share_token ? icon("share", "sm") : ""}${n.is_pinned ? icon("pin", "sm") : ""}</span>
      </div>
      <h3>${esc(n.title)}</h3>
      <div class="md body">${body}</div>
      ${t.total ? `<div class="progress" title="${t.done} of ${t.total} tasks done"><div style="width:${pct}%"></div></div>` : ""}
      ${tags.length ? `<div class="tag-row">${tags.map((x) => `<button class="tag-pill" data-tag="${esc(x)}">#${esc(x)}</button>`).join("")}</div>` : ""}
      <div class="card-foot">
        <span>${wordCount(n.content)} words · ${timeAgo(n.updated_at)}</span>
        <div class="card-actions">${cardActions(n)}</div>
      </div>
    </article>`;
}

function renderNotesView() {
  const titles = { all: "All notes", pinned: "Pinned", due: "Deadlines", archive: "Archive", trash: "Trash" };
  const list = visibleNotes();
  const listEl = $("notes-list");

  $("view-title").textContent = titles[view] || "Notes";
  const chips = [
    category && `<button class="chip on" data-clear="cat">${esc(category)} ✕</button>`,
    activeTag && `<button class="chip on" data-clear="tag">#${esc(activeTag)} ✕</button>`,
  ].filter(Boolean).join("");
  $("view-sub").innerHTML = `<span class="muted">${list.length} note${list.length === 1 ? "" : "s"}</span>${chips}`;
  $("empty-trash").classList.toggle("hidden", !(view === "trash" && list.length));
  listEl.classList.toggle("list", layout === "list");

  if (!list.length) {
    const filtering = $("search").value || category || activeTag;
    const msgs = {
      all: ["No notes yet", "Create your first note and it will show up here."],
      pinned: ["Nothing pinned", "Pin important notes and they stay at the top."],
      due: ["No deadlines", "Add a due date to a note to track it here."],
      archive: ["Archive is empty", "Archived notes are kept here, out of your way."],
      trash: ["Trash is empty", "Deleted notes can be restored from here."],
    };
    const [h, p] = filtering ? ["No matches", "Try a different search or clear the filters."] : msgs[view];
    listEl.innerHTML = `<div class="empty"><h3>${h}</h3><p>${p}</p>${view === "all" && !filtering ? '<button class="btn primary" data-new="1">+ New note</button>' : ""}</div>`;
    return;
  }
  listEl.innerHTML = list.map(cardHTML).join("");
}

function renderDashboard() {
  const mine = notes.filter((n) => !n.is_deleted);
  const active = mine.filter((n) => !n.is_archived);
  const first = (window.USER.name || "there").split(" ")[0];
  const h = new Date().getHours();
  const greet = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  let done = 0, total = 0, words = 0;
  active.forEach((n) => { const t = parseTasks(n.content); done += t.done; total += t.total; });
  mine.forEach((n) => (words += wordCount(n.content)));

  // writing streak
  const days = new Set();
  mine.forEach((n) => { days.add(n.updated_at.slice(0, 10)); days.add(n.created_at.slice(0, 10)); });
  let streak = 0;
  const d = new Date();
  if (!days.has(localISO(d))) d.setDate(d.getDate() - 1);
  while (days.has(localISO(d))) { streak++; d.setDate(d.getDate() - 1); }

  // 14-day activity
  const act = [];
  for (let i = 13; i >= 0; i--) {
    const x = new Date();
    x.setDate(x.getDate() - i);
    const key = localISO(x);
    act.push({
      key, today: i === 0,
      label: x.toLocaleDateString(undefined, { weekday: "narrow" }),
      n: mine.filter((m) => m.updated_at.slice(0, 10) === key).length,
    });
  }
  const max = Math.max(1, ...act.map((a) => a.n));

  // categories donut
  const counts = CATS.map((c) => ({ c, n: mine.filter((x) => x.category === c).length })).filter((x) => x.n);
  const sum = counts.reduce((s, x) => s + x.n, 0);
  let acc = 0;
  const stops = counts.map((x) => {
    const from = (acc / sum) * 100;
    acc += x.n;
    return `${CAT_COLORS[x.c]} ${from}% ${(acc / sum) * 100}%`;
  }).join(",");

  const upcoming = active.filter((n) => n.due_date && daysUntil(n.due_date) <= 7)
    .sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 6);
  const recent = [...active].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 6);

  const row = (n, right) => `
    <button class="row-item" data-open="${n.id}">
      <span class="dot" style="background:${CAT_COLORS[n.category] || "#999"}"></span>
      <span class="row-title">${esc(n.title)}</span>${right}
    </button>`;

  const stat = (ic, value, label) =>
    `<div class="stat"><span class="stat-ico">${icon(ic)}</span><div><strong>${value}</strong><span>${label}</span></div></div>`;

  $("dashboard").innerHTML = `
    <div class="dash-head">
      <div>
        <h1>${greet}, ${esc(first)}</h1>
        <p class="muted">${today} · ${total - done} task${total - done === 1 ? "" : "s"} left</p>
      </div>
      <div class="quick"><input id="quick" type="text" placeholder="Quick capture: type a thought and press Enter" maxlength="200"></div>
    </div>

    <div class="stats4">
      ${stat("notes", active.length, "Active notes")}
      ${stat("type", words.toLocaleString(), "Words written")}
      ${stat("check", `${done}/${total}`, "Tasks done")}
      ${stat("flame", `${streak} day${streak === 1 ? "" : "s"}`, "Writing streak")}
    </div>

    <div class="dash-grid">
      <div class="panel">
        <h3>Activity <small>notes edited, last 14 days</small></h3>
        <div class="bars">
          ${act.map((a) => `
            <div class="bar-col ${a.n ? "has" : ""} ${a.today ? "today" : ""}" title="${a.key}: ${a.n} note${a.n === 1 ? "" : "s"}">
              <div class="bar" style="height:${a.n ? 12 + (a.n / max) * 88 : 4}%"></div>
              <span>${a.label}</span>
            </div>`).join("")}
        </div>
        <div class="task-meter">
          <div class="muted" style="font-size:12.5px;font-weight:600">Task progress · ${total ? Math.round((done / total) * 100) : 0}%</div>
          <div class="progress"><div style="width:${total ? (done / total) * 100 : 0}%"></div></div>
        </div>
      </div>

      <div class="panel">
        <h3>Categories</h3>
        ${sum ? `<div class="donut-wrap">
          <div class="donut" style="background:conic-gradient(${stops})"><div><strong>${sum}</strong><span>notes</span></div></div>
          <div class="legend">${counts.map((x) => `<div><i style="background:${CAT_COLORS[x.c]}"></i>${x.c}<em>${x.n}</em></div>`).join("")}</div>
        </div>` : '<p class="muted">Your category breakdown appears here.</p>'}
      </div>

      <div class="panel">
        <h3>Upcoming deadlines <small>next 7 days</small></h3>
        <div class="row-list">
          ${upcoming.length ? upcoming.map((n) => row(n, dueBadge(n))).join("") : '<p class="muted">Nothing due soon. 🎉</p>'}
        </div>
      </div>

      <div class="panel">
        <h3>Recently edited</h3>
        <div class="row-list">
          ${recent.length ? recent.map((n) => row(n, `<span class="muted">${timeAgo(n.updated_at)}</span>`)).join("") : '<p class="muted">No notes yet. Press N to write one.</p>'}
        </div>
      </div>
    </div>`;
}

/* ---------- navigation ---------- */
function go(v) {
  view = v;
  if (v === "dashboard") { category = null; activeTag = null; $("search").value = ""; }
  closeSidebar();
  render();
  window.scrollTo({ top: 0 });
}

function closeSidebar() {
  $("sidebar").classList.remove("open");
  $("scrim").classList.add("hidden");
}

/* ---------- note actions ---------- */
async function toggle(id, field) {
  try {
    await request(`${API}/${id}/toggle/${field}`, "PATCH");
    await loadNotes();
  } catch (err) { toast(err.message); }
}

async function act(a, id) {
  try {
    if (a === "pin") return toggle(id, "pin");
    if (a === "archive") { await toggle(id, "archive"); return toast("Archived", { label: "Undo", fn: () => toggle(id, "archive") }); }
    if (a === "restore-archive") { await toggle(id, "archive"); return toast("Note restored"); }
    if (a === "trash") { await toggle(id, "trash"); return toast("Moved to trash", { label: "Undo", fn: () => toggle(id, "trash") }); }
    if (a === "restore-trash") { await toggle(id, "trash"); return toast("Note restored"); }
    if (a === "duplicate") { await request(`${API}/${id}/duplicate`, "POST"); await loadNotes(); return toast("Note duplicated"); }
    if (a === "delete") {
      if (!confirm("Delete this note forever? This cannot be undone.")) return;
      await request(`${API}/${id}`, "DELETE");
      await loadNotes();
      toast("Deleted forever");
    }
  } catch (err) { toast(err.message); }
}

async function toggleTask(id, line) {
  const n = notes.find((x) => x.id === id);
  if (!n) return;
  const lines = n.content.split("\n");
  lines[line] = lines[line].replace(/\[( |x|X)\]/, (m, c) => (c === " " ? "[x]" : "[ ]"));
  n.content = lines.join("\n");
  render();
  try {
    await request(`${API}/${id}/content`, "PATCH", { content: n.content });
  } catch (err) { toast(err.message); loadNotes(); }
}

async function emptyTrash() {
  if (!confirm("Delete everything in Trash forever?")) return;
  try {
    await request(`${API}/trash`, "DELETE");
    await loadNotes();
    toast("Trash emptied");
  } catch (err) { toast(err.message); }
}

async function quickCapture(text) {
  text = text.trim();
  if (!text) return;
  try {
    await request(API, "POST", { title: text.slice(0, 60), content: text, category: "General", color: "blue" });
    await loadNotes();
    toast("Captured ✓");
    const q = $("quick");
    if (q) q.focus();
  } catch (err) { toast(err.message); }
}

/* ---------- editor ---------- */
function getColor() { return document.querySelector('input[name="color"]:checked').value; }
function setColor(v) {
  const r = document.querySelector(`input[name="color"][value="${v}"]`);
  if (r) r.checked = true;
}

function readForm() {
  return {
    title: $("title").value,
    content: $("content").value,
    category: $("category").value,
    color: getColor(),
    tags: $("tags").value,
    due_date: $("due").value || null,
  };
}

function setStatus(s) { $("save-status").textContent = s; }

function updatePreview() {
  const text = $("content").value;
  $("preview").innerHTML = renderMarkdown(text);
  $("word-count").textContent = `${wordCount(text)} words · ${text.length} characters`;
}

function updateShareUI() {
  const shared = !!(cur && cur.token);
  $("share-label").textContent = shared ? "Copy link" : "Share";
  $("unshare-btn").classList.toggle("hidden", !shared);
}

function openEditor(id) {
  const n = id ? notes.find((x) => x.id === id) : null;
  cur = { id: n ? n.id : null, token: n ? n.share_token : null };

  $("title").value = n ? n.title : "";
  $("content").value = n ? n.content : "";
  $("category").value = n ? n.category : (category || "General");
  $("tags").value = n ? n.tags : "";
  $("due").value = n && n.due_date ? n.due_date : "";
  setColor(n ? n.color : "blue");

  setStatus(n ? "Saved" : "New note");
  setPane("write");
  updatePreview();
  updateShareUI();
  $("editor").classList.remove("hidden");
  document.body.classList.add("noscroll");
  (n ? $("content") : $("title")).focus();
}

function scheduleSave() {
  setStatus("Typing…");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 800);
}

async function persist() {
  clearTimeout(saveTimer);
  if (!cur) return;
  if (saving) { dirty = true; return; }

  const body = readForm();
  if (!body.title.trim() && !body.content.trim()) return;

  saving = true;
  dirty = false;
  setStatus("Saving…");
  try {
    if (cur.id) await request(`${API}/${cur.id}`, "PUT", body);
    else { const r = await request(API, "POST", body); cur.id = r.id; }
    setStatus("Saved ✓");
  } catch (err) {
    setStatus("Not saved");
    toast(err.message);
  }
  saving = false;
  if (dirty) persist();
}

async function settle() {
  await persist();
  while (saving) await sleep(60);
}

async function closeEditor(skipSave) {
  if (!cur) return;
  if (!skipSave) await settle();
  $("editor").classList.add("hidden");
  document.body.classList.remove("noscroll");
  cur = null;
  await loadNotes();
}

async function trashFromEditor() {
  await settle();
  const id = cur && cur.id;
  if (id) {
    try {
      await request(`${API}/${id}/toggle/trash`, "PATCH");
      toast("Moved to trash", { label: "Undo", fn: () => toggle(id, "trash") });
    } catch (err) { toast(err.message); }
  }
  closeEditor(true);
}

async function shareNote() {
  await settle();
  if (!cur || !cur.id) return toast("Write something first");
  try {
    if (!cur.token) {
      const r = await request(`${API}/${cur.id}/share`, "POST", { enable: true });
      cur.token = r.token;
      updateShareUI();
    }
    const url = `${location.origin}/s/${cur.token}`;
    try { await navigator.clipboard.writeText(url); toast("Public link copied"); }
    catch (e) { toast(url); }
  } catch (err) { toast(err.message); }
}

async function unshareNote() {
  if (!cur || !cur.id) return;
  try {
    await request(`${API}/${cur.id}/share`, "POST", { enable: false });
    cur.token = null;
    updateShareUI();
    toast("Sharing stopped");
  } catch (err) { toast(err.message); }
}

function downloadFile(name, text, type) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

function downloadMd() {
  const title = $("title").value.trim() || "note";
  downloadFile(title.replace(/[^\w\- ]+/g, "").trim() + ".md", `# ${title}\n\n${$("content").value}\n`, "text/markdown");
}

function setPane(p) {
  $("editor-body").className = "editor-body pane-" + p;
  document.querySelectorAll("#pane-toggle button").forEach((b) => b.classList.toggle("on", b.dataset.pane === p));
}

function mdAction(a) {
  const ta = $("content");
  const s = ta.selectionStart, e = ta.selectionEnd;
  const sel = ta.value.slice(s, e);
  const wrap = (l, r, ph) => ta.setRangeText(l + (sel || ph) + r, s, e, "end");
  const prefix = (p) => {
    const ls = s === 0 ? 0 : ta.value.lastIndexOf("\n", s - 1) + 1;
    ta.setRangeText(p, ls, ls, "end");
  };
  if (a === "bold") wrap("**", "**", "bold text");
  if (a === "italic") wrap("*", "*", "italic text");
  if (a === "code") wrap("`", "`", "code");
  if (a === "link") wrap("[", "](https://)", "link text");
  if (a === "heading") prefix("## ");
  if (a === "ul") prefix("- ");
  if (a === "task") prefix("- [ ] ");
  if (a === "quote") prefix("> ");
  ta.focus();
  ta.dispatchEvent(new Event("input"));
}

/* ---------- backup ---------- */
function exportJson() {
  const list = notes.filter((n) => !n.is_deleted).map((n) => ({
    title: n.title, content: n.content, category: n.category, color: n.color,
    tags: n.tags, due_date: n.due_date, is_pinned: n.is_pinned,
  }));
  if (!list.length) return toast("Nothing to back up yet");
  downloadFile(`notenest_backup_${localISO(new Date())}.json`, JSON.stringify(list, null, 2), "application/json");
  toast("Backup downloaded");
}

async function importJson(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const res = await request(`${API}/import`, "POST", JSON.parse(await file.text()));
    toast(`Imported ${res.imported} notes`);
    loadNotes();
  } catch (err) { toast("Import failed: " + err.message); }
  e.target.value = "";
}

/* ---------- themes & layout ---------- */
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  $("theme").value = t;
  store("theme", t);
}

function applyLayout(l) {
  layout = l;
  $("layout-btn").innerHTML = icon(l === "grid" ? "list" : "grid");
  store("layout", l);
  if (view !== "dashboard") renderNotesView();
}

/* ---------- command palette ---------- */
function paletteItems(q) {
  const ql = q.toLowerCase();
  const actions = [
    { label: "New note", hint: "N", icon: "plus", run: () => openEditor(null) },
    { label: "Go to Dashboard", icon: "dashboard", run: () => go("dashboard") },
    { label: "Go to All notes", icon: "notes", run: () => go("all") },
    { label: "Go to Pinned", icon: "pin", run: () => go("pinned") },
    { label: "Go to Deadlines", icon: "clock", run: () => go("due") },
    { label: "Go to Archive", icon: "archive", run: () => go("archive") },
    { label: "Go to Trash", icon: "trash", run: () => go("trash") },
    { label: "Theme: Light", icon: "go", run: () => applyTheme("light") },
    { label: "Theme: Dark", icon: "go", run: () => applyTheme("dark") },
    { label: "Theme: Forest", icon: "go", run: () => applyTheme("forest") },
    { label: "Theme: Sunset", icon: "go", run: () => applyTheme("sunset") },
    { label: "Start / pause focus timer", icon: "timer", run: toggleTimer },
    { label: "Download backup (.json)", icon: "download", run: exportJson },
    { label: "Log out", icon: "logout", run: logout },
  ].filter((a) => a.label.toLowerCase().includes(ql));

  const found = ql
    ? notes.filter((n) => !n.is_deleted && (n.title + " " + n.content + " " + n.tags).toLowerCase().includes(ql))
        .slice(0, 8).map((n) => ({ label: n.title, hint: n.category, icon: "notes", run: () => openEditor(n.id) }))
    : [];
  return [...found, ...actions];
}

function renderPalette() {
  palItems = paletteItems($("palette-input").value.trim());
  palIndex = Math.min(palIndex, Math.max(0, palItems.length - 1));
  $("palette-list").innerHTML = palItems.length
    ? palItems.map((it, i) => `<button class="pal-item ${i === palIndex ? "on" : ""}" data-i="${i}">${icon(it.icon)}<span>${esc(it.label)}</span><em>${esc(it.hint || "")}</em></button>`).join("")
    : '<p class="muted pal-empty">No results</p>';
  const on = document.querySelector(".pal-item.on");
  if (on) on.scrollIntoView({ block: "nearest" });
}

function openPalette() {
  palIndex = 0;
  $("palette").classList.remove("hidden");
  $("palette-input").value = "";
  renderPalette();
  $("palette-input").focus();
}
function closePalette() { $("palette").classList.add("hidden"); }
function runPalette(i) {
  const item = palItems[i];
  closePalette();
  if (item) item.run();
}

/* ---------- focus timer ---------- */
const timer = { mode: "focus", left: 25 * 60, end: 0, id: null };
let audioCtx = null;

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

function sessionsToday() {
  try {
    const d = JSON.parse(localStorage.getItem("sessions") || "{}");
    return d.date === localISO(new Date()) ? d.n : 0;
  } catch (e) { return 0; }
}

function renderTimer() {
  $("timer-time").textContent = fmt(timer.left);
  $("timer-mode").textContent = timer.mode === "focus" ? "Focus" : "Break";
  $("timer-toggle").textContent = timer.id ? "Pause" : "Start";
  $("timer-switch").textContent = timer.mode === "focus" ? "Break" : "Focus";
  const n = sessionsToday();
  $("timer-sessions").textContent = n ? `${n} done today` : "";
  document.title = timer.id ? `${fmt(timer.left)} · NoteNest` : "NoteNest";
}

function beep() {
  try {
    if (!audioCtx) return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.connect(g); g.connect(audioCtx.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.15, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.7);
    o.start(); o.stop(audioCtx.currentTime + 0.7);
  } catch (e) {}
}

function tick() {
  timer.left = Math.max(0, Math.round((timer.end - Date.now()) / 1000));
  if (timer.left === 0) {
    clearInterval(timer.id);
    timer.id = null;
    beep();
    if (timer.mode === "focus") {
      store("sessions", JSON.stringify({ date: localISO(new Date()), n: sessionsToday() + 1 }));
      toast("Focus session complete! Time for a break.");
    } else {
      toast("Break over. Ready to focus?");
    }
    switchMode(timer.mode === "focus" ? "break" : "focus");
    return;
  }
  renderTimer();
}

function toggleTimer() {
  if (timer.id) {
    clearInterval(timer.id);
    timer.id = null;
  } else {
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) {}
    timer.end = Date.now() + timer.left * 1000;
    timer.id = setInterval(tick, 500);
  }
  renderTimer();
}

function switchMode(m) {
  clearInterval(timer.id);
  timer.id = null;
  timer.mode = m;
  timer.left = (m === "focus" ? 25 : 5) * 60;
  renderTimer();
}

/* ---------- account ---------- */
async function logout() {
  try { await request("/api/logout", "POST"); } catch (e) {}
  location.href = "/login";
}

/* ---------- events ---------- */
document.querySelector(".sidebar").addEventListener("click", (e) => {
  const nav = e.target.closest("[data-view]");
  if (nav) return go(nav.dataset.view);

  const cat = e.target.closest("[data-cat]");
  if (cat) {
    category = category === cat.dataset.cat ? null : cat.dataset.cat;
    if (view === "dashboard") view = "all";
    closeSidebar();
    return render();
  }
  const tag = e.target.closest("[data-tag]");
  if (tag) {
    activeTag = activeTag === tag.dataset.tag ? null : tag.dataset.tag;
    if (view === "dashboard") view = "all";
    closeSidebar();
    render();
  }
});

$("notes-list").addEventListener("click", (e) => {
  if (e.target.closest("[data-new]")) return openEditor(null);
  const tag = e.target.closest("[data-tag]");
  if (tag) {
    activeTag = activeTag === tag.dataset.tag ? null : tag.dataset.tag;
    return render();
  }
  const card = e.target.closest(".note-card");
  if (!card) return;
  const id = Number(card.dataset.id);
  const btn = e.target.closest("[data-act]");
  if (btn) return act(btn.dataset.act, id);
  if (e.target.closest("a, input, label")) return;
  if (view !== "trash") openEditor(id);
});
$("notes-list").addEventListener("change", (e) => {
  if (e.target.matches("input[data-line]")) toggleTask(Number(e.target.dataset.note), Number(e.target.dataset.line));
});

$("view-sub").addEventListener("click", (e) => {
  const c = e.target.closest("[data-clear]");
  if (!c) return;
  if (c.dataset.clear === "cat") category = null; else activeTag = null;
  render();
});

$("dashboard").addEventListener("click", (e) => {
  const o = e.target.closest("[data-open]");
  if (o) openEditor(Number(o.dataset.open));
});
$("dashboard").addEventListener("keydown", (e) => {
  if (e.target.id === "quick" && e.key === "Enter") quickCapture(e.target.value);
});

$("new-btn").addEventListener("click", () => { closeSidebar(); openEditor(null); });
$("empty-trash").addEventListener("click", emptyTrash);
$("logout-btn").addEventListener("click", logout);
$("menu-btn").addEventListener("click", () => {
  $("sidebar").classList.add("open");
  $("scrim").classList.remove("hidden");
});
$("scrim").addEventListener("click", closeSidebar);

$("search").addEventListener("input", () => {
  if (view === "dashboard" && $("search").value) view = "all";
  render();
});
$("sort").addEventListener("change", render);
$("theme").addEventListener("change", (e) => applyTheme(e.target.value));
$("layout-btn").addEventListener("click", () => applyLayout(layout === "grid" ? "list" : "grid"));
$("export-btn").addEventListener("click", exportJson);
$("import-btn").addEventListener("click", () => $("import-file").click());
$("import-file").addEventListener("change", importJson);

/* editor events */
["title", "content", "category", "tags", "due"].forEach((id) => {
  $(id).addEventListener("input", () => { if (id === "content") updatePreview(); scheduleSave(); });
  $(id).addEventListener("change", scheduleSave);
});
document.querySelectorAll('input[name="color"]').forEach((r) => r.addEventListener("change", scheduleSave));

$("close-editor").addEventListener("click", () => closeEditor());
$("done-btn").addEventListener("click", () => closeEditor());
$("trash-btn").addEventListener("click", trashFromEditor);
$("share-btn").addEventListener("click", shareNote);
$("unshare-btn").addEventListener("click", unshareNote);
$("md-btn").addEventListener("click", downloadMd);
$("editor").addEventListener("mousedown", (e) => { if (e.target === $("editor")) closeEditor(); });

document.querySelector(".md-toolbar").addEventListener("click", (e) => {
  const b = e.target.closest("[data-md]");
  if (b) mdAction(b.dataset.md);
  const p = e.target.closest("[data-pane]");
  if (p) setPane(p.dataset.pane);
});

$("content").addEventListener("keydown", (e) => {
  const ta = e.target;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    return persist();
  }
  // Enter inside a list or checklist continues it automatically
  if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && ta.selectionStart === ta.selectionEnd) {
    const pos = ta.selectionStart;
    const ls = pos === 0 ? 0 : ta.value.lastIndexOf("\n", pos - 1) + 1;
    const m = ta.value.slice(ls, pos).match(LIST_RE);
    if (!m) return;
    e.preventDefault();
    if (!m[4].trim()) {
      ta.setRangeText("", ls, pos, "end");
    } else {
      let marker = m[2];
      if (/^\d+\./.test(marker)) marker = parseInt(marker, 10) + 1 + ".";
      ta.setRangeText("\n" + m[1] + marker + " " + (m[3] ? "[ ] " : ""), pos, pos, "end");
    }
    ta.dispatchEvent(new Event("input"));
  }
});

/* palette events */
$("palette-input").addEventListener("input", () => { palIndex = 0; renderPalette(); });
$("palette-input").addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); palIndex = Math.min(palItems.length - 1, palIndex + 1); renderPalette(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); palIndex = Math.max(0, palIndex - 1); renderPalette(); }
  else if (e.key === "Enter") { e.preventDefault(); runPalette(palIndex); }
});
$("palette-list").addEventListener("click", (e) => {
  const b = e.target.closest("[data-i]");
  if (b) runPalette(Number(b.dataset.i));
});
$("palette").addEventListener("mousedown", (e) => { if (e.target === $("palette")) closePalette(); });

/* timer events */
$("timer-toggle").addEventListener("click", toggleTimer);
$("timer-reset").addEventListener("click", () => switchMode(timer.mode));
$("timer-switch").addEventListener("click", () => switchMode(timer.mode === "focus" ? "break" : "focus"));

/* global shortcuts */
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    return $("palette").classList.contains("hidden") ? openPalette() : closePalette();
  }
  if (e.key === "Escape") {
    if (!$("palette").classList.contains("hidden")) return closePalette();
    if (cur) return closeEditor();
  }
  const tag = document.activeElement.tagName;
  const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector(".modal:not(.hidden)")) return;
  if (e.key === "/") { e.preventDefault(); $("search").focus(); }
  if (e.key.toLowerCase() === "n") { e.preventDefault(); openEditor(null); }
});

/* ---------- start ---------- */
(function init() {
  paintIcons();
  applyTheme(recall("theme", "light"));
  layout = recall("layout", "grid");
  $("layout-btn").innerHTML = icon(layout === "grid" ? "list" : "grid");

  const name = window.USER.name || "";
  $("user-name").textContent = name;
  $("avatar").textContent = (name.trim()[0] || "?").toUpperCase();

  renderTimer();
  loadNotes();
})();