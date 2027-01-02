// Torque — UI
import { createBackend, localDateStr, REACTIONS, VAULT_MAX_BYTES, VAULT_FILES_PER_MESSAGE, ONCE_WINDOW_MS, isSetupError } from "./data.js";
import { playIntro, prefersReducedMotion } from "./intro.js";
import { mountCalculator, moveIndicator } from "./calc.js";
import { ADMIN_EMAIL, TEAM_NAME, GRAPHITE_APP_URL } from "./config.js";
import { createGraphite, mapPriority } from "./graphite.js";
import { prefs, setPref, resetPrefs, onPrefsChange, hour12, osReducedMotion } from "./prefs.js";

/* ==========================================================
   Icons (inline SVG)
   ========================================================== */
const svg = (d, s = 18, sw = 1.8) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  home: (s) => svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>', s),
  calc: (s) => svg('<rect x="4" y="2.5" width="16" height="19" rx="2.5"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>', s),
  team: (s) => svg('<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20"/><circle cx="10" cy="8" r="3.5"/><path d="M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.6a3.5 3.5 0 0 1 0 6.8"/>', s),
  sun: (s) => svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', s),
  moon: (s) => svg('<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>', s),
  out: (s) => svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>', s),
  x: (s) => svg('<path d="M18 6 6 18M6 6l12 12"/>', s),
  check: (s, sw = 2.4) => svg('<path d="M20 6 9 17l-5-5"/>', s, sw),
  chev: (s) => svg('<path d="m6 9 6 6 6-6"/>', s),
  bell: (s) => svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', s),
  edit: (s) => svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', s),
  trash: (s) => svg('<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>', s),
  plus: (s) => svg('<path d="M12 5v14M5 12h14"/>', s),
  cal: (s) => svg('<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>', s),
  mega: (s) => svg('<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>', s),
  clock: (s) => svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', s),
  alert: (s) => svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>', s),
  list: (s) => svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', s),
  sparkle: (s) => svg('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>', s),
  image: (s) => svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>', s),
  imageOff: (s) => svg('<path d="M2 2l20 20"/><path d="M10.4 5H18a3 3 0 0 1 3 3v7.6M21 21H6a3 3 0 0 1-3-3V6"/><path d="m14 14-3.5-3.5L5 21"/>', s),
  upload: (s) => svg('<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>', s),
  send: (s) => svg('<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>', s),
  user: (s) => svg('<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>', s),
  eye: (s) => svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', s),
  google: () => '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>',
  chat: (s) => svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>', s, 2),
  vault: (s) => svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 8.5V7M12 17v-1.5M15.5 12H17M7 12h1.5M7 20v1.5M17 20v1.5"/>', s),
  clip: (s) => svg('<path d="m21.4 11.1-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2L10.2 17a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/>', s),
  mic: (s) => svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', s, 2),
  smile: (s) => svg('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>', s),
  file: (s) => svg('<path d="M14 2.5H7a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5z"/><path d="M14 2.5v5h5"/>', s),
  download: (s) => svg('<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 18v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"/>', s),
  lock: (s) => svg('<rect x="4.5" y="11" width="15" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>', s),
  sliders: (s) => svg('<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>', s),
  notebook: (s) => svg('<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3v18M3.5 7H6M3.5 12H6M3.5 17H6M10 8h5M10 12h5"/>', s),
  ext: (s) => svg('<path d="M7 17 17 7M9 7h8v8"/>', s, 2.2),
  arrowDown: (s) => svg('<path d="M12 5v14M6 13l6 6 6-6"/>', s),
  spinner: (s = 16) => `<svg class="spin" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.2-8.6"/></svg>`,
};
// Gear-inspired logo mark: an 8-tooth gear with a hub.
const LOGO_MARK = (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10.6 2h2.8l.5 2.4a7.8 7.8 0 0 1 1.9.8l2-1.4 2 2-1.4 2c.3.6.6 1.2.8 1.9l2.4.5v2.8l-2.4.5a7.8 7.8 0 0 1-.8 1.9l1.4 2-2 2-2-1.4c-.6.3-1.2.6-1.9.8l-.5 2.4h-2.8l-.5-2.4a7.8 7.8 0 0 1-1.9-.8l-2 1.4-2-2 1.4-2a7.8 7.8 0 0 1-.8-1.9L2 13.4v-2.8l2.4-.5c.2-.7.5-1.3.8-1.9l-1.4-2 2-2 2 1.4c.6-.3 1.2-.6 1.9-.8z"/><circle cx="12" cy="12" r="3.4" fill="var(--accent)"/><path fill="none" stroke="var(--accent)" stroke-width="1.6" d="M12 12l3-3" opacity=".0"/></svg>`;
const logoHtml = (team = true) => `<span class="logo"><span class="logo-mark">${LOGO_MARK(18)}</span><span><span class="logo-word">Torque</span>${team ? `<span class="logo-team" style="display:block;line-height:1.1">Team ${TEAM_NAME}</span>` : ""}</span></span>`;

/* ==========================================================
   Utilities
   ========================================================== */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
const reduced = () => prefersReducedMotion();
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
// Display name: profiles.name, never the email. Fall back to the part before @ only when name is empty,
// and strip a domain if an email ever ended up stored as a name.
const emailPrefix = (e) => String(e || "").split("@")[0];
function displayName(p) {
  if (!p) return "";
  let n = String(p.name || "").trim();
  if (n.includes("@")) n = emailPrefix(n);
  return n || emailPrefix(p.email) || "Member";
}
const cleanName = (n) => { const s = String(n || "").trim(); return s.includes("@") ? emailPrefix(s) : s; };
// True when the name is still the auto-filled email prefix (or blank / an email).
function nameLooksAuto(p) {
  if (!p) return false;
  const n = String(p.name || "").trim();
  if (!n || n.includes("@")) return true;
  const pre = emailPrefix(p.email).toLowerCase();
  return !!pre && n.toLowerCase() === pre;
}
const firstName = (n) => (String(n || "").trim().split(/\s+/)[0] || "there");
const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || "?";
const AV = [["#2563eb", "#7c3aed"], ["#0891b2", "#2563eb"], ["#16a34a", "#0d9488"], ["#ea580c", "#db2777"], ["#9333ea", "#c026d3"], ["#0f766e", "#65a30d"], ["#e11d48", "#f97316"]];
// Initials avatar with an optional photo layered on top. If the photo is missing or fails to load,
// the image removes itself and the colored initials underneath show through.
const safeImgUrl = (u) => (typeof u === "string" && /^(https:|blob:|data:image\/)/i.test(u.trim()) ? u.trim() : "");
function avatar(name, cls = "", url = "", uid = "") {
  let h = 0; for (const c of String(name || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [a, b] = AV[h % AV.length];
  const src = safeImgUrl(url);
  const img = src ? `<img class="av-img" src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode&&this.parentNode.classList.remove('has-img');this.remove()">` : "";
  const on = uid && S.online && S.online.has(uid);
  return `<span class="avatar ${cls}${src ? " has-img" : ""}${on ? " online" : ""}" style="--av1:${a};--av2:${b}"${uid ? ` data-uid="${esc(uid)}"` : ""}><span class="av-ini">${esc(initials(name))}</span>${img}</span>`;
}
// Avatar for a profile row (uses its photo when it has one).
const avatarOf = (p, cls = "") => avatar(displayName(p), cls, p && p.avatar_url, p && p.id);
const profileById = (id) => S.profiles.find((x) => x.id === id) || (S.profile && S.profile.id === id ? S.profile : null);
// Announcements only store the author's name; match it back to a profile for the photo.
function profileByName(n) {
  const k = String(n || "").trim().toLowerCase();
  if (!k) return null;
  return S.profiles.find((x) => displayName(x).toLowerCase() === k || String(x.name || "").trim().toLowerCase() === k) || null;
}
const CATEGORIES = ["Build", "Code", "Notebook", "Drive practice", "Other"];
const STATUS_LABEL = { todo: "To do", in_progress: "In progress", done: "Done" };
const PRIORITY_LABEL = { low: "Low", normal: "Normal", high: "High" };

function parseDate(ds) { if (!ds) return null; const [y, m, d] = ds.split("-").map(Number); return new Date(y, m - 1, d); }
function daysUntil(ds) {
  const d = parseDate(ds); if (!d) return null;
  const t = parseDate(localDateStr());
  return Math.round((d - t) / 86400000);
}
function relDue(ds, done = false) {
  const n = daysUntil(ds);
  if (n === null) return { text: "No due date", cls: "", n: null };
  const d = parseDate(ds);
  const wd = d.toLocaleDateString("en-US", { weekday: "short" });
  const md = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  let text;
  if (n < -1) text = `Overdue by ${-n} days`;
  else if (n === -1) text = "Due yesterday";
  else if (n === 0) text = "Due today";
  else if (n === 1) text = "Due tomorrow";
  else if (n < 7) text = `Due ${wd}`;
  else text = `Due ${md}`;
  if (done) return { text: `Was due ${md}`, cls: "", n };
  return { text, cls: n < 0 ? "due-overdue" : n <= 3 ? "due-soon" : "", n };
}
function timeAgo(iso) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
const todayLong = () => new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

/* ==========================================================
   Theme
   ========================================================== */
function getTheme() { return document.documentElement.getAttribute("data-theme") || "light"; }
// Theme lives in preferences (prefs.js applies data-theme and keeps the old "torque-theme" key in sync).
function setTheme(t) { setPref("theme", t); syncThemeChrome(); }
function syncThemeChrome() {
  const t = getTheme();
  $$("[data-theme-icon]").forEach((el) => (el.innerHTML = t === "dark" ? ICON.sun(17) : ICON.moon(17)));
  $$("[data-theme-label]").forEach((el) => (el.textContent = t === "dark" ? "Light mode" : "Dark mode"));
}
const toggleTheme = () => setTheme(getTheme() === "dark" ? "light" : "dark");

/* ==========================================================
   Toasts & modals
   ========================================================== */
function toast(msg, type = "ok") {
  const host = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast" + (type === "err" ? " err" : "");
  el.innerHTML = `<span class="ti">${type === "err" ? ICON.x(12) : ICON.check(12, 3)}</span><span>${esc(msg)}</span>`;
  host.appendChild(el);
  const inKf = reduced() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateX(28px) scale(.98)" }, { opacity: 1, transform: "none" }];
  el.animate(inKf, { duration: 320, easing: EASE });
  setTimeout(() => {
    const out = el.animate(reduced() ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(28px)" }], { duration: 260, easing: "ease-in", fill: "forwards" });
    out.onfinish = () => el.remove();
  }, type === "err" ? 4200 : 2800);
}

function openModal(title, bodyHtml, onMount) {
  const host = $("#modal-root");
  const back = document.createElement("div");
  back.className = "modal-back";
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-close aria-label="Close">${ICON.x(18)}</button></div><div class="modal-body">${bodyHtml}</div></div>`;
  host.appendChild(back);
  const modal = $(".modal", back);
  back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
  if (!reduced()) modal.animate([{ opacity: 0, transform: "translateY(10px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: EASE });
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    document.removeEventListener("keydown", onEsc);
    const a = back.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: "ease-in", fill: "forwards" });
    if (!reduced()) modal.animate([{ transform: "none" }, { transform: "translateY(6px) scale(.98)" }], { duration: 160, fill: "forwards" });
    a.onfinish = () => back.remove();
  };
  const onEsc = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onEsc);
  back.addEventListener("mousedown", (e) => { if (e.target === back) close(); });
  $$("[data-close]", back).forEach((b) => b.addEventListener("click", close));
  onMount && onMount(modal, close);
  const f = $("input, textarea, select, button.btn-primary", modal);
  if (f) setTimeout(() => f.focus(), 50);
  return close;
}
function confirmDialog(title, text, okLabel = "Confirm", danger = false) {
  return new Promise((resolve) => {
    let answered = false;
    openModal(title, `<p style="color:var(--text-2);margin-bottom:18px">${esc(text)}</p><div class="form-actions"><button class="btn" data-close>Cancel</button><button class="btn ${danger ? "btn-primary" : "btn-primary"}" data-ok style="${danger ? "background:var(--danger)" : ""}">${esc(okLabel)}</button></div>`, (m, close) => {
      $("[data-ok]", m).addEventListener("click", () => { answered = true; resolve(true); close(); });
      const obs = new MutationObserver(() => { if (!m.isConnected) { obs.disconnect(); if (!answered) resolve(false); } });
      obs.observe($("#modal-root"), { childList: true });
    });
  });
}
function setBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = `${ICON.spinner(15)} ${label || ""}`; }
  else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
}
function fadeUp(els, base = 0, step = 60) {
  if (reduced()) { els.forEach((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: "backwards" })); return; }
  els.forEach((el, i) => el.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 560, delay: base + i * step, easing: EASE, fill: "backwards" }));
}

/* ==========================================================
   State
   ========================================================== */
const S = {
  backend: null,
  user: null,
  profile: null,
  profiles: [],
  tasks: [],
  announcements: [],
  events: [],
  view: "home",
  viewAsId: null,
  prevSeen: null,
  changes: new Map(), // task id -> "new" | "updated"
  known: new Map(), // task id -> edited_at, for live change detection
  bannerDismissed: false,
  openTaskId: null,
  teamFilter: { member: "", status: "" },
  calc: null,
  timers: [],
  unsub: null,
  pollTimer: null,
  authTab: "signin",
  // Chat + vault
  messages: [],
  reactions: [],
  files: [],
  vreqs: [],
  vgrants: [],
  chatReady: null, // null = not loaded, false = chat.sql not run yet
  chatSeenAt: "",
  outbox: [], // messages being sent (optimistic)
  uploading: new Map(), // message id -> [{ key, name, size }]
  pendingFiles: [], // composer attachments
  drafts: "",
  online: new Set(),
  typers: new Map(), // user id -> expiry ms
  presenceLeave: null,
  typing: null,
  typingSentAt: 0,
  typingStopT: null,
  graphite: null, // Torque -> Graphite notebook link (js/graphite.js)
};
const root = () => $("#root");
const isDemo = () => S.backend && S.backend.mode === "demo";
const isAdmin = () => S.profile && S.profile.role === "admin" && S.profile.status === "approved";
const adminView = () => isAdmin() && !S.viewAsId;
const me = () => (S.viewAsId ? S.profiles.find((p) => p.id === S.viewAsId) : S.profile) || S.profile;
const myTasks = () => S.tasks.filter((t) => t.assignee_id === me().id);
// Tasks the signed-in user created for someone else ("Assigned by me").
const assignedByMe = () => S.tasks.filter((t) => t.created_by === S.profile.id && t.assignee_id !== S.profile.id);
// Mirrors the database rules: the admin or the task's creator may edit fields and delete;
// the assignee may only change status.
const canManageTask = (t) => !!t && (isAdmin() || (!!S.profile && t.created_by === S.profile.id));
const creatorName = (t) => (t && t.created_by ? profileName(t.created_by) : "");
const profileName = (id) => { const p = S.profiles.find((x) => x.id === id); return p ? displayName(p) : "Unassigned"; };
const demoPill = () => (isDemo() ? `<span class="pill-demo" title="${esc(S.backend.reason || "Demo mode")}">Demo</span>` : "");

function stopLive() {
  S.timers.forEach(clearInterval); S.timers = [];
  leaveRealtimeExtras();
  if (S.unsub) { S.unsub(); S.unsub = null; }
  if (S.pollTimer) { clearInterval(S.pollTimer); S.pollTimer = null; }
  if (S.calc) { S.calc.destroy(); S.calc = null; }
}

/* ==========================================================
   Boot & routing
   ========================================================== */
async function boot() {
  root().innerHTML = `<div class="boot">${ICON.spinner(22)}</div>`;
  S.backend = await createBackend();
  if (isDemo()) console.info("[Torque] Demo mode:", S.backend.reason);
  S.graphite = createGraphite({ backend: S.backend, demo: isDemo() && !gnetHook(), onChange: paintGraphite });
  S.backend.onAuthChange((evt) => {
    // Sign-in is routed explicitly by the auth form; here we only react to sign-out
    // (including sign-out from another tab or an expired session).
    if (evt === "SIGNED_OUT") { stopLive(); S.profile = null; S.user = null; S.viewAsId = null; renderAuth(); }
    else if (evt === "PASSWORD_RECOVERY") { stopLive(); renderSetPassword(); }
  });
  await route();
}

let routing = null;
function route() {
  if (!routing) routing = doRoute().finally(() => { routing = null; });
  return routing;
}
async function doRoute() {
  stopLive();
  try {
    S.user = await S.backend.getUser();
    if (isDemo() && new URLSearchParams(location.search).get("recovery") === "1") return renderSetPassword(); // demo preview
    if (S.user && S.backend.isRecovery && S.backend.isRecovery()) return renderSetPassword();
    if (!S.user) { const ue = S.backend.urlError; S.backend.urlError = ""; return renderAuth(ue ? `That link didn't work: ${ue}. Request a new one below.` : ""); }
    let p = await S.backend.getMyProfile();
    // The profile row is created by a trigger at sign-up; give it a moment.
    for (let i = 0; !p && i < 4; i++) { await new Promise((r) => setTimeout(r, 700)); p = await S.backend.getMyProfile(); }
    if (!p) throw new Error("Your profile couldn't be loaded. Try signing in again.");
    S.profile = p;
    if (p.status === "approved") return enterApp();
    if (p.status === "denied") return renderDenied();
    return renderPending();
  } catch (err) {
    console.error(err);
    renderAuth(err.message);
  }
}

/* ==========================================================
   Auth screen
   ========================================================== */
function renderAuth(errorMsg = "") {
  stopLive();
  const signup = S.authTab === "signup";
  root().innerHTML = `
  <div class="auth">
    <div class="auth-grid"></div>
    <div class="auth-top">${demoPill()}<button class="icon-btn" data-theme-toggle aria-label="Toggle theme"><span data-theme-icon>${getTheme() === "dark" ? ICON.sun(17) : ICON.moon(17)}</span></button></div>
    <div class="auth-card">
      <div class="auth-brand">
        <span class="logo-mark">${LOGO_MARK(26)}</span>
        <h1>Torque</h1>
        <p>Your team's tasks, all in one place.</p>
      </div>
      <div class="tabs full" data-auth-tabs role="tablist">
        <span class="tab-ind"></span>
        <button class="${signup ? "" : "on"}" data-tab="signin" role="tab">Sign in</button>
        <button class="${signup ? "on" : ""}" data-tab="signup" role="tab">Create account</button>
      </div>
      <form data-auth-form novalidate>
        <label class="field" data-name-field ${signup ? "" : "hidden"}><span>Name</span><input class="input" name="name" autocomplete="name" maxlength="40" placeholder="Your full name"></label>
        <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email" placeholder="you@example.com" required></label>
        <div class="field">
          <div class="pw-head"><label for="auth-pw">Password</label><button type="button" class="link-btn" data-forgot ${signup ? "hidden" : ""}>Forgot password?</button></div>
          <input class="input" id="auth-pw" name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" placeholder="${signup ? "At least 6 characters" : "••••••••"}" required minlength="6">
        </div>
        <div class="form-error" data-err>${esc(errorMsg)}</div>
        <button class="btn btn-primary btn-block" type="submit" data-submit>${signup ? "Create account" : "Sign in"}</button>
        <div class="divider">or</div>
        <button class="btn btn-block" type="button" disabled title="Coming soon">${ICON.google()} Continue with Google — coming soon</button>
      </form>
      <p class="auth-foot">${isDemo() ? "Demo mode: any email and password signs you in as the admin. Create an account to see the approval flow." : "New members need approval from the team admin before they can see tasks."}</p>
    </div>
  </div>`;
  const tabs = $("[data-auth-tabs]");
  requestAnimationFrame(() => moveIndicator(tabs, ".tab-ind", false));
  const card = $(".auth-card");
  if (!reduced()) card.animate([{ opacity: 0, transform: "translateY(14px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: 520, easing: EASE });
  $("[data-theme-toggle]").addEventListener("click", toggleTheme);
  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]"); if (!b || b.classList.contains("on")) return;
    S.authTab = b.dataset.tab;
    const su = S.authTab === "signup";
    $$("button", tabs).forEach((x) => x.classList.toggle("on", x === b));
    moveIndicator(tabs);
    const nameField = $("[data-name-field]");
    nameField.hidden = !su;
    if (su && !reduced()) nameField.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: EASE });
    $("[data-submit]").textContent = su ? "Create account" : "Sign in";
    $("[data-forgot]").hidden = su;
    $('input[name="password"]').setAttribute("autocomplete", su ? "new-password" : "current-password");
    $('input[name="password"]').placeholder = su ? "At least 6 characters" : "••••••••";
    $("[data-err]").textContent = "";
  });
  $("[data-forgot]").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const errEl = $("[data-err]");
    const email = $('input[name="email"]').value.trim();
    errEl.style.color = "";
    if (!/^\S+@\S+\.\S+$/.test(email)) { errEl.textContent = "Enter your email above, then tap Forgot password."; $('input[name="email"]').focus(); return; }
    btn.disabled = true; btn.textContent = "Sending…";
    try {
      await S.backend.resetPassword(email);
      errEl.style.color = "var(--ok)";
      errEl.textContent = isDemo() ? "Demo mode: no email sent. Add ?demo=1&recovery=1 to preview the reset screen." : `Check ${email} for a link to set a new password.`;
      btn.textContent = "Link sent";
    } catch (err) {
      errEl.textContent = /rate|security purposes/i.test(err.message) ? "Too many requests. Wait a minute, then try again." : err.message;
      btn.disabled = false; btn.textContent = "Forgot password?";
    }
  });
  $("[data-auth-form]").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const name = f.name.value.trim(), email = f.email.value.trim(), password = f.password.value;
    const errEl = $("[data-err]");
    errEl.textContent = "";
    const su = S.authTab === "signup";
    if (su && !name) return (errEl.textContent = "Please enter your name.");
    if (su && name.length > 40) return (errEl.textContent = "Keep your name to 40 characters or fewer.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return (errEl.textContent = "Please enter a valid email.");
    if (!password || (su && password.length < 6)) return (errEl.textContent = su ? "Password must be at least 6 characters." : "Please enter your password.");
    const btn = $("[data-submit]");
    setBusy(btn, true, su ? "Creating account…" : "Signing in…");
    try {
      if (su) {
        const r = await S.backend.signUp(name, email, password);
        if (r && r.needsConfirm) {
          setBusy(btn, false);
          S.authTab = "signin";
          renderAuth("");
          $("[data-err]").style.color = "var(--ok)";
          $("[data-err]").textContent = "Check your email to confirm your account, then sign in.";
          return;
        }
      } else {
        await S.backend.signIn(email, password);
      }
      await route();
    } catch (err) {
      setBusy(btn, false);
      errEl.textContent = /invalid login/i.test(err.message) ? "That email and password don't match." : err.message;
      if (!reduced()) card.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-3px)" }, { transform: "translateX(0)" }], { duration: 320 });
    }
  });
}

/* ==========================================================
   Pending & denied
   ========================================================== */
