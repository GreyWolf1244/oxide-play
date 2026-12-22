// Torque — per-browser preferences (localStorage, one JSON key).
// Legacy keys "torque-theme" and "torque-units" are still read and kept in sync,
// so older copies of the app and existing tests keep working.
// The small inline script in index.html mirrors applyPrefs() so the page paints with the right look.
export const PREFS_KEY = "torque-prefs";
const LEGACY_THEME = "torque-theme";
const LEGACY_UNITS = "torque-units";

export const DEFAULTS = Object.freeze({
  // Messages
  msgColor: "mine-gray", // "mine-gray" (others accent) | "mine-blue" (others gray)
  msgSide: "left", // side of MY messages: "left" | "right"
  density: "comfortable", // "comfortable" | "compact"
  timestamps: "hover", // "hover" | "always"
  avatars: true,
  enterSend: true, // false = Ctrl/Cmd+Enter sends, Enter is a new line
  // Layout & appearance
  theme: "system", // "system" | "light" | "dark"
  textSize: "default", // "small" | "default" | "large"
  accent: "blue", // "blue" | "teal" | "violet" | "orange" | "green"
  reduceMotion: false, // the OS setting is always respected too
  intro: true,
  startPage: "home", // "home" | "chat" | "vault" | "calc"
  sidebarCollapsed: false,
  showUpcoming: true,
  timeFormat: "12h", // "12h" | "24h"
  units: "in", // "in" | "mm"
});
const CHOICES = {
  msgColor: ["mine-gray", "mine-blue"],
  msgSide: ["left", "right"],
  density: ["comfortable", "compact"],
  timestamps: ["hover", "always"],
  theme: ["system", "light", "dark"],
  textSize: ["small", "default", "large"],
  accent: ["blue", "teal", "violet", "orange", "green"],
  startPage: ["home", "chat", "vault", "calc"],
  timeFormat: ["12h", "24h"],
  units: ["in", "mm"],
};
export const TEXT_SCALE = { small: 0.93, default: 1, large: 1.12 };

function sanitize(o) {
  const out = { ...DEFAULTS };
  if (!o || typeof o !== "object") return out;
  for (const k of Object.keys(DEFAULTS)) {
    if (!(k in o)) continue;
    const v = o[k];
    if (typeof DEFAULTS[k] === "boolean") { if (typeof v === "boolean") out[k] = v; }
    else if (CHOICES[k] && CHOICES[k].includes(v)) out[k] = v;
  }
  return out;
}
function read() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {}; } catch (_) { raw = {}; }
  // Legacy keys win when present: they are always written alongside the JSON, so a mismatch
  // means something else (an older app version, a test) set them on purpose.
  try {
    const t = localStorage.getItem(LEGACY_THEME);
    if (t === "light" || t === "dark") raw.theme = t;
    const u = localStorage.getItem(LEGACY_UNITS);
    if (u === "mm" || u === "in") raw.units = u;
  } catch (_) {}
  return sanitize(raw);
}

let P = read();
const listeners = new Set();
export const prefs = () => P;
export const getPref = (k) => P[k];
export function onPrefsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function persist() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(P));
    if (P.theme === "system") localStorage.removeItem(LEGACY_THEME); else localStorage.setItem(LEGACY_THEME, P.theme);
    localStorage.setItem(LEGACY_UNITS, P.units);
  } catch (_) {}
}
export function setPrefs(patch) {
  const next = sanitize({ ...P, ...patch });
  const changed = Object.keys(next).filter((k) => next[k] !== P[k]);
  if (!changed.length) return [];
  P = next;
  persist();
  applyPrefs();
  listeners.forEach((fn) => { try { fn(changed, P); } catch (e) { console.error(e); } });
  return changed;
}
export const setPref = (k, v) => setPrefs({ [k]: v });
export const resetPrefs = () => setPrefs({ ...DEFAULTS });

const osDark = () => { try { return matchMedia("(prefers-color-scheme: dark)").matches; } catch (_) { return false; } };
export const resolvedTheme = () => (P.theme === "system" ? (osDark() ? "dark" : "light") : P.theme);
export const hour12 = () => P.timeFormat !== "24h";
export const osReducedMotion = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (_) { return false; } };

// Writes every preference onto <html> as attributes/classes the stylesheet reads.
export function applyPrefs() {
  const h = document.documentElement;
  const t = resolvedTheme();
  h.setAttribute("data-theme", t);
  h.setAttribute("data-accent", P.accent);
  h.setAttribute("data-msg-side", P.msgSide);
  h.setAttribute("data-msg-color", P.msgColor);
  h.setAttribute("data-density", P.density);
  h.setAttribute("data-msg-time", P.timestamps);
  h.setAttribute("data-avatars", P.avatars ? "on" : "off");
  h.setAttribute("data-pref-sidebar", P.sidebarCollapsed ? "collapsed" : "full");
  h.setAttribute("data-pref-upcoming", P.showUpcoming ? "on" : "off");
  h.setAttribute("data-text-size", P.textSize);
  h.style.setProperty("--text-scale", String(TEXT_SCALE[P.textSize] || 1));
  h.classList.toggle("reduce-motion", !!P.reduceMotion);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t === "dark" ? "#0b0c0f" : "#f6f7f9";
}

// Follow the OS when the theme is "System"; pick up changes made in another tab.
try {
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (P.theme !== "system") return;
    applyPrefs();
    listeners.forEach((fn) => { try { fn(["theme"], P); } catch (_) {} });
  });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => listeners.forEach((fn) => { try { fn(["reduceMotion"], P); } catch (_) {} }));
} catch (_) {}
window.addEventListener("storage", (e) => {
  if (e.key !== PREFS_KEY && e.key !== LEGACY_THEME && e.key !== LEGACY_UNITS) return;
  const prev = P; P = read();
  const changed = Object.keys(P).filter((k) => P[k] !== prev[k]);
  if (!changed.length) return;
  applyPrefs();
  listeners.forEach((fn) => { try { fn(changed, P); } catch (_) {} });
});
applyPrefs();
