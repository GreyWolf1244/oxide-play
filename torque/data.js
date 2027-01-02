// Torque data layer: Supabase backend with an in-memory demo fallback.
// Both backends expose the same async API so the UI never cares which is live.
import { SUPABASE_URL, SUPABASE_ANON_KEY, ADMIN_EMAIL } from "./config.js";

const nowIso = () => new Date().toISOString();

// Local-date helpers (due_date / event_date are plain dates, no time zone).
export function localDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
export function addDays(n, base = new Date()) {
  const d = new Date(base);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return localDateStr(d);
}
// Sample profile photos for demo mode (simple illustrations; real photos come from Supabase storage).
const SAMPLE_AV_ARCHER = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23bfdbfe'/%3E%3Cstop offset='1' stop-color='%2393c5fd'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' fill='url(%23g)'/%3E%3Cpath d='M12 64c2-13 10-19 20-19s18 6 20 19z' fill='%231e3a8a'/%3E%3Ccircle cx='32' cy='28' r='12' fill='%23f1c7a5'/%3E%3Cpath d='M20 27c0-9 6-14 12-14s12 5 12 13c-3-4-8-6-12-6s-9 2-12 7z' fill='%235b3a1e'/%3E%3C/svg%3E";
const SAMPLE_AV_ELI = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23d9f99d'/%3E%3Cstop offset='1' stop-color='%2386efac'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' fill='url(%23g)'/%3E%3Cpath d='M12 64c2-13 10-19 20-19s18 6 20 19z' fill='%23166534'/%3E%3Ccircle cx='32' cy='28' r='12' fill='%23e8b48f'/%3E%3Cpath d='M20 27c0-9 6-14 12-14s12 5 12 13c-3-4-8-6-12-6s-9 2-12 7z' fill='%23d6a64a'/%3E%3C/svg%3E";
// Avatar storage helpers shared by both backends.
export const AVATAR_BUCKET = "avatars";
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
function friendlyStorageError(err) {
  const m = String((err && (err.message || err.error)) || err || "");
  const code = String((err && (err.statusCode || err.status)) || "");
  if (/maximum allowed size|too large|payload/i.test(m) || code === "413") return new Error("That photo is too big. The limit is 2 MB.");
  if (/mime|content type|invalid_mime/i.test(m) || code === "415") return new Error("That file type isn't supported. Use PNG, JPEG, WebP or GIF.");
  if (/row-level security|unauthori|not allowed|permission|forbidden|403/i.test(m + code)) return new Error("You don't have permission to change that photo.");
  if (/bucket not found/i.test(m)) return new Error("Photo storage isn't set up yet.");
  if (/failed to fetch|network/i.test(m)) return new Error("Couldn't reach the server. Check your connection and try again.");
  return new Error(m || "Couldn't save the photo.");
}
const blobToDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("Couldn't read the photo.")); r.readAsDataURL(blob); });
const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36));

/* ---------- Chat + vault shared bits ---------- */
export const REACTIONS = ["👍", "❤️", "😂", "🎉", "👀", "✅"];
export const VAULT_BUCKET = "vault";
export const VAULT_MAX_BYTES = 10 * 1024 * 1024;
export const VAULT_FILES_PER_MESSAGE = 5;
export const ONCE_WINDOW_MS = 10 * 60 * 1000;
export const CHAT_HISTORY = 200;
// Storage keys allow a limited character set; the original name is kept in vault_files.name.
export function safeObjectName(name) {
  const base = String(name || "file").normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_").replace(/^[._]+/, "");
  return (base || "file").slice(-100);
}
function vaultSizeError(file) {
  if (!file) return new Error("Pick a file first.");
  if (file.size > VAULT_MAX_BYTES) return new Error(`“${file.name}” is over 10 MB. Files can be up to 10 MB each.`);
  if (!file.size) return new Error(`“${file.name}” is empty.`);
  return null;
}
// Missing tables (chat.sql not run yet) surface as a clear, catchable error.
export const isSetupError = (err) => /PGRST205|42P01|does not exist|could not find the table|schema cache|bucket not found/i.test(String((err && (err.code || "") + " " + (err.message || "")) || err));

/* ==========================================================
   Demo backend
   ========================================================== */