function statusShell(inner) {
  root().innerHTML = `<div class="auth"><div class="auth-grid"></div><div class="auth-top">${demoPill()}<button class="icon-btn" data-theme-toggle aria-label="Toggle theme"><span data-theme-icon>${getTheme() === "dark" ? ICON.sun(17) : ICON.moon(17)}</span></button></div><div class="auth-card status-card">${inner}</div></div>`;
  $("[data-theme-toggle]").addEventListener("click", toggleTheme);
  if (!reduced()) $(".auth-card").animate([{ opacity: 0, transform: "translateY(14px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: 520, easing: EASE });
  const so = $("[data-signout]");
  if (so) so.addEventListener("click", async () => { setBusy(so, true, "Signing out…"); await S.backend.signOut(); });
}
function renderPending() {
  stopLive();
  statusShell(`
    <div class="status-icon wait">${ICON.clock(26)}</div>
    <h2>Waiting for approval</h2>
    <p>Thanks${S.profile ? ", " + esc(firstName(displayName(S.profile))) : ""}! Your request to join team ${TEAM_NAME} has been sent. You'll get in as soon as the team admin approves it.</p>
    <div class="status-line"><span class="pulse-dot"></span>Checking every 10 seconds</div>
    <div class="form-actions" style="justify-content:center">
      ${isDemo() ? `<button class="btn" data-demo-approve>Simulate approval (demo)</button>` : ""}
      <button class="btn btn-ghost" data-signout>${ICON.out(16)} Sign out</button>
    </div>`);
  const check = async () => {
    try {
      const p = await S.backend.getMyProfile();
      if (!p) return;
      S.profile = p;
      if (p.status === "approved") { clearInterval(S.pollTimer); S.pollTimer = null; toast("You're approved — welcome!"); enterApp(); }
      else if (p.status === "denied") { clearInterval(S.pollTimer); S.pollTimer = null; renderDenied(); }
    } catch (err) { console.warn(err); }
  };
  S.pollTimer = setInterval(check, 10000);
  const da = $("[data-demo-approve]");
  if (da) da.addEventListener("click", () => { S.backend.demoApproveSelf(); check(); });
}
function renderSetPassword() {
  stopLive();
  statusShell(`
    <div class="status-icon" style="background:var(--accent-soft);color:var(--accent)">${svg('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 26)}</div>
    <h2>Set a new password</h2>
    <p>Choose a password for your Torque account. You'll use it to sign in from now on.</p>
    <form class="inline-form" data-newpw-form novalidate style="text-align:left">
      <label class="field"><span>New password</span><input class="input" name="pw" type="password" autocomplete="new-password" placeholder="At least 6 characters" minlength="6" required></label>
      <label class="field"><span>Confirm password</span><input class="input" name="pw2" type="password" autocomplete="new-password" placeholder="Type it again" required></label>
      <div class="form-error" data-err></div>
      <button class="btn btn-primary btn-block" type="submit">Save password</button>
      <button class="btn btn-ghost btn-block" type="button" data-signout>Cancel</button>
    </form>`);
  const f = $("[data-newpw-form]");
  setTimeout(() => f.pw.focus(), 60);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = $("[data-err]", f);
    errEl.textContent = "";
    if (f.pw.value.length < 6) return (errEl.textContent = "Password must be at least 6 characters.");
    if (f.pw.value !== f.pw2.value) return (errEl.textContent = "Those passwords don't match.");
    const btn = $('button[type="submit"]', f);
    setBusy(btn, true, "Saving…");
    try {
      await S.backend.updatePassword(f.pw.value);
      if (isDemo()) history.replaceState(null, "", location.pathname + "?demo=1");
      toast("Password updated");
      await route();
    } catch (err) {
      setBusy(btn, false);
      errEl.textContent = /session|expired|jwt/i.test(err.message) ? "This reset link has expired. Go back and request a new one." : err.message;
    }
  });
}
function renderDenied() {
  stopLive();
  statusShell(`
    <div class="status-icon no">${ICON.x(26)}</div>
    <h2>Access not approved</h2>
    <p>Your request to join team ${TEAM_NAME} wasn't approved. If you think this is a mistake, talk to the team admin.</p>
    <div class="form-actions" style="justify-content:center"><button class="btn" data-signout>${ICON.out(16)} Sign out</button></div>`);
}

/* ==========================================================
   Data loading & change detection
   ========================================================== */
async function loadAll() {
  const b = S.backend;
  const [profiles, tasks, announcements, events] = await Promise.all([
    b.listProfiles().catch((e) => (console.warn(e), S.profiles)),
    b.listTasks().catch((e) => (console.warn(e), S.tasks)),
    b.listAnnouncements().catch((e) => (console.warn(e), S.announcements)),
    b.listEvents().catch((e) => (console.warn(e), S.events)),
  ]);
  S.profiles = profiles || [];
  S.tasks = tasks || [];
  S.announcements = (announcements || []).slice().sort((a, b2) => String(b2.created_at).localeCompare(String(a.created_at)));
  S.events = events || [];
  await loadChat();
}
const ts = (iso) => (iso ? new Date(iso).getTime() : 0);
function computeChanges() {
  S.changes = new Map();
  const prev = ts(S.prevSeen);
  for (const t of S.tasks) {
    if (t.assignee_id !== S.profile.id) continue;
    if (!prev || ts(t.created_at) > prev) S.changes.set(t.id, "new");
    else if (ts(t.edited_at) > prev && ts(t.edited_at) - ts(t.created_at) > 5000) S.changes.set(t.id, "updated");
  }
  S.known = new Map(S.tasks.map((t) => [t.id, t.edited_at]));
}
function detectLiveChanges() {
  let fresh = 0;
  for (const t of S.tasks) {
    if (t.assignee_id !== S.profile.id) continue;
    if (!S.known.has(t.id)) { S.changes.set(t.id, "new"); fresh++; }
    else if (S.known.get(t.id) !== t.edited_at && ts(t.edited_at) - ts(t.created_at) > 5000) { if (S.changes.get(t.id) !== "new") S.changes.set(t.id, "updated"); fresh++; }
  }
  S.known = new Map(S.tasks.map((t) => [t.id, t.edited_at]));
  return fresh;
}

/* ==========================================================
   App shell
   ========================================================== */
function navItems() {
  const open = myTasks().filter((t) => t.status !== "done").length;
  const pending = S.profiles.filter((p) => p.status === "pending").length;
  const unread = chatUnread();
  const vaultN = vaultBadgeCount();
  const items = [
    { id: "home", label: "Home", icon: ICON.home, count: open },
    { id: "chat", label: "Chat", icon: ICON.chat, count: unread, alert: unread > 0 },
    { id: "vault", label: "Vault", icon: ICON.vault, count: vaultN, alert: vaultN > 0 },
    { id: "calc", label: "Calculator", icon: ICON.calc },
  ];
  if (adminView()) items.push({ id: "team", label: "Team", icon: ICON.team, count: pending, alert: pending > 0 });
  else items.push({ id: "assigned", label: "Assigned", icon: ICON.send });
  return items;
}
function sidebarHtml() {
  return `
    ${logoHtml(true)}
    <div class="nav-section">Workspace</div>
    ${navItems().map((n) => `<button class="nav-item ${S.view === n.id ? "active" : ""}" data-nav="${n.id}" title="${n.label}">${n.icon(18)}<span>${n.label}</span>${n.count ? `<span class="count${n.alert ? " alert" : ""}" data-count-for="${n.id}">${n.count > 99 ? "99+" : n.count}</span>` : ""}</button>`).join("")}
    <div class="sidebar-foot">
      ${isDemo() ? `<div class="view-as"><span>${ICON.eye(15)}</span><span style="flex:1;min-width:0">Demo: ${esc(firstName(displayName(S.profile)))} <span style="color:var(--text-3)">(${isAdmin() ? "admin" : "member"})</span></span><button class="btn btn-sm" data-demo-switch>Switch</button></div>` : ""}
      <button class="nav-item" data-open-prefs title="Preferences">${ICON.sliders(17)}<span>Preferences</span></button>
      <button class="nav-item" data-theme-toggle title="Toggle light/dark"><span data-theme-icon>${getTheme() === "dark" ? ICON.sun(17) : ICON.moon(17)}</span><span data-theme-label>${getTheme() === "dark" ? "Light mode" : "Dark mode"}</span></button>
    </div>`;
}
function tabbarHtml() {
  return navItems().map((n) => `<button class="${S.view === n.id ? "active" : ""}" data-nav="${n.id}">${n.icon(22)}<span>${n.label}</span>${n.alert ? `<span class="tb-badge">${n.count > 99 ? "99+" : n.count}</span>` : ""}</button>`).join("");
}
function topbarHtml() {
  const p = me();
  const titles = { home: `${greeting()}, ${esc(firstName(displayName(p)))}`, calc: "Calculator", team: "Team", assigned: "Assigned by me", chat: "Team chat", vault: "File vault" };
  const subs = { home: todayLong(), calc: "Quick math and robotics helpers", team: `Manage members and assignments for ${TEAM_NAME}`, assigned: "Tasks you've handed to teammates", chat: `Everyone on ${TEAM_NAME}`, vault: isAdmin() ? "Team files and who can open them" : "Team files. Ask the admin for access to others' files" };
  return `
    <span class="mobile-logo">${logoHtml(false)}</span>
    <div class="greet"><h1>${titles[S.view]}</h1><p>${subs[S.view]}</p></div>
    <div class="topbar-right">
      ${S.viewAsId ? `<span class="chip" style="color:var(--accent);background:var(--accent-soft);border-color:transparent">${ICON.eye(13)} Viewing as ${esc(firstName(displayName(p)))}</span>` : ""}
      ${demoPill()}
      <div class="menu-wrap">
        <button class="avatar-btn" data-avatar aria-haspopup="menu" aria-label="Account menu" style="border:0;background:none">${avatarOf(S.profile)}</button>
      </div>
    </div>`;
}
function renderShell() {
  root().innerHTML = `
    <div class="shell">
      <aside class="sidebar" data-sidebar>${sidebarHtml()}</aside>
      <div class="main">
        <header class="topbar" data-topbar>${topbarHtml()}</header>
        <main class="content" data-content></main>
      </div>
    </div>
    <nav class="tabbar" data-tabbar aria-label="Main">${tabbarHtml()}</nav>`;
  bindChrome();
  // Delegated handlers live on the content element, which is rebuilt with the shell.
  const content = $("[data-content]");
  content.addEventListener("click", onContentClick);
  content.addEventListener("change", onContentChange);
  content.addEventListener("submit", onContentSubmit);
}
function refreshChrome() {
  const sb = $("[data-sidebar]"), tb = $("[data-topbar]"), tab = $("[data-tabbar]");
  if (sb) sb.innerHTML = sidebarHtml();
  if (tb) tb.innerHTML = topbarHtml();
  if (tab) tab.innerHTML = tabbarHtml();
}
let chromeBound = false;
function bindChrome() {
  if (!chromeBound) { root().addEventListener("click", onChromeClick); chromeBound = true; }
  window.onscroll = () => { const tb = $("[data-topbar]"); tb && tb.classList.toggle("scrolled", window.scrollY > 4); };
}
// Demo mode only: sign the demo session in as another account so member flows can be tried.
function openDemoSwitch() {
  if (!isDemo()) return;
  const people = S.profiles.filter((p) => p.status === "approved").sort((a, b) => (b.role === "admin") - (a.role === "admin") || displayName(a).localeCompare(displayName(b)));
  openModal("Switch demo account", `<p style="margin:0 0 10px;color:var(--text-2);font-size:calc(13px * var(--text-scale, 1))">Demo only: act as another team member to try what they can see and do.</p>
    ${people.map((p) => `<div class="person">${avatarOf(p)}<div class="person-info"><strong>${esc(displayName(p))}${p.id === S.profile.id ? ` <span class="you-tag">current</span>` : ""}</strong><span>${p.role === "admin" ? "Admin" : "Member"}</span></div><div class="actions"><button class="btn btn-sm ${p.id === S.profile.id ? "" : "btn-primary"}" data-switch-to="${esc(p.id)}" ${p.id === S.profile.id ? "disabled" : ""}>Use</button></div></div>`).join("")}`, (m, close) => {
    m.addEventListener("click", (e) => {
      const b = e.target.closest("[data-switch-to]"); if (!b) return;
      close();
      demoSwitchTo(b.dataset.switchTo);
    });
  });
}
async function demoSwitchTo(id) {
  try {
    stopLive();
    S.backend.demoSwitchUser(id);
    S.profile = await S.backend.getMyProfile();
    S.prevSeen = S.profile.last_seen_at;
    S.view = startView(); S.viewAsId = null; S.openTaskId = null; S.bannerDismissed = false;
    S.teamFilter = { member: "", status: "" };
    resetChatLocal();
    await loadAll();
    computeChanges();
    renderShell();
    renderView(true);
    startLive();
    toast(`Now acting as ${firstName(displayName(S.profile))} (${isAdmin() ? "admin" : "member"})`);
  } catch (err) { toast(err.message || "Couldn't switch account", "err"); }
}
function onChromeClick(e) {
  if (!e.target.closest(".shell, .tabbar")) return; // auth/status screens bind their own handlers
  const nav = e.target.closest("[data-nav]");
  if (nav) return switchView(nav.dataset.nav);
  if (e.target.closest("[data-theme-toggle]")) return toggleTheme();
  if (e.target.closest("[data-open-prefs]")) return openPrefs();
  if (e.target.closest("[data-avatar]")) return toggleMenu();
  if (e.target.closest("[data-demo-switch]")) return openDemoSwitch();
}
function toggleMenu() {
  const wrap = $(".menu-wrap");
  const existing = $(".menu", wrap);
  if (existing) return closeMenu();
  const el = document.createElement("div");
  el.className = "menu"; el.setAttribute("role", "menu");
  el.innerHTML = `
    <div class="menu-head"><strong data-menu-name>${esc(displayName(S.profile))}</strong><span>${isAdmin() ? "Admin" : "Member"} · Team ${TEAM_NAME}</span></div>
    <button class="menu-item" data-menu="profile">${ICON.user(16)}<span>Profile</span></button>
    <button class="menu-item" data-menu="prefs">${ICON.sliders(16)}<span>Preferences</span></button>
    <button class="menu-item" data-menu="theme"><span data-theme-icon>${getTheme() === "dark" ? ICON.sun(16) : ICON.moon(16)}</span><span data-theme-label>${getTheme() === "dark" ? "Light mode" : "Dark mode"}</span></button>
    ${isDemo() ? `<button class="menu-item" data-menu="demoswitch">${ICON.eye(16)}<span>Switch demo account</span></button>` : ""}
    <button class="menu-item danger" data-menu="signout">${ICON.out(16)}<span>Sign out</span></button>`;
  wrap.appendChild(el);
  el.animate(reduced() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(-6px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 200, easing: EASE });
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-menu]"); if (!b) return;
    e.stopPropagation();
    if (b.dataset.menu === "theme") { toggleTheme(); return; }
    closeMenu();
    if (b.dataset.menu === "demoswitch") openDemoSwitch();
    if (b.dataset.menu === "profile") openNameModal(S.profile.id);
    if (b.dataset.menu === "prefs") openPrefs();
    if (b.dataset.menu === "signout") { stopLive(); await S.backend.signOut(); }
  });
  setTimeout(() => document.addEventListener("click", outsideMenu), 0);
}
function outsideMenu(e) { if (!e.target.closest(".menu-wrap")) closeMenu(); }
function closeMenu() {
  document.removeEventListener("click", outsideMenu);
  const m = $(".menu"); if (!m) return;
  const a = m.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-4px) scale(.98)" }], { duration: 130, fill: "forwards" });
  a.onfinish = () => m.remove();
}

/* ==========================================================
   Enter app: intro + live updates
   ========================================================== */
async function enterApp() {
  stopLive();
  resetChatLocal();
  S.prevSeen = S.profile.last_seen_at;
  S.view = startView();
  S.viewAsId = null;
  S.bannerDismissed = false;
  await loadAll();
  if (S.backend.isRecovery && S.backend.isRecovery()) return renderSetPassword();
  await S.graphite.load();
  seedGraphiteDemo();
  const deep = takeDeepLink();
  computeChanges();
  renderShell();
  renderView(false);

  const upcoming = myTasks()
    .filter((t) => t.status !== "done")
    .sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999") || prioRank(b) - prioRank(a))
    .slice(0, 6);
  const items = upcoming.length
    ? upcoming.map((t) => ({ title: t.title, meta: [{ dot: t.priority, text: relDue(t.due_date).text }, { text: t.category }] }))
    : [
        { chip: true, title: "All caught up", icon: `<span style="color:var(--ok)">${ICON.check(15, 2.6)}</span>` },
        { chip: true, title: "No tasks due", icon: `<span style="color:var(--accent)">${ICON.cal(15)}</span>` },
        { chip: true, title: "Nice work", icon: `<span style="color:var(--warn)">${ICON.sparkle(15)}</span>` },
      ];
  S.backend.touchLastSeen().catch((e) => console.warn("last_seen_at update failed", e));
  startLive();
  graphiteAfterLoad(true);
  if (deep) { revealDashboard(); showDeepLink(deep); return; }
  if (!prefs().intro) { revealDashboard(); return; }
  await playIntro({
    el: $("#intro"),
    firstName: firstName(displayName(S.profile)),
    items,
    onReveal: () => revealDashboard(),
  });
}
function revealDashboard() {
  const content = $("[data-content]");
  const sidebarEls = $$("[data-sidebar] > *");
  fadeUp([$("[data-topbar]")], 0, 0);
  fadeUp(sidebarEls, 40, 30);
  fadeUp($$("[data-stagger]", content), 120, 70);
  const tb = $("[data-tabbar]");
  if (tb && !reduced()) tb.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 520, delay: 200, easing: EASE, fill: "backwards" });
}

let refetchQueued = null;
function scheduleRefetch(delay = 300) {
  clearTimeout(refetchQueued);
  refetchQueued = setTimeout(refetch, delay);
}
async function refetch() {
  if (!S.profile) return;
  try {
    const p = await S.backend.getMyProfile();
    if (p && p.status !== "approved") { S.profile = p; return route(); }
    if (p) S.profile = { ...S.profile, ...p, last_seen_at: S.profile.last_seen_at };
    await loadAll();
    if (S.graphite && !S.graphite.loaded) await S.graphite.load();
    const fresh = detectLiveChanges();
    if (fresh && S.view === "home" && !S.viewAsId) { S.bannerDismissed = false; toast(fresh === 1 ? "An assignment just changed" : `${fresh} assignments just changed`); }
    refreshChrome();
    refreshRegions();
    syncNameLabels();
    if (S.view === "chat") renderChatLog();
    graphiteAfterLoad(false);
  } catch (err) { console.warn("[Torque] refetch failed", err); }
}
function startLive() {
  try { S.unsub = S.backend.subscribe((table) => (CHAT_TABLES.has(table) ? scheduleChatRefetch() : scheduleRefetch())); } catch (err) { console.warn("Realtime unavailable", err); }
  joinRealtimeExtras();
  S.timers.push(setInterval(() => { if (!document.hidden) refetch(); }, 30000));
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.timers.length && S.profile?.status === "approved") scheduleRefetch(50); });
const prioRank = (t) => ({ high: 2, normal: 1, low: 0 }[t.priority] ?? 1);

/* ==========================================================
   Views
   ========================================================== */
function switchView(v) {
  if (v === S.view) return;
  if (v === "team" && !adminView()) return;
  closeMenu();
  if (S.view === "chat") leaveChatView();
  const content = $("[data-content]");
  const go = () => { S.view = v; refreshChrome(); renderView(true); window.scrollTo({ top: 0 }); };
  if (reduced() || !content) return go();
  const a = content.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(6px)" }], { duration: 120, easing: "ease-in", fill: "forwards" });
  a.onfinish = () => { a.cancel(); go(); };
}
function renderView(animate) {
  const content = $("[data-content]");
  if (!content) return;
  if (S.calc) { S.calc.destroy(); S.calc = null; }
  if (S.view === "home") content.innerHTML = homeHtml();
  else if (S.view === "calc") content.innerHTML = calcHtml();
  else if (S.view === "team") content.innerHTML = teamHtml();
  else if (S.view === "assigned") content.innerHTML = assignedHtml();
  else if (S.view === "chat") content.innerHTML = chatHtml();
  else if (S.view === "vault") content.innerHTML = vaultHtml();
  content.classList.toggle("content-chat", S.view === "chat");
  bindView(content);
  if (S.view === "home") { S.ringPct = animate ? 0 : S.ringPct; animateRing(animate ? 350 : 0); }
  if (animate) {
    if (reduced()) content.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    else fadeUp($$("[data-stagger]", content), 0, 45);
  }
}
// Re-render only the list regions, so forms and open cards keep their state.
function refreshRegions() {
  const content = $("[data-content]");
  if (!content) return;
  $$("[data-region]", content).forEach((el) => {
    const fn = REGIONS[el.dataset.region];
    if (fn) el.innerHTML = fn();
  });
  if (S.view === "home") animateRing();
  // Keep the open task card open after a refresh.
  if (S.openTaskId) {
    const card = $(`.task[data-id="${CSS.escape(S.openTaskId)}"]`, content);
    if (card) { card.classList.add("open"); const d = $(".task-detail", card); d.style.height = "auto"; d.style.opacity = "1"; placeSeg(card, false); }
  }
}
function bindView(content) {
  if (S.view === "home") bindHome(content);
  if (S.view === "calc") S.calc = mountCalculator($("[data-calc]", content));
  if (S.view === "team") bindTeam(content);
  if (S.view === "chat") bindChat(content);
}

