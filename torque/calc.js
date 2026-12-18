// Torque calculator: safe expression parser (no eval) + VEX robotics helpers.

/* ==========================================================
   Safe parser
   ========================================================== */
function tokenize(src) {
  const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\s+/g, "");
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const raw = s.slice(i, j);
      if ((raw.match(/\./g) || []).length > 1 || raw === ".") throw new Error("Bad number");
      out.push({ t: "num", v: parseFloat(raw) });
      i = j;
    } else if ("+-*/^()%".includes(c)) {
      out.push({ t: c });
      i++;
    } else {
      throw new Error("Unexpected “" + c + "”");
    }
  }
  return out;
}

export function evaluate(src) {
  const toks = tokenize(src);
  if (!toks.length) return null;
  // Auto-close open parentheses so live preview works while typing.
  let depth = 0;
  for (const t of toks) { if (t.t === "(") depth++; else if (t.t === ")") depth--; if (depth < 0) throw new Error("Unbalanced )"); }
  while (depth-- > 0) toks.push({ t: ")" });
  let p = 0;
  const peek = () => toks[p];
  const take = (t) => { if (toks[p] && toks[p].t === t) { p++; return true; } return false; };

  // Returns { v, pct } where pct marks a trailing-percent operand (so 200 + 10% = 220).
  function expr() {
    let left = term();
    for (;;) {
      if (take("+")) { const r = term(); left = { v: left.v + (r.pct ? left.v * r.v : r.v) }; }
      else if (take("-")) { const r = term(); left = { v: left.v - (r.pct ? left.v * r.v : r.v) }; }
      else return left;
    }
  }
  function term() {
    let left = unary();
    for (;;) {
      if (take("*")) left = { v: left.v * unary().v };
      else if (take("/")) {
        const r = unary().v;
        if (r === 0) throw new Error("Can't divide by 0");
        left = { v: left.v / r };
      } else if (peek() && (peek().t === "(" || peek().t === "num")) {
        left = { v: left.v * unary().v }; // implicit multiply: 2(3+4)
      } else return left;
    }
  }
  function unary() {
    if (take("-")) { const u = unary(); return { v: -u.v, pct: u.pct }; }
    if (take("+")) return unary();
    return power();
  }
  function power() {
    const base = postfix();
    if (take("^")) return { v: Math.pow(base.v, unary().v) };
    return base;
  }
  function postfix() {
    let n = primary();
    while (take("%")) n = { v: n.v / 100, pct: true };
    return n;
  }
  function primary() {
    const t = peek();
    if (!t) throw new Error("Incomplete");
    if (t.t === "num") { p++; return { v: t.v }; }
    if (take("(")) { const v = expr(); if (!take(")")) throw new Error("Missing )"); return { v: v.v }; }
    throw new Error("Incomplete");
  }
  const result = expr();
  if (p < toks.length) throw new Error("Unexpected input");
  if (!isFinite(result.v)) throw new Error("Out of range");
  return result.v;
}

export function fmtNum(n, maxFrac = 10) {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (Math.abs(n) >= 1e15 || (Math.abs(n) < 1e-9 && n !== 0)) return n.toExponential(6).replace(/\.?0+e/, "e");
  const r = Math.round(n * 1e10) / 1e10;
  return r.toLocaleString("en-US", { maximumFractionDigits: maxFrac });
}
const fmt = (n, d = 2) => (isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 }) : "—");

/* ==========================================================
   Robotics math
   ========================================================== */
export function gearRatio(driving, driven, cartridge) {
  if (!(driving > 0) || !(driven > 0)) return null;
  const ratio = driven / driving; // motor turns per output turn
  return { ratio, outputRpm: cartridge / ratio, kind: ratio > 1 ? "torque" : ratio < 1 ? "speed" : "direct" };
}
export function wheelSpeed(diameterIn, rpm) {
  if (!(diameterIn > 0) || !(rpm >= 0)) return null;
  const inPerSec = (Math.PI * diameterIn * rpm) / 60;
  return { inPerSec, ftPerSec: inPerSec / 12 };
}
export function distanceToDegrees(inches, diameterIn, ratio) {
  if (!(diameterIn > 0) || !(ratio > 0) || !isFinite(inches)) return null;
  const rotations = inches / (Math.PI * diameterIn);
  return { rotations, motorDegrees: rotations * 360 * ratio };
}