function seedDemo() {
  const daniel = { id: "u-daniel", name: "Daniel Drew", email: ADMIN_EMAIL, role: "admin", status: "approved", created_at: hoursAgo(24 * 120), last_seen_at: hoursAgo(48) };
  const archer = { id: "u-archer", name: "Archer Johnson", email: "archer.j@example.com", role: "member", status: "approved", created_at: hoursAgo(24 * 90), last_seen_at: hoursAgo(30), avatar_url: SAMPLE_AV_ARCHER };
  const eli = { id: "u-eli", name: "Eli Bergstrom", email: "eli.bergstrom@example.com", role: "member", status: "approved", created_at: hoursAgo(24 * 60), last_seen_at: hoursAgo(72), avatar_url: SAMPLE_AV_ELI };
  const maya = { id: "u-maya", name: "Maya Ortiz", email: "maya.ortiz@example.com", role: "member", status: "pending", created_at: hoursAgo(5), last_seen_at: null };
  const T = (o) => ({
    id: uid(), description: "", priority: "normal", category: "Other", status: "todo",
    created_by: daniel.id, created_at: hoursAgo(24 * 6), edited_at: hoursAgo(24 * 6),
    status_updated_at: null, completed_at: null, ...o,
  });
  const tasks = [
    T({ title: "Tune drivetrain PID for 24\" drive", description: "Our forward drive is overshooting by ~2 in. Start with kP 0.4, then add kD until it settles without wobble. Log each run in the notebook.", assignee_id: daniel.id, priority: "high", category: "Code", due_date: addDays(-1), status: "in_progress", status_updated_at: hoursAgo(20) }),
    T({ title: "Write autonomous route — left side", description: "Two-ring route from the left start tile. Keep it under 14 s so we have buffer.", assignee_id: daniel.id, priority: "high", category: "Code", due_date: addDays(1), created_at: hoursAgo(26), edited_at: hoursAgo(26) }),
    T({ title: "Notebook: document intake redesign", description: "Photos, the problem we hit, the three options we sketched, and why we picked the flex-wheel version.", assignee_id: daniel.id, priority: "normal", category: "Notebook", due_date: addDays(6), created_at: hoursAgo(24 * 4), edited_at: hoursAgo(5) }),
    T({ title: "Rebuild intake with flex wheels", description: "Swap the 2\" flex wheels for the 3.25\" ones and re-tension the chain.", assignee_id: archer.id, priority: "normal", category: "Build", due_date: addDays(2) }),
    T({ title: "Charge and label all batteries", description: "Every battery charged and numbered before Thursday so we can track which ones are weak.", assignee_id: daniel.id, created_by: archer.id, priority: "normal", category: "Other", due_date: addDays(4), created_at: hoursAgo(30), edited_at: hoursAgo(30) }),
    T({ title: "Print new intake spacers", description: "Four 8 mm spacers in PETG.", assignee_id: eli.id, created_by: archer.id, priority: "low", category: "Build", due_date: addDays(5), created_at: hoursAgo(28), edited_at: hoursAgo(28) }),
    // Upcoming panel demo: a mix done/not done this week (Mon–Sun), plus later work.
    T({ title: "Update wiring diagram", description: "Redraw after the intake motor swap.", assignee_id: daniel.id, priority: "normal", category: "Notebook", due_date: addDays(-((new Date().getDay() + 6) % 7)), status: "done", status_updated_at: hoursAgo(50), completed_at: hoursAgo(50) }),
    T({ title: "Inventory spare motors", description: "Count 11W and 5.5W motors and note any with stripped gears.", assignee_id: daniel.id, priority: "low", category: "Build", due_date: addDays(0), status: "done", status_updated_at: hoursAgo(3), completed_at: hoursAgo(3) }),
    T({ title: "Clean field tiles", description: "Vacuum the tiles before Tuesday's practice.", assignee_id: daniel.id, priority: "low", category: "Other", due_date: addDays(0) }),
    T({ title: "Review match footage", description: "Note where we lose time on the intake cycle.", assignee_id: daniel.id, priority: "normal", category: "Drive practice", due_date: addDays(9) }),
    T({ title: "Order replacement 11W motors", description: "Two spares before the qualifier.", assignee_id: daniel.id, priority: "high", category: "Build", due_date: addDays(12) }),
    T({ title: "Driver practice — 10 skills runs", description: "Record your best score.", assignee_id: archer.id, priority: "low", category: "Drive practice", due_date: addDays(-3), status: "done", status_updated_at: hoursAgo(40), completed_at: hoursAgo(40) }),
  ];
  const announcements = [
    { id: uid(), text: "Great work at scrimmage everyone! Next build session we're focusing on intake reliability, so bring safety glasses.", author_name: "Daniel Drew", created_at: hoursAgo(20) },
    { id: uid(), text: "Reminder: engineering notebooks are due for review before the tournament. Make sure every entry is dated.", author_name: "Daniel Drew", created_at: hoursAgo(24 * 3) },
  ];
  const events = [
    { id: uid(), title: "Team build session", event_date: addDays(3), location: "School shop", notes: "" },
    { id: uid(), title: "Regional qualifier", event_date: addDays(17), location: "Fargo, ND", notes: "Load-in at 7:30 am" },
  ];
  const mins = (m) => new Date(Date.now() - m * 60e3).toISOString();
  const M = (sender, body, m) => ({ id: uid(), sender_id: sender.id, body, created_at: mins(m) });
  const messages = [
    M(daniel, "Morning team! Build session is still on for Tuesday at 3.", 60 * 26),
    M(archer, "I'll bring the new flex wheels.", 60 * 25.8),
    M(eli, "Can someone check the intake chain tension before then?", 60 * 25.5),
    M(archer, "Uploaded the left-side auton route notes, take a look before practice.", 95),
    M(daniel, "Nice. I'll tune the PID tonight and post the numbers.", 80),
    M(eli, "Batteries 3 and 5 were weak last time, marking them.", 42),
  ];
  const reactions = [
    { id: uid(), message_id: messages[0].id, user_id: archer.id, emoji: "👍", created_at: mins(60 * 25.9) },
    { id: uid(), message_id: messages[0].id, user_id: eli.id, emoji: "👍", created_at: mins(60 * 25.7) },
    { id: uid(), message_id: messages[4].id, user_id: archer.id, emoji: "🎉", created_at: mins(70) },
  ];
  const blobs = new Map();
  const F = (owner, name, mime, text, m, message_id = null) => {
    const blob = new Blob([text], { type: mime });
    const path = `${owner.id}/${uid()}-${safeObjectName(name)}`;
    blobs.set(path, blob);
    return { id: uid(), path, name, size: blob.size, mime, uploader_id: owner.id, message_id, created_at: mins(m) };
  };
  const files = [
    F(archer, "auton-left-route-v3.txt", "text/plain", "Left-side auton route v3\n1. Drive 24 in\n2. Turn 90 deg\n3. Score two rings\n", 95, messages[3].id),
    F(eli, "intake-cad-notes.txt", "text/plain", "Intake CAD notes: 3.25 in flex wheels, 8 mm spacers, chain at 2 links slack.\n", 60 * 30),
  ];
  const vaultRequests = [
    { id: uid(), file_id: files[0].id, requester_id: eli.id, status: "pending", created_at: mins(30), decided_at: null, decided_by: null },
  ];
  return { profiles: [daniel, archer, eli, maya], tasks, announcements, events, messages, reactions, files, vaultRequests, vaultGrants: [], blobs, sessionUserId: daniel.id };
}