/* ---------------- Home ---------------- */
function groupTasks(list) {
  const g = { overdue: [], soon: [], later: [], done: [] };
  for (const t of list) {
    if (t.status === "done") { g.done.push(t); continue; }
    const n = daysUntil(t.due_date);
    if (n === null) g.later.push(t);
    else if (n < 0) g.overdue.push(t);
    else if (n <= 3) g.soon.push(t);
    else g.later.push(t);
  }
  const byDue = (a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999") || prioRank(b) - prioRank(a);
  g.overdue.sort(byDue); g.soon.sort(byDue); g.later.sort(byDue);
  g.done.sort((a, b) => String(b.completed_at || "").localeCompare(String(a.completed_at || "")));
  return g;
}
function checkIcon(status) {
  if (status === "done") return `<span class="task-check done">${ICON.check(12, 3)}</span>`;
  if (status === "in_progress") return `<span class="task-check ip"></span>`;
  return `<span class="task-check"></span>`;
}
function taskCardHtml(t) {
  const due = relDue(t.due_date, t.status === "done");
  const change = !S.viewAsId ? S.changes.get(t.id) : null;
  const open = S.openTaskId === t.id;
  const segIdx = { todo: 0, in_progress: 1, done: 2 }[t.status];
  const byOther = t.created_by && t.created_by !== S.profile.id ? creatorName(t) : "";
  return `
  <article class="task ${t.status === "done" ? "is-done" : ""} ${open ? "open" : ""}" data-id="${esc(t.id)}">
    <button class="task-row" data-toggle aria-expanded="${open}">
      <span data-check>${checkIcon(t.status)}</span>
      <span class="task-main">
        <span class="task-title"><span class="t">${esc(t.title)}</span>${change ? `<span class="badge badge-${change}">${change === "new" ? "New" : "Updated"}</span>` : ""}</span>
        <span class="task-meta">
          <span class="dot dot-${esc(t.priority)}" title="${PRIORITY_LABEL[t.priority] || ""} priority"></span>
          <span class="${due.cls}">${esc(due.text)}</span>
          <span class="chip">${esc(t.category || "Other")}</span>
          ${t.status === "in_progress" ? `<span class="chip status-chip status-in_progress">In progress</span>` : ""}
          ${byOther ? `<span class="by-line">by ${esc(firstName(byOther))}</span>` : ""}
          <span class="gmeta" data-gmeta="${esc(t.id)}">${graphiteMetaHtml(t)}</span>
        </span>
      </span>
      <span class="task-right"><span class="chev">${ICON.chev(18)}</span></span>
    </button>
    <div class="task-detail" style="${open ? "height:auto;opacity:1" : ""}">
      <div class="task-detail-inner">
        <p class="task-desc ${t.description ? "" : "none"}">${t.description ? esc(t.description) : "No description."}</p>
        <div class="task-foot">
          <div class="seg ${t.status === "done" ? "status-done-on" : t.status === "in_progress" ? "status-ip-on" : ""}" role="radiogroup" aria-label="Status" data-seg>
            <span class="seg-ind"></span>
            ${["todo", "in_progress", "done"].map((s, i) => `<button role="radio" aria-checked="${i === segIdx}" class="${i === segIdx ? "on" : ""}" data-status="${s}">${s === "done" ? ICON.check(13, 2.6) : ""}${STATUS_LABEL[s]}</button>`).join("")}
          </div>
          <span class="stamp">${t.priority === "high" ? "High priority · " : ""}${t.status_updated_at ? "Status updated " + timeAgo(t.status_updated_at) : "Assigned " + timeAgo(t.created_at)}</span>
        </div>
        <div class="gslot" data-gslot="${esc(t.id)}">${graphiteSlotHtml(t)}</div>
        ${byOther ? `<div class="assigned-by" data-assigned-by>${avatar(byOther, "avatar-xs", profileById(t.created_by)?.avatar_url, t.created_by)}<span>Assigned by <strong>${esc(byOther)}</strong></span></div>` : ""}
        ${canManageTask(t) ? `<div class="task-manage"><button class="btn btn-sm" data-edit="${esc(t.id)}">${ICON.edit(14)} Edit</button><button class="btn btn-sm btn-ghost btn-danger" data-del="${esc(t.id)}">${ICON.trash(14)} Delete</button></div>` : ""}
      </div>
    </div>
  </article>`;
}
function tasksRegion() {
  const list = myTasks();
  if (!list.length) return `<div class="empty">${ICON.check(28)}<div><strong style="color:var(--text)">No tasks yet</strong></div><div>When a teammate assigns you something, it'll show up here.</div></div>`;
  const g = groupTasks(list);
  const groups = [["overdue", "Overdue", g.overdue], ["soon", "Due soon", g.soon], ["later", "Later", g.later], ["done", "Done", g.done]];
  return groups.filter(([, , arr]) => arr.length).map(([k, label, arr]) => `
    <section class="group g-${k}">
      <div class="group-head"><span class="bar"></span>${label}<span class="n">${arr.length}</span></div>
      <div class="task-list">${arr.map(taskCardHtml).join("")}</div>
    </section>`).join("");
}
function statsRegion() {
  const list = myTasks();
  const g = groupTasks(list);
  const week = list.filter((t) => t.status !== "done" && daysUntil(t.due_date) !== null && daysUntil(t.due_date) >= 0 && daysUntil(t.due_date) <= 7).length;
  const stat = (k, v, icon, cls = "") => `<div class="card stat"><div class="k">${icon}${k}</div><div class="v ${cls}">${v}</div></div>`;
  return `
    ${stat("Open", list.filter((t) => t.status !== "done").length, ICON.list(14))}
    ${stat("Overdue", g.overdue.length, ICON.alert(14), g.overdue.length ? "danger" : "")}
    ${stat("Due this week", week, ICON.cal(14))}
    ${stat("Done", g.done.length, ICON.check(14, 2.2))}`;
}
function bannerRegion() {
  const n = S.viewAsId ? 0 : S.changes.size;
  if (!n || S.bannerDismissed) return "";
  return `<div class="banner">${ICON.bell(17)}<span>${n} assignment${n === 1 ? "" : "s"} changed since your last visit</span><button class="icon-btn" data-dismiss-banner aria-label="Dismiss">${ICON.x(16)}</button></div>`;
}
function eventsRegion() {
  const ups = S.events.filter((e) => daysUntil(e.event_date) >= 0).sort((a, b) => a.event_date.localeCompare(b.event_date)).slice(0, 5);
  if (!ups.length) return `<div class="empty">${ICON.cal(26)}No upcoming events</div>`;
  return ups.map((e) => {
    const d = parseDate(e.event_date), n = daysUntil(e.event_date);
    const cd = n === 0 ? `<div class="countdown today"><span class="n">Today</span></div>` : `<div class="countdown"><span class="n">${n}</span><span class="u">day${n === 1 ? "" : "s"}</span></div>`;
    return `<div class="event"><div class="event-date"><span class="m">${d.toLocaleDateString("en-US", { month: "short" })}</span><span class="d">${d.getDate()}</span></div><div class="event-info"><strong>${esc(e.title)}</strong><span>${esc(d.toLocaleDateString("en-US", { weekday: "short" }))}${e.location ? " · " + esc(e.location) : ""}${e.notes ? " · " + esc(e.notes) : ""}</span></div>${cd}</div>`;
  }).join("");
}
function annRegion() {
  if (!S.announcements.length) return `<div class="empty">${ICON.mega(26)}No announcements yet</div>`;
  return S.announcements.slice(0, 6).map((a) => `<div class="ann"><div class="ann-head">${avatar(cleanName(a.author_name) || "Admin", "avatar-sm", profileByName(cleanName(a.author_name))?.avatar_url, profileByName(cleanName(a.author_name))?.id)}<strong>${esc(cleanName(a.author_name) || "Admin")}</strong><span>${timeAgo(a.created_at)}</span></div><p>${esc(a.text)}</p></div>`).join("");
}
/* ---------------- Upcoming quick panel ---------------- */
// Mon–Sun week in the browser's local time. Returns [startStr, endStr] as YYYY-MM-DD.
function weekRange() {
  const t = parseDate(localDateStr());
  const back = (t.getDay() + 6) % 7; // days since Monday
  const mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - back, 12);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6, 12);
  return [localDateStr(mon), localDateStr(sun)];
}
const UP_LIMIT = 6;
const UP_BUCKETS = [["overdue", "Overdue"], ["today", "Today"], ["tomorrow", "Tomorrow"], ["week", "This week"], ["later", "Later"]];
function upBucket(t, weekEnd) {
  const n = daysUntil(t.due_date);
  if (n < 0) return "overdue";
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  return t.due_date <= weekEnd ? "week" : "later";
}
function weekProgress() {
  const [ws, we] = weekRange();
  const wk = myTasks().filter((t) => t.due_date && t.due_date >= ws && t.due_date <= we);
  return { done: wk.filter((t) => t.status === "done").length, total: wk.length };
}
function ringHtml() {
  const { done, total } = weekProgress();
  const pct = total ? Math.round((done / total) * 100) : 0;
  const all = total > 0 && done === total;
  const label = total ? `${done} of ${total} done this week` : "Nothing due this week";
  const sub = !total ? "Tasks due Mon–Sun show up here" : all ? "All wrapped up. Nice work." : `${total - done} still to go`;
  return `<div class="up-ring ${all ? "all" : ""} ${total ? "" : "none"}" role="img" aria-label="${esc(label)}">
    <svg viewBox="0 0 80 80" width="76" height="76" aria-hidden="true">
      <circle class="ring-track" cx="40" cy="40" r="33" pathLength="100"/>
      <circle class="ring-fill" cx="40" cy="40" r="33" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100 - pct}" data-pct="${pct}" transform="rotate(-90 40 40)"/>
    </svg>
    <span class="ring-num">${total ? pct + "<small>%</small>" : "—"}</span>
  </div>
  <div class="up-ring-text"><strong data-ring-label>${esc(label)}</strong><span>${esc(sub)}</span></div>`;
}
function upcomingRegion() {
  const [, we] = weekRange();
  const open = myTasks().filter((t) => t.status !== "done" && t.due_date);
  const head = `<div class="up-head">${ringHtml()}</div>`;
  if (!open.length) return head + `<div class="empty up-empty">${ICON.check(26)}<div><strong style="color:var(--text)">You're all caught up</strong></div><div>No open tasks with a due date. Enjoy the breather.</div></div>`;
  const order = Object.fromEntries(UP_BUCKETS.map(([k], i) => [k, i]));
  const rows = open.map((t) => ({ t, b: upBucket(t, we) }))
    .sort((x, y) => order[x.b] - order[y.b] || prioRank(y.t) - prioRank(x.t) || x.t.due_date.localeCompare(y.t.due_date) || x.t.title.localeCompare(y.t.title));
  const shown = S.upAll ? rows : rows.slice(0, UP_LIMIT);
  const groups = UP_BUCKETS.map(([k, label]) => [k, label, shown.filter((r) => r.b === k)]).filter(([, , a]) => a.length);
  const totalIn = (k) => rows.filter((r) => r.b === k).length;
  const body = groups.map(([k, label, arr]) => `
    <div class="up-group up-${k}">
      <div class="group-head"><span class="bar"></span>${label}<span class="n">${totalIn(k)}</span></div>
      ${arr.map(({ t }) => {
        const due = relDue(t.due_date);
        return `<button class="up-row" data-up-open="${esc(t.id)}">
          <span class="up-title">${esc(t.title)}</span>
          <span class="chip prio-chip prio-${esc(t.priority || "normal")}"><span class="dot dot-${esc(t.priority || "normal")}"></span>${PRIORITY_LABEL[t.priority] || "Normal"}</span>
          <span class="up-due ${due.cls}">${esc(due.text.replace(/^Due /, ""))}</span>
        </button>`;
      }).join("")}
    </div>`).join("");
  const more = rows.length > UP_LIMIT
    ? `<button class="up-more" data-up-all>${S.upAll ? "Show less" : `Show all ${rows.length}`}${ICON.chev(14)}</button>` : "";
  return head + `<div class="up-list">${body}</div>` + more;
}
// Animate the ring from its last drawn value to the current one.
function animateRing(delay = 0) {
  const c = $("[data-region=upcoming] .ring-fill");
  if (!c) return;
  const pct = +c.dataset.pct;
  const from = S.ringPct == null ? 0 : S.ringPct;
  S.ringPct = pct;
  if (reduced() || from === pct) return;
  c.animate([{ strokeDashoffset: 100 - from }, { strokeDashoffset: 100 - pct }], { duration: 900, delay, easing: EASE, fill: "backwards" });
}
function openFromUpcoming(id) {
  const card = $(`[data-region=tasks] .task[data-id="${CSS.escape(id)}"]`);
  if (!card) return;
  card.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" });
  if (!card.classList.contains("open")) toggleTask(card);
  if (!reduced()) card.animate([{ boxShadow: "0 0 0 3px var(--accent-ring)" }, { boxShadow: "0 0 0 0 transparent" }], { duration: 1200, delay: 250, easing: "ease-out" });
}

function homeHtml() {
  const p = me();
  return `
    <div class="mobile-greet" data-stagger><h1>${greeting()}, ${esc(firstName(displayName(p)))}</h1><p>${todayLong()}</p></div>
    <div data-region="nameprompt" data-stagger>${namePromptRegion()}</div>
    <div data-region="banner" data-stagger>${bannerRegion()}</div>
    <div class="stats" data-region="stats" data-stagger>${statsRegion()}</div>
    <div class="dash-grid">
      <div class="dash-main">
      <section class="card" data-stagger>
        <div class="card-head"><h2>My tasks</h2><span class="sub">${S.viewAsId ? esc(displayName(p)) : "Assigned to you"}</span>${S.viewAsId ? "" : `<div class="right"><button class="btn btn-sm btn-primary" data-new-task>${ICON.plus(14)} New task</button></div>`}</div>
        <div class="card-body" data-region="tasks">${tasksRegion()}</div>
      </section>
      <section class="card up-card" data-stagger data-upcoming>
        <div class="card-head">${ICON.cal(16)}<h2>Upcoming</h2><span class="sub">By due date, then priority</span></div>
        <div class="card-body" data-region="upcoming">${upcomingRegion()}</div>
      </section>
      </div>
      <div class="dash-side">
        <section class="card" data-stagger><div class="card-head">${ICON.cal(16)}<h2>Upcoming events</h2></div><div class="card-body" data-region="events">${eventsRegion()}</div></section>
        <section class="card" data-stagger><div class="card-head">${ICON.mega(16)}<h2>Announcements</h2></div><div class="card-body" data-region="ann">${annRegion()}</div></section>
      </div>
    </div>`;
}
const namePromptKey = () => "torque-name-prompt-done:" + (S.profile?.id || "");
function namePromptDone() { try { return localStorage.getItem(namePromptKey()) === "1"; } catch (_) { return false; } }
function markNamePromptDone() { try { localStorage.setItem(namePromptKey(), "1"); } catch (_) {} }
function namePromptRegion() {
  if (S.viewAsId || !nameLooksAuto(S.profile) || namePromptDone()) return "";
  return `<div class="name-prompt">
    <span class="np-icon">${ICON.user(17)}</span>
    <div class="np-text"><strong>Add your name</strong><span>Your teammates see “${esc(displayName(S.profile))}” right now. Set the name you'd like them to see.</span></div>
    <div class="np-actions"><button class="btn btn-sm btn-primary" data-np-set>Set name</button><button class="icon-btn" data-np-dismiss aria-label="Dismiss">${ICON.x(16)}</button></div>
  </div>`;
}
function dismissNamePrompt() {
  markNamePromptDone();
  const el = $(".name-prompt");
  if (!el) return;
  if (reduced()) { el.remove(); return; }
  const h = el.offsetHeight;
  const a = el.animate([{ opacity: 1, transform: "none", height: h + "px" }, { opacity: 0, transform: "translateY(-6px)", height: h + "px" }], { duration: 200, easing: "ease-in", fill: "forwards" });
  a.onfinish = () => el.remove();
}
const REGIONS = { nameprompt: namePromptRegion, tasks: tasksRegion, upcoming: upcomingRegion, stats: statsRegion, banner: bannerRegion, events: eventsRegion, ann: annRegion };

function placeSeg(card, animate = true) {
  const seg = $("[data-seg]", card);
  if (seg) moveIndicator(seg, ".seg-ind", animate);
}
function bindHome(content) {
  $$(".task.open", content).forEach((c) => placeSeg(c, false));
}
function toggleTask(card) {
  const detail = $(".task-detail", card);
  const opening = !card.classList.contains("open");
  // Close any other open card first.
  if (opening) $$(".task.open").forEach((c) => c !== card && collapse(c));
  if (opening) {
    S.openTaskId = card.dataset.id;
    card.classList.add("open");
    $("[data-toggle]", card).setAttribute("aria-expanded", "true");
    detail.style.height = "auto";
    const h = detail.scrollHeight;
    placeSeg(card, false);
    if (reduced()) { detail.style.opacity = "1"; return; }
    const a = detail.animate([{ height: "0px", opacity: 0 }, { height: h + "px", opacity: 1 }], { duration: 340, easing: EASE });
    detail.style.opacity = "1";
    $(".task-detail-inner", card).animate([{ transform: "translateY(-6px)" }, { transform: "none" }], { duration: 340, easing: EASE });
    a.onfinish = () => { detail.style.height = "auto"; };
  } else {
    S.openTaskId = null;
    collapse(card);
  }
}
function collapse(card) {
  const detail = $(".task-detail", card);
  card.classList.remove("open");
  $("[data-toggle]", card).setAttribute("aria-expanded", "false");
  const h = detail.scrollHeight;
  if (reduced()) { detail.style.height = "0px"; detail.style.opacity = "0"; return; }
  detail.style.height = "0px"; detail.style.opacity = "0";
  detail.animate([{ height: h + "px", opacity: 1 }, { height: "0px", opacity: 0 }], { duration: 260, easing: EASE });
}
function checkBurst(x, y) {
  if (reduced()) return;
  const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  el.setAttribute("viewBox", "0 0 56 56");
  el.setAttribute("class", "check-burst");
  el.style.left = x + "px"; el.style.top = y + "px";
  el.innerHTML = `<circle cx="28" cy="28" r="22"/><path d="M18 29l7 7 13-15" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>` +
    Array.from({ length: 8 }, (_, i) => `<line x1="28" y1="28" x2="28" y2="28" data-ray="${i}" stroke="var(--ok)" stroke-width="2.5" stroke-linecap="round"/>`).join("");
  document.body.appendChild(el);
  const c = el.querySelector("circle"), p = el.querySelector("path");
  c.style.transformOrigin = "28px 28px";
  c.animate([{ transform: "scale(0)" }, { transform: "scale(1.12)", offset: 0.6 }, { transform: "scale(1)" }], { duration: 380, easing: EASE, fill: "forwards" });
  p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 300, delay: 160, easing: "ease-out", fill: "forwards" });
  el.querySelectorAll("[data-ray]").forEach((ln, i) => {
    const a = (i / 8) * Math.PI * 2;
    ln.style.transformOrigin = "28px 28px";
    ln.setAttribute("x1", 28 + Math.cos(a) * 24); ln.setAttribute("y1", 28 + Math.sin(a) * 24);
    ln.setAttribute("x2", 28 + Math.cos(a) * 30); ln.setAttribute("y2", 28 + Math.sin(a) * 30);
    ln.animate([{ opacity: 0, transform: "scale(.7)" }, { opacity: 1, transform: "scale(1)", offset: 0.4 }, { opacity: 0, transform: "scale(1.35)" }], { duration: 520, delay: 120, easing: "ease-out", fill: "forwards" });
  });
  const out = el.animate([{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: "translateY(-14px)" }], { duration: 320, delay: 760, easing: "ease-in", fill: "forwards" });
  out.onfinish = () => el.remove();
}
async function setStatus(card, status, btn) {
  const id = card.dataset.id;
  const t = S.tasks.find((x) => x.id === id);
  if (!t || t.status === status) return;
  const prev = { status: t.status, status_updated_at: t.status_updated_at, completed_at: t.completed_at };
  // Optimistic update, in place so the card stays open.
  t.status = status; t.status_updated_at = new Date().toISOString(); t.completed_at = status === "done" ? t.status_updated_at : null;
  const seg = $("[data-seg]", card);
  $$("button", seg).forEach((b) => { const on = b.dataset.status === status; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
  seg.classList.toggle("status-done-on", status === "done");
  seg.classList.toggle("status-ip-on", status === "in_progress");
  moveIndicator(seg, ".seg-ind", true);
  $("[data-check]", card).innerHTML = checkIcon(status);
  card.classList.toggle("is-done", status === "done");
  if (status === "done") {
    const r = btn.getBoundingClientRect();
    checkBurst(r.left + r.width / 2, r.top + r.height / 2);
    const ck = $(".task-check", card);
    if (ck && !reduced()) ck.animate([{ transform: "scale(.6)" }, { transform: "scale(1.2)" }, { transform: "scale(1)" }], { duration: 420, easing: EASE });
  }
  try {
    const row = await S.backend.updateTaskStatus(id, status);
    if (row && row.completed_at !== undefined) t.completed_at = row.completed_at;
    if (status === "done") toast("Nice — marked done");
    if (status === "done" && prev.status !== "done") autoSendToGraphite(t);
  } catch (err) {
    Object.assign(t, prev);
    toast(err.message || "Couldn't update status", "err");
  }
  // Let the animation land, then regroup.
  setTimeout(() => {
    if (S.view !== "home") return;
    $("[data-region=stats]") && ($("[data-region=stats]").innerHTML = statsRegion());
    const up = $("[data-region=upcoming]");
    if (up) { up.innerHTML = upcomingRegion(); animateRing(); }
    const reg = $("[data-region=tasks]");
    if (!reg) return;
    const before = new Map($$(".task", reg).map((el) => [el.dataset.id, el.getBoundingClientRect().top]));
    reg.innerHTML = tasksRegion();
    refreshChromeCounts();
    const open = S.openTaskId && $(`.task[data-id="${CSS.escape(S.openTaskId)}"]`, reg);
    if (open) placeSeg(open, false);
    // FLIP: glide cards from their old position to the new one.
    if (!reduced()) $$(".task", reg).forEach((el) => {
      const old = before.get(el.dataset.id); if (old === undefined) return;
      const dy = old - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 480, easing: EASE });
    });
  }, status === "done" ? 1150 : 250);
}
function refreshChromeCounts() {
  const sb = $("[data-sidebar]"), tab = $("[data-tabbar]");
  if (sb) sb.innerHTML = sidebarHtml();
  if (tab) tab.innerHTML = tabbarHtml();
}
function onHomeClick(e) {
  const segBtn = e.target.closest("[data-seg] button[data-status]");
  if (segBtn) { setStatus(segBtn.closest(".task"), segBtn.dataset.status, segBtn); return true; }
  const tog = e.target.closest("[data-toggle]");
  if (tog) { toggleTask(tog.closest(".task")); return true; }
  const upRow = e.target.closest("[data-up-open]");
  if (upRow) { openFromUpcoming(upRow.dataset.upOpen); return true; }
  if (e.target.closest("[data-up-all]")) {
    S.upAll = !S.upAll;
    const up = $("[data-region=upcoming]");
    if (up) { up.innerHTML = upcomingRegion(); S.ringPct = +($(".ring-fill", up)?.dataset.pct || 0); }
    return true;
  }
  if (e.target.closest("[data-np-set]")) { openNameModal(S.profile.id); return true; }
  if (e.target.closest("[data-new-task]")) { openNewTask(); return true; }
  if (e.target.closest("[data-np-dismiss]")) { dismissNamePrompt(); return true; }
  if (e.target.closest("[data-dismiss-banner]")) {
    S.bannerDismissed = true;
    const b = $(".banner");
    if (b && !reduced()) { const a = b.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px)" }], { duration: 200, fill: "forwards" }); a.onfinish = () => (b.parentElement.innerHTML = ""); }
    else if (b) b.remove();
    return true;
  }
  return false;
}

/* ---------------- Calculator view ---------------- */
function calcHtml() {
  return `
    <div class="calc-wrap">
      <section class="card calc" data-stagger><div data-calc></div></section>
      <div class="stack">
        <section class="card" data-stagger>
          <div class="card-head">${ICON.sparkle(16)}<h2>VEX quick reference</h2></div>
          <div class="card-body">
            <ul class="ref-list">
              <li><span>Red cartridge</span><b>100 RPM · 36:1</b></li>
              <li><span>Green cartridge</span><b>200 RPM · 18:1</b></li>
              <li><span>Blue cartridge</span><b>600 RPM · 6:1</b></li>
              <li><span>2.75 in wheel</span><b>8.64 in / rev</b></li>
              <li><span>3.25 in wheel</span><b>10.21 in / rev</b></li>
              <li><span>4 in wheel</span><b>12.57 in / rev</b></li>
              <li><span>Field tile</span><b>24 in (~23.4 actual)</b></li>
            </ul>
          </div>
        </section>
        <section class="card" data-stagger>
          <div class="card-head">${ICON.calc(16)}<h2>Keyboard shortcuts</h2></div>
          <div class="card-body"><ul class="ref-list">
            <li><span>Evaluate</span><b>Enter or =</b></li>
            <li><span>Backspace</span><b>⌫</b></li>
            <li><span>Clear</span><b>Esc</b></li>
            <li><span>Multiply / divide</span><b>* /</b></li>
          </ul></div>
        </section>
      </div>
    </div>`;
}

