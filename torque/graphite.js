// Torque -> Graphite notebook link.
// When a task becomes done, Torque pushes it as a draft into Graphite's Inbox (RPC torque_push).
// Graphite reports back whether the draft is still pending, was filed into a notebook, or was dismissed
// (RPC torque_status). The team's Graphite key lives in public.app_integrations (name = 'graphite').
// Demo mode (?demo=1) fakes a connected notebook with no network. ?demo=1&gnet=1 is a test hook:
// demo data, but real HTTP calls to Graphite (tests mock them).
import { GRAPHITE_URL, GRAPHITE_PUBLISHABLE_KEY } from "./config.js";

const QUEUE_KEY = "torque-graphite-queue"; // [{ id, done_at, task, tries }]
const PUSHED_KEY = "torque-graphite-pushed"; // { taskId: completed_at it was pushed for }
const STATUS_TTL = 60 * 1000;
const FAILED_KEY = "torque-graphite-failed"; // { taskId: { reason, at } } pushes Graphite refused (not retried)
const MAX_TRIES = 50; // network / 5xx only

const readJson = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v ?? d; } catch (_) { return d; } };
const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };

export const mapPriority = (p) => ({ low: "low", normal: "medium", medium: "medium", high: "high" }[p] || null);

export class GraphiteError extends Error {
  // kind: "key" | "task" | "full" | "toomany" | "missing" | "network" | "server" | "other"
  constructor(message, kind) { super(message); this.kind = kind; }
  get retryable() { return this.kind === "network" || this.kind === "server"; }
}

// Plain fetch to Graphite's PostgREST RPC endpoint (anon; no Graphite login).
async function rpc(name, body) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  let res;
  try {
    res = await fetch(`${GRAPHITE_URL}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: GRAPHITE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${GRAPHITE_PUBLISHABLE_KEY}`,
      },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
  } catch (err) {
    throw new GraphiteError("Couldn't reach Graphite.", "network");
  } finally { clearTimeout(timer); }
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  if (!res.ok) {
    // Graphite errors: HTTP 400 {code:'P0001', message} with message prefixes below.
    const msg = String((data && (data.message || data.error || data.hint)) || text || `HTTP ${res.status}`);
    if (/^invalid key/i.test(msg)) throw new GraphiteError("Graphite rejected this key.", "key");
    if (/^invalid task/i.test(msg)) throw new GraphiteError("Graphite couldn't accept this task (" + msg.replace(/^invalid task:?\s*/i, "") + ").", "task");
    if (/^inbox full/i.test(msg)) throw new GraphiteError("The Graphite inbox is full (500 drafts waiting). File or dismiss some in Graphite.", "full");
    if (/^too many ids/i.test(msg)) throw new GraphiteError(msg, "toomany");
    if (res.status === 404 || /PGRST202|could not find the function/i.test(msg)) throw new GraphiteError("Graphite isn't ready for Torque yet.", "missing");
    if (res.status >= 500) throw new GraphiteError("Graphite had a problem (HTTP " + res.status + ").", "server");
    throw new GraphiteError(msg, "other");
  }
  return data;
}

function demoEngine() {
  // Fake Graphite: keys must start with gtk_; pushes land as pending drafts.
  const inbox = new Map();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  return {
    async push(key, task) {
      await wait(350);
      if (!/^gtk_/.test(key || "")) throw new GraphiteError("Graphite rejected this key.", "key");
      const prev = inbox.get(task.id);
      if (!prev || prev.status !== "filed") inbox.set(task.id, { status: "pending", entry_url: null });
      return { inbox_id: "demo-" + task.id, status: inbox.get(task.id).status };
    },
    async status(key, ids) {
      await wait(250);
      if (!/^gtk_/.test(key || "")) throw new GraphiteError("Graphite rejected this key.", "key");
      return ids.filter((id) => inbox.has(id)).map((id) => ({ torque_task_id: id, ...inbox.get(id) }));
    },
    seed(id, status, entry_url = null) { inbox.set(id, { status, entry_url }); },
  };
}