/* ==========================================================
   UI
   ========================================================== */
const I = {
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m16 9-5 5M11 9l5 5"/></svg>',
  gear: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
  speed: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14l4-4"/><path d="M3.3 19a9 9 0 1 1 17.4 0"/></svg>',
  ruler: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.3 15.3 8.7 2.7a1 1 0 0 0-1.4 0L2.7 7.3a1 1 0 0 0 0 1.4l12.6 12.6a1 1 0 0 0 1.4 0l4.6-4.6a1 1 0 0 0 0-1.4z"/><path d="m7.5 10.5 2-2M10.5 13.5l2-2M13.5 16.5l2-2"/></svg>',
};

const KEYS = [
  ["C", "fn", "clear"], ["( )", "fn", "paren"], ["%", "fn", "%"], ["÷", "op", "÷"],
  ["7", "", "7"], ["8", "", "8"], ["9", "", "9"], ["×", "op", "×"],
  ["4", "", "4"], ["5", "", "5"], ["6", "", "6"], ["−", "op", "-"],
  ["1", "", "1"], ["2", "", "2"], ["3", "", "3"], ["+", "op", "+"],
  ["±", "fn", "neg"], ["0", "", "0"], [".", "", "."], ["=", "eq", "="],
];

export function moveIndicator(container, indSel = ".tab-ind", animate = true) {
  const ind = container.querySelector(indSel);
  const on = container.querySelector("button.on");
  if (!ind || !on) return;
  if (!animate) ind.style.transition = "none";
  ind.style.width = on.offsetWidth + "px";
  ind.style.transform = `translateX(${on.offsetLeft}px)`;
  if (!animate) { void ind.offsetWidth; ind.style.transition = ""; }
}