/* ---------------- Team (admin) ---------------- */
const approvedPeople = () => S.profiles.filter((p) => p.status === "approved").sort((a, b) => (a.role === "admin") - (b.role === "admin") || displayName(a).localeCompare(displayName(b)));
function taskFormHtml(t = {}, withStatus = false) {
  const opt = (v, label, sel) => `<option value="${esc(v)}" ${sel ? "selected" : ""}>${esc(label)}</option>`;
  return `
    <div class="form-grid">
      <label class="field span-2"><span>Title</span><input class="input" name="title" required maxlength="140" placeholder="e.g. Tune lift PID" value="${esc(t.title || "")}"></label>
      <label class="field span-2"><span>Description</span><textarea class="textarea" name="description" placeholder="Details, steps, links…">${esc(t.description || "")}</textarea></label>
      <label class="field"><span>Assign to</span><select class="select" name="assignee_id" required>
        <option value="" disabled ${t.assignee_id ? "" : "selected"}>Choose a member</option>
        ${approvedPeople().map((p) => opt(p.id, pickerLabel(p), p.id === t.assignee_id)).join("")}
      </select></label>
      <label class="field"><span>Due date</span><input class="input" type="date" name="due_date" value="${esc(t.due_date || "")}"></label>
      <label class="field"><span>Priority</span><select class="select" name="priority">${["low", "normal", "high"].map((p) => opt(p, PRIORITY_LABEL[p], (t.priority || "normal") === p)).join("")}</select></label>
      <label class="field"><span>Category</span><select class="select" name="category">${CATEGORIES.map((c) => opt(c, c, (t.category || "Build") === c)).join("")}</select></label>
      ${withStatus ? `<label class="field span-2"><span>Status</span><select class="select" name="status">${["todo", "in_progress", "done"].map((s) => opt(s, STATUS_LABEL[s], t.status === s)).join("")}</select></label>` : ""}
    </div>`;
}
function readTaskForm(f, withStatus = false) {
  const v = {
    title: f.title.value.trim(),
    description: f.description.value.trim(),
    assignee_id: f.assignee_id.value,
    due_date: f.due_date.value || null,
    priority: f.priority.value,
    category: f.category.value,
  };
  if (withStatus) v.status = f.status.value;
  if (!v.title) throw new Error("Give the task a title.");
  if (!v.assignee_id) throw new Error("Choose who it's assigned to.");
  return v;
}
function requestsRegion() {
  const pend = S.profiles.filter((p) => p.status === "pending");
  if (!pend.length) return `<div class="empty">${ICON.check(26)}No pending requests</div>`;
  return pend.map((p) => `
    <div class="person" data-pid="${esc(p.id)}">${avatarOf(p)}
      <div class="person-info"><strong data-pname="${esc(p.id)}">${esc(displayName(p))}</strong><span>Requested ${timeAgo(p.created_at)}</span></div>
      <div class="actions"><button class="btn btn-sm btn-ghost btn-danger" data-deny="${esc(p.id)}">Deny</button><button class="btn btn-sm btn-primary" data-approve="${esc(p.id)}">Approve</button></div>
    </div>`).join("");
}
function membersRegion() {
  const people = S.profiles.filter((p) => p.status !== "pending").sort((a, b) => (b.role === "admin") - (a.role === "admin") || (a.status === "denied") - (b.status === "denied") || displayName(a).localeCompare(displayName(b)));
  if (!people.length) return `<div class="empty">No members yet</div>`;
  return people.map((p) => {
    const open = S.tasks.filter((t) => t.assignee_id === p.id && t.status !== "done").length;
    const right = p.role === "admin" ? `<span class="chip" style="color:var(--accent);background:var(--accent-soft);border-color:transparent">Admin</span>`
      : p.status === "denied" ? `<span class="chip status-chip status-denied">Revoked</span><button class="btn btn-sm" data-approve="${esc(p.id)}">Restore</button>`
      : `<button class="btn btn-sm btn-ghost btn-danger" data-revoke="${esc(p.id)}">Revoke</button>`;
    const you = p.id === S.profile.id ? ` <span class="you-tag">you</span>` : "";
    const rename = `<button class="icon-btn rename-btn" data-rename="${esc(p.id)}" aria-label="Rename ${esc(displayName(p))}" title="Edit name">${ICON.edit(15)}</button>`;
    const rmPhoto = p.avatar_url && p.id !== S.profile.id ? `<button class="icon-btn rename-btn" data-rmphoto="${esc(p.id)}" aria-label="Remove ${esc(displayName(p))}'s photo" title="Remove photo">${ICON.imageOff(15)}</button>` : "";
    return `<div class="person" data-pid="${esc(p.id)}">${avatarOf(p)}<div class="person-info"><strong><span data-pname="${esc(p.id)}">${esc(displayName(p))}</span>${you}</strong><span>${p.role === "admin" ? "Admin" : "Member"} · ${open} open task${open === 1 ? "" : "s"}${p.last_seen_at ? " · seen " + timeAgo(p.last_seen_at) : ""}</span></div><div class="actions" style="align-items:center">${rmPhoto}${rename}${right}</div></div>`;
  }).join("");
}
function allTasksRegion() {
  const { member, status } = S.teamFilter;
  const rows = S.tasks
    .filter((t) => (!member || t.assignee_id === member) && (!status || t.status === status))
    .sort((a, b) => (a.status === "done") - (b.status === "done") || (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  if (!rows.length) return `<div class="empty">${ICON.list(26)}No tasks match these filters</div>`;
  return `<div class="table-wrap"><table class="tbl"><thead><tr><th>Task</th><th>Assignee</th><th class="hide-m">Due</th><th>Status</th><th class="hide-m">Priority</th><th></th></tr></thead><tbody>
    ${rows.map((t) => {
      const due = relDue(t.due_date, t.status === "done");
      const nm = profileName(t.assignee_id);
      return `<tr data-tid="${esc(t.id)}">
        <td class="title-cell"><span>${esc(t.title)}</span><span style="font-size:calc(11.5px * var(--text-scale, 1));color:var(--text-3);font-weight:400">${esc(t.category || "Other")}${t.created_by && t.created_by !== S.profile.id ? " · by " + esc(firstName(creatorName(t))) : ""}</span></td>
        <td><span style="display:inline-flex;align-items:center;gap:8px;white-space:nowrap">${avatar(nm, "avatar-sm", profileById(t.assignee_id)?.avatar_url, t.assignee_id)}${esc(firstName(nm))}</span></td>
        <td class="hide-m"><span class="${t.status === "done" ? "" : due.cls}" style="white-space:nowrap">${esc(t.due_date ? due.text.replace(/^Due /, "") : "—")}</span></td>
        <td><span class="status-cell"><span class="chip status-chip status-${t.status}">${STATUS_LABEL[t.status]}</span><span data-gchip="${esc(t.id)}">${graphiteTableChip(t)}</span></span></td>
        <td class="hide-m"><span style="display:inline-flex;align-items:center;gap:6px"><span class="dot dot-${t.priority}"></span>${PRIORITY_LABEL[t.priority]}</span></td>
        <td><div class="row-actions"><button class="icon-btn" data-edit="${esc(t.id)}" aria-label="Edit">${ICON.edit(15)}</button><button class="icon-btn" data-del="${esc(t.id)}" aria-label="Delete" style="color:var(--danger)">${ICON.trash(15)}</button></div></td>
      </tr>`;
    }).join("")}</tbody></table></div>`;
}
function annAdminRegion() {
  if (!S.announcements.length) return `<div class="empty" style="padding:12px">No announcements yet</div>`;
  return S.announcements.slice(0, 5).map((a) => `<div class="ann"><div class="ann-head"><strong>${esc(cleanName(a.author_name) || "Admin")}</strong><span>${timeAgo(a.created_at)}</span><button class="icon-btn" data-del-ann="${esc(a.id)}" aria-label="Delete announcement">${ICON.trash(14)}</button></div><p>${esc(a.text)}</p></div>`).join("");
}
function eventsAdminRegion() {
  const list = S.events.slice().sort((a, b) => a.event_date.localeCompare(b.event_date));
  if (!list.length) return `<div class="empty" style="padding:12px">No events yet</div>`;
  return list.map((e) => { const d = parseDate(e.event_date); const n = daysUntil(e.event_date); return `<div class="event"><div class="event-date"><span class="m">${d.toLocaleDateString("en-US", { month: "short" })}</span><span class="d">${d.getDate()}</span></div><div class="event-info"><strong>${esc(e.title)}</strong><span>${n < 0 ? "Past" : n === 0 ? "Today" : `In ${n} day${n === 1 ? "" : "s"}`}${e.location ? " · " + esc(e.location) : ""}</span></div><button class="icon-btn" data-del-ev="${esc(e.id)}" aria-label="Delete event">${ICON.trash(14)}</button></div>`; }).join("");
}
Object.assign(REGIONS, { pendchip: () => pendChip(), requests: requestsRegion, members: membersRegion, alltasks: allTasksRegion, annadmin: annAdminRegion, evadmin: eventsAdminRegion });

function pendChip() {
  const pend = S.profiles.filter((p) => p.status === "pending").length;
  return pend ? `<span class="chip status-chip status-pending">${pend} pending</span>` : "";
}
function teamHtml() {
  return `
    <div class="team-grid">
      <section class="card" data-stagger><div class="card-head">${ICON.bell(16)}<h2>Join requests</h2><span data-region="pendchip">${pendChip()}</span></div><div class="card-body" data-region="requests">${requestsRegion()}</div></section>
      <section class="card" data-stagger><div class="card-head">${ICON.team(16)}<h2>Members</h2></div><div class="card-body" data-region="members">${membersRegion()}</div></section>
      <section class="card" data-stagger>
        <div class="card-head">${ICON.plus(16)}<h2>Assign a task</h2></div>
        <div class="card-body"><form class="inline-form" data-assign-form novalidate>${taskFormHtml()}<div class="form-error" data-err></div><div class="form-actions"><button class="btn btn-primary" type="submit">${ICON.plus(16)} Assign task</button></div></form></div>
      </section>
      <div class="stack">
        <section class="card" data-stagger>
          <div class="card-head">${ICON.mega(16)}<h2>Post announcement</h2></div>
          <div class="card-body">
            <form class="inline-form" data-ann-form><textarea class="textarea" name="text" placeholder="Share an update with the team…" required maxlength="1000"></textarea><div class="form-actions"><button class="btn btn-primary" type="submit">Post</button></div></form>
            <div data-region="annadmin" style="margin-top:6px">${annAdminRegion()}</div>
          </div>
        </section>
        <section class="card" data-stagger>
          <div class="card-head">${ICON.cal(16)}<h2>Add event</h2></div>
          <div class="card-body">
            <form class="inline-form" data-ev-form novalidate>
              <div class="form-grid">
                <label class="field span-2"><span>Title</span><input class="input" name="title" required placeholder="e.g. Regional qualifier"></label>
                <label class="field"><span>Date</span><input class="input" type="date" name="event_date" required></label>
                <label class="field"><span>Location</span><input class="input" name="location" placeholder="Optional"></label>
                <label class="field span-2"><span>Notes</span><input class="input" name="notes" placeholder="Optional"></label>
              </div>
              <div class="form-error" data-err></div>
              <div class="form-actions"><button class="btn btn-primary" type="submit">Add event</button></div>
            </form>
            <div data-region="evadmin" style="margin-top:6px">${eventsAdminRegion()}</div>
          </div>
        </section>
      </div>
      ${integrationsCardHtml()}
      <section class="card span-2" data-stagger>
        <div class="card-head">${ICON.list(16)}<h2>All tasks</h2>
          <div class="right filters">
            <select class="select" data-filter="member"><option value="">All members</option>${approvedPeople().map((p) => `<option value="${esc(p.id)}" ${S.teamFilter.member === p.id ? "selected" : ""}>${esc(displayName(p))}</option>`).join("")}</select>
            <select class="select" data-filter="status"><option value="">Any status</option>${["todo", "in_progress", "done"].map((s) => `<option value="${s}" ${S.teamFilter.status === s ? "selected" : ""}>${STATUS_LABEL[s]}</option>`).join("")}</select>
          </div>
        </div>
        <div class="card-body" data-region="alltasks">${allTasksRegion()}</div>
      </section>
    </div>`;
}
function bindTeam() { /* events are delegated in onContentClick / onContentSubmit */ }

/* ==========================================================
   Delegated content handlers
   ========================================================== */
function afterDataChange() { refreshChromeCounts(); refreshRegions(); }
function rowFlash(sel) {
  const el = $(sel); if (!el || reduced()) return;
  el.animate([{ background: "var(--accent-soft)" }, { background: "transparent" }], { duration: 1200, easing: "ease-out" });
}
async function onContentClick(e) {
  if (S.view === "home" && onHomeClick(e)) return;
  if ((S.view === "chat" || S.view === "vault") && onChatVaultClick(e)) return;
  const t = e.target;
  if (onGraphiteClick(e)) return;
  // Task actions work in every view; permissions are checked inside (admin or the task's creator).
  if (t.closest("[data-new-task]")) return openNewTask();
  const edit = t.closest("[data-edit]");
  if (edit) return openEditTask(edit.dataset.edit);
  const del = t.closest("[data-del]");
  if (del) return deleteTaskFlow(del);
  if (S.view !== "team") return;
  const b = S.backend;
  const rn = t.closest("[data-rename]");
  if (rn) return openNameModal(rn.dataset.rename);
  const rmp = t.closest("[data-rmphoto]");
  if (rmp) {
    const p = S.profiles.find((x) => x.id === rmp.dataset.rmphoto);
    if (!p) return;
    if (!(await confirmDialog(`Remove ${firstName(displayName(p))}'s photo?`, "Their initials will show instead. They can upload a new photo any time.", "Remove photo", true))) return;
    await removePhoto(p.id);
    return;
  }
  const approve = t.closest("[data-approve]");
  if (approve) {
    const p = S.profiles.find((x) => x.id === approve.dataset.approve);
    setBusy(approve, true);
    try {
      await b.setProfileStatus(p.id, "approved");
      p.status = "approved";
      toast(`Approved ${firstName(displayName(p))}`);
      animateOut(approve.closest(".person"), afterDataChange);
    } catch (err) { setBusy(approve, false); toast(err.message, "err"); }
    return;
  }
  const deny = t.closest("[data-deny]");
  if (deny) {
    const p = S.profiles.find((x) => x.id === deny.dataset.deny);
    if (!(await confirmDialog("Deny request?", `${displayName(p)} won't be able to see team tasks. You can restore access later from Members.`, "Deny", true))) return;
    try { await b.setProfileStatus(p.id, "denied"); p.status = "denied"; toast(`Denied ${firstName(displayName(p))}`); animateOut(deny.closest(".person"), afterDataChange); }
    catch (err) { toast(err.message, "err"); }
    return;
  }
  const revoke = t.closest("[data-revoke]");
  if (revoke) {
    const p = S.profiles.find((x) => x.id === revoke.dataset.revoke);
    if (!(await confirmDialog(`Revoke ${firstName(displayName(p))}'s access?`, "They'll be signed out of the team view and won't see tasks until you restore them. Their tasks stay in the list.", "Revoke", true))) return;
    try { await b.setProfileStatus(p.id, "denied"); p.status = "denied"; toast(`Revoked ${firstName(displayName(p))}`); afterDataChange(); }
    catch (err) { toast(err.message, "err"); }
    return;
  }
  const delAnn = t.closest("[data-del-ann]");
  if (delAnn) {
    if (!(await confirmDialog("Delete announcement?", "It will disappear from everyone's dashboard.", "Delete", true))) return;
    try { await b.deleteAnnouncement(delAnn.dataset.delAnn); S.announcements = S.announcements.filter((x) => x.id !== delAnn.dataset.delAnn); toast("Announcement deleted"); afterDataChange(); }
    catch (err) { toast(err.message, "err"); }
    return;
  }
  const delEv = t.closest("[data-del-ev]");
  if (delEv) {
    if (!(await confirmDialog("Delete event?", "It will be removed from everyone's dashboard.", "Delete", true))) return;
    try { await b.deleteEvent(delEv.dataset.delEv); S.events = S.events.filter((x) => x.id !== delEv.dataset.delEv); toast("Event deleted"); afterDataChange(); }
    catch (err) { toast(err.message, "err"); }
  }
}
async function deleteTaskFlow(del) {
  const task = S.tasks.find((x) => x.id === del.dataset.del);
  if (!task) return;
  if (!canManageTask(task)) return toast("Only the person who assigned this task can delete it.", "err");
  if (!(await confirmDialog("Delete task?", `“${task.title}” will be removed for everyone. This can't be undone.`, "Delete", true))) return;
  try {
    await S.backend.deleteTask(task.id);
    S.tasks = S.tasks.filter((x) => x.id !== task.id);
    if (S.openTaskId === task.id) S.openTaskId = null;
    S.changes.delete(task.id);
    toast("Task deleted");
    animateOut(del.closest("tr, .task"), afterDataChange);
  } catch (err) { toast(err.message, "err"); }
}
function animateOut(el, done) {
  if (!el || reduced()) return done();
  const a = el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(16px)" }], { duration: 220, easing: "ease-in", fill: "forwards" });
  a.onfinish = done;
}
function onContentChange(e) {
  const vu = e.target.closest("[data-vault-upload]");
  if (vu) { const fs = [...(vu.files || [])]; vu.value = ""; vaultUploadFiles(fs); return; }
  const f = e.target.closest("[data-filter]");
  if (f) { S.teamFilter[f.dataset.filter] = f.value; const r = $("[data-region=alltasks]"); r.innerHTML = allTasksRegion(); fadeUp($$("tbody tr", r), 0, 25); }
}
async function onContentSubmit(e) {
  const f = e.target;
  if (!f.matches("form")) return;
  e.preventDefault();
  if (f.matches("[data-graphite-form]")) return graphiteSaveFlow(f);
  const btn = $('button[type="submit"]', f);
  const errEl = $("[data-err]", f);
  if (errEl) errEl.textContent = "";
  try {
    if (f.matches("[data-assign-form]")) {
      const v = readTaskForm(f);
      setBusy(btn, true, "Assigning…");
      const row = await S.backend.createTask({ ...v, status: "todo" });
      if (row) S.tasks.push(row);
      S.known.set(row?.id, row?.edited_at);
      toast(`Task assigned to ${firstName(profileName(v.assignee_id))}`);
      f.reset();
      afterDataChange();
      if (row) rowFlash(`tr[data-tid="${CSS.escape(row.id)}"]`);
    } else if (f.matches("[data-ann-form]")) {
      const text = f.text.value.trim();
      if (!text) return;
      setBusy(btn, true, "Posting…");
      const row = await S.backend.postAnnouncement(text, displayName(S.profile));
      if (row) S.announcements.unshift(row);
      toast("Announcement posted");
      f.reset();
      afterDataChange();
    } else if (f.matches("[data-ev-form]")) {
      const title = f.title.value.trim(), event_date = f.event_date.value;
      if (!title || !event_date) throw new Error("Add a title and a date.");
      setBusy(btn, true, "Adding…");
      const row = await S.backend.addEvent({ title, event_date, location: f.location.value.trim(), notes: f.notes.value.trim() });
      if (row) S.events.push(row);
      toast("Event added");
      f.reset();
      afterDataChange();
    }
  } catch (err) {
    if (errEl) errEl.textContent = err.message; else toast(err.message, "err");
  } finally { setBusy(btn, false); }
}
/* ---------------- Display names ---------------- */
function syncNameLabels() {
  for (const p of S.profiles) {
    const label = displayName(p);
    $$(`option[value="${CSS.escape(p.id)}"]`).forEach((o) => {
      o.textContent = o.closest("[data-filter]") ? label : pickerLabel(p);
    });
  }
}
function applyNameChange(id) {
  refreshChrome();
  refreshRegions();
  syncNameLabels();
  const mg = $(".mobile-greet h1");
  if (mg) mg.textContent = `${greeting()}, ${firstName(displayName(me()))}`;
  $$(`[data-pname="${CSS.escape(id)}"]`).forEach((el) => {
    if (!reduced()) el.animate([{ color: "var(--accent)" }, { color: "inherit" }], { duration: 1100, easing: "ease-out" });
  });
}
function openNameModal(id) {
  const p = S.profiles.find((x) => x.id === id) || (S.profile && S.profile.id === id ? S.profile : null);
  if (!p) return;
  const self = p.id === S.profile.id;
  if (!self && !isAdmin()) return;
  const current = nameLooksAuto(p) ? "" : displayName(p);
  const title = self ? "Your profile" : `Rename ${firstName(displayName(p))}`;
  openModal(title, `
    <form class="inline-form" data-name-form novalidate>
      <div class="profile-head"><span class="av-hero" data-photo-preview>${avatarOf(p, "avatar-xl")}</span><div><strong data-preview-name>${esc(displayName(p))}</strong><span>${self ? "This is how your team sees you" : "Shown to everyone on the team"}</span></div></div>
      ${photoSectionHtml(p, self)}
      <label class="field"><span class="field-row"><span>Display name</span><span class="count-hint" data-count>${current.length}/40</span></span>
        <input class="input" name="display_name" maxlength="40" autocomplete="name" placeholder="e.g. Jordan Lee" value="${esc(current)}" required></label>
      <div class="form-error" data-err></div>
      <div class="form-actions"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn btn-primary">Save name</button></div>
    </form>`, (m, close) => {
    const f = $("form", m);
    const input = f.display_name;
    const prev = $("[data-preview-name]", m);
    input.addEventListener("input", () => {
      const v = input.value.trim();
      $("[data-count]", m).textContent = `${input.value.length}/40`;
      prev.textContent = v || displayName(p);
      $$(".av-ini", $("[data-photo-preview]", m)).forEach((el) => { el.textContent = initials(v || displayName(p)); });
      $("[data-err]", f).textContent = "";
    });
    bindPhotoSection(m, p, self);
    setTimeout(() => { input.focus(); input.select(); }, 60);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("[data-err]", f);
      const name = input.value.trim().replace(/\s+/g, " ");
      if (!name) { errEl.textContent = "Enter a name."; input.focus(); return; }
      if (name.length > 40) { errEl.textContent = "Keep it to 40 characters or fewer."; return; }
      const btn = $('button[type="submit"]', f);
      if (name === String(p.name || "").trim()) { close(); return; }
      setBusy(btn, true, "Saving…");
      try {
        const row = await S.backend.updateProfileName(p.id, name);
        const newName = (row && row.name) || name;
        const inList = S.profiles.find((x) => x.id === p.id);
        if (inList) inList.name = newName;
        if (self) { S.profile.name = newName; markNamePromptDone(); }
        close();
        applyNameChange(p.id);
        toast("Name updated");
      } catch (err) {
        setBusy(btn, false);
        errEl.textContent = err.message || "Couldn't save the name.";
      }
    });
  });
}