export function createGraphite({ backend, demo = false, onChange = () => {} }) {
  const fake = demo ? demoEngine() : null;
  const st = {
    config: null, // { key, connected_at, label? } or null
    loaded: false,
    keyBad: false,
    statuses: new Map(), // taskId -> { status, entry_url, at }
    inflight: new Set(),
    lastError: "",
  };
  const push = (key, task) => (fake ? fake.push(key, task) : rpc("torque_push", { p_key: key, p_task: task }));
  const status = (key, ids) => (fake ? fake.status(key, ids) : rpc("torque_status", { p_key: key, p_task_ids: ids }));
  const changed = () => { try { onChange(); } catch (err) { console.warn("[Torque] graphite onChange", err); } };

  function setStatus(id, status, entry_url) { st.statuses.set(id, { status, entry_url: entry_url || null, at: Date.now() }); }

  const api = {
    get connected() { return !!(st.config && st.config.key); },
    get config() { return st.config; },
    get keyBad() { return st.keyBad; },
    get loaded() { return st.loaded; },
    statusOf(id) { return st.statuses.get(id) || null; },
    isSending(id) { return st.inflight.has(id); },
    seedDemo(id, status, entry_url) { if (fake) { fake.seed(id, status, entry_url); setStatus(id, status, entry_url); } },

    async load() {
      try { st.config = await backend.getIntegration("graphite"); }
      catch (err) { console.warn("[Torque] graphite config unavailable", err); st.config = null; }
      st.loaded = true;
      if (!api.connected) st.statuses.clear();
      return st.config;
    },

    // Admin: check a key without saving it. Empty list = connection test.
    async test(key) {
      await status(key, []);
      return true;
    },
    async save(key) {
      const config = { key, connected_at: new Date().toISOString() };
      if (st.config && st.config.label) config.label = st.config.label;
      await backend.saveIntegration("graphite", config);
      st.config = config; st.keyBad = false; st.statuses.clear();
      changed();
      api.flushQueue();
    },
    async disconnect() {
      await backend.deleteIntegration("graphite");
      st.config = null; st.keyBad = false; st.statuses.clear();
      changed();
    },

    // Task just became done (or the user pressed "Send to notebook").
    // Fire-and-forget: failures go to a localStorage queue retried on next load / when back online.
    async send(task, { force = false } = {}) {
      if (!api.connected || !task) return null;
      const doneAt = task.finished_at;
      const pushed = readJson(PUSHED_KEY, {});
      if (!force && pushed[task.id] && pushed[task.id] === doneAt) return null; // once per completion
      if (st.inflight.has(task.id)) return null;
      st.inflight.add(task.id); changed();
      try {
        const res = await push(st.config.key, task);
        const row = Array.isArray(res) ? res[0] : res;
        pushed[task.id] = doneAt; writeJson(PUSHED_KEY, pushed);
        dequeue(task.id); clearFailed(task.id);
        const cur = st.statuses.get(task.id);
        setStatus(task.id, (row && row.status) || "pending", cur && cur.status === "filed" ? cur.entry_url : null);
        st.keyBad = false;
        return row;
      } catch (err) {
        if (err.kind === "key") st.keyBad = true;
        if (err.retryable) { enqueue(task); console.warn("[Torque] graphite push queued:", err.message); }
        else { dequeue(task.id); markFailed(task.id, err.message); console.warn("[Torque] graphite push refused:", err.message); }
        throw err;
      } finally { st.inflight.delete(task.id); changed(); }
    },

    async flushQueue() {
      if (!api.connected) return;
      const q = readJson(QUEUE_KEY, []);
      if (!q.length) return;
      for (const item of q) {
        try {
          const res = await push(st.config.key, item.task);
          const row = Array.isArray(res) ? res[0] : res;
          const pushed = readJson(PUSHED_KEY, {}); pushed[item.id] = item.done_at; writeJson(PUSHED_KEY, pushed);
          dequeue(item.id); clearFailed(item.id);
          setStatus(item.id, (row && row.status) || "pending", null);
        } catch (err) {
          if (err.kind === "key") st.keyBad = true;
          if (!err.retryable) { dequeue(item.id); markFailed(item.id, err.message); continue; } // never loop on a refusal
          const cur = readJson(QUEUE_KEY, []);
          const it = cur.find((x) => x.id === item.id);
          if (it) { it.tries = (it.tries || 0) + 1; writeJson(QUEUE_KEY, cur.filter((x) => (x.tries || 0) < MAX_TRIES)); }
          break; // offline or Graphite down: try again on next load / when back online
        }
      }
      changed();
    },
    queued() { return readJson(QUEUE_KEY, []); },
    failedOf(id) { return readJson(FAILED_KEY, {})[id] || null; },

    // Batch status for done tasks, cached for a minute.
    async refreshStatuses(ids, { force = false } = {}) {
      if (!api.connected || !ids.length) return;
      const now = Date.now();
      const need = ids.filter((id) => { const s = st.statuses.get(id); return force || !s || now - s.at > STATUS_TTL; }).slice(0, 200);
      if (!need.length) return;
      try {
        const rows = [];
        for (let i = 0; i < need.length; i += 100) rows.push(...((await status(st.config.key, need.slice(i, i + 100))) || []));
        const seen = new Set();
        rows.forEach((r) => { if (r && r.torque_task_id) { seen.add(r.torque_task_id); setStatus(r.torque_task_id, r.status, r.entry_url); } });
        need.forEach((id) => { if (!seen.has(id)) setStatus(id, "none", null); });
        st.keyBad = false; st.lastError = "";
      } catch (err) {
        if (err.kind === "key") st.keyBad = true;
        st.lastError = err.message;
        console.warn("[Torque] graphite status failed:", err.message);
      }
      changed();
    },
  };

  function enqueue(task) {
    const q = readJson(QUEUE_KEY, []).filter((x) => x.id !== task.id);
    q.push({ id: task.id, done_at: task.finished_at, task, tries: 0 });
    writeJson(QUEUE_KEY, q);
  }
  function markFailed(id, reason) { const f = readJson(FAILED_KEY, {}); f[id] = { reason, at: Date.now() }; writeJson(FAILED_KEY, f); }
  function clearFailed(id) { const f = readJson(FAILED_KEY, {}); if (f[id]) { delete f[id]; writeJson(FAILED_KEY, f); } }
  function dequeue(id) { writeJson(QUEUE_KEY, readJson(QUEUE_KEY, []).filter((x) => x.id !== id)); }

  window.addEventListener("online", () => api.flushQueue());
  return api;
}