function createDemoBackend(reason) {
  const db = seedDemo();
  // Graphite link: connected by default in demo (fake, no network). ?gnet=1 is a test hook that starts
  // disconnected (or with localStorage 'torque-graphite-testcfg') and makes real, mockable calls.
  const gnet = new URLSearchParams(location.search).get("gnet") === "1";
  let testCfg = null; try { testCfg = JSON.parse(localStorage.getItem("torque-graphite-testcfg") || "null"); } catch (_) {}
  db.integrations = gnet ? (testCfg ? { graphite: { name: "graphite", config: testCfg } } : {})
    : { graphite: { name: "graphite", config: { key: "gtk_demo_56721k", connected_at: hoursAgo(72), label: "Ridge notebook" } } };
  const listeners = new Set();
  const authListeners = new Set();
  const emit = (table) => listeners.forEach((fn) => fn(table));
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const me = () => db.profiles.find((p) => p.id === db.sessionUserId) || null;
  const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));
  // Mirrors the Supabase rules (supabase.sql): admin has full control; approved members
  // see tasks assigned to them or created by them, create tasks for any approved member,
  // edit/delete what they created, and only change status on tasks someone else created.
  const isAdm = () => { const p = me(); return !!p && p.role === "admin" && p.status === "approved"; };
  const isAppr = () => { const p = me(); return !!p && p.status === "approved"; };
  const canSee = (t) => isAdm() || (isAppr() && (t.assignee_id === db.sessionUserId || t.created_by === db.sessionUserId));
  const needAdmin = () => { if (!isAdm()) throw new Error("Only the team admin can do that."); };
  const findTask = (id) => { const t = db.tasks.find((x) => x.id === id); if (!t || !canSee(t)) throw new Error("Task not found"); return t; };
  const TASK_FIELDS = ["title", "description", "assignee_id", "priority", "category", "due_date"];
  // Chat simulation: a teammate types for a moment, then replies.
  const SIM_ONLINE = ["u-archer", "u-daniel"];
  const typingSubs = new Set();
  const typingTo = (fromId, on) => typingSubs.forEach((s) => { if (s.userId !== fromId) s.onEvent({ id: fromId, on }); });
  const REPLIES = ["On it 👍", "Sounds good, I'll bring the spare motors.", "Can we test that on Thursday?", "Nice, thanks!", "I'll check the notebook tonight.", "Got it."];
  let replyBusy = false, replyN = 0;
  function demoReplyTo(m) {
    if (replyBusy) return;
    const responder = ["u-archer", "u-daniel", "u-eli"].map((id) => db.profiles.find((p) => p.id === id)).find((p) => p && p.status === "approved" && p.id !== m.sender_id);
    if (!responder) return;
    replyBusy = true;
    let ticks = 0;
    setTimeout(() => {
      typingTo(responder.id, true);
      const iv = setInterval(() => {
        ticks++;
        if (ticks < 3) { typingTo(responder.id, true); return; }
        clearInterval(iv);
        typingTo(responder.id, false);
        db.messages.push({ id: uid(), sender_id: responder.id, body: REPLIES[replyN++ % REPLIES.length], created_at: nowIso() });
        replyBusy = false;
        emit("messages");
      }, 1000);
    }, 700);
  }
  const demoHasStanding = (f) => isAdm() || f.uploader_id === db.sessionUserId || db.vaultGrants.some((g) => g.file_id === f.id && g.user_id === db.sessionUserId && g.kind === "permanent");
  function demoCanRead(f) {
    if (!isAppr()) return false;
    if (demoHasStanding(f)) return true;
    return db.vaultGrants.some((g) => g.file_id === f.id && g.user_id === db.sessionUserId && g.kind === "once" && g.used_at && Date.now() - new Date(g.used_at).getTime() < ONCE_WINDOW_MS);
  }
  function demoConsume(f) {
    if (!isAppr()) return false;
    if (demoHasStanding(f)) return true;
    const g = db.vaultGrants.filter((x) => x.file_id === f.id && x.user_id === db.sessionUserId && x.kind === "once" && !x.used_at).sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    if (!g) return false;
    g.used_at = nowIso();
    return true;
  }

  return {
    mode: "demo",
    reason,
    async getUser() {
      const p = me();
      return p ? { id: p.id, email: p.email } : null;
    },
    onAuthChange(cb) { authListeners.add(cb); return () => authListeners.delete(cb); },
    async signIn(email, password) {
      await wait(350);
      if (!email || !password) throw new Error("Enter your email and password.");
      let p = db.profiles.find((x) => x.email.toLowerCase() === email.toLowerCase());
      if (!p) p = db.profiles[0]; // any credentials work in demo; default to admin
      db.sessionUserId = p.id;
      authListeners.forEach((fn) => fn("SIGNED_IN"));
    },
    async signUp(name, email, password) {
      await wait(400);
      if (!name || !email) throw new Error("Name and email are required.");
      if (!password || password.length < 6) throw new Error("Password must be at least 6 characters.");
      if (db.profiles.some((x) => x.email.toLowerCase() === email.toLowerCase())) throw new Error("An account with that email already exists.");
      const isAdmin = email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
      const p = { id: uid(), name, email, role: isAdmin ? "admin" : "member", status: isAdmin ? "approved" : "pending", created_at: nowIso(), last_seen_at: null };
      db.profiles.push(p);
      db.sessionUserId = p.id;
      emit("profiles");
      authListeners.forEach((fn) => fn("SIGNED_IN"));
      return { needsConfirm: false };
    },
    async signOut() {
      await wait(150);
      db.sessionUserId = null;
      authListeners.forEach((fn) => fn("SIGNED_OUT"));
    },
    async resetPassword(email) { await wait(400); if (!email) throw new Error("Enter your email first."); },
    async updatePassword(password) { await wait(300); if (!password || password.length < 6) throw new Error("Password must be at least 6 characters."); },
    isRecovery() { return false; },
    clearRecovery() {},
    async getMyProfile() { const p = me(); return p ? clone(p) : null; },
    async touchLastSeen() { const p = me(); if (p) p.last_seen_at = nowIso(); },
    async updateMyName(name) { const p = me(); if (p) { p.name = name; emit("profiles"); } },
    async updateProfileName(id, name) {
      await wait(200);
      const p = db.profiles.find((x) => x.id === id);
      const self = me();
      if (!p) throw new Error("Member not found");
      if (!self || (self.id !== id && self.role !== "admin")) throw new Error("You can only change your own name.");
      p.name = name; emit("profiles");
      return clone(p);
    },
    async listProfiles() { return clone(db.profiles); },
    async uploadAvatar(blob, { contentType = blob.type } = {}) {
      const p = me();
      if (!p) throw new Error("Sign in first.");
      if (!AVATAR_TYPES.includes(contentType)) throw new Error("That file type isn't supported. Use PNG, JPEG, WebP or GIF.");
      if (blob.size > AVATAR_MAX_BYTES) throw new Error("That photo is too big. The limit is 2 MB.");
      await wait(350);
      p.avatar_url = await blobToDataUrl(blob);
      emit("profiles");
      return p.avatar_url;
    },
    async removeAvatar(id) {
      await wait(200);
      const self = me();
      const target = db.profiles.find((x) => x.id === (id || (self && self.id)));
      if (!target) throw new Error("Member not found");
      if (!self || (self.id !== target.id && self.role !== "admin")) throw new Error("You don't have permission to change that photo.");
      target.avatar_url = null;
      emit("profiles");
    },
    async listTasks() {
      const p = me();
      if (!p) return [];
      return clone(db.tasks.filter(canSee));
    },
    async listAnnouncements() { return clone(db.announcements).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async listEvents() { return clone(db.events).sort((a, b) => a.event_date.localeCompare(b.event_date)); },
    async updateTaskStatus(id, status) {
      const t = findTask(id);
      t.status = status;
      t.status_updated_at = nowIso();
      t.completed_at = status === "done" ? nowIso() : null;
      emit("tasks");
      return clone(t);
    },
    async createTask(fields) {
      await wait();
      if (!isAppr()) throw new Error("Your account needs approval before you can create tasks.");
      const assignee = db.profiles.find((x) => x.id === fields.assignee_id);
      if (!assignee || (!isAdm() && assignee.status !== "approved")) throw new Error("Choose an approved team member.");
      const t = { id: uid(), status: "todo", created_at: nowIso(), edited_at: nowIso(), status_updated_at: null, completed_at: null, ...fields, created_by: isAdm() && fields.created_by ? fields.created_by : db.sessionUserId };
      db.tasks.push(t);
      emit("tasks");
      return clone(t);
    },
    async updateTask(id, fields) {
      await wait();
      const t = findTask(id);
      const patch = { ...fields };
      if (!isAdm()) {
        // guard_task: non-creators keep every field but status; nobody but the admin moves created_by/created_at.
        if (t.created_by !== db.sessionUserId) TASK_FIELDS.forEach((k) => delete patch[k]);
        delete patch.created_by; delete patch.created_at;
        if ("assignee_id" in patch) { const a = db.profiles.find((x) => x.id === patch.assignee_id); if (!a || a.status !== "approved") throw new Error("Choose an approved team member."); }
      }
      Object.assign(t, patch, { edited_at: t.created_by === db.sessionUserId || isAdm() ? nowIso() : t.edited_at });
      fields = patch;
      if (fields.status) { t.status_updated_at = nowIso(); t.completed_at = fields.status === "done" ? (t.completed_at || nowIso()) : null; }
      emit("tasks");
      return clone(t);
    },
    async deleteTask(id) {
      const t = findTask(id);
      if (!isAdm() && t.created_by !== db.sessionUserId) throw new Error("You can only delete tasks you created.");
      db.tasks = db.tasks.filter((x) => x.id !== id); emit("tasks");
    },
    async setProfileStatus(id, status) {
      needAdmin();
      const p = db.profiles.find((x) => x.id === id);
      if (p) { p.status = status; emit("profiles"); }
    },
    async postAnnouncement(text, author_name) {
      needAdmin();
      const a = { id: uid(), text, author_name, created_at: nowIso() };
      db.announcements.push(a); emit("announcements"); return clone(a);
    },
    async deleteAnnouncement(id) { needAdmin(); db.announcements = db.announcements.filter((x) => x.id !== id); emit("announcements"); },
    async addEvent(e) { needAdmin(); const ev = { id: uid(), location: "", notes: "", ...e }; db.events.push(ev); emit("events"); return clone(ev); },
    async deleteEvent(id) { needAdmin(); db.events = db.events.filter((x) => x.id !== id); emit("events"); },
    /* ---------- Integrations (demo; same rules as graphite.sql) ---------- */
    async getIntegration(name) { if (!isAppr()) return null; const r = db.integrations[name]; return r ? clone(r.config) : null; },
    async saveIntegration(name, config) { needAdmin(); db.integrations[name] = { name, config: clone(config), updated_by: db.sessionUserId, updated_at: nowIso() }; },
    async deleteIntegration(name) { needAdmin(); delete db.integrations[name]; },
    /* ---------- Chat (demo) ---------- */
    async listMessages() {
      if (!isAppr()) return [];
      return clone(db.messages.slice().sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-CHAT_HISTORY));
    },
    async sendMessage(body) {
      await wait(90);
      if (!isAppr()) throw new Error("Your account needs approval before you can chat.");
      const text = String(body || "");
      if (text.length > 4000) throw new Error("That message is too long (4000 characters max).");
      const m = { id: uid(), sender_id: db.sessionUserId, body: text, created_at: nowIso() };
      db.messages.push(m); emit("messages");
      demoReplyTo(m);
      return clone(m);
    },
    async deleteMessage(id) {
      const m = db.messages.find((x) => x.id === id);
      if (!m) return;
      if (!isAdm() && m.sender_id !== db.sessionUserId) throw new Error("You can only delete your own messages.");
      db.messages = db.messages.filter((x) => x.id !== id);
      db.reactions = db.reactions.filter((r) => r.message_id !== id);
      db.files.forEach((f) => { if (f.message_id === id) f.message_id = null; });
      emit("messages");
    },
    async listReactions() { return isAppr() ? clone(db.reactions) : []; },
    async toggleReaction(messageId, emoji) {
      if (!isAppr()) throw new Error("Your account needs approval first.");
      if (!REACTIONS.includes(emoji)) throw new Error("That reaction isn't available.");
      if (!db.messages.some((m) => m.id === messageId)) throw new Error("That message was deleted.");
      const i = db.reactions.findIndex((r) => r.message_id === messageId && r.user_id === db.sessionUserId && r.emoji === emoji);
      if (i >= 0) db.reactions.splice(i, 1);
      else db.reactions.push({ id: uid(), message_id: messageId, user_id: db.sessionUserId, emoji, created_at: nowIso() });
      emit("message_reactions");
      return i < 0;
    },
    /* ---------- Vault (demo, same rules as chat.sql) ---------- */
    async listVaultFiles() { return isAppr() ? clone(db.files).sort((a, b) => b.created_at.localeCompare(a.created_at)) : []; },
    async uploadVaultFile(file, { messageId = null } = {}) {
      if (!isAppr()) throw new Error("Your account needs approval first.");
      const bad = vaultSizeError(file); if (bad) throw bad;
      if (messageId) { const m = db.messages.find((x) => x.id === messageId); if (!m || m.sender_id !== db.sessionUserId) throw new Error("You can only attach files to your own messages."); }
      await wait(250);
      const path = `${db.sessionUserId}/${uid()}-${safeObjectName(file.name)}`;
      db.blobs.set(path, file);
      const row = { id: uid(), path, name: String(file.name || "file").slice(0, 255), size: file.size, mime: file.type || "application/octet-stream", uploader_id: db.sessionUserId, message_id: messageId, created_at: nowIso() };
      db.files.push(row); emit("vault_files");
      return clone(row);
    },
    async listVaultRequests() {
      if (!isAppr()) return [];
      return clone(db.vaultRequests.filter((r) => isAdm() || r.requester_id === db.sessionUserId));
    },
    async listVaultGrants() {
      if (!isAppr()) return [];
      return clone(db.vaultGrants.filter((g) => isAdm() || g.user_id === db.sessionUserId));
    },
    async requestVaultAccess(fileId) {
      await wait(120);
      if (!isAppr()) throw new Error("Your account needs approval first.");
      if (!db.files.some((f) => f.id === fileId)) throw new Error("That file was deleted.");
      if (db.vaultRequests.some((r) => r.file_id === fileId && r.requester_id === db.sessionUserId && r.status === "pending")) throw new Error("You already asked for this file.");
      const r = { id: uid(), file_id: fileId, requester_id: db.sessionUserId, status: "pending", created_at: nowIso(), decided_at: null, decided_by: null };
      db.vaultRequests.push(r); emit("vault_requests");
      return clone(r);
    },
    async cancelVaultRequest(id) {
      const r = db.vaultRequests.find((x) => x.id === id);
      if (!r) return;
      if (!isAdm() && !(r.requester_id === db.sessionUserId && r.status === "pending")) throw new Error("You can't cancel that request.");
      db.vaultRequests = db.vaultRequests.filter((x) => x.id !== id); emit("vault_requests");
    },
    async decideVaultRequest(id, decision) {
      await wait(150);
      needAdmin();
      if (!["once", "permanent", "deny"].includes(decision)) throw new Error("Unknown decision.");
      const r = db.vaultRequests.find((x) => x.id === id);
      if (!r) throw new Error("That request no longer exists.");
      if (r.status !== "pending") return;
      r.status = decision === "deny" ? "denied" : "approved"; r.decided_at = nowIso(); r.decided_by = db.sessionUserId;
      if (decision !== "deny") db.vaultGrants.push({ id: uid(), file_id: r.file_id, user_id: r.requester_id, kind: decision, used_at: null, created_at: nowIso(), created_by: db.sessionUserId });
      emit("vault_requests"); emit("vault_grants");
    },
    async revokeVaultGrant(id) {
      needAdmin();
      db.vaultGrants = db.vaultGrants.filter((g) => g.id !== id); emit("vault_grants");
    },
    async deleteVaultFile(id) {
      needAdmin();
      const f = db.files.find((x) => x.id === id);
      if (!f) return;
      db.blobs.delete(f.path);
      db.files = db.files.filter((x) => x.id !== id);
      db.vaultRequests = db.vaultRequests.filter((r) => r.file_id !== id);
      db.vaultGrants = db.vaultGrants.filter((g) => g.file_id !== id);
      emit("vault_files"); emit("vault_requests"); emit("vault_grants");
    },
    // consume_vault_grant + storage select policy + createSignedUrl, simulated.
    async openVaultFile(id) {
      await wait(150);
      const f = db.files.find((x) => x.id === id);
      if (!f) throw new Error("That file was deleted.");
      if (!demoConsume(f)) throw new Error("You don't have access to this file. Request access first.");
      if (!demoCanRead(f)) throw new Error("You don't have access to this file.");
      const blob = db.blobs.get(f.path);
      if (!blob) throw new Error("That file is missing from storage.");
      emit("vault_grants");
      return { url: URL.createObjectURL(blob), name: f.name, revoke: true };
    },
    /* ---------- Realtime presence + typing (simulated teammates) ---------- */
    joinPresence(userId, onChange) {
      const online = new Set([userId]);
      SIM_ONLINE.forEach((id) => { if (id !== userId && db.profiles.some((p) => p.id === id && p.status === "approved")) online.add(id); });
      const push = () => onChange(new Set(online));
      const t0 = setTimeout(push, 60);
      // Eli comes online a few seconds after you arrive.
      const t1 = setTimeout(() => { if (userId !== "u-eli") { online.add("u-eli"); push(); } }, 5000);
      return () => { clearTimeout(t0); clearTimeout(t1); };
    },
    joinTyping(userId, onEvent) {
      const sub = { userId, onEvent };
      typingSubs.add(sub);
      return { send() {}, leave() { typingSubs.delete(sub); } };
    },
    subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    // Demo-only helpers
    demoListPeople() { return clone(db.profiles); },
    // Switch the demo session to another account (no password), so member flows can be tried.
    demoSwitchUser(id) { const p = db.profiles.find((x) => x.id === id); if (!p) throw new Error("Member not found"); db.sessionUserId = p.id; },
    demoApproveSelf() { const p = me(); if (p) { p.status = "approved"; emit("profiles"); } },
  };
}