/* ==========================================================
   Profile photos: pick / drop → square crop → 256px WebP → upload
   ========================================================== */
const PHOTO_IN_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const PHOTO_IN_MAX = 10 * 1024 * 1024; // raw pick limit; the upload itself is resized well under 2 MB
const PHOTO_OUT = 256;
const PHOTO_TARGET = 200 * 1024;

// Push a photo change into local state and every place avatars render.
function applyAvatar(id, url) {
  const inList = S.profiles.find((x) => x.id === id);
  if (inList) inList.avatar_url = url;
  if (S.profile && S.profile.id === id) S.profile.avatar_url = url;
  refreshChrome();
  refreshRegions();
  const p = profileById(id);
  if (p) $$(`[data-photo-for="${CSS.escape(id)}"] [data-photo-preview]`).forEach((el) => { el.innerHTML = avatarOf(p, "avatar-xl"); });
}
async function removePhoto(id) {
  try {
    await S.backend.removeAvatar(id);
    applyAvatar(id, null);
    toast("Photo removed");
    return true;
  } catch (err) {
    toast(err.message || "Couldn't remove the photo.", "err");
    return false;
  }
}

function photoSectionHtml(p, self) {
  if (!self && !(isAdmin() && p.avatar_url)) return "";
  const has = !!p.avatar_url;
  if (!self) {
    return `<div class="photo-zone" data-photo-zone>
      <div class="pz-row"><span class="pz-ico">${ICON.image(18)}</span><div class="pz-text"><strong>Profile photo</strong><span>Remove it if it isn't appropriate for the team.</span></div>
      <div class="pz-actions"><button type="button" class="btn btn-sm btn-ghost btn-danger" data-photo-remove>${ICON.imageOff(14)} Remove photo</button></div></div>
    </div>`;
  }
  return `<div class="photo-zone" data-photo-zone>
    <div class="pz-pick" data-photo-pick>
      <div class="pz-row"><span class="pz-ico">${ICON.image(18)}</span><div class="pz-text"><strong>Profile photo</strong><span>PNG, JPEG, WebP or GIF · drag one here</span></div>
        <div class="pz-actions">
          <label class="btn btn-sm btn-primary pz-upload">${ICON.upload(14)} <span>${has ? "Change photo" : "Upload photo"}</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-photo-input hidden></label>
          ${has ? `<button type="button" class="btn btn-sm btn-ghost btn-danger" data-photo-remove>Remove photo</button>` : ""}
        </div>
      </div>
    </div>
    <div class="pz-crop" data-photo-crop hidden>
      <div class="crop-wrap">
        <div class="crop-stage" data-crop-stage tabindex="0" aria-label="Drag to position your photo. Arrow keys nudge, plus and minus zoom.">
          <img class="crop-img" alt="" draggable="false" data-crop-img>
          <div class="crop-mask" aria-hidden="true"></div>
        </div>
        <div class="crop-side">
          <span class="crop-label">Preview</span>
          <canvas class="crop-preview" width="112" height="112" data-crop-preview aria-label="Circular preview"></canvas>
          <span class="crop-tip">Drag to position</span>
        </div>
      </div>
      <label class="crop-zoom"><span>Zoom</span><input type="range" min="1" max="4" step="0.01" value="1" data-crop-zoom aria-label="Zoom"></label>
      <div class="pz-progress" data-photo-progress hidden><div class="pz-bar"><span data-photo-bar></span></div><span class="pz-step" data-photo-step>Processing…</span></div>
      <div class="form-error" data-photo-err></div>
      <div class="form-actions"><button type="button" class="btn" data-crop-cancel>Cancel</button><button type="button" class="btn btn-primary" data-crop-save>Save photo</button></div>
    </div>
    <div class="form-error" data-photo-err-pick></div>
  </div>`;
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That image couldn't be opened. Try a different file.")); };
    img.src = url;
  });
}
const canvasToBlob = (c, type, q) => new Promise((r) => c.toBlob((b) => r(b), type, q));
// Encode the crop as WebP (JPEG when the browser can't), stepping quality down until it's under ~200 KB.
async function encodeAvatar(canvas) {
  for (const type of ["image/webp", "image/jpeg"]) {
    let last = null;
    for (const q of [0.9, 0.82, 0.72, 0.6, 0.5]) {
      const b = await canvasToBlob(canvas, type, q);
      if (!b || b.type !== type) break; // unsupported encoder: fall through to JPEG
      last = b;
      if (b.size <= PHOTO_TARGET) break;
    }
    if (last) return { blob: last, type, ext: type === "image/webp" ? "webp" : "jpg" };
  }
  throw new Error("Your browser couldn't process that image.");
}

function bindPhotoSection(m, p, self) {
  const zone = $("[data-photo-zone]", m);
  if (!zone) return;
  const head = $("[data-photo-preview]", m);
  if (head) head.closest(".profile-head").dataset.photoFor = p.id;
  const removeBtn = () => $("[data-photo-remove]", zone);
  const wireRemove = () => {
    const rb = removeBtn();
    if (!rb) return;
    rb.addEventListener("click", async () => {
      if (!self && !(await confirmDialog(`Remove ${firstName(displayName(p))}'s photo?`, "Their initials will show instead.", "Remove photo", true))) return;
      setBusy(rb, true, "Removing…");
      const ok = await removePhoto(p.id);
      if (!m.isConnected) return;
      if (ok) {
        if (self) rerenderPick(); else zone.remove();
      } else setBusy(rb, false);
    });
  };
  wireRemove();
  if (!self) return;

  const pick = $("[data-photo-pick]", zone);
  const crop = $("[data-photo-crop]", zone);
  const stage = $("[data-crop-stage]", zone);
  const imgEl = $("[data-crop-img]", zone);
  const zoomEl = $("[data-crop-zoom]", zone);
  const prevC = $("[data-crop-preview]", zone);
  const errPick = $("[data-photo-err-pick]", zone);
  const errCrop = $("[data-photo-err]", zone);
  const st = { img: null, url: null, size: 0, base: 1, z: 1, x: 0, y: 0, busy: false };

  function rerenderPick() {
    const tmp = document.createElement("div");
    tmp.innerHTML = photoSectionHtml(profileById(p.id) || p, true);
    const fresh = $("[data-photo-pick]", tmp);
    pick.innerHTML = fresh.innerHTML;
    wireInput();
    wireRemove();
  }
  function wireInput() {
    const input = $("[data-photo-input]", zone);
    input.addEventListener("change", () => { const f = input.files && input.files[0]; input.value = ""; if (f) startCrop(f); });
  }
  wireInput();

  // Drag-and-drop onto the photo area (and the big preview).
  const dropTargets = [zone, head].filter(Boolean);
  let depth = 0;
  dropTargets.forEach((el) => {
    el.addEventListener("dragenter", (e) => { if (st.busy || !e.dataTransfer?.types?.includes("Files")) return; e.preventDefault(); depth++; zone.classList.add("drag-on"); });
    el.addEventListener("dragover", (e) => { if (st.busy || !e.dataTransfer?.types?.includes("Files")) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
    el.addEventListener("dragleave", () => { depth = Math.max(0, depth - 1); if (!depth) zone.classList.remove("drag-on"); });
    el.addEventListener("drop", (e) => {
      if (st.busy) return;
      e.preventDefault(); depth = 0; zone.classList.remove("drag-on");
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) startCrop(f);
    });
  });

  function clamp() {
    const k = st.base * st.z;
    const w = st.img.naturalWidth * k, h = st.img.naturalHeight * k;
    st.x = Math.min(0, Math.max(st.size - w, st.x));
    st.y = Math.min(0, Math.max(st.size - h, st.y));
  }
  function draw() {
    if (!st.img) return;
    clamp();
    const k = st.base * st.z;
    imgEl.style.width = st.img.naturalWidth * k + "px";
    imgEl.style.height = st.img.naturalHeight * k + "px";
    imgEl.style.transform = `translate(${st.x}px, ${st.y}px)`;
    const ctx = prevC.getContext("2d");
    const P = prevC.width;
    ctx.clearRect(0, 0, P, P);
    ctx.save();
    ctx.beginPath(); ctx.arc(P / 2, P / 2, P / 2, 0, Math.PI * 2); ctx.clip();
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(st.img, -st.x / k, -st.y / k, st.size / k, st.size / k, 0, 0, P, P);
    ctx.restore();
  }
  function setZoom(z, cx = st.size / 2, cy = st.size / 2) {
    z = Math.min(4, Math.max(1, z));
    const k0 = st.base * st.z, k1 = st.base * z;
    // Keep the point under (cx, cy) fixed while zooming.
    st.x = cx - ((cx - st.x) / k0) * k1;
    st.y = cy - ((cy - st.y) / k0) * k1;
    st.z = z; zoomEl.value = String(z);
    draw();
  }
  function showErr(el, msg) { el.textContent = msg; if (!reduced()) el.animate([{ transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "none" }], { duration: 220 }); }

  async function startCrop(file) {
    errPick.textContent = ""; errCrop.textContent = "";
    if (!PHOTO_IN_TYPES.includes(file.type)) return showErr(errPick, "That file type isn't supported. Use PNG, JPEG, WebP or GIF.");
    if (file.size > PHOTO_IN_MAX) return showErr(errPick, "That photo is too big. Pick one under 10 MB.");
    let loaded;
    try { loaded = await loadImageFromFile(file); } catch (err) { return showErr(errPick, err.message); }
    if (st.url) URL.revokeObjectURL(st.url);
    st.img = loaded.img; st.url = loaded.url;
    imgEl.src = loaded.url;
    pick.hidden = true; crop.hidden = false;
    if (!reduced()) crop.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: EASE });
    st.size = stage.clientWidth || 220;
    st.base = st.size / Math.min(st.img.naturalWidth, st.img.naturalHeight);
    st.z = 1; zoomEl.value = "1";
    st.x = (st.size - st.img.naturalWidth * st.base) / 2;
    st.y = (st.size - st.img.naturalHeight * st.base) / 2;
    draw();
    stage.focus({ preventScroll: true });
  }
  function endCrop() {
    crop.hidden = true; pick.hidden = false;
    if (st.url) URL.revokeObjectURL(st.url);
    st.img = null; st.url = null; imgEl.removeAttribute("src");
    $("[data-photo-progress]", zone).hidden = true;
  }

  // Drag to position (mouse, pen and touch).
  let drag = null;
  stage.addEventListener("pointerdown", (e) => {
    if (!st.img || st.busy) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: st.x, oy: st.y };
    stage.setPointerCapture(e.pointerId); stage.classList.add("grabbing");
  });
  stage.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    st.x = drag.ox + (e.clientX - drag.x); st.y = drag.oy + (e.clientY - drag.y); draw();
  });
  const endDrag = () => { drag = null; stage.classList.remove("grabbing"); };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("wheel", (e) => {
    if (!st.img) return;
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    setZoom(st.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  stage.addEventListener("keydown", (e) => {
    if (!st.img) return;
    const step = e.shiftKey ? 20 : 6;
    const mv = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (mv) { e.preventDefault(); st.x += mv[0]; st.y += mv[1]; draw(); return; }
    if (e.key === "+" || e.key === "=") { e.preventDefault(); setZoom(st.z + 0.1); }
    if (e.key === "-") { e.preventDefault(); setZoom(st.z - 0.1); }
    if (e.key === "Enter") { e.preventDefault(); save(); }
  });
  zoomEl.addEventListener("input", () => setZoom(parseFloat(zoomEl.value)));
  $("[data-crop-cancel]", zone).addEventListener("click", () => { if (!st.busy) endCrop(); });
  $("[data-crop-save]", zone).addEventListener("click", () => save());

  const prog = (pct, label) => {
    const box = $("[data-photo-progress]", zone);
    box.hidden = false;
    $("[data-photo-bar]", zone).style.width = pct + "%";
    $("[data-photo-step]", zone).textContent = label;
  };
  async function save() {
    if (!st.img || st.busy) return;
    st.busy = true; errCrop.textContent = "";
    const btn = $("[data-crop-save]", zone);
    setBusy(btn, true, "Saving…");
    $("[data-crop-cancel]", zone).disabled = true;
    try {
      prog(15, "Processing…");
      const k = st.base * st.z;
      const c = document.createElement("canvas");
      c.width = c.height = PHOTO_OUT;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(st.img, -st.x / k, -st.y / k, st.size / k, st.size / k, 0, 0, PHOTO_OUT, PHOTO_OUT);
      const { blob, type, ext } = await encodeAvatar(c);
      prog(45, "Uploading…");
      const url = await S.backend.uploadAvatar(blob, { contentType: type, ext });
      prog(90, "Saving…");
      applyAvatar(p.id, url);
      prog(100, "Done");
      toast("Photo updated");
      if (!m.isConnected) return;
      endCrop();
      rerenderPick();
      const hero = $("[data-photo-preview]", m);
      if (hero) { hero.innerHTML = avatarOf(profileById(p.id) || p, "avatar-xl"); if (!reduced()) hero.animate([{ transform: "scale(.9)" }, { transform: "scale(1.04)" }, { transform: "none" }], { duration: 420, easing: EASE }); }
    } catch (err) {
      $("[data-photo-progress]", zone).hidden = true;
      showErr(errCrop, err.message || "Couldn't save the photo.");
    } finally {
      st.busy = false;
      setBusy(btn, false);
      const cb = $("[data-crop-cancel]", zone); if (cb) cb.disabled = false;
    }
  }
}

/* ---------------- Assigned by me (members) ---------------- */
function assignedRegion() {
  const rows = assignedByMe().sort((a, b) => (a.status === "done") - (b.status === "done") || (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  if (!rows.length) return `<div class="empty">${ICON.send(26)}<div><strong style="color:var(--text)">Nothing assigned yet</strong></div><div>Tasks you create for teammates show up here so you can track them.</div></div>`;
  return `<div class="table-wrap"><table class="tbl tbl-stack"><thead><tr><th>Task</th><th>Assigned to</th><th class="hide-m">Due</th><th>Status</th><th></th></tr></thead><tbody>
    ${rows.map((t) => {
      const due = relDue(t.due_date, t.status === "done");
      const nm = profileName(t.assignee_id);
      return `<tr data-tid="${esc(t.id)}">
        <td class="title-cell"><span>${esc(t.title)}</span><span style="font-size:calc(11.5px * var(--text-scale, 1));color:var(--text-3);font-weight:400">${esc(t.category || "Other")}${t.priority === "high" ? " · High priority" : ""}</span></td>
        <td><span style="display:inline-flex;align-items:center;gap:8px;white-space:nowrap" data-assignee>${avatar(nm, "avatar-sm", profileById(t.assignee_id)?.avatar_url, t.assignee_id)}${esc(firstName(nm))}</span></td>
        <td class="hide-m"><span class="${t.status === "done" ? "" : due.cls}" style="white-space:nowrap">${esc(t.due_date ? due.text.replace(/^Due /, "") : "—")}</span></td>
        <td><span class="status-cell"><span class="chip status-chip status-${t.status}">${STATUS_LABEL[t.status]}</span><span data-gchip="${esc(t.id)}">${graphiteTableChip(t)}</span></span></td>
        <td><div class="row-actions"><button class="icon-btn" data-edit="${esc(t.id)}" aria-label="Edit">${ICON.edit(15)}</button><button class="icon-btn" data-del="${esc(t.id)}" aria-label="Delete" style="color:var(--danger)">${ICON.trash(15)}</button></div></td>
      </tr>`;
    }).join("")}</tbody></table></div>`;
}
function assignedSub() {
  const open = assignedByMe().filter((t) => t.status !== "done").length;
  return `${open} open`;
}
function assignedHtml() {
  return `
    <section class="card" data-stagger>
      <div class="card-head">${ICON.send(16)}<h2>Assigned by me</h2><span class="sub" data-region="assignedsub">${assignedSub()}</span><div class="right"><button class="btn btn-sm btn-primary" data-new-task>${ICON.plus(14)} New task</button></div></div>
      <div class="card-body" data-region="assigned">${assignedRegion()}</div>
    </section>`;
}
Object.assign(REGIONS, { assigned: assignedRegion, assignedsub: assignedSub });
function openNewTask() {
  openModal("New task", `<form class="inline-form" data-new-form novalidate>${taskFormHtml()}<div class="form-error" data-err></div><div class="form-actions"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn btn-primary">${ICON.plus(16)} Assign task</button></div></form>`, (m, close) => {
    const f = $("form", m);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $('button[type="submit"]', f);
      try {
        const v = readTaskForm(f);
        setBusy(btn, true, "Assigning…");
        const row = await S.backend.createTask({ ...v, status: "todo" });
        if (row && !S.tasks.some((x) => x.id === row.id)) S.tasks.push(row);
        if (row) S.known.set(row.id, row.edited_at);
        toast(v.assignee_id === S.profile.id ? "Task added to your list" : `Task assigned to ${firstName(profileName(v.assignee_id))}`);
        close();
        afterDataChange();
        if (row) rowFlash(`tr[data-tid="${CSS.escape(row.id)}"]`);
      } catch (err) { setBusy(btn, false); $("[data-err]", f).textContent = err.message; }
    });
  });
}

function openEditTask(id) {
  const t = S.tasks.find((x) => x.id === id);
  if (!t) return;
  if (!canManageTask(t)) return toast("Only the person who assigned this task can edit it.", "err");
  openModal("Edit task", `<form class="inline-form" data-edit-form novalidate>${taskFormHtml(t, true)}<div class="form-error" data-err></div><div class="form-actions"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn btn-primary">Save changes</button></div></form>`, (m, close) => {
    const f = $("form", m);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $('button[type="submit"]', f);
      try {
        const v = readTaskForm(f, true);
        const wasDone = t.status === "done";
        setBusy(btn, true, "Saving…");
        const row = await S.backend.updateTask(id, v);
        Object.assign(t, row || v);
        if (!wasDone && t.status === "done") { if (!t.completed_at) t.completed_at = new Date().toISOString(); autoSendToGraphite(t); }
        S.known.set(t.id, t.edited_at);
        toast("Task updated");
        close();
        afterDataChange();
        rowFlash(`tr[data-tid="${CSS.escape(id)}"]`);
      } catch (err) { setBusy(btn, false); $("[data-err]", f).textContent = err.message; }
    });
  });
}


/* ==========================================================
   Graphite notebook link (finished tasks -> Graphite Inbox)
   ========================================================== */
const gnetHook = () => new URLSearchParams(location.search).get("gnet") === "1";
const graphiteOn = () => !!(S.graphite && S.graphite.connected);
const taskUrl = (id) => `${location.origin}${location.pathname}?task=${encodeURIComponent(id)}`;
// What Graphite gets: display names only, never emails.
function graphitePayload(t) {
  const assignee = t.assignee_id ? profileById(t.assignee_id) : null;
  return {
    id: String(t.id),
    title: t.title || "Untitled task",
    description: t.description ? t.description : null,
    priority: mapPriority(t.priority),
    due_date: t.due_date || null,
    finished_at: t.completed_at || t.status_updated_at || new Date().toISOString(),
    assignees: assignee ? [displayName(assignee)] : [],
    assigned_by: t.created_by && profileById(t.created_by) ? displayName(profileById(t.created_by)) : null,
    finished_by: S.profile ? displayName(S.profile) : null,
    torque_url: taskUrl(t.id),
  };
}
function autoSendToGraphite(t) {
  if (!graphiteOn() || !t || t.status !== "done") return;
  S.graphite.send(graphitePayload(t)).catch(() => {}); // queued for retry inside
}
async function manualSendToGraphite(id, btn) {
  const t = S.tasks.find((x) => x.id === id);
  if (!t || !graphiteOn()) return;
  if (btn) setBusy(btn, true, "Sending…");
  try {
    await S.graphite.send(graphitePayload(t), { force: true });
    toast("Sent to the Graphite inbox");
  } catch (err) {
    toast(err.kind === "key" ? "Graphite rejected the team's key (invalid key). Ask the admin to reconnect." : err.retryable ? "Couldn't reach Graphite. It'll retry automatically." : err.message, "err");
  } finally { if (btn && btn.isConnected) setBusy(btn, false); paintGraphite(); }
}
const gQueued = (id) => S.graphite && S.graphite.queued().some((q) => q.id === id);
function graphiteMetaHtml(t) {
  if (!graphiteOn() || t.status !== "done") return "";
  const s = S.graphite.statusOf(t.id);
  if (s && s.status === "filed") return `<span class="chip gchip gchip-filed">${ICON.notebook(12)}In notebook</span>`;
  if (s && s.status === "pending") return `<span class="chip gchip gchip-pending">${ICON.notebook(12)}In inbox</span>`;
  return "";
}
function graphiteSlotHtml(t) {
  if (!graphiteOn() || t.status !== "done") return "";
  const s = S.graphite.statusOf(t.id);
  let chip = "";
  if (S.graphite.isSending(t.id)) chip = `<span class="chip gchip">${ICON.spinner(12)}Sending to Graphite…</span>`;
  else if (s && s.status === "filed") chip = s.entry_url ? `<a class="chip gchip gchip-filed gchip-link" href="${esc(s.entry_url)}" target="_blank" rel="noopener" data-glink>${ICON.notebook(12)}In notebook ${ICON.ext(11)}</a>` : `<span class="chip gchip gchip-filed">${ICON.notebook(12)}In notebook</span>`;
  else if (s && s.status === "pending") chip = `<span class="chip gchip gchip-pending">${ICON.notebook(12)}In Graphite inbox</span>`;
  else if (gQueued(t.id)) chip = `<span class="chip gchip gchip-queued">${ICON.clock(12)}Waiting to send to Graphite</span>`;
  else if (S.graphite.failedOf(t.id)) chip = `<span class="chip gchip gchip-failed" title="${esc(S.graphite.failedOf(t.id).reason)}">${ICON.alert(12)}Not sent to Graphite</span>`;
  const sent = s && (s.status === "filed" || s.status === "pending");
  const btn = S.graphite.isSending(t.id) ? "" : `<button class="btn btn-sm btn-ghost gsend" data-gsend="${esc(t.id)}" title="${sent ? "Send another copy to the Graphite inbox" : "Send this task to the Graphite inbox"}">${ICON.send(13)} ${sent ? "Send again" : "Send to notebook"}</button>`;
  return `<div class="graphite-row">${chip}${btn}</div>`;
}
function graphiteTableChip(t) {
  if (!graphiteOn() || t.status !== "done") return "";
  const s = S.graphite.statusOf(t.id);
  if (s && s.status === "filed") return s.entry_url ? `<a class="chip gchip gchip-filed gchip-link" href="${esc(s.entry_url)}" target="_blank" rel="noopener" data-glink title="Open in Graphite">${ICON.notebook(12)}Notebook ${ICON.ext(10)}</a>` : `<span class="chip gchip gchip-filed">${ICON.notebook(12)}Notebook</span>`;
  if (s && s.status === "pending") return `<span class="chip gchip gchip-pending" title="In the Graphite inbox">${ICON.notebook(12)}Inbox</span>`;
  return "";
}
// Repaint only the Graphite bits, so cards mid-animation and open forms keep their state.
function paintGraphite() {
  const byId = (id) => S.tasks.find((x) => x.id === id);
  $$("[data-gmeta]").forEach((el) => { const t = byId(el.dataset.gmeta); if (t) el.innerHTML = graphiteMetaHtml(t); });
  $$("[data-gslot]").forEach((el) => { const t = byId(el.dataset.gslot); if (t) el.innerHTML = graphiteSlotHtml(t); });
  $$("[data-gchip]").forEach((el) => { const t = byId(el.dataset.gchip); if (t) el.innerHTML = graphiteTableChip(t); });
  const gs = $("[data-region=gstatus]"); if (gs) gs.innerHTML = gStatusChip();
  const gl = $("[data-gline][data-gdefault]"); if (gl) { gl.innerHTML = gDefaultLine(); gl.classList.toggle("err", !!(S.graphite && S.graphite.keyBad)); }
}
function graphiteAfterLoad(first) {
  if (!graphiteOn()) { paintGraphite(); return; }
  if (first) S.graphite.flushQueue();
  const ids = S.tasks.filter((t) => t.status === "done")
    .sort((a, b) => String(b.completed_at || "").localeCompare(String(a.completed_at || "")))
    .slice(0, 100).map((t) => t.id);
  S.graphite.refreshStatuses(ids);
  paintGraphite();
}
function seedGraphiteDemo() {
  if (!isDemo() || gnetHook() || S.graphite.statusOf("__seeded")) return;
  const find = (title) => S.tasks.find((t) => t.title === title);
  const filed = find("Update wiring diagram"), pending = find("Inventory spare motors");
  if (filed) S.graphite.seedDemo(filed.id, "filed", "#graphite-demo-entry");
  if (pending) S.graphite.seedDemo(pending.id, "pending", null);
  S.graphite.seedDemo("__seeded", "none", null);
}
function onGraphiteClick(e) {
  const send = e.target.closest("[data-gsend]");
  if (send) { manualSendToGraphite(send.dataset.gsend, send); return true; }
  const link = e.target.closest("[data-glink]");
  if (link && link.getAttribute("href") === "#graphite-demo-entry") { e.preventDefault(); toast("Demo: this opens the filed entry in Graphite"); return true; }
  if (link) return true; // let the browser open it
  if (e.target.closest("[data-gtest]")) { graphiteTestFlow(e.target.closest("[data-gtest]")); return true; }
  if (e.target.closest("[data-gdisconnect]")) { graphiteDisconnectFlow(); return true; }
  return false;
}

