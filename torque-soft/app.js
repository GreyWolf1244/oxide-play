// Torque — UI
import { createBackend, localDateStr } from "./data.js";
import { playIntro, prefersReducedMotion } from "./intro.js";
import { mountCalculator, moveIndicator, gearRatio, fmtNum } from "./calc.js";
import * as CFG from "./config.js";
const { ADMIN_EMAIL, TEAM_NAME } = CFG;
// Look variant: "tech" (default) or "soft" (plain labels, no gauge ticks). Set LOOK in config.js.
const SOFT = CFG.LOOK === "soft";
const L = (tech, soft) => (SOFT ? soft : tech);
const SL = SOFT ? "" : `<span class="slash">//</span> `;
const cnt = (n, word) => (SOFT ? `${n} ${word.toLowerCase()}` : `${String(n).padStart(2, "0")} ${word}`);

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
  user: (s) => svg('<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>', s),
  eye: (s) => svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', s),
  google: () => '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>',
  chevL: (s) => svg('<path d="m15 18-6-6 6-6"/>', s),
  chevR: (s) => svg('<path d="m9 18 6-6-6-6"/>', s),
  arrowR: (s) => svg('<path d="M5 12h14M13 6l6 6-6 6"/>', s),
  tasks: (s) => svg('<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="m8 12 2.5 2.5L16 9"/>', s),
  spinner: (s = 16) => `<svg class="spin" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.2-8.6"/></svg>`,
};
// Gear-inspired logo mark: an 8-tooth gear with a hub.
const LOGO_MARK = (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10.6 2h2.8l.5 2.4a7.8 7.8 0 0 1 1.9.8l2-1.4 2 2-1.4 2c.3.6.6 1.2.8 1.9l2.4.5v2.8l-2.4.5a7.8 7.8 0 0 1-.8 1.9l1.4 2-2 2-2-1.4c-.6.3-1.2.6-1.9.8l-.5 2.4h-2.8l-.5-2.4a7.8 7.8 0 0 1-1.9-.8l-2 1.4-2-2 1.4-2a7.8 7.8 0 0 1-.8-1.9L2 13.4v-2.8l2.4-.5c.2-.7.5-1.3.8-1.9l-1.4-2 2-2 2 1.4c.6-.3 1.2-.6 1.9-.8z"/><circle cx="12" cy="12" r="3.4" fill="var(--logo-hub, var(--accent))"/><path fill="none" stroke="var(--accent)" stroke-width="1.6" d="M12 12l3-3" opacity=".0"/></svg>`;
const logoHtml = (team = true) => `<span class="logo"><span class="logo-mark">${LOGO_MARK(22)}</span><span class="logo-text"><span class="logo-word">Torque</span>${team ? `<span class="logo-team">${L("SYS · TEAM ", "Team ")}${TEAM_NAME}</span>` : ""}</span></span>`;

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
function avatar(name, cls = "", url = "") {
  let h = 0; for (const c of String(name || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [a, b] = AV[h % AV.length];
  const src = safeImgUrl(url);
  const img = src ? `<img class="av-img" src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode&&this.parentNode.classList.remove('has-img');this.remove()">` : "";
  return `<span class="avatar ${cls}${src ? " has-img" : ""}" style="--av1:${a};--av2:${b}"><span class="av-ini">${esc(initials(name))}</span>${img}</span>`;
}
// Avatar for a profile row (uses its photo when it has one).
const avatarOf = (p, cls = "") => avatar(displayName(p), cls, p && p.avatar_url);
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
function setTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  try { localStorage.setItem("torque-theme", t); } catch (_) {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t === "dark" ? "#0a0f1f" : "#eef2f8";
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
  mini: { drv: 36, dvn: 60, cart: 600 },
  calcTab: null,
};
// Welcome-plate carousel state (Progress / Quick complete).
const CAR = { idx: 0, timer: null, interacted: false, busy: false };
function stopCarousel() { if (CAR.timer) { clearInterval(CAR.timer); CAR.timer = null; } }
const root = () => $("#root");
const isDemo = () => S.backend && S.backend.mode === "demo";
const isAdmin = () => S.profile && S.profile.role === "admin" && S.profile.status === "approved";
const adminView = () => isAdmin() && !S.viewAsId;
const me = () => (S.viewAsId ? S.profiles.find((p) => p.id === S.viewAsId) : S.profile) || S.profile;
const myTasks = () => S.tasks.filter((t) => t.assignee_id === me().id);
const profileName = (id) => { const p = S.profiles.find((x) => x.id === id); return p ? displayName(p) : "Unassigned"; };
const demoPill = () => (isDemo() ? `<span class="pill-demo" title="${esc(S.backend.reason || "Demo mode")}">Demo</span>` : "");

function stopLive() {
  S.timers.forEach(clearInterval); S.timers = [];
  if (S.unsub) { S.unsub(); S.unsub = null; }
  if (S.pollTimer) { clearInterval(S.pollTimer); S.pollTimer = null; }
  if (S.calc) { S.calc.destroy(); S.calc = null; }
  stopCarousel();
}

/* ==========================================================
   Boot & routing
   ========================================================== */
async function boot() {
  root().innerHTML = `<div class="boot">${ICON.spinner(22)}</div>`;
  S.backend = await createBackend();
  if (isDemo()) console.info("[Torque] Demo mode:", S.backend.reason);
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
  const items = [
    { id: "home", label: "Home", icon: ICON.home },
    { id: "tasks", label: "Tasks", icon: ICON.tasks, count: open },
    { id: "calc", label: "Calculator", icon: ICON.calc },
    { id: "events", label: "Events", icon: ICON.cal },
  ];
  if (adminView()) items.push({ id: "team", label: "Team", icon: ICON.team, count: pending, alert: pending > 0 });
  return items;
}
function dockHtml() {
  return `<span class="dock-ind" aria-hidden="true"></span>` + navItems().map((n) => `<button class="dock-btn ${S.view === n.id ? "on" : ""}" data-nav="${n.id}" aria-label="${n.label}" ${S.view === n.id ? 'aria-current="page"' : ""}>${n.icon(21)}<span class="dock-label">${n.label}</span>${n.alert ? `<span class="dock-badge">${n.count}</span>` : ""}<span class="dock-tip" aria-hidden="true">${n.label}</span></button>`).join("");
}
function placeDock(animate) {
  const d = $("[data-dock]");
  if (d) moveIndicator(d, ".dock-ind", animate && !reduced());
}
function notifCount() {
  const changes = S.viewAsId ? 0 : S.changes.size;
  const pend = adminView() ? S.profiles.filter((p) => p.status === "pending").length : 0;
  return changes + pend;
}
const PAGE_META = {
  tasks: [L("// TASKS", "Tasks"), "My tasks", "Everything assigned to you, grouped by when it's due"],
  calc: [L("// CALC", "Tools"), "Calculator", "Quick math and robotics helpers"],
  team: [L("// TEAM", "Team"), "Team", `Manage members and assignments for ${TEAM_NAME}`],
  events: [L("// EVENTS", "Events"), "Events & announcements", "What's coming up for the team"],
};
function topbarHtml() {
  const p = me();
  const n = notifCount();
  return `
    <div class="brand">${logoHtml(true)}</div>
    <div class="topbar-right">
      ${S.viewAsId ? `<span class="chip viewing-chip" title="Viewing as ${esc(firstName(displayName(p)))}">${avatarOf(p, "avatar-xs")}<span class="vc-label"> Viewing as ${esc(firstName(displayName(p)))}</span></span>` : ""}
      ${demoPill()}
      <button class="icon-btn glass-btn" data-theme-toggle aria-label="Toggle theme"><span data-theme-icon>${getTheme() === "dark" ? ICON.sun(17) : ICON.moon(17)}</span></button>
      <div class="menu-wrap" data-bell-wrap>
        <button class="icon-btn glass-btn bell-btn" data-bell aria-haspopup="menu" aria-label="Notifications${n ? ` (${n})` : ""}">${ICON.bell(18)}${n ? `<span class="bell-dot"></span>` : ""}</button>
      </div>
      <div class="menu-wrap" data-avatar-wrap>
        <button class="avatar-btn" data-avatar aria-haspopup="menu" aria-label="Account menu">${avatarOf(S.profile)}<span class="avatar-status"></span></button>
      </div>
    </div>`;
}
function renderShell() {
  root().innerHTML = `
    <div class="shell">
      <header class="topbar" data-topbar>${topbarHtml()}</header>
      <main class="content" data-content></main>
    </div>
    <nav class="dock" data-dock aria-label="Main">${dockHtml()}</nav>`;
  bindChrome();
  requestAnimationFrame(() => placeDock(false));
  // Delegated handlers live on the content element, which is rebuilt with the shell.
  const content = $("[data-content]");
  content.addEventListener("click", onContentClick);
  content.addEventListener("change", onContentChange);
  content.addEventListener("input", onContentInput);
  content.addEventListener("submit", onContentSubmit);
}
function refreshChrome() {
  const tb = $("[data-topbar]");
  if (tb) tb.innerHTML = topbarHtml();
  refreshDock();
}
// Rebuild the dock but glide the indicator from where it was.
function refreshDock() {
  const d = $("[data-dock]");
  if (!d) return;
  const old = $(".dock-ind", d);
  const prev = old ? { w: old.style.width, t: old.style.transform } : null;
  d.innerHTML = dockHtml();
  const ind = $(".dock-ind", d);
  if (prev && prev.w) { ind.style.transition = "none"; ind.style.width = prev.w; ind.style.transform = prev.t; void ind.offsetWidth; ind.style.transition = ""; }
  placeDock(!!(prev && prev.w));
}
let chromeBound = false;
function bindChrome() {
  if (!chromeBound) { root().addEventListener("click", onChromeClick); chromeBound = true; }
  window.onscroll = () => { const tb = $("[data-topbar]"); tb && tb.classList.toggle("scrolled", window.scrollY > 4); };
}
function toggleViewAs() {
  const m = S.profiles.find((p) => p.role === "member" && p.status === "approved");
  if (!m && !S.viewAsId) return;
  S.viewAsId = S.viewAsId ? null : m.id;
  S.openTaskId = null;
  if (S.view === "team") S.view = "home";
  refreshChrome();
  renderView(true);
  toast(S.viewAsId ? `Viewing as ${firstName(displayName(m))}` : "Back to admin view");
}
function onChromeClick(e) {
  if (!e.target.closest(".shell, .dock")) return; // auth/status screens bind their own handlers
  if (e.target.closest(".menu")) return;
  const nav = e.target.closest("[data-nav]");
  if (nav) return switchView(nav.dataset.nav);
  if (e.target.closest("[data-theme-toggle]")) return toggleTheme();
  if (e.target.closest("[data-avatar]")) return toggleMenu();
  if (e.target.closest("[data-bell]")) return toggleBell();
  if (e.target.closest("[data-view-as]")) return toggleViewAs();
}
function openMenuEl(wrap, html, origin = "top right") {
  const el = document.createElement("div");
  el.className = "menu"; el.setAttribute("role", "menu");
  el.style.transformOrigin = origin;
  el.innerHTML = html;
  wrap.appendChild(el);
  el.animate(reduced() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(-6px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 200, easing: EASE });
  setTimeout(() => document.addEventListener("click", outsideMenu), 0);
  return el;
}
function toggleMenu() {
  const wrap = $("[data-avatar-wrap]");
  const existing = $(".menu", wrap);
  closeMenu();
  if (existing) return;
  const el = openMenuEl(wrap, `
    <div class="menu-head"><strong data-menu-name>${esc(displayName(S.profile))}</strong><span>${isAdmin() ? "Admin" : "Member"} · Team ${TEAM_NAME}</span></div>
    <button class="menu-item" data-menu="profile">${ICON.user(16)}<span>Profile</span></button>
    <button class="menu-item" data-menu="theme"><span data-theme-icon>${getTheme() === "dark" ? ICON.sun(16) : ICON.moon(16)}</span><span data-theme-label>${getTheme() === "dark" ? "Light mode" : "Dark mode"}</span></button>
    ${isDemo() && isAdmin() ? `<button class="menu-item" data-menu="viewas" data-view-as-menu>${ICON.eye(16)}<span>${S.viewAsId ? "Exit member view" : "View as member"}</span></button>` : ""}
    <button class="menu-item danger" data-menu="signout">${ICON.out(16)}<span>Sign out</span></button>`);
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-menu]"); if (!b) return;
    e.stopPropagation();
    if (b.dataset.menu === "theme") { toggleTheme(); return; }
    closeMenu();
    if (b.dataset.menu === "viewas") toggleViewAs();
    if (b.dataset.menu === "profile") openNameModal(S.profile.id);
    if (b.dataset.menu === "signout") { stopLive(); await S.backend.signOut(); }
  });
}
function toggleBell() {
  const wrap = $("[data-bell-wrap]");
  const existing = $(".menu", wrap);
  closeMenu();
  if (existing) return;
  const changes = S.viewAsId ? [] : [...S.changes.entries()].map(([id, kind]) => ({ t: S.tasks.find((x) => x.id === id), kind })).filter((x) => x.t);
  const pend = adminView() ? S.profiles.filter((p) => p.status === "pending") : [];
  const rows = [
    ...pend.map((p) => `<button class="menu-item notif" data-notif-go="team">${avatarOf(p, "avatar-xs")}<span class="badge badge-updated">Request</span><span class="notif-t">${esc(displayName(p))} wants to join</span><span class="mono notif-time">${timeAgo(p.created_at)}</span></button>`),
    ...changes.map(({ t, kind }) => `<button class="menu-item notif" data-notif-go="tasks">${adminView() ? avatar(profileName(t.assignee_id), "avatar-xs", profileById(t.assignee_id)?.avatar_url) : ""}<span class="badge badge-${kind}">${kind === "new" ? "New" : "Updated"}</span><span class="notif-t">${esc(t.title)}</span><span class="mono notif-time">${timeAgo(kind === "new" ? t.created_at : t.edited_at)}</span></button>`),
  ];
  const el = openMenuEl(wrap, `
    <div class="menu-head"><strong>Notifications</strong><span class="mono">${rows.length ? `${rows.length} since your last visit` : "All quiet"}</span></div>
    ${rows.length ? rows.join("") : `<div class="empty" style="padding:14px 10px">${ICON.check(22)}Nothing new</div>`}
    ${changes.length ? `<button class="menu-item" data-notif-clear>${ICON.check(15, 2.2)}<span>Mark changes as seen</span></button>` : ""}`);
  el.classList.add("notif-menu");
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    const go = e.target.closest("[data-notif-go]");
    if (go) { closeMenu(); switchView(go.dataset.notifGo); return; }
    if (e.target.closest("[data-notif-clear]")) { S.changes = new Map(); S.bannerDismissed = true; closeMenu(); refreshChrome(); refreshRegions(); }
  });
}
function outsideMenu(e) { if (!e.target.closest(".menu-wrap")) closeMenu(); }
function closeMenu() {
  document.removeEventListener("click", outsideMenu);
  $$(".menu").forEach((m) => {
    const a = m.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-4px) scale(.98)" }], { duration: 130, fill: "forwards" });
    a.onfinish = () => m.remove();
  });
}