/* ==========================================================
   Supabase backend
   ========================================================== */
const appUrl = () => location.origin + location.pathname;

function createSupabaseBackend(sb, recoveryFromUrl) {
  let cachedUser = null;
  // A password-reset link can fire PASSWORD_RECOVERY before the UI subscribes, so remember it here.
  let recovery = !!recoveryFromUrl;
  const unwrap = ({ data, error }) => { if (error) throw new Error(error.message || "Request failed"); return data; };
  // Keeps the PostgREST error code so the UI can tell "chat.sql not run yet" apart from other failures.
  const unwrapRaw = ({ data, error }) => { if (error) { const e = new Error(error.message || "Request failed"); e.code = error.code; throw e; } return data; };
  function vaultStorageError(err) {
    const m = String((err && (err.message || err.error)) || err || "");
    const code = String((err && (err.statusCode || err.status)) || "");
    if (/maximum allowed size|too large|payload/i.test(m) || code === "413") return new Error("That file is over 10 MB.");
    if (/bucket not found/i.test(m)) { const e = new Error("The file vault isn't set up yet."); e.code = "PGRST205"; return e; }
    if (/row-level security|unauthori|not allowed|permission|forbidden|403|not found|object not found/i.test(m + code)) return new Error("You don't have access to this file.");
    if (/failed to fetch|network/i.test(m)) return new Error("Couldn't reach the server. Check your connection and try again.");
    return new Error(m || "Something went wrong with that file.");
  }

  sb.auth.onAuthStateChange((evt, session) => {
    cachedUser = session?.user || null;
    if (evt === "PASSWORD_RECOVERY") recovery = true;
  });

  return {
    mode: "live",
    client: sb,
    async getUser() {
      const { data } = await sb.auth.getSession();
      cachedUser = data?.session?.user || null;
      return cachedUser ? { id: cachedUser.id, email: cachedUser.email } : null;
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((evt) => {
        if (evt === "SIGNED_IN" || evt === "SIGNED_OUT" || evt === "PASSWORD_RECOVERY") cb(evt);
      });
      return () => data?.subscription?.unsubscribe();
    },
    async signIn(email, password) {
      unwrap(await sb.auth.signInWithPassword({ email, password }));
    },
    async signUp(name, email, password) {
      const data = unwrap(await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: appUrl() } }));
      // When email confirmation is on, Supabase returns a user but no session.
      return { needsConfirm: !data.session };
    },
    async signOut() { recovery = false; await sb.auth.signOut(); },
    async resetPassword(email) {
      unwrap(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
    },
    async updatePassword(password) {
      unwrap(await sb.auth.updateUser({ password }));
      recovery = false;
    },
    isRecovery() { return recovery; },
    clearRecovery() { recovery = false; },
    async getMyProfile() {
      const u = cachedUser || (await this.getUser());
      if (!u) return null;
      return unwrap(await sb.from("profiles").select("*").eq("id", u.id).maybeSingle());
    },
    async touchLastSeen() {
      const u = cachedUser; if (!u) return;
      unwrap(await sb.from("profiles").update({ last_seen_at: nowIso() }).eq("id", u.id));
    },
    async updateMyName(name) {
      const u = cachedUser; if (!u) return;
      unwrap(await sb.from("profiles").update({ name }).eq("id", u.id));
    },
    async updateProfileName(id, name) {
      const rows = unwrap(await sb.from("profiles").update({ name }).eq("id", id).select());
      // RLS filters rows silently: no row back means the update wasn't allowed.
      if (!rows || !rows.length) throw new Error("You don't have permission to change that name.");
      return rows[0];
    },
    async listProfiles() { return unwrap(await sb.from("profiles").select("*").order("created_at", { ascending: true })); },
    // Upload a processed avatar into avatars/<uid>/, point profiles.avatar_url at it, then tidy older files.
    async uploadAvatar(blob, { contentType = blob.type, ext = "webp" } = {}) {
      const u = cachedUser || (await this.getUser());
      if (!u) throw new Error("Sign in first.");
      if (!AVATAR_TYPES.includes(contentType)) throw new Error("That file type isn't supported. Use PNG, JPEG, WebP or GIF.");
      if (blob.size > AVATAR_MAX_BYTES) throw new Error("That photo is too big. The limit is 2 MB.");
      const bucket = sb.storage.from(AVATAR_BUCKET);
      const name = `avatar-${Date.now()}.${ext}`;
      const path = `${u.id}/${name}`;
      const up = await bucket.upload(path, blob, { contentType, upsert: false, cacheControl: "31536000" });
      if (up.error) throw friendlyStorageError(up.error);
      const url = bucket.getPublicUrl(path).data.publicUrl;
      const res = await sb.from("profiles").update({ avatar_url: url }).eq("id", u.id).select("id, avatar_url");
      if (res.error || !res.data || !res.data.length) {
        bucket.remove([path]).catch(() => {});
        throw res.error ? friendlyStorageError(res.error) : new Error("You don't have permission to change that photo.");
      }
      this._cleanAvatarFolder(u.id, name);
      return url;
    },
    // Clear a profile's photo (yourself, or any member when you're the admin) and delete the stored files.
    async removeAvatar(id) {
      const u = cachedUser || (await this.getUser());
      const target = id || (u && u.id);
      if (!target) throw new Error("Sign in first.");
      const res = await sb.from("profiles").update({ avatar_url: null }).eq("id", target).select("id");
      if (res.error) throw friendlyStorageError(res.error);
      if (!res.data || !res.data.length) throw new Error("You don't have permission to change that photo.");
      this._cleanAvatarFolder(target, null);
    },
    async _cleanAvatarFolder(folder, keepName) {
      try {
        const bucket = sb.storage.from(AVATAR_BUCKET);
        const { data, error } = await bucket.list(folder, { limit: 100 });
        if (error || !data) return;
        const old = data.filter((f) => f.name && f.name !== keepName && f.name !== ".emptyFolderPlaceholder").map((f) => `${folder}/${f.name}`);
        if (old.length) await bucket.remove(old);
      } catch (err) { console.warn("[Torque] avatar cleanup skipped", err); }
    },
    async listTasks() { return unwrap(await sb.from("tasks").select("*").order("due_date", { ascending: true, nullsFirst: false })); },
    async listAnnouncements() { return unwrap(await sb.from("announcements").select("*").order("created_at", { ascending: false }).limit(30)); },
    async listEvents() { return unwrap(await sb.from("events").select("*").order("event_date", { ascending: true })); },
    async updateTaskStatus(id, status) {
      const patch = { status, status_updated_at: nowIso(), completed_at: status === "done" ? nowIso() : null };
      return unwrap(await sb.from("tasks").update(patch).eq("id", id).select().maybeSingle());
    },
    async createTask(fields) {
      const u = cachedUser || (await this.getUser());
      if (!u) throw new Error("Sign in first.");
      const row = { ...fields, created_by: u.id, edited_at: nowIso() };
      return unwrap(await sb.from("tasks").insert(row).select().single());
    },
    async updateTask(id, fields) {
      const patch = { ...fields, edited_at: nowIso() };
      if (fields.status) { patch.status_updated_at = nowIso(); if (fields.status !== "done") patch.completed_at = null; }
      const row = unwrap(await sb.from("tasks").update(patch).eq("id", id).select().maybeSingle());
      if (!row) throw new Error("You don't have permission to change that task.");
      return row;
    },
    async deleteTask(id) {
      const rows = unwrap(await sb.from("tasks").delete().eq("id", id).select("id"));
      // RLS filters silently: no row back means the delete wasn't allowed.
      if (!rows || !rows.length) throw new Error("You can only delete tasks you created.");
    },
    async setProfileStatus(id, status) { unwrap(await sb.from("profiles").update({ status }).eq("id", id)); },
    async postAnnouncement(text, author_name) { return unwrap(await sb.from("announcements").insert({ text, author_name }).select().single()); },
    async deleteAnnouncement(id) { unwrap(await sb.from("announcements").delete().eq("id", id)); },
    async addEvent(e) { return unwrap(await sb.from("events").insert(e).select().single()); },
    async deleteEvent(id) { unwrap(await sb.from("events").delete().eq("id", id)); },
    /* ---------- Integrations (graphite.sql) ---------- */
    async getIntegration(name) {
      const { data, error } = await sb.from("app_integrations").select("config").eq("name", name).maybeSingle();
      if (error) { if (isSetupError(error)) return null; throw new Error(error.message || "Request failed"); }
      return data ? data.config : null;
    },
    async saveIntegration(name, config) {
      const rows = unwrap(await sb.from("app_integrations").upsert({ name, config }, { onConflict: "name" }).select("name"));
      if (!rows || !rows.length) throw new Error("Only the team admin can change integrations.");
    },
    async deleteIntegration(name) { unwrap(await sb.from("app_integrations").delete().eq("name", name)); },
    /* ---------- Chat ---------- */
    async listMessages() {
      const rows = unwrapRaw(await sb.from("messages").select("*").order("created_at", { ascending: false }).limit(CHAT_HISTORY));
      return (rows || []).reverse();
    },
    async sendMessage(body) {
      const u = cachedUser || (await this.getUser());
      if (!u) throw new Error("Sign in first.");
      return unwrapRaw(await sb.from("messages").insert({ sender_id: u.id, body: String(body || "") }).select().single());
    },
    async deleteMessage(id) {
      const rows = unwrapRaw(await sb.from("messages").delete().eq("id", id).select("id"));
      if (!rows || !rows.length) throw new Error("You can only delete your own messages.");
    },
    // Reactions on the loaded history: a reaction is never older than its message.
    async listReactions(sinceIso) {
      let q = sb.from("message_reactions").select("*");
      if (sinceIso) q = q.gte("created_at", sinceIso);
      return unwrapRaw(await q.limit(2000));
    },
    async toggleReaction(messageId, emoji) {
      const u = cachedUser || (await this.getUser());
      if (!u) throw new Error("Sign in first.");
      if (!REACTIONS.includes(emoji)) throw new Error("That reaction isn't available.");
      const del = unwrapRaw(await sb.from("message_reactions").delete().eq("message_id", messageId).eq("user_id", u.id).eq("emoji", emoji).select("id"));
      if (del && del.length) return false;
      const ins = await sb.from("message_reactions").insert({ message_id: messageId, user_id: u.id, emoji });
      if (ins.error && ins.error.code !== "23505") throw new Error(ins.error.message);
      return true;
    },
    /* ---------- Vault ---------- */
    async listVaultFiles() { return unwrapRaw(await sb.from("vault_files").select("*").order("created_at", { ascending: false }).limit(1000)); },
    async uploadVaultFile(file, { messageId = null } = {}) {
      const u = cachedUser || (await this.getUser());
      if (!u) throw new Error("Sign in first.");
      const bad = vaultSizeError(file); if (bad) throw bad;
      const bucket = sb.storage.from(VAULT_BUCKET);
      const path = `${u.id}/${uid()}-${safeObjectName(file.name)}`;
      const mime = file.type || "application/octet-stream";
      const up = await bucket.upload(path, file, { contentType: mime, upsert: false, cacheControl: "3600" });
      if (up.error) throw vaultStorageError(up.error);
      const res = await sb.from("vault_files").insert({ path, name: String(file.name || "file").slice(0, 255), size: file.size, mime, uploader_id: u.id, message_id: messageId }).select().single();
      if (res.error) { bucket.remove([path]).catch(() => {}); throw vaultStorageError(res.error); }
      return res.data;
    },
    async listVaultRequests() { return unwrapRaw(await sb.from("vault_requests").select("*").order("created_at", { ascending: false }).limit(1000)); },
    async listVaultGrants() { return unwrapRaw(await sb.from("vault_grants").select("*").order("created_at", { ascending: false }).limit(1000)); },
    async requestVaultAccess(fileId) {
      const u = cachedUser || (await this.getUser());
      if (!u) throw new Error("Sign in first.");
      const res = await sb.from("vault_requests").insert({ file_id: fileId, requester_id: u.id }).select().single();
      if (res.error) throw new Error(res.error.code === "23505" ? "You already asked for this file." : res.error.message);
      return res.data;
    },
    async cancelVaultRequest(id) { unwrapRaw(await sb.from("vault_requests").delete().eq("id", id)); },
    async decideVaultRequest(id, decision) { unwrapRaw(await sb.rpc("decide_vault_request", { p_request_id: id, p_decision: decision })); },
    async revokeVaultGrant(id) {
      const rows = unwrapRaw(await sb.from("vault_grants").delete().eq("id", id).select("id"));
      if (!rows || !rows.length) throw new Error("Only the team admin can revoke access.");
    },
    async deleteVaultFile(id) {
      const f = unwrapRaw(await sb.from("vault_files").select("id, path").eq("id", id).maybeSingle());
      if (!f) return;
      const rm = await sb.storage.from(VAULT_BUCKET).remove([f.path]);
      if (rm.error) throw vaultStorageError(rm.error);
      const rows = unwrapRaw(await sb.from("vault_files").delete().eq("id", id).select("id"));
      if (!rows || !rows.length) throw new Error("Only the team admin can delete files.");
    },
    // Spend a one-time grant if needed (no-op for uploader/admin/permanent), then a 60 s signed link.
    async openVaultFile(id) {
      const f = unwrapRaw(await sb.from("vault_files").select("id, path, name").eq("id", id).maybeSingle());
      if (!f) throw new Error("That file was deleted.");
      const ok = unwrapRaw(await sb.rpc("consume_vault_grant", { p_file_id: id }));
      if (!ok) throw new Error("You don't have access to this file. Request access first.");
      const res = await sb.storage.from(VAULT_BUCKET).createSignedUrl(f.path, 60, { download: f.name });
      if (res.error || !res.data) throw vaultStorageError(res.error || "Couldn't open the file.");
      return { url: res.data.signedUrl, name: f.name, revoke: false };
    },
    /* ---------- Realtime presence + typing ---------- */
    joinPresence(userId, onChange) {
      const ch = sb.channel("torque-online", { config: { presence: { key: userId } } });
      ch.on("presence", { event: "sync" }, () => onChange(new Set(Object.keys(ch.presenceState()))));
      ch.subscribe(async (status) => {
        if (status === "SUBSCRIBED") { try { await ch.track({ at: nowIso() }); } catch (err) { console.warn("[Torque] presence track failed", err); } }
      });
      return () => { try { ch.untrack(); } catch (_) {} try { sb.removeChannel(ch); } catch (_) {} };
    },
    joinTyping(userId, onEvent) {
      const ch = sb.channel("torque-chat-typing", { config: { broadcast: { self: false } } });
      ch.on("broadcast", { event: "typing" }, ({ payload }) => { if (payload && payload.id && payload.id !== userId) onEvent(payload); });
      ch.subscribe();
      return {
        send(on) { try { ch.send({ type: "broadcast", event: "typing", payload: { id: userId, on: !!on } }); } catch (_) {} },
        leave() { try { sb.removeChannel(ch); } catch (_) {} },
      };
    },
    subscribe(cb) {
      const ch = sb.channel("torque-live");
      for (const table of ["tasks", "profiles", "announcements", "events", "messages", "message_reactions", "vault_files", "vault_requests", "vault_grants"]) {
        ch.on("postgres_changes", { event: "*", schema: "public", table }, () => cb(table));
      }
      ch.subscribe();
      return () => { try { sb.removeChannel(ch); } catch (_) {} };
    },
  };
}

/* ==========================================================
   Factory: pick live or demo
   ========================================================== */
export async function createBackend() {
  const params = new URLSearchParams(location.search);
  if (params.get("demo") === "1") return createDemoBackend("Demo requested");
  if (!SUPABASE_URL || SUPABASE_URL === "PASTE_URL" || !SUPABASE_ANON_KEY || SUPABASE_ANON_KEY === "PASTE_KEY") {
    return createDemoBackend("Supabase not configured");
  }
  // Read the auth redirect before supabase-js consumes and clears it.
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const recoveryFromUrl = hash.get("type") === "recovery" || params.get("type") === "recovery";
  const urlError = hash.get("error_description") || params.get("error_description");
  try {
    const mod = await import("https://esm.sh/@supabase/supabase-js@2");
    const sb = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    const backend = createSupabaseBackend(sb, recoveryFromUrl);
    backend.urlError = urlError ? urlError.replace(/\+/g, " ") : "";
    await backend.getUser(); // fail fast if the client can't talk to Supabase
    if (urlError) history.replaceState(null, "", location.pathname + location.search);
    return backend;
  } catch (err) {
    console.warn("[Torque] Supabase unavailable, falling back to demo mode:", err);
    return createDemoBackend("Couldn't reach Supabase");
  }
}