/* ---- Deep link: ?task=<id> opens that task ---- */
function takeDeepLink() {
  const params = new URLSearchParams(location.search);
  const id = params.get("task");
  if (!id) return null;
  params.delete("task");
  const q = params.toString();
  history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
  const t = S.tasks.find((x) => x.id === id);
  if (!t) return { id, where: "missing" };
  S.viewAsId = null;
  if (t.assignee_id === S.profile.id) { S.view = "home"; S.openTaskId = id; return { id, where: "home" }; }
  if (t.created_by === S.profile.id) { S.view = "assigned"; return { id, where: "row" }; }
  if (isAdmin()) { S.view = "team"; return { id, where: "row" }; }
  return { id, where: "missing" };
}
function showDeepLink(d) {
  if (d.where === "missing") { toast("That task isn't on your list (it may have been deleted).", "err"); return; }
  setTimeout(() => {
    const el = d.where === "home" ? $(`.task[data-id="${CSS.escape(d.id)}"]`) : $(`tr[data-tid="${CSS.escape(d.id)}"]`);
    if (!el) return;
    if (d.where === "home") placeSeg(el, false);
    el.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });
    if (d.where === "row") rowFlash(`tr[data-tid="${CSS.escape(d.id)}"]`);
    else if (!reduced()) el.animate([{ boxShadow: "0 0 0 3px var(--accent-soft)" }, { boxShadow: "0 0 0 0 transparent" }], { duration: 1600, easing: "ease-out" });
  }, 450);
}

/* ---- Admin: Integrations > Graphite ---- */
const maskKey = (k) => (k ? `${k.slice(0, 4)}…${k.slice(-4)}` : "");
Object.assign(REGIONS, { gstatus: () => gStatusChip() });
function gStatusChip() {
  if (!S.graphite) return "";
  if (!S.graphite.connected) return `<span class="chip status-chip gs-off">Not connected</span>`;
  if (S.graphite.keyBad) return `<span class="chip status-chip status-denied">Key rejected</span>`;
  return `<span class="chip status-chip status-done">Connected</span>`;
}
function gDefaultLine() {
  const c = S.graphite && S.graphite.config;
  if (!c || !c.key) return "Not connected. Paste a key from Graphite to start sending finished tasks.";
  if (S.graphite.keyBad) return `Graphite says “invalid key” for ${esc(maskKey(c.key))}: it was revoked or mistyped. Generate a new Torque key in Graphite and paste it here.`;
  const since = c.connected_at ? new Date(c.connected_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  return `Connected${c.label ? ` to ${esc(c.label)}` : ""}${since ? ` since ${since}` : ""} with key ${esc(maskKey(c.key))}. Finished tasks go to the Graphite inbox.`;
}
function integrationsCardHtml() {
  if (!adminView() || !S.graphite) return "";
  const on = S.graphite.connected;
  return `
      <section class="card span-2 gcard" data-stagger data-graphite-card>
        <div class="card-head">${ICON.notebook(16)}<h2>Integrations</h2><span class="sub">Graphite</span><div class="right" data-region="gstatus">${gStatusChip()}</div></div>
        <div class="card-body gcard-body">
          <div class="gcard-info">
            <strong>Graphite notebook</strong>
            <p>When a task is marked done, Torque sends it to the <a href="${esc(GRAPHITE_APP_URL)}" target="_blank" rel="noopener">Graphite</a> inbox as a draft. Once it's filed in a notebook, the task shows an “In notebook” link.</p>
            <p class="gcard-help">In Graphite: Team &gt; pick team &gt; Connect Torque &gt; Generate Torque key &gt; Copy (personal: Settings &gt; Connect Torque).</p>
          </div>
          <form class="inline-form gform" data-graphite-form novalidate>
            <label class="field"><span>${on ? "Replace key" : "Connection key"}</span><input class="input gkey" name="gkey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${on ? esc(maskKey(S.graphite.config.key)) : "gtk_…"}"></label>
            <div class="gline${S.graphite.keyBad ? " err" : ""}" data-gline data-gdefault>${gDefaultLine()}</div>
            <div class="form-actions">
              ${on ? `<button type="button" class="btn btn-ghost btn-danger" data-gdisconnect>Disconnect</button>` : ""}
              <button type="button" class="btn" data-gtest>Test connection</button>
              <button type="submit" class="btn btn-primary" data-gsave>Save</button>
            </div>
          </form>
        </div>
      </section>`;
}
function rerenderGraphiteCard(line, cls = "") {
  const card = $("[data-graphite-card]");
  if (!card) return;
  const tmp = document.createElement("div"); tmp.innerHTML = integrationsCardHtml().trim();
  const fresh = tmp.firstElementChild; if (!fresh) return;
  card.replaceWith(fresh);
  if (line) gLine(line, cls);
}
function gLine(text, cls = "") { const el = $("[data-gline]"); if (el) { el.innerHTML = text; el.className = "gline" + (cls ? " " + cls : ""); el.removeAttribute("data-gdefault"); } }
function gErrText(err) {
  if (err.kind === "key") return "Invalid key: Graphite rejected it. Generate a new Torque key in Graphite and paste it here.";
  if (err.kind === "missing") return "Graphite isn't ready for Torque yet (its update may not be live).";
  if (err.kind === "network") return "Couldn't reach Graphite. Check your connection and try again.";
  return "Graphite said: " + esc(err.message);
}
async function graphiteTestFlow(btn) {
  const input = $("[data-graphite-form] [name=gkey]");
  const key = (input && input.value.trim()) || (S.graphite.config && S.graphite.config.key) || "";
  if (!key) return gLine("Paste a key first.", "err");
  setBusy(btn, true, "Testing…");
  try { await S.graphite.test(key); gLine(`${ICON.check(13, 2.6)} Connection works.`, "ok"); }
  catch (err) { gLine(gErrText(err), "err"); }
  finally { if (btn.isConnected) setBusy(btn, false); }
}
async function graphiteSaveFlow(f) {
  const btn = $("[data-gsave]", f);
  const key = f.gkey.value.trim();
  if (!key) return gLine(S.graphite.connected ? "Paste a new key to replace the current one." : "Paste a key first.", "err");
  if (!/^gtk_[A-Za-z0-9_\-]{4,}$/.test(key)) return gLine("Graphite keys start with gtk_. Copy the whole key from Graphite.", "err");
  setBusy(btn, true, "Saving…");
  let warn = "";
  try {
    try { await S.graphite.test(key); }
    catch (err) { if (err.kind === "key") { gLine(gErrText(err), "err"); return; } warn = gErrText(err); }
    await S.graphite.save(key);
    toast("Graphite connected");
    rerenderGraphiteCard(warn ? `Saved. ${warn}` : `${ICON.check(13, 2.6)} Saved. ${gDefaultLine()}`, warn ? "warn" : "ok");
    graphiteAfterLoad(false);
  } catch (err) { gLine(esc(err.message || "Couldn't save."), "err"); }
  finally { if (btn.isConnected) setBusy(btn, false); }
}
async function graphiteDisconnectFlow() {
  if (!(await confirmDialog("Disconnect Graphite?", "Finished tasks will stop going to the Graphite inbox. Entries already in Graphite stay there.", "Disconnect", true))) return;
  try { await S.graphite.disconnect(); toast("Graphite disconnected"); rerenderGraphiteCard(); paintGraphite(); }
  catch (err) { toast(err.message || "Couldn't disconnect", "err"); }
}

/* ==========================================================
   Team chat + file vault
   ========================================================== */
const CHAT_TABLES = new Set(["messages", "message_reactions", "vault_files", "vault_requests", "vault_grants"]);
const VAULT_TOTAL_BYTES = 1024 * 1024 * 1024; // Supabase free plan storage
const nameOf = (id) => { const p = profileById(id); return p ? displayName(p) : "Former member"; };
const listNames = (arr) => (arr.length <= 1 ? arr.join("") : arr.length === 2 ? `${arr[0]} and ${arr[1]}` : `${arr.slice(0, -1).join(", ")} and ${arr[arr.length - 1]}`);
const pickerLabel = (p) => displayName(p) + (p.id === S.profile.id ? " (you)" : "") + (S.online.has(p.id) && p.id !== S.profile.id ? "  🟢" : "");
// Time of day in the user's chosen format (Preferences > Time format).
const timeOpts = () => (hour12() ? { hour: "numeric", minute: "2-digit", hour12: true } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const clockTime = (iso) => new Date(iso).toLocaleTimeString("en-US", timeOpts());
const fullStamp = (iso) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", ...timeOpts() });
function dayLabel(iso) {
  const d = new Date(iso); const k = localDateStr(d);
  const n = daysUntil(k);
  if (n === 0) return "Today";
  if (n === -1) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
function fmtSize(b) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(b < 10240 ? 1 : 0)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)} MB`;
  return `${(b / 1073741824).toFixed(2)} GB`;
}
function linkify(text) {
  return esc(text).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
}
function fileKind(f) {
  const n = String(f.name || "").toLowerCase(), m = String(f.mime || "");
  if (m.startsWith("image/")) return "img";
  if (m === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (/\.(zip|7z|rar|gz|tar)$/.test(n)) return "zip";
  if (/\.(stl|step|stp|f3d|ipt|iam|sldprt|sldasm)$/.test(n)) return "cad";
  if (/\.(py|cpp|c|h|hpp|js|json|v5python|v5blocks|v5cpp)$/.test(n)) return "code";
  return "doc";
}
const fileExt = (f) => { const m = /\.([a-z0-9]{1,5})$/i.exec(String(f.name || "")); return m ? m[1].toUpperCase() : "FILE"; };

/* ---------- Unread + badges ---------- */
const chatSeenKey = () => "torque-chat-seen:" + (S.profile?.id || "");
function loadChatSeen() {
  try { S.chatSeenAt = localStorage.getItem(chatSeenKey()) || ""; } catch (_) { S.chatSeenAt = ""; }
  if (!S.chatSeenAt) S.chatSeenAt = S.prevSeen || new Date().toISOString();
}
function markChatSeen() {
  if (S.view !== "chat" || document.hidden) return;
  const last = S.messages[S.messages.length - 1];
  if (!last || ts(last.created_at) <= ts(S.chatSeenAt)) return;
  S.chatSeenAt = last.created_at;
  try { localStorage.setItem(chatSeenKey(), S.chatSeenAt); } catch (_) {}
  refreshChromeCounts();
}
function chatUnread() {
  if (!S.profile || S.chatReady !== true) return 0;
  if (!S.chatSeenAt) loadChatSeen();
  const seen = ts(S.chatSeenAt);
  return S.messages.filter((m) => m.sender_id !== S.profile.id && ts(m.created_at) > seen).length;
}
function vaultBadgeCount() {
  if (!S.profile || S.chatReady !== true) return 0;
  if (isAdmin()) return S.vreqs.filter((r) => r.status === "pending").length;
  return S.vgrants.filter((g) => g.user_id === S.profile.id && g.kind === "once" && !g.used_at).length;
}

/* ---------- Loading ---------- */
async function loadChat() {
  const b = S.backend;
  if (!b.listMessages) return;
  try {
    const msgs = await b.listMessages();
    const since = msgs.length ? msgs[0].created_at : null;
    const [reactions, files, vreqs, vgrants] = await Promise.all([b.listReactions(since), b.listVaultFiles(), b.listVaultRequests(), b.listVaultGrants()]);
    S.messages = msgs || [];
    S.reactions = reactions || [];
    S.files = files || [];
    S.vreqs = vreqs || [];
    S.vgrants = vgrants || [];
    S.chatReady = true;
    // Drop optimistic copies the server already has.
    S.outbox = S.outbox.filter((o) => !o.serverId || !S.messages.some((m) => m.id === o.serverId));
  } catch (err) {
    if (isSetupError(err)) S.chatReady = false;
    else console.warn("[Torque] chat load failed", err);
  }
}
let chatRefetchT = null;
function scheduleChatRefetch(delay = 150) { clearTimeout(chatRefetchT); chatRefetchT = setTimeout(refetchChat, delay); }
async function refetchChat() {
  if (!S.profile || S.profile.status !== "approved") return;
  await loadChat();
  refreshChromeCounts();
  if (S.view === "chat") renderChatLog();
  refreshRegions();
}
function resetChatLocal() {
  S.outbox = []; S.uploading = new Map(); S.pendingFiles = []; S.typers = new Map(); S.chatSeenAt = ""; S.chatReady = null;
}

/* ---------- Presence + typing ---------- */
function joinRealtimeExtras() {
  leaveRealtimeExtras();
  const b = S.backend, uid = S.profile && S.profile.id;
  if (!uid || !b.joinPresence) return;
  try { S.presenceLeave = b.joinPresence(uid, (set) => { S.online = set; paintPresence(); }); } catch (err) { console.warn("[Torque] presence unavailable", err); }
  try { S.typing = b.joinTyping(uid, onTypingEvent); } catch (err) { console.warn("[Torque] typing channel unavailable", err); }
  S.timers.push(setInterval(pruneTypers, 500));
}
function leaveRealtimeExtras() {
  stopDict();
  if (S.presenceLeave) { try { S.presenceLeave(); } catch (_) {} S.presenceLeave = null; }
  if (S.typing) { try { S.typing.leave(); } catch (_) {} S.typing = null; }
  clearTimeout(S.typingStopT); S.typingSentAt = 0;
  S.online = new Set(); S.typers = new Map();
}
function paintPresence() {
  $$(".avatar[data-uid]").forEach((el) => el.classList.toggle("online", S.online.has(el.dataset.uid)));
  const side = $("[data-region=chatpeople]");
  if (side) side.innerHTML = chatPeopleRegion();
  const oc = $("[data-online-count]");
  if (oc) oc.textContent = onlineCountText();
  syncNameLabels();
}
function onTypingEvent(ev) {
  if (!ev || !ev.id || (S.profile && ev.id === S.profile.id)) return;
  if (ev.on) S.typers.set(ev.id, Date.now() + 3000); else S.typers.delete(ev.id);
  renderTyping();
}
function pruneTypers() {
  let changed = false;
  for (const [id, exp] of S.typers) if (exp < Date.now()) { S.typers.delete(id); changed = true; }
  if (changed) renderTyping();
}
function typingText() {
  const names = [...S.typers.keys()].filter((id) => profileById(id)).map((id) => firstName(nameOf(id)));
  if (!names.length) return "";
  if (names.length === 1) return `${names[0]} is typing…`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
  return "Several people are typing…";
}
function renderTyping() {
  const el = $("[data-typing]");
  if (!el) return;
  const t = typingText();
  el.innerHTML = t ? `<span class="tdots" aria-hidden="true"><i></i><i></i><i></i></span><span>${esc(t)}</span>` : "";
  el.classList.toggle("on", !!t);
}
function pingTyping() {
  if (!S.typing) return;
  const now = Date.now();
  if (now - S.typingSentAt > 1500) { S.typingSentAt = now; S.typing.send(true); }
  clearTimeout(S.typingStopT);
  S.typingStopT = setTimeout(stopTyping, 2500);
}
function stopTyping() {
  clearTimeout(S.typingStopT);
  if (S.typingSentAt && S.typing) S.typing.send(false);
  S.typingSentAt = 0;
}

/* ---------- Vault access rules (mirror chat.sql) ---------- */
function fileAccess(f) {
  const myId = S.profile.id;
  if (isAdmin()) return { state: "admin" };
  if (f.uploader_id === myId) return { state: "own" };
  const mine = S.vgrants.filter((g) => g.file_id === f.id && g.user_id === myId);
  if (mine.some((g) => g.kind === "permanent")) return { state: "perm" };
  if (mine.some((g) => g.kind === "once" && !g.used_at)) return { state: "once" };
  const reqs = S.vreqs.filter((r) => r.file_id === f.id && r.requester_id === myId).sort((a, b) => ts(b.created_at) - ts(a.created_at));
  if (reqs[0] && reqs[0].status === "pending") return { state: "pending", req: reqs[0] };
  const spent = mine.some((g) => g.kind === "once" && g.used_at);
  return { state: "none", denied: !!(reqs[0] && reqs[0].status === "denied"), spent };
}
const ACCESS_LABEL = { admin: "Open", own: "Open", perm: "Open", once: "One-time available", pending: "Pending", none: "Request access" };
function accessChip(a) {
  const cls = { admin: "acc-open", own: "acc-open", perm: "acc-open", once: "acc-once", pending: "acc-pending", none: "acc-none" }[a.state];
  const extra = a.state === "perm" ? " · permanent" : a.state === "none" && a.spent ? " · one-time used" : a.state === "none" && a.denied ? " · denied" : "";
  return `<span class="chip acc-chip ${cls}" data-access="${a.state}">${ACCESS_LABEL[a.state]}${extra}</span>`;
}
function accessButton(f, a, small = true) {
  const sz = small ? "btn-sm" : "";
  if (a.state === "admin" || a.state === "own" || a.state === "perm") return `<button class="btn ${sz}" data-vopen="${esc(f.id)}">${ICON.download(14)} Download</button>`;
  if (a.state === "once") return `<button class="btn ${sz} btn-primary" data-vopen="${esc(f.id)}">${ICON.download(14)} Download once</button>`;
  if (a.state === "pending") return `<button class="btn ${sz} btn-ghost" data-vcancel="${esc(a.req.id)}" title="Cancel request">Pending · Cancel</button>`;
  return `<button class="btn ${sz}" data-vreq="${esc(f.id)}">${ICON.lock(14)} Request access</button>`;
}
function fileIcon(f) { return `<span class="file-ico fk-${fileKind(f)}">${ICON.file(18)}<b>${esc(fileExt(f))}</b></span>`; }
function fileCardHtml(f) {
  const a = fileAccess(f);
  return `<div class="file-card" data-fid="${esc(f.id)}">
    ${fileIcon(f)}
    <div class="fc-info"><strong title="${esc(f.name)}">${esc(f.name)}</strong><span>${fmtSize(f.size)} · ${accessChip(a)}</span></div>
    <div class="fc-act">${accessButton(f, a)}</div>
  </div>`;
}
function uploadingCardHtml(u) {
  return `<div class="file-card uploading"><span class="file-ico">${ICON.spinner(18)}</span><div class="fc-info"><strong>${esc(u.name)}</strong><span>${fmtSize(u.size)} · Uploading…</span></div></div>`;
}

/* ---------- Chat view ---------- */
function chatSetupHtml() {
  return `<div class="empty chat-empty">${ICON.chat(28)}<div><strong style="color:var(--text)">Chat isn't switched on yet</strong></div><div>${isAdmin() ? "Run chat.sql in the Supabase SQL editor, then reload Torque." : "The team admin is still setting chat up. Check back soon."}</div></div>`;
}
function reactionsHtml(mid, list) {
  if (!list.length) return "";
  const by = new Map();
  for (const r of list) { if (!by.has(r.emoji)) by.set(r.emoji, []); by.get(r.emoji).push(r.user_id); }
  const chips = REACTIONS.filter((e) => by.has(e)).map((e) => {
    const ids = by.get(e);
    const mine = ids.includes(S.profile.id);
    const names = ids.map((id) => (id === S.profile.id ? "You" : firstName(nameOf(id))));
    return `<button class="rx ${mine ? "mine" : ""}" data-rx="${esc(e)}" data-rx-mid="${esc(mid)}" aria-pressed="${mine}" title="${esc(listNames(names))} reacted with ${e}" data-who="${esc(listNames(names))}"><span class="rx-e">${e}</span><span class="rx-n">${ids.length}</span></button>`;
  }).join("");
  return `<div class="rx-row">${chips}<button class="rx rx-add" data-react-open="${esc(mid)}" aria-label="Add reaction" title="Add reaction">${ICON.smile(14)}</button></div>`;
}
function messageHtml(m, grouped, files, reactions) {
  const p = profileById(m.sender_id);
  const name = nameOf(m.sender_id);
  const time = clockTime(m.created_at);
  const full = fullStamp(m.created_at);
  const ups = (!m.pending && S.uploading.get(m.id)) || [];
  const pendFiles = m.pending ? (m.files || []).map((f) => uploadingCardHtml(f)) : [];
  const fileHtml = [...files.map(fileCardHtml), ...ups.map(uploadingCardHtml), ...pendFiles].join("");
  const body = m.body ? `<div class="msg-body" title="${esc(full)}">${linkify(m.body)}</div>` : !fileHtml ? `<div class="msg-body msg-removed">File removed</div>` : "";
  const canDel = !m.pending && (isAdmin() || m.sender_id === S.profile.id);
  return `<div class="msg${grouped ? " grouped" : ""}${m.pending ? " pending" : ""}${m.failed ? " failed" : ""}${m.sender_id === S.profile.id ? " mine" : ""}" data-mid="${esc(m.id)}">
    <div class="msg-gutter">${grouped ? `<time class="msg-hovertime" title="${esc(full)}">${time}</time>` : avatar(name, "", p && p.avatar_url, m.sender_id)}</div>
    <div class="msg-main">
      ${grouped ? "" : `<div class="msg-head"><strong>${esc(name)}</strong><time title="${esc(full)}" datetime="${esc(m.created_at)}">${time}</time></div>`}
      ${body}
      ${fileHtml ? `<div class="msg-files">${fileHtml}</div>` : ""}
      ${grouped ? `<time class="msg-stamp" datetime="${esc(m.created_at)}">${time}</time>` : ""}
      ${m.pending ? "" : reactionsHtml(m.id, reactions)}
      ${m.failed ? `<div class="msg-failed">${ICON.alert(13)} Not sent. <button class="link-btn" data-retry="${esc(m.id)}">Retry</button> · <button class="link-btn" data-discard="${esc(m.id)}">Discard</button></div>` : m.pending ? `<div class="msg-sending">Sending…</div>` : ""}
    </div>
    ${m.pending ? "" : `<div class="msg-actions"><button class="icon-btn" data-react-open="${esc(m.id)}" aria-label="Add reaction" title="React">${ICON.smile(16)}</button>${canDel ? `<button class="icon-btn" data-mdel="${esc(m.id)}" aria-label="Delete message" title="Delete">${ICON.trash(15)}</button>` : ""}</div>`}
  </div>`;
}
function chatLogInner() {
  if (S.chatReady === false) return chatSetupHtml();
  if (S.chatReady === null) return `<div class="empty chat-empty">${ICON.spinner(20)}<div>Loading chat…</div></div>`;
  const items = [...S.messages, ...S.outbox.map((o) => ({ ...o, id: o.tempId, sender_id: S.profile.id, pending: !o.failed, failed: !!o.failed }))];
  if (!items.length) return `<div class="empty chat-empty">${ICON.chat(28)}<div><strong style="color:var(--text)">No messages yet</strong></div><div>Say hi to the team. Files you attach go into the vault.</div></div>`;
  const filesBy = new Map(), rxBy = new Map();
  for (const f of S.files) if (f.message_id) { if (!filesBy.has(f.message_id)) filesBy.set(f.message_id, []); filesBy.get(f.message_id).push(f); }
  for (const r of S.reactions) { if (!rxBy.has(r.message_id)) rxBy.set(r.message_id, []); rxBy.get(r.message_id).push(r); }
  let html = "", prev = null, prevDay = "";
  for (const m of items) {
    const day = dayLabel(m.created_at);
    if (day !== prevDay) { html += `<div class="chat-day"><span>${esc(day)}</span></div>`; prevDay = day; prev = null; }
    const grouped = !!prev && prev.sender_id === m.sender_id && ts(m.created_at) - ts(prev.created_at) < 5 * 60e3;
    const files = (filesBy.get(m.id) || []).sort((a, b) => ts(a.created_at) - ts(b.created_at));
    html += messageHtml(m, grouped, files, rxBy.get(m.id) || []);
    prev = m;
  }
  return html;
}
function onlineCountText() {
  const n = S.profiles.filter((p) => p.status === "approved" && S.online.has(p.id)).length;
  return `${n} online`;
}
function chatPeopleRegion() {
  const people = S.profiles.filter((p) => p.status === "approved").sort((a, b) => (S.online.has(b.id) - S.online.has(a.id)) || displayName(a).localeCompare(displayName(b)));
  return people.map((p) => `<div class="cp-row">${avatarOf(p, "avatar-sm")}<div class="cp-info"><strong>${esc(displayName(p))}${p.id === S.profile.id ? ` <span class="you-tag">you</span>` : ""}</strong><span>${S.online.has(p.id) ? `<em class="on-text">Online</em>` : p.last_seen_at ? "Seen " + timeAgo(p.last_seen_at) : "Offline"}</span></div></div>`).join("");
}
Object.assign(REGIONS, { chatpeople: chatPeopleRegion });
function chatHtml() {
  const canDict = !!SpeechRec;
  return `
    <div class="chat-layout">
      <section class="card chat-card" data-chat-card data-stagger>
        <div class="chat-log" data-chat-log role="log" aria-label="Team chat messages" aria-live="polite">${chatLogInner()}</div>
        <button class="jump-new" data-jump hidden>${ICON.arrowDown(14)} New messages</button>
        <div class="chat-composer" data-composer>
          <div class="chat-typing" data-typing aria-live="polite"></div>
          <div class="dict-pill" data-dict-pill hidden><span class="rec-dot"></span><span>Listening…</span><small>Ctrl+Space or tap the mic to stop</small></div>
          <div class="att-tray" data-att-tray></div>
          <div class="composer-box">
            <label class="icon-btn att-btn" title="Attach files (up to 10 MB each)" aria-label="Attach files"><input type="file" multiple hidden data-attach-input>${ICON.clip(18)}</label>
            <div class="cmp-field"><div class="cmp-ghost" data-ghost aria-hidden="true"></div><textarea class="cmp-input" data-chat-input rows="1" maxlength="4000" placeholder="Message the team" aria-label="Message"></textarea></div>
            ${canDict ? `<button class="icon-btn mic-btn" data-mic type="button" title="Dictate (Ctrl+Space)" aria-label="Dictate" aria-pressed="false">${ICON.mic(18)}</button>` : ""}
            <button class="btn btn-primary send-btn" data-send type="button" aria-label="Send" disabled>${ICON.send(16)}</button>
          </div>
          <div class="cmp-hint" data-cmp-hint>${cmpHintHtml()}</div>
        </div>
        <div class="drop-veil" data-drop-veil hidden><div>${ICON.upload(26)}<strong>Drop files to attach</strong><span>Up to 10 MB each · saved in the vault</span></div></div>
      </section>
      <aside class="card chat-side" data-stagger>
        <div class="card-head">${ICON.team(16)}<h2>Team</h2><span class="sub" data-online-count>${onlineCountText()}</span></div>
        <div class="card-body" data-region="chatpeople">${chatPeopleRegion()}</div>
      </aside>
    </div>`;
}
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
function cmpHintHtml() {
  const send = prefs().enterSend ? `<kbd>Enter</kbd> to send · <kbd>Shift</kbd>+<kbd>Enter</kbd> new line` : `<kbd>${isMac ? "⌘" : "Ctrl"}</kbd>+<kbd>Enter</kbd> to send · <kbd>Enter</kbd> new line`;
  return `${send}${SpeechRec ? ` · <kbd>Ctrl</kbd>+<kbd>Space</kbd> to dictate` : ""} · drop files to attach`;
}
const nearBottom = (log) => log.scrollHeight - log.scrollTop - log.clientHeight < 90;
function renderChatLog(forceBottom = false) {
  const log = $("[data-chat-log]");
  if (!log) return;
  const stick = forceBottom || nearBottom(log);
  const prevTop = log.scrollTop;
  const lastBefore = log.dataset.lastId || "";
  log.innerHTML = chatLogInner();
  const last = S.messages[S.messages.length - 1];
  log.dataset.lastId = last ? last.id : "";
  if (stick) log.scrollTop = log.scrollHeight;
  else {
    log.scrollTop = prevTop;
    const jump = $("[data-jump]");
    if (jump && last && last.id !== lastBefore && last.sender_id !== S.profile.id) jump.hidden = false;
  }
  markChatSeen();
}
function leaveChatView() { stopDict(); stopTyping(); closeReactPicker(); const i = $("[data-chat-input]"); if (i) S.drafts = i.value; }

