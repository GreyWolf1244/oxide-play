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
  return { profiles: [daniel, archer, eli, maya], tasks, announcements, events, sessionUserId: daniel.id };
}

function createDemoBackend(reason) {
  const db = seedDemo();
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
    subscribe(cb) {
      const ch = sb.channel("torque-live");
      for (const table of ["tasks", "profiles", "announcements", "events"]) {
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