export function mountCalculator(root) {
  const state = { expr: "", history: [], justEvaluated: false, tab: "standard" };
  root.innerHTML = `
    <div class="tabs full" role="tablist" data-calc-tabs>
      <span class="tab-ind"></span>
      <button class="on" role="tab" data-tab="standard">Standard</button>
      <button role="tab" data-tab="robotics">Robotics</button>
    </div>
    <div class="calc-panes">
      <section data-pane="standard">
        <div class="calc-display">
          <div class="calc-expr" data-expr>&nbsp;</div>
          <div class="calc-result" data-result>0</div>
        </div>
        <div class="keypad">
          ${KEYS.map(([l, c, v]) => `<button class="key ${c}" data-k="${v}" aria-label="${l}">${l}</button>`).join("")}
        </div>
        <div class="history" data-history-wrap hidden>
          <span class="label">Recent</span>
          <div data-history></div>
        </div>
        <button class="btn btn-ghost btn-sm" data-k="back" style="margin-top:8px" aria-label="Backspace">${I.back.replace('width="20" height="20"', 'width="15" height="15"')} Backspace</button>
      </section>
      <section data-pane="robotics" hidden>
        <div class="robo-section">
          <h3>${I.gear} Gear ratio</h3>
          <div class="robo-grid">
            <label class="field"><span>Driving teeth</span><input class="input" type="number" min="1" inputmode="numeric" value="36" data-r="drv"></label>
            <label class="field"><span>Driven teeth</span><input class="input" type="number" min="1" inputmode="numeric" value="60" data-r="dvn"></label>
            <label class="field"><span>Cartridge (RPM)</span><select class="select" data-r="cart"><option value="100">100 · red</option><option value="200">200 · green</option><option value="600" selected>600 · blue</option></select></label>
          </div>
          <div class="results">
            <div class="result"><div class="k">Ratio (driven : driving)</div><div class="v" data-o="ratio">—</div></div>
            <div class="result"><div class="k">Output speed</div><div class="v" data-o="rpm">—</div></div>
          </div>
        </div>
        <div class="robo-section">
          <h3>${I.speed} Wheel speed</h3>
          <div class="robo-grid">
            <label class="field"><span>Wheel diameter</span><select class="select" data-r="wd"><option value="2.75">2.75 in</option><option value="3.25" selected>3.25 in</option><option value="4">4 in</option><option value="custom">Custom…</option></select></label>
            <label class="field" data-custom-wd hidden><span>Custom (in)</span><input class="input" type="number" step="0.01" min="0" value="3.5" data-r="wdc"></label>
            <label class="field"><span>Wheel RPM</span><input class="input" type="number" min="0" value="360" data-r="wrpm"></label>
          </div>
          <button class="btn btn-ghost btn-sm" data-use-rpm style="margin-top:8px">Use output RPM from gear ratio</button>
          <div class="results">
            <div class="result"><div class="k">Linear speed</div><div class="v" data-o="ins">—</div></div>
            <div class="result"><div class="k">Linear speed</div><div class="v" data-o="fts">—</div></div>
          </div>
        </div>
        <div class="robo-section">
          <h3>${I.ruler} Distance → motor degrees</h3>
          <div class="robo-grid">
            <label class="field"><span>Distance (in)</span><input class="input" type="number" step="0.1" value="24" data-r="dist"></label>
            <label class="field"><span>Wheel diameter</span><select class="select" data-r="dwd"><option value="2.75">2.75 in</option><option value="3.25" selected>3.25 in</option><option value="4">4 in</option></select></label>
            <label class="field"><span>Gear ratio</span><input class="input" type="number" step="0.01" min="0" value="1.67" data-r="dratio"></label>
          </div>
          <p class="hint">Gear ratio = motor turns per wheel turn (driven ÷ driving). Use 1 for direct drive.</p>
          <div class="results">
            <div class="result"><div class="k">Wheel rotations</div><div class="v" data-o="rot">—</div></div>
            <div class="result"><div class="k">Motor degrees</div><div class="v" data-o="deg">—</div></div>
          </div>
        </div>
      </section>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const exprEl = $("[data-expr]");
  const resEl = $("[data-result]");
  const tabs = $("[data-calc-tabs]");
  requestAnimationFrame(() => moveIndicator(tabs, ".tab-ind", false));

  // ---- Tabs ----
  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (!b || b.classList.contains("on")) return;
    tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    moveIndicator(tabs);
    state.tab = b.dataset.tab;
    root.querySelectorAll("[data-pane]").forEach((p) => {
      const show = p.dataset.pane === state.tab;
      p.hidden = !show;
      if (show && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        p.animate([{ opacity: 0, transform: `translateX(${state.tab === "robotics" ? 14 : -14}px)` }, { opacity: 1, transform: "none" }], { duration: 280, easing: "cubic-bezier(0.22,1,0.36,1)" });
      }
    });
  });

  // ---- Standard ----
  function render() {
    exprEl.textContent = state.expr || "\u00a0";
    if (!state.expr) { resEl.textContent = "0"; resEl.classList.remove("err"); return; }
    try {
      const v = evaluate(state.expr);
      resEl.textContent = v === null ? "0" : fmtNum(v);
      resEl.classList.remove("err");
    } catch (err) {
      // While typing, an incomplete expression shouldn't scream; show the last good value dimmed.
      resEl.textContent = /Incomplete/.test(err.message) ? resEl.textContent : err.message;
      resEl.classList.toggle("err", !/Incomplete/.test(err.message));
    }
  }
  function renderHistory() {
    const wrap = $("[data-history-wrap]");
    const list = $("[data-history]");
    wrap.hidden = !state.history.length;
    list.innerHTML = state.history.map((h, i) => `<button class="hist-item" data-h="${i}"><span>${h.expr.replace(/</g, "&lt;")}</span><b>${fmtNum(h.value)}</b></button>`).join("");
  }
  function press(k) {
    const isOp = (c) => "+-×÷*/^".includes(c);
    if (k === "clear") { state.expr = ""; }
    else if (k === "back") { state.expr = state.expr.slice(0, -1); }
    else if (k === "=") {
      if (!state.expr) return;
      try {
        const v = evaluate(state.expr);
        if (v === null) return;
        state.history.unshift({ expr: state.expr, value: v });
        state.history = state.history.slice(0, 5);
        renderHistory();
        exprEl.textContent = state.expr + " =";
        state.expr = String(Math.round(v * 1e10) / 1e10);
        state.justEvaluated = true;
        resEl.textContent = fmtNum(v);
        resEl.classList.remove("err");
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) resEl.animate([{ transform: "translateY(6px)", opacity: 0.4 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(0.22,1,0.36,1)" });
        return;
      } catch (err) {
        resEl.textContent = err.message; resEl.classList.add("err");
        return;
      }
    }
    else if (k === "paren") {
      const open = (state.expr.match(/\(/g) || []).length - (state.expr.match(/\)/g) || []).length;
      const last = state.expr.slice(-1);
      state.expr += open > 0 && /[0-9.)%]/.test(last) ? ")" : "(";
    }
    else if (k === "neg") {
      const m = state.expr.match(/(\d*\.?\d+%?)$/);
      if (!m) { state.expr += "-"; }
      else {
        const start = state.expr.length - m[1].length;
        const before = state.expr.slice(0, start);
        if (before.endsWith("-") && (before.length === 1 || /[+\-×÷*/^(]$/.test(before.slice(0, -1)))) {
          state.expr = before.slice(0, -1) + m[1];
        } else {
          state.expr = before + "-" + m[1];
        }
      }
    }
    else {
      if (state.justEvaluated && /[0-9.]/.test(k)) state.expr = "";
      const last = state.expr.slice(-1);
      if (isOp(k) && isOp(last) && !(k === "-" && last !== "-")) state.expr = state.expr.slice(0, -1);
      state.expr += k;
    }
    state.justEvaluated = false;
    render();
  }
  root.addEventListener("click", (e) => {
    const h = e.target.closest("[data-h]");
    if (h) { const item = state.history[+h.dataset.h]; state.expr = String(Math.round(item.value * 1e10) / 1e10); state.justEvaluated = true; render(); return; }
    const b = e.target.closest("[data-k]");
    if (b) press(b.dataset.k);
  });
  const keyMap = { "*": "×", "/": "÷", x: "×", Enter: "=", "=": "=", Backspace: "back", Escape: "clear", Delete: "clear" };
  function flash(k) {
    const b = root.querySelector(`[data-k="${CSS.escape(k)}"]`);
    if (b) { b.classList.add("pressed"); setTimeout(() => b.classList.remove("pressed"), 110); }
  }
  function onKey(e) {
    if (state.tab !== "standard" || !root.isConnected || root.offsetParent === null) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (document.querySelector(".modal-back")) return;
    let k = keyMap[e.key] || e.key;
    if (k === "(" || k === ")") { e.preventDefault(); state.expr += k; state.justEvaluated = false; render(); flash("paren"); return; }
    if (/^[0-9.+\-×÷%^]$/.test(k) || ["=", "back", "clear"].includes(k)) {
      e.preventDefault();
      flash(k);
      press(k);
    }
  }
  window.addEventListener("keydown", onKey);

  // ---- Robotics ----
  const r = (n) => root.querySelector(`[data-r="${n}"]`);
  const o = (n) => root.querySelector(`[data-o="${n}"]`);
  const unit = (v, u) => `${v}<small>${u}</small>`;
  function compute() {
    const g = gearRatio(+r("drv").value, +r("dvn").value, +r("cart").value);
    o("ratio").innerHTML = g ? unit(fmt(g.ratio, 3) + " : 1", g.kind) : "—";
    o("rpm").innerHTML = g ? unit(fmt(g.outputRpm, 1), "RPM") : "—";
    const wdSel = r("wd").value;
    root.querySelector("[data-custom-wd]").hidden = wdSel !== "custom";
    const wd = wdSel === "custom" ? +r("wdc").value : +wdSel;
    const w = wheelSpeed(wd, +r("wrpm").value);
    o("ins").innerHTML = w ? unit(fmt(w.inPerSec, 1), "in/s") : "—";
    o("fts").innerHTML = w ? unit(fmt(w.ftPerSec, 2), "ft/s") : "—";
    const d = distanceToDegrees(+r("dist").value, +r("dwd").value, +r("dratio").value);
    o("rot").innerHTML = d ? unit(fmt(d.rotations, 3), "rev") : "—";
    o("deg").innerHTML = d ? unit(fmt(d.motorDegrees, 1), "°") : "—";
    return g;
  }
  root.querySelector('[data-pane="robotics"]').addEventListener("input", compute);
  root.querySelector('[data-pane="robotics"]').addEventListener("change", compute);
  root.querySelector("[data-use-rpm]").addEventListener("click", () => {
    const g = compute();
    if (g) { r("wrpm").value = Math.round(g.outputRpm * 10) / 10; compute(); }
  });
  compute();
  render();

  return {
    destroy() { window.removeEventListener("keydown", onKey); },
    relayout() { moveIndicator(tabs, ".tab-ind", false); },
  };
}