function bindChat(content) {
  const log = $("[data-chat-log]", content);
  const input = $("[data-chat-input]", content);
  const ghost = $("[data-ghost]", content);
  const sendBtn = $("[data-send]", content);
  const card = $("[data-chat-card]", content);
  log.dataset.lastId = S.messages.length ? S.messages[S.messages.length - 1].id : "";
  requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
  markChatSeen();
  if (S.drafts) { input.value = S.drafts; S.drafts = ""; }
  renderTray(); renderTyping(); autosize();
  if (window.matchMedia("(pointer: fine)").matches) setTimeout(() => input.focus({ preventScroll: true }), 80);

  input.addEventListener("input", () => { autosize(); if (input.value.trim()) pingTyping(); else stopTyping(); });
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
    if (prefs().enterSend) { if (!e.shiftKey) { e.preventDefault(); sendChat(); } }
    else if (e.ctrlKey || e.metaKey) { e.preventDefault(); sendChat(); }
  });
  sendBtn.addEventListener("click", () => { sendChat(); input.focus(); });
  const mic = $("[data-mic]", content);
  if (mic) mic.addEventListener("click", () => (D.on ? stopDict() : startDict()));
  $("[data-attach-input]", content).addEventListener("change", (e) => { const fs = [...(e.target.files || [])]; e.target.value = ""; addPendingFiles(fs); });
  $("[data-att-tray]", content).addEventListener("click", (e) => {
    const b = e.target.closest("[data-att-rm]"); if (!b) return;
    S.pendingFiles.splice(Number(b.dataset.attRm), 1); renderTray(); autosize();
  });
  log.addEventListener("scroll", () => { if (nearBottom(log)) { const j = $("[data-jump]"); if (j) j.hidden = true; } });
  $("[data-jump]", content).addEventListener("click", (e) => { e.currentTarget.hidden = true; log.scrollTo({ top: log.scrollHeight, behavior: reduced() ? "auto" : "smooth" }); });

  // Drag and drop anywhere on the chat card.
  let depth = 0;
  const veil = $("[data-drop-veil]", content);
  const hasFiles = (e) => !!e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  card.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; veil.hidden = false; });
  card.addEventListener("dragover", (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
  card.addEventListener("dragleave", () => { depth = Math.max(0, depth - 1); if (!depth) veil.hidden = true; });
  card.addEventListener("drop", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); depth = 0; veil.hidden = true;
    addPendingFiles([...(e.dataTransfer.files || [])]);
  });

  // Long-press a message on touch screens to react.
  let lp = null;
  log.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    const msg = e.target.closest(".msg[data-mid]");
    if (!msg || msg.classList.contains("pending") || msg.classList.contains("failed") || e.target.closest("button, a, .file-card")) return;
    lp = { x: e.clientX, y: e.clientY, fired: false, t: setTimeout(() => { lp.fired = true; msg.classList.add("pressed"); if (navigator.vibrate) navigator.vibrate(8); openReactPicker(msg.dataset.mid, msg); }, 450) };
  });
  log.addEventListener("pointermove", (e) => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) { clearTimeout(lp.t); lp = null; } });
  const endLp = () => { if (lp) { clearTimeout(lp.t); setTimeout(() => $$(".msg.pressed").forEach((m) => m.classList.remove("pressed")), 150); lp = null; } };
  log.addEventListener("pointerup", endLp);
  log.addEventListener("pointercancel", endLp);
  log.addEventListener("contextmenu", (e) => { if (e.target.closest(".msg") && (lp || matchMedia("(pointer: coarse)").matches)) e.preventDefault(); });

  function autosize() {
    input.style.height = "auto";
    input.style.height = Math.min(Math.max(input.scrollHeight, ghost.scrollHeight), 160) + "px";
    sendBtn.disabled = !input.value.trim() && !S.pendingFiles.length;
  }
  chatUi.autosize = autosize;
  chatUi.setGhost = (interim) => {
    ghost.textContent = "";
    ghost.parentNode.classList.toggle("has-ghost", !!interim);
    if (interim) { ghost.appendChild(document.createTextNode(input.value)); const em = document.createElement("em"); em.textContent = interim; ghost.appendChild(em); }
    autosize();
  };
}
const chatUi = { autosize() {}, setGhost() {} };

function renderTray() {
  const tray = $("[data-att-tray]");
  if (!tray) return;
  tray.innerHTML = S.pendingFiles.map((f, i) => `<span class="att-chip">${fileIcon(f)}<span class="att-name" title="${esc(f.name)}">${esc(f.name)}</span><span class="att-size">${fmtSize(f.size)}</span><button class="icon-btn" data-att-rm="${i}" aria-label="Remove ${esc(f.name)}">${ICON.x(13)}</button></span>`).join("");
  chatUi.autosize();
}
function vaultUsed() { return S.files.reduce((a, f) => a + (Number(f.size) || 0), 0); }
function addPendingFiles(list) {
  if (S.chatReady === false) return toast("The file vault isn't set up yet.", "err");
  let added = 0;
  for (const f of list) {
    if (!f || !f.name) continue;
    if (f.size > VAULT_MAX_BYTES) { toast(`“${f.name}” is over 10 MB, so it wasn't attached.`, "err"); continue; }
    if (!f.size) { toast(`“${f.name}” is empty.`, "err"); continue; }
    if (S.pendingFiles.length >= VAULT_FILES_PER_MESSAGE) { toast(`Up to ${VAULT_FILES_PER_MESSAGE} files per message.`, "err"); break; }
    const queued = S.pendingFiles.reduce((a, x) => a + x.size, 0);
    if (vaultUsed() + queued + f.size > VAULT_TOTAL_BYTES * 0.95) { toast("The team vault is nearly full. Ask the admin to clear out old files.", "err"); break; }
    S.pendingFiles.push(f); added++;
  }
  if (added) { renderTray(); const i = $("[data-chat-input]"); if (i) i.focus(); }
}

/* ---------- Sending ---------- */
let tmpN = 0;
async function sendChat() {
  const input = $("[data-chat-input]");
  if (!input) return;
  if (D.on) stopDict();
  if (S.chatReady === false) return toast("Chat isn't set up yet.", "err");
  const body = input.value.replace(/^\s*\n/, "").replace(/\s+$/, "");
  const files = S.pendingFiles.slice();
  if (!body.trim() && !files.length) return;
  if (body.length > 4000) return toast("That message is too long (4000 characters max).", "err");
  input.value = ""; S.pendingFiles = []; renderTray(); chatUi.setGhost(""); stopTyping();
  const o = { tempId: `tmp-${Date.now()}-${tmpN++}`, body: body.trim() ? body : "", created_at: new Date().toISOString(), files: files.map((f) => ({ name: f.name, size: f.size })), raw: files };
  S.outbox.push(o);
  renderChatLog(true);
  await deliver(o);
}
async function deliver(o) {
  o.failed = false;
  try {
    const row = await S.backend.sendMessage(o.body);
    o.serverId = row.id;
    if (!S.messages.some((m) => m.id === row.id)) S.messages.push(row);
    S.messages.sort((a, b) => ts(a.created_at) - ts(b.created_at));
    S.outbox = S.outbox.filter((x) => x !== o);
    if (o.raw.length) S.uploading.set(row.id, o.raw.map((f, i) => ({ key: i, name: f.name, size: f.size })));
    renderChatLog(true);
    for (let i = 0; i < o.raw.length; i++) {
      const f = o.raw[i];
      try {
        const fr = await S.backend.uploadVaultFile(f, { messageId: row.id });
        if (fr && !S.files.some((x) => x.id === fr.id)) S.files.unshift(fr);
      } catch (err) {
        toast(`Couldn't upload “${f.name}”: ${err.message}`, "err");
      }
      const left = (S.uploading.get(row.id) || []).filter((u) => u.key !== i);
      if (left.length) S.uploading.set(row.id, left); else S.uploading.delete(row.id);
      renderChatLog();
    }
    if (o.raw.length) refreshChromeCounts();
  } catch (err) {
    o.failed = true;
    toast(err.message || "Message not sent", "err");
    renderChatLog();
  }
}

/* ---------- Reactions ---------- */
let pickerEl = null;
function closeReactPicker() {
  if (!pickerEl) return;
  document.removeEventListener("pointerdown", outsidePicker, true);
  window.removeEventListener("resize", closeReactPicker);
  const el = pickerEl; pickerEl = null;
  $$(".msg.picking").forEach((m) => m.classList.remove("picking"));
  el.remove();
}
function outsidePicker(e) { if (pickerEl && !pickerEl.contains(e.target) && !e.target.closest("[data-react-open]")) closeReactPicker(); }
function openReactPicker(mid, anchor) {
  if (pickerEl && pickerEl.dataset.mid === mid) return closeReactPicker();
  closeReactPicker();
  const mine = new Set(S.reactions.filter((r) => r.message_id === mid && r.user_id === S.profile.id).map((r) => r.emoji));
  const el = document.createElement("div");
  el.className = "rx-picker"; el.dataset.mid = mid; el.setAttribute("role", "menu"); el.setAttribute("aria-label", "Add a reaction");
  el.innerHTML = REACTIONS.map((e) => `<button role="menuitemcheckbox" aria-checked="${mine.has(e)}" class="${mine.has(e) ? "on" : ""}" data-pick="${e}" aria-label="React with ${e}">${e}</button>`).join("");
  document.body.appendChild(el);
  pickerEl = el;
  const msgEl = anchor.closest(".msg"); if (msgEl) msgEl.classList.add("picking");
  const r = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  let left = Math.min(window.innerWidth - w - 8, Math.max(8, (anchor.matches(".msg") ? r.left + 56 : r.right - w)));
  let top = r.top - h - 6;
  if (top < 70) top = r.bottom + 6;
  el.style.left = left + "px"; el.style.top = top + "px";
  if (!reduced()) el.animate([{ opacity: 0, transform: "translateY(4px) scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 160, easing: EASE });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pick]"); if (!b) return;
    closeReactPicker();
    toggleReaction(mid, b.dataset.pick);
  });
  el.addEventListener("keydown", (e) => { if (e.key === "Escape") closeReactPicker(); });
  setTimeout(() => { document.addEventListener("pointerdown", outsidePicker, true); window.addEventListener("resize", closeReactPicker); }, 0);
  const first = $("button", el); if (first && !matchMedia("(pointer: coarse)").matches) first.focus({ preventScroll: true });
}
async function toggleReaction(mid, emoji) {
  const myId = S.profile.id;
  const i = S.reactions.findIndex((r) => r.message_id === mid && r.user_id === myId && r.emoji === emoji);
  const before = S.reactions.slice();
  if (i >= 0) S.reactions.splice(i, 1);
  else S.reactions.push({ id: "tmp-" + Date.now(), message_id: mid, user_id: myId, emoji, created_at: new Date().toISOString() });
  renderChatLog();
  const chip = $(`.msg[data-mid="${CSS.escape(mid)}"] .rx[data-rx="${CSS.escape(emoji)}"]`);
  if (chip && i < 0 && !reduced()) chip.animate([{ transform: "scale(.7)" }, { transform: "scale(1.15)" }, { transform: "none" }], { duration: 320, easing: EASE });
  try { await S.backend.toggleReaction(mid, emoji); }
  catch (err) { S.reactions = before; renderChatLog(); toast(err.message || "Couldn't react", "err"); }
}

/* ---------- Dictation (Web Speech API, same approach as Frost) ---------- */
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const D = { rec: null, on: false, base: "", lastInt: "", wantStop: false };
function dictInput() { return $("[data-chat-input]"); }
function setDictBase() { const i = dictInput(); D.base = i ? i.value : ""; if (D.base && !/\s$/.test(D.base)) D.base += " "; }
function dictUi(on) {
  const mic = $("[data-mic]"), pill = $("[data-dict-pill]");
  if (mic) { mic.classList.toggle("on", on); mic.setAttribute("aria-pressed", String(on)); }
  if (pill) pill.hidden = !on;
}
function startDict() {
  if (!SpeechRec || D.on || S.view !== "chat") return;
  const input = dictInput(); if (!input) return;
  D.on = true; D.wantStop = false; D.lastInt = ""; setDictBase();
  try { D.rec = new SpeechRec(); } catch (_) { D.on = false; toast("Dictation isn't available in this browser.", "err"); return; }
  D.rec.continuous = true; D.rec.interimResults = true; D.rec.lang = navigator.language || "en-US";
  D.rec.onresult = (e) => {
    const inp = dictInput(); if (!inp) return;
    let fin = "", int = "";
    for (let i = 0; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else int += r[0].transcript; }
    inp.value = D.base + fin.replace(/^\s+/, "");
    int = int.replace(/^\s+/, "");
    if (int && inp.value && !/\s$/.test(inp.value)) int = " " + int;
    D.lastInt = int;
    chatUi.setGhost(int);
    inp.scrollTop = inp.scrollHeight;
    if (fin || int) pingTyping();
  };
  D.rec.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") { D.wantStop = true; toast("Microphone access is blocked, so dictation can't listen.", "err"); }
    else if (e.error === "network") { D.wantStop = true; toast("Dictation needs an internet connection.", "err"); }
    else if (e.error === "audio-capture") { D.wantStop = true; toast("No microphone found for dictation.", "err"); }
  };
  // Chrome ends a session after a pause; restart until the user stops it.
  D.rec.onend = () => { if (D.on && !D.wantStop) { setDictBase(); D.lastInt = ""; try { D.rec.start(); return; } catch (_) {} } finishDict(); };
  try { D.rec.start(); } catch (_) { D.on = false; D.rec = null; return; }
  dictUi(true);
  input.focus();
}
function stopDict() {
  if (!D.on) return;
  D.wantStop = true;
  try { D.rec.stop(); } catch (_) { finishDict(); }
  setTimeout(() => { if (D.on) finishDict(); }, 1500);
}
function finishDict() {
  if (!D.on && !D.rec) return;
  D.on = false;
  if (D.rec) { D.rec.onend = D.rec.onresult = D.rec.onerror = null; try { D.rec.abort(); } catch (_) {} }
  D.rec = null;
  const inp = dictInput();
  if (D.lastInt && inp) inp.value += D.lastInt;
  D.lastInt = "";
  chatUi.setGhost("");
  dictUi(false);
  if (inp) inp.focus();
}
document.addEventListener("keydown", (e) => {
  if (S.view !== "chat" || !$("[data-chat-input]")) return;
  if (e.code === "Space" && e.ctrlKey) { e.preventDefault(); if (!e.repeat) (D.on ? stopDict() : startDict()); return; }
  if (e.key === "Escape" && D.on) { stopDict(); }
});
window.addEventListener("blur", () => { if (S.view === "chat") stopTyping(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) markChatSeen(); });