/* ==========================================================
   Enter app: intro + live updates
   ========================================================== */
async function enterApp() {
  stopLive();
  S.prevSeen = S.profile.last_seen_at;
  S.view = "home";
  S.viewAsId = null;
  S.bannerDismissed = false;
  await loadAll();
  if (S.backend.isRecovery && S.backend.isRecovery()) return renderSetPassword();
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
  // The greeting text glides into the welcome plate's heading at the end of the intro.
  const greetEl = () => $("[data-greet]");
  await playIntro({
    el: $("#intro"),
    firstName: firstName(displayName(S.profile)),
    items,
    target: () => { const g = greetEl(); return g && g.getClientRects().length ? g : null; },
    onReveal: (gliding) => revealDashboard(gliding),
    onLand: () => {
      const g = greetEl(); if (!g) return;
      g.style.opacity = "";
      if (!reduced()) g.animate([{ opacity: 0, filter: "blur(4px)" }, { opacity: 1, filter: "blur(0)" }], { duration: 320, easing: "ease-out" });
    },
  });
  if (S.view === "home") startCarousel();
}
function revealDashboard(gliding) {
  const content = $("[data-content]");
  const g = $("[data-greet]");
  if (gliding && g) g.style.opacity = "0";
  if (reduced()) { fadeUp([$("[data-topbar]"), ...$$("[data-stagger]", content), $("[data-dock]")], 0, 0); return; }
  $("[data-topbar]").animate([{ opacity: 0, transform: "translateY(-10px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: 120, easing: EASE, fill: "backwards" });
  const dock = $("[data-dock]");
  if (dock) dock.animate([{ opacity: 0, transform: "translateY(40px)" }, { opacity: 1, transform: "none" }], { duration: 640, delay: 380, easing: EASE, fill: "backwards" });
  // Panels drift in around the welcome plate, nearest first.
  const plate = $(".p-welcome", content);
  const pr = plate ? plate.getBoundingClientRect() : null;
  const cx = pr ? pr.left + pr.width / 2 : innerWidth / 2, cy = pr ? pr.top + pr.height / 2 : innerHeight / 3;
  $$("[data-stagger]", content).forEach((el, i) => {
    const r = el.getBoundingClientRect();
    if (el === plate) {
      el.animate([{ opacity: 0, transform: "scale(.975)" }, { opacity: 1, transform: "none" }], { duration: 700, easing: EASE, fill: "backwards" });
      return;
    }
    const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
    const len = Math.hypot(dx, dy) || 1;
    const ox = (dx / len) * 34, oy = (dy / len) * 26;
    const delay = pr ? 140 + Math.min(520, len * 0.45) : 80 + i * 70;
    el.animate([
      { opacity: 0, transform: `translate(${ox}px, ${oy}px) scale(.965)`, filter: "blur(6px)" },
      { opacity: 1, transform: "none", filter: "blur(0)" },
    ], { duration: 820, delay, easing: EASE, fill: "backwards" });
  });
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
    const fresh = detectLiveChanges();
    if (fresh && S.view === "home" && !S.viewAsId) { S.bannerDismissed = false; toast(fresh === 1 ? "An assignment just changed" : `${fresh} assignments just changed`); }
    refreshChrome();
    refreshRegions();
    syncNameLabels();
  } catch (err) { console.warn("[Torque] refetch failed", err); }
}
function startLive() {
  try { S.unsub = S.backend.subscribe(() => scheduleRefetch()); } catch (err) { console.warn("Realtime unavailable", err); }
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
  const content = $("[data-content]");
  // Move the dock indicator right away so it feels instant.
  const d = $("[data-dock]");
  if (d) { $$(".dock-btn", d).forEach((b) => b.classList.toggle("on", b.dataset.nav === v)); placeDock(true); }
  const go = () => { S.view = v; refreshChrome(); renderView(true); window.scrollTo({ top: 0 }); };
  if (reduced() || !content) return go();
  const a = content.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(6px)" }], { duration: 120, easing: "ease-in", fill: "forwards" });
  a.onfinish = () => { a.cancel(); go(); };
}
function pageHead(v) {
  const [eyebrow, title, sub] = PAGE_META[v];
  return `<div class="page-head" data-stagger><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p>${sub}</p></div>`;
}
function renderView(animate) {
  const content = $("[data-content]");
  if (!content) return;
  if (S.calc) { S.calc.destroy(); S.calc = null; }
  stopCarousel();
  document.body.classList.toggle("is-home", S.view === "home");
  content.classList.toggle("home-fit", S.view === "home");
  if (S.view === "home") content.innerHTML = homeHtml();
  else if (S.view === "tasks") content.innerHTML = pageHead("tasks") + tasksViewHtml();
  else if (S.view === "calc") content.innerHTML = pageHead("calc") + calcHtml();
  else if (S.view === "team") content.innerHTML = pageHead("team") + teamHtml();
  else if (S.view === "events") content.innerHTML = pageHead("events") + eventsViewHtml();
  bindView(content);
  if (animate) {
    if (reduced()) content.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    else fadeUp($$("[data-stagger]", content), 0, 45);
    if (S.view === "home") startCarousel();
  }
}
// Re-render only the list regions, so forms and open cards keep their state.
function refreshRegions(skip = []) {
  const content = $("[data-content]");
  if (!content) return;
  $$("[data-region]", content).forEach((el) => {
    if (skip.includes(el.dataset.region)) return;
    const fn = REGIONS[el.dataset.region];
    if (fn) el.innerHTML = fn();
  });
  // Keep the open task card open after a refresh.
  if (S.openTaskId) {
    const card = $(`.task[data-id="${CSS.escape(S.openTaskId)}"]`, content);
    if (card) { card.classList.add("open"); const d = $(".task-detail", card); d.style.height = "auto"; d.style.opacity = "1"; placeSeg(card, false); }
  }
  if (S.view === "home") { const pane = $(`[data-slide-pane="${CAR.idx}"]`, content); if (pane && !skip.includes("progress")) drawGauge(false); }
}
function bindView(content) {
  if (S.view === "home") bindHome(content);
  if (S.view === "tasks") $$(".task.open", content).forEach((c) => placeSeg(c, false));
  if (S.view === "calc") {
    S.calc = mountCalculator($("[data-calc]", content));
    if (S.calcTab === "robotics") {
      S.calcTab = null;
      const set = (k, v) => { const el = $(`[data-r="${k}"]`, content); if (el) el.value = String(v); };
      set("drv", S.mini.drv); set("dvn", S.mini.dvn); set("cart", S.mini.cart);
      const tab = $('[data-calc-tabs] [data-tab="robotics"]', content);
      if (tab) tab.click();
      const pane = $('[data-pane="robotics"]', content);
      if (pane) pane.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  if (S.view === "team") bindTeam(content);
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
function taskCardHtml(t, compact = false) {
  const due = relDue(t.due_date, t.status === "done");
  const change = !S.viewAsId ? S.changes.get(t.id) : null;
  const open = S.openTaskId === t.id;
  const segIdx = { todo: 0, in_progress: 1, done: 2 }[t.status];
  return `
  <article class="task ${compact ? "compact" : ""} ${t.status === "done" ? "is-done" : ""} ${open ? "open" : ""}" data-id="${esc(t.id)}">
    <button class="task-row" data-toggle aria-expanded="${open}">
      <span data-check>${checkIcon(t.status)}</span>
      <span class="task-main">
        <span class="task-title"><span class="t">${esc(t.title)}</span>${change ? `<span class="badge badge-${change}">${change === "new" ? "New" : "Updated"}</span>` : ""}</span>
        <span class="task-meta">
          <span class="dot dot-${esc(t.priority)}" title="${PRIORITY_LABEL[t.priority] || ""} priority"></span>
          <span class="chip cat cat-${catKey(t.category)}">${esc(t.category || "Other")}</span>
          <span class="mono due ${due.cls}">${esc(due.text)}</span>
          ${t.status === "in_progress" ? `<span class="chip status-chip status-in_progress">In progress</span>` : ""}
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
      </div>
    </div>
  </article>`;
}
function tasksRegion() {
  const list = myTasks();
  if (!list.length) return `<div class="empty">${ICON.check(28)}<div><strong style="color:var(--text)">No tasks yet</strong></div><div>When the admin assigns you something, it'll show up here.</div></div>`;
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
  return S.announcements.slice(0, 6).map((a) => `<div class="ann"><div class="ann-head">${avatar(cleanName(a.author_name) || "Admin", "avatar-sm", profileByName(cleanName(a.author_name))?.avatar_url)}<strong>${esc(cleanName(a.author_name) || "Admin")}</strong><span>${timeAgo(a.created_at)}</span></div><p>${esc(a.text)}</p></div>`).join("");
}
/* ---- Home bento ---- */
const unfinished = () => myTasks().filter((t) => t.status !== "done");
const byDueThenPrio = (a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999") || prioRank(b) - prioRank(a);
const byPrioThenDue = (a, b) => prioRank(b) - prioRank(a) || (a.due_date || "9999").localeCompare(b.due_date || "9999");
function weekRange() {
  const t = parseDate(localDateStr());
  const start = new Date(t); start.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  const end = new Date(start); end.setDate(start.getDate() + 6);
  return [localDateStr(start), localDateStr(end)];
}
function weekStats() {
  const [a, b] = weekRange();
  const inWeek = (ds) => ds && ds >= a && ds <= b;
  const list = myTasks().filter((t) => inWeek(t.due_date) || (t.status === "done" && t.completed_at && inWeek(localDateStr(new Date(t.completed_at)))));
  const done = list.filter((t) => t.status === "done").length;
  const overdue = unfinished().filter((t) => daysUntil(t.due_date) !== null && daysUntil(t.due_date) < 0).length;
  return { total: list.length, done, open: list.length - done, overdue };
}
function relShort(ds) {
  const n = daysUntil(ds);
  if (n === null) return "no due date";
  if (n < -1) return `${-n} days ago`;
  if (n === -1) return "yesterday";
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n < 7) return `in ${n} days`;
  return parseDate(ds).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
function nextUpRegion() {
  const t = unfinished().sort(byDueThenPrio)[0];
  if (!t) return `<span class="nu-label">Next up</span><span class="nu-text">Nothing on your plate. Enjoy it.</span>`;
  const n = daysUntil(t.due_date);
  const when = n === null ? "no due date" : n < 0 ? `overdue, was due ${relShort(t.due_date)}` : `due ${relShort(t.due_date)}`;
  return `<span class="nu-label">Next up</span><span class="nu-text"><b>${esc(t.title)}</b> <span class="nu-when ${n !== null && n < 0 ? "due-overdue" : ""}">— ${esc(when)}</span></span>`;
}
function homeTasksRegion() {
  const all = myTasks();
  if (!all.length) return `<div class="empty">${ICON.check(26)}<div><strong style="color:var(--text)">No tasks yet</strong></div><div>When the admin assigns you something, it'll show up here.</div></div>`;
  const list = unfinished().sort(byDueThenPrio);
  if (!list.length) return `<div class="empty">${ICON.check(26)}<div><strong style="color:var(--text)">All caught up</strong></div><div>Every task assigned to you is done.</div></div>`;
  return `<div class="task-list compact-list">${list.map((t) => taskCardHtml(t, true)).join("")}</div>`;
}
function taskCountRegion() { const n = unfinished().length; return `<span class="mono-count">${cnt(n, "OPEN")}</span>`; }
function gaugeHtml(done, total) {
  const R = 52, C = 2 * Math.PI * R;
  const ticks = SOFT ? "" : Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2 - Math.PI / 2, major = i % 6 === 0;
    const r1 = 63, r2 = major ? 70 : 67;
    return `<line x1="${(75 + Math.cos(a) * r1).toFixed(2)}" y1="${(75 + Math.sin(a) * r1).toFixed(2)}" x2="${(75 + Math.cos(a) * r2).toFixed(2)}" y2="${(75 + Math.sin(a) * r2).toFixed(2)}" class="${major ? "tk major" : "tk"}" data-tick="${i}"/>`;
  }).join("");
  const frac = total ? done / total : 0;
  return `<svg class="gauge" viewBox="0 0 150 150" role="img" aria-label="${done} of ${total} done this week">
    <defs><linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--cyan)"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs>
    <g class="ticks" data-frac="${frac}">${ticks}</g>
    <circle cx="75" cy="75" r="${R}" class="g-track"/>
    <circle cx="75" cy="75" r="${R}" class="g-arc" stroke="url(#gaugeGrad)" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - frac)).toFixed(2)}" data-c="${C.toFixed(2)}" data-frac="${frac}" transform="rotate(-90 75 75)"/>
    <text x="75" y="73" class="g-num" text-anchor="middle">${done}<tspan class="g-den">/${total}</tspan></text>
    <text x="75" y="93" class="g-sub" text-anchor="middle">${L("THIS WEEK", "this week")}</text>
  </svg>`;
}
function drawGauge(animate = true) {
  const arc = $(".g-arc"); if (!arc) return;
  const C = +arc.dataset.c, frac = +arc.dataset.frac;
  const lit = Math.round(frac * 48);
  $$(".gauge [data-tick]").forEach((t) => t.classList.toggle("lit", +t.dataset.tick < lit));
  if (!animate || reduced()) return;
  arc.animate([{ strokeDashoffset: C }, { strokeDashoffset: C * (1 - frac) }], { duration: 1100, easing: EASE });
}
function progressRegion() {
  const w = weekStats();
  const line = w.total ? `<b class="mono">${w.done}</b> of <b class="mono">${w.total}</b> done this week` : "Nothing due this week";
  const sub = w.total ? `${w.open} still open${w.overdue ? ` · <span class="due-overdue">${w.overdue} overdue</span>` : ""}` : (w.overdue ? `<span class="due-overdue">${w.overdue} overdue</span> from earlier` : "Clear runway ahead");
  return `<div class="progress-set">
    <div class="gauge-wrap">${gaugeHtml(w.done, w.total)}</div>
    <div class="progress-info">
      <span class="eyebrow">${L("// WEEKLY OUTPUT", "This week")}</span>
      <p class="progress-line">${line}</p>
      <p class="progress-sub">${sub}</p>
      <div class="progress-actions">${adminView() ? `<button class="btn btn-primary btn-glow" data-assign-open>${ICON.plus(16)} Assign task</button>` : ""}<button class="btn" data-nav-go="tasks">View tasks</button></div>
    </div>
  </div>`;
}
const quickList = () => unfinished().sort(byPrioThenDue).slice(0, 3);
function quickItemHtml(t) {
  const due = relDue(t.due_date);
  return `<div class="qc-item" data-qid="${esc(t.id)}">
    <button class="qc-check" data-qc="${esc(t.id)}" role="checkbox" aria-checked="false" aria-label="Mark “${esc(t.title)}” done"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <div class="qc-main"><span class="qc-title"><span>${esc(t.title)}</span></span>
      <span class="qc-meta"><span class="dot dot-${esc(t.priority)}" title="${PRIORITY_LABEL[t.priority] || ""} priority"></span><span class="mono ${due.cls}">${esc(due.text)}</span><span class="chip cat cat-${catKey(t.category)}">${esc(t.category || "Other")}</span></span>
    </div>
  </div>`;
}
function quickRegion() {
  const list = quickList();
  if (!list.length) return `<div class="qc-empty"><span class="qc-empty-icon">${ICON.check(22, 2.4)}</span><strong>All caught up</strong><span>Nothing left to check off.</span></div>`;
  return `<span class="eyebrow">${L(`// QUICK COMPLETE · TOP ${list.length} BY PRIORITY`, `Top ${list.length} by priority`)}</span><div class="qc-list">${list.map(quickItemHtml).join("")}</div>`;
}
const catKey = (c) => String(c || "Other").toLowerCase().replace(/[^a-z]+/g, "-");
function homeTeamRegion() {
  const people = S.profiles.filter((p) => p.status === "approved").sort((a, b) => (b.role === "admin") - (a.role === "admin") || displayName(a).localeCompare(displayName(b)));
  const row = (max) => `<div class="av-row">${people.slice(0, max).map((p) => `<span class="av-ring" title="${esc(displayName(p))}">${avatarOf(p)}</span>`).join("")}${people.length > max ? `<span class="av-more mono">+${people.length - max}</span>` : ""}</div>`;
  if (adminView()) {
    const pend = S.profiles.filter((p) => p.status === "pending");
    const reqs = pend.length ? pend.map((p) => `
      <div class="person req" data-pid="${esc(p.id)}">${avatarOf(p)}
        <div class="person-info"><strong data-pname="${esc(p.id)}">${esc(displayName(p))}</strong><span class="mono">${L("REQ · ", "Requested ")}${timeAgo(p.created_at)}</span></div>
        <div class="actions"><button class="btn btn-sm btn-ghost btn-danger" data-deny="${esc(p.id)}">Deny</button><button class="btn btn-sm btn-primary" data-approve="${esc(p.id)}">Approve</button></div>
      </div>`).join("") : `<div class="empty small">${ICON.check(24)}No pending requests</div>`;
    return `<div class="team-sec"><div class="sec-label"><span>Join requests</span><span class="mono-count ${pend.length ? "warn" : ""}">${cnt(pend.length, "PENDING")}</span></div>${reqs}</div>
      <div class="team-sec"><div class="sec-label"><span>Members</span><span class="mono-count">${cnt(people.length, "ACTIVE")}</span></div>${row(6)}
        <div class="member-list">${people.map((p) => { const open = S.tasks.filter((t) => t.assignee_id === p.id && t.status !== "done").length; return `<div class="person">${avatarOf(p)}<div class="person-info"><strong><span data-pname="${esc(p.id)}">${esc(displayName(p))}</span>${p.id === S.profile.id ? ` <span class="you-tag">you</span>` : ""}</strong><span>${p.role === "admin" ? "Admin" : "Member"} · <span class="mono">${open} open</span></span></div></div>`; }).join("")}</div></div>`;
  }
  return `<div class="team-sec"><div class="sec-label"><span>Team ${TEAM_NAME}</span><span class="mono-count">${cnt(people.length, "MEMBERS")}</span></div>
    ${people.map((p) => `<div class="person"><span class="av-ring">${avatarOf(p)}</span><div class="person-info"><strong><span data-pname="${esc(p.id)}">${esc(displayName(p))}</span>${p.id === me().id ? ` <span class="you-tag">you</span>` : ""}</strong><span>${p.role === "admin" ? "Admin" : "Member"}</span></div></div>`).join("")}</div>`;
}
function recentRegion() {
  const pool = adminView() ? S.tasks : myTasks();
  const stamp = (t) => Math.max(ts(t.created_at), ts(t.edited_at), ts(t.status_updated_at));
  const list = pool.slice().sort((a, b) => stamp(b) - stamp(a)).slice(0, 8);
  if (!list.length) return `<div class="empty small">${ICON.clock(24)}No recent changes</div>`;
  return `<div class="recent-list">${list.map((t) => {
    const kind = !S.viewAsId ? S.changes.get(t.id) : null;
    let badge;
    if (kind) badge = `<span class="badge badge-${kind}">${kind === "new" ? "New" : "Updated"}</span>`;
    else if (t.status === "done" && ts(t.completed_at) >= stamp(t) - 1000) badge = `<span class="badge badge-done">Done</span>`;
    else if (ts(t.status_updated_at) === stamp(t) && t.status === "in_progress") badge = `<span class="badge badge-ip">Started</span>`;
    else badge = `<span class="badge badge-muted">${Math.abs(ts(t.edited_at) - ts(t.created_at)) > 5000 ? "Edited" : "Assigned"}</span>`;
    const who = adminView() ? `<span class="rc-who">${avatar(profileName(t.assignee_id), "avatar-xs", profileById(t.assignee_id)?.avatar_url)}${esc(firstName(profileName(t.assignee_id)))}</span>` : "";
    return `<div class="rc-item">${badge}<span class="rc-title">${esc(t.title)}</span>${who}<span class="mono rc-time">${timeAgo(new Date(stamp(t)).toISOString())}</span></div>`;
  }).join("")}</div>`;
}
function miniCalcHtml() {
  const m = S.mini;
  return `<div class="mini-calc">
    <div class="mc-inputs">
      <label class="mc-field"><span>Driving</span><input class="input mono" type="number" min="1" inputmode="numeric" value="${m.drv}" data-mc="drv" aria-label="Driving gear teeth"></label>
      <span class="mc-colon mono">:</span>
      <label class="mc-field"><span>Driven</span><input class="input mono" type="number" min="1" inputmode="numeric" value="${m.dvn}" data-mc="dvn" aria-label="Driven gear teeth"></label>
      <label class="mc-field mc-cart"><span>Cartridge</span><select class="select mono" data-mc="cart" aria-label="Motor cartridge">${[[100, "red"], [200, "green"], [600, "blue"]].map(([v, c]) => `<option value="${v}" ${m.cart === v ? "selected" : ""}>${v} ${c}</option>`).join("")}</select></label>
    </div>
    <div class="mc-out"><div class="mc-reads" data-mc-out>${miniOutHtml()}</div><button class="btn btn-sm mc-open" data-open-calc>Full calc ${ICON.arrowR(14)}</button></div>
  </div>`;
}
function miniOutHtml() {
  const g = gearRatio(+S.mini.drv, +S.mini.dvn, +S.mini.cart);
  return `<div class="mc-read"><span class="k">${L("RATIO", "Ratio")}</span><b class="mono">${g ? fmtNum(Math.round(g.ratio * 1000) / 1000) + ":1" : "—"}</b></div>
    <div class="mc-read"><span class="k">${L("OUTPUT", "Output")}</span><b class="mono">${g ? fmtNum(Math.round(g.outputRpm * 10) / 10) : "—"}<small> RPM</small></b></div>`;
}
function homeHtml() {
  const p = me();
  const tick = (c) => `<i class="tick ${c}" aria-hidden="true"></i>`;
  return `
  <div class="home">
    <div class="np-slot" data-region="nameprompt">${namePromptRegion()}</div>
    <div class="bento">
      <section class="card panel p-tasks" data-stagger aria-labelledby="h-tasks">
        <div class="panel-head"><h2 id="h-tasks">${SL}My tasks</h2><span data-region="taskcount">${taskCountRegion()}</span><button class="link-btn view-all" data-nav-go="tasks">View all ${ICON.arrowR(13)}</button></div>
        <div class="panel-body scroll" data-region="hometasks">${homeTasksRegion()}</div>
      </section>
      <section class="card panel p-welcome" data-stagger aria-label="Welcome">
        ${SOFT ? "" : tick("tl") + tick("tr") + tick("bl") + tick("br")}
        <div class="welcome-top">
          <span class="eyebrow">${SOFT ? `<span class="live-dot"></span> ${S.viewAsId ? "Member view" : isAdmin() ? "Admin" : "Member"} · Team ${TEAM_NAME}` : `SYS · ONLINE <span class="live-dot"></span> ${S.viewAsId ? "MEMBER VIEW" : isAdmin() ? "ADMIN" : "MEMBER"}`}</span>
          <h1 class="greet-title" data-greet>${greeting()}, ${esc(firstName(displayName(p)))}</h1>
          <p class="greet-date mono">${todayLong()}</p>
          <p class="next-up" data-region="nextup">${nextUpRegion()}</p>
        </div>
        <div class="active-area" data-carousel>
          <div class="car-head">
            <div class="car-tabs" role="tablist" aria-label="Welcome panels">
              <button role="tab" data-slide="0" class="${CAR.idx === 0 ? "on" : ""}" aria-selected="${CAR.idx === 0}">Progress</button>
              <button role="tab" data-slide="1" class="${CAR.idx === 1 ? "on" : ""}" aria-selected="${CAR.idx === 1}">Quick complete</button>
            </div>
            <div class="car-dots" aria-hidden="true"><span class="${CAR.idx === 0 ? "on" : ""}"></span><span class="${CAR.idx === 1 ? "on" : ""}"></span></div>
            <div class="car-arrows"><button class="icon-btn" data-car-prev aria-label="Previous panel">${ICON.chevL(16)}</button><button class="icon-btn" data-car-next aria-label="Next panel">${ICON.chevR(16)}</button></div>
          </div>
          <div class="car-stage" data-car-stage>
            <div class="slide ${CAR.idx === 0 ? "on" : ""}" data-slide-pane="0" role="tabpanel" ${CAR.idx === 0 ? "" : "hidden"} data-region="progress">${progressRegion()}</div>
            <div class="slide ${CAR.idx === 1 ? "on" : ""}" data-slide-pane="1" role="tabpanel" ${CAR.idx === 1 ? "" : "hidden"} data-region="quick">${quickRegion()}</div>
          </div>
        </div>
      </section>
      <section class="card panel p-team" data-stagger aria-labelledby="h-team">
        <div class="panel-head"><h2 id="h-team">${SL}${adminView() ? "Team requests" : "Team"}</h2></div>
        <div class="panel-body scroll" data-region="hometeam">${homeTeamRegion()}</div>
      </section>
      <section class="card panel p-calc" data-stagger aria-labelledby="h-calc">
        <div class="panel-head"><h2 id="h-calc">${SL}Gear ratio</h2><span class="mono-count">${L("MINI CALC", "Quick calc")}</span></div>
        <div class="panel-body">${miniCalcHtml()}</div>
      </section>
      <section class="card panel p-recent" data-stagger aria-labelledby="h-recent">
        <div class="panel-head"><h2 id="h-recent">${SL}Recently changed</h2></div>
        <div class="panel-body scroll" data-region="recent">${recentRegion()}</div>
      </section>
    </div>
  </div>`;
}
function tasksViewHtml() {
  const p = me();
  return `
    <div data-region="nameprompt" data-stagger>${namePromptRegion()}</div>
    <div data-region="banner" data-stagger>${bannerRegion()}</div>
    <div class="stats" data-region="stats" data-stagger>${statsRegion()}</div>
    <section class="card" data-stagger>
      <div class="card-head"><h2>${SL}Assigned ${S.viewAsId ? "to " + esc(firstName(displayName(p))) : "to you"}</h2>${adminView() ? `<div class="right"><button class="btn btn-sm btn-primary" data-assign-open>${ICON.plus(15)} Assign task</button></div>` : ""}</div>
      <div class="card-body" data-region="tasks">${tasksRegion()}</div>
    </section>`;
}
function eventsViewHtml() {
  return `
    <div class="events-grid">
      <section class="card" data-stagger><div class="card-head">${ICON.cal(16)}<h2>Upcoming events</h2></div><div class="card-body" data-region="events">${eventsRegion()}</div></section>
      <section class="card" data-stagger><div class="card-head">${ICON.mega(16)}<h2>Announcements</h2></div><div class="card-body" data-region="ann">${annRegion()}</div></section>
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
const REGIONS = { nameprompt: namePromptRegion, tasks: tasksRegion, stats: statsRegion, banner: bannerRegion, events: eventsRegion, ann: annRegion, hometasks: homeTasksRegion, taskcount: taskCountRegion, nextup: nextUpRegion, progress: progressRegion, quick: quickRegion, hometeam: homeTeamRegion, recent: recentRegion };

function placeSeg(card, animate = true) {
  const seg = $("[data-seg]", card);
  if (seg) moveIndicator(seg, ".seg-ind", animate);
}
function bindHome(content) {
  $$(".task.open", content).forEach((c) => placeSeg(c, false));
  if (CAR.idx === 0) requestAnimationFrame(() => drawGauge(true)); else drawGauge(false);
  const stage = $("[data-car-stage]", content);
  if (stage) {
    let x0 = null, y0 = null;
    stage.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    stage.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) { carInteract(); carGo(CAR.idx + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); }
    }, { passive: true });
  }
}
/* ---- Carousel ---- */
const SLIDES = 2;
function startCarousel() {
  stopCarousel();
  if (CAR.interacted || reduced() || S.view !== "home") return;
  CAR.timer = setInterval(() => {
    if (document.hidden || S.view !== "home" || CAR.busy || $(".menu") || $(".modal-back")) return;
    const area = $("[data-carousel]");
    if (area && area.matches(":hover, :focus-within")) return;
    carGo(CAR.idx + 1, 1);
  }, 8000);
}
function carInteract() { CAR.interacted = true; stopCarousel(); }
function carGo(i, dir = 1) {
  const next = ((i % SLIDES) + SLIDES) % SLIDES;
  if (next === CAR.idx) return;
  const from = $(`[data-slide-pane="${CAR.idx}"]`), to = $(`[data-slide-pane="${next}"]`);
  CAR.idx = next;
  $$("[data-carousel] [data-slide]").forEach((b) => { const on = +b.dataset.slide === next; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  $$("[data-carousel] .car-dots span").forEach((d, k) => d.classList.toggle("on", k === next));
  if (!from || !to) return;
  to.hidden = false; to.classList.add("on");
  if (next === 0) drawGauge(true);
  if (reduced()) { from.hidden = true; from.classList.remove("on"); return; }
  from.classList.add("leaving");
  const out = from.animate([{ opacity: 1, transform: "none", filter: "blur(0)" }, { opacity: 0, transform: `translateX(${-28 * dir}px)`, filter: "blur(4px)" }], { duration: 360, easing: "ease-in" });
  to.animate([{ opacity: 0, transform: `translateX(${28 * dir}px)`, filter: "blur(4px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: 520, delay: 90, easing: EASE, fill: "backwards" });
  out.onfinish = () => { if (CAR.idx !== +from.dataset.slidePane) { from.hidden = true; from.classList.remove("on"); } from.classList.remove("leaving"); };
}
/* ---- Quick complete ---- */
async function quickComplete(id, btn) {
  const t = S.tasks.find((x) => x.id === id);
  const item = btn.closest(".qc-item");
  if (!t || t.status === "done" || item.classList.contains("checking")) return;
  CAR.busy = true;
  const prev = { status: t.status, status_updated_at: t.status_updated_at, completed_at: t.completed_at };
  t.status = "done"; t.status_updated_at = new Date().toISOString(); t.completed_at = t.status_updated_at;
  item.classList.add("checking");
  btn.setAttribute("aria-checked", "true");
  const r = btn.getBoundingClientRect();
  checkBurst(r.left + r.width / 2, r.top + r.height / 2);
  const shown = $$(".qc-item").map((el) => el.dataset.qid);
  const save = S.backend.updateTaskStatus(id, "done").then(() => true, (err) => { Object.assign(t, prev); toast(err.message || "Couldn't update status", "err"); return false; });
  await new Promise((res) => setTimeout(res, reduced() ? 150 : 720));
  // Fade + collapse the finished row.
  if (!reduced()) {
    const h = item.offsetHeight;
    await item.animate([{ opacity: 1, height: h + "px", transform: "none" }, { opacity: 0, height: "0px", marginTop: "-8px", transform: "translateX(18px)" }], { duration: 360, easing: "ease-in", fill: "forwards" }).finished.catch(() => {});
  }
  const ok = await save;
  if (ok) toast("Nice — marked done");
  const reg = $("[data-region=quick]");
  if (reg) {
    reg.innerHTML = quickRegion();
    if (!reduced()) $$(".qc-item", reg).forEach((el) => { if (!shown.includes(el.dataset.qid)) el.animate([{ opacity: 0, transform: "translateX(26px)" }, { opacity: 1, transform: "none" }], { duration: 480, easing: EASE }); });
    const empty = $(".qc-empty", reg);
    if (empty && !reduced()) empty.animate([{ opacity: 0, transform: "scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 500, easing: EASE });
  }
  CAR.busy = false;
  refreshChromeCounts();
  refreshRegions(["quick"]);
  if (CAR.idx === 0) drawGauge(true);
}
function openAssignModal() {
  if (!adminView()) return;
  openModal("Assign a task", `<form class="inline-form" data-assign-modal novalidate>${taskFormHtml()}<div class="form-error" data-err></div><div class="form-actions"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn btn-primary">${ICON.plus(16)} Assign task</button></div></form>`, (m, close) => {
    const f = $("form", m);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $('button[type="submit"]', f);
      try {
        const v = readTaskForm(f);
        setBusy(btn, true, "Assigning…");
        const row = await S.backend.createTask({ ...v, status: "todo" });
        if (row) { S.tasks.push(row); S.known.set(row.id, row.edited_at); }
        toast(`Task assigned to ${firstName(profileName(v.assignee_id))}`);
        close();
        afterDataChange();
      } catch (err) { setBusy(btn, false); $("[data-err]", f).textContent = err.message; }
    });
  });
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
    await S.backend.updateTaskStatus(id, status);
    if (status === "done") toast("Nice — marked done");
  } catch (err) {
    Object.assign(t, prev);
    toast(err.message || "Couldn't update status", "err");
  }
  // Let the animation land, then regroup every task list on the page.
  setTimeout(() => {
    const regs = $$("[data-region=tasks], [data-region=hometasks]");
    const before = new Map($$(".task", document).map((el) => [el.dataset.id, el.getBoundingClientRect().top]));
    refreshChromeCounts();
    refreshRegions();
    const open = S.openTaskId && $(`.task[data-id="${CSS.escape(S.openTaskId)}"]`);
    if (open) placeSeg(open, false);
    // FLIP: glide cards from their old position to the new one.
    if (!reduced()) regs.forEach((reg) => $$(".task", reg).forEach((el) => {
      const old = before.get(el.dataset.id); if (old === undefined) return;
      const dy = old - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 480, easing: EASE });
    }));
  }, status === "done" ? 1150 : 250);
}
function refreshChromeCounts() {
  const tb = $("[data-topbar]");
  if (tb && !$(".menu", tb)) tb.innerHTML = topbarHtml();
  refreshDock();
}
function onHomeClick(e) {
  const navGo = e.target.closest("[data-nav-go]");
  if (navGo) { switchView(navGo.dataset.navGo); return true; }
  if (e.target.closest("[data-assign-open]")) { carInteract(); openAssignModal(); return true; }
  const qc = e.target.closest("[data-qc]");
  if (qc) { carInteract(); quickComplete(qc.dataset.qc, qc); return true; }
  const sl = e.target.closest("[data-carousel] [data-slide]");
  if (sl) { carInteract(); carGo(+sl.dataset.slide, +sl.dataset.slide > CAR.idx ? 1 : -1); return true; }
  if (e.target.closest("[data-car-next]")) { carInteract(); carGo(CAR.idx + 1, 1); return true; }
  if (e.target.closest("[data-car-prev]")) { carInteract(); carGo(CAR.idx - 1, -1); return true; }
  if (e.target.closest("[data-open-calc]")) { S.calcTab = "robotics"; switchView("calc"); return true; }
  const segBtn = e.target.closest("[data-seg] button[data-status]");
  if (segBtn) { setStatus(segBtn.closest(".task"), segBtn.dataset.status, segBtn); return true; }
  const tog = e.target.closest("[data-toggle]");
  if (tog) { toggleTask(tog.closest(".task")); return true; }
  if (e.target.closest("[data-np-set]")) { openNameModal(S.profile.id); return true; }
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
        ${approvedPeople().map((p) => opt(p.id, displayName(p) + (p.id === S.profile.id ? " (you)" : ""), p.id === t.assignee_id)).join("")}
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
        <td class="title-cell"><span>${esc(t.title)}</span><span style="font-size:11.5px;color:var(--text-3);font-weight:400">${esc(t.category || "Other")}</span></td>
        <td><span style="display:inline-flex;align-items:center;gap:8px;white-space:nowrap">${avatar(nm, "avatar-sm", profileById(t.assignee_id)?.avatar_url)}${esc(firstName(nm))}</span></td>
        <td class="hide-m"><span class="${t.status === "done" ? "" : due.cls}" style="white-space:nowrap">${esc(t.due_date ? due.text.replace(/^Due /, "") : "—")}</span></td>
        <td><span class="chip status-chip status-${t.status}">${STATUS_LABEL[t.status]}</span></td>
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
  if ((S.view === "home" || S.view === "tasks") && onHomeClick(e)) return;
  if (S.view !== "team" && !(S.view === "home" && e.target.closest("[data-approve], [data-deny]"))) return;
  const b = S.backend;
  const t = e.target;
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
  const edit = t.closest("[data-edit]");
  if (edit) return openEditTask(edit.dataset.edit);
  const del = t.closest("[data-del]");
  if (del) {
    const task = S.tasks.find((x) => x.id === del.dataset.del);
    if (!(await confirmDialog("Delete task?", `“${task.title}” will be removed for everyone. This can't be undone.`, "Delete", true))) return;
    try {
      await b.deleteTask(task.id);
      S.tasks = S.tasks.filter((x) => x.id !== task.id);
      toast("Task deleted");
      animateOut(del.closest("tr"), afterDataChange);
    } catch (err) { toast(err.message, "err"); }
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
function animateOut(el, done) {
  if (!el || reduced()) return done();
  const a = el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(16px)" }], { duration: 220, easing: "ease-in", fill: "forwards" });
  a.onfinish = done;
}
function onContentInput(e) {
  const mc = e.target.closest("[data-mc]");
  if (!mc) return;
  S.mini[mc.dataset.mc] = mc.dataset.mc === "cart" ? +mc.value : mc.value;
  const out = $("[data-mc-out]");
  if (out) out.innerHTML = miniOutHtml();
}
function onContentChange(e) {
  if (e.target.closest("[data-mc]")) return onContentInput(e);
  const f = e.target.closest("[data-filter]");
  if (f) { S.teamFilter[f.dataset.filter] = f.value; const r = $("[data-region=alltasks]"); r.innerHTML = allTasksRegion(); fadeUp($$("tbody tr", r), 0, 25); }
}
async function onContentSubmit(e) {
  const f = e.target;
  if (!f.matches("form")) return;
  e.preventDefault();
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
      o.textContent = o.closest("[data-filter]") ? label : label + (p.id === S.profile.id ? " (you)" : "");
    });
  }
}
function applyNameChange(id) {
  refreshChrome();
  refreshRegions();
  syncNameLabels();
  const mg = $("[data-greet]");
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
      <div class="profile-head"><span class="av-ring av-hero" data-photo-preview>${avatarOf(p, "avatar-xl")}</span><div><strong data-preview-name>${esc(displayName(p))}</strong><span>${self ? "This is how your team sees you" : "Shown to everyone on the team"}</span></div></div>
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
          <span class="crop-label mono">${L("PREVIEW", "Preview")}</span>
          <canvas class="crop-preview" width="112" height="112" data-crop-preview aria-label="Circular preview"></canvas>
          <span class="crop-tip">Drag to position</span>
        </div>
      </div>
      <label class="crop-zoom"><span class="mono">${L("ZOOM", "Zoom")}</span><input type="range" min="1" max="4" step="0.01" value="1" data-crop-zoom aria-label="Zoom"></label>
      <div class="pz-progress" data-photo-progress hidden><div class="pz-bar"><span data-photo-bar></span></div><span class="mono" data-photo-step>Processing…</span></div>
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

function openEditTask(id) {
  const t = S.tasks.find((x) => x.id === id);
  if (!t) return;
  openModal("Edit task", `<form class="inline-form" data-edit-form novalidate>${taskFormHtml(t, true)}<div class="form-error" data-err></div><div class="form-actions"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn btn-primary">Save changes</button></div></form>`, (m, close) => {
    const f = $("form", m);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $('button[type="submit"]', f);
      try {
        const v = readTaskForm(f, true);
        setBusy(btn, true, "Saving…");
        const row = await S.backend.updateTask(id, v);
        Object.assign(t, row || v);
        S.known.set(t.id, t.edited_at);
        toast("Task updated");
        close();
        afterDataChange();
        rowFlash(`tr[data-tid="${CSS.escape(id)}"]`);
      } catch (err) { setBusy(btn, false); $("[data-err]", f).textContent = err.message; }
    });
  });
}


window.addEventListener("resize", () => {
  $$(".tabs, [data-seg], [data-units]").forEach((el) => moveIndicator(el, el.matches("[data-seg], [data-units]") ? ".seg-ind" : ".tab-ind", false));
  placeDock(false);
});

boot().catch((err) => {
  console.error(err);
  root().innerHTML = `<div class="boot"><div style="text-align:center"><p style="font-weight:600;color:var(--text)">Torque couldn't start.</p><p>${esc(err.message)}</p></div></div>`;
});