/* ---------- Vault view ---------- */
function vreqsRegion() {
  const pend = S.vreqs.filter((r) => r.status === "pending").sort((a, b) => ts(a.created_at) - ts(b.created_at));
  if (!pend.length) return `<div class="empty">${ICON.check(26)}No pending requests</div>`;
  return pend.map((r) => {
    const f = S.files.find((x) => x.id === r.file_id);
    const p = profileById(r.requester_id);
    return `<div class="vreq" data-rid="${esc(r.id)}">
      ${avatar(nameOf(r.requester_id), "", p && p.avatar_url, r.requester_id)}
      <div class="vreq-info"><strong>${esc(nameOf(r.requester_id))}</strong><span>wants ${f ? `<b>${esc(f.name)}</b> · ${fmtSize(f.size)} from ${esc(firstName(nameOf(f.uploader_id)))}` : "a deleted file"} · ${timeAgo(r.created_at)}</span></div>
      <div class="vreq-act">
        <button class="btn btn-sm btn-primary" data-vdecide="once" data-rid="${esc(r.id)}">Approve one-time</button>
        <button class="btn btn-sm" data-vdecide="permanent" data-rid="${esc(r.id)}">Approve permanent</button>
        <button class="btn btn-sm btn-ghost btn-danger" data-vdecide="deny" data-rid="${esc(r.id)}">Deny</button>
      </div>
    </div>`;
  }).join("");
}
function vfilesRegion() {
  if (S.chatReady === false) return `<div class="empty">${ICON.vault(26)}<div><strong style="color:var(--text)">The vault isn't switched on yet</strong></div><div>${isAdmin() ? "Run chat.sql in the Supabase SQL editor, then reload Torque." : "The team admin is still setting it up."}</div></div>`;
  if (!S.files.length) return `<div class="empty">${ICON.vault(26)}<div><strong style="color:var(--text)">No files yet</strong></div><div>Attach a file in Chat or upload one here.</div></div>`;
  return `<div class="table-wrap"><table class="tbl tbl-stack vtbl"><thead><tr><th>File</th><th class="hide-m">Size</th><th>Uploaded by</th><th class="hide-m">Date</th><th>Status</th><th></th></tr></thead><tbody>
    ${S.files.map((f) => {
      const a = fileAccess(f);
      const up = profileById(f.uploader_id);
      return `<tr data-fid="${esc(f.id)}">
        <td class="title-cell"><span class="vfile">${fileIcon(f)}<span class="vname" title="${esc(f.name)}">${esc(f.name)}</span></span></td>
        <td class="hide-m nowrap">${fmtSize(f.size)}</td>
        <td><span class="vby">${avatar(nameOf(f.uploader_id), "avatar-sm", up && up.avatar_url, f.uploader_id)}${esc(firstName(nameOf(f.uploader_id)))}</span></td>
        <td class="hide-m nowrap">${new Date(f.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</td>
        <td>${accessChip(a)}</td>
        <td><div class="row-actions vrow-act">${accessButton(f, a)}${isAdmin() ? `<button class="icon-btn" data-vdel="${esc(f.id)}" aria-label="Delete ${esc(f.name)}" title="Delete file" style="color:var(--danger)">${ICON.trash(15)}</button>` : ""}</div></td>
      </tr>`;
    }).join("")}</tbody></table></div>`;
}
function grantActive(g) { return g.kind === "permanent" || !g.used_at || Date.now() - ts(g.used_at) < ONCE_WINDOW_MS; }
function vgrantsRegion() {
  const list = S.vgrants.filter(grantActive).sort((a, b) => ts(b.created_at) - ts(a.created_at));
  if (!list.length) return `<div class="empty" style="padding:14px">No one has been given access yet</div>`;
  return list.map((g) => {
    const f = S.files.find((x) => x.id === g.file_id);
    const p = profileById(g.user_id);
    const kind = g.kind === "permanent" ? `<span class="chip acc-chip acc-open">Permanent</span>` : g.used_at ? `<span class="chip acc-chip acc-none">One-time · used ${timeAgo(g.used_at)}</span>` : `<span class="chip acc-chip acc-once">One-time · unused</span>`;
    return `<div class="vgrant" data-gid="${esc(g.id)}">${avatar(nameOf(g.user_id), "avatar-sm", p && p.avatar_url, g.user_id)}<div class="vreq-info"><strong>${esc(nameOf(g.user_id))}</strong><span>${f ? esc(f.name) : "Deleted file"}</span></div>${kind}<button class="btn btn-sm btn-ghost btn-danger" data-vrevoke="${esc(g.id)}">Revoke</button></div>`;
  }).join("");
}
function vmineRegion() {
  const mine = S.vreqs.filter((r) => r.requester_id === S.profile.id).sort((a, b) => ts(b.created_at) - ts(a.created_at)).slice(0, 12);
  if (!mine.length) return `<div class="empty" style="padding:14px">You haven't asked for any files yet</div>`;
  return mine.map((r) => {
    const f = S.files.find((x) => x.id === r.file_id);
    const st = r.status === "pending" ? `<span class="chip acc-chip acc-pending">Pending</span>` : r.status === "approved" ? `<span class="chip acc-chip acc-open">Approved</span>` : `<span class="chip acc-chip acc-none">Denied</span>`;
    return `<div class="vgrant"><span class="file-ico-sm">${ICON.file(16)}</span><div class="vreq-info"><strong>${f ? esc(f.name) : "Deleted file"}</strong><span>Asked ${timeAgo(r.created_at)}</span></div>${st}</div>`;
  }).join("");
}
function vusageText() { return `${fmtSize(vaultUsed())} of 1 GB used · ${S.files.length} file${S.files.length === 1 ? "" : "s"}`; }
Object.assign(REGIONS, { vreqs: vreqsRegion, vfiles: vfilesRegion, vgrants: vgrantsRegion, vmine: vmineRegion, vusage: vusageText, vpendchip: () => { const n = S.vreqs.filter((r) => r.status === "pending").length; return n ? `<span class="chip status-chip status-pending">${n} pending</span>` : ""; } });
function vaultHtml() {
  const pend = S.vreqs.filter((r) => r.status === "pending").length;
  return `
    <div class="vault-grid">
      ${isAdmin() ? `<section class="card" data-stagger><div class="card-head">${ICON.bell(16)}<h2>Access requests</h2><span data-region="vpendchip">${pend ? `<span class="chip status-chip status-pending">${pend} pending</span>` : ""}</span></div><div class="card-body" data-region="vreqs">${vreqsRegion()}</div></section>` : ""}
      <section class="card" data-stagger>
        <div class="card-head">${ICON.vault(16)}<h2>Files</h2><span class="sub" data-region="vusage">${vusageText()}</span>
          <div class="right"><label class="btn btn-sm btn-primary vup-btn">${ICON.upload(14)} Upload<input type="file" multiple hidden data-vault-upload></label></div></div>
        <div class="card-body" data-region="vfiles">${vfilesRegion()}</div>
      </section>
      ${isAdmin()
        ? `<section class="card" data-stagger><div class="card-head">${ICON.lock(16)}<h2>Who has access</h2><span class="sub">One-time access lasts for a single download</span></div><div class="card-body" data-region="vgrants">${vgrantsRegion()}</div></section>`
        : `<section class="card" data-stagger><div class="card-head">${ICON.lock(16)}<h2>My requests</h2><span class="sub">The admin approves access to files you didn't upload</span></div><div class="card-body" data-region="vmine">${vmineRegion()}</div></section>`}
    </div>`;
}
async function vaultUploadFiles(files) {
  if (S.chatReady === false) return toast("The file vault isn't set up yet.", "err");
  for (const f of files) {
    if (f.size > VAULT_MAX_BYTES) { toast(`“${f.name}” is over 10 MB.`, "err"); continue; }
    if (vaultUsed() + f.size > VAULT_TOTAL_BYTES * 0.95) { toast("The team vault is nearly full.", "err"); break; }
    try {
      toast(`Uploading “${f.name}”…`);
      const row = await S.backend.uploadVaultFile(f, {});
      if (row && !S.files.some((x) => x.id === row.id)) S.files.unshift(row);
      toast(`Uploaded “${f.name}”`);
      afterDataChange();
    } catch (err) { toast(err.message, "err"); }
  }
}
function triggerDownload(url, name) {
  const a = document.createElement("a");
  a.href = url; a.download = name || "file"; a.rel = "noopener"; a.style.display = "none";
  document.body.appendChild(a); a.click(); a.remove();
}
async function openVaultFileFlow(id, btn) {
  const f = S.files.find((x) => x.id === id);
  if (!f) return;
  const wasOnce = fileAccess(f).state === "once";
  setBusy(btn, true);
  try {
    const r = await S.backend.openVaultFile(id);
    triggerDownload(r.url, r.name);
    if (r.revoke) setTimeout(() => URL.revokeObjectURL(r.url), 60000);
    if (wasOnce) {
      const g = S.vgrants.filter((x) => x.file_id === id && x.user_id === S.profile.id && x.kind === "once" && !x.used_at).sort((a, b) => ts(a.created_at) - ts(b.created_at))[0];
      if (g) g.used_at = new Date().toISOString();
      toast("Downloading. Your one-time access is now used.");
    } else toast(`Downloading “${f.name}”`);
    afterChatVaultChange();
  } catch (err) {
    toast(err.message || "Couldn't open that file", "err");
    scheduleChatRefetch(0);
  } finally { setBusy(btn, false); }
}
function afterChatVaultChange() { refreshChromeCounts(); refreshRegions(); if (S.view === "chat") renderChatLog(); }
function onChatVaultClick(e) {
  const t = e.target;
  const rx = t.closest("[data-rx]");
  if (rx) { toggleReaction(rx.dataset.rxMid, rx.dataset.rx); return true; }
  const ro = t.closest("[data-react-open]");
  if (ro) { openReactPicker(ro.dataset.reactOpen, ro); return true; }
  const retry = t.closest("[data-retry]");
  if (retry) { const o = S.outbox.find((x) => x.tempId === retry.dataset.retry); if (o) { o.failed = false; renderChatLog(); deliver(o); } return true; }
  const discard = t.closest("[data-discard]");
  if (discard) { S.outbox = S.outbox.filter((x) => x.tempId !== discard.dataset.discard); renderChatLog(); return true; }
  const md = t.closest("[data-mdel]");
  if (md) {
    (async () => {
      if (!(await confirmDialog("Delete message?", "It will be removed for everyone. Attached files stay in the vault.", "Delete", true))) return;
      try { await S.backend.deleteMessage(md.dataset.mdel); S.messages = S.messages.filter((m) => m.id !== md.dataset.mdel); S.files.forEach((f) => { if (f.message_id === md.dataset.mdel) f.message_id = null; }); renderChatLog(); toast("Message deleted"); }
      catch (err) { toast(err.message, "err"); }
    })();
    return true;
  }
  const vo = t.closest("[data-vopen]");
  if (vo) { openVaultFileFlow(vo.dataset.vopen, vo); return true; }
  const vr = t.closest("[data-vreq]");
  if (vr) {
    (async () => {
      setBusy(vr, true);
      try {
        const row = await S.backend.requestVaultAccess(vr.dataset.vreq);
        if (row && !S.vreqs.some((x) => x.id === row.id)) S.vreqs.unshift(row);
        toast("Request sent to the admin");
        afterChatVaultChange();
      } catch (err) { setBusy(vr, false); toast(err.message, "err"); scheduleChatRefetch(0); }
    })();
    return true;
  }
  const vc = t.closest("[data-vcancel]");
  if (vc) {
    (async () => {
      try { await S.backend.cancelVaultRequest(vc.dataset.vcancel); S.vreqs = S.vreqs.filter((x) => x.id !== vc.dataset.vcancel); toast("Request cancelled"); afterChatVaultChange(); }
      catch (err) { toast(err.message, "err"); }
    })();
    return true;
  }
  const vd = t.closest("[data-vdecide]");
  if (vd) {
    (async () => {
      const r = S.vreqs.find((x) => x.id === vd.dataset.rid);
      const decision = vd.dataset.vdecide;
      const row = vd.closest(".vreq");
      $$("button", row).forEach((b) => (b.disabled = true));
      try {
        await S.backend.decideVaultRequest(vd.dataset.rid, decision);
        if (r) r.status = decision === "deny" ? "denied" : "approved";
        const who = r ? firstName(nameOf(r.requester_id)) : "them";
        toast(decision === "deny" ? `Denied ${who}'s request` : decision === "once" ? `${who} can download it once` : `${who} can open it any time`);
        await loadChat();
        animateOut(row, afterChatVaultChange);
      } catch (err) { $$("button", row).forEach((b) => (b.disabled = false)); toast(err.message, "err"); }
    })();
    return true;
  }
  const rv = t.closest("[data-vrevoke]");
  if (rv) {
    (async () => {
      const g = S.vgrants.find((x) => x.id === rv.dataset.vrevoke);
      if (!(await confirmDialog("Revoke access?", `${g ? firstName(nameOf(g.user_id)) : "They"} won't be able to download this file until you approve a new request.`, "Revoke", true))) return;
      try { await S.backend.revokeVaultGrant(rv.dataset.vrevoke); S.vgrants = S.vgrants.filter((x) => x.id !== rv.dataset.vrevoke); toast("Access revoked"); afterChatVaultChange(); }
      catch (err) { toast(err.message, "err"); }
    })();
    return true;
  }
  const del = t.closest("[data-vdel]");
  if (del) {
    (async () => {
      const f = S.files.find((x) => x.id === del.dataset.vdel);
      if (!f) return;
      if (!(await confirmDialog("Delete file?", `“${f.name}” will be removed from the vault and from chat for everyone. This can't be undone.`, "Delete", true))) return;
      try {
        await S.backend.deleteVaultFile(f.id);
        S.files = S.files.filter((x) => x.id !== f.id);
        S.vreqs = S.vreqs.filter((x) => x.file_id !== f.id);
        S.vgrants = S.vgrants.filter((x) => x.file_id !== f.id);
        toast("File deleted");
        animateOut(del.closest("tr"), afterChatVaultChange);
      } catch (err) { toast(err.message, "err"); }
    })();
    return true;
  }
  return false;
}

/* ==========================================================
   Preferences (per browser, saved by prefs.js in localStorage)
   ========================================================== */
const START_PAGES = ["home", "chat", "vault", "calc"];
const startView = () => (START_PAGES.includes(prefs().startPage) ? prefs().startPage : "home");
const ACCENTS = [["blue", "Blue", "#2563eb"], ["teal", "Teal", "#0d9488"], ["violet", "Violet", "#7c3aed"], ["orange", "Orange", "#ea580c"], ["green", "Green", "#16a34a"]];
const accentName = () => (ACCENTS.find((a) => a[0] === prefs().accent) || ACCENTS[0])[1].toLowerCase();
let prefsModal = null; // { el, sync } while the Preferences modal is open

function prefSeg(key, opts, label) {
  const v = prefs()[key];
  return `<div class="pseg" role="radiogroup" aria-label="${esc(label)}" data-pref="${key}">${opts.map(([val, text]) => `<button type="button" role="radio" data-val="${esc(val)}" class="${v === val ? "on" : ""}" aria-checked="${v === val}">${text}</button>`).join("")}</div>`;
}
function prefSwitch(key, label) {
  const on = !!prefs()[key];
  return `<button type="button" class="pswitch${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(label)}" data-pref-bool="${key}"><span class="pswitch-knob"></span></button>`;
}
function prefRow(title, desc, control, extra = "") {
  return `<div class="prefs-row"${extra}><div class="pl"><strong>${title}</strong>${desc ? `<span>${desc}</span>` : ""}</div><div class="pc">${control}</div></div>`;
}
function prefsPreviewHtml() {
  const mine = S.profile ? displayName(S.profile) : "You";
  const other = S.profiles.find((p) => S.profile && p.id !== S.profile.id && p.status === "approved");
  const otherName = other ? displayName(other) : "Teammate";
  const d = new Date(); d.setHours(15, 42, 0, 0);
  const t1 = d.toISOString(); d.setMinutes(44); const t2 = d.toISOString(); d.setMinutes(45); const t3 = d.toISOString();
  const row = (isMine, name, url, iso, text, grouped) => `<div class="msg${grouped ? " grouped" : ""}${isMine ? " mine" : ""}">
      <div class="msg-gutter">${grouped ? `<time class="msg-hovertime">${clockTime(iso)}</time>` : avatar(name, "", url)}</div>
      <div class="msg-main">${grouped ? "" : `<div class="msg-head"><strong>${esc(isMine ? firstName(name) : firstName(name))}</strong><time>${clockTime(iso)}</time></div>`}<div class="msg-body">${esc(text)}</div>${grouped ? `<time class="msg-stamp">${clockTime(iso)}</time>` : ""}</div>
    </div>`;
  return row(false, otherName, other && other.avatar_url, t1, "Can someone check the intake wiring before practice?", false)
    + row(true, mine, S.profile && S.profile.avatar_url, t2, "On it. I'll bring the spare motor too.", false)
    + row(true, mine, S.profile && S.profile.avatar_url, t3, "Auton fix is pushed 👍", true);
}
function prefsBodyHtml() {
  const P = prefs();
  const an = accentName();
  const osRm = osReducedMotion();
  return `
  <div class="prefs" data-prefs>
    <p class="prefs-intro">Saved in this browser only. Changes apply right away.</p>
    <section class="prefs-group" aria-labelledby="pg-msg">
      <h4 id="pg-msg">${ICON.chat(14)} Messages</h4>
      ${prefRow("Bubble colors", "", prefSeg("msgColor", [["mine-gray", `Mine gray, others ${an}`], ["mine-blue", `Mine ${an}, others gray`]], "Bubble colors"))}
      ${prefRow("My messages side", "Everyone else's go on the other side", prefSeg("msgSide", [["left", "Left"], ["right", "Right"]], "My messages side"))}
      <div class="prefs-preview chat-log" data-prefs-preview aria-hidden="true">${prefsPreviewHtml()}</div>
      ${prefRow("Density", "", prefSeg("density", [["comfortable", "Comfortable"], ["compact", "Compact"]], "Density"))}
      ${prefRow("Timestamps", "For follow-up messages in a row", prefSeg("timestamps", [["hover", "On hover"], ["always", "Always"]], "Timestamps"))}
      ${prefRow("Show avatars", "", prefSwitch("avatars", "Show avatars"))}
      ${prefRow("Enter to send", `<span data-enter-desc>${P.enterSend ? "Shift+Enter adds a new line" : `Off: ${isMac ? "⌘" : "Ctrl"}+Enter sends, Enter adds a new line`}</span>`, prefSwitch("enterSend", "Enter to send"))}
    </section>
    <section class="prefs-group" aria-labelledby="pg-look">
      <h4 id="pg-look">${ICON.home(14)} Layout &amp; appearance</h4>
      ${prefRow("Theme", "", prefSeg("theme", [["system", "System"], ["light", "Light"], ["dark", "Dark"]], "Theme"))}
      ${prefRow("Text size", "", prefSeg("textSize", [["small", "Small"], ["default", "Default"], ["large", "Large"]], "Text size"))}
      ${prefRow("Accent color", "", `<div class="pseg pswatches" role="radiogroup" aria-label="Accent color" data-pref="accent">${ACCENTS.map(([val, label, hex]) => `<button type="button" role="radio" data-val="${val}" class="${P.accent === val ? "on" : ""}" aria-checked="${P.accent === val}" title="${label}" aria-label="${label}"><span class="sw" style="background:${hex}"></span></button>`).join("")}</div>`)}
      ${prefRow("Reduce motion", osRm ? "Already on in your device settings, so motion stays calm" : "Your device setting is always respected too", prefSwitch("reduceMotion", "Reduce motion"))}
      ${prefRow("Play opening intro", "The “Welcome back” animation after sign-in", prefSwitch("intro", "Play opening intro"))}
      ${prefRow("Start page", "Where Torque opens", prefSeg("startPage", [["home", "Home"], ["chat", "Chat"], ["vault", "Vault"], ["calc", "Calculator"]], "Start page"))}
      ${prefRow("Collapsed sidebar", "Icons only, on wide screens", prefSwitch("sidebarCollapsed", "Collapsed sidebar"), ` data-desktop-only`)}
      ${prefRow("Home: show Upcoming panel", "", prefSwitch("showUpcoming", "Show Upcoming panel"))}
      ${prefRow("Time format", "", prefSeg("timeFormat", [["12h", "12-hour"], ["24h", "24-hour"]], "Time format"))}
      ${prefRow("Calculator units", "", prefSeg("units", [["in", "in"], ["mm", "mm"]], "Calculator units"))}
    </section>
    <div class="prefs-foot">
      <button type="button" class="btn btn-ghost" data-prefs-reset>Reset to defaults</button>
      <button type="button" class="btn" data-close>Done</button>
    </div>
  </div>`;
}
function syncPrefsModal(changed = []) {
  if (!prefsModal || !prefsModal.el.isConnected) { prefsModal = null; return; }
  const m = prefsModal.el, P = prefs();
  $$("[data-pref]", m).forEach((g) => $$("button[data-val]", g).forEach((b) => { const on = P[g.dataset.pref] === b.dataset.val; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); }));
  $$("[data-pref-bool]", m).forEach((b) => { const on = !!P[b.dataset.prefBool]; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
  if (changed.includes("accent")) {
    const an = accentName();
    const bc = $('[data-pref="msgColor"]', m);
    if (bc) { $('[data-val="mine-gray"]', bc).textContent = `Mine gray, others ${an}`; $('[data-val="mine-blue"]', bc).textContent = `Mine ${an}, others gray`; }
  }
  const ed = $("[data-enter-desc]", m);
  if (ed) ed.textContent = P.enterSend ? "Shift+Enter adds a new line" : `Off: ${isMac ? "⌘" : "Ctrl"}+Enter sends, Enter adds a new line`;
  const pv = $("[data-prefs-preview]", m);
  if (pv && changed.includes("timeFormat")) pv.innerHTML = prefsPreviewHtml();
}
function openPrefs() {
  closeMenu();
  if (prefsModal && prefsModal.el.isConnected) return;
  openModal("Preferences", prefsBodyHtml(), (m) => {
    m.classList.add("modal-prefs");
    m.parentNode.classList.add("prefs-back");
    prefsModal = { el: m };
    m.addEventListener("click", (e) => {
      const seg = e.target.closest("[data-pref] button[data-val]");
      if (seg) return setPref(seg.closest("[data-pref]").dataset.pref, seg.dataset.val);
      const sw = e.target.closest("[data-pref-bool]");
      if (sw) return setPref(sw.dataset.prefBool, !prefs()[sw.dataset.prefBool]);
      if (e.target.closest("[data-prefs-reset]")) { resetPrefs(); toast("Preferences reset to defaults"); }
    });
    // Arrow keys move between options in a segmented control.
    m.addEventListener("keydown", (e) => {
      const b = e.target.closest("[data-pref] button[data-val]");
      if (!b || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      const all = $$("button[data-val]", b.parentNode);
      const n = all[(all.indexOf(b) + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
      e.preventDefault(); n.focus(); n.click();
    });
  });
}
onPrefsChange((changed) => {
  if (changed.includes("theme")) syncThemeChrome();
  if (changed.includes("timeFormat") && S.view === "chat") renderChatLog();
  if (changed.includes("enterSend")) { const h = $("[data-cmp-hint]"); if (h) h.innerHTML = cmpHintHtml(); }
  if (changed.includes("units") && S.calc && S.calc.setUnits) S.calc.setUnits(prefs().units);
  if (changed.some((k) => k === "textSize" || k === "sidebarCollapsed" || k === "density")) {
    requestAnimationFrame(() => {
      $$(".tabs, [data-seg], [data-units]").forEach((el) => moveIndicator(el, el.matches("[data-seg], [data-units]") ? ".seg-ind" : ".tab-ind", false));
      if (S.openTaskId) { const card = $(`.task[data-id="${CSS.escape(S.openTaskId)}"]`); if (card) placeSeg(card, false); }
    });
  }
  syncPrefsModal(changed);
});

window.addEventListener("resize", () => {
  $$(".tabs, [data-seg], [data-units]").forEach((el) => moveIndicator(el, el.matches("[data-seg], [data-units]") ? ".seg-ind" : ".tab-ind", false));
});

boot().catch((err) => {
  console.error(err);
  root().innerHTML = `<div class="boot"><div style="text-align:center"><p style="font-weight:600;color:var(--text)">Torque couldn't start.</p><p>${esc(err.message)}</p></div></div>`;
});
